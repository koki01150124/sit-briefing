/** How fast the film runs, moment by moment: over and above PACE. Where the picture only stands and is read it hurries on, where something was timed by hand it does not. */
import {lerp, ramp, smooth} from '../timeline.ts';
import {DIVE, FALLEN, LOCK, SLOT} from './campus.ts';
import {M} from './timeline.ts';

/** From this moment on the clock of M: this fast. Behind his back it holds its breath, so that the last line can be read before the camera goes through him.
 * Three more rests for those who see it for the first time: nobody is there (before M.absent), somebody is (before LOCK), and the page on his screen (before M.card). Together they are whole beats between M.hit and M.card, or the music would not end on one: scripts/build-sound.ts. */
const RATE: [number, number][] = [
	[0, 1.12], [M.city - 0.2, 1], [M.done + 0.1, 1.25], [M.city + 1.75, 1.15], [M.sweep, 1.3], [M.absent - 0.4, 0.564], [M.absent + 0.2, 1], [M.past, 1.45], [M.hit - 0.4, 1.2], [M.rise, 1.15],
	[M.travel, 1.18], [M.arrive - 0.2, 1.7], [M.title + 0.1, 1.2], [M.routes, 1.5], [M.choose + 0.3, 1.4], [M.dive, 1.1], [M.station, 1.3], [M.station + 4.8, 2],
	[M.survey - 6, 1.3], [M.survey, 1.15], [SLOT.R, 1.12], [LOCK - 0.7, 0.556], [LOCK, 1.05], [DIVE + 0.2, 1.1], [FALLEN - 0.15, 0.42], [FALLEN + 0.55, 1], [M.card - 1.75, 0.383], [M.card - 1.05, 1.1], [M.card, 1.25],
];
const TURN = 0.3;
export const tempo = (T: number) => { let r = RATE[0][1]; for (const [at, v] of RATE) { if (T < at) break; r = lerp(r, v, smooth(ramp(T, at, at + TURN))); } return r; };
/** Table from the running film to its length without all this: `at(f)` = moment of M at f. */
const STEP = 1 / 240;
export const hurried = (length: number, at: (f: number) => number) => { const to = [0]; let f = 0; while (f < length) { f += tempo(at(f)) * STEP; to.push(f); } return {to, length: (to.length - 1) * STEP}; };
export const read = (to: number[], t: number) => { const x = Math.max(0, t / STEP), i = Math.min(to.length - 2, Math.floor(x)); return lerp(to[i], to[i + 1], x - i); };
