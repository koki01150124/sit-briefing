/** The part seen from the air: title, the map built layer by layer, the choice of the route, the dive to the station. */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {shot} from '../scene/rig.ts';
import {STATION, rideState} from '../search/ride.ts';
import {V, orbit} from '../sites/types.ts';
import {clamp01, easeOut, lerp, ramp, smooth, smoother} from '../timeline.ts';
import {oneTake} from './campus.ts';
import {M} from './timeline.ts';
import {INTO, taken} from './zoom.ts';

/** Over the map: high above the bare ground while roads and tracks are drawn; down to the slant as the buildings come; then the picture stands, and coast, routes and choice happen in it. */
const DOWN = 1.9, MAP = {
	yaw: shot([[M.map, -24, 1.3], [M.build - 0.1, 0, 1.3, DOWN]]), pitch: shot([[M.map, 56], [M.build - 0.1, 41, 0, DOWN]]),
	far: shot([[M.map, Math.log(3300), -0.03], [M.build - 0.1, Math.log(3150), -0.03, DOWN]]), z: shot([[M.map, -250], [M.build - 0.1, -130, 0, DOWN]]),
};
const turned = (t: number) => smoother(ramp(t, M.title + 0.15, M.map));
const air = (t: number): Pose => {
	if (t < M.map) { // seen the way the railway came in, then round and out in one move to the view of his way, which goes on at M.routes
		const s = t - M.title, k = turned(t), at = M.routes;
		return orbit(V(lerp(-150, -110, k), 0, lerp(-640, MAP.z(at), k)), lerp(128 + 2.5 * s, MAP.yaw(at), k), lerp(40, MAP.pitch(at), k), Math.exp(lerp(Math.log(1975 - 37 * s), MAP.far(at), k)), 38);
	}
	return orbit(V(-110, 0, MAP.z(t)), MAP.yaw(t), MAP.pitch(t), Math.exp(MAP.far(t)), 38);
};
export const briefPose = (t: number): Pose => {
	if (t < M.dive) return air(t);
	// no gliding: from step to step (zoom.ts) it is there at once, hardly moves until the next one, and always looks at the station
	const n = Math.min(4, taken(t, INTO)), at = INTO[n - 1], a = air(M.dive), from = a.pos.clone().sub(a.target).normalize(), far = [1500, 640, 270, 115][n - 1] * Math.exp(-0.05 * (t - at));
	const target = V(STATION[0], 6, STATION[1] + 14);
	return {pos: target.clone().addScaledVector(from, far), target, fov: 38, roll: 0};
};
/** Every wave runs until it has left the picture (its corners are up to 4100 m from the middle): none stops or fades in view. */
const FAR = 4600, spread = (t: number, at: number, len = 1.9) => (t < at ? -400 : t > at + len ? 1e6 : FAR * ramp(t, at, at + len) ** 1.35);
export const briefState = (t: number) => {
	const built = t < M.map, to = turned(t), dive = 0.2 * Math.min(4, taken(t, INTO)), s = rideState(0), scan = [new THREE.Vector4(0, 0, -1, 0), new THREE.Vector4(0, 0, -1, 0)];
	const wave = (i: number, x: number, z: number, at: number, len: number, r: number, k: number) => { if (t >= at && t < at + len) { const q = (t - at) / len; scan[i].set(x, z, r * q ** 1.2, k); } };
	wave(0, 0, 30, M.choose + 0.35, M.dive - M.choose - 0.35, 4400, 0.8);
	wave(1, STATION[0], STATION[1], M.dive + 0.2, 1.5, 1800, 0.9);
	wave(0, STATION[0], STATION[1], M.title, M.map - M.title, 4800, 0.8);
	return {
		scan, shadow: (dive > 0.5 ? s.shadow : [-60, -500, 1500]) as [number, number, number],
		fog: lerp(1 / 4600, s.fog, dive ** 3), line: lerp(lerp(0.36, 0.46, to), s.line, dive), gain: lerp(lerp(0.95, 1.2, to), s.gain, dive), rush: 0,
		roads: built ? 1e6 : spread(t, M.roads), rails: built ? 1e6 : spread(t, M.rails), coast: built ? 1e6 : spread(t, M.coast),
		// edges first, the faces fill in behind them
		edges: built ? 1e6 : spread(t, M.build, 2), faces: built ? 1e6 : spread(t, M.build + 0.55, 2.1),
		// where he went from the station is not known before `routes`
		chosen: built ? 0 : t < M.choose ? 1600 * easeOut(ramp(t, M.routes, M.routes + 1.4), 2) : 1e6, wide: built ? 1 : easeOut(ramp(t, M.choose, M.choose + 0.35)),
		others: built ? 0 : 2100 * easeOut(ramp(t, M.routes + 0.25, M.routes + 1.8), 2), dim: 1 - ramp(t, M.choose + 0.1, M.choose + 0.5),
		show: lerp(0.25, 1, to) * (1 - ramp(dive, 0.45, 0.8)), posts: lerp(0.7, 1, to) * (1 - ramp(dive, 0.2, 0.6)),
	};
};
/** Cuts of the parts that are not the ride. */
const CUTS = [M.past, M.rise, M.title, M.station, M.board, M.end, M.card];
export const briefGlitch = (t: number) => {
	let g = 0;
	for (const c of CUTS) { if (oneTake(c)) continue; const d = t - c; if (d >= -0.07 && d < 0) g = Math.max(g, 0.55 + d * 5); if (d >= 0 && d < 0.16) g = Math.max(g, 0.8 * (1 - d / 0.16) ** 2); }
	return g;
};
/** How far the count of a layer has got, 0..1. */
export const layerAt = (t: number, at: number) => smoother(ramp(t, at, at + 1.7));
