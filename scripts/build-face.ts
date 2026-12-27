/**
 * The face on the comm line, from the ICT-FaceKit light model (MIT, USC Institute for Creative Technologies).
 *   node scripts/build-face.ts <folder with the .obj files> [out file] [identity weights: 0:1.2,3:-0.5]
 * Keeps face, head, mouth, upper teeth and eyes; adds per-vertex skin / lips / brows / hair and hollows; mixes a face that is nobody's.
 */
import {readFileSync, writeFileSync} from 'node:fs';
const [dir, out = 'public/face/face.bin', mix = '0:0'] = process.argv.slice(2);
const read = (n: string) => { const p: number[] = [], f: number[][] = []; for (const l of readFileSync(`${dir}/${n}.obj`, 'utf8').split('\n')) { if (l.startsWith('v ')) p.push(...l.slice(2).trim().split(/\s+/).slice(0, 3).map(Number)); else if (l.startsWith('f ')) f.push(l.slice(2).trim().split(/\s+/).map((x) => Number(x.split('/')[0]) - 1)); } return {p: Float64Array.from(p), f}; };
const base = read('generic_neutral_mesh'), P = base.p.slice();
for (const w of mix.split(',')) { const [i, k] = w.split(':').map(Number); if (!k) continue; const d = read(`identity${String(i).padStart(3, '0')}`).p; for (let j = 0; j < P.length; j++) P[j] += (d[j] - base.p[j]) * k; }
/** first, last vertex, material: 0 skin 1 inside of the mouth 2 teeth 3 left eye 4 right eye */
const PARTS = [[0, 11247, 0], [11248, 14061, 1], [17039, 21450, 2], [21451, 23020, 3], [23021, 24590, 4]];
const part = (v: number) => PARTS.findIndex(([a, b]) => v >= a && v <= b);
const map = new Int32Array(P.length / 3).fill(-1), keep: number[] = [], idx: number[] = [];
for (const f of base.f) { if (part(f[0]) < 0) continue; for (const v of f) if (map[v] < 0) { map[v] = keep.length; keep.push(v); } for (let i = 1; i < f.length - 1; i++) idx.push(map[f[0]], map[f[i]], map[f[i + 1]]); }
const n = keep.length, at = (v: number) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
// landmarks (Multi-PIE 68)
const LM = [1225, 1888, 1052, 367, 1719, 1722, 2199, 1447, 966, 3661, 4390, 3927, 3924, 2608, 3272, 4088, 3443, 268, 493, 1914, 2044, 1401, 3615, 4240, 4114, 2734, 2509, 978, 4527, 4942, 4857, 1140, 2075, 1147, 4269, 3360, 1507, 1542, 1537, 1528, 1518, 1511, 3742, 3751, 3756, 3721, 3725, 3732, 5708, 5695, 2081, 0, 4275, 6200, 6213, 6346, 6461, 5518, 5957, 5841, 5702, 5711, 5533, 6216, 6207, 6470, 5517, 5966];
const lm = LM.map(at), mean = (a: number[][]) => a.reduce((s, p) => s.map((x, i) => x + p[i] / a.length), [0, 0, 0]);
// normals, neighbours
const nor = new Float64Array(n * 3), nb: Set<number>[] = Array.from({length: n}, () => new Set());
for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], [A, B, C] = [a, b, c].map((v) => at(keep[v])), u = B.map((x, k) => x - A[k]), w = C.map((x, k) => x - A[k]), q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) nor[v * 3 + k] += q[k]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
for (let i = 0; i < n; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) nor[i * 3 + k] /= l; }
// hollows: how far a point lies below the average of its surroundings
let hollow = Float64Array.from({length: n}, (_, i) => { const p = at(keep[i]), m = mean([...nb[i]].map((v) => at(keep[v]))); return m.reduce((s, x, k) => s + (x - p[k]) * nor[i * 3 + k], 0); });
for (let r = 0; r < 6; r++) hollow = hollow.map((v, i) => { let s = v; for (const j of nb[i]) s += hollow[j]; return s / (nb[i].size + 1); });
const eyes = [mean(lm.slice(36, 42)), mean(lm.slice(42, 48))], ed = Math.hypot(eyes[0][0] - eyes[1][0], eyes[0][1] - eyes[1][1]), mid = mean(eyes), S = ed / 6.4;
const inside = (poly: number[][], x: number, y: number) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i][1] > y !== poly[j][1] > y && x < ((poly[j][0] - poly[i][0]) * (y - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) r = !r; return r; };
const seg = (line: number[][], x: number, y: number) => { let d = 1e9, t = 0; for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], [bx, by] = line[i], L = (bx - ax) ** 2 + (by - ay) ** 2, k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L)), q = Math.hypot(ax + (bx - ax) * k - x, ay + (by - ay) * k - y); if (q < d) { d = q; t = (i - 1 + k) / (line.length - 1); } } return {d, t}; };
const ss = (x: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const lips = lm.slice(48, 60), brows = [lm.slice(17, 22), lm.slice(22, 27).reverse()];
const C = [mid[0], mid[1] + 1.5 * S, mid[2] - 8.5 * S], attr = new Float32Array(n * 4); // material, lips, brow, hair
for (let i = 0; i < n; i++) {
	const m = PARTS[part(keep[i])][2], [x, y, z] = at(keep[i]); attr[i * 4] = m;
	if (m) continue;
	const front = z > mid[2] - 4 * S;
	if (front) {
		const l = seg([...lips, lips[0]], x, y); attr[i * 4 + 1] = inside(lips, x, y) ? 0.55 + 0.45 * ss(l.d, 0, 0.15 * S) : 0.55 * (1 - ss(l.d, 0, 0.12 * S));
		for (const b of brows) { const q = seg(b, x, y), w = (0.16 + 0.22 * q.t) * S; attr[i * 4 + 2] = Math.max(attr[i * 4 + 2], 1 - ss(q.d, w * 0.6, w * 1.5)); } // t: 0 outer end, 1 at the nose
	}
	const az = Math.abs((Math.atan2(x - C[0], z - C[2]) * 180) / Math.PI), el = (Math.atan2(y - C[1], Math.hypot(x - C[0], z - C[2])) * 180) / Math.PI;
	const line = az < 35 ? 38 - az * 0.05 : az < 62 ? 36 - ((az - 35) / 27) * 14 : az < 80 ? 22 - ((az - 62) / 18) * 32 : az < 100 ? -10 : -34;
	attr[i * 4 + 3] = ss(el, line - 2.5, line + 4);
}
// hair has some body
const V = new Float32Array(n * 3);
for (let i = 0; i < n; i++) { const p = at(keep[i]), h = attr[i * 4 + 3]; for (let k = 0; k < 3; k++) V[i * 3 + k] = (p[k] - mid[k] + nor[i * 3 + k] * h * 0.75 * S) / S; }
const SHAPES = ['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthStretch', 'mouthLowerDown', 'mouthUpperUp', 'mouthClose', 'mouthPress', 'mouthFrown', 'mouthSmile_L', 'eyeBlink', 'eyeSquint', 'browDown', 'browInnerUp', 'browInnerUp_L'];
const deltas = SHAPES.map((s) => { const names = /_L$|jawOpen|Funnel|Pucker|Close/.test(s) ? [s] : [`${s}_L`, `${s}_R`], o = new Float32Array(n * 3); for (const nm of names) { const d = read(nm).p; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] += (d[keep[i] * 3 + k] - base.p[keep[i] * 3 + k]) / S; } return o; });
const eye = [3, 4].map((m) => { const q = mean([...Array(n).keys()].filter((i) => attr[i * 4] === m).map((i) => [...V.slice(i * 3, i * 3 + 3)])); const r = Math.max(...[...Array(n).keys()].filter((i) => attr[i * 4] === m).map((i) => V[i * 3 + 2])) - q[2]; return [...q, r]; });
const peak = Math.max(...deltas.flatMap((d) => [...d].reduce((a, x) => Math.max(a, Math.abs(x)), 0)));
const head = Buffer.from(JSON.stringify({n, tri: idx.length, shapes: SHAPES, peak, eye, box: [0, 1, 2].map((k) => [Math.min(...Array.from({length: n}, (_, i) => V[i * 3 + k])), Math.max(...Array.from({length: n}, (_, i) => V[i * 3 + k]))])}).padEnd(1024));
const f32 = (a: Float32Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength), i16 = (d: Float32Array) => Buffer.from(Int16Array.from(d, (x) => Math.round((x / peak) * 32767)).buffer);
writeFileSync(out, Buffer.concat([head, f32(V), f32(attr), f32(Float32Array.from(hollow, (h) => h / S)), Buffer.from(Uint32Array.from(idx).buffer), ...deltas.map(i16)]));
console.log(out, n, 'vertices', idx.length / 3, 'triangles', head.toString().trim().slice(-230));
