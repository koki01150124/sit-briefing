/**
 * Timeline of the long film (66 s): briefing from the air, dive, the ride of the search film with its clock
 * stretched, a dossier of the find, the logo card. `clock` maps film time to the time of the 21 s search film,
 * so the ride, its HUD and the room are reused as they are.
 */
import {CUE as RIDE} from '../search/timeline.ts';
import {monotone} from '../search/route.ts';

export const M = {
	/** one line over the bare map, the title over it, then the map is built layer by layer */
	title: 2, map: 4, roads: 4.25, rails: 5, build: 5.75, coast: 7.5, routes: 11, choose: 13, dive: 14.75,
	ride: 16.5, launch: 18.5, thermal: 20, night: 21.5, normal: 23,
	checks: [25.5, 28, 30, 32, 34.5], lift: 38, room: 41.5, person: 45.5, locked: 47.5, pulse: 49.25,
	board: 51, end: 59.5, card: 62, total: 66,
};
/** [film time, search film time]: fast between the buildings, slow in front of them. */
const KEYS: [number, number][] = [
	[M.ride, 0], [M.launch, RIDE.cut2], [M.checks[0] - 0.02, RIDE.checks[0] - 0.02], [M.checks[0], RIDE.checks[0]], [M.checks[0] + 1.75, RIDE.checks[0] + 0.62],
	...[1, 2, 3].flatMap((i): [number, number][] => [[M.checks[i], RIDE.checks[i]], [M.checks[i] + 1.4, RIDE.checks[i] + 0.6]]),
	[M.checks[4], RIDE.checks[4]], [M.checks[4] + 2, RIDE.checks[4] + 0.7], [M.lift, RIDE.lift], [M.lift + 2, RIDE.lift + 0.95], [M.room, RIDE.cut5], [M.person, RIDE.cut6], [M.locked, RIDE.locked], [M.pulse, RIDE.pulse], [M.board, 17.35],
];
export const clock = monotone(KEYS);
/** Film time at which the search film reaches a moment. */
export const at = (t: number) => { let a = M.ride, b = M.board; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (clock(m) < t) a = m; else b = m; } return (a + b) / 2; };
export const rate = (T: number) => (clock(T + 0.01) - clock(T - 0.01)) / 0.02;

/** Camera modes while riding: 0 normal, 1 heat, 2 night. The picture changes over in blocks round each time. */
export const VISION = [{at: 0, id: 0}, {at: M.thermal, id: 1}, {at: M.night, id: 2}, {at: M.normal, id: 0}];
export const SWITCH = 0.4;
export const vision = (T: number) => {
	const i = VISION.findLastIndex((v) => T >= v.at - SWITCH / 2);
	return {from: VISION[Math.max(0, i - 1)].id, to: VISION[i].id, k: i === 0 ? 1 : Math.min(1, (T - VISION[i].at + SWITCH / 2) / SWITCH)};
};
