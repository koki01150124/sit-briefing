/** Footbridges, the expressway, signals, lamps, bus stops and trees (scripts/build-street.ts) as faces and outlines, in the form of the buildings; and the trains and cars. */
import * as THREE from 'three';
import {Path, lineGeometry, mulberry} from '../scene/city.ts';
import {fromHere} from './transfer.ts';

export type Street = {decks: {p: number[]; y: number[]; w: number; k: 'foot' | 'road'}[]; signals: number[][]; lamps: number[][]; stops: number[][]; trees: number[][]};
type P3 = [number, number, number];
export const buildStreet = (d: Street, land: (x: number, z: number) => number) => {
	const pos: number[] = [], nor: number[] = [], info: number[] = [], dist: number[] = [], lift: number[] = [], la: number[] = [], lb: number[] = [], lm: number[] = [], fa: number[] = [], fb: number[] = [], rnd = mulberry(4242);
	/** `foot` = where it stands on the land; without it every corner follows the ground under it */
	const face = (q: P3[], foot?: number) => {
		const u = q[1].map((v, i) => v - q[0][i]), w = q[q.length - 1].map((v, i) => v - q[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
		for (let i = 2; i < q.length; i++) for (const v of [q[0], q[i - 1], q[i]]) { pos.push(...v); nor.push(n[0] / l, n[1] / l, n[2] / l); info.push(0, 0, 8, -1); dist.push(Math.hypot(v[0], v[2])); lift.push(foot ?? land(v[0], v[2])); }
	};
	const line = (a: P3, b: P3, k: number, foot?: number) => { la.push(...a); lb.push(...b); lm.push(Math.hypot(a[0], a[2]), k); fa.push(foot ?? land(a[0], a[2])); fb.push(foot ?? land(b[0], b[2])); };

	for (const {p, y, w, k} of d.decks) {
		const road = k === 'road', thick = road ? 1.8 : 0.7, rail = road ? 1 : 1.15, side: P3[][] = [[], []], n = y.length; let run = 0;
		for (let i = 0; i < n; i++) {
			const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = p[b * 2] - p[a * 2], dz = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(dx, dz) || 1;
			for (const s of [0, 1]) side[s].push([p[i * 2] - ((s * 2 - 1) * dz * w) / 2 / l, y[i], p[i * 2 + 1] + ((s * 2 - 1) * dx * w) / 2 / l]);
		}
		const up = (v: P3, h: number): P3 => [v[0], v[1] + h, v[2]];
		for (let i = 1; i < n; i++) {
			const [a, b, c, e] = [side[0][i - 1], side[0][i], side[1][i], side[1][i - 1]], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
			face([a, e, c, b]);
			for (const [q, r] of [[a, b], [e, c]]) {
				face([up(q, -thick), up(r, -thick), r, q]); line(q, r, 0.9); line(up(q, -thick), up(r, -thick), 0.5); line(up(q, rail), up(r, rail), 0.8);
				const m = Math.max(1, Math.round(L / (road ? 12 : 3))); for (let j = 0; j <= m; j++) { const v = q.map((x, t) => x + ((r[t] - x) * j) / m) as P3; line(v, up(v, rail), 0.4); }
			}
			// pillars
			for (const every = road ? 32 : 18, end = run + L; run < end; run += every) { const j = 1 - (end - run) / L, x = (a[0] + c[0]) / 2 + (b[0] - a[0]) * (j - 0.5), z = (a[2] + c[2]) / 2 + (b[2] - a[2]) * (j - 0.5), h = a[1] + (b[1] - a[1]) * j - thick; if (h > 2) for (const s of road ? [-0.6, 0.6] : [-0.25, 0.25]) line([x + s, 0, z + s], [x + s, h, z + s], 0.6, land(x, z)); }
			run -= L;
		}
	}
	const post = (x: number, z: number, h: number, k: number) => line([x, 0, z], [x, h, z], k, land(x, z));
	const box = (x: number, y: number, z: number, a: number, b: number, h: number, k: number) => {
		const f = land(x, z), c: P3[] = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b]], t = c.map((q) => [q[0], y + h, q[2]] as P3);
		face([t[3], t[2], t[1], t[0]], f); c.forEach((q, i) => { const j = (i + 1) % 4; face([c[j], q, t[i], t[j]], f); line(t[i], t[j], k, f); line(q, t[i], k, f); line(q, c[j], k, f); });
	};
	for (const [x, z, nx, nz] of d.signals) { post(x, z, 6, 0.8); line([x, 5.6, z], [x + nx * 3.2, 5.6, z + nz * 3.2], 0.8, land(x, z)); box(x + nx * 2.6, 5.1, z + nz * 2.6, 0.2 + 0.5 * Math.abs(nx), 0.2 + 0.5 * Math.abs(nz), 0.45, 1); }
	for (const [x, z, nx, nz] of d.lamps) { post(x, z, 8.5, 0.7); line([x, 8.5, z], [x + nx * 2, 8.8, z + nz * 2], 0.9, land(x, z)); }
	for (const [x, z] of d.stops) { post(x, z, 2.6, 0.8); box(x, 1.7, z, 0.35, 0.08, 0.9, 0.9); }
	for (const [x, z] of d.trees) {
		const f = land(x, z), h = 5 + rnd() * 5, r = 1.3 + h * 0.17, a0 = rnd() * 6, N = 6; post(x, z, h * 0.35, 0.5);
		const ring = (y: number, q: number) => Array.from({length: N}, (_, i): P3 => { const a = a0 + (i / N) * Math.PI * 2, j = q * (0.85 + 0.3 * rnd()); return [x + Math.cos(a) * j, y, z + Math.sin(a) * j]; });
		const A = ring(h * 0.32, r * 0.55), B = ring(h * 0.58, r), C = ring(h * 0.86, r * 0.62), top: P3 = [x, h, z];
		for (let i = 0; i < N; i++) { const j = (i + 1) % N; face([A[j], A[i], B[i], B[j]], f); face([B[j], B[i], C[i], C[j]], f); face([C[j], C[i], top], f); line(B[i], B[j], 0.4, f); line(C[i], C[j], 0.45, f); line(B[i], C[i], 0.3, f); line(A[i], B[i], 0.22, f); line(C[i], top, 0.35, f); }
	}
	const F = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n), geo = new THREE.BufferGeometry(), lines = lineGeometry(new Float32Array(la), new Float32Array(lb), new Float32Array(lm));
	geo.setAttribute('position', F(pos, 3)); geo.setAttribute('normal', F(nor, 3)); geo.setAttribute('aInfo', F(info, 4)); geo.setAttribute('aDist', F(dist, 1)); geo.setAttribute('aLift', F(lift, 1));
	lines.setAttribute('aLift', new THREE.InstancedBufferAttribute(new Float32Array(fa), 1)); lines.setAttribute('aLiftB', new THREE.InstancedBufferAttribute(new Float32Array(fb), 1));
	return {geo, lines};
};
export const countStreet = (d: Street): [number, number][] => [...d.decks.map((q) => [fromHere(q.p[0], q.p[1]), 1]), ...[d.signals, d.lamps, d.stops, d.trees].flat().map((q) => [fromHere(q[0], q[1]), 1])] as [number, number][];

/** Pieces of track joined end to end, straight on where there is a choice. */
export const joined = (rails: number[][]) => {
	const left = rails.map((p) => [...p]), out: number[][] = [];
	while (left.length) {
		let p = left.pop()!;
		for (let turn = 0; turn < 2; turn++) {
			for (;;) {
				const n = p.length, ex = p[n - 2], ez = p[n - 1], dx = ex - p[n - 4], dz = ez - p[n - 3], l = Math.hypot(dx, dz) || 1; let best = 0.9, at = -1, flip = false;
				left.forEach((q, i) => { for (const f of [false, true]) { const m = q.length, a = f ? [q[m - 2], q[m - 1], q[m - 4], q[m - 3]] : [q[0], q[1], q[2], q[3]]; if (Math.hypot(a[0] - ex, a[1] - ez) > 0.6) continue; const ux = a[2] - a[0], uz = a[3] - a[1], c = (ux * dx + uz * dz) / l / (Math.hypot(ux, uz) || 1); if (c > best) { best = c; at = i; flip = f; } } });
				if (at < 0) break;
				let q = left.splice(at, 1)[0]; if (flip) q = Array.from({length: q.length / 2}, (_, i) => [q[q.length - 2 - i * 2], q[q.length - 1 - i * 2]]).flat();
				p = [...p, ...q.slice(2)];
			}
			p = Array.from({length: p.length / 2}, (_, i) => [p[p.length - 2 - i * 2], p[p.length - 1 - i * 2]]).flat();
		}
		out.push(p);
	}
	return out.map((p) => new Path(p)).sort((a, b) => b.len - a.len);
};
