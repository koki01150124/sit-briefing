/**
 * Timeline of the "find me" film (21 s). One unbroken ride on the ground: Tsujido Station -> campus -> the four
 * engineering programmes -> Building 1, which opens (10.5 s). Then the room (12.5 s) and the person (14.5 s).
 * The logo card is the campus one, moved to 18 s.
 */
import {CUE as BASE, FPS} from '../timeline.ts';
/** Until here the town and campus are shown; after it Building 1 is a separate, opening object. */
export const INSIDE = 10.5;
export const OUTRO = {start: 18, fade: 20.55, end: 21};
export const CUE = {
	...BASE, mapReveal: 0.1, riseStart: 0.4, riseEnd: 1.9, stationScan: 0.6,
	/** launch from the station */
	cut2: 2,
	/** arrival at each building of CHECKS */
	checks: [5.5, 6.5, 7.5, 8.5, 9.5],
	cut3: 5.5, cut4: 10.5, lift: 10.5, cut5: 12.5, sweep: 12.6, cut6: 14.5, lockTicks: [14.75, 14.92, 15.09], locked: 15.25, pulse: 16.25, blackout: 17.5,
};
export const SHOTS = [{id: 1, start: 0, end: 2}, {id: 2, start: 2, end: 5.5}, {id: 3, start: 5.5, end: 10.5}, {id: 4, start: 10.5, end: 12.5}, {id: 5, start: 12.5, end: 14.5}, {id: 6, start: 14.5, end: 18}];
export const SCAN_WINDOWS = [{start: CUE.stationScan, end: 2.6}, ...CUE.checks.map((at) => ({start: at, end: at + 0.95})), {start: CUE.sweep, end: 14.5}, {start: CUE.pulse, end: 18}];
/** The logo card runs on the campus film's clock, which starts it at 12 s. */
export const OUTRO_SHIFT = Math.round((OUTRO.start - 12) * FPS);
