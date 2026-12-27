/** The comm call: where the camera stands, when the line is torn, what the face does. Film time in seconds. */
import type {CommState, Mood} from '../comm/face.ts';
import {FPS, clamp01, easeOut, lerp, ramp, smooth} from '../timeline.ts';
import lips from './lips.json' with {type: 'json'};
import {NARRATION} from './narration.ts';
import {M} from './timeline.ts';

/** Transmission faults; `k` = strength. */
export const FAULTS = [{at: 1.2, k: 0.5}, {at: 2.95, k: 1}, {at: 4.95, k: 0.7}];
/** The camera is pushed like a stick and stops: [from, length, yaw, pitch, zoom]. */
const MOVES = [[0.35, 1, -15, 2, 1.2], [2.95, 0.5, 20, 4, 1.3], [4.35, 0.4, 7, -2, 1.5]];
const BLINKS = [2.88, 5.05, 9.7, 12.9, 16.2, 21.6, 25.9, 28.1, 31.1, 37.6, 40.6, 44.1, 47.2, 53.1, 64.9];
const table = lips as Record<string, {jaw: number[]; wide: number[]}>;

/** Mouth at a moment: opening 0..1 and shape -1 (round) .. 1 (wide). */
export const speech = (T: number) => {
	const l = NARRATION.find((n) => T >= n.at - 0.07 && T < n.at + table[n.id].jaw.length / FPS);
	if (!l) return {jaw: 0, wide: 0, on: 0};
	const x = Math.max(0, (T - l.at) * FPS), i = Math.floor(x), k = x - i, v = table[l.id], get = (a: number[]) => lerp(a[i] ?? 0, a[i + 1] ?? 0, k) / 100;
	return {jaw: get(v.jaw), wide: get(v.wide), on: 1};
};
const mood = (T: number): Mood => {
	const s = speech(T), b = BLINKS.reduce((m, at) => Math.max(m, T < at ? ramp(T, at - 0.07, at) : 1 - ramp(T, at + 0.03, at + 0.16)), 0);
	// 「大人だけど」 and the other dry endings: one corner of the mouth and one brow go up
	const dry = NARRATION.reduce((m, l) => { const end = l.at + table[l.id].jaw.length / FPS; return Math.max(m, l.id === 'm0' ? 0 : smooth(ramp(T, end - 0.7, end - 0.3)) * (1 - ramp(T, end + 0.6, end + 1))); }, 0);
	const j = s.jaw, round = Math.max(0, -s.wide), wide = Math.max(0, s.wide);
	return {
		jawOpen: 0.40 * j, mouthLowerDown: 0.32 * j, mouthUpperUp: 0.16 * j, mouthFunnel: 0.5 * round * Math.min(1, j * 2), mouthPucker: 0.28 * round * Math.min(1, j * 2), mouthStretch: 0.38 * wide * Math.min(1, j * 2),
		mouthPress: s.on * 0.3 * clamp01(1 - j * 8), mouthFrown: 0.18 * (1 - dry), mouthSmile_L: 0.55 * dry, browInnerUp_L: 0.5 * dry, browDown: 0.28 * (1 - dry * 0.6) + 0.1 * j, eyeSquint: 0.28 + 0.25 * dry, eyeBlink: Math.max(b, 0.13 + 0.05 * dry),
	};
};
const fault = (T: number) => { const f = FAULTS.findLast((x) => T >= x.at && T < x.at + 0.7); return f ? {fault: f.k, age: (T - f.at) * FPS, seed: f.at * 7} : {fault: 0, age: 0, seed: 0}; };
const base = (T: number): CommState => ({t: T, frame: Math.round(T * FPS), yaw: 0, pitch: 0, zoom: 1, shift: 0, mood: mood(T), keep: 1, scan: 1, voice: speech(T).jaw, glow: 0, ...fault(T)});
/** The big face at the start. */
export const callState = (T: number): CommState => {
	let yaw = -42, pitch = -4, zoom = 1.05;
	for (const [at, len, y, p, z] of MOVES) { const k = easeOut(clamp01((T - at) / len), 4); yaw = lerp(yaw, y, k); pitch = lerp(pitch, p, k); zoom = lerp(zoom, z, k); }
	const scan = ramp(T, M.face, M.face + 0.95), away = ramp(T, M.leave, M.title), wave = Math.max(...FAULTS.map((f) => (T >= f.at ? Math.exp(-(T - f.at) * 3) * f.k : 0)));
	return {...base(T), yaw: yaw + 1.6 * Math.sin(T * 1.1) + 14 * away ** 2, pitch: pitch + 0.8 * Math.sin(T * 1.7), zoom: zoom * (1 + 0.012 * T), shift: 0.3, scan, keep: 1 - smooth(away), glow: Math.min(1, 0.25 + wave + away)};
};
/** The small window while the film runs: only when she speaks. */
export const windowAt = (T: number) => {
	const i = NARRATION.findIndex((l, n) => n > 1 && (l.at < M.board || l.at > M.end) && T >= l.at - 0.22 && T < l.at + table[l.id].jaw.length / FPS + 0.5);
	if (i < 0) return null;
	const l = NARRATION[i], from = l.at - 0.22, to = l.at + table[l.id].jaw.length / FPS + 0.5, k = ramp(T, from, from + 0.35), out = 1 - ramp(T, to - 0.25, to);
	const state: CommState = {...base(T), yaw: (i % 2 ? 17 : -17) + 2 * Math.sin(T * 1.3), pitch: 2, zoom: 1.34, shift: 0, scan: k, keep: out, glow: 0.5 * (1 - k) + (1 - out), fault: T < from + 0.8 ? 0.5 : 0, age: (T - from - 0.3) * FPS < 0 ? 40 : (T - from - 0.3) * FPS, seed: i};
	return {state, open: easeOut(ramp(T, from, from + 0.16)) * easeOut(1 - ramp(T, to - 0.12, to))};
};
