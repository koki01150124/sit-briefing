/**
 * Speaks src/narration.ts with Gemini TTS. Needs GEMINI_API_KEY in .env (or the environment).
 *   node scripts/build-voice-gemini.ts samples Kore,Sulafat   -> out/voice-samples/gemini-<voice>.wav, to compare
 *   node scripts/build-voice-gemini.ts use Kore               -> assets/voice/*.wav + narration-timing.json
 *   add `search` at the end for the search film              -> assets/voice-search/*.wav
 *   add `mission` at the end for the long film           -> assets/voice-mission/*.wav
 *   the search film and the long film are spoken in ONE request (same tone, one unit of the daily quota) and cut at the pauses
 * Raw answers are kept in assets/voice-gemini/, so a line is only requested once per voice, text and style.
 */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {NARRATION as CAMPUS} from '../src/narration.ts';
import {NARRATION as SEARCH} from '../src/search/narration.ts';
import {MORAE, NARRATION as MISSION, SOLO} from '../src/mission/narration.ts';
if (existsSync('.env')) process.loadEnvFile('.env');
const API = process.env.GEMINI_TTS_URL ?? 'https://generativelanguage.googleapis.com/v1beta/interactions';
const KEY = process.env.GEMINI_API_KEY, MODEL = 'gemini-3.8-flash-tts', SR = 48000;
const CALM = '落ち着いた低めの声。SF映画の作戦司令室のオペレーターのように、冷静に、簡潔に、はっきりと。感情は抑える。テンポはやや速め。';
/** Longest each line may last before it runs into the next cut (seconds). */
const MAX: Record<string, number> = {n1: 2.4, n2: 2.55, n3: 2.15, n4: 1.95};
const [mode, names, film] = process.argv.slice(2);
const isMission = film === 'mission', isSearch = film === 'search' || isMission, DIR = isMission ? 'assets/voice-mission' : isSearch ? 'assets/voice-search' : 'assets/voice';
const NARRATION = isMission ? MISSION : isSearch ? SEARCH : CAMPUS.map((l) => ({...l, max: MAX[l.id]}));
/** Direction in English, words in Japanese: the notes are not read aloud. No word about speed, that is done afterwards. */
const STYLE = isMission ? 'Japanese-dubbed dialogue from a Western sci-fi video game. A seasoned, tough woman in her forties, an intelligence analyst briefing her team. Tired, deadpan, openly sarcastic: she finds this job beneath her and lets it show, but never raises her voice. Never cute, never anime. Flat and low. Let every sentence ending drop. Each line is a separate remark; leave a clear pause between lines.' : CALM;
/** Lines of the long take. */
const TAKE = isMission ? NARRATION.filter((l) => !(l.id in SOLO)) : NARRATION;
if (!KEY) throw new Error('GEMINI_API_KEY がありません。.env に GEMINI_API_KEY=... を書いてください');
if (!['samples', 'use'].includes(mode) || !names) throw new Error('usage: build-voice-gemini.ts samples|use <voice[,voice]>');

const wav = (pcm: Buffer) => {
	const h = Buffer.alloc(44);
	h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
	h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
	return Buffer.concat([h, pcm]);
};
/** 48 kHz mono samples of a wav file, optionally faster (pitch kept), silence trimmed at both ends. */
const load = (file: string, tempo = 1, pitch = 1) => {
	const tmp = `${file}.tmp.wav`;
	execFileSync('./ff.sh', ['ffmpeg', '-v', 'error', '-y', '-i', file, '-af', pitch === 1 ? `atempo=${tempo.toFixed(4)}` : `aresample=${SR},asetrate=${Math.round(SR * pitch)},aresample=${SR},atempo=${(tempo / pitch).toFixed(4)}`, '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', tmp]);
	const b = readFileSync(tmp); execFileSync('rm', [tmp]);
	const pcm = b.subarray(b.indexOf('data') + 8), n = pcm.length >> 1;
	let a = 0, z = n - 1;
	while (a < n && Math.abs(pcm.readInt16LE(a * 2)) < 260) a++;
	while (z > a && Math.abs(pcm.readInt16LE(z * 2)) < 260) z--;
	return Buffer.from(pcm.subarray(Math.max(0, a - 480) * 2, Math.min(n, z + 2400) * 2));
};
/** The free tier allows 10 lines a day per model; LITE=1 speaks the missing lines with the lighter model, LITE=all every line (one film, one sound). */
const LITE = 'gemini-3.8-flash-lite-tts';
const speak = async (voice: string, text: string) => {
	const cache = (m: string) => `assets/voice-gemini/${voice}-${createHash('sha1').update(m + STYLE + text).digest('hex').slice(0, 10)}.wav`;
	if (process.env.LITE !== 'all' && existsSync(cache(MODEL))) return cache(MODEL);
	const model = process.env.LITE ? LITE : MODEL, file = cache(model);
	if (existsSync(file)) return file;
	console.log('asking', model);
	const ask = () => fetch(API, {
		method: 'POST', headers: {'content-type': 'application/json', 'x-goog-api-key': KEY},
		body: JSON.stringify({
			model, response_format: {type: 'audio'}, generation_config: {speech_config: [{voice}]},
			input: [{type: 'user_input', content: [{type: 'text', text, annotations: [{type: 'speech_metadata', style: STYLE}]}]}],
		}),
	});
	let r = await ask();
	for (let i = 0; (r.status === 429 || r.status === 503) && i < 3; i++) { console.log(r.status, "waiting 25 s"); await new Promise((f) => setTimeout(f, 25000)); r = await ask(); }
	if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 600)}`);
	const j = await r.json() as {steps?: {type: string; content?: {type: string; data?: string}[]}[]};
	const data = (j.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).filter((c) => c.type === 'audio').at(-1)?.data;
	if (!data) throw new Error('Gemini returned no audio');
	writeFileSync(file, Buffer.from(data, 'base64'));
	return file;
};

/** Chooses the pauses so that the voiced time of every line suits its morae; longer pauses are preferred a little. */
const fit = (gaps: {a: number; z: number}[], n: number) => {
	const g = gaps.filter((x) => x.z - x.a > 0.2 * SR).sort((x, y) => x.a - y.a), P = [{a: 0, z: 0}, ...g, {a: n, z: n}], quiet = (i: number) => gaps.filter((x) => x.z <= P[i].a).reduce((s, x) => s + x.z - x.a, 0);
	const q = P.map((_, i) => quiet(i)), voiced = (i: number, j: number) => (P[j].a - P[i].z - (q[j] - q[i] - (P[i].z - P[i].a))) / SR;
	const r = voiced(0, P.length - 1) / MORAE.reduce((s, m) => s + m, 0), best = MORAE.map(() => new Map<number, {c: number; p: number}>());
	MORAE.forEach((m, k) => P.forEach((_, j) => { for (const [i, c0] of k ? [...best[k - 1]].map(([i, b]) => [i, b.c]) : [[0, 0]]) { if (i >= j) continue; const c = c0 + (voiced(i, j) - r * m) ** 2 / (r * m) - 0.12 * Math.min(1, (P[j].z - P[j].a) / SR); if (c < (best[k].get(j)?.c ?? 1e9)) best[k].set(j, {c, p: i}); } }));
	const path = [P.length - 1]; for (let k = MORAE.length - 1; k >= 0; k--) path.unshift(best[k].get(path[0])!.p);
	console.log(`pace ${(1 / r).toFixed(1)} morae/s;`, MORAE.map((m, k) => `${TAKE[k].id} x${(voiced(path[k], path[k + 1]) / (r * m)).toFixed(2)}`).join(' '));
	return path.map((i) => (i === 0 ? 0 : i === P.length - 1 ? n : (P[i].a + P[i].z) >> 1));
};
/** Speed of the finished voice, pitch kept. Asked for afterwards here, not in the direction. PACE=1.5 to try another. */
const PACE = isMission ? Number(process.env.PACE ?? 1.4) : 1;
/** Cuts one take into the lines at its longest pauses. */
const split = (file: string, voice: string) => {
	const b = load(file), n = b.length >> 1, H = 480, gaps: {a: number; z: number}[] = [];
	let from = -1;
	for (let i = 0; i + H <= n; i += H) {
		let p = 0;
		for (let j = 0; j < H; j++) p = Math.max(p, Math.abs(b.readInt16LE((i + j) * 2)));
		if (p < 400) { if (from < 0) from = i; } else { if (from > 0) gaps.push({a: from, z: i}); from = -1; }
	}
	const by = gaps.sort((x, y) => y.z - y.a - (x.z - x.a)), k = TAKE.length - 1;
	console.log('pauses', by.slice(0, k + 3).map((g) => ((g.z - g.a) / SR).toFixed(2)).join(' '), `(cut at the first ${k})`);
	const cuts = isMission ? fit(gaps, n) : [0, ...by.slice(0, k).map((g) => (g.a + g.z) >> 1).sort((x, y) => x - y), n];
	return TAKE.map((l, i) => { const f = `assets/voice-gemini/${voice}-take-${l.id}.wav`; 
		// breaths inside a line are held to 0.16 s, the film has no time for more
		const inner = gaps.filter((g) => g.a > cuts[i] && g.z < cuts[i + 1] && g.z - g.a > 0.16 * SR && !cuts.includes((g.a + g.z) >> 1)).sort((x, y) => x.a - y.a), out: Buffer[] = [];
		let at = cuts[i];
		for (const g of inner) { out.push(b.subarray(at * 2, (g.a + 0.08 * SR) * 2)); at = g.z - 0.08 * SR; }
		out.push(b.subarray(at * 2, cuts[i + 1] * 2));
		writeFileSync(f, wav(Buffer.concat(out))); return f;
	});
};

for (const d of ['assets/voice-gemini', DIR, 'out/voice-samples']) mkdirSync(d, {recursive: true});
for (const voice of names.split(',')) {
	if (mode === 'samples') { // all lines in one request, to spare the free tier (3 requests a minute)
		writeFileSync(`out/voice-samples/gemini-${voice}.wav`, wav(load(await speak(voice, NARRATION.map((l) => l.say).join('\n')))));
		console.log(voice, 'sample ready');
		continue;
	}
	const timing: Record<string, number> = {};
	const parts = isSearch ? split(await speak(voice, TAKE.map((l) => l.say).join('\n\n')), voice) : null;
	for (const l of NARRATION) {
		const solo = isMission ? SOLO[l.id] : undefined, pace = solo?.pace ?? PACE, pitch = solo?.pitch ?? 1;
		const file = parts && TAKE.includes(l) ? parts[TAKE.indexOf(l)] : await speak(voice, l.say);
		let pcm = load(file, 1, pitch);
		const natural = pcm.length / 2 / SR, tempo = Math.max(pace, natural / l.max);
		if (tempo > 1) pcm = load(file, tempo === pace ? tempo : tempo * 1.01, pitch);
		timing[l.id] = Number((pcm.length / 2 / SR).toFixed(3));
		console.log(voice, l.id, `natural ${natural.toFixed(2)}s`, `tempo x${tempo.toFixed(2)}${tempo > pace * 1.2 ? '  <- too fast, shorten the line' : ''}`, `${l.at}-${(l.at + timing[l.id]).toFixed(2)}s`);
		writeFileSync(`${DIR}/${l.id}.wav`, wav(pcm));
	}
	writeFileSync(isMission ? 'src/mission/narration-timing.json' : isSearch ? 'src/search/narration-timing.json' : 'src/narration-timing.json', JSON.stringify(timing, null, '\t') + '\n');
}
