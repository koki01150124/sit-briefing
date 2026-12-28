/** The way through Tsujido Station: platform, stairs, ticket gates, free passage, south stairs, start of the ride. */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {ridePose} from '../search/ride.ts';
import {monotone} from '../search/route.ts';
import {V} from '../sites/types.ts';
import {lerp, ramp, smooth} from '../timeline.ts';
import type {Placed} from '../mission/campus.ts';
import {M} from '../mission/timeline.ts';
import st from './station.json' with {type: 'json'};

/** Frame of the station: a along the platform to the east, b towards the south, metres, from the middle of the platform. */
const TILT = 0.0555, C = Math.cos(TILT), S = Math.sin(TILT), OX = st.origin[0], OZ = st.origin[1] - 0.5;
export const P = (a: number, y: number, b: number) => V(OX + a * C + b * S, y, OZ - a * S + b * C);
export const toAB = (x: number, z: number): [number, number] => { const q = z + 0.5; return [x * C - q * S, x * S + q * C]; };
/** Heights: platform, floor of the station building. OSM and PLATEAU have neither; usual values. */
export const LOW = 1.1, UP = 7;
const steps = (id: number) => { const p = st.steps.find((s) => s.id === id)!.p, q: [number, number][] = []; for (let i = 0; i < p.length; i += 2) q.push(toAB(p[i], p[i + 1])); return q; };
const way = st.paths.find((p) => p.id === 560333291)!, mid = way.p.slice(4, 12);
export const GATE = toAB(st.gate.p[0], st.gate.p[1])[0];
const axis = [0, 2, 4, 6].reduce((s, i) => s + toAB(mid[i], mid[i + 1])[0], 0) / 4;
export const PASS = {a0: axis - way.w / 2, a1: axis + way.w / 2, b0: toAB(way.p[0], way.p[1])[1], b1: 15};
const east = steps(560333289), west = steps(560333290);
export const EXIT = {b: (east[0][1] + east[1][1]) / 2 + 0.3, w: 3.9, east: east[1][0], west: west[1][0]};
/** Stairs from the platform: position from the two stair roofs in the PLATEAU outline of the building. */
export const STAIR = {a0: -25, a1: -13, b: 2.2, w: 3.6}, ESC = {b: -3, w: 2.6};

const E = 1.15, end = ridePose(0, true);
const pts: [THREE.Vector3, string?][] = [
	[P(-58, LOW + E, 2.6)], [P(-44, LOW + E, 2.5)], [P(-31, LOW + E, 2.25)], [P(STAIR.a0, LOW + E + 0.1, STAIR.b), 'foot'], [P(-19, (LOW + UP) / 2 + E + 0.1, STAIR.b)], [P(STAIR.a1, UP + E + 0.1, STAIR.b), 'top'],
	[P(-8, UP + E, 1.5)], [P(0, UP + E, 0.2)], [P(5, UP + E, -0.02)], [P(GATE, UP + E, -0.02), 'gate'], [P(12, UP + E, 0.4)], [P(14.2, UP + E, 2.6)], [P(15.2, UP + E, 7), 'corner'], [P(16.4, UP + E, 10.8)],
	[P(PASS.a1, UP + E, EXIT.b), 'down'], [P((PASS.a1 + EXIT.east) / 2, UP / 2 + E, EXIT.b)], [P(EXIT.east, E, EXIT.b + 0.1), 'out'], [P(35.5, 0.95, 15)], [P(38, 0.8, 20)], [P(37.6, 0.65, 29)], [P(37.2, 0.58, 35)], [end.pos],
];
const curve = new THREE.CatmullRomCurve3(pts.map((p) => p[0]), false, 'centripetal');
curve.arcLengthDivisions = 1200;
const LEN = curve.getLength(), lens = curve.getLengths(1200);
const mark = (n: string) => lens[Math.round((pts.findIndex((p) => p[1] === n) / (pts.length - 1)) * 1200)];
/** Seconds after M.station. */
export const AT = {foot: 1.6, top: 2.4, gate: 3.2, corner: 3.7, down: 4.1, out: 4.75, end: M.ride - M.station};
/** How the station is drawn, seconds after M.station: 0 lines only, 1 what it is made of, 2 as the street outside, so that the way out shows no seam. */
export const SKINS: [number, number][] = [[-1, 0], [0.62, 1], [1.5, 0], [2.12, 1], [3.02, 0], [3.5, 1], [4.05, 2]];
/** Before, after, how much of the picture has changed over. */
export const skin = (T: number): [number, number, number] => { const t = T - M.station; let i = SKINS.findLastIndex((s) => t >= s[0]); i = Math.max(i, 1); return t < SKINS[1][0] ? [0, 0, 1] : [SKINS[i - 1][1], SKINS[i][1], Math.min(1, 0.34 + (t - SKINS[i][0]) / 0.1)]; };
const dist = monotone([[0, 0], [0.7, 8], [AT.foot, mark('foot')], [AT.top, mark('top')], [AT.gate, mark('gate')], [AT.corner, mark('corner')], [AT.down, mark('down')], [AT.out, mark('out')], [AT.end, LEN]]);
const on = (s: number) => curve.getPointAt(Math.max(0, Math.min(1, s / LEN)));
export const walked = (T: number) => dist(T - M.station);
export const speed = (T: number) => (walked(T + 0.02) - walked(T - 0.02)) / 0.04;
export const NAME_BOARD = P(-46, 3, 0);

const look = (t: number) => {
	const s = dist(t), pos = on(s), out = end.target.clone().sub(end.pos).normalize();
	const past = Math.max(0, s + 5 - LEN), dir = on(s + 5).addScaledVector(out, past).sub(pos).normalize();
	// eyes a little calmer than the slope of the stairs
	dir.y *= 0.75; dir.normalize();
	const w = 0.75 * (1 - smooth(ramp(t, 0.5, 1.05)));
	if (w > 0) dir.lerp(NAME_BOARD.clone().sub(pos).normalize(), w).normalize();
	return {pos, dir: dir.lerp(out, smooth(ramp(t, AT.end - 0.45, AT.end))).normalize()};
};
/** How far the wave from the end of the platform has got. */
export const waved = (T: number) => { const d = T - M.station - 0.1; return d > 0 ? 38 * d + 30 * d ** 2.5 : -1; };
/** His past images lead through the station as they do along the road after it (walk.ts); the wave brings them out. Through the gate he goes in the middle. Far enough apart, and dim close to the camera, that their passing does not flicker. */
export const footprints = (T: number): Placed[] => {
	const c = walked(T), o = P(-58, 0, 0), r = waved(T), g = mark('gate'), list: Placed[] = [];
	for (let s = 4; s < LEN - 0.5; s += 5.2) {
		if (s < c - 1 || s > c + 60) continue;
		const p = on(s), a = on(s - 0.6), b = on(s + 0.6), l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, side = 0.55 * smooth(ramp(Math.abs(s - g), 1.5, 5));
		list.push({x: p.x - dz * side, y: Math.max(0, p.y - E), z: p.z + dx * side, dx, dz, s, k: lerp(0.3, 1.6, smooth(ramp(s - c, 0.8, 5))), there: Math.max(0, Math.min(1, (r - Math.hypot(p.x - o.x, p.z - o.z)) / 5))});
	}
	return list.filter((q) => q.there > 0);
};
export const stationPose = (T: number): Pose => {
	const t = Math.max(0, Math.min(AT.end, T - M.station)), {pos, dir} = look(t), k = smooth(ramp(t, AT.end - 0.5, AT.end));
	const p = look(Math.max(0, t - 0.05)).dir, n = look(Math.min(AT.end, t + 0.05)).dir, turn = Math.asin(Math.max(-1, Math.min(1, p.x * n.z - p.z * n.x))) / 0.1;
	const walk = 1 - k; pos.y += Math.sin(t * 19) * 0.03 * walk;
	return {pos, target: pos.clone().addScaledVector(dir, 10), fov: lerp(74, end.fov, k), roll: lerp(Math.max(-7, Math.min(7, turn * 1.3)) + Math.sin(t * 9.5) * 0.3, end.roll, k)};
};
