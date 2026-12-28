/**
 * Other ways from Shibuya to Tsujido than the flight of path.ts (`transit` of the composition, '' = the flight). The film takes AC; the rest are kept to compare. They keep to M.travel .. M.arrive and end in the same picture.
 *   A  down onto the tracks and along them, close to the ground   B  from watching post to watching post
 *   C  behind the train, one window of which is lit               D  the other lines go out, his is pulled straight, the camera runs along it
 *   AC along the tracks as in A, up to the train ahead, beside the lit window, and up over the train to Tsujido
 * A, C and AC run through a small model of the line: its true course, 1 : MODEL, with the bends eased, standing on Tsujido station, so that its end is the real place.
 */
import * as THREE from 'three';
import {M} from '../mission/timeline.ts';
import {jumps} from '../mission/zoom.ts';
import {clamp01, lerp, ramp, smooth, smoother} from '../timeline.ts';
import {frameAt, spot, under, upAt} from './geo.ts';
import {CAMPUS, CUM, HOME, LINE, type SkyPose, TOTAL, detour, high, mix, onLine} from './path.ts';
import {CAMS} from './stops.ts';

export type Transit = '' | 'A' | 'B' | 'C' | 'D' | 'AC';
export const MODEL = 12, STEP = 6, TAIL = 1500;
const rad = Math.PI / 180, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const TSUJIDO = V(...spot(35.33685, 139.44706)).applyMatrix4(HOME);

/** The model: a point every STEP metres, and the metres of the real line that belong to it. */
export const RUN = (() => {
	const raw = LINE.map((p) => { const q = p.clone().applyMatrix4(HOME); return [TSUJIDO.x + (q.x - TSUJIDO.x) / MODEL, TSUJIDO.z + (q.z - TSUJIDO.z) / MODEL]; });
	const far = TOTAL / MODEL, n = Math.floor(far / STEP), at = (d: number) => { const s = Math.min(TOTAL, Math.max(0, d * MODEL)); let i = CUM.findIndex((c) => c >= s); if (i < 1) i = 1; const k = (s - CUM[i - 1]) / (CUM[i] - CUM[i - 1] || 1); return [lerp(raw[i - 1][0], raw[i][0], k), lerp(raw[i - 1][1], raw[i][1], k)]; };
	const fine = Array.from({length: n + 1}, (_, i) => at(i * STEP)), W = 40;
	const p = fine.map((_, i) => { let x = 0, z = 0, w = 0; const r = Math.min(W, i, n - i); for (let j = -r; j <= r; j++) { const g = Math.exp(-(j * j) / 500); x += fine[i + j][0] * g; z += fine[i + j][1] * g; w += g; } return [x / w, z / w]; });
	const a = p[n - 4], b = p[n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let i = 1; i <= TAIL / STEP; i++) p.push([b[0] + ((b[0] - a[0]) / l) * i * STEP, b[1] + ((b[1] - a[1]) / l) * i * STEP]);
	const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
	return {p, cum, end: cum[n], n, real: (i: number) => Math.min(TOTAL, i * STEP * MODEL)};
})();
const seek = (s: number) => { const c = RUN.cum; let lo = 0, hi = c.length - 1; s = Math.min(c[hi], Math.max(0, s)); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; } return lo + (s - c[lo]) / (c[hi] - c[lo] || 1); };
const point = (i: number) => { const k = Math.floor(i), a = RUN.p[Math.max(0, Math.min(k, RUN.p.length - 1))], b = RUN.p[Math.max(0, Math.min(k + 1, RUN.p.length - 1))]; return [lerp(a[0], b[0], i - k), lerp(a[1], b[1], i - k)]; };
/** Place on the model `s` metres from Shibuya, `side` metres to the right, `y` up, and the way it goes there. */
export const onRun = (s: number, side = 0, y = 0) => {
	const i = seek(s), [x, z] = point(i), a = point(Math.max(0, i - 3)), b = point(i + 3), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
	return {p: V(x - dz * side, y, z + dx * side), dx, dz};
};
const realAt = (s: number) => RUN.real(seek(s));
/** Metres on the model at which the real metre `m` lies. */
export const modelAt = (m: number) => { let a = 0, b = RUN.end; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (realAt(c) < m) a = c; else b = c; } return b; };

// --- when ---------------------------------------------------------------------------------------------------------------
/** Way that is covered: hard away, fast, hard braked. */
const ride = (from: number, up: number, brake: number, to: number) => {
	const v = (t: number) => smooth(ramp(t, from, up)) * (1 - smooth(ramp(t, brake, to))), n = 240, c = [0]; for (let i = 1; i <= n; i++) c.push(c[i - 1] + v(lerp(from, to, (i - 0.5) / n)));
	return (t: number) => { const x = clamp01((t - from) / (to - from)) * n, i = Math.min(n - 1, Math.floor(x)); return lerp(c[i], c[i + 1], x - i) / c[n]; };
};
const X = M.travel, END = M.arrive;
/** Down from the map onto the tracks: two jumps, the third lands. */
const FALL = [X, X + 0.25, X + 0.5];
/** From post to post; the last is Tsujido itself. */
export const POSTS = [0, 0.65, 1.3, 1.95, 2.6].map((d) => X + d);
const JUMPS: Record<Transit, number[]> = {'': [], A: FALL, B: POSTS, C: FALL, D: [], AC: FALL};

const RIDE = ride(FALL[2] - 0.15, FALL[2] + 0.9, END - 1.15, END - 0.2), RIDE_C = ride(FALL[2] - 0.3, FALL[2] + 0.6, END - 1.3, END - 0.2), SLIDE = ride(X + 1, X + 2, END - 1.5, END - 0.35);
const START = 120;
/** AC: metres of the camera from the lit window along the line; it gains on the train hard at first, then ever slower. */
const LIT_X = 2.2, BESIDE = FALL[2] + 2, LIFT = END - 1.25;
const behind = (T: number) => lerp(-620, LIT_X, 1 - (1 - ramp(T, FALL[2], BESIDE)) ** 2.2);
export const runAt = (T: number) => (current === 'AC' ? lerp(START + 620, RUN.end, RIDE(T)) : current === 'C' ? lerp(420, RUN.end - 60, RIDE_C(T)) : lerp(START, RUN.end - 260, RIDE(T)));
export const pulled = (T: number) => smoother(ramp(T, X + 0.35, X + 0.95));
export const gone = (T: number) => ramp(T, X - 0.05, X + 0.55);

// --- the line pulled straight -----------------------------------------------------------------------------------------------
const [LA0, LO0] = under(LINE[0]), [LA1, LO1] = under(LINE[LINE.length - 1]);
export const straight = (s: number, h = 6) => V(...spot(lerp(LA0, LA1, s / TOTAL), lerp(LO0, LO1, s / TOTAL), h));

// --- watching posts -----------------------------------------------------------------------------------------------------------
/** The line in the frame of a post: metres from the station, x, z. */
export const TRACKS = CAMS.map(({lat, lon}) => {
	const inv = frameAt(lat, lon).invert(), q = LINE.map((p, i) => { const l = p.clone().applyMatrix4(inv); return [CUM[i], l.x, l.z]; }), mid = q.reduce((a, b) => (Math.hypot(b[1], b[2]) < Math.hypot(a[1], a[2]) ? b : a))[0];
	return q.filter((p) => Math.abs(p[0] - mid) < 1500).map((p) => [p[0] - mid, p[1], p[2]]);
});
export const onTrack = (i: number, m: number, side = 0, y = 0) => {
	const t = TRACKS[i], j = Math.max(1, Math.min(t.length - 1, t.findIndex((p) => p[0] >= m))), a = t[j - 1], b = t[j], k = (m - a[0]) / (b[0] - a[0]), l = Math.hypot(b[1] - a[1], b[2] - a[2]) || 1, dx = (b[1] - a[1]) / l, dz = (b[2] - a[2]) / l;
	return {p: V(lerp(a[1], b[1], k) - dz * side, y, lerp(a[2], b[2], k) + dx * side), dx, dz};
};
export const postAt = (T: number) => (current === 'B' ? POSTS.filter((t) => T >= t - 1e-6).length - 1 : -1);
/** Metres from the station at which the middle of the train is; it hops, as everything that is watched, so that the light on it stays sharp. */
export const passing = (T: number) => { const i = postAt(T); return lerp(-330, 300, Math.floor((T - POSTS[i]) * 14 + 1e-3) / 14 / (POSTS[1] - POSTS[0])); };

// --- cameras ------------------------------------------------------------------------------------------------------------------
type Local = {pos: THREE.Vector3; target: THREE.Vector3; fov: number; roll?: number};
/** From the frame of the campus into that of Shibuya, in which the approach thinks. */
const out = (p: Local): SkyPose => ({pos: p.pos.applyMatrix4(CAMPUS), target: p.target.applyMatrix4(CAMPUS), up: V(0, 1, 0).transformDirection(CAMPUS), fov: p.fov, roll: p.roll ?? 0});
const above = (T: number): SkyPose => {
	const D = T < FALL[1] ? 24000 * Math.exp(-1.2 * (T - FALL[0])) : 3400 * Math.exp(-1.6 * (T - FALL[1])), o = onLine(500), up = onLine(4500).sub(o).normalize();
	return {pos: o.clone().addScaledVector(upAt(o), D), target: o, up, fov: 40, roll: 0};
};
const land = (T: number, p: SkyPose, arrive: (T: number) => SkyPose, from: number) => { const b = smoother(ramp(T, from, END)); return b > 0 ? mix(p, arrive(T), b) : p; };
const POSE: Record<Exclude<Transit, ''>, (T: number, arrive: (T: number) => SkyPose) => SkyPose> = {
	A: (T, arrive) => {
		if (T < FALL[2]) return above(T);
		const s = runAt(T), v = smooth(ramp(T, FALL[2], FALL[2] + 1)) * (1 - ramp(T, END - 1.15, END - 0.4)), rise = smooth(ramp(T, END - 1.25, END - 0.3)), y = 3.4 + 26 * (1 - smooth(ramp(T, FALL[2], FALL[2] + 0.5))) ** 2 + 70 * rise;
		const c = onRun(s, -1.9, y), a = onRun(s + 90, -1.9, 0), b = onRun(s + 200, -1.9), bend = Math.atan2(c.dx * b.dz - c.dz * b.dx, c.dx * b.dx + c.dz * b.dz);
		return land(T, out({pos: c.p, target: a.p.setY(lerp(4.4, 0, rise)), fov: lerp(52, 74, v), roll: -(bend / rad) * 0.32 * v}), arrive, END - 1.1);
	},
	B: (T, arrive) => {
		const i = postAt(T);
		if (i >= CAMS.length) { const t = V(TSUJIDO.x, 0, TSUJIDO.z), k = T - POSTS[4]; return land(T, out({pos: V(t.x + 210 - 12 * k, 75, t.z - 150), target: V(t.x - 60, 0, t.z + 40), fov: 44}), arrive, POSTS[4] + 0.45); }
		const c = CAMS[i], k = (T - POSTS[i]) / (POSTS[1] - POSTS[0]); // it hangs still and turns after him in small jerks
		const t = onTrack(i, c.look + 0.22 * lerp(-330, 300, Math.round(k * 6) / 6)).p;
		return out({pos: onTrack(i, c.back, c.side, c.up).p, target: t, fov: 46});
	},
	C: (T, arrive) => {
		if (T < FALL[2]) return above(T);
		const s = runAt(T), k = smooth(ramp(T, FALL[2], END - 0.9)), q = onRun(s + lerp(-125, 12, k), lerp(17, 21, k), lerp(31, 7.5, k)), t = onRun(s + lerp(12, 2, k), 1.9, 2.4);
		return land(T, out({pos: q.p, target: t.p, fov: lerp(44, 40, k), roll: lerp(-3, 0, k)}), arrive, END - 1.05);
	},
	AC: (T, arrive) => {
		if (T < FALL[2]) return above(T);
		const s = runAt(T), d = behind(T), v = smooth(ramp(T, FALL[2], FALL[2] + 1)), over = smooth(ramp(d, -360, -150)), near = smooth(ramp(d, -170, -90)), close = ramp(d, -40, 0), rise = smoother(ramp(T, LIFT, END - 0.2));
		const off = smooth(ramp(T, BESIDE - 0.5, LIFT + 0.3)); // it draws off sideways, so that the rails and the masts between rush by
		const side = lerp(lerp(-1.9, 3.3, over) + 4.6 * off, 16, rise), y = lerp(3.4 + 26 * (1 - smooth(ramp(T, FALL[2], FALL[2] + 0.5))) ** 2, 95, rise) + 0.8 * off, at = s + d - 75 * rise + 2.4 * (0.5 - off) * close;
		const c = onRun(at, side, y), b = onRun(at + 200, side), bend = Math.atan2(c.dx * b.dz - c.dz * b.dx, c.dx * b.dx + c.dz * b.dz);
		const ahead = onRun(at + 90, lerp(-1.9, 1, over), 4.4).p, window = onRun(s + LIT_X, -1.9, 2.85).p;
		return land(T, out({pos: c.p, target: ahead.lerp(window, near), fov: lerp(lerp(lerp(52, 74, v), 58, close), 48, rise), roll: -(bend / rad) * 0.32 * v * (1 - close) + 5 * Math.sin(Math.PI * ramp(d, -360, -150))}), arrive, END - 0.95);
	},
	D: (T, arrive) => {
		const s = TOTAL * SLIDE(T), at = straight(s), next = straight(Math.min(TOTAL, s + 100)).sub(straight(Math.min(TOTAL - 1, s))), up = upAt(at), dir = next.addScaledVector(up, -next.dot(up)).normalize(), h = lerp(520, 1000, smooth(ramp(T, END - 1.5, END - 0.6)));
		const low: SkyPose = {pos: at.clone().addScaledVector(up, h).addScaledVector(dir, -h * 1.5).addScaledVector(V(0, 0, 0).crossVectors(dir, up), h * 0.35), target: at.clone().addScaledVector(dir, h * 1.7), up, fov: 46, roll: 0};
		const q = smooth(ramp(T, X + 0.9, X + 1.85)), a = (1 - Math.exp(-6 * q)) / (1 - Math.exp(-6));
		return land(T, a < 1 ? mix(high(T), low, a) : low, arrive, END - 1.3);
	},
};

export let current: Transit = '';
/** Metres of the real line that lie behind him. */
const went = (T: number) => {
	if (T >= END) return TOTAL;
	if (current === 'D') return TOTAL * SLIDE(T);
	if (current === 'B') { const i = postAt(T); if (i < 0) return 0; if (i >= CAMS.length) return TOTAL; const o = V(...spot(CAMS[i].lat, CAMS[i].lon, 6)), n = LINE.reduce((b, p, j) => (p.distanceTo(o) < LINE[b].distanceTo(o) ? j : b), 0); return CUM[n] + Math.min(0, passing(T)); }
	if (T < FALL[2]) return 0;
	const a = realAt(runAt(FALL[2])), b = realAt(runAt(END)); return (TOTAL * (realAt(runAt(T)) - a)) / (b - a);
};
/** The model, a post or the plain map: what the renderer has to draw. */
export const inside = (T: number) => (current === 'A' || current === 'C' || current === 'AC' ? T >= FALL[2] - 1e-6 && T < END : current === 'B' ? T >= X - 1e-6 && T < POSTS[4] - 1e-6 : false);

export const setTransit = (id: Transit) => {
	if (id === current) return;
	current = id; jumps.length = 0; jumps.push(...JUMPS[id]); jumps.clear = id === 'B' ? 0.15 : undefined;
	if (!id) { detour.pose = detour.state = detour.went = detour.place = undefined; return; }
	detour.pose = POSE[id]; detour.went = went;
	// where he is, not where the model stands
	detour.place = (T) => (inside(T) ? under(onLine(went(T))) : undefined);
	detour.state = (T, s) => {
		if (T < X || T >= END) return s;
		const speed = id === 'D' ? 0.8 * Math.sin(Math.PI * ramp(T, X + 0.9, END - 0.4)) ** 1.3 : id === 'A' ? (T < FALL[2] ? 0 : 0.6 * smooth(ramp(T, FALL[2] + 0.1, FALL[2] + 0.9)) * (1 - ramp(T, END - 0.9, END - 0.2)) + 0.25 * Math.sin(Math.PI * ramp(T, END - 1.1, END))) : id === 'AC' ? (T < FALL[2] ? 0 : 0.6 * smooth(ramp(T, FALL[2] + 0.1, FALL[2] + 0.7)) * (1 - ramp(behind(T), -150, -10)) + 0.2 * Math.sin(Math.PI * ramp(T, END - 0.95, END))) : id === 'C' ? (T < FALL[2] ? 0 : 0.21 + 0.2 * Math.sin(Math.PI * ramp(T, END - 1.1, END))) : T > POSTS[4] + 0.4 ? 0.4 * Math.sin(Math.PI * ramp(T, POSTS[4] + 0.4, END)) : 0;
		const home = id === 'B' ? (T >= POSTS[4] - 1e-6 ? 1 : 0) : smooth(ramp(T, END - (id === 'D' ? 1.35 : id === 'C' ? 1.2 : 1), END - 0.4));
		return {...s, home, rush: speed, photo: id === 'D' ? lerp(0.42, 0.05, pulled(T)) : 0.42, way: id === 'D' ? 1 - ramp(T, END - 0.9, END - 0.2) : 1, net: id === 'D' ? 0.35 : s.net};
	};
};
