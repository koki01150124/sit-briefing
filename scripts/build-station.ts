/**
 * Inside of Tsujido Station -> src/station/station.json
 *   node scripts/build-station.ts [overpass answer.json]     (without a file it asks the Overpass API)
 *
 * From OpenStreetMap (ODbL): platform, free passage and its width, stairs, escalators, lifts, ticket gate node.
 * From PLATEAU (public/data/campus.json): the station building over the tracks and the roofs the way passes under.
 * Metres round the station node, x = east, z = south; `origin` = that node in the frame of campus.json.
 */
import {readFileSync, writeFileSync} from 'node:fs';
const LAT = 35.3368525, LON = 139.447065, LAT0 = 35.325, LON0 = 139.4519; // station node; origin of campus.json (src/sites/campus.ts)
const MY = 110940, MX = 111320 * Math.cos((LAT0 * Math.PI) / 180), r1 = (n: number) => Math.round(n * 10) / 10;
const near = `(around:120,${LAT},${LON})`;
const query = `[out:json][timeout:40];(way${near}[railway=platform][ref];way${near}[highway~"footway|steps"][bridge];way${near}[highway=steps];node${near}[highway=elevator];node${near}[railway=train_station_entrance];);out body geom;`;
type El = {type: string; id: number; lat?: number; lon?: number; tags?: Record<string, string>; geometry?: {lat: number; lon: number}[]};
const ask = async () => {
	const r = await fetch('https://overpass-api.de/api/interpreter', {method: 'POST', headers: {'user-agent': 'curl/8', 'content-type': 'application/x-www-form-urlencoded'}, body: `data=${encodeURIComponent(query)}`});
	if (!r.ok) throw new Error(`Overpass ${r.status}`);
	return r.json();
};
const d = (process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : await ask()) as {osm3s: {timestamp_osm_base: string}; elements: El[]};
const at = (g: {lat: number; lon: number}): [number, number] => [r1((g.lon - LON) * MX), r1(-(g.lat - LAT) * MY)];
const line = (e: El) => e.geometry!.flatMap(at), T = (e: El) => e.tags ?? {};
const ways = d.elements.filter((e) => e.type === 'way'), nodes = d.elements.filter((e) => e.type === 'node');
const steps = ways.filter((e) => T(e).highway === 'steps').map((e) => ({id: e.id, p: line(e), w: Number(T(e).width ?? 0), moving: !!T(e).conveying}));
const paths = ways.filter((e) => T(e).highway === 'footway' && T(e).bridge).map((e) => ({id: e.id, p: line(e), w: Number(T(e).width ?? 0)}));
const platform = ways.find((e) => T(e).railway === 'platform' && T(e).ref === '1;2'), gate = nodes.find((e) => T(e).railway === 'train_station_entrance');
if (!platform || !gate) throw new Error('platform or ticket gate missing in the answer');

const origin = [r1((LON - LON0) * MX), r1(-(LAT - LAT0) * MY)];
const city = JSON.parse(readFileSync('public/data/campus.json', 'utf8')) as {buildings: {p: number[]; h: number}[]};
const has = (p: number[], [x, z]: [number, number]) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const [ax, az, bx, bz] = [p[j] - origin[0], p[j + 1] - origin[1], p[i] - origin[0], p[i + 1] - origin[1]]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; };
// the building the passage runs through: the one that holds the ticket gate
const [gx, gz] = at({lat: gate.lat!, lon: gate.lon!});
const holds = (p: number[]) => has(p, [gx, gz]);
const b = city.buildings.findIndex((x) => holds(x.p));
if (b < 0) throw new Error('station building not found in campus.json');
// blocks that stand where one can walk: platform roofs, stair roofs, the canopy in front of the south exit
const walk: [number, number][] = [];
for (let x = -210; x < 95; x += 5) walk.push([x, -0.5 - 0.0555 * x]);
for (const id of [560333291, 560333289, 560333290, 560333285]) { const p = (ways.find((w) => w.id === id) ?? (() => { throw new Error(`way ${id} missing`); })()).geometry!.map(at); for (let i = 1; i < (id === 560333285 ? 3 : p.length); i++) for (let k = 0; k <= 1; k += 0.05) walk.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]); }
for (let z = 11; z < 36; z += 0.5) walk.push([40, z]);
const cover = city.buildings.flatMap((x, i) => (Math.abs(x.p[0] - origin[0]) < 400 && Math.abs(x.p[1] - origin[1]) < 200 && walk.some((q) => has(x.p, q)) ? [{i, h: x.h, p: x.p.map((v, k) => r1(v - origin[k % 2]))}] : []));
const out = {
	source: `OpenStreetMap contributors, ODbL, ${d.osm3s.timestamp_osm_base}; building: Project PLATEAU`, origin,
	platform: {id: platform.id, p: line(platform)}, gate: {id: gate.id, p: [gx, gz]}, steps, paths, lifts: nodes.filter((e) => T(e).highway === 'elevator').map((e) => at({lat: e.lat!, lon: e.lon!})),
	building: b, cover,
};
writeFileSync('src/station/station.json', JSON.stringify(out));
console.log(`steps ${steps.length} (${steps.filter((s) => s.moving).length} moving), passages ${paths.length}, lifts ${out.lifts.length}, PLATEAU blocks: ${cover.map((c) => `${c.i} (${c.h} m)`).join(', ')}`);
