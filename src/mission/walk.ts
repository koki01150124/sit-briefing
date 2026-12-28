/**
 * On foot from Tsujido Station to the gate of the campus (`walk` of the composition). The film takes AE; the rest are kept to compare ('' = the ride of the search film).
 *   A  along the row of his own past images   B  from street camera to street camera   C  from straight above, after a dot and its trail
 *   D  dead straight, through the houses       E  the town is dark, a wave runs ahead over road and walls and shows it   AE  A in the dark of E
 * All are shorter than the ride: they fill the last LEN seconds before M.survey, and the film leaves out what is before (`filmTime`).
 */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {ridePose} from '../search/ride.ts';
import {along, mark, monotone} from '../search/route.ts';
import {lerp, ramp, smooth, smoother} from '../timeline.ts';
import {LOG} from './story.ts';
import {BUILT, M, STILL, clock, past} from './timeline.ts';
import {type Campus, type Placed, campus, saved, skip} from './campus.ts';
import {hurried, read} from './tempo.ts';
import {hops} from './zoom.ts';

export type Walk = '' | 'A' | 'B' | 'C' | 'D' | 'E' | 'AE';
export const CHOSEN: Walk = 'AE';
export let walk: Walk = '';
export const LEN = 6, FROM = M.survey - LEN;
/** Film time of a moment of the running film: the seconds between the station and FROM are not there. */
const cutTime = (T: number, id: Walk, to: Campus = '') => { const t = past(T); return skip(id && t >= M.ride - 1e-6 ? t + FROM - M.ride : t, to); };
const cutLength = (id: Walk, to: Campus = '') => M.total - (STILL.to - STILL.at) - (BUILT.to - BUILT.at) - (id ? FROM - M.ride : 0) - saved(to);
const tables = new Map<string, ReturnType<typeof hurried>>();
const table = (id: Walk, to: Campus) => { const k = `${id}/${to}`; if (!tables.has(k)) tables.set(k, hurried(cutLength(id, to), (f) => cutTime(f, id, to))); return tables.get(k)!; };
/** The same with the speed of each passage (tempo.ts): what the film shows T seconds after its start. */
export const filmTime = (T: number, id: Walk, to: Campus = '') => cutTime(read(table(id, to).to, T), id, to);
/** Length of the film on its own clock. */
export const lengthOf = (id: Walk, to: Campus = '') => table(id, to).length;
export const walking = (T: number) => walk !== '' && T >= FROM - 1e-6 && T < M.survey;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FIRST = ridePose(0, true), LAST = ridePose(clock(M.survey), true);
/** Metres along the way at which the campus scan takes over. */
export const END = (() => { let b = 0, m = 1e9; for (let s = mark('gate') - 20; s < mark('gate') + 40; s += 0.1) { const [x, z] = along(s), d = Math.hypot(x - LAST.pos.x, z - LAST.pos.z); if (d < m) { m = d; b = s; } } return b; })();
const way = (s: number) => { const a = along(s - 1), b = along(s + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return {x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l}; };
/** `side` metres to the right of the way. */
export const beside = (s: number, side = 0) => { const q = way(s); return {...q, x: q.x - q.dz * side, z: q.z + q.dx * side}; };

const RUNS: Record<string, (t: number) => number> = {
	A: monotone([[0, 0], [0.5, 5], [1.5, 25], [2.2, 130], [3.1, 760], [3.8, 1270], [4.4, END - 42], [5.3, END - 11], [LEN, END]]),
	C: monotone([[0, 0], [1, 24], [1.8, 150], [3.6, 1010], [4.6, 1390], [5.3, END - 8], [LEN, END]]),
	D: monotone([[0, 0], [0.7, 7], [1.5, 60], [2.6, 420], [4, 1130], [5.1, 1362], [LEN, 1403]]),
	E: monotone([[0, 0], [0.8, 10], [1.6, 70], [2.6, 420], [3.9, 1180], [4.8, END - 40], [LEN, END]]),
};
const run = (t: number) => (RUNS[walk === 'AE' ? 'A' : walk] ?? RUNS.E)(t);
const pace = (t: number) => (run(Math.min(LEN, t + 0.02)) - run(Math.max(0, t - 0.02))) / 0.04;

/** Metres made along the way. */
export const metres = (T: number) => run(Math.max(0, Math.min(LEN, T - FROM)));
/** Metres a second at which the camera of A and AE comes by a place. */
export const paceAt = (() => { const N = 600, s = Array.from({length: N + 1}, (_, i) => RUNS.A((LEN * i) / N)); return (x: number) => { const i = Math.max(1, Math.min(N, s.findIndex((q) => q >= x) < 0 ? N : s.findIndex((q) => q >= x))); return ((s[i] - s[i - 1]) * N) / LEN; }; })();

// --- B: the street cameras ------------------------------------------------------------------------------------------------
/** Where the camera hangs (metres along the way, to the side, up), where he walks (from, to), lens. */
export const POSTS = [
	{at: 0, cam: [46, -2.2, 4.6], he: [20, 33], fov: 38, name: 'STREET CAM 01'}, {at: 1.5, cam: [318, -2, 5.6], he: [328, 341], fov: 36, name: 'STREET CAM 02'},
	{at: 3, cam: [842, 2.4, 4.8], he: [817, 831], fov: 36, name: 'STREET CAM 03'}, {at: 4.5, cam: [END + 14, -3, 4.8], he: [END - 12, END + 3], fov: 40, name: 'GATE CAM'},
] as const;
export const postAt = (t: number) => POSTS.findLastIndex((p) => t >= p.at - 1e-6);
/** He is played back at a few pictures a second. */
const TICK = 9;
export const walker = (t: number) => { const p = POSTS[postAt(t)], k = Math.floor((t - p.at) * TICK + 1e-3) / TICK / 1.5; return lerp(p.he[0], p.he[1], k); };
const post = (t: number): Pose => {
	const p = POSTS[Math.max(0, postAt(t))], c = beside(p.cam[0], p.cam[1]), turn = Math.round(((t - p.at) / 1.5) * 5) / 5, h = beside(lerp(p.he[0], p.he[1], 0.3 + 0.4 * turn));
	return {pos: V(c.x, p.cam[2], c.z), target: V(h.x, 1.1, h.z), fov: p.fov, roll: 0};
};

// --- D: the straight line --------------------------------------------------------------------------------------------------
const A0 = V(FIRST.pos.x, 0, FIRST.pos.z), CORNER = V(150, 0, 2), DIR = CORNER.clone().sub(A0).normalize(), STRAIGHT = CORNER.distanceTo(A0) - 24;
export const AXIS = {x: A0.x, z: A0.z, dx: DIR.x, dz: DIR.z, len: STRAIGHT};
const line = (s: number) => { if (s < STRAIGHT) return A0.clone().addScaledVector(DIR, s); const a = A0.clone().addScaledVector(DIR, STRAIGHT), k = Math.min(1.6, (s - STRAIGHT) / (1403 - STRAIGHT)), e = V(LAST.pos.x, 0, LAST.pos.z); return a.multiplyScalar((1 - k) ** 2).addScaledVector(CORNER, 2 * k * (1 - k)).addScaledVector(e, k * k); };

// --- cameras -----------------------------------------------------------------------------------------------------------------
const dirOf = (p: Pose) => p.target.clone().sub(p.pos).normalize();
const blend = (a: Pose, b: Pose, k: number): Pose => { if (k <= 0) return a; if (k >= 1) return b; const pos = a.pos.clone().lerp(b.pos, k), d = dirOf(a).lerp(dirOf(b), k).normalize(); return {pos, target: pos.clone().addScaledVector(d, 10), fov: lerp(a.fov, b.fov, k), roll: lerp(a.roll, b.roll, k)}; };
const lean = (s: number, v: number) => { const a = way(s), b = way(s + 8 + v * 0.05); return Math.max(-8, Math.min(8, Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz) * 40)); };
const road = (t: number, side: number, y: number, slow: number, fast: number): Pose => {
	const s = run(t), v = pace(t), c = beside(s, side), a = beside(s + 9 + v * 0.055, side * 0.3), k = Math.min(1, v / 420), b = Math.min(1, v / 200);
	return {pos: V(c.x, y + Math.sin(t * 53) * 0.02 * b, c.z), target: V(a.x, lerp(1.15, 1.6, k), a.z), fov: lerp(slow, fast, smooth(k)), roll: lean(s, v) * k + Math.sin(t * 61) * 0.3 * b};
};
const POSE: Record<Exclude<Walk, ''>, (t: number) => Pose> = {
	A: (t) => road(t, -0.75, 1.42, 52, 84), AE: (t) => road(t, -0.75, 2.2, 52, 84), E: (t) => road(t, 0, lerp(1.2, 2.6, smooth(ramp(t, 0.3, 1.6))), 60, 86), B: post,
	C: (t) => {
		const s = run(t), a = beside(s - 34), b = beside(s + 70), l = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, up = smoother(ramp(t, 0.1, 1.5)) * (1 - smoother(ramp(t, 4.35, LEN))), h = lerp(0.9, 88, up), c = beside(s), back = lerp(6, 14, up);
		return {pos: V(c.x - dx * back, h, c.z - dz * back), target: V(c.x + dx * 6, 0, c.z + dz * 6), fov: lerp(58, 66, up), roll: 0};
	},
	D: (t) => {
		const s = run(t), v = pace(t), p = line(s), a = line(s + 6 + v * 0.03), k = Math.min(1, v / 380), y = lerp(0.8, 2.1, smooth(ramp(t, 0.3, 1.3)));
		return {pos: p.setY(y + Math.sin(t * 53) * 0.02 * k), target: a.setY(y + 0.1), fov: lerp(60, 82, smooth(k)), roll: Math.sin(t * 61) * 0.3 * k};
	},
};
export const walkPose = (T: number): Pose => {
	const t = Math.max(0, Math.min(LEN, T - FROM)), p = POSE[walk as Exclude<Walk, ''>](t);
	if (walk === 'B') return p;
	return blend(blend(FIRST, p, smoother(ramp(t, 0, 0.75))), LAST, smoother(ramp(t, LEN - 0.8, LEN)));
};

// --- what is drawn --------------------------------------------------------------------------------------------------------------
/** Strength of the wave. With the row of images it stands back behind them, most of all at the gate. */
const force = (t: number) => (walk === 'AE' ? lerp(0.26, 0.07, smooth(ramp(t, 4, 4.8))) : 0.85);
const dark = () => walk === 'E' || walk === 'AE';
/** How far the wave is from the station (straight, up the walls as well). */
const wave = (t: number) => { const [x, z] = along(run(t)); return Math.hypot(x - A0.x, z - A0.z) + lerp(0, 16, smooth(ramp(t, 0, 0.9))) + Math.min(46, pace(t) * 0.09); };
export const walkState = (T: number) => {
	const t = Math.max(0, Math.min(LEN, T - FROM)), v = pace(t), s = run(t), p = walkPose(T).pos, a = walk === 'D' ? line(s + 60) : (() => { const q = beside(s + (walk === 'B' ? 0 : 70)); return V(q.x, 0, q.z); })(), b = walk === 'B';
	return {
		scan: dark() ? new THREE.Vector4(A0.x, A0.z, wave(t), force(t)) : new THREE.Vector4(0, 0, -1, 0),
		veil: dark() ? new THREE.Vector4(A0.x, A0.z, wave(t), 0.97 * smooth(ramp(t, 0, 0.45))) : new THREE.Vector4(0, 0, 0, 0),
		bore: walk === 'D' ? new THREE.Vector3(smooth(ramp(t, 0.35, 1.1)) * 2.5, 4.6, Math.min(STRAIGHT + 14, s + 16 + v * 0.13)) : new THREE.Vector3(0, 0, 0),
		trail: walk === 'C' && t > 0.75 ? s : -1, dot: walk === 'C' ? ramp(t, 0.6, 0.9) * (1 - ramp(t, 5.2, 5.6)) : 0,
		shadow: (b ? [p.x, p.z, 120] : [a.x, a.z, 240]) as [number, number, number], fog: walk === 'C' ? 1 / 1500 : b ? 1 / 420 : dark() ? 1 / 600 : 1 / 700, line: b ? 0.8 : walk === 'C' ? 0.7 : 0.9, gain: 1.25,
		rush: b ? 0 : walk === 'C' ? 0.25 * Math.sin(Math.PI * ramp(t, 4.4, LEN)) : (walk === 'AE' ? 0.35 : 0.85) * smooth(ramp(v, 60, 480)),
	};
};
/** After the walk the wave does not stop at the gate: while the camera rises it runs on over the town, the dark opening with it, until it has left the picture. */
const onward = (T: number) => wave(LEN) + 5000 * ramp(T, M.survey, M.survey + 1.15) ** 1.7;
export const afterVeil = (T: number) => new THREE.Vector4(A0.x, A0.z, onward(T), dark() && T < M.survey + 1.15 ? 0.97 : 0);
export const afterGlow = (T: number) => (dark() && T < M.survey + 1.15 ? new THREE.Vector4(A0.x, A0.z, onward(T), lerp(force(LEN), 0.6, smooth(ramp(T, M.survey, M.survey + 0.3)))) : undefined);

/** His past images: metres along the way, brightness, how much of it is there. */
const ROW = (() => { const o: number[] = []; let s = 5; while (s < END + 5) { o.push(s); const left = END + 5 - s; s += left < 46 ? lerp(0.62, 2.6, left / 46) : s < 40 ? 2.9 : 5; } return o; })();
export const ghosts = (T: number): Placed[] => {
	const t = T - FROM;
	if (walk === 'B') { const s = walker(t); return [{...beside(s), s, k: 1.7, there: 1}]; }
	if (walk !== 'A' && walk !== 'AE') return [];
	// at the gate the images run together: the last ones come one after the other, and he walks
	const c = run(t), gone = campus === 'A' ? 0 : ramp(t, LEN - 0.5, LEN - 0.1), now = lerp(END - 26, END + 5, ramp(t, 4.15, LEN - 0.55)), alive = smooth(ramp(t, 4.1, 4.5));
	return ROW.filter((s) => s > c - 1 && s < c + 120).map((s) => ({...beside(s, 0.55), s, k: lerp(0.5, 1.15, smooth(ramp(s, END - 40, END + 4))) * (walk === 'AE' ? 1.5 : 1) * lerp(1, s > now ? 0 : 0.04 + 1.1 * Math.exp(-(now - s) / 0.6), alive), there: s < NEAR ? 2 : 1 - gone})).filter((g) => g.k > 0.01);
};

/** The first of them stand on the road already while he comes out of the station, so the row does not break off (there = 2: seen in the dark as well). */
const NEAR = 16;
export const firstSteps = (T: number): Placed[] => { const k = ramp(T, M.ride - 1.25, M.ride - 0.75); return walk === 'AE' && k > 0 ? ROW.filter((s) => s < NEAR).map((s) => ({...beside(s, 0.55), s, k: 0.75, there: k < 1 ? k : 2})) : []; };

const SAID = LOG.find((l) => l.at === M.ride + 0.3)!;
export const setWalk = (id: Walk) => {
	if (id === walk) return;
	walk = id; hops.length = 0; if (id === 'B') hops.push(...POSTS.map((p) => FROM + p.at), M.survey);
	SAID.at = id ? FROM + 0.3 : M.ride + 0.3;
};
export const NAME: Record<Walk, string> = {'': '', A: 'RECORD TRACE', B: '', C: 'OVERHEAD TRACK', D: 'DIRECT LINE', E: 'SURFACE SCAN', AE: 'RECORD TRACE'};
