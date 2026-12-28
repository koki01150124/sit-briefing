/**
 * The AI R&D Center where it really is: ground floor of Building 1, north-west. After the bird's-eye view, the pictures and the text of its architects
 * (EAU + atelier fujirooll, http://eau-a.co.jp/works/sit1.html): the glass front looks from the entrance hall through all of it to the sports ground of the school in the west;
 * along the windows in the north the seminar, project and server rooms; south of them refresh and meeting space, which fill the western recess of the building on this floor, and the library with the exhibition behind the glass.
 * The walls are read off the drawing (six bays of 3.5 m from the west wall to the glass front fit the outline of PLATEAU within a metre); the sizes are therefore estimates.
 * Room coordinates as in search/room.ts: u eastwards, v southwards. The film R uses this one, everything else the older room.
 */
import * as THREE from 'three';
import {P, type Person, TARGET as OLD, kit} from '../search/room.ts';
import {campus} from './campus.ts';

const W0 = -21.1, N = -18.1, BAR = -7.4, DIV = -10.9, E1 = 0.3, S1 = -0.7; // west wall, windows, wall between the two rows, between refresh space and library, glass front, south wall of the library
/** The ground floor: the western recess is built over here. */
export const GROUND = [[W0, 4.95], [W0, N], [21.1, -18.2], [21.1, -7], [11.15, -7], [11.15, 4.8], [21.1, 4.8], [21.1, 18.2], [-21.1, 18.2]];
/** Parts of the centre, lit on the floor. */
export const PARTS = [[W0, E1, N, BAR], [W0, DIV, BAR, -1], [-17.8, DIV, -1, 4.8], [DIV, E1, BAR, S1], [-10.2, -7.1, S1, 1.3]];

/** At the western high table, on the side of the stools, he looks north to the windows. */
const HIGH = -11.8, LOW = -15.2, T1 = -10.9, T2 = -6.5;
export const PEOPLE: Person[] = [
	{u: -1.7, v: -4.6, face: 300, seat: 0, score: 11.8},
	{u: -5.6, v: -5.2, face: 180, seat: 0.42, score: 23.1},
	{u: -16.2, v: -4.1, face: 90, seat: 0.46, score: 8.4},
	{u: -13.6, v: 3.3, face: 200, seat: 0.46, score: 31.6},
	{u: -6, v: LOW + 1.05, face: 180, seat: 0.46, score: 17.2},
	{u: -17.8, v: -10.4, face: 180, seat: 0.46, score: 14.9},
	{u: T1, v: HIGH + 0.7, face: 180, seat: 0.68, target: true, score: 99.7},
];
export const TARGET = PEOPLE[PEOPLE.length - 1];
export const real = () => campus === 'R';
/** A place told as round the table of the older room; here he sits the other way round. */
export const seat = (u: number, y: number, v: number) => (real() ? P(TARGET.u - (u - OLD.u), y, TARGET.v - (v - OLD.v)) : P(u, y, v));

export const buildLab = () => {
	const {line, box, wall, chair, desk, highChair, stool, letters, done} = kit();
	GROUND.forEach((a, i) => { const b = GROUND[(i + 1) % GROUND.length]; wall(a[0], a[1], b[0], b[1], 0.3, 1.15, 1); });
	// the rest of the floor, only hinted: entrance hall, stairs, rooms
	for (const u of [7, 14]) wall(u, -18, u, -11.2, 0.12, 1.15, 0.3);
	wall(7, -11.2, 21, -11.2, 0.12, 1.15, 0.3); for (const u of [-14, -7, 0, 7, 14]) wall(u, 11.4, u, 18, 0.12, 1.15, 0.3); wall(-21, 11.4, 21, 11.4, 0.12, 1.15, 0.3);
	for (let i = 0; i < 7; i++) box(2 + i * 0.3, 2.6, 0.3, 2.2, 0, 0.16 * (i + 1), 0.25);

	// windows in the north: columns every 3.57 m, sill and frame between them
	for (let i = 0; i <= 6; i++) { const u = W0 + (i * (E1 - W0)) / 6; box(u + (i === 0 ? 0.25 : i === 6 ? -0.2 : 0), N + 0.35, 0.5, 0.6, 0, 2.5, 0.7, 1); if (i < 6) for (const k of [0, 0.25, 0.5, 0.75, 1]) { const x = u + 0.35 + k * 2.87; line(P(x, 1.15, N), P(x, 2.4, N), 0.3); if (k < 1) line(P(x, 2.4, N), P(x + 0.72, 2.4, N), 0.4); } }
	// seminar space: tables in a ring, chairs all round
	const SEM = -14.2; wall(SEM, N, SEM, BAR, 0.3); wall(W0, BAR, SEM + 0.2, BAR, 0.3);
	for (const v of [-16.3, -11.2]) box(-17.8, v, 3.4, 0.5, 0.69, 0.73, 0.7); for (const u of [-19.25, -16.35]) box(u, -13.75, 0.5, 4.6, 0.69, 0.73, 0.7);
	for (const a of [-1.2, -0.4, 0.4, 1.2]) { chair(-17.8 + a, -17, 0); chair(-17.8 + a, -10.45, 180); }
	for (let i = 0; i < 6; i++) { chair(-20, -15.9 + i * 0.86, 90); chair(-15.6, -15.9 + i * 0.86, 270); }
	// project space: wall to write on (blue in the real room, grey here: the film keeps to black, white and orange), low tables by the windows, high ones behind
	const SRV = -3.2; box(SEM + 0.18, -12.4, 0.05, 6.2, 0.05, 2, 1);
	wall(SRV, N, SRV, -10.2); wall(SRV, -10.2, -1.6, -10.2); wall(-0.7, -10.2, E1, -10.2); wall(SRV, BAR, E1, BAR, 0.3); wall(E1, N, E1, -9.4, 0.2); wall(E1, -8.2, E1, BAR, 0.2);
	for (const u of [T1, T2]) {
		box(u, HIGH, 3.7, 0.72, 0.96, 1.01, 0.75); for (const a of [-1.78, 1.78]) for (const b of [-0.3, 0.3]) box(u + a, HIGH + b, 0.04, 0.04, 0, 0.96, 0.2);
		for (const a of [-1.15, 0, 1.15]) { stool(u + a, HIGH + 0.7); if (!(u === T1 && a === 0)) highChair(u + a, HIGH - 0.78, 0); }
		box(u, LOW, 3.8, 1.1, 0.68, 0.74, 0.8); for (const a of [-1.7, 1.7]) for (const b of [-0.45, 0.45]) box(u + a, LOW + b, 0.05, 0.05, 0, 0.68, 0.2);
		box(u + 0.3, LOW, 0.4, 0.3, 0.74, 0.87, 0.7, 1); for (const a of [-1.3, -0.43, 0.43, 1.3]) { chair(u + a, LOW - 1.05, 0); chair(u + a, LOW + 1.05, 180); }
	}
	highChair(T1 - 0.42, HIGH - 1.42, 35); // the seat opposite stands pulled out, so the view stays open
	box(T1 - 0.45, HIGH + 0.15, 0.08, 0.08, 1.01, 1.11, 0.5);
	for (const u of [-1.25, -0.35]) box(u, -14.6, 0.5, 5.4, 0, 1.15, 0.4); // racks and lockers

	// refresh space, a step wide open to the project space in the north and by a frame of wood to the library in the east
	wall(DIV, BAR, DIV, -4.6, 0.3); wall(DIV, -1.5, DIV, 4.8, 0.3); for (const v of [-4.6, -1.5]) box(DIV, v, 0.4, 0.12, 0, 2.3, 0.7, 1); box(DIV, -3.05, 0.4, 3.1, 2.2, 2.3, 0.7, 1);
	wall(W0, -1, -17.8, -1, 0.3); wall(-17.8, -1, -17.8, 4.9, 0.3); wall(-17.8, 4.8, DIV, 4.8, 0.3);
	for (const [u, v] of [[-13.4, -5.9], [-13.4, -0.9], [-20.8, -4.2]]) box(u, v, 0.5, 0.5, 0, 2.5, 0.7, 1);
	box(-15.4, -5.9, 3.1, 0.6, 0.95, 1.05, 0.7, 1); for (const a of [-1, 0, 1]) stool(-15.4 + a, -5.1); // counter
	for (const [u, v] of [[-18.6, -5.4], [-15.4, -2.9], [-18.6, -2.6]]) { desk(u, v, 0.8, 0.8); chair(u - 0.75, v, 90); chair(u + 0.75, v, 270); }
	for (const [u, v, f] of [[-11.7, -5.9, 270], [-11.7, -5.2, 270], [-12.4, -2.2, 250]]) chair(u, v, f);
	// meeting space: a bench round two sides, the big table (for table tennis too); the booth at its corner
	box(-17.35, 1.8, 0.6, 5.4, 0, 0.42, 0.6); box(-15.6, -0.6, 3.6, 0.5, 0, 0.42, 0.6);
	box(-13.4, 1.0, 1.5, 2.6, 0.72, 0.76, 0.9); for (const a of [-1.1, 1.1]) for (const b of [-0.8, 0, 0.8]) box(-13.4 + a, 1.0 + b, 0.36, 0.36, 0, 0.44, 0.4);
	desk(-16.1, 2.6, 0.7, 0.7); chair(-15.4, 2.6, 270); wall(-14.1, 2.7, -14.1, 4.8); wall(-14.1, 2.7, -13.3, 2.7); wall(-12.2, 2.7, DIV, 2.7); desk(-12.6, 3.8, 0.8, 0.6); chair(-12.6, 4.4, 180);
	// library and exhibition; the small library behind its south wall
	wall(DIV, S1, -9.9, S1, 0.2); wall(-8, S1, E1, S1, 0.2); for (const u of [-7.4, -3.4]) box(u, BAR + 0.25, 0.5, 0.5, 0, 2.5, 0.7, 1);
	wall(-10.2, S1, -10.2, 1.3); wall(-10.2, 1.3, -7.1, 1.3); wall(-7.1, 1.3, -7.1, S1); desk(-8.6, 0.5, 1.8, 0.6); for (const a of [-0.5, 0.5]) chair(-8.6 + a, 1.02, 180);
	for (const y of [0.25, 0.62, 0.99, 1.36]) { box(-9, BAR + 0.32, 2.6, 0.3, y, y + 0.03, 0.5); box(-5.4, BAR + 0.32, 3.3, 0.3, y, y + 0.03, 0.5); }
	for (const y of [0.05, 0.45, 0.85, 1.25, 1.65]) box(-10.4, -6, 0.32, 2.5, y, y + 0.03, 0.5); for (let i = 0; i <= 6; i++) box(-10.4, -7.25 + (i * 2.5) / 6, 0.32, 0.03, 0.05, 1.68, 0.4);
	for (const [u, v, r] of [[-6.6, -4.2, 0], [-5.6, -3.9, 0.4], [-4.7, -3.4, 0.2]]) box(u, v, 0.95, 0.95, 0.12, 0.42, 0.6, 3, r); for (const [u, v] of [[-7.5, -4.6], [-5.6, -5], [-3.9, -2.9]]) { box(u, v, 0.45, 0.45, 0.6, 0.63, 0.5); box(u, v, 0.05, 0.05, 0, 0.6, 0.2); }
	box(-4, -1.25, 2.6, 0.75, 0, 0.42, 0.5); box(-6.6, -1.15, 1.5, 0.06, 0.9, 1.8, 0.8, 2);           // sofa, screen
	[-2.9, -1.9, -0.9].forEach((u, i) => { box(u, BAR + 0.8 + i * 0.12, 0.9, 0.05, 0.75, 1.95, 0.8, 1, 0.12); box(u, BAR + 0.8 + i * 0.12, 0.9, 0.055, 0.12, 0.74, 0.8, 3, 0.12); }); // posters
	// the glass front to the entrance hall: frame, panes, letters, read from the hall
	const fr = (v0: number, y0: number, v1: number, y1: number, m: number) => line(P(E1, y0, v0), P(E1, y1, v1), m), G0 = -7.1, G1 = -1.1;
	for (const y of [0.08, 2.45]) fr(G0, y, G1, y, 1.5); for (const v of [G0, G1]) fr(v, 0.08, v, 2.45, 1.5); for (let i = 1; i < 6; i++) fr(G0 + i, 0.08, G0 + i, 2.45, 0.35);
	letters('AI R&D', 0.3, (x, y) => P(E1 + 0.03, 1.35 + y, -1.3 - x)); letters('CENTER', 0.3, (x, y) => P(E1 + 0.03, 0.95 + y, -1.3 - x));
	return done(GROUND);
};
