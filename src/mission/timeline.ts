/**
 * Timeline of the long film (109.1 s on this clock, see PACE and STILL for the screen), the search for one person: the place where he was last seen, the scramble
 * crossing of Shibuya, is put together; he is not there now, so the record is searched backwards until he is found in it; along the
 * railways to Tsujido, on foot to the Shonan Institute of Technology, into Building 1, where he sits and makes this film.
 * `clock` maps film time to the time of the 21 s search film, so the ride, its HUD and the room are reused as they are.
 */
import {CUE as RIDE} from '../search/timeline.ts';
import {monotone} from '../search/route.ts';

/** The clock below is laid out in half seconds; it runs this much faster than the screen, so that half a second is one beat at 126 a minute. */
export const PACE = 126 / 120;

export const M = {
	/** the three logos are there almost at once, hold, and are lost in static within a few frames; the rails of Shibuya are left */
	logo: 0, logoOut: 1.75, logoGone: 1.97,
	/** over Shibuya: the rails alone while the camera flies in; just before it brakes (BRAKE in approach/path.ts), within 0.85 s roads, what stands along them, buildings, and last people, cars and trains, wave behind wave out from the crossing. Each is scanned twice (`solid` = second scan of the buildings) */
	city: 2.65, streets: 2.65, things: 2.77, frames: 2.89, solid: 3.044, life: 3.07, done: 3.5,
	/** down to the crossing as it is now, in one flight (FLY in approach/path.ts): on in the middle of the fall; everybody there is checked, nobody matches */
	cross: 6, sweep: 6.5, absent: 7.5,
	/** the record runs backwards until he is in it, then he is followed to the station */
	past: 8.5, hit: 11.5, follow: 13,
	/** straight up until all the railways are in the picture, his way is searched on them, three fit, one matches the record */
	rise: 15, net: 16, search: 20.1, found: 21.2, take: 22,
	/** off along the railway; the town of the briefing comes into sight at `sight` */
	travel: 23, sight: 26, arrive: 27.25,
	/** Tsujido from the air, seen the way the railway came in, then round to the view of his way; map to routes is left out (BUILT) */
	title: 27.5, map: 29.5, roads: 29.75, rails: 30.5, build: 31.25, coast: 33, routes: 35.5, choose: 37.5, dive: 39.25,
	/** through the station on foot: platform, gates, south exit */
	station: 41,
	ride: 47, launch: 49, thermal: 50.5, night: 52, normal: 53.5,
	/** up from the gate, the scan climbs the campus; then the five programmes' buildings are scanned from the air, Building 1 is chosen, locked on (`target`) and seen through (`xray`), down to it */
	survey: 55.25,
	checks: [60, 61.5, 63, 64.5, 67], chosen: 68, acquire: 69.5, target: 70.5, xray: 71.5, drop: 75.5, land: 77.25, lift: 78.5, room: 82, person: 86, locked: 88, pulse: 89.75,
	board: 91.5,
	/** into the laptop screen, on which this film is being made, then the logos */
	end: 100, card: 103.5, total: 109.1,
};
/** Left out of the clock above: the map of the railways lies still there, nothing would be seen of it but waiting. */
export const STILL = {at: 17.5, to: 19.5};
/** Left out as well: the town of Tsujido is there when the train comes in, it is not taken away and built once more (M.map to M.routes); the camera swings straight on to the search of his way (brief.ts). */
export const BUILT = {at: M.map, to: M.routes};
/** Seconds on the clock at which nothing is missed: the time that runs while the map is shown. */
export const flow = (T: number) => (T >= STILL.to - 1e-6 ? T - (STILL.to - STILL.at) : Math.min(T, STILL.at));
export const past = (T: number) => { const t = T >= STILL.at - 1e-6 ? T + STILL.to - STILL.at : T; return t >= BUILT.at - 1e-6 ? t + BUILT.to - BUILT.at : t; };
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
