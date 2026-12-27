/**
 * PLATEAU CityGML + OpenStreetMap -> public/data/city.json
 *
 *   node scripts/build-city.ts <gml dir> <osm.json> <osm-buildings.json> [out.json lat lon campus.json]
 *
 * Local frame: metres, origin = lat/lon (default: Tsujido station), x = east, z = south, y = up.
 * The terrain is flattened: every building stands on y = 0.
 */
import {createReadStream, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import path from 'node:path';

const [gmlDir, osmFile, osmBuildingsFile, outFile = 'public/data/city.json', lat0, lon0, campusFile] = process.argv.slice(2);
const LAT0 = Number(lat0 ?? 35.3368525);
const LON0 = Number(lon0 ?? 139.447065);
const RADIUS = Number(process.env.RADIUS ?? 1900), MAX_H = Number(process.env.MAX_H ?? 200);
const MY = 110940;
const MX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const project = (lat: number, lon: number): [number, number] => [
	(lon - LON0) * MX,
	-(lat - LAT0) * MY,
];
const r1 = (n: number) => Math.round(n * 10) / 10;

type Building = {p: number[]; h: number; s: 0 | 1};

const ringOf = (pts: [number, number][]): number[] | null => {
	const out: [number, number][] = [];
	for (const p of pts) {
		const q = out[out.length - 1];
		if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.35) out.push(p);
	}
	while (
		out.length > 1 &&
		Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.35
	)
		out.pop();
	// drop collinear points
	const clean = out.filter((b, i) => {
		const a = out[(i + out.length - 1) % out.length];
		const c = out[(i + 1) % out.length];
		const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
		return Math.abs(cross) > 0.15;
	});
	if (clean.length < 3) return null;
	let area = 0;
	clean.forEach((a, i) => {
		const b = clean[(i + 1) % clean.length];
		area += a[0] * b[1] - b[0] * a[1];
	});
	if (Math.abs(area) / 2 < 6) return null;
	if (area < 0) clean.reverse();
	return clean.flatMap((p) => [r1(p[0]), r1(p[1])]);
};

const readGml = async (file: string): Promise<Building[]> => {
	const res: Building[] = [];
	let pts: [number, number][] | null = null;
	let mh = 0;
	let zmin = Infinity;
	let zmax = -Infinity;
	let inLod0 = false;
	let inLod1 = false;
	for await (const line of createInterface({input: createReadStream(file)})) {
		if (line.includes('<bldg:Building ')) {
			pts = null;
			mh = 0;
			zmin = Infinity;
			zmax = -Infinity;
		} else if (line.includes('<bldg:measuredHeight')) {
			mh = Number(line.match(/>([-\d.]+)</)?.[1] ?? 0);
		} else if (line.includes('<bldg:lod0')) inLod0 = true;
		else if (line.includes('</bldg:lod0')) inLod0 = false;
		else if (line.includes('<bldg:lod1Solid')) inLod1 = true;
		else if (line.includes('</bldg:lod1Solid')) inLod1 = false;
		else if (line.includes('<gml:posList>') && (inLod0 || inLod1)) {
			const v = line.match(/>([^<]+)</)![1].trim().split(/\s+/).map(Number);
			if (inLod0 && !pts) {
				pts = [];
				for (let i = 0; i < v.length; i += 3) pts.push(project(v[i], v[i + 1]));
			}
			if (inLod1)
				for (let i = 2; i < v.length; i += 3) {
					zmin = Math.min(zmin, v[i]);
					zmax = Math.max(zmax, v[i]);
				}
		} else if (line.includes('</bldg:Building>') && pts) {
			const [cx, cz] = pts[0];
			if (Math.hypot(cx, cz) > RADIUS) continue;
			const solid = zmax - zmin;
			const h = mh > 0 ? mh : Number.isFinite(solid) ? solid : 0;
			const p = ringOf(pts);
			if (p && h > 1.5 && h < MAX_H) res.push({p, h: r1(h), s: 0});
		}
	}
	return res;
};

const files = readdirSync(gmlDir).filter((f) => f.endsWith('.gml'));
const plateau = (await Promise.all(files.map((f) => readGml(path.join(gmlDir, f))))).flat();

// OSM fills the Chigasaki side, which the Fujisawa dataset does not cover.
const cell = 12;
const occupied = new Set<string>();
for (const b of plateau) {
	let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
	for (let i = 0; i < b.p.length; i += 2) {
		x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]);
		z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]);
	}
	for (let x = Math.floor(x0 / cell); x <= Math.floor(x1 / cell); x++)
		for (let z = Math.floor(z0 / cell); z <= Math.floor(z1 / cell); z++) occupied.add(`${x},${z}`);
}
const osmB = JSON.parse(readFileSync(osmBuildingsFile, 'utf8')).elements as any[];
const fill: Building[] = [];
for (const e of osmB) {
	if (!e.geometry) continue;
	const pts = e.geometry.map((g: any) => project(g.lat, g.lon)) as [number, number][];
	const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
	const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
	if (Math.hypot(cx, cz) > RADIUS) continue;
	const gx = Math.floor(cx / cell);
	const gz = Math.floor(cz / cell);
	if (occupied.has(`${gx},${gz}`)) continue;
	const p = ringOf(pts);
	if (!p) continue;
	const levels = Number(e.tags['building:levels']);
	const jitter = ((e.id % 97) / 97) * 2.4;
	const h = Number(e.tags.height) || (levels ? levels * 3.1 + 0.8 : 5.8 + jitter);
	fill.push({p, h: r1(h), s: 1});
}

const WIDTH: Record<string, number> = {
	trunk: 18, primary: 16, secondary: 13, tertiary: 10, trunk_link: 7, primary_link: 7,
	unclassified: 6.5, residential: 5.2, living_street: 5, service: 3.6, pedestrian: 5,
	footway: 2, path: 1.5, steps: 2, cycleway: 2, track: 2.5,
};
const osm = JSON.parse(readFileSync(osmFile, 'utf8')).elements as any[];
const roads: {p: number[]; w: number; c: number}[] = [];
const rails: number[][] = [];
const platforms: number[][] = [];
for (const e of osm) {
	if (e.type !== 'way' || !e.geometry) continue;
	const all = e.geometry.map((g: any) => project(g.lat, g.lon)) as [number, number][];
	const flat = (a: [number, number][]) => a.flatMap((p) => [r1(p[0]), r1(p[1])]);
	if (e.tags.railway === 'rail') {
		// clip by runs
		let run: [number, number][] = [];
		for (const p of all) {
			if (Math.hypot(...p) < RADIUS * 1.35) run.push(p);
			else {
				if (run.length > 1) rails.push(flat(run));
				run = [];
			}
		}
		if (run.length > 1) rails.push(flat(run));
	} else if (e.tags.railway === 'platform' || e.tags.public_transport === 'platform') {
		if (Math.hypot(...all[0]) < 400) platforms.push(flat(all));
	} else if (e.tags.highway && WIDTH[e.tags.highway]) {
		if (!all.some((p) => Math.hypot(...p) < RADIUS)) continue;
		const w = WIDTH[e.tags.highway];
		roads.push({p: flat(all), w, c: w >= 10 ? 2 : w >= 5 ? 1 : 0});
	}
}

const buildings = [...plateau, ...fill];
const at = (lat: number, lon: number) => project(lat, lon).map(r1);

// --- optional campus layer: sea, beaches, site boundary, named buildings ---
let extra = {};
if (campusFile) {
	const el = JSON.parse(readFileSync(campusFile, 'utf8')).elements as any[];
	const pts = (e: any) => e.geometry.map((g: any) => project(g.lat, g.lon)) as [number, number][];
	const flat = (a: [number, number][]) => a.flatMap((p) => [r1(p[0]), r1(p[1])]);
	// coastline ways run with the water on their right; chain them end to end
	const ways = el.filter((e) => e.tags?.natural === 'coastline').map(pts);
	const key = (p: [number, number]) => p.map((v) => v.toFixed(1)).join();
	const starts = new Map(ways.map((w) => [key(w[0]), w]));
	const ends = new Set(ways.map((w) => key(w[w.length - 1])));
	let w: [number, number][] | undefined = ways.find((q) => !ends.has(key(q[0])));
	const coast: [number, number][] = [];
	while (w) { coast.push(...(coast.length ? w.slice(1) : w)); starts.delete(key(w[0])); w = starts.get(key(coast[coast.length - 1])); }
	const uni = el.find((e) => e.tags?.amenity === 'university');
	const centre = (p: number[]) => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [(x * 2) / p.length, (z * 2) / p.length]; };
	const hit = (p: number[], x: number, z: number) => { let r = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) r = !r; return r; };
	const site = flat(pts(uni));
	const named = el.filter((e) => e.tags?.building && /館$|センター$/.test(e.tags.name ?? '')).map((e) => {
		const p = ringOf(pts(e))!;
		// height comes from the PLATEAU volumes standing on the OSM footprint
		const on = plateau.filter((b) => { const [x, z] = centre(b.p); const c = centre(p); return hit(p, x, z) || hit(b.p, c[0], c[1]); });
		return {name: e.tags.name, p, h: Math.max(0, ...on.map((b) => b.h)), n: on.length, parts: on.map((b) => ({p: b.p, h: b.h}))};
	});
	extra = {coast: flat(coast), beaches: el.filter((e) => e.tags?.natural === 'beach').map((e) => flat(pts(e))), site, named};
	console.log('coast', coast.length, coast[0], coast[coast.length - 1], 'site', site.length / 2);
	for (const n of named) console.log(n.name, 'h', n.h, 'parts', n.n, 'centre', centre(n.p).map(Math.round));
}
mkdirSync('public/data', {recursive: true});
writeFileSync(outFile, JSON.stringify({buildings, roads, rails, platforms, ...extra}));

const inBox = (b: Building, x: number, z: number, r: number) => Math.hypot(b.p[0] - x, b.p[1] - z) < r;
console.log({plateau: plateau.length, osmFill: fill.length, roads: roads.length, rails: rails.length, platforms: platforms.length});
console.log('tallest', [...plateau].sort((a, b) => b.h - a.h).slice(0, 24).map((b) => `${b.h}m@${b.p[0]},${b.p[1]}`).join('  '));
console.log('tallest osm', [...fill].sort((a, b) => b.h - a.h).slice(0, 8).map((b) => `${b.h}m@${b.p[0]},${b.p[1]}`).join('  '));
const areaOf = (p: number[]) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(a / 2); };
console.log('largest', [...plateau].sort((a, b) => areaOf(b.p) - areaOf(a.p)).filter((b) => inBox(b, 0, 0, 900)).slice(0, 14).map((b) => `${areaOf(b.p) | 0}m2 h${b.h}@${b.p[0]},${b.p[1]}`).join('  '));
console.log('mall', at(35.3373, 139.4452), 'luz', at(35.33815, 139.4476), 'hospital', at(35.34078, 139.4443), 'platform', platforms.map((p) => p.slice(0, 4)));
