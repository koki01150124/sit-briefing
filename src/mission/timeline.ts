/**
 * Timeline of the long film (70 s): comm call, briefing from the air, dive, the ride of the search film with its clock
 * stretched, a dossier of the find, the logo card. `clock` maps film time to the time of the 21 s search film,
 * so the ride, its HUD and the room are reused as they are.
 */
import {CUE as RIDE} from '../search/timeline.ts';
import {monotone} from '../search/route.ts';

/** The comm call comes first; everything after it keeps its distance from the title. */
export const M = {
	/** the face arrives with the scan, two lines, then it goes out as loose dots */
	face: 0.35, leave: 5.15,
	/** the title over the bare map, then the map is built layer by layer */
	title: 6, map: 8, roads: 8.25, rails: 9, build: 9.75, coast: 11.5, routes: 15, choose: 17, dive: 18.75,
	ride: 20.5, launch: 22.5, thermal: 24, night: 25.5, normal: 27,
	checks: [29.5, 32, 34, 36, 38.5], lift: 42, room: 45.5, person: 49.5, locked: 51.5, pulse: 53.25,
	board: 55, end: 63.5, card: 66, total: 70,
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
