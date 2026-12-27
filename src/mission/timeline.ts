/**
 * Timeline of the long film (109 s), the search for one person: the place where he was last seen, the scramble
 * crossing of Shibuya, is put together; he is not there now, so the record is searched backwards until he is found in it; along the
 * railways to Tsujido, on foot to the Shonan Institute of Technology, into Building 1, where he sits and makes this film.
 * `clock` maps film time to the time of the 21 s search film, so the ride, its HUD and the room are reused as they are.
 */
import {CUE as RIDE} from '../search/timeline.ts';
import {monotone} from '../search/route.ts';

export const M = {
	/** the three logos fade in, hold, and fade out on black, while the rails of Shibuya come up behind them */
	logo: 0.1, logoOut: 1.9,
	/** over Shibuya: the rails alone, then within one second roads, what stands along them, buildings, and last people, cars and trains, wave behind wave out from the crossing. Each is scanned twice (`solid` = second scan of the buildings) */
	city: 2.5, streets: 2.5, things: 2.6, frames: 2.7, solid: 2.92, life: 2.9, done: 3.5,
	/** down to the crossing as it is now: everybody there is checked, nobody matches */
	cross: 5.5, sweep: 6.5, absent: 9,
	/** the record runs backwards until he is in it, then he is followed to the station */
	past: 10, hit: 13, follow: 14.5,
	/** straight up until all the railways are in the picture, his way is searched on them, three fit, one matches the record */
	rise: 16.5, net: 17.5, search: 20, found: 22.5, take: 23.5,
	/** off along the railway; the town of the briefing comes into sight at `sight` */
	travel: 24.5, sight: 27.5, arrive: 28.75,
	/** the place name over the bare map, then the map is built layer by layer */
	title: 29, map: 31, roads: 31.25, rails: 32, build: 32.75, coast: 34.5, routes: 37, choose: 39, dive: 40.75,
	/** through the station on foot: platform, gates, south exit */
	station: 42.5,
	ride: 48.5, launch: 50.5, thermal: 52, night: 53.5, normal: 55,
	/** up from the gate, the scan climbs the campus; then the five programmes' buildings are scanned from the air, Building 1 is chosen, locked on (`target`) and seen through (`xray`), down to it */
	survey: 56.75,
	checks: [61.5, 63, 64.5, 66, 68.5], chosen: 69.5, acquire: 71, target: 72, xray: 73, drop: 77, land: 78.75, lift: 80, room: 83.5, person: 87.5, locked: 89.5, pulse: 91.25,
	board: 93,
	/** into the laptop screen, on which this film is being made, then the logos */
	end: 101.5, card: 105, total: 109,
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
