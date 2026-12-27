/**
 * Data of the approach (space -> Shibuya -> Tsujido):
 *   node scripts/build-approach.ts <gml dir> <roads.json> <rails.json> <buildings.json> <route relations.json>
 *   -> public/data/shibuya.json (buildings, roads, rails, crossings round Shibuya station)  and  src/approach/line.json (Shonan-Shinjuku line, Shibuya to Tsujido)
 *  The buildings are the CityGML (v4) of 渋谷区 2023, udx/bldg, meshes 53393584-87, 53393594-97, 53394504-07:
 *   https://www.geospatial.jp/ckan/dataset/plateau-13113-shibuya-ku-2023
 * The four JSON files are Overpass answers ([out:json]; ... out geom;):
 *   roads      way[highway](around:1900,35.6585,139.7013)
 *   rails      way[railway~"^(rail|subway|light_rail|monorail)$"](around:2600,35.6585,139.7013) and way[railway=platform](around:700,35.6585,139.7013)
 *   buildings  way[building](around:1750,35.6585,139.7013)
 *   route      relation[route=train][name~"湘南新宿"]
 */
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {LAT, LON} from '../src/approach/geo.ts';

const [gml, roadsFile, railsFile, buildingsFile, relationFile] = process.argv.slice(2);
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8')).elements as any[];
const OUT = 'public/data/shibuya.json', tmp = mkdtempSync(path.join(tmpdir(), 'approach-'));

// what lies under the ground is left out; the Ginza line comes out into the open here and counts as a railway
const open = (t: any) => !(t.tunnel && t.tunnel !== 'no') && !(Number(t.layer) < 0) && t.indoor !== 'yes';
const osm = [...read(roadsFile), ...read(railsFile)].filter((e) => e.tags && open(e.tags)).map((e) => (e.tags.railway && e.tags.railway !== 'platform' ? {...e, tags: {...e.tags, railway: 'rail'}} : e));
writeFileSync(path.join(tmp, 'osm.json'), JSON.stringify({elements: osm}));
execFileSync('node', ['scripts/build-city.ts', gml, path.join(tmp, 'osm.json'), buildingsFile, OUT, String(LAT), String(LON)], {env: {...process.env, RADIUS: '1500', MAX_H: '330'}, stdio: 'inherit', maxBuffer: 1 << 28});

const MY = 110940, MX = 111320 * Math.cos((LAT * Math.PI) / 180), r1 = (n: number) => Math.round(n * 10) / 10;
const flat = (g: {lat: number; lon: number}[]) => g.flatMap((p) => [r1((p.lon - LON) * MX), r1(-(p.lat - LAT) * MY)]);
const crossings = osm.filter((e) => e.tags.footway === 'crossing' && e.tags.crossing !== 'unmarked').map((e) => flat(e.geometry)).filter((p) => Math.hypot(p[0], p[1]) < 900);
const city = JSON.parse(readFileSync(OUT, 'utf8'));
writeFileSync(OUT, JSON.stringify({...city, crossings}));
console.log('crossings', crossings.length);

// --- the line: shortest way over the tracks that belong to the train's route ---------------------------------------------------
const members = read(relationFile).flatMap((r) => r.members).filter((m) => m.type === 'way' && m.geometry && !/platform/.test(m.role));
const id = (p: {lat: number; lon: number}) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`, node = new Map<string, {lat: number; lon: number; to: Map<string, number>}>();
const metres = (a: any, b: any) => Math.hypot((a.lat - b.lat) * MY, (a.lon - b.lon) * MX);
for (const m of members) m.geometry.filter(Boolean).forEach((p: any, i: number, g: any[]) => {
	if (!node.has(id(p))) node.set(id(p), {...p, to: new Map()});
	if (i) { const a = node.get(id(g[i - 1]))!, b = node.get(id(p))!, d = metres(a, b); a.to.set(id(p), d); b.to.set(id(g[i - 1]), d); }
});
// where the relation has a hole or changes track, a short jump from the end of a piece is allowed, at a price
const all = [...node], JUMP = 90;
for (const m of members) { const g = m.geometry.filter(Boolean); for (const e of [g[0], g[g.length - 1]]) { const a = node.get(id(e))!; for (const [k, n] of all) if (n !== a && Math.abs(n.lat - e.lat) < 0.001) { const d = metres(e, n); if (d < JUMP && !a.to.has(k)) { a.to.set(k, d * 4); n.to.set(id(e), d * 4); } } } }
const near = (lat: number, lon: number) => [...node].reduce((b, [k, n]) => { const d = metres(n, {lat, lon}); return d < b.d ? {k, d} : b; }, {k: '', d: 1e9});
const A = near(LAT, LON), B = near(35.3368, 139.447);
const dist = new Map([[A.k, 0]]), prev = new Map<string, string>(), todo = new Set([A.k]);
while (todo.size) {
	let k = '', d = 1e9; for (const q of todo) if (dist.get(q)! < d) { d = dist.get(q)!; k = q; }
	todo.delete(k); if (k === B.k) break;
	for (const [q, l] of node.get(k)!.to) if (d + l < (dist.get(q) ?? 1e9)) { dist.set(q, d + l); prev.set(q, k); todo.add(q); }
}
if (!prev.has(B.k)) throw new Error('no way over the tracks');
const way: {lat: number; lon: number}[] = []; for (let k: string | undefined = B.k; k; k = prev.get(k)) way.unshift(node.get(k)!);
// a point every 60 m is enough from the air
const thin = way.filter((p, i, a) => { if (i === 0 || i === a.length - 1) return true; const last = (a as any).last ?? a[0]; if (metres(p, last) < 60) return false; (a as any).last = p; return true; });
writeFileSync('src/approach/line.json', JSON.stringify({m: Math.round(way.reduce((s, p, i) => s + (i ? metres(p, way[i - 1]) : 0), 0)), p: thin.map((p) => [Number(p.lat.toFixed(5)), Number(p.lon.toFixed(5))])}));
console.log('line', (dist.get(B.k)! / 1000).toFixed(1), 'km with the price of the jumps,', thin.length, 'points; ends off by', A.d.toFixed(0), B.d.toFixed(0), 'm');
