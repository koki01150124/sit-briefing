/** Building 1 is locked on, then looked through: a plane of light sinks from the roof to the ground, above it only the outline of the storeys is left, and the room and the people on the ground floor show. */
import * as THREE from 'three';
import type {CityData} from '../scene/city.ts';
import {common} from '../scene/shaders.ts';
import {STOREY} from '../search/director.ts';
import {volumesOf} from '../search/ride.ts';
import {PEOPLE, W} from '../search/room.ts';
import {lerp, ramp, smooth} from '../timeline.ts';
import {M} from './timeline.ts';

/** The frame closes in one step per beep. */
export const TICKS = [0, 0.25, 0.5].map((d) => M.acquire + d);
const TOP = 18.6, SINK = 1.4;
/** Height of the plane: everything above it is seen through. It goes back up as the camera drops. */
export const planeAt = (T: number) => (T < M.drop ? TOP * (1 - smooth(ramp(T, M.xray, M.xray + SINK))) : TOP * smooth(ramp(T, M.drop + 0.1, M.drop + 0.9)));
export const seenFrom = PEOPLE.map((_, i) => M.xray + SINK - 0.1 + i * 0.09);
export const xrayState = (T: number) => T < M.xray || T >= M.drop + 0.9 ? null : {
	plane: planeAt(T), zone: ramp(T, M.xray + SINK - 0.1, M.xray + SINK + 0.1) * (1 - 0.45 * ramp(T, M.xray + SINK + 0.1, M.xray + SINK + 0.8)),
	seen: seenFrom.map((s) => Math.max(0, (T - s) / 0.35)),
};

const vert = 'attribute vec2 aQ; varying vec2 vQ; varying vec3 vP; void main(){ vQ = aQ; vec3 p = position; if(aQ.x>1.5) p.y = uPlane; vP = p; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }';
/** aQ: kind (0 wall, 1 storey floor, 2 the plane itself), distance to the edge of the plane. */
const frag = common + /* glsl */ `
uniform vec2 uPlane2; varying vec2 vQ; varying vec3 vP;
void main(){
  float up = vP.y-uPlane2.x, a = 0.0; vec3 col = LINE;
  if(vQ.x<1.5){
    if(up<0.0) discard;
    float px = max(fwidth(vP.y), 1e-4);
    if(vQ.x<0.5){ float g = abs(fract(vP.y/${STOREY.toFixed(1)}+0.5)-0.5)*${STOREY.toFixed(1)}; a = 0.010 + 0.22*(1.0-smoothstep(0.0, max(0.09, px*1.3), g)); }
    else { vec2 q = vP.xz/3.0, w = fwidth(q), l = 1.0-smoothstep(w*0.6, w*1.6, abs(fract(q)-0.5)); a = 0.003 + 0.018*max(l.x,l.y); }
    float near = exp(-up/1.3); col = mix(col, HOT, near); a += near*(vQ.x<0.5 ? 0.55 : 0.04);
  } else {
    vec2 q = vP.xz/2.0, w = fwidth(q), l = 1.0-smoothstep(w*0.6, w*1.6, abs(fract(q)-0.5));
    a = 0.05 + 0.10*max(l.x,l.y) + 0.9*exp(-vQ.y/0.18); col = HOT;
    a *= smoothstep(0.0, 0.6, vP.y)*(1.0-smoothstep(17.6, 18.6, vP.y));
  }
  gl_FragColor = vec4(col*a*uPlane2.y*uGain, 1.0);
}`;
export class Xray {
	private o: THREE.Mesh; private v = new THREE.Vector2(99, 0); private h = {value: 99};
	constructor(data: CityData, u: Record<string, THREE.IUniform>, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial, add: (o: THREE.Object3D, order: number) => void) {
		const pos: number[] = [], inf: number[] = [];
		for (const {p, h} of volumesOf(data, '1号館')) {
			const n = p.length / 2, ring = Array.from({length: n}, (_, i) => new THREE.Vector2(p[2 * i], p[2 * i + 1])), tri = THREE.ShapeUtils.triangulateShape(ring, []).flat();
			ring.forEach((a, i) => { const b = ring[(i + 1) % n]; for (const [q, y] of [[a, 0], [b, 0], [b, h], [a, 0], [b, h], [a, h]] as [THREE.Vector2, number][]) { pos.push(q.x, y, q.y); inf.push(0, 0); } });
			for (let y = STOREY; y < h + 1; y += STOREY) for (const i of tri) { pos.push(ring[i].x, Math.min(y, h), ring[i].y); inf.push(1, 0); }
		}
		// the plane: a frame wider than the building, as four strips and a middle so that the edge can glow
		const A = 27, B = 25, m = 3, c = (s: number, t: number) => W(s, t), put = (q: [number, number, number][]) => q.forEach(([s, t, d]) => { const [x, z] = c(s, t); pos.push(x, 0, z); inf.push(2, d); });
		const quad = (a: [number, number, number], b: [number, number, number], d: [number, number, number], e: [number, number, number]) => put([a, b, d, a, d, e]);
		const out: [number, number, number][] = [[-A, -B, 0], [A, -B, 0], [A, B, 0], [-A, B, 0]], inn: [number, number, number][] = [[-A + m, -B + m, m], [A - m, -B + m, m], [A - m, B - m, m], [-A + m, B - m, m]];
		out.forEach((q, i) => quad(q, out[(i + 1) % 4], inn[(i + 1) % 4], inn[i])); quad(inn[0], inn[1], inn[2], inn[3]);
		const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array(inf), 2));
		const x = mat('uniform float uPlane; ' + vert, frag, {transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending}); x.uniforms = {...u, uPlane2: {value: this.v}, uPlane: this.h};
		this.o = new THREE.Mesh(g, x); this.o.visible = false; add(this.o, 3.6);
	}
	show(plane: number | null) { this.o.visible = plane !== null; if (plane !== null) { this.v.set(plane, 1); this.h.value = plane; } }
}
/** Storey the plane is passing, 4 to 1. */
export const storeyAt = (T: number) => Math.max(1, Math.min(4, Math.ceil(planeAt(T) / STOREY)));
/** Turn of the sight, degrees. */
export const sightAt = (T: number) => { let s = 1.6; [1.42, 1.25, 1.1].forEach((v, i) => { s = lerp(s, v, smooth(ramp(T, TICKS[i], TICKS[i] + 0.13))); }); return lerp(s, 1, smooth(ramp(T, M.target - 0.06, M.target + 0.08))); };
