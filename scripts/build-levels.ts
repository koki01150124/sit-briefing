/**
 * Loudness of the finished voice files, for the wave of the comm call: node scripts/build-levels.ts -> src/mission/voice-levels.json
 * The voiced part (250-1100 Hz), 0..100, 30 values a second.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {NARRATION} from '../src/mission/narration.ts';
const out: Record<string, number[]> = {};
for (const l of NARRATION) {
	const b = readFileSync(`assets/voice-mission/${l.id}.wav`), sr = b.readUInt32LE(24), n = (b.length - 44) >> 1, x = Float64Array.from({length: n}, (_, i) => b.readInt16LE(44 + i * 2) / 32768);
	const power = (c: number, f: number) => { const W = Math.round(sr * 0.032); let re = 0, im = 0; for (let i = 0; i < W; i++) { const v = (x[c - (W >> 1) + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W)), a = (2 * Math.PI * f * i) / sr; re += v * Math.cos(a); im += v * Math.sin(a); } return re * re + im * im; };
	const F = Math.ceil((n / sr) * 30) + 1, loud = Array.from({length: F}, (_, i) => { let s = 0; for (let f = 250; f <= 1100; f += 50) s += power(Math.round((i / 30) * sr), f); return Math.sqrt(s); });
	const top = [...loud].sort((p, q) => p - q)[Math.floor(F * 0.92)], v = loud.map((a) => Math.min(1, a / top) ** 0.75);
	out[l.id] = v.map((a, i) => (i === F - 1 ? 0 : Math.round(100 * (0.25 * (v[i - 1] ?? 0) + 0.5 * a + 0.25 * (v[i + 1] ?? 0)))));
}
writeFileSync('src/mission/voice-levels.json', JSON.stringify(out));
