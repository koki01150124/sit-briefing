/**
 * Other ways from the gate of the campus to the one who is looked for, to choose from (`campus` of the composition, '' = as it was).
 *   A  his past images lead over the dark campus into Building 1   B  the five buildings are checked at once, four go out
 *   C  Building 1 comes apart storey by storey, in between and down to the ground floor   D  from the look through the roof straight down into the room
 *   E  the room is dark, one after the other is lit and goes out; at last the points that fell apart at the gate gather and are him   BDE  all three
 *   R  as the model film finds its man: the dark town from almost straight above, the ground floor of Building 1 shows through it as thin orange lines; and in the same take the camera comes down through the storeys, in at his back, out at his chest and into the screen of his laptop (plunge.ts), without the dossier. Adopted
 * Each takes the place of a stretch of the film (SLOT) and leaves out what it makes needless (`CUTS`).
 */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {ridePose} from '../search/ride.ts';
import {PEOPLE, W} from '../search/room.ts';
import {DIRECT_XZ, monotone} from '../search/route.ts';
import {clamp01, easeOut, lerp, ramp, smooth, smoother} from '../timeline.ts';
import {LOG, type Entry} from './story.ts';
import {M, clock} from './timeline.ts';
import {drops} from './zoom.ts';

export type Campus = '' | 'A' | 'B' | 'C' | 'D' | 'E' | 'BDE' | 'R';
/** The one that is used unless told otherwise. */
export const ADOPTED: Campus = 'R';
export let campus: Campus = '';
const has = (c: string, id: Campus = campus) => id.includes(c);
const PICK = M.checks[0] - 0.9; // SELECT
/** Start of the stretch each one draws itself, all end where the old film goes on. */
export const SLOT = {A: M.lift - 5, B: 64.4, C: M.room - 4.1, D: M.room - 1.5, R: M.card - 7.2};
/** R: here the camera begins to fall; FALLEN = behind him. */
export const DIVE = M.card - 4.4, FALLEN = M.card - 2.9;
/** He is caught in the brackets; then the camera drops. */
export const LOCK = SLOT.R + 2.1;
/** Start of the shot into the screen; before M.end there is no cut then. */
export const plungeFrom = () => (has('R') ? DIVE : M.end);
/** The look through the roof lasts until here before the fall. */
const LOOKED = M.xray + 2.9;
/** End of the scan of the campus. */
const SCANNED = M.survey + 3.8;
/** What is left out between the scan from the air and the look into Building 1; the camera does not notice. */
export const GAP = SLOT.R - SCANNED;
/** In the air the camera circles over the campus all the while the wave runs, as in the model film: into the turn as it climbs, then evenly on. Centre, direction it looks from (degrees), distance, height angle, lens. */
const TURN = {rate: 42, in: 0.9, az: 48, r: 330, el: 41, fov: 46, c: [-6, 6, 62]};
type Ring = {c: number[]; az: number; r: number; el: number; fov: number; roll: number};
const circling = (T: number): Ring => { const t = T - M.survey, on = t < TURN.in ? (t * t) / (2 * TURN.in) : t - TURN.in / 2; return {...TURN, az: TURN.az + TURN.rate * Math.max(0, on), r: TURN.r * Math.exp(-0.03 * t), roll: 0}; };
const placed = ({c, az, r, el, fov, roll}: Ring): Pose => { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return {pos: new THREE.Vector3(c[0] + Math.sin(a) * Math.cos(e) * r, c[1] + Math.sin(e) * r, c[2] + Math.cos(a) * Math.cos(e) * r), target: new THREE.Vector3(c[0], c[1], c[2]), fov, roll}; };
export const circle = (T: number) => placed(circling(T));
export const surveyEnd = () => (has('R') ? SCANNED : PICK);
type Cut = {at: number; to: number};
const cutsOf = (id: Campus): Cut[] => [
	...(has('A', id) ? [{at: M.survey, to: SLOT.A}] : []), ...(has('B', id) ? [{at: PICK, to: SLOT.B}] : []),
	...(has('R', id) ? [{at: SCANNED, to: SLOT.R}] : []),
	...(has('C', id) ? [{at: M.xray, to: SLOT.C}] : []), ...(has('D', id) ? [{at: LOOKED, to: SLOT.D}] : []),
];
/** From the running film to the clock of M, and how much is left out. */
export const skip = (T: number, id: Campus) => cutsOf(id).reduce((t, c) => (t >= c.at - 1e-6 ? t + c.to - c.at : t), T);
export const saved = (id: Campus) => cutsOf(id).reduce((s, c) => s + c.to - c.at, 0);

const NEW: Record<string, Entry[]> = {
	A: [{at: SLOT.A + 0.4, text: '構内の足取りを追跡', len: 2.6}, {at: M.lift + 0.2, text: '対象は1号館の中へ', hot: true, len: 2.6}],
	B: [{at: SLOT.B + 0.4, text: '学科棟 5棟を一斉に照合', len: 2.8}],
	C: [{at: SLOT.C + 0.5, text: '1号館を階ごとに分解', len: 2.4}],
	D: [], E: [],
	R: [{at: SLOT.R + 0.01, text: '1号館　1階に、誰かいる', hot: true, len: 2.05}, {at: LOCK, text: '間違いない　この人', hot: true, len: 2.4}, {at: FALLEN - 0.2, text: 'この映像を作ってる最中よ　Claude Code に、任せきりで', hot: true, len: 2.75}],
};
const ALL = [...LOG];
export const setCampus = (id: Campus) => {
	if (id === campus) return;
	campus = id; const cuts = cutsOf(id), ends = {A: M.lift, B: M.chosen - 0.01, C: M.room, D: M.room, R: M.card}, own = (['A', 'B', 'C', 'D', 'R'] as const).filter((c) => has(c));
	const kept = ALL.filter((l) => !cuts.some((c) => l.at >= c.at && l.at < c.to) && !own.some((c) => l.at >= SLOT[c] && l.at < ends[c]));
	LOG.length = 0; LOG.push(...[...kept, ...[...id].flatMap((c) => NEW[c])].sort((a, b) => a.at - b.at));
	drops.length = 0; if (has('C') || has('D')) drops.push(M.room);
	if (has('C')) drops.unshift(SLOT.C);
};

/** Which of the new stretches is on. */
export const stage = (T: number): '' | 'A' | 'C' | 'D' | 'R' => (has('R') ? (T >= SLOT.R - 1e-6 && T < DIVE ? 'R' : '') : T >= M.room - 1e-6 || T < M.survey ? '' : has('A') && T >= SLOT.A - 1e-6 && T < M.lift ? 'A' : has('C') && T >= SLOT.C - 1e-6 ? 'C' : has('D') && T >= SLOT.D - 1e-6 ? 'D' : '');
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const dirOf = (p: Pose) => p.target.clone().sub(p.pos).normalize();
const blend = (a: Pose, b: Pose, k: number): Pose => { if (k <= 0) return a; if (k >= 1) return b; const pos = a.pos.clone().lerp(b.pos, k), d = dirOf(a).lerp(dirOf(b), k).normalize(); return {pos, target: pos.clone().addScaledVector(d, 10), fov: lerp(a.fov, b.fov, k), roll: lerp(a.roll, b.roll, k)}; };

// --- A: over the campus after him --------------------------------------------------------------------------------------------
const CUM = [0]; for (let i = 1; i < DIRECT_XZ.length; i++) CUM.push(CUM[i - 1] + Math.hypot(DIRECT_XZ[i][0] - DIRECT_XZ[i - 1][0], DIRECT_XZ[i][1] - DIRECT_XZ[i - 1][1]));
const on = (s: number): [number, number] => { const i = Math.max(1, Math.min(CUM.length - 1, CUM.findIndex((c) => c >= s))), k = (s - CUM[i - 1]) / (CUM[i] - CUM[i - 1] || 1); return [lerp(DIRECT_XZ[i - 1][0], DIRECT_XZ[i][0], k), lerp(DIRECT_XZ[i - 1][1], DIRECT_XZ[i][1], k)]; };
export const inside = (s: number, side = 0) => { const a = on(s - 1.5), b = on(s + 1.5), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; return {x: (a[0] + b[0]) / 2 - dz * side, z: (a[1] + b[1]) / 2 + dx * side, dx, dz}; };
const near = (p: THREE.Vector3) => { let b = 0, m = 1e9; for (let s = 1400; s < CUM[CUM.length - 1]; s += 0.25) { const [x, z] = on(s), d = Math.hypot(x - p.x, z - p.z); if (d < m) { m = d; b = s; } } return b; };
const GATE = ridePose(clock(M.survey), true), COURT = ridePose(clock(M.lift), true), S0 = near(GATE.pos), S1 = near(COURT.pos);
const lead = monotone([[SLOT.A, S0], [SLOT.A + 0.7, S0 + 9], [SLOT.A + 2.2, S0 + 74], [SLOT.A + 3.5, S0 + 152], [SLOT.A + 4.4, S1 - 11], [M.lift, S1]]);
const pace = (T: number) => (lead(Math.min(M.lift, T + 0.03)) - lead(Math.max(SLOT.A, T - 0.03))) / 0.06;
const leadPose = (T: number): Pose => {
	const s = lead(T), v = pace(T), c = inside(s, -0.6), a = inside(s + 9 + v * 0.06, -0.1), b = inside(s + 6), turn = Math.atan2(c.dx * b.dz - c.dz * b.dx, c.dx * b.dx + c.dz * b.dz), k = clamp01(v / 60);
	const p: Pose = {pos: V(c.x, 1.4 + Math.sin(T * 47) * 0.015 * k, c.z), target: V(a.x, 1.7, a.z), fov: lerp(60, 78, smooth(k)), roll: Math.max(-6, Math.min(6, turn * 14)) * k};
	return blend(blend(GATE, p, smoother(ramp(T, SLOT.A, SLOT.A + 0.8))), COURT, smoother(ramp(T, M.lift - 0.9, M.lift)));
};
export type Placed = {x: number; /** floor he walks on, 0 = street */ y?: number; z: number; dx: number; dz: number; s: number; k: number; there: number};
/** One walks ahead, those behind him fade, those to come are only just there. */
export const trail = (T: number): Placed[] => {
	if (!has('A') || T < SLOT.A || T > M.lift + 2.4) return [];
	const c = T < M.lift ? lead(T) : S1 + 9 * ramp(T, M.lift, M.lift + 2.4), now = c + lerp(5, 9, smooth(ramp(T, SLOT.A, SLOT.A + 1.5))), out = 1 - ramp(T, M.lift + 1.4, M.lift + 2.3), o: Placed[] = [];
	for (let s = Math.ceil((c - 1) / 1.1) * 1.1; s < c + 46; s += 1.1) { const n = Math.round(s / 1.1), ahead = s > now; if (ahead && n % 3) continue; o.push({...inside(s, 0.5), s, k: ahead ? 0.55 : 0.12 + 1.5 * Math.exp(-(now - s) / 1.1), there: out}); }
	return o;
};
/** Light on the dark campus: what the walk had shown draws together, then the wave goes ahead of him. Strength, darkness. */
export const leadLight = (T: number) => {
	const p = T < M.lift ? leadPose(T).pos : COURT.pos, r = Math.max(lerp(420, 0, easeOut(ramp(T, SLOT.A, SLOT.A + 0.9), 2)), Math.hypot(p.x - GATE.pos.x, p.z - GATE.pos.z) + 24), off = 1 - smooth(ramp(T, M.lift, M.lift + 0.9));
	return {veil: new THREE.Vector4(GATE.pos.x, GATE.pos.z, r, 0.96 * off), scan: new THREE.Vector4(GATE.pos.x, GATE.pos.z, r, 0.24 * off * ramp(T, SLOT.A + 0.6, SLOT.A + 1))};
};

// --- B: all at once ---------------------------------------------------------------------------------------------------------------
const START = SLOT.B + 0.6, OVER = [66.35, 66.65, 66.95, 67.25, M.chosen];
export const atOnce = () => has('B');
/** Height of the light on building i, and its verdict; where there is no match the light sinks to the ground. */
export const bulk = (i: number, T: number) => ({front: easeOut(ramp(T, START + i * 0.05, START + 1.2 + i * 0.05), 1.3) * (OVER[i] < M.chosen ? 1 - smooth(ramp(T, OVER[i] + 0.12, OVER[i] + 0.62)) : 1), done: ramp(T, OVER[i], OVER[i] + 0.12), on: T >= START});
/** 0..1 until the verdict, more after it. */
export const bulkShare = (i: number, T: number) => (T < START ? -1 : (T - START) / (OVER[i] - START));
export const bulkScan = (T: number) => { const k = ramp(T, START, START + 1.5); return new THREE.Vector4(0, 45, k > 0 && k < 1 ? 230 * easeOut(k, 1.4) : -1, k > 0 && k < 1 ? 0.45 * (1 - k ** 2) : 0); };
/** The camera loses no way over the minutes that are left out: it takes it in while they are checked. */
export const drift = (T: number) => (has('B') && T >= SLOT.B && T < M.chosen ? lerp(T - (SLOT.B - PICK), T, smooth(ramp(T, SLOT.B, M.chosen))) : T);

// --- C and D: into the building from above ------------------------------------------------------------------------------------------
const ROOM = ridePose(clock(M.room), true);
export const DROP_FROM = LOOKED, PART_FROM = M.xray - 1e-3;
/** `from` = the picture before the cut. */
export const fallPose = (T: number, from: Pose): Pose => {
	const k = ramp(T, SLOT.D, M.room), w = 1 - (1 - k ** 2.6) ** 1.9, pos = from.pos.clone().lerp(ROOM.pos, w); pos.y = lerp(from.pos.y, ROOM.pos.y, w); 
	const lab = V(...((p) => [p[0], 0.8, p[1]] as [number, number, number])(W(1.5, 9))), d = lab.sub(pos).normalize().lerp(dirOf(from), 1 - smooth(ramp(k, 0, 0.45))).lerp(dirOf(ROOM), smooth(ramp(k, 0.8, 1))).normalize();
	return {pos, target: pos.clone().addScaledVector(d, 10), fov: lerp(from.fov, ROOM.fov, smooth(k)) + 16 * Math.sin(Math.PI * k), roll: 9 * Math.sin(Math.PI * smooth(ramp(k, 0.2, 1)))};
};
/** Storeys, ground floor first: lifted by, dissolved. */
export const storeys = (T: number) => [0, 1, 2, 3].map((i) => ({lift: i ? [0, 9, 21, 35][i] * smoother(ramp(T, SLOT.C + 0.15 + (3 - i) * 0.22, SLOT.C + 1.35 + (3 - i) * 0.22)) : 0, gone: i ? ramp(T, M.room - 0.75 + (i - 1) * 0.12, M.room - 0.3 + (i - 1) * 0.12) : 0}));
export const partPose = (T: number, from: Pose): Pose => {
	const k = smoother(ramp(T, SLOT.C + 0.5, M.room)), a = from.pos, b = V(-30, 14, -60), c = V(-4, 7.6, -70), g = V(9, 5.6, -73), e = ROOM.pos;
	const path = new THREE.CatmullRomCurve3([a, b, c, g, e], false, 'centripetal'), pos = path.getPoint(k ** 0.9), lab = V(16, lerp(12, 1.6, smooth(ramp(k, 0, 0.7))), -71), d = lab.sub(pos).normalize();
	d.lerp(dirOf(from), 1 - smooth(ramp(T, SLOT.C, SLOT.C + 1.2))).lerp(dirOf(ROOM), smooth(ramp(k, 0.9, 1))).normalize();
	return {pos, target: pos.clone().addScaledVector(d, 10), fov: lerp(from.fov, ROOM.fov, smooth(k)), roll: 0};
};
// --- R: seen through the town ------------------------------------------------------------------------------------
/** One take from the scan of the campus into the screen: nothing may flicker in it that looks like a cut. */
export const oneTake = (T: number) => has('R') && T >= SLOT.R - 1e-6 && T < M.card;
/** How far the storeys are gone (ground floor first), the lines drawn over them, the look of the room 0..1. */
export const entering = (T: number) => { const d = T - DIVE; return {gone: [0, 1, 2, 3].map((i) => ramp(d, 0.35 + (3 - i) * 0.13, 0.7 + (3 - i) * 0.13)), over: 1 - smooth(ramp(d, 0.5, 1.05)), look: smooth(ramp(d, 0.35, 1.3))}; };
/** Out of the circle without a stop: the turn runs out behind his back while the camera closes in on Building 1, until it hangs almost straight above him. */
const IN = 2.1, HALT = DIVE - SLOT.R, BACK = 318, SLOW = 3;
export const abovePose = (T: number): Pose => {
	const d = T - SLOT.R, a = circling(T - GAP), k = smoother(ramp(d, 0, IN)), look = smooth(ramp(d, 0, 1.15)), a0 = circling(SCANNED).az, u = ramp(d, 0, HALT);
	const az = d >= HALT ? BACK + SLOW * (d - HALT) : a0 * (2 * u ** 3 - 3 * u ** 2 + 1) + TURN.rate * HALT * (u ** 3 - 2 * u ** 2 + u) + BACK * (3 * u ** 2 - 2 * u ** 3) + SLOW * HALT * (u ** 3 - u ** 2);
	return placed({c: [13, 2, -84].map((v, i) => lerp(a.c[i], v, look)), az, r: Math.exp(lerp(Math.log(a.r), Math.log(122), k)), el: lerp(a.el, 63, k), fov: lerp(a.fov, 42, k), roll: -4 * k});
};
/** The wave from the building over the town, on until its last light has left the picture, and the light in the lines behind it. */
export const through = (T: number) => { const d = T - SLOT.R - 0.85, r = d < 0 ? -1 : 480 * ramp(d, 0, 1.05) ** 1.1; return {scan: new THREE.Vector4(21, -78, r, 0.8), reach: d < 0 ? -1 : 34 * easeOut(ramp(d, 0.12, 0.7), 1.3), seen: PEOPLE.map((_, i) => (d < 0 ? 0 : 1.4 * ramp(d, 0.45 + i * 0.05, 0.75 + i * 0.05) * lerp(1, i === PEOPLE.length - 1 ? 1.5 : 0.22, ramp(T, LOCK + 0.1, LOCK + 0.35))))}; };

export const stagePose = (T: number, from: Pose): Pose => { const s = stage(T); return s === 'R' ? abovePose(T) : s === 'A' ? leadPose(T) : s === 'C' ? partPose(T, from) : fallPose(T, from); };

// --- E: the dark room ------------------------------------------------------------------------------------------------------------------
/** Who is lit when; the one by the door is behind the camera. */
const LIT: [number, number][] = [[2, M.room + 0.25], [1, M.room + 0.85], [3, M.room + 1.35], [5, M.room + 1.85], [4, M.room + 2.4]];
const HELD = 0.5, COME = M.room + 3.3;
export const hunting = (T: number) => has('E') && T >= M.room - 1e-6 && T < M.board;
export const hunt = (T: number) => {
	const me = PEOPLE.length - 1, q = LIT.find(([, at]) => T >= at && T < at + HELD), his = T >= COME, k = q ? (T - q[1]) / HELD : 0, up = smooth(ramp(T, M.locked + 0.1, M.locked + 1.1));
	const [x, z] = W(PEOPLE[q ? q[0] : me].u, PEOPLE[q ? q[0] : me].v), r = q ? 2.9 * easeOut(Math.min(1, k * 3), 2) : his ? lerp(1.2, 3.4, smooth(ramp(T, COME, M.locked))) + 30 * up : -1;
	return {
		seen: PEOPLE.map((_, i) => { if (i === me) return his ? 1.4 : 0; const at = LIT.find((l) => l[0] === i)?.[1] ?? 1e6; return T < at ? 0 : T < at + HELD ? Math.min(1.4, (T - at) / 0.11) : Math.max(0, 1 - (T - at - HELD) / 0.35); }),
		veil: new THREE.Vector4(x, z, r, 0.97 * (1 - up)), scan: new THREE.Vector4(x, z, r, r > 0 ? (q ? 0.7 * (1 - k ** 2) : 0.16 * (1 - up)) : 0), gather: 1 - ramp(T, COME, M.locked - 0.35), lock: his ? 1 : 0, ring: ramp(T, M.locked, M.locked + 0.12),
	};
};
/** The readings on him come only when he is there. */
export const READ = M.locked - 0.4;
export const stageName = (T: number) => (hunting(T) ? 'ROOM SEARCH' : {'': '', A: 'RECORD TRACE', C: 'STRUCTURE', D: 'DIRECT ENTRY', R: 'SUBJECT SEARCH'}[stage(T)]);
