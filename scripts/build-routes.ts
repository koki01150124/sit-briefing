/** Two other ways from the station to the main gate on the OSM roads, for the route choice of the long film. node scripts/build-routes.ts */
import {readFileSync, writeFileSync} from 'node:fs';
import {along, mark} from '../src/search/route.ts';
const d = JSON.parse(readFileSync('public/data/campus.json', 'utf8')) as {roads: {p: number[]}[]};
const id = new Map<string, number>(), xy: [number, number][] = [], adj: {to: number; w: number}[][] = [];
const node = (x: number, z: number) => { const k = `${Math.round(x)},${Math.round(z)}`; let n = id.get(k); if (n === undefined) { n = xy.length; id.set(k, n); xy.push([x, z]); adj.push([]); } return n; };
for (const {p} of d.roads) for (let i = 2; i < p.length; i += 2) {
	const a = node(p[i - 2], p[i - 1]), b = node(p[i], p[i + 1]), w = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
	adj[a].push({to: b, w}); adj[b].push({to: a, w});
}
const chosen: [number, number][] = []; for (let s = 0; s < mark('gate'); s += 8) chosen.push(along(s));
const near = (q: [number, number]) => xy.reduce((m, p, i) => (adj[i].length && Math.hypot(p[0] - q[0], p[1] - q[1]) < m[0] ? [Math.hypot(p[0] - q[0], p[1] - q[1]), i] : m), [1e9, -1])[1];
const from = near(along(mark('launch'))), to = near(along(mark('gate') - 6));
const avoid: [number, number][][] = [chosen];
const find = () => {
	const pen = xy.map((p) => { let q = 1; for (const r of avoid) for (const c of r) { if (Math.hypot(c[0] - p[0], c[1] - p[1]) < 60) { q += 1.5; break; } } return q; });
	const dist = new Float64Array(xy.length).fill(1e18), prev = new Int32Array(xy.length).fill(-1), open = new Set([from]); dist[from] = 0;
	while (open.size) {
		let u = -1; for (const n of open) if (u < 0 || dist[n] < dist[u]) u = n;
		open.delete(u); if (u === to) break;
		for (const e of adj[u]) { const c = dist[u] + e.w * (pen[u] + pen[e.to]) / 2; if (c < dist[e.to]) { dist[e.to] = c; prev[e.to] = u; open.add(e.to); } }
	}
	const r: [number, number][] = []; for (let u = to; u >= 0; u = prev[u]) r.unshift(xy[u]);
	return r;
};
const len = (r: [number, number][]) => r.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - r[i][0], p[1] - r[i][1]), 0);
const a = find(); avoid.push(a); const b = find();
const out = [a, b].map((r) => ({m: Math.round(len(r)), p: r.flat().map((v) => Math.round(v * 10) / 10)}));
writeFileSync('public/data/routes.json', JSON.stringify(out));
console.log('chosen', mark('gate').toFixed(0), 'm; others', out.map((o) => `${o.m} m, ${o.p.length / 2} points, x ${Math.min(...o.p.filter((_, i) => i % 2 === 0))}..${Math.max(...o.p.filter((_, i) => i % 2 === 0))}`));
