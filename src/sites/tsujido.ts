import * as THREE from 'three';
import {clamp01, easeOut, lerp, smooth, smoother} from '../timeline.ts';
import {type Site, V, areaOf, latLon, withWindows} from './types.ts';

const shots: Site['shots'] = {
	// straight down on the map, then a long tilt into the rising city
	1: (k) => {
		const e = smoother(clamp01(k * 1.04 - 0.02));
		const pitch = lerp(89.5, 27, e);
		const yaw = lerp(-14, 24, e);
		const dist = lerp(1900, 820, smooth(k));
		const target = V(lerp(0, 40, e), 0, lerp(0, -70, e));
		const p = THREE.MathUtils.degToRad(pitch);
		const y = THREE.MathUtils.degToRad(yaw);
		return {
			pos: target.clone().add(V(Math.sin(y) * Math.cos(p) * dist, Math.sin(p) * dist, Math.cos(y) * Math.cos(p) * dist)),
			target, fov: 36, roll: 0,
		};
	},
	// low flight west along the Tokaido line
	2: (k) => {
		const e = k * 0.75 + smooth(k) * 0.25;
		return {
			pos: V(lerp(760, 250, e), lerp(74, 48, smooth(k)), lerp(12, 22, e)),
			target: V(lerp(150, -150, e), lerp(-34, -16, e), lerp(-30, -50, e)),
			fov: 42, roll: lerp(-3.5, 2.5, smooth(k)),
		};
	},
	// street-level crane while the wave climbs the facades
	3: (k) => {
		const e = easeOut(k, 1.7);
		return {
			pos: V(lerp(84, 56, e), lerp(26, 49, e), lerp(-38, -16, e)),
			target: V(lerp(-60, -76, e), lerp(9, 5, e), lerp(-122, -132, e)),
			fov: 46, roll: lerp(1.5, 0, e),
		};
	},
	// long-lens orbit round the target, pulling out on the final pulse
	4: (k) => {
		const y = THREE.MathUtils.degToRad(lerp(28, 74, k * 0.8 + easeOut(k, 2) * 0.2));
		const out = smooth(clamp01((k - 0.5) / 0.5));
		const dist = lerp(620, 560, easeOut(k, 3)) + out * 330;
		const p = THREE.MathUtils.degToRad(lerp(25, 29, k));
		// slide the frame right so the target sits left of centre and the readout has room
		const side = dist * lerp(0.03, 0.115, easeOut(clamp01(k / 0.3)));
		const target = V(-135 + Math.cos(y) * side, 8, -120 - Math.sin(y) * side);
		return {
			pos: target.clone().add(V(Math.sin(y) * Math.cos(p) * dist, Math.sin(p) * dist, Math.cos(y) * Math.cos(p) * dist)),
			target, fov: 30, roll: 0,
		};
	},
};


const lat = 35.3368525, lon = 139.447065;
export const tsujido: Site = {
	data: 'data/city.json', audio: 'audio/mix.wav', lat, lon,
	title: {jp: '辻堂', en: 'TSUJIDO', jpSize: 52},
	shotNames: ['ORBITAL MAP', 'RAIL APPROACH', 'FACADE SCAN', 'TARGET LOCK'],
	scans: withWindows([
		{x: 0, z: -10, from: 0, to: 700, pow: 1.2},
		{x: 0, z: -10, from: 0, to: 330, pow: 1.1},
		{x: 30, z: -75, from: 0, to: 260, pow: 1},
		{x: -135, z: -120, from: 0, to: 1500, pow: 1.35},
	]),
	shots,
	shadow: {1: [0, -50, 950], 2: [150, -60, 620], 3: [-80, -80, 300], 4: [-135, -120, 700]},
	fog: {1: 1 / 2700, 2: 1 / 1050, 3: 1 / 900, 4: 1 / 1500},
	gain: {1: 1.15, 2: 1.08, 3: 1.05, 4: 1.25},
	station: [0, 0],
	labels: [
		{shot: 1, at: 1.9, pos: [-20, 16, -8], dx: -150, dy: -190, jp: '辻堂駅', en: 'TSUJIDO STATION'},
		{shot: 2, at: 3.2, pos: [-135, 30, -120], dx: 150, dy: -150, jp: 'テラスモール湘南', en: 'TERRACE MALL SHONAN', sub: 'H 29.6 m'},
		{shot: 2, at: 3.45, until: 4.2, pos: [90, 1, -10], dx: -260, dy: -190, jp: '東海道本線', en: 'TOKAIDO MAIN LINE'},
		{shot: 3, at: 6.3, pos: [-91, 29.6, -128], dx: 190, dy: -110, jp: 'テラスモール湘南', en: 'TERRACE MALL SHONAN', wavefront: true, hot: true},
	],
	lock: (data) => {
		const b = data.buildings.filter((q) => Math.hypot(q.p[0], q.p[1]) < 600).sort((q, r) => areaOf(r.p) - areaOf(q.p))[0];
		const mean = (o: number) => b.p.filter((_, i) => i % 2 === o).reduce((q, v) => q + v, 0) / (b.p.length / 2);
		const [la, lo] = latLon(lat, lon, mean(0), mean(1));
		return {volumes: [b], jp: 'テラスモール湘南', rows: [['FOOTPRINT', `${Math.round(areaOf(b.p)).toLocaleString('en-US')} m²`], ['HEIGHT', `${b.h.toFixed(1)} m`], ['LAT', la], ['LON', lo]]};
	},
};
