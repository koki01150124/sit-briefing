/** The end: straight through the person found, in at the back and out at the chest, into the screen of the laptop, down to its pixels. The logo card follows. */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {lerp, ramp, smooth} from '../timeline.ts';
import {DIVE, FALLEN, abovePose, campus, plungeFrom} from './campus.ts';
import {seat} from './lab.ts';
import {before, glass} from './laptop.ts';
import {M} from './timeline.ts';

/** Level through the back and the chest, then straight at the glass, which leans back; `far` has a long way up to his back before it (campus.ts, R). Told as round the table of the older room. */
const make = (long: boolean) => { const c = new THREE.CatmullRomCurve3([...[...(long ? [[8.2, 2.3, -4.5], [8.7, 2.05, 0.5], [9.05, 1.76, 4.2]] : []), [9.24, 1.46, 6.5], [9.3, 1.32, 7.6], [9.3, 1.27, 8.3]].map(([u, y, v]) => seat(u, y, v)), before(0.48), before(0.24), before(0.1), glass()], false, 'centripetal'); c.arcLengthDivisions = 2000; return c; };
const made = new Map<string, THREE.CatmullRomCurve3>();
const NEAR = 0.004, path = () => { const long = plungeFrom() < M.end, k = `${campus}${long}`; if (!made.has(k)) made.set(k, make(long)); return made.get(k)!; };
/** Way left to the glass: shrinks by the same factor in equal times, so the picture keeps growing evenly. */
const left = (T: number) => { const k = ramp(T, plungeFrom(), M.card), LEN = path().getLength(); return LEN * (NEAR / LEN) ** (0.12 * k + 0.88 * k ** 2.1); };
export const plungePose = (T: number): Pose => {
	const b = throughBody(T), k = ramp(T, DIVE, FALLEN), w = 1 - (1 - k ** 2.4) ** 2; // a moment of holding back, then like a stone, caught behind him
	if (plungeFrom() === M.end || k >= 1) return b;
	// down from the air in the same take: the distance shrinks by the same factor in equal times
	const SCREEN = glass(), a = abovePose(T), pa = a.pos.clone().sub(SCREEN), pb = b.pos.clone().sub(SCREEN), r = Math.exp(lerp(Math.log(pa.length()), Math.log(pb.length()), w)) * (1 + 0.07 * Math.sin(Math.PI * ramp(k, 0, 0.42)) ** 2);
	const pos = SCREEN.clone().addScaledVector(pa.normalize().lerp(pb.normalize(), w).normalize(), r), aim = a.target.clone().lerp(SCREEN, smooth(ramp(w, 0, 0.6)));
	return {pos, target: aim, fov: lerp(a.fov, b.fov, w) + 30 * Math.sin(Math.PI * k ** 1.5) ** 2, roll: lerp(a.roll, b.roll, w) + 9 * Math.sin(Math.PI * k ** 1.5) ** 2};
};
/** Metres to the glass. */
export const range = (T: number) => plungePose(T).pos.distanceTo(glass());
const throughBody = (T: number): Pose => {
	const SCREEN = glass(), d = left(T), way = path(), pos = way.getPointAt(1 - d / way.getLength()), straight = smooth(ramp(d, 0.3, 0.08)), ahead = SCREEN.clone().sub(before(1));
	const dir = SCREEN.clone().sub(pos).normalize().lerp(ahead, d < 0.08 ? 1 : straight).normalize();
	return {pos, target: pos.clone().addScaledVector(dir, 10), fov: lerp(46, 64, smooth(ramp(T, M.end + 0.8, M.card))), roll: -4 * (1 - smooth(ramp(T, plungeFrom(), M.card - 0.6)))};
};
export const plungeRush = (T: number) => 0.5 * ramp(T, M.card - 0.9, M.card - 0.15) + (plungeFrom() < M.end ? 0.95 * Math.sin(Math.PI * ramp(T, DIVE + 0.35, FALLEN)) : 0);
/** The shutter closes sooner while the page on the screen is to be read (part of the usual time). */
export const plungeShutter = (T: number) => 1 - 0.85 * smooth(ramp(T, M.card - 2.1, M.card - 1.8)) * (1 - smooth(ramp(T, M.card - 0.95, M.card - 0.6)));
/** Light floods the picture just before the cut to black. */
export const plungeFade = (T: number) => 1 + 0.7 * ramp(T, M.card - 0.3, M.card - 0.03) ** 2;

/** How many answers stand on the screen. */
export const answers = (T: number) => { const at = plungeFrom() < M.end ? DIVE + 1.2 : M.end + 0.3; return Math.floor(ramp(T, at, at + 0.85) * 3.999); };
