/**
 * Tsujido Station from the inside. From OpenStreetMap: platform outline, ticket gate position, free passage and its width,
 * south stairs, lift. From PLATEAU: where the stairs to the platform are roofed, the platform roofs, the canopy at the south exit.
 * Everything else (heights, inner walls, number of gates, lights, benches, signs, people) is made up for the film.
 */
import * as THREE from 'three';
import earcut from 'earcut';
import {mulberry} from '../scene/city.ts';
import {ESC, EXIT, GATE, LOW, P, PASS, STAIR, UP} from './path.ts';
import st from './station.json' with {type: 'json'};

type V3 = THREE.Vector3;
/** Kinds of surface, see shaders.ts */
export const K = {thing: 0, wall: 1, screen: 2, blue: 3, light: 4, guide: 5, floor: 6, roof: 7, tread: 8};
const TOP = 10;
export const buildStation = () => {
	const pos: number[] = [], nor: number[] = [], kind: number[] = [], la: number[] = [], lb: number[] = [], lm: number[] = [];
	const line = (a: V3, b: V3, m: number) => { if (m > 0) { la.push(a.x, a.y, a.z); lb.push(b.x, b.y, b.z); lm.push(0, m); } };
	const quad = (q: V3[], k: number, m = 0) => {
		const n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize();
		for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i].toArray()); nor.push(n.x, n.y, n.z); kind.push(k); }
		q.forEach((p, i) => line(p, q[(i + 1) % 4], m));
	};
	const box = (a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, k = K.thing, m = 0.4) => {
		const v = (y: number) => [P(a0, y, b0), P(a1, y, b0), P(a1, y, b1), P(a0, y, b1)], lo = v(y0), hi = v(y1);
		quad(hi, k, m); quad(lo, k, m * 0.7); lo.forEach((p, i) => { const j = (i + 1) % 4; quad([p, lo[j], hi[j], hi[i]], k); line(p, hi[i], m * 0.7); });
	};
	const flat = (a0: number, a1: number, b0: number, b1: number, y: number, k: number, m = 0) => quad([P(a0, y, b0), P(a1, y, b0), P(a1, y, b1), P(a0, y, b1)], k, m);
	const poly = (p: number[], y: number, k: number, m = 0) => {
		const v = (i: number) => new THREE.Vector3(st.origin[0] + p[i * 2], y, st.origin[1] + p[i * 2 + 1]), n = p.length / 2;
		for (const i of earcut(p)) { pos.push(...v(i).toArray()); nor.push(0, 1, 0); kind.push(k); }
		for (let i = 0; i < n; i++) line(v(i), v((i + 1) % n), m);
	};
	/** straight flight from (a0, y0) to (a1, y1) with side walls, optional roof above it */
	const flight = (a0: number, y0: number, a1: number, y1: number, b: number, w: number, roof: boolean, moving = false) => {
		const n = Math.round(Math.abs(y1 - y0) / (moving ? 0.21 : 0.165)), at = (k: number, up: number, side: number) => P(a0 + (a1 - a0) * k, y0 + (y1 - y0) * k + up, b + side * w / 2);
		for (let i = 0; i < n; i++) {
			const u = i / n, v = (i + 1) / n, h = (y1 - y0) / n, lift = Math.max(0, h), drop = Math.min(0, h);
			quad([at(u, lift, -1), at(u, lift, 1), at(v, lift - h, 1), at(v, lift - h, -1)], K.tread, 0);
			const e = h > 0 ? u : v, y = h > 0 ? 0 : drop - drop;
			quad([at(e, y, -1), at(e, y, 1), at(e, y + Math.abs(h), 1), at(e, y + Math.abs(h), -1)], K.wall);
			line(at(e, y + Math.abs(h), -1), at(e, y + Math.abs(h), 1), moving ? 0.55 : 0.4);
		}
		for (const s of [-1, 1]) {
			quad([at(0, -0.3, s), at(1, -0.3, s), at(1, 0.95, s), at(0, 0.95, s)], K.wall); line(at(0, 0.95, s), at(1, 0.95, s), 1);
			if (roof) { line(at(0, 3.1, s), at(1, 3.1, s), 0.8); for (let i = 0; i <= 5; i++) line(at(i / 5, 0.95, s), at(i / 5, 3.1, s), 0.45); }
		}
		if (roof) {
			quad([at(0, 3.1, -1), at(1, 3.1, -1), at(1, 3.1, 1), at(0, 3.1, 1)], K.roof);
			for (const s of [-0.55, 0.55]) quad([at(0.02, 3.05, s - 0.05), at(0.98, 3.05, s - 0.05), at(0.98, 3.05, s + 0.05), at(0.02, 3.05, s + 0.05)], K.light);
		}
	};

	// --- platform: outline from OSM, roof where PLATEAU has it
	const pl = st.platform.p;
	poly(pl, LOW, K.floor, 1);
	for (let i = 0; i < pl.length; i += 2) { const j = (i + 2) % pl.length, v = (k: number, y: number) => new THREE.Vector3(st.origin[0] + pl[k], y, st.origin[1] + pl[k + 1]); quad([v(i, 0), v(j, 0), v(j, LOW), v(i, LOW)], K.wall); }
	for (const s of [-1, 1]) { flat(-205, 90, s * 3.75 - 0.15, s * 3.75 + 0.15, LOW + 0.012, K.guide); line(P(-205, LOW + 0.02, s * 4.35), P(90, LOW + 0.02, s * 4.35), 1.3); }
	for (const [a0, a1] of [[-205, STAIR.a0 + 1.5], [22, 92]]) {
		flat(a0, a1, -4.7, 4.7, 5, K.roof, 0.8);
		for (let a = a1 - 1; a > a0; a -= 4) { box(a - 0.09, a + 0.09, -4.7, 4.7, 4.78, 5, K.roof, 0.35); }
		for (const b of [-2.3, 2.3]) for (let a = a1 - 2.6; a > a0 + 2; a -= 4) flat(a - 1.3, a + 1.3, b - 0.07, b + 0.07, 4.7, K.light);
		for (let a = a1 - 5; a > a0; a -= 8) box(a - 0.17, a + 0.17, -0.17, 0.17, LOW, 4.8, K.thing, 0.7);
	}
	for (const a of [-38.5, -54, -70]) { box(a - 1.3, a + 1.3, -0.45, 0.45, LOW + 0.4, LOW + 0.46, K.blue, 0.6); box(a - 1.3, a + 1.3, -0.04, 0.04, LOW + 0.46, LOW + 0.95, K.blue, 0.6); for (const x of [-1, 1]) box(a + x - 0.04, a + x + 0.04, -0.3, 0.3, LOW, LOW + 0.4, K.thing, 0.2); }
	for (const a of [-30.6, -31.8]) { box(a - 0.52, a + 0.52, -0.95, -0.2, LOW, LOW + 1.85, K.thing, 0.8); flat(0, 0, 0, 0, 0, 0); quad([P(a - 0.45, LOW + 0.85, -0.19), P(a + 0.45, LOW + 0.85, -0.19), P(a + 0.45, LOW + 1.7, -0.19), P(a - 0.45, LOW + 1.7, -0.19)], K.screen, 0.6); }

	// --- up to the station building
	flight(STAIR.a0, LOW, STAIR.a1, UP, STAIR.b, STAIR.w, true);
	for (const s of [-1, 1]) flight(STAIR.a0, LOW, STAIR.a1, UP, ESC.b + s * 0.66, 1.05, false, true);
	line(P(STAIR.a0, LOW, 0.05), P(STAIR.a0, LOW + 3.1, 0.05), 0.5);

	// --- station floor, over the tracks
	const B = 5.3, a0 = STAIR.a1, {a0: p0, a1: p1, b0, b1} = PASS, inN = -27;
	flat(a0, p0, -B, B, UP, K.floor); flat(p0, p1, b0, b1, UP, K.floor, 0.8); flat(a0, p1, inN, b1, UP - 0.55, K.roof, 0.7);
	flat(a0, p0, -B, B, TOP, K.roof, 0.6); flat(p0, p1, inN, b1, TOP, K.roof, 0.6);
	const wallA = (x0: number, x1: number, b: number, y1 = TOP) => box(x0, x1, b - 0.1, b + 0.1, UP, y1, K.wall, 0.8), wallB = (a: number, z0: number, z1: number, y1 = TOP) => box(a - 0.1, a + 0.1, z0, z1, UP, y1, K.wall, 0.8);
	wallA(a0, p0, -B); wallA(a0, p0, B);
	const sl = STAIR.b - STAIR.w / 2, sr = STAIR.b + STAIR.w / 2; wallB(a0, sr, B); wallB(a0, ESC.b + 1.3, sl); wallB(a0, -B, ESC.b - 1.3);
	for (const b of [-2.6, 0, 2.6]) flat(a0 + 0.8, p0 - 0.6, b - 0.08, b + 0.08, TOP - 0.04, K.light);
	flat(a0 + 0.3, GATE - 1.4, -0.17, 0.13, UP + 0.012, K.guide); flat(GATE + 1.2, p0 + 4.4, -0.17, 0.13, UP + 0.012, K.guide);
	// advertising along both walls
	for (const s of [-1, 1]) for (let a = a0 + 3; a < GATE - 5; a += 4) { const b = s * (B - 0.13); quad([P(a, UP + 0.9, b), P(a + 2.6, UP + 0.9, b), P(a + 2.6, UP + 2.3, b), P(a, UP + 2.3, b)], K.screen, 0.9); }
	// ticket gates in one row on the OSM node, the office beside them
	const gates = Array.from({length: 8}, (_, i) => -3 + i * 0.852);
	for (const b of gates) { box(GATE - 0.85, GATE + 0.85, b - 0.11, b + 0.11, UP, UP + 1, K.thing, 1.1); flat(GATE + 0.25, GATE + 0.6, b - 0.08, b + 0.08, UP + 1.01, K.blue, 0.9); quad([P(GATE - 0.86, UP + 0.62, b - 0.07), P(GATE - 0.86, UP + 0.62, b + 0.07), P(GATE - 0.86, UP + 0.8, b + 0.07), P(GATE - 0.86, UP + 0.8, b - 0.07)], K.light); }
	box(GATE - 0.1, GATE + 0.1, -3.4, 3.4, UP + 2.35, UP + 2.5, K.thing, 0.8);
	for (const s of [-1, 1]) { const b = s * 4.35; box(GATE - 0.1, GATE + 0.1, Math.min(s * 3.4, s * B), Math.max(s * 3.4, s * B), UP, UP + 1, K.wall, 0.8); quad([P(GATE, UP + 1, b - 0.95), P(GATE, UP + 1, b + 0.95), P(GATE, UP + 2.4, b + 0.95), P(GATE, UP + 2.4, b - 0.95)], K.screen, 0.9); }
	// free passage: walls inside the building, glass and handrail north of it
	const s0 = EXIT.b - EXIT.w / 2, s1 = EXIT.b + EXIT.w / 2;
	wallB(p0, inN, -B); wallB(p0, B, s0); wallB(p1, inN, s0); wallB(p1, s1, b1); wallB(p0, s1, b1); wallA(p0, p1, b1);
	for (const a of [p0, p1]) { box(a - 0.05, a + 0.05, b0, inN, UP, UP + 1.1, K.wall, 1); for (let b = b0; b < inN; b += 3) line(P(a, UP + 1.1, b), P(a, UP + 2.9, b), 0.6); line(P(a, UP + 2.9, b0), P(a, UP + 2.9, inN), 0.8); }
	flat(p0, p1, b0, inN, UP + 2.95, K.roof, 0.6);
	for (const a of [p0 + 2.3, p1 - 2.3]) for (let b = b1 - 2.2; b > b0; b -= 3.4) flat(a - 0.09, a + 0.09, b - 1.25, b + 1.25, (b < inN ? UP + 2.9 : TOP) - 0.04, K.light);
	const mid = (p0 + p1) / 2; flat(mid - 0.15, mid + 0.15, b0, EXIT.b, UP + 0.012, K.guide); flat(mid, p1, EXIT.b - 0.15, EXIT.b + 0.15, UP + 0.012, K.guide);
	for (let b = -24; b < s0 - 3; b += 5) quad([P(p1 - 0.13, UP + 0.8, b), P(p1 - 0.13, UP + 0.8, b + 3.4), P(p1 - 0.13, UP + 2.4, b + 3.4), P(p1 - 0.13, UP + 2.4, b)], K.screen, 0.9);
	// ticket machines beside the gates
	for (const b of [-6.6, -8, -9.4]) { box(p0 + 0.1, p0 + 0.5, b - 0.5, b + 0.5, UP, UP + 1.75, K.thing, 0.8); quad([P(p0 + 0.52, UP + 0.95, b - 0.32), P(p0 + 0.52, UP + 0.95, b + 0.32), P(p0 + 0.52, UP + 1.5, b + 0.32), P(p0 + 0.52, UP + 1.5, b - 0.32)], K.screen, 0.8); }

	// --- south stairs, both ways as mapped, and the canopy on the square
	flight(p1, UP, EXIT.east, 0, EXIT.b, EXIT.w, true); flight(p0, UP, EXIT.west, 0, EXIT.b, EXIT.w, true);
	const canopy = st.cover.find((c) => c.h < 4);
	if (canopy) { poly(canopy.p, canopy.h, K.roof, 1); poly(canopy.p, canopy.h - 0.25, K.roof, 0.6); for (let i = 0; i < canopy.p.length; i += 4) { const x = st.origin[0] + canopy.p[i], z = st.origin[1] + canopy.p[i + 1]; line(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, canopy.h, z), 0.8); } }
	// lifts
	for (const [x, z] of st.lifts.slice(4, 5)) { const v = (i: number, y: number) => new THREE.Vector3(st.origin[0] + x + [-1.1, 1.1, 1.1, -1.1][i], y, st.origin[1] + z + [-1.1, -1.1, 1.1, 1.1][i]); for (let i = 0; i < 4; i++) { line(v(i, 0), v(i, TOP), 0.7); for (const y of [0, 3, UP, TOP]) line(v(i, y), v((i + 1) % 4, y), 0.6); } }

	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
	geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
	geo.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(kind), 1));
	return {geo, lines: [new Float32Array(la), new Float32Array(lb), new Float32Array(lm)] as const};
};

/** Signs: [centre, half width, half height, direction the reader looks: 'e' east, 's' south, 'n' north, 'w' west, picture]. */
export type Sign = {a: number; y: number; b: number; w: number; h: number; look: 'e' | 's' | 'n' | 'w'; draw: 'name' | string[]};
export const SIGNS: Sign[] = [
	...[-46, -62].flatMap((a): Sign[] => (['n', 's'] as const).map((look) => ({a, y: LOW + 1.9, b: look === 'n' ? 0.03 : -0.03, w: 1.5, h: 0.62, look, draw: 'name'}))),
	{a: -29, y: 4.25, b: 2.2, w: 1.7, h: 0.3, look: 'e', draw: ['↑ 改札・出口', 'Ticket gates / Exit']},
	{a: GATE - 0.12, y: UP + 2.78, b: 0, w: 2.7, h: 0.27, look: 'e', draw: ['出口', 'Exit　北口 ← → 南口']},
	{a: (PASS.a0 + PASS.a1) / 2, y: UP + 2.5, b: 6.6, w: 1.9, h: 0.3, look: 's', draw: ['南口', 'South Exit ↑']},
];
export const drawSign = (s: Sign) => {
	const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * s.h) / s.w);
	const g = c.getContext('2d')!, H = c.height, jp = '"IBM Plex Sans JP"', en = '"Barlow Condensed"';
	const text = (t: string, x: number, y: number, px: number, col: string, f = jp, al: CanvasTextAlign = 'center') => { g.font = `600 ${px}px ${f}, sans-serif`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y); };
	if (s.draw === 'name') {
		g.fillStyle = '#c9d6ea'; g.fillRect(0, 0, 1024, H);
		text('辻堂', 512, H * 0.27, 150, '#0a1220'); text('つじどう', 512, H * 0.53, 44, '#0a1220');
		g.fillStyle = '#ff5a1f'; g.fillRect(0, H * 0.63, 1024, 34); g.fillStyle = '#0a1220'; g.fillRect(490, H * 0.63 - 5, 44, 44);
		// seen from the south side (looking north) west is on the left
		const n = s.look === 'n';
		text('Tsujido', 512, H * 0.86, 58, '#0a1220', en); text(n ? '茅ケ崎' : '藤沢', 40, H * 0.86, 46, '#0a1220', jp, 'left'); text(n ? '藤沢' : '茅ケ崎', 984, H * 0.86, 46, '#0a1220', jp, 'right');
	} else {
		g.fillStyle = '#0b1626'; g.fillRect(0, 0, 1024, H); g.fillStyle = '#ff5a1f'; g.fillRect(0, 0, 14, H);
		text(s.draw[0], 44, H * 0.52, H * 0.6, '#f2f6ff', jp, 'left'); text(s.draw[1], 990, H * 0.54, H * 0.4, '#b9c9e2', `${en}, ${jp}`, 'right');
	}
	const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
	const X: [number, number] = {e: [0, 1], w: [0, -1], s: [-1, 0], n: [1, 0]}[s.look] as [number, number], geo = new THREE.BufferGeometry();
	const v = (i: number, j: number) => P(s.a + X[0] * i * s.w, s.y + j * s.h, s.b + X[1] * i * s.w).toArray();
	geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([v(-1, -1), v(1, -1), v(1, 1), v(-1, -1), v(1, 1), v(-1, 1)].flat()), 3));
	geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2));
	return {geo, tex: t};
};

/** Passengers as points: [a, b, floor, direction in degrees (0 = south, 90 = east)] */
const WHO: [number, number, number, number][] = [
	[-52, -2.8, LOW, 180], [-49.5, -3.1, LOW, 180], [-42, -2.6, LOW, 200], [-40, 0.9, LOW, 80], [-35, -2.9, LOW, 170], [-34.4, 0.75, LOW, 90], [-66, 3.2, LOW, 0], [-28.6, -2.8, LOW, 90],
	[-9, -3.4, UP, 90], [-4, 2.9, UP, 90], [-1, -2.2, UP, 90], [3.4, 2.7, UP, 80], [6.6, -1.75, UP, 90], [7.3, 1.7, UP, 90], [11.2, -1.73, UP, 90], [13, -5, UP, 180], [17.6, -3, UP, 0], [16.6, 2.4, UP, 0], [11.8, 6.4, UP, 0], [18.3, 7.6, UP, 180], [16, -11, UP, 180], [36, 11.8, 0, 90],
];
export const buildCrowd = () => {
	const pos: number[] = [], inf: number[] = [], rnd = mulberry(621);
	WHO.forEach(([a, b, y0, f0], id) => {
		const f = (f0 * Math.PI) / 180, s = Math.sin(f), c = Math.cos(f), tall = 0.93 + rnd() * 0.12, step = 0.1 + rnd() * 0.16;
		const cap = (p: number[], q: number[], r0: number, r1: number, flat = 1) => {
			const n = Math.round(1500 * (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) + r0) * (r0 + r1) * 3);
			for (let i = 0; i < n; i++) {
				const k = rnd(), w = rnd() * 6.2832, r = r0 + (r1 - r0) * k, h = Math.abs(q[1] - p[1]) > 0.2;
				const x = p[0] + (q[0] - p[0]) * k + (h ? Math.cos(w) * r : 0), y = (p[1] + (q[1] - p[1]) * k + (h ? 0 : Math.cos(w) * r)) * tall, d = p[2] + (q[2] - p[2]) * k + Math.sin(w) * r * flat;
				pos.push(...P(a + d * s - x * c, y0 + y, b + d * c + x * s).toArray()); inf.push(rnd(), id);
			}
		};
		cap([0, 0.9, 0], [0, 1.42, 0.02], 0.16, 0.2, 0.62); cap([-0.18, 1.43, 0.02], [0.18, 1.43, 0.02], 0.065, 0.065); cap([0, 1.44, 0.02], [0, 1.54, 0.03], 0.055, 0.05);
		for (let i = 0; i < 420; i++) { const w = rnd() * 6.2832, h = rnd() * 2 - 1, r = Math.sqrt(1 - h * h), x = Math.cos(w) * r * 0.085, d = 0.04 + Math.sin(w) * r * 0.1; pos.push(...P(a + d * s - x * c, y0 + (1.64 + h * 0.12) * tall, b + d * c + x * s).toArray()); inf.push(rnd(), id); }
		for (const k of [-1, 1]) { cap([k * 0.09, 0.9, 0], [k * 0.1, 0.05, k * step], 0.085, 0.045); cap([k * 0.23, 1.42, 0], [k * 0.27, 0.85, -k * step * 0.8], 0.052, 0.035); }
	});
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(inf), 2));
	return g;
};
