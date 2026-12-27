import earcut from 'earcut';
import * as THREE from 'three';

export type CityData = {
	buildings: {p: number[]; h: number; s: number}[];
	roads: {p: number[]; w: number; c: number}[];
	rails: number[][];
	platforms: number[][];
	coast?: number[];
	beaches?: number[][];
	site?: number[];
	named?: {name: string; p: number[]; h: number; parts: {p: number[]; h: number}[]}[];
};

/** Flat polygon on the ground. */
export const area = (p: number[]) => {
	const idx = earcut(p), v: number[] = [];
	for (const i of idx) v.push(p[i * 2], 0, p[i * 2 + 1]);
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
	return g;
};
/** Coastline (water to the south) closed far out at sea. */
export const seaOf = (c: number[]) => [-7000, c[1], ...c, 7000, c[c.length - 1] + 1500, 7000, 7000, -7000, 7000];

export const mulberry = (a: number) => () => {
	a |= 0; a = (a + 0x6d2b79f5) | 0;
	let t = Math.imul(a ^ (a >>> 15), 1 | a);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

class Buf {
	a: Float32Array; n = 0;
	constructor(size = 1 << 20) { this.a = new Float32Array(size); }
	push(...v: number[]) {
		if (this.n + v.length > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
		for (const x of v) this.a[this.n++] = x;
	}
	done() { return this.a.slice(0, this.n); }
}

const areaOf = (p: number[]) => {
	let a = 0;
	for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; }
	return a / 2;
};
const inside = (p: number[], x: number, z: number) => {
	let r = false;
	for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
		if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) r = !r;
	return r;
};

/** Solid faces and outline segments of all buildings. */
/** `land` = height of the ground at a place; then each building also carries the lowest height under it (aLift). */
export const buildCity = (data: CityData, pick: (index: number) => boolean = () => true, land?: (x: number, z: number) => number, /** bare blocks: no plant on the roofs, all edges alike */ plain = false, /** these get 2 added to their number */ marked?: Set<number>) => {
	const pos = new Buf(1 << 22), nor = new Buf(1 << 22), info = new Buf(1 << 22), dist = new Buf(1 << 21);
	const la = new Buf(1 << 21), lb = new Buf(1 << 21), lm = new Buf(1 << 21);
	const lift = new Buf(land ? 1 << 21 : 1), liftL = new Buf(land ? 1 << 20 : 1); let foot = 0;

	const extrude = (p: number[], y0: number, y1: number, H: number, d: number, seed: number, bright: number) => {
		const n = p.length / 2;
		const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number) => {
			pos.push(x, y, z); nor.push(nx, ny, nz); info.push(u, w, H, seed); dist.push(d); if (land) lift.push(foot);
		};
		for (let i = 0; i < n; i++) {
			const j = (i + 1) % n;
			const ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
			const L = Math.hypot(bx - ax, bz - az) || 1;
			const nx = (bz - az) / L, nz = -(bx - ax) / L;
			v(ax, y0, az, nx, 0, nz, 0, L); v(bx, y0, bz, nx, 0, nz, L, L); v(bx, y1, bz, nx, 0, nz, L, L);
			v(ax, y0, az, nx, 0, nz, 0, L); v(bx, y1, bz, nx, 0, nz, L, L); v(ax, y1, az, nx, 0, nz, 0, L);
			// outlines: roof, base, and verticals only at real corners
			la.push(ax, y1, az); lb.push(bx, y1, bz); lm.push(d, bright);
			la.push(ax, y0 + 0.05, az); lb.push(bx, y0 + 0.05, bz); lm.push(d, bright * (plain ? 0.8 : y0 === 0 ? 0.28 : 0.6));
			const h = (i + n - 1) % n;
			const px = ax - p[h * 2], pz = az - p[h * 2 + 1], pl = Math.hypot(px, pz) || 1;
			const turn = Math.abs(px * (bz - az) - pz * (bx - ax)) / (pl * L);
			if (turn > 0.35) { la.push(ax, y0, az); lb.push(ax, y1, az); lm.push(d, bright * (plain ? 1 : 0.62)); }
		}
		for (const i of earcut(p)) v(p[i * 2], y1, p[i * 2 + 1], 0, 1, 0, 0, 0);
		if (land) while (liftL.n < lm.n / 2) liftL.push(foot);
	};

	data.buildings.forEach((b, idx) => {
		if (!pick(idx)) return;
		const cx = b.p[0], cz = b.p[1];
		const d = Math.hypot(cx, cz);
		const rnd = mulberry(idx * 7919 + 13);
		const seed = rnd();
		// taller blocks read brighter than the low residential carpet
		const weight = (plain ? 0.62 : 0.36) + (plain ? 0.38 : 0.64) * Math.min(1, Math.max(0, (b.h - 5) / 20));
		if (land) { foot = 1e9; for (let i = 0; i < b.p.length; i += 2) foot = Math.min(foot, land(b.p[i], b.p[i + 1])); }
		extrude(b.p, 0, b.h, b.h, d, marked?.has(idx) ? seed + 2 : seed, weight);
		const area = areaOf(b.p);
		// procedural rooftop plant on larger blocks (dressing, not source data)
		if (!plain && area > 260 && b.h > 9 && d < 1300) {
			let best = 0, ang = 0;
			for (let i = 0; i < b.p.length; i += 2) {
				const j = (i + 2) % b.p.length;
				const L = Math.hypot(b.p[j] - b.p[i], b.p[j + 1] - b.p[i + 1]);
				if (L > best) { best = L; ang = Math.atan2(b.p[j + 1] - b.p[i + 1], b.p[j] - b.p[i]); }
			}
			let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
			for (let i = 0; i < b.p.length; i += 2) {
				x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]);
			}
			const want = Math.min(46, Math.round(area / 330) + 1);
			const placed: number[][] = [];
			for (let k = 0; k < want * 7 && placed.length < want; k++) {
				const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
				const hw = 1.6 + rnd() * 4, hd = 1.2 + rnd() * 2, hh = 1.4 + rnd() * 2.4;
				const c = Math.cos(ang), s = Math.sin(ang);
				const q = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, e]) => [x + a * c - e * s, z + a * s + e * c]);
				if (!q.every(([a, e]) => inside(b.p, x + (a - x) * 1.4, z + (e - z) * 1.4))) continue;
				if (placed.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2] + hw + 1)) continue;
				placed.push([x, z, hw]);
				extrude(q.flat(), b.h, b.h + hh, b.h + hh, d, -1, 0.34);
			}
		}
	});

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.BufferAttribute(pos.done(), 3));
	geo.setAttribute('normal', new THREE.BufferAttribute(nor.done(), 3));
	geo.setAttribute('aInfo', new THREE.BufferAttribute(info.done(), 4));
	geo.setAttribute('aDist', new THREE.BufferAttribute(dist.done(), 1));

	const lines = lineGeometry(la.done(), lb.done(), lm.done());
	if (land) { geo.setAttribute('aLift', new THREE.BufferAttribute(lift.done(), 1)); const l = new THREE.InstancedBufferAttribute(liftL.done(), 1); lines.setAttribute('aLift', l); lines.setAttribute('aLiftB', l); }
	return {geo, lines};
};

export const lineGeometry = (a: Float32Array, b: Float32Array, m: Float32Array) => {
	const g = new THREE.InstancedBufferGeometry();
	g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
	g.setIndex([0, 1, 2, 0, 2, 3]);
	g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 3));
	g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 3));
	g.setAttribute('aM', new THREE.InstancedBufferAttribute(m, 2));
	g.instanceCount = a.length / 3;
	return g;
};

/** Flat ribbons with (across, along, width, class) for roads or tracks. */
export const ribbons = (items: {p: number[]; w: number; c: number}[], y: number) => {
	const pos: number[] = [], inf: number[] = [];
	for (const r of items) {
		const n = r.p.length / 2;
		let s = 0;
		const L: number[][] = [];
		for (let i = 0; i < n; i++) {
			const x = r.p[i * 2], z = r.p[i * 2 + 1];
			const dir = (i0: number, i1: number) => {
				const dx = r.p[i1 * 2] - r.p[i0 * 2], dz = r.p[i1 * 2 + 1] - r.p[i0 * 2 + 1], l = Math.hypot(dx, dz) || 1;
				return [dx / l, dz / l];
			};
			const d0 = i > 0 ? dir(i - 1, i) : dir(i, i + 1);
			const d1 = i < n - 1 ? dir(i, i + 1) : d0;
			let mx = -(d0[1] + d1[1]), mz = d0[0] + d1[0];
			const ml = Math.hypot(mx, mz) || 1;
			mx /= ml; mz /= ml;
			const k = Math.min(1.8, 1 / Math.max(0.3, -mx * d0[1] + mz * d0[0]));
			if (i > 0) s += Math.hypot(x - r.p[i * 2 - 2], z - r.p[i * 2 - 1]);
			L.push([x + mx * k * r.w / 2, z + mz * k * r.w / 2, x - mx * k * r.w / 2, z - mz * k * r.w / 2, s]);
		}
		for (let i = 0; i < n - 1; i++) {
			const a = L[i], b = L[i + 1];
			const v = (x: number, z: number, side: number, al: number) => { pos.push(x, y + r.c * 0.03, z); inf.push(side, al, r.w, r.c); };
			v(a[0], a[1], 1, a[4]); v(a[2], a[3], -1, a[4]); v(b[2], b[3], -1, b[4]);
			v(a[0], a[1], 1, a[4]); v(b[2], b[3], -1, b[4]); v(b[0], b[1], 1, b[4]);
		}
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
	g.setAttribute('aInfo', new THREE.BufferAttribute(new Float32Array(inf), 4));
	return g;
};

export class Path {
	cum: number[] = [0]; len = 0;
	p: number[];
	constructor(p: number[]) {
		this.p = p;
		for (let i = 2; i < p.length; i += 2) { this.len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); this.cum.push(this.len); }
	}
	/** x, z, dirx, dirz */
	at(s: number, out: number[]) {
		s = Math.min(this.len, Math.max(0, s));
		let lo = 0, hi = this.cum.length - 1;
		while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.cum[m] <= s) lo = m; else hi = m; }
		const l = this.cum[hi] - this.cum[lo] || 1, k = (s - this.cum[lo]) / l, p = this.p;
		const dx = p[hi * 2] - p[lo * 2], dz = p[hi * 2 + 1] - p[lo * 2 + 1];
		out[0] = p[lo * 2] + dx * k; out[1] = p[lo * 2 + 1] + dz * k; out[2] = dx / l; out[3] = dz / l;
	}
}

export type Dot = {path: Path; s0: number; v: number; off: number; size: number; lum: number};
export const buildTraffic = (data: CityData): Dot[] => {
	const rnd = mulberry(20261227);
	const dots: Dot[] = [];
	for (const r of data.roads) {
		const path = new Path(r.p);
		const d = Math.hypot(r.p[0], r.p[1]);
		if (path.len < 12) continue;
		const near = Math.exp(-d / 420);
		const gap = r.c === 2 ? 17 : r.c === 1 ? 75 : lerpGap(near);
		const n = Math.floor(path.len / gap + rnd());
		for (let i = 0; i < n; i++) {
			const dirn = rnd() < 0.5 ? -1 : 1;
			const v = r.c === 2 ? 9 + rnd() * 6 : r.c === 1 ? 4 + rnd() * 4 : 0.9 + rnd() * 0.8;
			dots.push({
				path, s0: rnd() * path.len, v: v * dirn,
				off: r.c === 0 ? (rnd() - 0.5) * Math.max(2.5, r.w) : dirn * r.w * (0.16 + rnd() * 0.12),
				size: r.c === 0 ? 0.55 : 1.35, lum: 0.5 + rnd() * 0.9,
			});
		}
	}
	return dots;
};
const lerpGap = (near: number) => 90 - 84 * near;
