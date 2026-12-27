/** One unbroken ride at knee height, from Tsujido Station to the seat: camera, light and state over time. */
import * as THREE from 'three';
import type {CityData} from '../scene/city.ts';
import type {Pose} from '../scene/camera.ts';
import {V} from '../sites/types.ts';
import {clamp01, easeOut, lerp, ramp, smooth} from '../timeline.ts';
import {P, TARGET} from './room.ts';
import {along, mark, monotone} from './route.ts';
import {CUE} from './timeline.ts';

export const STATION: [number, number] = [-432, -1320];
/** Who is where: the university's open campus map of 2 August 2026. */
export const CHECKS = [
	{at: CUE.checks[0], bldg: 'A館', full: '糸山英太郎記念教育研究総合センター', dept: '機械システム工学専攻'},
	{at: CUE.checks[1], bldg: '4号館', full: '4号館', dept: 'デザイン工学専攻'},
	{at: CUE.checks[2], bldg: '5号館', full: '5号館', dept: '電気電子情報工学専攻'},
	{at: CUE.checks[3], bldg: '9号館', full: '9号館', dept: '共創工学専攻'},
	{at: CUE.checks[4], bldg: '1号館', full: '1号館', dept: '情報学部 情報学科', hit: true},
];
/** Verdict appears this long after the arrival. */
export const VERDICT = 0.42;
export const volumesOf = (data: CityData, full: string) => {
	const b = data.named!.find((x) => x.name === full);
	if (!b) throw new Error(`${full} not found`);
	return b.parts;
};
const CENTRES: [number, number][] = [[45, 54], [16, 130], [-70, 139], [-54, 55], [21.5, -78]];

const [a, b4, c, d, e] = CUE.checks;
/** When each point of the way is reached: brakes at the corners and in front of each building. */
export const CORNERS = [3.45, 5];
const dist = monotone([
	[0, 0], [1.45, 17], [CUE.cut2, mark('launch') + 4], [CORNERS[0], mark('merge')], [CORNERS[1], mark('gate')], [a, mark('A')], [a + 0.62, mark('A') + 20],
	[b4, mark('4')], [b4 + 0.62, mark('4') + 21], [c, mark('5')], [c + 0.6, mark('5') + 14], [d, mark('9')], [d + 0.58, mark('9') + 12], [e, mark('1')], [e + 0.75, mark('1') + 15],
	[CUE.lift + 0.75, mark('court')], [CUE.lift + 1.2, mark('wall')], [CUE.cut5, mark('glass')], [CUE.cut5 + 0.7, mark('glass') + 4.4], [CUE.cut5 + 1.35, mark('door')], [CUE.cut6, mark('seat')],
]);
export const speedAt = (t: number) => (dist(t + 0.01) - dist(Math.max(0, t - 0.01))) / (t < 0.01 ? t + 0.01 : 0.02);
const height = monotone([[0, 0.55], [1.6, 0.75], [2.4, 0.9], [5, 0.85], [6, 1.05], [10, 1.1], [11.6, 1.3], [12.6, 1.4], [14.5, 1.45], [16, 1.6]]);
const lens = monotone([[0, 58], [1.4, 62], [2.6, 86], [4.7, 84], [a, 70], [e, 70], [e + 1, 66], [CUE.cut5, 62], [CUE.cut6 - 0.3, 56], [CUE.locked, 42], [CUE.blackout, 38]]);

/** What the head turns to, and when: in from, in until, out from, out until. */
const GAZE: {p: THREE.Vector3; t: [number, number, number, number]}[] = [
	{p: V(STATION[0], 9, STATION[1] + 14), t: [-1, -0.5, 1.2, 1.85]},
	{p: V(44, 6.5, 44), t: [a - 0.35, a, a + 0.6, a + 0.85]},
	{p: V(16, 8, 122), t: [b4 - 0.3, b4, b4 + 0.55, b4 + 0.8]},
	{p: V(-72, 8.5, 136), t: [c - 0.35, c + 0.02, c + 0.55, c + 0.95]},
	{p: V(-54, 7, 62), t: [d - 0.4, d + 0.02, d + 0.5, d + 0.8]},
	{p: V(13, 8.5, -73), t: [e - 0.35, e + 0.02, CUE.lift + 0.35, CUE.lift + 0.85]},
	{p: P(TARGET.u, 1.12, TARGET.v), t: [CUE.cut6 - 0.6, CUE.cut6 + 0.02, 98, 99]},
];
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));

/** `ahead`: the long film comes out of the station here and looks at the road, not back at the building. */
const head = (t: number, ahead = false) => {
	const s = dist(t), v = speedAt(t), inside = smooth(ramp(t, CUE.lift + 0.5, CUE.cut5 - 0.3));
	let [x, z] = along(s);
	const y = height(t);
	// eyes on the road ahead, further the faster it goes
	const far = lerp(5 + v * 0.055, 2.4, inside), [ax, az] = along(s + far), [bx, bz] = along(s + 0.4 * far);
	let yaw = Math.atan2(ax + bx - 2 * x, -(az + bz - 2 * z)), pitch = lerp(0.045, -0.05, inside);
	if (t > CUE.cut6) {
		// round the table to the front of the person
		const k = easeOut(ramp(t, CUE.cut6, CUE.blackout), 2.4), du = 7.2 - TARGET.u, dv = 11.6 - TARGET.v;
		const g = lerp(Math.atan2(du, dv), 0.62, k), r = lerp(Math.hypot(du, dv), 3.05, k), p = P(TARGET.u + Math.sin(g) * r, 0, TARGET.v + Math.cos(g) * r);
		x = p.x; z = p.z;
	}
	const pos = V(x, y, z);
	for (const g of GAZE) {
		if (ahead && g === GAZE[0]) continue;
		const w = smooth(ramp(t, g.t[0], g.t[1])) * (1 - smooth(ramp(t, g.t[2], g.t[3])));
		if (w <= 0) continue;
		const q = g.p.clone().sub(pos), gy = Math.atan2(q.x, -q.z), gp = Math.atan2(q.y, Math.hypot(q.x, q.z));
		yaw += wrap(gy - yaw) * w; pitch = lerp(pitch, gp, w);
	}
	return {pos, yaw, pitch};
};
/** The long film rolls once right round on the fastest straight, lifted off the road so that the town hangs overhead. Search film time: 33 to 34.25 s of the long film. */
export const SPIN = [3.745, 4.285];
export const spinAt = (t: number) => smooth(ramp(t, SPIN[0], SPIN[1]));
export const ridePose = (t: number, ahead = false): Pose => {
	const h = head(t, ahead), v = speedAt(t), turn = wrap(head(t + 0.03, ahead).yaw - head(Math.max(0, t - 0.03), ahead).yaw) / 0.06;
	// leans into the turn; the road shakes it a little
	const shake = Math.min(1, v / 260), slide = t > CUE.cut6 ? 0.12 : 0;
	const roll = Math.max(-9, Math.min(9, turn * 1.5)) * (1 - smooth(ramp(t, CUE.lift, CUE.cut5)) * 0.7) + Math.sin(t * 61) * 0.35 * shake;
	const pitch = h.pitch + Math.sin(t * 47 + 1) * 0.0028 * shake, yaw = h.yaw + Math.sin(t * 1.7) * 0.003 + slide;
	h.pos.y += Math.sin(t * 53) * 0.022 * shake;
	const spin = ahead ? spinAt(t) : 0;
	h.pos.y += 4.5 * Math.sin(Math.PI * spin) ** 2;
	return {pos: h.pos, fov: lens(t), roll: roll + (spin < 1 ? 360 * spin : 0), target: h.pos.clone().add(V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(10))};
};

const peak = (t: number, at: number, i: number, o: number) => (t < at ? ramp(t, at - i, at) : 1 - ramp(t, at, at + o));
/** Radial smear of the frame edge while moving fast, 0..1. */
export const rushAt = (t: number) => Math.max(smooth(clamp01((speedAt(t) - 60) / 420)) * 0.9, 0.6 * peak(t, CUE.cut2, 0.1, 0.25), 0.4 * peak(t, CUE.cut5, 0.16, 0.2), 0.45 * peak(t, CUE.cut6, 0.14, 0.22), 0.5 * peak(t, CUE.locked, 0.05, 0.22));

/** Light, waves and shadow box for the renderer. */
export const rideState = (t: number) => {
	const i = CUE.checks.findLastIndex((x) => t >= x), scan = [new THREE.Vector4(0, 0, -1, 0), new THREE.Vector4(0, 0, -1, 0)];
	if (t >= CUE.stationScan && t < 2.6) scan[0].set(STATION[0], STATION[1], 420 * ramp(t, CUE.stationScan, 2.6) ** 1.3, 1);
	// on the road a wave runs ahead on every beat and lights the houses
	if (t >= CUE.cut2 && t < 5.2) { const k = (t % 0.5) / 0.5, [x, z] = along(dist(t)); scan[1].set(x, z, 12 + 230 * k ** 1.3, 0.55 * (1 - k ** 2) * Math.min(1, k * 8)); }
	if (i >= 0) { const k = ramp(t, CUE.checks[i], CUE.checks[i] + 0.95); if (k < 1) scan[0].set(CENTRES[i][0], CENTRES[i][1], 90 * easeOut(k, 1.4), 0.5 * (1 - k ** 3)); }
	const [x, z] = along(dist(t)), [ax, az] = along(dist(t) + 130);
	const shadow: [number, number, number] = t < 5.1 ? [ax, az, 240] : t < 9.1 ? [0, 45, 220] : [20, -70, 260];
	return {scan, shadow, x, z, fog: 1 / 900, line: lerp(1, 0.6, ramp(t, 4.8, 5.5)), gain: 1.25};
};
export const rideGlitch = (t: number) => {
	let g = 0;
	for (const [x, q] of [[CUE.cut2, 0.45], ...CUE.checks.map((y) => [y, 0.28]), [CUE.cut5, 0.3], [CUE.cut6, 0.4]]) {
		const k = t - x;
		if (k >= 0 && k < 0.14) g = Math.max(g, q * (1 - k / 0.14) ** 2);
	}
	return g;
};
