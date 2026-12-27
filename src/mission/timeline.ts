/**
 * Timeline of the long film (88 s): logos, comm call, briefing from the air, dive, the station from the inside, the ride of the search film with its clock
 * stretched, a dossier of the find, the plunge into the laptop screen, the logo card. `clock` maps film time to the time of the 21 s search film,
 * so the ride, its HUD and the room are reused as they are.
 */
import {CUE as RIDE} from '../search/timeline.ts';
import {monotone} from '../search/route.ts';

/** The logos, then the comm call; everything after them keeps its distance from the title. */
export const M = {
	/** the three logos fade in, hold, and fade out before the line opens */
	logo: 0.1, logoOut: 2, call: 3,
	/** the line opens, the link stands, one sentence, then the screen clears */
	open: 3.35, linked: 4.3, leave: 6.15,
	/** the title over the bare map, then the map is built layer by layer */
	title: 7, map: 9, roads: 9.25, rails: 10, build: 10.75, coast: 12.5, routes: 16, choose: 18, dive: 19.75,
	/** through the station on foot: platform, gates, south exit */
	station: 21.5,
	ride: 27.5, launch: 29.5, thermal: 31, night: 32.5, normal: 34,
	/** up from the gate, the scan climbs the campus; then the five programmes' buildings are scanned from the air, Building 1 is chosen, locked on (`target`) and seen through (`xray`), down to it */
	survey: 35.75,
	checks: [40.5, 42, 43.5, 45, 47.5], chosen: 48.5, acquire: 50, target: 51, xray: 52, drop: 56, land: 57.75, lift: 59, room: 62.5, person: 66.5, locked: 68.5, pulse: 70.25,
	board: 72,
	/** into the laptop screen, then the logos */
	end: 80.5, card: 84, total: 88,
};
/** [film time, search film time]: in the air (M.survey to M.land) it only has to bring the ride from the gate to Building 1. */
const KEYS: [number, number][] = [
	[M.ride, 0], [M.launch, RIDE.cut2], [M.night - 0.2, 3.43], [M.night + 0.5, 3.745], [M.normal + 0.26, 4.285], [M.survey, 5.03], [M.checks[0], 5.45], [M.drop - 0.5, 9.95], [M.land, 10.2],
	[M.lift, RIDE.lift], [M.lift + 2, RIDE.lift + 0.95], [M.room, RIDE.cut5], [M.person, RIDE.cut6], [M.locked, RIDE.locked], [M.pulse, RIDE.pulse], [M.board, 17.35],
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
