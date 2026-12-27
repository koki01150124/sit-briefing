/** Cues of the long film for scripts/build-audio.ts, in the shape of the search film's timeline and in film time. */
import {CUE as RIDE} from '../search/timeline.ts';
import {JUDGE} from './select.ts';
import {M, at} from './timeline.ts';
export {at};
export const OUTRO = {start: M.card, fade: M.total - 0.6, end: M.total};
export const CUE = {
	...RIDE, boot: 0.1, mapReveal: M.map + 0.1, riseStart: M.build, riseEnd: M.build + 2.3, stationScan: at(RIDE.stationScan), cut2: M.launch, checks: M.checks, cut3: M.checks[0], cut4: M.lift, lift: M.lift,
	cut5: M.room, sweep: at(RIDE.sweep), cut6: M.person, lockTicks: RIDE.lockTicks.map(at), locked: M.locked, pulse: M.pulse, blackout: M.card - 0.1,
};
export const SHOTS: {start: number}[] = [];
export const SCAN_WINDOWS = [{start: CUE.stationScan, end: at(2.6)}, ...M.checks.map((c) => ({start: c, end: c + JUDGE})), {start: CUE.sweep, end: M.person}, {start: CUE.pulse, end: M.board}];
