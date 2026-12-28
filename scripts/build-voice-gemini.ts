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
import {AGAIN, KEPT, RECORDED as MISSION, MORAE, SETTLED, SOLO, SPLICED} from '../src/mission/narration.ts';
import {measure, med} from './voice-measure.ts';
import {settle, splice} from './voice-settle.ts';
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
const STYLE = isMission ? 'Japanese-dubbed dialogue from a Western sci-fi video game. A seasoned, tough woman in her forties, an intelligence analyst on the radio. Weary, deadpan, dry, with unhurried confidence and a trace of sarcasm; she never raises her voice. Never cute, never anime. Flat and low. Sentence endings dropped, flat and low. Each line is a separate remark; leave a clear pause of about one second between lines.' : CALM;
/** Lines of the long take. */
const TAKE = isMission ? NARRATION.filter((l) => !(l.id in SOLO) && !(l.id in SPLICED)) : NARRATION;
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
const speak = async (voice: string, text: string, take = 0) => {
	const cache = (m: string) => `assets/voice-gemini/${voice}-${createHash('sha1').update(m + STYLE + text + (take || '')).digest('hex').slice(0, 10)}.wav`;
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

/** Chooses the pauses so that the voiced time of every line suits its morae; longer pauses are preferred a little, and one inside a line (under 0.3 s) is never the end of it. */
const fit = (gaps: {a: number; z: number}[], n: number) => {
	const g = gaps.filter((x) => x.z - x.a > 0.3 * SR).sort((x, y) => x.a - y.a), P = [{a: 0, z: 0}, ...g, {a: n, z: n}], quiet = (i: number) => gaps.filter((x) => x.z <= P[i].a).reduce((s, x) => s + x.z - x.a, 0);
	const q = P.map((_, i) => quiet(i)), voiced = (i: number, j: number) => (P[j].a - P[i].z - (q[j] - q[i] - (P[i].z - P[i].a))) / SR;
	const r = voiced(0, P.length - 1) / MORAE.reduce((s, m) => s + m, 0), best = MORAE.map(() => new Map<number, {c: number; p: number}>());
	MORAE.forEach((m, k) => P.forEach((_, j) => { for (const [i, c0] of k ? [...best[k - 1]].map(([i, b]) => [i, b.c]) : [[0, 0]]) { if (i >= j) continue; const c = c0 + (voiced(i, j) - r * m) ** 2 / (r * m) - 0.12 * Math.min(1, (P[j].z - P[j].a) / SR); if (c < (best[k].get(j)?.c ?? 1e9)) best[k].set(j, {c, p: i}); } }));
	const path = [P.length - 1]; for (let k = MORAE.length - 1; k >= 0; k--) path.unshift(best[k].get(path[0])!.p);
	console.log(`pace ${(1 / r).toFixed(1)} morae/s;`, MORAE.map((m, k) => `${TAKE[k].id} x${(voiced(path[k], path[k + 1]) / (r * m)).toFixed(2)}`).join(' '));
	return path.map((i) => (i === 0 ? 0 : i === P.length - 1 ? n : (P[i].a + P[i].z) >> 1));
};
/** Speed of the finished voice, pitch kept. Asked for afterwards here, not in the direction. PACE=1.5 to try another. */
const PACE = isMission ? Number(process.env.PACE ?? 1.15) : 1;
/** Cuts one take into the lines at its longest pauses. */
const split = (file: string, voice: string, take = 0) => {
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
	return TAKE.map((l, i) => { const f = `assets/voice-gemini/${voice}-take${take || ''}-${l.id}.wav`; 
		// breaths inside a line are held to 0.16 s, the film has no time for more
		const inner = gaps.filter((g) => g.a > cuts[i] && g.z < cuts[i + 1] && g.z - g.a > 0.16 * SR && !cuts.includes((g.a + g.z) >> 1)).sort((x, y) => x.a - y.a), out: Buffer[] = [];
		// a lump of noise after the last word: cut off
		const last = inner.at(-1), z = last && cuts[i + 1] - last.z - (gaps.find((g) => cuts[i + 1] > g.a && cuts[i + 1] < g.z) ? 0.2 * SR : 0) < 0.1 * SR ? inner.pop()!.a + 0.08 * SR : cuts[i + 1];
		let at = cuts[i];
		for (const g of inner) { out.push(b.subarray(at * 2, (g.a + 0.08 * SR) * 2)); at = g.z - 0.08 * SR; }
		out.push(b.subarray(at * 2, Math.round(z) * 2));
		writeFileSync(f, wav(Buffer.concat(out))); return f;
	});
};

/** The long film is spoken this often as a whole; of every line the best reading is kept. */
const TAKES = Number(process.env.TAKES ?? 3);
/** Readings of a line of AGAIN; more, because one sound has to come right. */
const AGAIN_TAKES = Number(process.env.AGAIN_TAKES ?? 6);
/** Measured, not guessed: near the pitch and the brightness of all takes together (within 1.5 semitones and 22 %), the ending dropping (a question may rise), no longer than its place allows. */
const choose = (takes: string[][]) => {
	const m = takes.map((t) => t.map((f) => ({...measure(f), len: readFileSync(f).length / 2 / SR}))), hz = med(m.flat().map((x) => x.hz)), bright = med(m.flat().map((x) => x.bright));
	return TAKE.map((l, i) => {
		const cost = m.map((t) => Math.abs(12 * Math.log2(t[i].hz / hz)) / 1.5 + Math.abs(t[i].bright / bright - 1) / 0.22 + (l.say.endsWith('？') ? 0 : Math.max(0, t[i].slope + 1) / 2) + Math.max(0, t[i].len / l.max / PACE - 1) * 6), k = KEPT[l.id] ?? cost.indexOf(Math.min(...cost));
		console.log(l.id, m.map((t, j) => `${j === k ? '*' : ' '}${t[i].hz.toFixed(0)}Hz ${t[i].slope.toFixed(1).padStart(5)} ${t[i].len.toFixed(2)}s (${cost[j].toFixed(1)})`).join('  '));
		return takes[k][i];
	});
};
/** One line read between its neighbours, cut out at the two longest pauses; of the readings the one nearest in pitch and brightness to the lines that are there already. */
const between = async (voice: string, l: {id: string; say: string}, {before, after}: {before: string; after: string}, there: string[]) => {
	const old = there.map(measure), hz = med(old.map((x) => x.hz)), bright = med(old.map((x) => x.bright)); let best = '', least = 1e9;
	for (let t = 0; t < (l.id in AGAIN ? AGAIN_TAKES : TAKES); t++) {
		const b = load(await speak(voice, [before, l.say, after].join('\n\n'), t)), n = b.length >> 1, gaps: [number, number][] = []; let from = -1;
		for (let i = 0; i + 480 <= n; i += 480) { let p = 0; for (let j = 0; j < 480; j++) p = Math.max(p, Math.abs(b.readInt16LE((i + j) * 2))); if (p < 400) { if (from < 0) from = i; } else { if (from > 0) gaps.push([from, i]); from = -1; } }
		const [a, z] = gaps.sort((x, y) => y[1] - y[0] - (x[1] - x[0])).slice(0, 2).map(([x, y]) => (x + y) >> 1).sort((x, y) => x - y), file = `assets/voice-gemini/${voice}-${l.id in AGAIN ? 'again' : 'take'}${t || ''}-${l.id}.wav`;
		writeFileSync(file, wav(Buffer.from(b.subarray(a * 2, z * 2)))); const m = measure(file), cost = Math.abs(12 * Math.log2(m.hz / hz)) / 1.5 + Math.abs(m.bright / bright - 1) / 0.22 + Math.max(0, m.slope + 1) / 2 + Math.max(0, m.curve[7] - Math.min(...m.curve) - 1) / 2; // the last sound must not climb out of the fall
		console.log(l.id, t, `${m.hz.toFixed(0)}Hz (the others ${hz.toFixed(0)})`, m.slope.toFixed(1), `${((z - a) / SR).toFixed(2)}s`, cost.toFixed(1)); if (l.id in KEPT ? t === KEPT[l.id] : cost < least) { least = cost; best = file; }
	}
	return best;
};
for (const d of ['assets/voice-gemini', DIR, 'out/voice-samples']) mkdirSync(d, {recursive: true});
for (const voice of names.split(',')) {
	if (mode === 'samples') { // all lines in one request, to spare the free tier (3 requests a minute)
		writeFileSync(`out/voice-samples/gemini-${voice}.wav`, wav(load(await speak(voice, NARRATION.map((l) => l.say).join('\n')))));
		console.log(voice, 'sample ready');
		continue;
	}
	const timing: Record<string, number> = {};
	const whole = TAKE.map((l) => l.say).join('\n\n');
	const takes: string[][] = []; if (isSearch) for (let t = 0; t < (isMission ? TAKES : 1); t++) takes.push(split(await speak(voice, whole, t), voice, t));
	const parts = isMission ? choose(takes) : takes[0] ?? null;
	for (const l of NARRATION) {
		const solo = isMission ? SOLO[l.id] ?? AGAIN[l.id] : undefined, pace = PACE, pitch = 1;
		const cut = isMission ? SPLICED[l.id] : undefined, from = cut ? parts![TAKE.findIndex((x) => x.id === cut.of)] : parts && TAKE.includes(l) && !(isMission && l.id in AGAIN) ? parts[TAKE.indexOf(l)] : solo ? await between(voice, l, solo, parts!) : await speak(voice, l.say); let file = from;
		if (cut) { file = `assets/voice-gemini/${voice}-spliced-${l.id}.wav`; writeFileSync(file, wav(splice(load(from), cut))); }
		if (isMission && SETTLED.includes(l.id)) { file = file.replace(/\.wav$/, '-settled.wav'); writeFileSync(file, wav(settle(load(from)))); }
		let pcm = load(file, 1, pitch);
		const natural = pcm.length / 2 / SR, tempo = Math.max(pace, natural / l.max);
		if (tempo > 1) pcm = load(file, tempo === pace ? tempo : tempo * 1.01, pitch);
		timing[l.id] = Number((pcm.length / 2 / SR).toFixed(3));
		console.log(voice, l.id, `natural ${natural.toFixed(2)}s`, `tempo x${tempo.toFixed(2)}${tempo > pace * 1.2 ? '  <- too fast, shorten the line' : ''}`, `${l.at}-${(l.at + timing[l.id]).toFixed(2)}s`);
		writeFileSync(`${DIR}/${l.id}.wav`, wav(pcm));
	}
	writeFileSync(isMission ? 'src/mission/narration-timing.json' : isSearch ? 'src/search/narration-timing.json' : 'src/narration-timing.json', JSON.stringify(timing, null, '\t') + '\n');
}
