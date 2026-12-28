/**
 * The railways round Tokyo and the search for the way to Tsujido -> public/data/network.json
 *   node scripts/build-network.ts <N02-24_RailroadSection.geojson> <N02-24_Station.geojson> <tracks.json>
 * tracks.json: Overpass, [out:json];way[railway~"^(rail|subway|light_rail|monorail)$"](around:2600,35.6585,139.7013);out tags geom; -> which line the tracks on the ground in Shibuya belong to
 * Source: 国土数値情報 鉄道データ (N02, 2024), https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-24/N02-24_GML.zip, folder UTF-8.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {LAT, LON} from '../src/approach/geo.ts';
import {NO_COLOUR, SHONAN_SHINJUKU, TOKAIDO as ORANGE, TOYOKO, YAMANOTE, colourOf} from '../src/approach/linecolours.ts';
import line from '../src/approach/line.json' with {type: 'json'};

const [railFile, stationFile, trackFile] = process.argv.slice(2), read = (f: string) => JSON.parse(readFileSync(f, 'utf8')).features as any[];
type P = [number, number]; // lon, lat as in the file
const BOX = [137.9, 34.5, 141.4, 37.3], within = (p: P) => p[0] > BOX[0] && p[0] < BOX[2] && p[1] > BOX[1] && p[1] < BOX[3];
const MY = 110940, MX = 111320 * Math.cos((35.5 * Math.PI) / 180), metres = (a: P, b: P) => Math.hypot((a[0] - b[0]) * MX, (a[1] - b[1]) * MY), key = (p: P) => p.join();
const rails = read(railFile).filter((f) => f.geometry.coordinates.some(within)), stops = read(stationFile).filter((f) => within(f.geometry.coordinates[0]));

type Node = {p: P; to: {k: string; d: number; line: string}[]};
const node = new Map<string, Node>(), at = (p: P) => { const k = key(p); let n = node.get(k); if (!n) node.set(k, n = {p, to: []}); return n; };
const join = (a: P, b: P, d: number, l: string) => { at(a).to.push({k: key(b), d, line: l}); at(b).to.push({k: key(a), d, line: l}); };
const name = (f: any) => `${f.properties.N02_004} ${f.properties.N02_003}`;
let total = 0;
for (const f of rails) f.geometry.coordinates.forEach((p: P, i: number, g: P[]) => { if (i) { const d = metres(g[i - 1], p); total += d; join(g[i - 1], p, d, name(f)); } });
// sections of one line do not always share their end point: gaps up to 300 m are closed
const ends = new Map<string, P[]>();
for (const f of rails) { const g = f.geometry.coordinates; ends.set(name(f), [...(ends.get(name(f)) ?? []), g[0], g[g.length - 1]]); }
for (const [l, e] of ends) e.forEach((a, i) => { for (let j = i + 1; j < e.length; j++) { const d = metres(a, e[j]); if (d > 0 && d < 300) join(a, e[j], d, l); } });
// platforms of one station: a walk between them costs as much as 400 m on the train
const CHANGE = 400, group = new Map<string, any[]>();
for (const f of stops) { const g = f.properties.N02_005g; group.set(g, [...(group.get(g) ?? []), f]); }
for (const g of group.values()) for (let i = 1; i < g.length; i++) join(g[0].geometry.coordinates[0], g[i].geometry.coordinates[0], CHANGE, 'change');

const search = (from: string[], to: string[], use: (l: string) => boolean = () => true) => {
	const dist = new Map(from.map((k) => [k, 0])), prev = new Map<string, string>(), heap: [number, string][] = from.map((k) => [0, k]), goal = new Set(to); let end = '';
	const put = (x: [number, string]) => { heap.push(x); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
	const take = () => { const a = heap[0], z = heap.pop()!; if (heap.length) { heap[0] = z; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return a; };
	while (heap.length) { const [d, k] = take(); if (d > dist.get(k)!) continue; if (!end && goal.has(k)) end = k; for (const e of node.get(k)?.to ?? []) if (use(e.line) && d + e.d < (dist.get(e.k) ?? 1e12)) { dist.set(e.k, d + e.d); prev.set(e.k, k); put([d + e.d, e.k]); } }
	const way: P[] = []; for (let k: string | undefined = end; k; k = prev.get(k)) way.unshift(node.get(k)!.p);
	return {dist, way, m: dist.get(end) ?? NaN};
};
const stop = (jp: string, l = '') => stops.filter((f) => f.properties.N02_005 === jp && name(f).includes(l) && Math.abs(f.geometry.coordinates[0][1] - 35.55) < 0.4).flatMap((f) => f.geometry.coordinates.map(key)).filter((k) => node.has(k));
const all = search(stop('渋谷'), stop('辻堂'));

// the two other ways that a traveller would think of
const TOKAIDO = '東日本旅客鉄道 東海道線', leg = (a: string, b: string, l: string, w: string) => { const r = search(stop(a, l), stop(b, l), (x) => x.includes(w)); if (!r.way.length) throw new Error(`${a} ${b} ${l}`); return r; };
const two = [leg('渋谷', '横浜', '東横線', '東横線'), leg('横浜', '辻堂', TOKAIDO, TOKAIDO)], three = [leg('渋谷', '品川', '山手線', '山手線'), leg('品川', '辻堂', TOKAIDO, TOKAIDO)];
const thin = (p: P[], tol: number) => { const o = [0]; const go = (a: number, b: number) => { let w = 0, m = -1; const L = metres(p[a], p[b]) || 1, dx = ((p[b][0] - p[a][0]) * MX) / L, dy = ((p[b][1] - p[a][1]) * MY) / L; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - p[a][0]) * MX * dy - (p[i][1] - p[a][1]) * MY * dx); if (d > w) { w = d; m = i; } } if (w > tol) { go(a, m); go(m, b); } else o.push(b); }; go(0, p.length - 1); return o; };
const la = (p: P) => [Number(p[1].toFixed(4)), Number(p[0].toFixed(4))];
const route = (legs: {way: P[]; m: number}[], c: string[]) => { const w = legs.flatMap((l) => l.way), change = legs[0].way.length; return {c: thin(w, 40).map((i) => c[i < change ? 0 : 1]), m: Math.round(legs.reduce((s, l) => s + l.m, 0)), p: thin(w, 40).map((i) => la(w[i]))}; };
const routes = [{jp: '湘南新宿ライン', change: '直通', m: line.m, p: line.p, c: line.p.map(() => SHONAN_SHINJUKU)}, {jp: '東急東横線・東海道線', change: '横浜で乗換', ...route(two, [TOYOKO, ORANGE])}, {jp: '山手線・東海道線', change: '品川で乗換', ...route(three, [YAMANOTE, ORANGE])}];

/** 0 JR, 1 private railways, 2 under the streets and the rest */
const kind = (f: any) => (/旅客鉄道/.test(f.properties.N02_004) ? 0 : /地下鉄|東京都|交通局|モノレール|ゆりかもめ/.test(f.properties.N02_004 + f.properties.N02_003) ? 2 : 1);
/** N02 counts the line of the 埼京線 between Akabane and Omiya as 東北線: it runs west of this border (lat, lon). */
const WEST = [[35.782, 139.712], [35.80, 139.7], [35.828, 139.676], [35.846, 139.658], [35.859, 139.647], [35.884, 139.634], [35.9, 139.6285]];
const saikyo = (f: any) => { if (name(f) !== '東日本旅客鉄道 東北線') return false; const g = f.geometry.coordinates as P[], [lo, la] = g[g.length >> 1], i = WEST.findIndex((w) => w[0] > la); return i > 0 && lo < WEST[i - 1][1] + ((WEST[i][1] - WEST[i - 1][1]) * (la - WEST[i - 1][0])) / (WEST[i][0] - WEST[i - 1][0]); };
const colour = (f: any) => colourOf(saikyo(f) ? 'JR埼京線' : name(f));
/** Tracks in Shibuya; on the former goods line run the 湘南新宿ライン and the 埼京線. */
const MX0 = 111320 * Math.cos((LAT * Math.PI) / 180), tracks = (JSON.parse(readFileSync(trackFile, 'utf8')).elements as any[]).filter((e) => e.geometry && e.tags.name).map((e) => {
	const n = e.tags.name as string, c = /貨物線|埼京線/.test(n) ? SHONAN_SHINJUKU : /中央緩行線/.test(n) ? '#FFD400' : /中央本線/.test(n) ? '#F15A22' : colourOf(` ${n}`);
	return {c, p: e.geometry.flatMap((q: any) => [Math.round((q.lon - LON) * MX0 * 10) / 10, Math.round(-(q.lat - LAT) * MY * 10) / 10])};
});
const lines = rails.map((f) => { const g = f.geometry.coordinates as P[], keep = thin(g, 60); return {t: kind(f), c: colour(f), p: keep.map((i) => la(g[i])), d: keep.map((i) => Math.round(Math.min(9e6, all.dist.get(key(g[i])) ?? 9e6)))}; });
const stations = [...group.values()].map((g) => { const p = g[0].geometry.coordinates[0]; return [...la(p), Math.round(Math.min(9e6, all.dist.get(key(p)) ?? 9e6))]; });
writeFileSync('public/data/network.json', JSON.stringify({km: Math.round(total / 1000), names: new Set(rails.map(name)).size, found: Math.round(all.m), lines, stations, routes, tracks}));
const none = [...new Set(rails.filter((f) => colour(f) === NO_COLOUR).map(name))]; console.log('no colour on record:', none.length, none.join(', '), '| 埼京線', rails.filter(saikyo).length, '| tracks without', tracks.filter((t) => t.c === NO_COLOUR).length, 'of', tracks.length);
console.log({sections: lines.length, points: lines.reduce((s, l) => s + l.p.length, 0), stations: stations.length, km: Math.round(total / 1000), names: new Set(rails.map(name)).size, found: Math.round(all.m), reachedBeforeFound: stations.filter((s) => s[2] <= all.m).length}, routes.map((r) => [r.jp, r.m, r.p.length]), 'shibuya', LAT, LON);
