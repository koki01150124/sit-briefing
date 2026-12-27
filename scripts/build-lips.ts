/**
 * Mouth movements for the comm face, read from the finished voice files: node scripts/build-lips.ts -> src/mission/lips.json
 * jaw = loudness of the voiced part, 0..100; wide = second formant region, -100 (o, u) .. 100 (i, e). 30 values a second.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {NARRATION} from '../src/mission/narration.ts';
const out: Record<string, {jaw: number[]; wide: number[]}> = {};
for (const l of NARRATION) {
	const b = readFileSync(`assets/voice-mission/${l.id}.wav`), sr = b.readUInt32LE(24), n = (b.length - 44) >> 1, x = Float64Array.from({length: n}, (_, i) => b.readInt16LE(44 + i * 2) / 32768);
	const power = (c: number, f: number) => { const W = Math.round(sr * 0.032); let re = 0, im = 0; for (let i = 0; i < W; i++) { const v = (x[c - (W >> 1) + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W)), a = (2 * Math.PI * f * i) / sr; re += v * Math.cos(a); im += v * Math.sin(a); } return re * re + im * im; };
	const band = (c: number, a: number, z: number, step: number) => { let s = 0; for (let f = a; f <= z; f += step) s += power(c, f); return s; };
	const F = Math.ceil((n / sr) * 30) + 1, loud: number[] = [], wide: number[] = [];
	for (let i = 0; i < F; i++) { const c = Math.round((i / 30) * sr); loud.push(Math.sqrt(band(c, 250, 1100, 50))); wide.push(Math.log((band(c, 1700, 2900, 60) + 1e-9) / (band(c, 700, 1300, 50) + 1e-9))); }
	const top = [...loud].sort((p, q) => p - q)[Math.floor(F * 0.92)], voiced = wide.filter((_, i) => loud[i] > top * 0.15).sort((p, q) => p - q), mid = voiced[voiced.length >> 1], dev = voiced[Math.floor(voiced.length * 0.85)] - voiced[Math.floor(voiced.length * 0.15)];
	const jaw = loud.map((v) => Math.min(1, v / top) ** 0.75), w = wide.map((v, i) => (loud[i] > top * 0.1 ? Math.max(-1, Math.min(1, (v - mid) / (dev * 0.6 + 1e-6))) : 0));
	const soft = (a: number[]) => a.map((v, i) => Math.round(100 * (0.25 * (a[i - 1] ?? 0) + 0.5 * v + 0.25 * (a[i + 1] ?? 0))));
	out[l.id] = {jaw: soft(jaw).map((v, i, a) => (i === a.length - 1 ? 0 : v)), wide: soft(w)};
}
writeFileSync('src/mission/lips.json', JSON.stringify(out));
console.log(Object.entries(out).slice(0, 2).map(([k, v]) => `${k} ${v.jaw.join(' ')}`).join('\n'));
