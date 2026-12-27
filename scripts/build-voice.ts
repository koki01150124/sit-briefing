/**
 * Speaks src/narration.ts with a local VOICEVOX engine (http://127.0.0.1:50021).
 *   node scripts/build-voice.ts [speaker style id]
 */
import {mkdirSync, writeFileSync} from 'node:fs';
import {NARRATION} from '../src/narration.ts';
const API = 'http://127.0.0.1:50021', speaker = process.argv[2] ?? '16';
mkdirSync('assets/voice', {recursive: true});
const timing: Record<string, number> = {};
for (const l of NARRATION) {
	const q = await (await fetch(`${API}/audio_query?speaker=${speaker}&text=${encodeURIComponent(l.say)}`, {method: 'POST'})).json();
	Object.assign(q, {speedScale: l.speed, pitchScale: -0.02, intonationScale: 0.85, prePhonemeLength: 0, postPhonemeLength: 0.05, pauseLengthScale: 0.55, outputSamplingRate: 48000, outputStereo: false});
	const wav = Buffer.from(await (await fetch(`${API}/synthesis?speaker=${speaker}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(q)})).arrayBuffer());
	writeFileSync(`assets/voice/${l.id}.wav`, wav);
	timing[l.id] = Number(((wav.length - 44) / 2 / 48000).toFixed(3));
	console.log(l.id, `${l.at}-${(l.at + timing[l.id]).toFixed(2)}s`, q.kana);
}
writeFileSync('src/narration-timing.json', JSON.stringify(timing, null, '\t') + '\n');
