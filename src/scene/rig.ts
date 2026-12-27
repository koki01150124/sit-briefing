/**
 * The camera of the film. A shot is one picture, all but still: it creeps by a constant small rate, its subject stays in the
 * middle, nothing shakes or banks. It makes one big move, slow to give, then all at once, and comes to rest in the next still
 * picture. To another place it does not travel at all: that is a cut through the bent lens (zoom.ts).
 */
import {clamp01, smoother} from '../timeline.ts';

/** From `t` on the axis leaves for `v`, is there `len` seconds later (none = a cut), and creeps on by `rate` a second, counted from `t`. */
export type Hold = [t: number, v: number, rate?: number, len?: number];
/** Share of a move that is done; the middle of it, where it is fastest, comes a little late. */
export const give = (k: number) => smoother(clamp01(k) ** 1.25);
export const shot = (holds: Hold[]) => (T: number) => {
	let x = holds[0][1] + (holds[0][2] ?? 0) * (T - holds[0][0]);
	for (const [t, v, rate = 0, len = 0] of holds.slice(1)) if (T >= t) { const k = len ? give((T - t) / len) : 1; x += (v + rate * (T - t) - x) * k; }
	return x;
};
/** Change per second. */
export const speed = (f: (t: number) => number, t: number) => (f(t + 0.02) - f(t - 0.02)) / 0.04;
