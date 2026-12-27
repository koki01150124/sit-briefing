/**
 * What stands on and over the streets of Shibuya:  node scripts/build-street.ts <overpass answer.json>  ->  public/data/street.json
 * The answer ([out:json]; ... out geom;), all (around:1500,35.6585,139.7013):
 *   way[highway][bridge]  way[natural=tree_row]  node[natural=tree]  node[highway~"^(traffic_signals|street_lamp|bus_stop)$"]  node[crossing=traffic_signals]
 * Heights are not in the data: a footbridge is taken as 5.4 m per layer, the expressway as 13 m, trees by chance. The middle of the scramble crossing is kept free of posts.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {LAT, LON} from '../src/approach/geo.ts';

const d = JSON.parse(readFileSync(process.argv[2], 'utf8')), all = d.elements as any[];
const MY = 110940, MX = 111320 * Math.cos((LAT * Math.PI) / 180), r1 = (n: number) => Math.round(n * 10) / 10;
const xz = (p: {lat: number; lon: number}): [number, number] => [r1((p.lon - LON) * MX), r1(-(p.lat - LAT) * MY)];
const roads = JSON.parse(readFileSync('public/data/shibuya.json', 'utf8')).roads as {p: number[]; w: number; c: number}[];

type Deck = {p: number[]; y: number[]; w: number; k: 'foot' | 'road'};
const decks: Deck[] = [], tops = new Map<string, number>(), id = (p: number[]) => p.map((v) => Math.round(v)).join();
const ways = all.filter((e) => e.type === 'way' && e.tags.bridge && e.tags.highway && !(Number(e.tags.layer) < 0));
for (const e of ways) {
	const t = e.tags, layer = Number(t.layer) || 1, foot = /^(footway|pedestrian|path)$/.test(t.highway), road = /^(motorway|motorway_link)$/.test(t.highway);
	if (!foot && !road) continue;
	const p = e.geometry.map(xz), h = foot ? 5.4 * Math.min(2, layer) : 13; p.forEach((q: number[]) => tops.set(id(q), Math.max(h, tops.get(id(q)) ?? 0)));
	const w = Math.min(14, Number(t.width) || (foot ? (t.highway === 'pedestrian' ? 6 : 3.2) : t.highway === 'motorway' ? 9.5 : 6));
	decks.push({p: p.flat(), y: p.map(() => h), w, k: foot ? 'foot' : 'road'});
}
for (const e of ways.filter((q) => q.tags.highway === 'steps')) {
	// from the deck it meets down to the street
	const p = e.geometry.map(xz), a = tops.get(id(p[0])), b = tops.get(id(p[p.length - 1])); if (a === undefined && b === undefined) continue;
	const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
	decks.push({p: p.flat(), y: cum.map((c) => r1((a ?? 0) + ((b ?? 0) - (a ?? 0)) * (c / cum[cum.length - 1]))), w: 2.4, k: 'foot'});
}

/** Beside the nearest road: the data gives the middle of the carriageway. */
const beside = ([x, z]: [number, number]): [number, number, number, number] => {
	let best = 1e9, o: [number, number, number, number] = [x, z, 1, 0];
	for (const r of roads) if (r.c > 0) for (let i = 2; i < r.p.length; i += 2) {
		const ax = r.p[i - 2], az = r.p[i - 1], dx = r.p[i] - ax, dz = r.p[i + 1] - az, l = Math.hypot(dx, dz); if (!l) continue;
		const k = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l / l)), q = Math.hypot(ax + dx * k - x, az + dz * k - z);
		if (q < best) { best = q; const s = Math.round(x + z) % 2 ? 1 : -1, nx = (-dz / l) * s, nz = (dx / l) * s; o = q < 8 ? [r1(ax + dx * k + nx * (r.w / 2 + 0.6)), r1(az + dz * k + nz * (r.w / 2 + 0.6)), r1(-nx), r1(-nz)] : [x, z, r1(-nx), r1(-nz)]; }
	}
	return o;
};
const nodes = (f: (t: any) => boolean) => all.filter((e) => e.type === 'node' && f(e.tags)).map(xz);
const apart = <P extends number[]>(a: P[], m: number) => a.filter((p, i) => !a.slice(0, i).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < m));
const signals = apart(nodes((t) => t.highway === 'traffic_signals' || t.crossing === 'traffic_signals').map(beside), 6).filter((p) => Math.hypot(p[0] + 74, p[1] + 111) > 38), lamps = nodes((t) => t.highway === 'street_lamp').map(beside), stops = nodes((t) => t.highway === 'bus_stop').map(beside);
const rows: [number, number][] = [];
for (const e of all.filter((q) => q.type === 'way' && q.tags.natural === 'tree_row')) { const p = e.geometry.map(xz); for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), n = Math.max(1, Math.round(l / 9)); for (let k = 0; k < n; k++) rows.push([r1(p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * k) / n), r1(p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * k) / n)]); } }
const trees = apart([...nodes((t) => t.natural === 'tree'), ...rows], 3);
writeFileSync('public/data/street.json', JSON.stringify({source: `OpenStreetMap contributors, ODbL, ${d.osm3s.timestamp_osm_base}`, decks, signals, lamps, stops, trees}));
console.log({decks: decks.length, foot: decks.filter((q) => q.k === 'foot').length, signals: signals.length, lamps: lamps.length, stops: stops.length, trees: trees.length});
