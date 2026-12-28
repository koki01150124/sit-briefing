/** Loudness jump at every hit of the long film, and the level along the way. node scripts/check-sync-mission.ts */
import {readFileSync} from 'node:fs';
import {CUE} from '../src/mission/cues.ts';
import {TILES} from '../src/mission/tiles.ts';
import {M, PACE} from '../src/mission/timeline.ts';
const b = readFileSync('public/audio/mix-mission.wav').subarray(44), n = b.length >> 2, H = 240, e: number[] = [];
const x = Float64Array.from({length: n}, (_, i) => b.readInt16LE(i * 4) + b.readInt16LE(i * 4 + 2));
for (let i = 0; i + H < n; i += H) { let s = 0; for (let j = 1; j < H; j++) s += (x[i + j] - x[i + j - 1]) ** 2; e.push(Math.log10(s / H + 1)); }
const cues: [string, number][] = [['city', M.city], ['done', M.done], ['cross', M.cross], ['absent', M.absent], ['past', M.past], ['hit', M.hit], ['rise', M.rise], ['search', M.search], ['found', M.found], ['take', M.take], ['travel', M.travel], ['title', M.title], ['map', M.map], ['choose', M.choose], ['station', M.station], ['ride', M.ride], ['launch', M.launch], ...M.checks.map((c, i) => [`check${i + 1}`, c] as [string, number]), ['chosen', M.chosen], ['target', M.target], ['xray', M.xray], ['section', M.lift], ['room', M.room], ['person', M.person], ...CUE.lockTicks.map((c, i) => [`lock${i + 1}`, c] as [string, number]), ['locked', M.locked], ['board', M.board], ...[1, 9, 10, 11].map((i) => [`tile${i}`, M.board + TILES[i]] as [string, number]), ['end', M.end]];
console.log(cues.map(([name, t]) => {
	const c = Math.round((t / PACE) * 200); let best = -9, at = 0;
	for (let i = c - 12; i <= c + 12; i++) { const d = e[i] - (e[i - 1] + e[i - 2]) / 2; if (d > best) { best = d; at = i; } }
	return `${name} ${(at - c) * 5}ms(+${best.toFixed(1)})`;
}).join('  '));
const level = (f: string) => { const q = readFileSync(f).subarray(44), o: string[] = []; for (let s = 0; (s + 3) * 192000 <= q.length; s += 3) { let p = 0; for (let i = s * 192000; i < (s + 3) * 192000; i += 8) p += (q.readInt16LE(i) / 32768) ** 2; o.push((10 * Math.log10(p / 72000)).toFixed(0)); } return o.join(' '); };
console.log('dB RMS per 3 s:', level('public/audio/mix-mission.wav')); console.log('search film   :', level('public/audio/mix-search.wav'));
