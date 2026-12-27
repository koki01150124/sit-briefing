/**
 * The way on the ground, station to seat. To the main gate it is the walking route the user chose on
 * Google Maps (21 min, 1.5 km), laid on the OSM roads it follows; then round the engineering buildings
 * and in through the west court of Building 1.
 * Outside: road centre lines (OSM) and gaps between the PLATEAU footprints. scripts/check-route.ts proves
 * that it stays clear of every building.
 */
import {W} from './room.ts';

/** [x, z, name?] */
type Pt = [number, number, string?];
const uv = (u: number, v: number, n?: string): Pt => [...W(u, v), n];
const WAY: Pt[] = [
	[-398, -1279, 'start'], [-388, -1281], [-377, -1277], [-368.5, -1271], [-366, -1262, 'launch'], // centred between the houses
	[-362.7, -1244.3], [-361.7, -1238.4], [-360.7, -1232.5], [-359.7, -1226.7], [-358.7, -1220.8], [-357.7, -1214.9], [-356.5, -1209.1], [-354.5, -1203.4], [-351.7, -1197.7], [-348.3, -1192.8], [-344.8, -1187.8], [-340.7, -1183.5], [-336.2, -1179.6], [-331.6, -1175.7], [-327.0, -1171.8], [-322.5, -1167.9], [-317.9, -1164.1], [-313.8, -1159.5], [-310.1, -1155.0], [-306.3, -1150.5], [-302.6, -1146.0], [-298.8, -1141.5], [-295.0, -1137.1], [-291.1, -1132.7], [-287.2, -1128.2], [-283.3, -1123.7], [-279.6, -1119.2], [-275.8, -1114.5], [-271.6, -1110.3], [-267.4, -1106.0], [-262.9, -1102.1], [-258.3, -1098.1], [-253.7, -1094.2], [-249.1, -1090.3], [-244.5, -1086.4], [-240.5, -1081.7], [-237.1, -1077.0], [-233.9, -1072.1], [-230.6, -1067.3], [-227.7, -1062.1], [-224.5, -1056.9], [-221.4, -1051.8], [-218.2, -1046.7], [-215.2, -1041.4], [-212.1, -1036.1], [-209.6, -1030.6], [-207.1, -1025.1], [-204.6, -1019.7], [-202.1, -1014.2], [-199.6, -1008.7], [-197.1, -1003.3], [-194.6, -997.8], [-192.1, -992.4], [-189.9, -986.8], [-187.9, -981.2], [-185.9, -975.5], [-184.5, -969.6], [-182.8, -963.8], [-181.7, -957.7], [-180.6, -951.6], [-179.5, -945.5], [-178.2, -939.1], [-176.6, -933.4], [-174.9, -927.7], [-173.2, -922.0], [-170.0, -916.5], [-166.2, -911.7], [-162.5, -906.9], [-158.8, -902.0], [-155.5, -897.1], [-151.4, -892.6], [-146.9, -888.0], [-142.5, -884.9], [-138.2, -881.7], [-133.9, -878.6], [-129.6, -875.4], [-124.9, -871.2], [-121.7, -866.5], [-118.6, -861.8],
	[-122.8, -874, 'merge'], [-111, -840], [-94, -794], [-78, -749], [-54, -683], [-26, -604], [-5, -545], [11, -500], [42, -414], [73, -328], [93, -270],
	[103, -231], [124, -141], [131, -112], [140, -74], [150, -33], [153, -8], [150, 3, 'gate'], [138, 5], [118, 5.5], [98, 5], [82, 4.5, 'A'], [64, 6.5], [52, 13], [38, 27], [25, 30.5], [15.6, 37], [16.4, 58],
	[17.6, 74, '4'], [18.3, 95], [17.6, 109], [14.8, 113.6], [6, 114.8], [-5, 117], [-20, 118.3],
	[-31, 115, '5'], [-42, 108], [-50, 101],
	[-54, 94, '9'], [-50, 86], [-42, 77], [-31.5, 71], [-29, 62], [-29, 45], [-24, 31], [-13, 20], [-4, 9], [-2, -6], [-2.5, -24],
	[-4.5, -34, '1'], [-9.5, -47], [-11.5, -62], [-9, -72],
	uv(-23.5, -1.2, 'court'), uv(-17, -1.4), uv(-11.3, -1.5, 'wall'), uv(-7.6, -1.2), uv(-6.0, 1), uv(-5.9, 4.95, 'glass'), uv(-5.6, 8.6), uv(-5, 11), uv(-3.2, 12.2), uv(-0.8, 12.2, 'door'), uv(1.6, 11.6), uv(4.6, 11.35), uv(7.2, 11.6, 'seat'),
];

/** Chaikin corners, twice, then a table by length. */
type Node = {x: number; z: number; n?: string};
let pts: Node[] = WAY.map(([x, z, n]) => ({x, z, n}));
for (let r = 0; r < 3; r++) {
	const o: Node[] = [pts[0]];
	for (let i = 0; i < pts.length - 1; i++) {
		const a = pts[i], b = pts[i + 1], q = (k: number) => ({x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k});
		if (i > 0) o.push({...q(0.25), n: a.n}); // a name moves to the point just after its corner
		if (i < pts.length - 2) o.push(q(0.75));
	}
	o.push(pts[pts.length - 1]);
	pts = o;
}
export const LINE_XZ: [number, number][] = pts.map((p) => [p.x, p.z]);
const cum = [0];
for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
export const LENGTH = cum[cum.length - 1];
/** Distance along the way of a named point. */
export const mark = (n: string) => { const i = pts.findIndex((p) => p.n === n); if (i < 0) throw new Error(n); return cum[i]; };
export const along = (s: number): [number, number] => {
	const q = Math.max(0, Math.min(LENGTH, s));
	let lo = 0, hi = cum.length - 1;
	while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= q) lo = m; else hi = m; }
	const k = (q - cum[lo]) / (cum[hi] - cum[lo] || 1);
	return [pts[lo].x + (pts[hi].x - pts[lo].x) * k, pts[lo].z + (pts[hi].z - pts[lo].z) * k];
};

/** The way of the long film, which leaves out the round of the engineering buildings: from the gate straight to Building 1. */
export const DIRECT_XZ: [number, number][] = (() => {
	const i = pts.findIndex((p) => p.n === 'A'), j = pts.findIndex((p) => p.n === '1');
	return [...LINE_XZ.slice(0, i + 1), [62, 11], [50, 15.5], [36, 18], [18, 18], [8, 16.5], [2, 11], [0, 2], [0, -12], [-2, -24], ...LINE_XZ.slice(j)];
})();

/** Smooth, never-backwards curve through [t, value] keys (Fritsch-Carlson). */
export const monotone = (k: [number, number][]) => {
	const n = k.length, d = k.slice(1).map((b, i) => (b[1] - k[i][1]) / (b[0] - k[i][0]));
	const m = k.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
	return (t: number) => {
		if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1];
		let i = 0; while (t > k[i + 1][0]) i++;
		const h = k[i + 1][0] - k[i][0], x = (t - k[i][0]) / h, x2 = x * x, x3 = x2 * x;
		return (2 * x3 - 3 * x2 + 1) * k[i][1] + (x3 - 2 * x2 + x) * h * m[i] + (3 * x2 - 2 * x3) * k[i + 1][1] + (x3 - x2) * h * m[i + 1];
	};
};
