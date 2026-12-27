/**
 * Photographs for the moments in which the real Shibuya shows through (src/approach/photo.ts):
 *   node scripts/build-photo.ts <work dir>   -> public/photo (needs ImageMagick and network; answers are kept in the work dir)
 * Buildings: Project PLATEAU, 渋谷区 2025, 3D Tiles LOD2 with the photographs on their walls and roofs, the tiles within 450 m of the station.
 * Ground: GSI tiles 全国最新写真(シームレス), in colour.
 */
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {LAT, LON} from '../src/approach/geo.ts';
import {heightOf} from '../src/approach/relief.ts';

const work = path.resolve(process.argv[2]), OUT = path.resolve('public/photo'), MY = 110940, MX = 111320 * Math.cos((LAT * Math.PI) / 180), deg = 180 / Math.PI;
const BASE = 'https://assets.cms.plateau.reearth.io/assets/16/b016d3-42ef-4428-ad99-d229310b39fd/13113_shibuya-ku_pref_2025_citygml_1_op_bldg_3dtiles_13113_shibuya-ku_lod2/', GSI = 'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/';
mkdirSync(path.join(work, 'tiles'), {recursive: true}); mkdirSync(OUT, {recursive: true});
const kept = async (url: string, name: string) => {
	const f = path.join(work, name); if (existsSync(f)) return readFileSync(f);
	const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); const b = Buffer.from(await r.arrayBuffer()); writeFileSync(f, b); return b;
};
const inTurn = async <T, U>(list: T[], n: number, f: (x: T, i: number) => Promise<U>) => { const out: U[] = []; let k = 0; await Promise.all(Array.from({length: n}, async () => { while (k < list.length) { const i = k++; out[i] = await f(list[i], i); } })); return out; };

// --- ground ---------------------------------------------------------------------------------------------------------------------
/** zoom, first tile, tiles across; the same numbers as in src/approach/photo.ts */
for (const [z, x0, y0, n, name] of [[17, 116394, 51617, 12, 'wide'], [18, 232795, 103242, 8, 'near']] as const) {
	const list = Array.from({length: n * n}, (_, i) => [x0 + (i % n), y0 + Math.floor(i / n)]);
	await inTurn(list, 6, ([x, y]) => kept(`${GSI}${z}/${x}/${y}.jpg`, `tiles/${z}_${x}_${y}.jpg`));
	const rows = Array.from({length: n}, (_, r) => { const f = path.join(work, `row${r}.png`); execFileSync('convert', [...list.slice(r * n, r * n + n).map(([x, y]) => path.join(work, `tiles/${z}_${x}_${y}.jpg`)), '+append', f]); return f; });
	execFileSync('convert', [...rows, '-append', '-resize', '2048x2048', '-quality', '84', path.join(OUT, `${name}.jpg`)]);
}

// --- buildings ------------------------------------------------------------------------------------------------------------------
type Node = {content?: {uri?: string; url?: string}; geometricError: number; boundingVolume: {region: number[]}; children?: Node[]};
const leaves: string[] = [], look = (n: Node) => {
	const [w, s, e, t] = n.boundingVolume.region.map((v) => v * deg), x = Math.max(0, w - LON, LON - e) * MX, y = Math.max(0, s - LAT, LAT - t) * MY;
	if (Math.hypot(x, y) > 450) return;
	if (!n.children?.length) { const c = n.content?.uri ?? n.content?.url; if (c) leaves.push(c); } else n.children.forEach(look);
};
look(JSON.parse((await kept(`${BASE}tileset.json`, 'tileset.json')).toString()).root);
const files = await inTurn(leaves, 6, (c) => kept(BASE + c, path.basename(c)));
const town = JSON.parse(readFileSync('public/data/shibuya.json', 'utf8')), land = heightOf(JSON.parse(readFileSync('public/data/relief.json', 'utf8')));

const source = readFileSync('node_modules/three/examples/jsm/libs/draco/draco_decoder.js', 'utf8');
const draco = await new Function('module', 'exports', 'require', '__dirname', `${source};return DracoDecoderModule;`)({}, {}, createRequire(import.meta.url), work)();
/** Latitude, longitude, height over the ellipsoid. */
const geodetic = (x: number, y: number, z: number) => {
	const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), p = Math.hypot(x, y); let la = Math.atan2(z, p * (1 - e2)), h = 0;
	for (let i = 0; i < 6; i++) { const N = a / Math.sqrt(1 - e2 * Math.sin(la) ** 2); h = p / Math.cos(la) - N; la = Math.atan2(z, p * (1 - (e2 * N) / (N + h))); }
	return [la * deg, Math.atan2(y, x) * deg, h];
};
const parts: Buffer[] = [], groups: {v: number; tex: string}[] = [], roofs: [number, number][] = []; let V = 0, I = 0;
leaves.forEach((name, t) => {
	const b = files[t], [a0, a1, a2, a3] = [12, 16, 20, 24].map((o) => b.readUInt32LE(o)), glb = b.subarray(28 + a0 + a1 + a2 + a3), jl = glb.readUInt32LE(12), j = JSON.parse(glb.toString('utf8', 20, 20 + jl)), bin = glb.subarray(28 + jl);
	const view = (i: number) => { const v = j.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
	const prim = j.meshes[0].primitives.find((p: any) => p.attributes.TEXCOORD_0 !== undefined), ext = prim.extensions.KHR_draco_mesh_compression, data = view(ext.bufferView), ids = ext.attributes;
	const dec = new draco.Decoder(), mesh = new draco.Mesh(), st = dec.DecodeArrayToMesh(new Int8Array(data), data.length, mesh); if (!st.ok()) throw new Error(st.error_msg());
	const n = mesh.num_points(), F = mesh.num_faces(), get = (id: number, c: number) => { const arr = new draco.DracoFloat32Array(), out = new Float32Array(n * c); dec.GetAttributeFloatForAllPoints(mesh, dec.GetAttributeByUniqueId(mesh, id), arr); for (let i = 0; i < n * c; i++) out[i] = arr.GetValue(i); return out; };
	const P = get(ids.POSITION, 3), UV = get(ids.TEXCOORD_0, 2), B = get(ids._BATCHID, 1), [cx, cy, cz] = j.extensions.CESIUM_RTC.center;
	// glTF: y up; the tiles: z up, earth-centred
	const xyz = new Float64Array(n * 3), low = new Map<number, number>(), foot = new Map<number, number>();
	for (let i = 0; i < n; i++) { const [la, lo, h] = geodetic(P[i * 3] + cx, -P[i * 3 + 2] + cy, P[i * 3 + 1] + cz); xyz.set([(lo - LON) * MX, h, -(la - LAT) * MY], i * 3); low.set(B[i], Math.min(low.get(B[i]) ?? 1e9, h)); }
	// each building stands where ours does: on the lowest land under it
	for (let i = 0; i < n; i++) if (xyz[i * 3 + 1] < low.get(B[i])! + 6) foot.set(B[i], Math.min(foot.get(B[i]) ?? 1e9, land(xyz[i * 3], xyz[i * 3 + 2])));
	const p = new Int16Array(n * 4), uv = new Uint16Array(n * 2), ix = new Uint32Array(F * 3), tri = new draco.DracoInt32Array();
	for (let i = 0; i < n; i++) { p.set([xyz[i * 3] * 40, (xyz[i * 3 + 1] - low.get(B[i])!) * 40, xyz[i * 3 + 2] * 40, foot.get(B[i])! * 40].map((v) => { const q = Math.round(v); if (Math.abs(q) > 32767) throw new Error('out of range'); return q; }), i * 4); uv.set([UV[i * 2], UV[i * 2 + 1]].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 65535)), i * 2); }
	for (let f = 0; f < F; f++) {
		dec.GetFaceFromMesh(mesh, f, tri); const q = [0, 1, 2].map((k) => tri.GetValue(k)); ix.set(q, f * 3);
		const [u, v, w] = q.map((k) => [xyz[k * 3], xyz[k * 3 + 1], xyz[k * 3 + 2]]), up = Math.abs((v[0] - u[0]) * (w[2] - u[2]) - (v[2] - u[2]) * (w[0] - u[0])) / 2;
		if (up > 6 && u[1] > low.get(B[q[0]])! + 2) roofs.push([(u[0] + v[0] + w[0]) / 3, (u[2] + v[2] + w[2]) / 3]);
	}
	const tex = `b${t}.jpg`, img = path.join(work, `${t}.webp`), d = Math.min(...Array.from({length: n}, (_, i) => Math.hypot(xyz[i * 3] + 74, xyz[i * 3 + 2] + 111))), size = d < 60 ? 2048 : 1024; writeFileSync(img, view(j.images[0].bufferView));
	execFileSync('convert', [img, '-filter', 'Box', '-resize', `${size}x${size}`, '-quality', '82', path.join(OUT, tex)]);
	const P2 = new Int16Array(F * 12), U2 = new Uint16Array(F * 6); ix.forEach((q, i) => { P2.set(p.subarray(q * 4, q * 4 + 4), i * 4); U2.set(uv.subarray(q * 2, q * 2 + 2), i * 2); });
	parts.push(Buffer.from(P2.buffer), Buffer.from(U2.buffer)); groups.push({v: F * 3, tex}); V += n; I += F * 3;
});
// buildings of ours that have a photographed one in their place
const covered: number[] = []; town.buildings.forEach((b: {p: number[]}, k: number) => {
	const p = b.p; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
	if (Math.hypot(x0, z0) > 1100) return;
	if (roofs.some(([x, z]) => { if (x < x0 || x > x1 || z < z0 || z > z1) return false; let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; })) covered.push(k);
});
writeFileSync(path.join(OUT, 'mesh.bin'), Buffer.concat(parts)); writeFileSync(path.join(OUT, 'mesh.json'), JSON.stringify({groups, covered}));
console.log(leaves.length, 'tiles', V, 'corners', I / 3, 'faces;', covered.length, 'of our buildings covered');
