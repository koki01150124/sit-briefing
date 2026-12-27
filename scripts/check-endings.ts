/** Pitch at the end of every line of the long film: node scripts/check-endings.ts [voice dir]. Slope over the last 0.4 s of voice, semitones. */
import {readFileSync} from 'node:fs';
import {NARRATION} from '../src/mission/narration.ts';
const dir = process.argv[2] ?? 'assets/voice-mission', SR = 12000, med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
const curves: number[][] = [], all: number[] = [];
const rows = NARRATION.map((l) => {
	const b = readFileSync(`${dir}/${l.id}.wav`).subarray(44), x = Float64Array.from({length: b.length >> 3}, (_, i) => (b.readInt16LE(i * 8) + b.readInt16LE(i * 8 + 2) + b.readInt16LE(i * 8 + 4) + b.readInt16LE(i * 8 + 6)) / 4), f: {t: number; hz: number}[] = [];
	for (let s = 0; s + 900 < x.length; s += 120) {
		let e = 0; for (let i = 0; i < 480; i++) e += x[s + i] ** 2; if (Math.sqrt(e / 480) < 350) continue;
		let best = 0, lag = 0;
		for (let q = 34; q < 150; q++) { let c = 0, n = 0; for (let i = 0; i < 480; i++) { c += x[s + i] * x[s + i + q]; n += x[s + i + q] ** 2; } const r = c / Math.sqrt(e * n + 1); if (r > best + 0.02) { best = r; lag = q; } }
		if (best > 0.6) f.push({t: s / SR, hz: SR / lag});
	}
	const m = med(f.map((p) => p.hz)), end = f.filter((p) => p.t > f.at(-1)!.t - 0.4).map((p) => ({t: p.t, s: 12 * Math.log2(p.hz / m)})).filter((p) => Math.abs(p.s) < 14);
	all.push(m); const k = Math.max(1, end.length >> 2), d = med(end.slice(-k).map((p) => p.s)) - med(end.slice(0, k).map((p) => p.s));
	curves.push(Array.from({length: 8}, (_, i) => end[Math.floor((i / 8) * end.length)].s));
	return `${l.id} ${m.toFixed(0)}Hz ${d > 0 ? '+' : ''}${d.toFixed(1)}`;
});
let diff = 0, n = 0; for (let i = 1; i < curves.length; i++) { diff += Math.sqrt(curves[i].reduce((s, v, j) => s + (v - curves[i - 1][j]) ** 2, 0) / 8); n++; }
console.log(dir, '\n ', rows.join('  '), '\n  median', med(all).toFixed(0), 'Hz; difference between neighbouring endings', (diff / n).toFixed(1), 'semitones');
