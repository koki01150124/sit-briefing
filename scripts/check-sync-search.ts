/** Loudness jump at every hit of the search film. node scripts/check-sync-search.ts */
import {readFileSync} from 'node:fs';
import {CUE} from '../src/search/timeline.ts';
const b = readFileSync('public/audio/mix-search.wav').subarray(44), n = b.length >> 2, H = 240, e: number[] = [];
const x = Float64Array.from({length: n}, (_, i) => b.readInt16LE(i * 4) + b.readInt16LE(i * 4 + 2));
for (let i = 0; i + H < n; i += H) { let s = 0; for (let j = 1; j < H; j++) s += (x[i + j] - x[i + j - 1]) ** 2; e.push(Math.log10(s / H + 1)); }
const cues: [string, number][] = [['launch', CUE.cut2], ...CUE.checks.map((c, i) => [`check${i + 1}`, c] as [string, number]), ['section', CUE.cut4], ['room', CUE.cut5], ['person', CUE.cut6], ...CUE.lockTicks.map((c, i) => [`lock${i + 1}`, c] as [string, number]), ['locked', CUE.locked], ['pulse', CUE.pulse], ['blackout', CUE.blackout]];
for (const [name, t] of cues) {
	const c = Math.round(t * 200); let best = -9, at = 0;
	for (let i = c - 12; i <= c + 12; i++) { const d = e[i] - (e[i - 1] + e[i - 2]) / 2; if (d > best) { best = d; at = i; } }
	console.log(name.padEnd(9), t.toFixed(2), `${(at - c) * 5} ms`.padStart(7), 'rise', best.toFixed(2));
}
