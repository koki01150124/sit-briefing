/** The stations from the inside, on the bare land before the town comes: platforms with their edges, passages, stairs, tracks underground (scripts/build-hall.ts). Pale lines only, seen through the ground. */
import * as THREE from 'three';
import {lineGeometry} from '../scene/city.ts';
import {liftGlsl} from './relief.ts';
import {netVert} from './shaders.ts';

export type Hall = {source: string; parts: {k: number; p: number[]; y: number[]; w: number}[]};
/** Strength of the lines of platforms, areas, passages, stairs, tracks. */
const LIGHT = [0.85, 0.2, 0.26, 0.32, 0.16], THICK = 1.2;
type V3 = [number, number, number];

export const buildHall = (hall: Hall) => {
	const a: number[] = [], b: number[] = [], m: number[] = [], pos: number[] = [];
	const line = (p: V3, q: V3, k: number) => {
		const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 25)), at = (i: number): V3 => [0, 1, 2].map((j) => p[j] + ((q[j] - p[j]) * i) / n) as V3;
		for (let i = 0; i < n; i++) { a.push(...at(i)); b.push(...at(i + 1)); const far = (c: V3) => (k === LIGHT[4] ? Math.max(0, 1 - Math.max(0, Math.hypot(c[0], c[2]) - 260) / 320) : 1); m.push(k * far(at(i)), k * far(at(i + 1))); }
	};
	const tri = (p: V3, q: V3, r: V3) => pos.push(...p, ...q, ...r);
	for (const {k, p, y, w} of hall.parts) {
		const n = p.length / 2, P = (i: number, side = 0, up = 0): V3 => {
			const u = Math.max(0, i - 1), v = Math.min(n - 1, i + 1), dx = p[v * 2] - p[u * 2], dz = p[v * 2 + 1] - p[u * 2 + 1], l = Math.hypot(dx, dz) || 1;
			return [p[i * 2] - (dz / l) * side, y[i] + up, p[i * 2 + 1] + (dx / l) * side];
		};
		if (w > 0) { // a way: both its edges
			for (let i = 1; i < n; i++) {
				for (const s of k === 4 ? [-0.55, 0.55] : [-w / 2, w / 2]) line(P(i - 1, s), P(i, s), LIGHT[k]);
				if (k !== 4) { tri(P(i - 1, -w / 2), P(i, -w / 2), P(i, w / 2)); tri(P(i - 1, -w / 2), P(i, w / 2), P(i - 1, w / 2)); }
				if (k === 3) { const u = P(i - 1), v = P(i), c = Math.min(40, Math.floor(Math.hypot(v[0] - u[0], v[2] - u[2]) / 1.4)); for (let j = 1; j < c; j++) { const e = (s: number) => { const g = P(i - 1, s), h = P(i, s); return [0, 1, 2].map((q) => g[q] + ((h[q] - g[q]) * j) / c) as V3; }; line(e(-w / 2), e(w / 2), LIGHT[3] * 0.7); } }
			}
			continue;
		}
		for (let i = 1; i < n; i++) { line(P(i - 1), P(i), LIGHT[k]); if (k === 0) line(P(i - 1, 0, -THICK), P(i, 0, -THICK), 0.3); }
		const ring = Array.from({length: n - 1}, (_, i) => new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
		for (const f of THREE.ShapeUtils.triangulateShape(ring, [])) tri(...(f.map((i) => [ring[i].x, y[i], ring[i].y]) as [V3, V3, V3]));
	}
	const faces = new THREE.BufferGeometry(); faces.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
	const lines = lineGeometry(new Float32Array(a), new Float32Array(b), new Float32Array(m)); lines.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(a.length).fill(1), 3));
	return {lines, faces};
};
const HEAD = 'precision highp float;\nconst vec3 LINE = vec3(0.62, 0.78, 1.0);\nuniform vec2 uHall;';
/** uHall = strength, metres round the middle of Shibuya Station to which it is there. */
const there = 'float r = length(vP.xz); if(uHall.x<=0.0 || r>uHall.y) discard; float k = uHall.x*(1.0+1.2*exp(-(uHall.y-r)/60.0));';
export const hallLineVert = netVert.replace('void main(){', `${liftGlsl}void main(){ vec3 pa = aA+vec3(0.0,land(aA.xz),0.0), pb = aB+vec3(0.0,land(aB.xz),0.0);`).replace('vec4(aA,1.0)', 'vec4(pa,1.0)').replace('vec4(aB,1.0)', 'vec4(pb,1.0)').replace('mix(aA,aB,position.x)', 'mix(pa,pb,position.x)');
export const hallLineFrag = `${HEAD} varying float vS, vL; varying vec3 vP, vTint; uniform float uWide; void main(){ ${there} float a = 1.0-smoothstep(uWide-1.2, uWide, abs(vS)); gl_FragColor = vec4(LINE*vL*a*k, 1.0); }`;
export const hallFaceVert = `varying vec3 vP; ${liftGlsl} void main(){ vP = position; vP.y += land(position.xz); gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0); }`;
export const hallFaceFrag = `${HEAD} varying vec3 vP; void main(){ ${there} gl_FragColor = vec4(LINE*0.03*k, 1.0); }`;
