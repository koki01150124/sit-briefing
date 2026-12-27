/** The approach: camera and fronts. Everything in the frame of Shibuya (geo.ts), film time in seconds. */
import * as THREE from 'three';
import {briefPose} from '../mission/brief.ts';
import {M} from '../mission/timeline.ts';
import {campus} from '../sites/campus.ts';
import {clamp01, easeOut, lerp, ramp, smooth, smoother} from '../timeline.ts';
import {altitude, frameAt, spot, upAt} from './geo.ts';
import {CENTRE, himAt} from './crowd.ts';
import {shot, speed} from '../scene/rig.ts';
import {DOWN, FIND, MAP, stepped, taken} from '../mission/zoom.ts';
import line from './line.json' with {type: 'json'};

export type SkyPose = {pos: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3; fov: number; roll: number};
const rad = Math.PI / 180, V = (p: [number, number, number]) => new THREE.Vector3(...p);

// --- over the town while it is put together -----------------------------------------------
const km = Math.log;
/** The film opens on the picture in which the town is put together: low over the southern edge, the bare tracks running away into the picture. It waits there while the waves run out from below; when all stands it moves in on the crossing, once, and stays. */
const TOWN = 0, GO = M.done + 0.05, TURN = {
	yaw: shot([[TOWN, 37, -0.8], [GO, 22, -0.8, 1.7]]), pitch: shot([[TOWN, 30], [GO, 45, 0, 1.7]]),
	far: shot([[TOWN, km(1000), -0.03], [GO, km(650), -0.03, 1.7]]), aim: shot([[TOWN, 0], [GO, 30, 0, 1.7]]),
};
const over = (T: number) => round(-30, TURN.aim(T), -50, TURN.yaw(T), TURN.pitch(T), Math.exp(TURN.far(T)), 44);

// --- up until all the railways are in view ------------------------------------------------------------------------------------
/** Direction and height angle in which it starts: those in which he is left behind. */
const UP = [2, 70], OUT = 430, WIDE = 185e3, CLOSE = 98e3, NET = new THREE.Vector3(...spot(35.55, 139.66)), HALF = new THREE.Vector3(...spot(35.485, 139.58));
/** Straight up, in one go; later the whole map is swung round, once. */
const RISE = shot([[M.rise, 0], [M.rise, 1, 0, 2.5]]), ROUND = shot([[M.take, 0], [M.take, 152, 0, 1]]);
const high = (T: number): SkyPose => {
	const e = RISE(T), z = stepped(T, MAP, 0, 1);
	const D = Math.exp(lerp(Math.log(OUT), lerp(Math.log(WIDE), Math.log(CLOSE), z), e)), far = (D - OUT) / (lerp(WIDE, CLOSE, z) - OUT);
	const yaw = lerp(UP[0], 0, e) + 3 * ramp(T, M.rise, M.travel) - 1.5 * (M.rise - Math.min(T, M.rise)) + ROUND(T), pitch = lerp(UP[1], 76, e), c = Math.cos(pitch * rad) * D;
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
export const wentAt = (T: number) => TOTAL * smooth(ramp(T, M.travel - 0.1, M.arrive - 0.75));
const covered = (T: number) => TOTAL * smoother(ramp(T, M.travel, M.arrive - 0.15));
export const CAMPUS = frameAt(campus.lat, campus.lon);
const HOME = new THREE.Matrix4().copy(CAMPUS).invert();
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
const mix = (a: SkyPose, b: SkyPose, k: number): SkyPose => {
	const q = facing(a).slerp(facing(b), k), pos = a.pos.clone().lerp(b.pos, k);
	return {pos, target: pos.clone().add(new THREE.Vector3(0, 0, -1000).applyQuaternion(q)), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q), fov: lerp(a.fov, b.fov, k), roll: lerp(a.roll, b.roll, k)};
};
export const approachPose = (T: number): SkyPose => {
	if (T < M.cross) return over(T);
	if (T < M.rise) return low(T);
	if (T < M.travel) return high(T);
	if (T >= M.arrive) return arrive(T);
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
export const candidate = (T: number, i: number) => smooth(ramp(T, M.found + 0.1 + i * 0.18, M.found + 0.65 + i * 0.18));
const EDGE = 2300, front = (T: number, at: number, len: number) => (T < at ? -200 : T >= at + len ? 1e6 : EDGE * ramp(T, at, at + len) ** 1.7);
export const approachState = (T: number) => {
	const fly = ramp(T, M.travel, M.arrive), town = ramp(T, M.rise + 0.6, M.rise + 1.4);
	return {
		/** the land: how far its layers are drawn, and how strongly; they step back as the town comes to stand on them */
		land: T < M.streets ? -1 : T >= M.streets + 0.7 ? 1e6 : 3200 * ramp(T, M.streets, M.streets + 0.7) ** 1.4, layers: T >= M.cross ? 0 : lerp(1, 0.6, smooth(ramp(T, M.solid, M.done + 0.3))),
		/** roads, what stands along them, buildings, traffic: the first scan and the second */
		sent: [front(T, M.streets, 0.45), front(T, M.things, 0.45), front(T, M.frames, 0.5), front(T, M.life, 0.4)], set: [front(T, M.streets + 0.17, 0.45), front(T, M.things + 0.17, 0.45), front(T, M.solid, 0.5), front(T, M.life + 0.17, 0.4)],
		rails: smooth(ramp(T, M.city - 0.5, M.city + 0.1)),
		/** how restless the outlines are: the scan never stops */
		live: T < M.cross ? 1 : T < M.rise ? 0.55 : 0.55 * (1 - ramp(T, M.rise, M.rise + 0.8)),
		/** the photograph gives way to the bare ground on which the town is put together, and comes back for the flight */
		photo: T < M.rise ? 0.01 : T < M.travel ? 0.01 + 0.17 * smooth(ramp(T, M.rise + 0.2, M.net + 0.2)) + 0.24 * smooth(ramp(T, M.net + 0.8, M.net + 1.9)) : lerp(0.42, 1, smooth(ramp(T, M.travel, M.travel + 1.4))),
		town: 1 - town, home: smooth(ramp(T, M.sight, M.arrive - 0.35)), way: T < M.take ? 0 : 1 - ramp(T, M.arrive - 0.5, M.arrive - 0.05),
		/** the railways: how far they are drawn round Shibuya, how far the search has run along them, and what is left of both */
		wave: T < M.net ? -1 : T > M.net + 2.2 ? 1e7 : 3.2e5 * ramp(T, M.net, M.net + 2.2) ** 1.7, front: T < M.search ? -1 : FOUND * ramp(T, M.search, M.found) ** 1.15,
		net: 1 - 0.55 * smooth(ramp(T, M.found, M.found + 0.5)) - 0.2 * smooth(ramp(T, M.take, M.take + 0.5)) - 0.25 * smooth(ramp(T, M.sight - 0.6, M.sight + 0.6)), seek: 1 - 0.8 * ramp(T, M.found, M.found + 0.6),
		others: T < M.found ? 0 : 1 - ramp(T, M.take, M.take + 0.5),
		rush: T >= M.city && T < M.cross ? 0.4 * Math.min(1, Math.max(0, -speed(TURN.far, T) - 0.07) * 2) : T >= M.past && T < M.hit ? 0.30 * Math.min(1, speed(LEAN, T) / 55) : T < M.travel ? Math.max(T > M.take + 0.4 ? 0.21 : 0, 0.42 * Math.sin(Math.PI * ramp(T, M.rise, M.search - 0.9)) ** 1.5) : 0.21 * (1 - ramp(fly, 0.1, 0.3)) + 0.8 * Math.sin(Math.PI * clamp01(fly)) ** 1.6,
		fade: smooth(ramp(T, 0, 0.7)) * (T >= M.past && T < M.hit ? 0.92 : 1), stars: 0,
		punch: T >= M.done ? easeOut(1 - ramp(T, M.done, M.done + 0.5), 1) : 0,
	};
};
