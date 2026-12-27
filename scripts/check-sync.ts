/** Compares audio onsets with the cues. node scripts/check-sync.ts <mono 48k s16le raw> */
import {readFileSync} from 'node:fs';
import {CUE} from '../src/timeline.ts';
const b = readFileSync(process.argv[2]);
const x = new Int16Array(b.buffer, b.byteOffset, b.length >> 1);
const H = 240; // 5 ms
const e: number[] = [];
for (let i = 0; i + H < x.length; i += H) { let s = 0; for (let j = 1; j < H; j++) s += (x[i + j] - x[i + j - 1]) ** 2; e.push(Math.log10(s / H + 1)); }
const cues: Record<string, number> = {cut2: CUE.cut2, scan1: CUE.scan1, cut3: CUE.cut3, cut4: CUE.cut4, lock1: CUE.lockTicks[0], lock2: CUE.lockTicks[1], lock3: CUE.lockTicks[2], locked: CUE.locked, pulse: CUE.pulse, blackout: CUE.blackout};
for (const [name, t] of Object.entries(cues)) {
	const c = Math.round(t * 200); let best = -9, at = 0;
	for (let i = c - 12; i <= c + 12; i++) { const d = e[i] - (e[i - 1] + e[i - 2]) / 2; if (d > best) { best = d; at = i; } }
	console.log(name.padEnd(9), t.toFixed(2), 'onset offset', ((at - c) * 5 + 'ms').padStart(6), 'rise', best.toFixed(2));
}
