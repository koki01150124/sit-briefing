/** State of the interior part, as functions of time. */
import {clamp01, lerp, ramp} from '../timeline.ts';
import {rideGlitch, ridePose} from './ride.ts';
import {PEOPLE, TARGET, W, DOOR, doorDist} from './room.ts';
import {CUE, SHOTS} from './timeline.ts';

export const shotOf = (t: number) => SHOTS.find((s) => t < s.end - 1e-6) ?? SHOTS[SHOTS.length - 1];

/** Radius of the wave that starts at the entrance; it reaches the target just before the cut. */
const REACH = doorDist(TARGET), REACHED = CUE.cut6 - 0.15;
export const sweepRadius = (t: number) => (t < CUE.sweep || t >= CUE.cut6 ? -1 : (REACH + 1.5) * ramp(t, CUE.sweep, REACHED) ** 1.05);
export const seenAt = PEOPLE.map((p) => CUE.sweep + (REACHED - CUE.sweep) * (doorDist(p) / (REACH + 1.5)) ** (1 / 1.05));
export const pulseRadius = (t: number) => (t < CUE.pulse ? -1 : 60 * ramp(t, CUE.pulse, 18) ** 1.2);
/** Height of the light plane that reads the body, metres. */
export const bodyScan = (t: number) => (t < CUE.cut6 + 0.1 || t > CUE.locked ? -9 : lerp(0.2, 1.62, ramp(t, CUE.cut6 + 0.1, CUE.locked - 0.05)));

export const scansAt = (t: number) => {
	const r = t < CUE.pulse ? sweepRadius(t) : pulseRadius(t);
	const [x, z] = t < CUE.pulse ? W(DOOR[0], DOOR[1]) : W(TARGET.u, TARGET.v);
	return {x, z, r};
};
/** Storey shells, ground floor first: how far each has lifted (m) and dissolved (0..1). */
export const STOREY = 4.2;
export const shells = (t: number) => [0, 1, 2, 3].map((i) => {
	const at = CUE.lift + (3 - i) * 0.11;
	const k = clamp01((t - at) / 0.8);
	return i === 0 ? {lift: 0, gone: ramp(t, CUE.lift + 0.55, CUE.lift + 0.95)} : {lift: (6 + i * 9) * k * k * (3 - 2 * k), gone: ramp(k, 0.45, 1)};
});

export const searchPose = ridePose;

export const searchGlitch = (t: number) => {
	const d = t - CUE.blackout;
	return d >= -0.07 && d < 0 ? 0.55 + d * 5 : rideGlitch(t);
};
