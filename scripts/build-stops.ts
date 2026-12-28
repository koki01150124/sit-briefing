/**
 * What stands round four stations between Shibuya and Tsujido -> public/data/stops.json
 *   node scripts/build-stops.ts <folder with kosugi.json yokohama.json ofuna.json fujisawa.json>
 * Overpass answers ([out:json]; ... out tags geom;) round the places in src/approach/transit.ts: way[building](around:420), way[railway~"^(rail|subway|light_rail)$"](around:900),
 * way[railway=platform](around:400), way[highway~"^(primary|secondary|tertiary|trunk|residential|unclassified)$"](around:420). Heights that OSM does not have are assumed.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {CAMS} from '../src/approach/stops.ts';
const r1 = (n: number) => Math.round(n * 10) / 10, open = (t: any) => !(t.tunnel && t.tunnel !== 'no') && !(Number(t.layer) < 0);
const out = CAMS.map(({file, lat, lon}) => {
	const MX = 111320 * Math.cos((lat * Math.PI) / 180), e = (JSON.parse(readFileSync(`${process.argv[2]}/${file}.json`, 'utf8')).elements as any[]).filter((x) => x.geometry && open(x.tags));
	const flat = (x: any) => x.geometry.flatMap((p: any) => [r1((p.lon - lon) * MX), r1(-(p.lat - lat) * 110940)]) as number[];
	const size = (p: number[]) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; };
	const buildings = e.filter((x) => x.tags.building && !/roof|train_station/.test(x.tags.building)).map((x) => { let p = flat(x).slice(0, -2); const a = size(p); if (a < 0) p = Array.from({length: p.length / 2}, (_, i) => [p[p.length - 2 - 2 * i], p[p.length - 1 - 2 * i]]).flat(); return {p, h: r1(parseFloat(x.tags.height) || (parseFloat(x.tags['building:levels']) || (Math.abs(a) > 1500 ? 7 : Math.abs(a) > 400 ? 5 : 2.5)) * 3.3), s: 0}; }).filter((b) => b.p.length >= 6);
	return {file, buildings, rails: e.filter((x) => x.tags.railway && x.tags.railway !== 'platform').map(flat), platforms: e.filter((x) => x.tags.railway === 'platform').map(flat), roads: e.filter((x) => x.tags.highway).map(flat)};
});
writeFileSync('public/data/stops.json', JSON.stringify(out));
console.log(out.map((o) => [o.file, o.buildings.length, Math.max(...o.buildings.map((b) => b.h)), o.rails.length, o.platforms.length].join(' ')));
