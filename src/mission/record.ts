/** The clock while the record is looked at: it is wound back until he is found in it, runs on with his way, and comes back to the present over the campus. The times are made up. */
import {lerp, ramp, smooth} from '../timeline.ts';
import {M} from './timeline.ts';
import {FROM} from './walk.ts';

/** [moment of M, seconds before now]: found on the crossing, on the train for 55 minutes, 20 on foot. */
const KEYS: [number, number][] = [[M.past, 0], [M.hit - 0.35, 5532], [M.rise, 5430], [M.travel, 5290], [M.arrive, 1985], [M.station, 1930], [M.ride, 1815], [FROM, 1815], [M.survey, 610], [M.survey + 0.8, 0]];
/** Seconds before now, 0 = live. */
export const ago = (T: number) => {
	const i = KEYS.findLastIndex((k) => T >= k[0]); if (i < 0 || i >= KEYS.length - 1) return 0;
	const [a, u] = KEYS[i], [b, v] = KEYS[i + 1], k = ramp(T, a, b); return lerp(u, v, i === 0 || i === KEYS.length - 2 ? smooth(k) : k);
};
