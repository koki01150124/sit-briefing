import {NARRATION} from '../narration.ts';
import {clamp01, easeOut, lerp, smooth, smoother} from '../timeline.ts';
import {type Site, V, areaOf, latLon, orbit, withWindows} from './types.ts';

/** Shonan Institute of Technology. Origin = centre of the campus, sea about 900 m south. */
const lat = 35.325, lon = 139.4519;
export const campus: Site = {
	data: 'data/campus.json', audio: 'audio/mix-campus.wav', lat, lon,
	title: {jp: '湘南工科大学', en: 'SHONAN INSTITUTE OF TECHNOLOGY', jpSize: 40},
	shotNames: ['ORBITAL MAP', 'COASTAL APPROACH', 'FACADE SCAN', 'CAMPUS LOCK', ''],
	scans: withWindows([
		{x: 0, z: 30, from: 0, to: 900, pow: 1.2},
		{x: 0, z: 30, from: 0, to: 420, pow: 1.1},
		{x: -52, z: -84, from: 0, to: 215, pow: 1},
		{x: 0, z: 30, from: 0, to: 2400, pow: 1.35},
	]),
	shots: {
		// coast and town from above, then tilt in on the campus
		1: (k) => {
			const e = smoother(clamp01(k * 1.04 - 0.02));
			return orbit(V(0, 0, lerp(230, 10, e)), lerp(-10, 26, e), lerp(89.5, 28, e), lerp(2350, 640, smooth(k)), 36);
		},
		// in from the sea, over the beach
		2: (k) => {
			const e = k * 0.75 + smooth(k) * 0.25;
			return {pos: V(lerp(130, 40, e), lerp(78, 46, smooth(k)), lerp(1190, 340, e)), target: V(lerp(0, 0, e), lerp(-30, -8, e), lerp(520, -20, e)), fov: 42, roll: lerp(3, -2, smooth(k))};
		},
		3: (k) => {
			const e = easeOut(k, 1.7);
			return {pos: V(lerp(-78, -92, e), lerp(8, 33, e), lerp(-62, -50, e)), target: V(lerp(20, 26, e), lerp(10, 3, e), lerp(-96, -88, e)), fov: 48, roll: lerp(-1.5, 0, e)};
		},
		// from the north, so the last wave runs out over Sagami Bay
		4: (k) => {
			const out = smooth(clamp01((k - 0.5) / 0.5));
			const dist = lerp(720, 660, easeOut(k, 3)) + out * 240;
			return orbit(V(-6, 6, -28), lerp(142, 192, k * 0.8 + easeOut(k, 2) * 0.2), lerp(27, 22, smooth(k)), dist, 34, dist * lerp(0.03, 0.12, easeOut(clamp01(k / 0.3))));
		},
		// slow drift behind the logo card
		5: (k) => orbit(V(20, 0, 40), lerp(-32, -26, k), lerp(27, 26, k), lerp(760, 700, k), 36),
	},
	narration: NARRATION,
	outro: ['3D都市モデル（Project PLATEAU）（国土交通省）を加工して作成　© OpenStreetMap contributors'],
	shadow: {1: [0, 0, 900], 2: [40, 350, 700], 3: [10, -70, 220], 4: [0, 60, 650], 5: [0, 0, 850]},
	fog: {1: 1 / 2700, 2: 1 / 1300, 3: 1 / 900, 4: 1 / 2300, 5: 1 / 1700},
	gain: {1: 1.15, 2: 1.1, 3: 1.05, 4: 1.25, 5: 0.85},
	station: [-438, -1315],
	labels: [
		{shot: 1, at: 1.9, pos: [0, 18, 0], dx: -170, dy: -190, jp: '湘南工科大学', en: 'CAMPUS'},
		{shot: 2, at: 3.15, until: 3.85, pos: [-110, 0, 700], dx: -150, dy: -250, jp: '辻堂海岸', en: 'TSUJIDO BEACH'},
		{shot: 2, at: 3.5, pos: [0, 18, 10], dx: 170, dy: -170, jp: '湘南工科大学', en: 'CAMPUS', sub: 'FUJISAWA, KANAGAWA'},
		{shot: 3, at: 6.3, pos: [112, 18.8, -32], dx: 110, dy: -120, jp: '本館', en: 'MAIN BUILDING', sub: 'H 18.8 m'},
		{shot: 3, at: 6.4, pos: [18, 17.3, -123], dx: -120, dy: -130, jp: '2号館', en: 'BUILDING 2', sub: 'H 17.3 m'},
		{shot: 3, at: 6.5, pos: [20, 16.8, -79], dx: 70, dy: -200, jp: '1号館', en: 'BUILDING 1', wavefront: true, hot: true},
	],
	lock: (data) => {
		const uni = data.named!.filter((b) => !b.name.startsWith('高校'));
		const [la, lo] = latLon(lat, lon, 0, 0);
		return {
			volumes: uni.flatMap((b) => b.parts), ground: data.site, jp: '湘南工科大学', en: 'SHONAN INST. OF TECHNOLOGY',
			rows: [['SITE AREA', `${Math.round(areaOf(data.site!)).toLocaleString('en-US')} m²`], ['NAMED BLDGS', String(uni.length)], ['MAX HEIGHT', `${Math.max(...uni.map((b) => b.h)).toFixed(1)} m`], ['LAT', la], ['LON', lo]],
		};
	},
};
