/**
 * The lie of the land round Shibuya: node scripts/build-relief.ts <dem dir> -> public/data/relief.json
 * <dem dir> holds the elevation tiles DEM5A of GSI at zoom 15, seven by seven round the station, as <x>_<y>.txt; missing ones are fetched:
 *   https://cyberjapandata.gsi.go.jp/xyz/dem5a/15/{x}/{y}.txt
 * Heights are metres over the scramble crossing, which lies near the bottom of the valley.
 */
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {CENTRE} from '../src/approach/crowd.ts';
import {LAT, LON} from '../src/approach/geo.ts';

const dir = process.argv[2], Z = 15, N = 2 ** Z, rad = Math.PI / 180, MY = 110940, MX = 111320 * Math.cos(LAT * rad);
const tx = (lon: number) => ((lon + 180) / 360) * N, ty = (lat: number) => ((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2) * N;
const X0 = Math.floor(tx(LON)) - 3, Y0 = Math.floor(ty(LAT)) - 3, W = 7 * 256, dem = new Float32Array(W * W).fill(NaN);
for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
	const f = path.join(dir, `${X0 + x}_${Y0 + y}.txt`);
	if (!existsSync(f)) { const r = await fetch(`https://cyberjapandata.gsi.go.jp/xyz/dem5a/${Z}/${X0 + x}/${Y0 + y}.txt`); if (!r.ok) throw new Error(`${f}: ${r.status}`); writeFileSync(f, await r.text()); }
	readFileSync(f, 'utf8').trim().split('\n').forEach((l, j) => l.split(',').forEach((v, i) => { dem[(y * 256 + j) * W + x * 256 + i] = v.trim() === 'e' ? NaN : Number(v); }));
}
/** Metres over the sea, averaged so that cuttings and walls do not fray the lines. */
const SIGMA = 16, PX = (156543.034 * Math.cos(LAT * rad)) / N, REACH = Math.ceil((SIGMA * 2.5) / PX);
const at = (x: number, z: number) => {
	const u = (tx(LON + x / MX) - X0) * 256, v = (ty(LAT - z / MY) - Y0) * 256, i0 = Math.round(u), j0 = Math.round(v); let s = 0, w = 0;
	for (let j = -REACH; j <= REACH; j += 2) for (let i = -REACH; i <= REACH; i += 2) { const h = dem[(j0 + j) * W + i0 + i]; if (h === h) { const g = Math.exp(-((i * i + j * j) * PX * PX) / (2 * SIGMA * SIGMA)); s += h * g; w += g; } }
	if (!w) throw new Error(`no height at ${x} ${z}`); return s / w;
};
const SPAN = 4800, STEP = 10, n = SPAN / STEP + 1, base = at(...(CENTRE as [number, number])), g = new Float32Array(n * n);
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = at(i * STEP - SPAN / 2, j * STEP - SPAN / 2);

// --- lines: marching squares, the pieces joined end to end -------------------------------------------------------------------------
const EVERY = 2, levels: {h: number; p: number[][]}[] = [], r1 = (v: number) => Math.round(v * 10) / 10;
const lo = Math.ceil(g.reduce((a, b) => Math.min(a, b)) / EVERY) * EVERY, hi = g.reduce((a, b) => Math.max(a, b));
const thin = (p: number[][]): number[][] => {
	if (p.length < 3) return p;
	const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let m = 0, k = 0;
	p.forEach((q, i) => { const d = L < 1e-6 ? Math.hypot(q[0] - a[0], q[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } });
	return m < 0.8 ? [a, b] : [...thin(p.slice(0, k + 1)).slice(0, -1), ...thin(p.slice(k))];
};
for (let L = lo; L <= hi; L += EVERY) {
	const c = L + 1e-4, next = new Map<number, number[]>(), pt = new Map<number, number[]>();
	const cross = (i: number, j: number, down: number) => { const a = g[j * n + i], b = down ? g[(j + 1) * n + i] : g[j * n + i + 1], k = (c - a) / (b - a), id = (j * n + i) * 2 + down; pt.set(id, [(i + (down ? 0 : k)) * STEP - SPAN / 2, (j + (down ? k : 0)) * STEP - SPAN / 2]); return id; };
	const link = (a: number, b: number) => { for (const [p, q] of [[a, b], [b, a]]) { const l = next.get(p); if (l) l.push(q); else next.set(p, [q]); } };
	for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
		const q = [g[j * n + i], g[j * n + i + 1], g[(j + 1) * n + i + 1], g[(j + 1) * n + i]].map((h) => h > c), e: number[] = [];
		if (q[0] !== q[1]) e.push(cross(i, j, 0)); if (q[1] !== q[2]) e.push(cross(i + 1, j, 1)); if (q[2] !== q[3]) e.push(cross(i, j + 1, 0)); if (q[3] !== q[0]) e.push(cross(i, j, 1));
		if (e.length === 2) link(e[0], e[1]); else if (e.length === 4) { link(e[0], e[1]); link(e[2], e[3]); }
	}
	const seen = new Set<number>(), walk = (from: number) => { const out = [from]; seen.add(from); for (let k = from; ;) { const q = next.get(k)!.find((v) => !seen.has(v)); if (q === undefined) { if (out.length > 2 && next.get(k)!.includes(from)) out.push(from); return out; } seen.add(q); out.push(q); k = q; } };
	const lines: number[][] = [], keep = (ids: number[]) => { const p = ids.map((k) => pt.get(k)!); if (p.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0) > 50) lines.push(thin(p).flat().map(r1)); };
	for (const [k, v] of next) if (v.length === 1 && !seen.has(k)) keep(walk(k));
	for (const k of next.keys()) if (!seen.has(k)) keep(walk(k));
	if (lines.length) levels.push({h: L, p: lines});
}
const every = 1, m = (n - 1) / every + 1, grid: number[] = [];
for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) grid.push(r1(g[j * every * n + i * every] - base));
writeFileSync('public/data/relief.json', JSON.stringify({base: r1(base), every: EVERY, span: SPAN, n: m, grid, levels}));
console.log('crossing', base.toFixed(1), 'm; land', lo, '-', hi.toFixed(1), 'm;', levels.length, 'levels,', levels.reduce((s, l) => s + l.p.length, 0), 'lines,', levels.reduce((s, l) => s + l.p.reduce((a, p) => a + p.length / 2, 0), 0), 'points');
