/** Arrival at the campus: up from the main gate, a wave of light runs over the ground, climbs the walls and crosses the roofs. select.ts goes on from there. */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {lerp, ramp, smooth, smoother} from '../timeline.ts';
import {campus, circle, surveyEnd} from './campus.ts';
import {campusView, hang} from './select.ts';
import {ridePose} from '../search/ride.ts';
import {M, clock} from './timeline.ts';
import {walk} from './walk.ts';

/** Seconds after M.survey. */
export const S = {scan: 0.9, sweep: 2.4, get len() { return surveyEnd() - M.survey; }};
/** The wave starts at the gate and goes the true way along the surfaces: across the ground, up a wall, over the roof, as one line. */
export const GATE = [138, 5], CLIMB = 1.2, REACH = 1400, POW = 1.25; // out of the picture on every side of the circle, its light and noise as well
const run = (t: number) => (t < S.scan ? -1 : REACH * ramp(t, S.scan, S.scan + S.sweep) ** POW);
/** Seconds after which it starts once more, when the first one has left the picture, so that it scans as long as it circles. */
const AGAIN = 1.45;
export const front = (t: number) => (campus === 'R' && t >= S.scan + AGAIN ? run(t - AGAIN) : run(t));
/** When the wave gets to a point on the ground or on a wall. */
export const reached = (x: number, y: number, z: number) => S.scan + S.sweep * ((Math.hypot(x - GATE[0], z - GATE[1]) + CLIMB * y) / REACH) ** (1 / POW);

export const surveyPose = (T: number): Pose => {
	const t = T - M.survey, a = ridePose(clock(T), true), up = 1 - (1 - ramp(t, 0, 2.3) ** 1.9) ** 3.4, top = campus === 'R' ? circle(T) : hang(campusView(T)), pos = a.pos.clone().lerp(top.pos, up);
	if (walk === 'B') return top; // one more camera: the one above the campus
	const ahead = a.target.clone().sub(a.pos).normalize(), over = top.target.clone().sub(pos).normalize(), dir = ahead.lerp(over, smooth(ramp(t, 0.12, 1.0))).normalize();
	return {pos, target: pos.clone().addScaledVector(dir, 10), fov: lerp(a.fov, top.fov, up), roll: a.roll * (1 - up)};
};
export const surveyState = (T: number) => {
	const t = T - M.survey, w = smooth(ramp(t, 0.2, 1.2)), r = front(t);
	return {
		scan: new THREE.Vector4(GATE[0], GATE[1], r, r > 0 ? 1 : 0), bold: 1, noise: {len: 80, cell: 1.8},
		fog: lerp(1 / 900, 1 / 1500, w), line: lerp(0.6, 0.42, w), gain: lerp(1.25, 1, w),
		rush: walk === 'B' ? 0 : 0.55 * Math.sin(Math.PI * ramp(t, 0.1, 1.3)), shadow: [0, 10, 330] as [number, number, number],
	};
};
