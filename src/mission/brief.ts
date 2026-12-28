/** The part seen from the air: title, the map built layer by layer, the choice of the route, the dive to the station. */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {shot} from '../scene/rig.ts';
import {STATION, rideState} from '../search/ride.ts';
import {V, orbit} from '../sites/types.ts';
import {clamp01, easeOut, lerp, ramp, smooth, smoother} from '../timeline.ts';
import {stationPose} from '../station/path.ts';
import {oneTake} from './campus.ts';
import {M} from './timeline.ts';

const DIVE = M.station - M.dive;
/** Over the map: high above the bare ground while roads and tracks are drawn; down to the slant as the buildings come; then the picture stands, and coast, routes and choice happen in it. */
const DOWN = 1.9, MAP = {
	yaw: shot([[M.map, -24, 1.3], [M.build - 0.1, 0, 1.3, DOWN]]), pitch: shot([[M.map, 56], [M.build - 0.1, 41, 0, DOWN]]),
	far: shot([[M.map, Math.log(3300), -0.03], [M.build - 0.1, Math.log(3150), -0.03, DOWN]]), z: shot([[M.map, -250], [M.build - 0.1, -130, 0, DOWN]]),
};
const air = (t: number): Pose => {
	if (t < M.map) { const k = (t - M.title) / (M.map - M.title); return orbit(V(-150, 0, -640), lerp(128, 133, k), 40, lerp(1975, 1900, k), 38); } // seen the way the railway came in
	return orbit(V(-110, 0, MAP.z(t)), MAP.yaw(t), MAP.pitch(t), Math.exp(MAP.far(t)), 38);
};
export const briefPose = (t: number): Pose => {
	if (t < M.dive) return air(t);
	const a = air(M.dive), b = stationPose(M.station), k = clamp01((t - M.dive) / DIVE), go = smooth(Math.min(1, k / 0.3)), kx = 1 - (1 - (smooth(k) * 0.4 + k * 0.6) * go) ** 2.4;
	const pos = V(lerp(a.pos.x, b.pos.x, kx), lerp(a.pos.y, b.pos.y, 1 - (1 - k * k * (1.6 - 0.6 * k)) ** 1.35), lerp(a.pos.z, b.pos.z, kx));
	const station = V(STATION[0], 9, STATION[1] + 14), target = a.target.clone().lerp(station, smooth(ramp(k, 0, 0.45)));
	// the last moment turns into the first picture on the platform
	const dir = target.sub(pos).normalize(), end = b.target.clone().sub(b.pos).normalize();
	dir.lerp(end, smooth(ramp(k, 0.86, 1))).normalize();
	return {pos, target: pos.clone().addScaledVector(dir, 10), fov: lerp(38, b.fov, k ** 2) + 16 * Math.sin(Math.PI * k), roll: lerp(0, b.roll, smooth(ramp(k, 0.85, 1)))};
};
const FAR = 2900, spread = (t: number, at: number, len = 1.9) => (t < at ? -400 : t > at + len ? 1e6 : FAR * ramp(t, at, at + len) ** 1.35);
export const briefState = (t: number) => {
	const built = t < M.map, dive = ramp(t, M.dive, M.station), s = rideState(0), scan = [new THREE.Vector4(0, 0, -1, 0), new THREE.Vector4(0, 0, -1, 0)];
	const wave = (i: number, x: number, z: number, at: number, len: number, r: number, k: number) => { if (t >= at && t < at + len) { const q = (t - at) / len; scan[i].set(x, z, r * q ** 1.2, k * (1 - q ** 3)); } };
	wave(0, 0, 30, M.choose + 0.35, 1.4, 700, 0.8);
	wave(1, STATION[0], STATION[1], M.dive + 0.2, 1.5, 900, 0.9);
	wave(0, STATION[0], STATION[1], M.title, 2.4, 1500, 0.8);
	return {
		scan, shadow: (dive > 0.8 ? s.shadow : [-60, -500, 1500]) as [number, number, number],
		fog: lerp(1 / 4600, s.fog, dive ** 3), line: lerp(built ? 0.36 : 0.46, s.line, dive), gain: lerp(built ? 0.95 : 1.2, s.gain, dive), rush: 0.95 * Math.sin(Math.PI * dive) ** 1.5,
		roads: built ? 1e6 : spread(t, M.roads), rails: built ? 1e6 : spread(t, M.rails), coast: built ? 1e6 : spread(t, M.coast),
		// edges first, the faces fill in behind them
		edges: built ? 1e6 : spread(t, M.build, 2), faces: built ? 1e6 : spread(t, M.build + 0.55, 2.1),
		// where he went from the station is not known before `routes`
		chosen: built ? 0 : t < M.choose ? 1600 * easeOut(ramp(t, M.routes, M.routes + 1.4), 2) : 1e6, wide: built ? 1 : easeOut(ramp(t, M.choose, M.choose + 0.35)),
		others: built ? 0 : 2100 * easeOut(ramp(t, M.routes + 0.25, M.routes + 1.8), 2), dim: 1 - ramp(t, M.choose + 0.1, M.choose + 0.5),
		show: (t < M.map ? 0.25 : 1) * (1 - ramp(dive, 0.45, 0.8)), posts: (built ? 0.7 : ramp(t, M.map, M.map + 0.8)) * (1 - ramp(dive, 0.2, 0.6)),
	};
};
/** Cuts of the parts that are not the ride. */
const CUTS = [M.past, M.rise, M.title, M.map, M.station, M.board, M.end, M.card];
export const briefGlitch = (t: number) => {
	let g = 0;
	for (const c of CUTS) { if (oneTake(c)) continue; const d = t - c; if (d >= -0.07 && d < 0) g = Math.max(g, 0.55 + d * 5); if (d >= 0 && d < 0.16) g = Math.max(g, 0.8 * (1 - d / 0.16) ** 2); }
	return g;
};
/** How far the count of a layer has got, 0..1. */
export const layerAt = (t: number, at: number) => smoother(ramp(t, at, at + 1.7));
