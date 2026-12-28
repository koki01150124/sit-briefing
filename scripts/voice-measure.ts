/** Measures one spoken line (48 kHz mono wav): pitch (Hz, median), brightness (Hz, centre of the spectrum by zero crossings), and how the pitch moves over the last 0.4 s of voice (semitones; below zero = it drops). */
import {readFileSync} from 'node:fs';
const SR = 12000;
export const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
export const measure = (file: string) => {
	const b = readFileSync(file).subarray(44), x = Float64Array.from({length: b.length >> 3}, (_, i) => (b.readInt16LE(i * 8) + b.readInt16LE(i * 8 + 2) + b.readInt16LE(i * 8 + 4) + b.readInt16LE(i * 8 + 6)) / 4), f: {t: number; hz: number}[] = [];
	let up = 0, len = 0;
	for (let s = 0; s + 900 < x.length; s += 120) {
		let e = 0; for (let i = 0; i < 480; i++) e += x[s + i] ** 2; if (Math.sqrt(e / 480) < 350) continue;
		for (let i = 1; i < 120; i++) if (x[s + i] * x[s + i - 1] < 0) up++; len += 120;
		let best = 0, lag = 0;
		for (let q = 34; q < 150; q++) { let c = 0, n = 0; for (let i = 0; i < 480; i++) { c += x[s + i] * x[s + i + q]; n += x[s + i + q] ** 2; } const r = c / Math.sqrt(e * n + 1); if (r > best + 0.02) { best = r; lag = q; } }
		if (best > 0.6) f.push({t: s / SR, hz: SR / lag});
	}
	const hz = med(f.map((p) => p.hz)), end = f.filter((p) => p.t > f.at(-1)!.t - 0.4).map((p) => 12 * Math.log2(p.hz / hz)).filter((s) => Math.abs(s) < 14), k = Math.max(1, end.length >> 2);
	return {hz, bright: (up / 2 / len) * SR, slope: med(end.slice(-k)) - med(end.slice(0, k)), curve: Array.from({length: 8}, (_, i) => end[Math.floor((i / 8) * end.length)])};
};
