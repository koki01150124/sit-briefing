import * as THREE from 'three';
import type {CityData} from '../scene/city.ts';
import type {Pose} from '../scene/camera.ts';
import type {Line} from '../narration.ts';
import {SCAN_WINDOWS, type Scan} from '../timeline.ts';

export type Label = {shot: number; at: number; until?: number; pos: [number, number, number]; dx: number; dy: number; jp: string; en: string; sub?: string; hot?: boolean; wavefront?: boolean};
export type LockTarget = {
	volumes: {p: number[]; h: number}[];
	/** boundary drawn on the ground */
	ground?: number[];
	jp: string; en?: string; rows: [string, string][];
};
/** Everything that differs between versions of the film. Cue times stay in timeline.ts. */
export type Site = {
	data: string; lat: number; lon: number;
	title: {jp: string; en: string; jpSize: number};
	shotNames: string[];
	scans: Scan[];
	shots: Record<number, (k: number) => Pose>;
	shadow: Record<number, [number, number, number]>;
	fog: Record<number, number>; gain: Record<number, number>;
	/** rail station the trains run through */
	station: [number, number];
	labels: Label[];
	lock: (data: CityData) => LockTarget;
	audio: string;
	narration?: Line[];
	/** credit lines on the logo card; present = the film runs to OUTRO.end */
	outro?: string[];
};
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const withWindows = (s: Omit<Scan, 'start' | 'end'>[]): Scan[] => s.map((x, i) => ({...x, ...SCAN_WINDOWS[i]}));
export const areaOf = (p: number[]) => {
	let a = 0;
	for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; }
	return Math.abs(a / 2);
};
export const latLon = (lat: number, lon: number, x: number, z: number): [string, string] => [
	`${(lat - z / 110940).toFixed(5)} N`, `${(lon + x / (111320 * Math.cos((lat * Math.PI) / 180))).toFixed(5)} E`,
];
/** Camera on a sphere round a target; yaw 0 = south of it, 90 = east. */
export const orbit = (target: THREE.Vector3, yaw: number, pitch: number, dist: number, fov: number, side = 0): Pose => {
	const y = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(pitch);
	const t = target.clone().add(V(Math.cos(y) * side, 0, -Math.sin(y) * side));
	return {pos: t.clone().add(V(Math.sin(y) * Math.cos(p) * dist, Math.sin(p) * dist, Math.cos(y) * Math.cos(p) * dist)), target: t, fov, roll: 0};
};
