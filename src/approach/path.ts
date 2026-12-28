/** The approach: camera and fronts. Everything in the frame of Shibuya (geo.ts), film time in seconds. */
import * as THREE from 'three';
import {briefPose} from '../mission/brief.ts';
import {M, flow} from '../mission/timeline.ts';
import {campus} from '../sites/campus.ts';
import {clamp01, easeOut, lerp, ramp, smooth, smoother} from '../timeline.ts';
import {altitude, frameAt, spot, upAt} from './geo.ts';
import {CENTRE, checkRing, himAt} from './crowd.ts';
import {shot, speed} from '../scene/rig.ts';
import {DOWN, FIND, MAP, stepped, taken} from '../mission/zoom.ts';
import line from './line.json' with {type: 'json'};

export type SkyPose = {pos: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3; fov: number; roll: number};
const rad = Math.PI / 180, V = (p: [number, number, number]) => new THREE.Vector3(...p);

// --- over the town while it is put together -----------------------------------------------
const km = Math.log;
/** The film opens over the tracks south of the station, as high as the roofs of the tallest towers, already on its way: it flies along the rails at CRUISE metres a second while the town comes up in front of it, from near to far. From BRAKE on it slows down, hard at first and then ever more gently, looks a little further down, and has all but stopped when the scan runs out over the finished town. */
const EYE = 235, HUB = [122, 200], CRUISE = 240, BRAKE = 2.8, STOP = 2, REST = 300, CREEP = 8;
/** Metres from the point it looks at. */
const away = (T: number) => REST - CREEP * Math.max(0, T - BRAKE) + (T < BRAKE ? CRUISE * (BRAKE - T + STOP / 3) : (CRUISE * STOP / 3) * (1 - ramp(T, BRAKE, BRAKE + STOP)) ** 3);
/** 0 at rest, 1 when the assembly starts. */
const still = (T: number) => 1 - Math.exp((-1.2 * Math.max(0, away(T) - REST)) / 304);
const TURN = {yaw: (T: number) => 33 + 3.5 * still(T) - 0.5 * Math.max(0, T - BRAKE), pitch: (T: number) => 19.5 - 2.5 * still(T), far: (T: number) => km(away(T))};
/** On top of the flight it comes in on a quarter of an ellipse, from LEFT metres to the left and HIGH metres up, down and round to the right, as fast as it flies: quick at first, level at the end, where it drifts on along the same curve for a last few degrees. */
const LEFT = 340, HIGH = 230, START = 1.8, DRIFT = 7;
const arc = (T: number) => (90 * (1 - Math.min(1, (away(Math.min(T, BRAKE + STOP)) - REST + CREEP * Math.max(0, Math.min(T, BRAKE + STOP) - BRAKE)) / (away(START) - REST))) + DRIFT * smooth(ramp(T, BRAKE + 0.4, M.cross + 0.6))) * rad;
const over = (T: number): SkyPose => {
	const yaw = TURN.yaw(T) * rad, D = away(T), phi = arc(T), left = LEFT * Math.cos(phi), up = HIGH * (1 - Math.sin(phi)), side = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
	const pos = new THREE.Vector3(HUB[0] + Math.sin(yaw) * D, EYE + up, HUB[1] + Math.cos(yaw) * D).addScaledVector(side, left);
	// it looks less far to the side than it stands: at first the tracks lie on the right of the picture, then they come to its middle
	return {pos, target: new THREE.Vector3(HUB[0], EYE + 0.3 * up - Math.tan(TURN.pitch(T) * rad) * D, HUB[1]).addScaledVector(side, 0.5 * left), up: new THREE.Vector3(0, 1, 0), fov: 44, roll: 0};
};

// --- up until all the railways are in view ------------------------------------------------------------------------------------
/** Direction and height angle in which it starts: those in which he is left behind. */
const UP = [2, 70], OUT = 430, WIDE = 185e3, CLOSE = 98e3, NET = new THREE.Vector3(...spot(35.55, 139.66)), HALF = new THREE.Vector3(...spot(35.485, 139.58));
/** Straight up, in one go; later the whole map is swung round, once. */
const RISE = shot([[M.rise, 0], [M.rise, 1, 0, 2.5]]), ROUND = shot([[M.take, 0], [M.take, 152, 0, 1]]);
export const high = (T: number): SkyPose => {
	const e = RISE(T), z = stepped(T, MAP, 0, 1);
	const D = Math.exp(lerp(Math.log(OUT), lerp(Math.log(WIDE), Math.log(CLOSE), z), e)), far = (D - OUT) / (lerp(WIDE, CLOSE, z) - OUT);
	const yaw = lerp(UP[0], 0, e) + 3 * ramp(flow(T), M.rise, flow(M.travel)) - 1.5 * (M.rise - Math.min(T, M.rise)) + ROUND(T), pitch = lerp(UP[1], 76, e), c = Math.cos(pitch * rad) * D;
	// once the line is chosen the map turns until the way to Tsujido leads up the picture
	const centre = NET.clone().lerp(HALF, z), target = new THREE.Vector3(-30, 45, -50).lerp(centre, far);
	const pos = new THREE.Vector3(Math.sin(yaw * rad) * c, Math.sin(pitch * rad) * D, Math.cos(yaw * rad) * c).addScaledVector(centre, far);
	return {pos, target, up: new THREE.Vector3(0, 1, 0), fov: 44, roll: 0};
};

// --- on the crossing: now, in the record, and after him to the station ------------------------------------------------------------
const round = (x: number, y: number, z: number, yaw: number, pitch: number, D: number, fov: number, roll = 0): SkyPose => {
	const c = Math.cos(pitch * rad) * D, target = new THREE.Vector3(x, y, z);
	return {pos: new THREE.Vector3(x + Math.sin(yaw * rad) * c, y + Math.sin(pitch * rad) * D, z + Math.cos(yaw * rad) * c), target, up: new THREE.Vector3(0, 1, 0), fov, roll};
};
/** Now: two jumps down, then a still picture close to the ground, all through the check. The record: one move, up over the crossing and round until it looks straight down on everybody who was there. */
const OVER = M.past + 0.55, LONG = 2, SWING = shot([[DOWN[1], 22, 0.6], [OVER, -16, -1.5, LONG]]), LEAN = shot([[DOWN[1], 18], [OVER, 80, 0, LONG]]), AWAY = shot([[DOWN[1], km(47), -0.02], [OVER, km(82), 0, LONG]]);
/** Him: in the middle of the picture, whatever he does. */
const HELD_X = shot([[M.hit, -6, 3]]);
const low = (T: number): SkyPose => {
	if (T < M.hit) return taken(T, DOWN) < 2 ? round(CENTRE[0], 1.5, CENTRE[1], SWING(DOWN[1]), 20, 150, 44) : round(CENTRE[0], 1.5, CENTRE[1], SWING(T), LEAN(T), Math.exp(AWAY(T)), 44);
	if (T >= M.follow) return high(T); // one jump out: his way to the station lies in the picture
	const h = himAt(T);
	return round(h.x, 1.3, h.z, HELD_X(T), 24, taken(T, FIND) < 2 ? 34 : 17 * Math.exp(-0.02 * (T - FIND[1])), 40);
};

// --- along the railway ---------------------------------------------------------------------------------------------------------
export const LINE = line.p.map(([la, lo]) => V(spot(la, lo, 6)));
export const CUM = LINE.reduce<number[]>((a, p, i) => { a.push(i ? a[i - 1] + p.distanceTo(LINE[i - 1]) : 0); return a; }, []);
export const TOTAL = CUM[CUM.length - 1];
export const onLine = (s: number, out = new THREE.Vector3()) => {
	s = Math.min(TOTAL, Math.max(0, s)); let lo = 0, hi = CUM.length - 1;
	while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CUM[m] <= s) lo = m; else hi = m; }
	return out.lerpVectors(LINE[lo], LINE[hi], (s - CUM[lo]) / (CUM[hi] - CUM[lo] || 1));
};
/** The line with its bends taken out: the camera does not follow every curve. */
const soft = (s: number) => { const o = new THREE.Vector3(), p = new THREE.Vector3(); let w = 0; for (let i = -6; i <= 6; i++) { const g = Math.exp(-(i * i) / 12); o.addScaledVector(onLine(s + i * 2600, p), g); w += g; } return o.multiplyScalar(1 / w); };
/** Metres along the line that are drawn, that the light on it has run, and that the camera has covered. */
export const headAt = (T: number) => TOTAL * smooth(ramp(T, M.take, M.take + 0.7));
/** Another way to Tsujido (transit.ts), when one is chosen. */
export const detour: {pose?: (T: number, arrive: (T: number) => SkyPose) => SkyPose; went?: (T: number) => number; place?: (T: number) => [number, number] | undefined; state?: <S extends {net: number}>(T: number, s: S) => S} = {};
export const wentAt = (T: number) => detour.went ? detour.went(T) : TOTAL * smooth(ramp(T, M.travel - 0.1, M.arrive - 0.75));
const covered = (T: number) => TOTAL * smoother(ramp(T, M.travel, M.arrive - 0.15));
export const CAMPUS = frameAt(campus.lat, campus.lon);
export const HOME = new THREE.Matrix4().copy(CAMPUS).invert();
/** The first picture of the briefing in this frame. */
const arrive = (T: number): SkyPose => {
	const p = briefPose(T);
	return {pos: p.pos.applyMatrix4(CAMPUS), target: p.target.applyMatrix4(CAMPUS), up: new THREE.Vector3(0, 1, 0).transformDirection(CAMPUS), fov: p.fov, roll: p.roll};
};
const chase = (T: number): SkyPose => {
	const k = ramp(T, M.travel, M.arrive), s = covered(T), h = 1200 + 8000 * Math.sin(Math.PI * lerp(0.3, 1, k)) ** 1.4, ground = soft(s), ahead = soft(Math.min(TOTAL, s + h * 0.9 + 5000));
	const up = upAt(ground), dir = ahead.clone().sub(ground).addScaledVector(up, -ahead.clone().sub(ground).dot(up)).normalize();
	if (dir.lengthSq() < 0.5) dir.set(-0.6, 0, 0.8);
	const pos = ground.clone().addScaledVector(up, h).addScaledVector(dir, -h * 0.55);
	return {pos, target: ground.clone().addScaledVector(dir, h * 0.75), up, fov: 40, roll: 0};
};
const facing = (p: SkyPose) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p.pos, p.target, p.up));
/** Between two cameras; steady also when the view passes straight down. */
export const mix = (a: SkyPose, b: SkyPose, k: number): SkyPose => {
	const q = facing(a).slerp(facing(b), k), pos = a.pos.clone().lerp(b.pos, k);
	return {pos, target: pos.clone().add(new THREE.Vector3(0, 0, -1000).applyQuaternion(q)), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q), fov: lerp(a.fov, b.fov, k), roll: lerp(a.roll, b.roll, k)};
};
export const approachPose = (T: number): SkyPose => {
	if (T < M.cross) return over(T);
	if (T < M.rise) return low(T);
	if (T < M.travel) return high(T);
	if (T >= M.arrive) return arrive(T);
	if (detour.pose) return detour.pose(T, arrive);
	// down from the heights by the same share every moment, as in the fall at the start
	const q = smooth(ramp(T, M.travel, M.travel + 2.3)), a = (1 - Math.exp(-5 * q)) / (1 - Math.exp(-5)), b = smoother(ramp(T, M.arrive - 2.2, M.arrive));
	const m = a < 1 ? mix(high(T), chase(T), a) : chase(T);
	return b > 0 ? mix(m, arrive(T), b) : m;
};
export const applySky = (cam: THREE.PerspectiveCamera, p: SkyPose) => {
	const h = Math.max(20, altitude(p.pos));
	cam.fov = p.fov; cam.position.copy(p.pos); cam.up.copy(p.up); cam.lookAt(p.target); cam.rotateZ(p.roll * rad);
	cam.near = Math.max(1, h * 0.03); cam.far = 4e7; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
};
/** The same camera seen from the campus frame, for the town of the briefing. */
export const homePose = (p: SkyPose) => ({pos: p.pos.clone().applyMatrix4(HOME), target: p.target.clone().applyMatrix4(HOME), up: p.up.clone().transformDirection(HOME), fov: p.fov, roll: p.roll});

/** Metres along the tracks at which the search comes to Tsujido (`found` in public/data/network.json). */
export const FOUND = 50041;
/** Share of the candidate `i` that is drawn. */
export const candidate = (T: number, i: number) => smooth(ramp(T, M.found + 0.05 + i * 0.12, M.found + 0.45 + i * 0.12));
/** The lengths of the assembly below are laid out for one second; it takes this share of it (its beginnings are in M). */
const QUICK = 0.7;
/** The assembly runs from near to far: metres of way over the surface, from the lower edge of the picture (NEAR) across the town and up the last tower. Slow close by and faster the farther it is, so that on the picture it climbs evenly towards the horizon. */
const EDGE = 3000, NEAR = 320, front = (T: number, at: number, length: number, e = 2.6, len = length * QUICK) => (T < at ? -200 : T >= at + len ? 1e6 : NEAR + (EDGE - NEAR) * ramp(T, at, at + len) ** e);
/** How strongly a metre of wall counts in the assembly: enough to see the scan climb, not so much that a near tower stands later than a far one. */
export const UP_WALLS = 1.5;
/** Metres that glow behind the front of the assembly: more the farther away it is, so that it is as broad on the picture. */
const band = (T: number) => Math.min(200, Math.max(26, 0.13 * Math.min(EDGE, front(T, M.streets, 0.6)), 0.13 * Math.min(1, ramp(T, M.frames, M.frames + 0.6 * QUICK) ** 2.6) * EDGE));
/** The scans of the finished town, both from the middle of the crossing: out over all of Shibuya, and the check of those who are there. */
export const TOUR = {at: M.city + 1.85, to: M.city + 2.27};
export const waveAt = (T: number) => {
	if (T >= TOUR.at && T < TOUR.to + 0.4) { const k = (T - TOUR.at) / (TOUR.to - TOUR.at); return {way: 1500 * k ** 1.35, glow: lerp(60, 260, Math.min(1, k)), k: 0.85, up: 2.2}; } // on past the last tower until its glow has left the picture as well
	if (T >= M.sweep && T < M.absent + 0.7) return {way: checkRing(T), glow: 30, k: 1, up: 1};
	return {way: -1, glow: 1, k: 0, up: 1};
};
export const approachState = (T: number) => { const s = stateOf(T); return detour.state ? detour.state(T, s) : s; };
const stateOf = (T: number) => {
	const fly = ramp(T, M.travel, M.arrive), town = ramp(T, M.rise + 0.6, M.rise + 1.4);
	return {
		/** the land: how far its layers are drawn, and how strongly; they step back as the town comes to stand on them */
		land: front(T, M.streets, 0.5, 2.2), layers: T >= M.cross ? 0 : lerp(1, 0.6, smooth(ramp(T, M.solid, M.done + 0.3))),
		/** roads, what stands along them, buildings, traffic: the first scan and the second */
		sent: [front(T, M.streets, 0.55), front(T, M.things, 0.55), front(T, M.frames, 0.6), front(T, M.life, 0.5)], set: [front(T, M.streets + 0.14 * QUICK, 0.55), front(T, M.things + 0.14 * QUICK, 0.55), front(T, M.solid, 0.58), front(T, M.life + 0.1 * QUICK, 0.5)],
		rails: smooth(ramp(T, M.logoOut + 0.05, M.logoGone + 0.1)),
		/** the stations from the inside: there with the tracks, out from Shibuya to the next ones; gone when the buildings stand over them */
		hall: T < M.logoOut ? 0 : 1 - smooth(ramp(T, M.solid, M.done + 0.1)), halls: 1900 * ramp(T, M.logoOut + 0.05, M.logoGone + 0.3) ** 1.6,
		/** the photograph gives way to the bare ground on which the town is put together, and comes back for the flight */
		photo: T < M.rise ? 0.01 : T < M.travel ? 0.01 + 0.17 * smooth(ramp(T, M.rise + 0.2, M.net + 0.2)) + 0.24 * smooth(ramp(T, M.net + 0.5, M.net + 1.5)) : lerp(0.42, 1, smooth(ramp(T, M.travel, M.travel + 1.4))),
		town: 1 - town, home: smooth(ramp(T, M.sight, M.arrive - 0.35)), way: T < M.take ? 0 : 1 - ramp(T, M.arrive - 0.5, M.arrive - 0.05),
		/** the railways: how far they are drawn round Shibuya, how far the search has run along them, and what is left of both */
		band: band(T), wave: T < M.net ? -1 : T > M.net + 0.7 ? 1e7 : 3.2e5 * ramp(T, M.net, M.net + 0.7) ** 1.7, front: T < M.search ? -1 : FOUND * ramp(T, M.search, M.found) ** 1.15,
		net: 1 - 0.55 * smooth(ramp(T, M.found, M.found + 0.5)) - 0.2 * smooth(ramp(T, M.take, M.take + 0.5)) - 0.25 * smooth(ramp(T, M.sight - 0.6, M.sight + 0.6)), seek: 1 - 0.8 * ramp(T, M.found, M.found + 0.6),
		others: T < M.found ? 0 : 1 - ramp(T, M.take, M.take + 0.5),
		rush: T >= M.city && T < M.cross ? 0.12 * Math.min(1, Math.max(0, -speed(TURN.far, T) - 0.07) * 2) : T >= M.past && T < M.hit ? 0.30 * Math.min(1, speed(LEAN, T) / 55) : T < M.travel ? Math.max(T > M.take + 0.4 ? 0.21 : 0, 0.42 * Math.sin(Math.PI * ramp(T, M.rise, M.rise + 2.5)) ** 1.5) : 0.21 * (1 - ramp(fly, 0.1, 0.3)) + 0.8 * Math.sin(Math.PI * clamp01(fly)) ** 1.6,
		fade: smooth(ramp(T, 0, 0.7)) * (T >= M.past && T < M.hit ? 0.92 : 1), stars: 0,
		punch: T >= M.done ? easeOut(1 - ramp(T, M.done, M.done + 0.5), 1) : 0,
	};
};
