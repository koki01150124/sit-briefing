/**
 * Building 1, ground floor. The outline is PLATEAU's. The AI R&D Center (entrance glazing, poster stands,
 * high tables, project tables, blue wall, whiteboards) follows two photos supplied by the user; where the
 * rooms sit on the floor and all dimensions are estimates.
 * u runs along the south wing (west to east), v towards the south, in metres.
 */
import * as THREE from 'three';
import earcut from 'earcut';
import {mulberry} from '../scene/city.ts';

const O = [21.5, -78], U = [0.99556, -0.09409], V = [0.09409, 0.99556];
export const W = (u: number, v: number): [number, number] => [O[0] + u * U[0] + v * V[0], O[1] + u * U[1] + v * V[1]];
export const P = (u: number, y: number, v: number) => { const [x, z] = W(u, v); return new THREE.Vector3(x, y, z); };

export const OUTLINE = [[-11.3, 4.95], [-11.3, -7], [-21.15, -7], [-21.15, -18.1], [21.1, -18.2], [21.1, -7], [11.15, -7], [11.15, 4.8], [21.1, 4.8], [21.1, 18.2], [-21.1, 18.2], [-21.1, 4.95]];
/** The centre as shown lit on the floor, and its rooms for the plan. */
export const LAB = {u0: -11.3, u1: 17.4, v0: 5, v1: 18.05};
export const ZONES = [
	{en: 'ENTRANCE', u0: -11.3, u1: -0.8, v0: 5, v1: 18},
	{en: 'PROJECT ROOM', u0: -0.8, u1: 14.6, v0: 7.2, v1: 18},
	{en: 'BACK', u0: 14.6, u1: 17.4, v0: 7.2, v1: 18},
];
/** Where the search wave starts: the glass front. */
export const DOOR = [-6, 5];

/** seat: height of the chair, 0 = standing. face: 0 = looking south, 90 = east. */
export type Person = {u: number; v: number; face: number; seat: number; target?: boolean; score: number};
/** The last one is the person we look for: far high table, stool side (left in the photo), middle seat. */
export const PEOPLE: Person[] = [
	{u: -7.9, v: 9.3, face: 275, seat: 0, score: 11.8},
	{u: -3.1, v: 10.9, face: 180, seat: 0.46, score: 23.1},
	{u: -5.3, v: 15.3, face: 90, seat: 0.42, score: 8.4},
	{u: 2.5, v: 14.75, face: 180, seat: 0.46, score: 31.6},
	{u: 4.4, v: 12.45, face: 0, seat: 0.46, score: 17.2},
	{u: 3.6, v: 9.95, face: 180, seat: 0.68, score: 14.9},
	{u: 9.3, v: 8.5, face: 0, seat: 0.68, target: true, score: 99.7},
];
export const TARGET = PEOPLE[PEOPLE.length - 1];
export const doorDist = (p: {u: number; v: number}) => Math.hypot(p.u - DOOR[0], p.v - DOOR[1]);

const H = 1.15; // walls are cut at this height, like a section model
/** What the floors are built from: boxes with their edges, furniture, letters; `done` makes the geometry over the floor inside `outline`. */
export const kit = () => {
	const pos: number[] = [], nor: number[] = [], kind: number[] = [];
	const la: number[] = [], lb: number[] = [], lm: number[] = [];
	const line = (a: THREE.Vector3, b: THREE.Vector3, m: number) => { la.push(a.x, a.y, a.z); lb.push(b.x, b.y, b.z); lm.push(0, m); };
	/** upright box over a local quadrilateral; k: 0 furniture, 1 wall, 2 screen */
	const prism = (q: number[][], y0: number, y1: number, m: number, k: number) => {
		const lo = q.map(([u, v]) => P(u, y0, v)), hi = q.map(([u, v]) => P(u, y1, v));
		const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3) => { for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); kind.push(k); } };
		const mid = lo.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / lo.length);
		lo.forEach((a, i) => {
			const j = (i + 1) % lo.length, b = lo[j];
			const n = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize();
			if (n.dot(a.clone().add(b).multiplyScalar(0.5).sub(mid)) < 0) n.negate();
			tri(a, b, hi[j], n); tri(a, hi[j], hi[i], n);
			line(hi[i], hi[j], m); line(a, hi[i], m * 0.6); if (y0 < 0.1) line(a, b, m * 0.35);
		});
		const up = new THREE.Vector3(0, 1, 0);
		for (let i = 1; i + 1 < hi.length; i++) tri(hi[0], hi[i], hi[i + 1], up);
	};
	const box = (u: number, v: number, w: number, d: number, y0: number, y1: number, m = 0.5, k = 0, rot = 0) => {
		const c = Math.cos(rot), s = Math.sin(rot);
		prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [u + a * c - b * s, v + a * s + b * c]), y0, y1, m, k);
	};
	const wall = (u0: number, v0: number, u1: number, v1: number, th = 0.14, h = H, m = 0.75) => {
		const L = Math.hypot(u1 - u0, v1 - v0);
		box((u0 + u1) / 2, (v0 + v1) / 2, L, th, 0, h, m, 1, Math.atan2(v1 - v0, u1 - u0));
	};
	/** chair and, in front of it, whatever faces it; f in degrees, 0 = +v */
	const chair = (u: number, v: number, f: number) => {
		const r = (-f * Math.PI) / 180, s = -Math.sin(r), c = Math.cos(r);
		box(u, v, 0.46, 0.46, 0.4, 0.46, 0.3, 0, r); box(u - s * 0.24, v - c * 0.24, 0.44, 0.05, 0.46, 0.88, 0.3, 0, r);
		box(u, v, 0.06, 0.06, 0, 0.4, 0.12);
	};
	const desk = (u: number, v: number, w: number, d: number, rot = 0) => {
		box(u, v, w, d, 0.69, 0.73, 0.55, 0, rot);
		for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
			const x = a * (w / 2 - 0.06), y = b * (d / 2 - 0.06), c = Math.cos(rot), s = Math.sin(rot);
			box(u + x * c - y * s, v + x * s + y * c, 0.05, 0.05, 0, 0.69, 0.14);
		}
	};
	const monitor = (u: number, v: number, rot = 0, w = 0.56) => { box(u, v, w, 0.04, 0.84, 1.17, 0.7, 2, rot); box(u, v, 0.05, 0.05, 0.73, 0.84, 0.2); };

	/** high mesh task chair and bar stool for the high tables */
	const highChair = (u: number, v: number, f: number) => {
		const r = (-f * Math.PI) / 180, si = -Math.sin(r), c = Math.cos(r);
		box(u, v, 0.48, 0.46, 0.64, 0.69, 0.4, 0, r); box(u - si * 0.24, v - c * 0.24, 0.42, 0.04, 0.76, 1.16, 0.4, 0, r);
		box(u, v, 0.06, 0.06, 0.08, 0.64, 0.2); box(u, v, 0.56, 0.05, 0.05, 0.08, 0.2, 0, 0.5); box(u, v, 0.56, 0.05, 0.05, 0.08, 0.2, 0, 2.07);
	};
	const stool = (u: number, v: number) => { box(u, v, 0.36, 0.36, 0.64, 0.68, 0.4); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(u + a * 0.15, v + b * 0.15, 0.03, 0.03, 0, 0.64, 0.14); };
	const F: Record<string, number[][]> = {
		A: [[0, 0, 0.5, 1], [0.5, 1, 1, 0], [0.2, 0.38, 0.8, 0.38]], I: [[0.12, 0, 0.12, 1]], R: [[0, 0, 0, 1], [0, 1, 0.75, 1], [0.75, 1, 0.95, 0.76], [0.95, 0.76, 0.75, 0.52], [0.75, 0.52, 0, 0.52], [0.5, 0.52, 1, 0]],
		'&': [[1, 0, 0.25, 0.75], [0.25, 0.75, 0.45, 1], [0.45, 1, 0.68, 0.78], [0.68, 0.78, 0.08, 0.3], [0.08, 0.3, 0.35, 0], [0.35, 0, 1, 0.42]], D: [[0, 0, 0, 1], [0, 1, 0.6, 1], [0.6, 1, 1, 0.65], [1, 0.65, 1, 0.35], [1, 0.35, 0.6, 0], [0.6, 0, 0, 0]],
		C: [[1, 0.85, 0.65, 1], [0.65, 1, 0.3, 1], [0.3, 1, 0, 0.7], [0, 0.7, 0, 0.3], [0, 0.3, 0.3, 0], [0.3, 0, 0.65, 0], [0.65, 0, 1, 0.15]], E: [[0, 0, 0, 1], [0, 1, 0.85, 1], [0, 0.52, 0.75, 0.52], [0, 0, 0.85, 0]], N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]], T: [[0, 1, 1, 1], [0.5, 0, 0.5, 1]],
	};
	const letters = (txt: string, h: number, at: (x: number, y: number) => THREE.Vector3) => { let x = 0; for (const ch of txt) { if (F[ch]) for (const [a, b, c, d] of F[ch]) line(at(x + a * h * 0.7, b * h), at(x + c * h * 0.7, d * h), 2.6); x += h * (ch === ' ' ? 0.8 : ch === 'I' ? 0.36 : 0.98); } };
	const done = (outline: number[][]) => {
		const geo = new THREE.BufferGeometry();
		geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
		geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
		geo.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(kind), 1));
		const flat = outline.flat(), fp: number[] = [], fl: number[] = [];
		for (const i of earcut(flat)) { const u = flat[i * 2], v = flat[i * 2 + 1], p = P(u, 0.02, v); fp.push(p.x, p.y, p.z); fl.push(u, v); }
		const floor = new THREE.BufferGeometry();
		floor.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fp), 3));
		floor.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(fl), 2));
		return {geo, floor, lines: [new Float32Array(la), new Float32Array(lb), new Float32Array(lm)] as const};
	};
	return {line, prism, box, wall, chair, desk, monitor, highChair, stool, letters, done};
};
/** `laptop` false: the table is left free for the one of the long film (mission/laptop.ts). */
export const buildRoom = (laptop = true) => {
	const {line, box, wall, chair, desk, highChair, stool, letters, done} = kit();
	// shell of the whole ground floor
	const GLASS = [-10.4, -1.6]; // glazed front in the wall between corridor and centre
	OUTLINE.forEach((a, i) => { const b = OUTLINE[(i + 1) % OUTLINE.length]; wall(a[0], a[1], b[0], b[1], 0.3, H, 1); });
	// rest of the floor, only hinted
	for (const u of [-14, -7, 0, 7, 14]) wall(u, -18, u, -11.2, 0.12, H, 0.3);
	wall(-21, -11.2, 21, -11.2, 0.12, H, 0.3); wall(4, -7, 4, 4.8, 0.12, H, 0.3);
	// centre: outer walls
	wall(-11.3, 4.95, -11.3, 18); wall(-11.3, 4.95, GLASS[0], 4.95); wall(GLASS[1], 4.95, 11.15, 4.85); wall(17.4, 4.9, 17.4, 18);
	// glass front: frame, three panes, lettering
	const fr = (u0: number, y0: number, u1: number, y1: number, m = 1) => line(P(u0, y0, 4.95), P(u1, y1, 4.95), m);
	for (const y of [0.05, 2.45]) { fr(GLASS[0], y, GLASS[1], y, 1.5); }
	for (const u of GLASS) fr(u, 0.05, u, 2.45, 1.5);
	for (const u of [-8.9, -4.6]) fr(u, 0.05, u, 2.45, 0.35);
	// seen from the corridor (looking south) the letters run from east to west
	const write = (txt: string, u: number, y: number, h: number) => letters(txt, h, (x, up) => P(u - x, y + up, 4.93));
	write('AI R&D', -1.95, 1.62, 0.34); write('CENTER', -1.95, 1.14, 0.34);

	// entrance: posters on the right, blue table on the left, sofas and a shelf further in
	[[-9.7, 7.2], [-9.4, 8.5], [-9.1, 9.8]].forEach(([u, v]) => { box(u, v, 0.05, 1, 0.75, 1.95, 0.8, 1); box(u, v, 0.055, 1, 0.12, 0.74, 0.8, 3); });
	desk(-3, 9.9, 1.9, 0.9); for (const u of [-3.5, -2.6]) { chair(u, 9.1, 0); chair(u, 10.8, 180); }
	box(-1, 8.6, 0.06, 1.9, 0.8, 1.8, 0.8, 2);
	box(-5.7, 15.3, 0.8, 2.4, 0, 0.42, 0.5, 3); box(-3.2, 15.2, 0.8, 2, 0, 0.42, 0.5, 3); box(-4.4, 15.2, 0.7, 0.7, 0.3, 0.36, 0.5);
	for (const y of [0.4, 0.8, 1.2, 1.6]) box(-8, 13.2, 2.2, 0.32, y, y + 0.03, 0.5); for (const u of [-9.1, -8, -6.9]) box(u, 13.2, 0.04, 0.32, 0, 1.63, 0.5);

	// project room, seen in the photo from its west end; walls with the openings it shows
	wall(-0.8, 5, -0.8, 11.2); wall(-0.8, 13.4, -0.8, 18);
	wall(-0.8, 7.2, 8, 7.2); wall(8.7, 7.2, 11.2, 7.2); wall(13.2, 7.2, 14.6, 7.2);
	wall(14.6, 7.2, 14.6, 15.4); wall(14.6, 16.6, 14.6, 18);
	box(14.5, 11.9, 0.05, 5.4, 0.05, 1.95, 1, 3);                      // blue writing wall
	for (const u of [1.5, 3.5]) { box(u, 7.62, 1.8, 0.05, 0.8, 1.85, 0.9, 1); box(u - 0.85, 7.62, 0.04, 0.5, 0, 0.8, 0.3); box(u + 0.85, 7.62, 0.04, 0.5, 0, 0.8, 0.3); }
	for (const u of [4.7, 9.3]) {
		box(u, 9.2, 3.7, 0.72, 0.96, 1.01, 0.75);
		for (const a of [-1.78, 1.78]) for (const b of [-0.3, 0.3]) box(u + a, 9.2 + b, 0.04, 0.04, 0, 0.96, 0.2);
		for (const a of [-1.15, 0, 1.15]) { stool(u + a, 8.5); if (!(u === 9.3 && a === 0)) highChair(u + a, 9.98, 180); }
	}
	highChair(9.72, 10.62, 215); // the seat opposite the target stands pulled out, so the view stays open
	if (laptop) { box(9.3, 9.0, 0.34, 0.24, 1.015, 1.03, 0.6); box(9.3, 9.13, 0.34, 0.02, 1.03, 1.2, 0.8, 2); }
	box(9.75, 9.05, 0.08, 0.08, 1.01, 1.11, 0.5);
	for (const u of [3.4, 9.9]) {
		box(u, 13.6, 4.3, 1.35, 0.68, 0.74, 0.8); for (const a of [-1.9, 1.9]) for (const b of [-0.55, 0.55]) box(u + a, 13.6 + b, 0.05, 0.05, 0, 0.68, 0.2);
		box(u + 0.3, 13.6, 0.4, 0.3, 0.74, 0.87, 0.7, 1); // projector
		for (const a of [-1.45, -0.5, 0.5, 1.45]) { chair(u + a, 12.5, 0); chair(u + a, 14.7, 180); }
	}

	return done(OUTLINE);
};

/** Outline of the building at every storey line, for the shells that lift off. */
export const storeyLines = (ys: number[], outline = OUTLINE) => {
	const a: number[] = [], b: number[] = [], m: number[] = [];
	for (const y of ys) outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; a.push(...P(p[0], y, p[1]).toArray()); b.push(...P(q[0], y, q[1]).toArray()); m.push(0, 0.8); });
	return [new Float32Array(a), new Float32Array(b), new Float32Array(m)] as const;
};

/** People as point clouds: points scattered on a simple body. */
export const buildPeople = (list = PEOPLE) => {
	const pos: number[] = [], inf: number[] = [];
	const rnd = mulberry(4711);
	list.forEach((q, id) => {
		const f = (q.face * Math.PI) / 180, s = Math.sin(f), c = Math.cos(f);
		// body frame: r = to the right, y = up, d = forward
		const put = (r: number, y: number, d: number) => { const p = P(q.u + d * s - r * c, y, q.v + d * c + r * s); pos.push(p.x, p.y, p.z); inf.push(rnd(), id); };
		const dens = q.target ? 5200 : 1500;
		const cap = (a: number[], b: number[], r0: number, r1: number, flat = 1) => {
			const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), ax = B.clone().sub(A).normalize();
			const e1 = (Math.abs(ax.x) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).addScaledVector(ax, -ax.dot(Math.abs(ax.x) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0))).normalize(), e2 = ax.clone().cross(e1);
			const n = Math.round(dens * (L + r0) * (r0 + r1) * 3.4);
			for (let i = 0; i < n; i++) {
				const k = rnd(), w = rnd() * Math.PI * 2, r = (r0 + (r1 - r0) * k) * (0.96 + rnd() * 0.06);
				const p = A.clone().lerp(B, k).addScaledVector(e1, Math.cos(w) * r).addScaledVector(e2, Math.sin(w) * r * flat);
				put(p.x, p.y, p.z);
			}
		};
		const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
			const n = Math.round(dens * (rx * ry + ry * rz) * 7);
			for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, h = rnd() * 2 - 1, g = Math.sqrt(1 - h * h); put(x + Math.cos(a) * g * rx, y + h * ry, z + Math.sin(a) * g * rz); }
		};
		const y = q.seat ? q.seat + 0.06 : 0.92, lean = q.seat ? 0.07 : 0, foot = q.seat > 0.6 ? 0.22 : 0;
		cap([0, y, 0], [0, y + 0.48, lean], 0.15, 0.2, 0.62);              // torso
		cap([-0.19, y + 0.5, lean], [0.19, y + 0.5, lean], 0.065, 0.065);  // shoulders
		cap([0, y + 0.52, lean], [0, y + 0.62, lean + 0.02], 0.055, 0.05); // neck
		ball(0, y + 0.74, lean + 0.04, 0.082, 0.118, 0.1);                 // head
		for (const k of [-1, 1]) {
			if (q.seat) {
				cap([k * 0.1, y, 0.02], [k * 0.12, y - 0.01, 0.42], 0.085, 0.065); cap([k * 0.12, y - 0.03, 0.42], [k * 0.12, foot + 0.07, 0.36], 0.06, 0.045); cap([k * 0.12, foot + 0.05, 0.32], [k * 0.12, foot + 0.04, 0.54], 0.045, 0.035);
				cap([k * 0.23, y + 0.47, lean], [k * 0.27, y + 0.24, 0.16], 0.052, 0.045); cap([k * 0.27, y + 0.24, 0.16], [k * 0.1, y + 0.28, 0.44], 0.042, 0.032);
			} else {
				cap([k * 0.09, y, 0], [k * 0.1, 0.48, 0.02], 0.08, 0.06); cap([k * 0.1, 0.48, 0.02], [k * 0.1, 0.07, -0.02], 0.058, 0.042); cap([k * 0.1, 0.05, -0.05], [k * 0.11, 0.04, 0.16], 0.045, 0.035);
				cap([k * 0.23, y + 0.47, 0], [k * 0.27, y + 0.2, 0.02], 0.052, 0.045); cap([k * 0.27, y + 0.2, 0.02], [k * 0.2, y + 0.12, 0.24], 0.042, 0.032);
			}
		}
	});
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
	g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(inf), 2));
	return g;
};
