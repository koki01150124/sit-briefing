/** The comm call: when the line is torn, and how loud the voice is. Film time in seconds. */
import {FPS, lerp} from '../timeline.ts';
import levels from './voice-levels.json' with {type: 'json'};
import {NARRATION} from './narration.ts';
import {M} from './timeline.ts';

/** Transmission faults; `k` = strength. */
export const FAULTS = [{at: M.call + 1.2, k: 1}, {at: M.call + 2.95, k: 0.7}];
/** What is left of a fault at a moment, 0..1. */
export const faultAt = (T: number) => { const f = FAULTS.findLast((x) => T >= x.at && T < x.at + 0.3); return f ? f.k * (1 - (T - f.at) / 0.3) : 0; };
const table = levels as Record<string, number[]>;
/** Loudness of the voice at a moment, 0..1. */
export const level = (T: number) => {
	const l = NARRATION.find((n) => T >= n.at && T < n.at + table[n.id].length / FPS);
	if (!l) return 0;
	const x = (T - l.at) * FPS, i = Math.floor(x), v = table[l.id];
	return lerp(v[i] ?? 0, v[i + 1] ?? 0, x - i) / 100;
};
