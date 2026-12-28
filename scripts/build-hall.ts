/**
 * The stations of Shibuya from the inside: platforms, passages, stairs, tracks underground.  node scripts/build-hall.ts <overpass answer.json>  ->  public/data/hall.json
 * The answer ([out:json]; ... out geom;):
 *   way/relation[railway=platform](around:1700,35.6585,139.7013)  way[railway~"^(rail|subway|light_rail)$"](around:900,35.6585,139.7013)
 *   and around:420,35.6583,139.7016: way[highway~"^(footway|corridor|steps|pedestrian|elevator)$"][~"^(indoor|tunnel|level|layer|conveying)$"~"."]  way[indoor]  way[building~"^(train_station|transportation)$"]
 * The data knows floors, not metres: HEIGHT is an estimate. Shops are left out.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {LAT, LON} from '../src/approach/geo.ts';

const d = JSON.parse(readFileSync(process.argv[2], 'utf8')), all = d.elements as any[];
const MY = 110940, MX = 111320 * Math.cos((LAT * Math.PI) / 180), r1 = (n: number) => Math.round(n * 10) / 10;
type P2 = [number, number];
const xz = (p: {lat: number; lon: number}): P2 => [r1((p.lon - LON) * MX), r1(-(p.lat - LAT) * MY)];
/** Metres over the street for a floor or a layer; halves lie between. */
const HEIGHT: Record<number, number> = {[-5]: -27, [-4]: -21, [-3]: -16, [-2]: -10.5, [-1]: -5, 0: 0, 1: 0.5, 2: 6, 3: 13, 4: 17.5, 5: 22};
const high = (n: number) => { const c = Math.max(-5, Math.min(5, n)), a = Math.floor(c), b = Math.ceil(c); return HEIGHT[a] + (HEIGHT[b] - HEIGHT[a]) * (c - a); };
const nums = (s?: string) => (s ?? '').split(';').map(Number).filter((n) => Number.isFinite(n));
const floors = (t: any) => { const l = t.level !== undefined ? nums(t.level) : nums(t.layer); return l.length ? l : [Number(t.layer) || 0]; };
const under = (t: any) => (Number(t.layer) < 0 ? Number(t.layer) : undefined);

/** k: 0 platform, 1 room or passage as an area, 2 passage, 3 stairs, 4 track underground */
type Part = {k: number; p: number[]; y: number[]; w: number};
const out: Part[] = [];
const put = (k: number, p: P2[], y: number | number[], w = 0) => { if (p.length > 1) out.push({k, p: p.flat(), y: Array.isArray(y) ? y.map(r1) : p.map(() => r1(y)), w}); };
const closed = (g: any[]) => g.length > 3 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
for (const e of all) {
	const t = e.tags ?? {};
	if (t.railway === 'platform') {
		const y = high(under(t) ?? floors(t)[0]) + (under(t) || floors(t)[0] > 0 ? 0 : 0.5);
		const rings = e.type === 'relation' ? e.members.filter((m: any) => m.role !== 'inner' && m.geometry).map((m: any) => m.geometry) : [e.geometry];
		for (const g of rings) put(0, g.map(xz), y, closed(g) ? 0 : 6);
	} else if (e.type !== 'way' || !e.geometry) continue;
	else if (/^(rail|subway|light_rail)$/.test(t.railway ?? '')) { if (under(t)) put(4, e.geometry.map(xz), high(under(t)!) - 1.1, 3); }
	else if (t.highway === 'steps') {
		const f = floors(t), n = e.geometry.length; let a = Math.min(...f), b = Math.max(...f);
		if (t.level === undefined && under(t)) { a = under(t)!; b = a + 1; } else if (a === b) b = a + 1;
		const up = t.incline !== 'down', p = e.geometry.map(xz); // drawn from the lower to the upper end unless the data says otherwise
		put(3, p, p.map((_: P2, i: number) => { const k = i / (n - 1); return high(a) + (high(b) - high(a)) * (up ? k : 1 - k); }), 2.4);
	} else if (t.indoor === 'corridor' || t.building) { if (closed(e.geometry)) put(1, e.geometry.map(xz), high(floors(t)[0])); else put(2, e.geometry.map(xz), high(floors(t)[0]), 3.2); }
	else if (/^(footway|corridor)$/.test(t.highway ?? '') && (under(t) || t.indoor || t.level !== undefined)) put(2, e.geometry.map(xz), high(under(t) ?? floors(t)[0]), 3.2);
}
writeFileSync('public/data/hall.json', JSON.stringify({source: `OpenStreetMap contributors, ODbL, ${d.osm3s.timestamp_osm_base}`, parts: out}));
console.log(['platforms', 'areas', 'passages', 'stairs', 'tracks'].map((n, k) => `${n} ${out.filter((o) => o.k === k).length}`).join(', '));
