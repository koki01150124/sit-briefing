/** After the climb: the buildings of the five programmes are scanned one after another from the air, Building 1 is chosen, locked on and seen through (xray.ts), and the camera drops to it. */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {shot} from '../scene/rig.ts';
import type {CityData} from '../scene/city.ts';
import {common} from '../scene/shaders.ts';
import {CHECKS, VERDICT, ridePose, volumesOf} from '../search/ride.ts';
import {V} from '../sites/types.ts';
import {clamp01, easeOut, lerp, ramp, smooth, smoother} from '../timeline.ts';
import {atOnce, bulk, bulkScan, drift} from './campus.ts';
import {M, clock} from './timeline.ts';
import {LENS, LOOK, stepped, taken} from './zoom.ts';

/** Seconds from the start of a scan to its verdict. */
export const JUDGE = M.chosen - M.checks[4];
export const SELECT = M.checks[0] - 0.9;
/** Time on the clock of the search film's checks, so that its frame, score and list can be used as they are. */
export const selectClock = (T: number) => {
	const i = M.checks.findLastIndex((c) => T >= c);
	return i < 0 ? CHECKS[0].at + T - M.checks[0] : CHECKS[i].at + (VERDICT * Math.min(T - M.checks[i], JUDGE)) / JUDGE + 0.1 * Math.max(0, T - M.checks[i] - JUDGE);
};

/** Where the camera hangs: centre, direction it looks from (degrees, 0 = south, 90 = east), distance, height angle, lens. */
type View = [x: number, y: number, z: number, az: number, r: number, el: number, fov: number];
/** One picture of the whole campus for the wave and all five scans: it turns and comes closer so slowly that only the buildings seem to act. When Building 1 is chosen, one move takes it there, to the side of the entrance. */
const ONE: View = [21, 5, -78, -44, 122, 38, 42], GO = 1.35, UP = M.survey, axis = (a: number, rate: number, b: number, on = 0) => shot([[UP, a, rate], [M.chosen + 0.05, b, on, GO]]);
const HANG = [axis(-6, 0, ONE[0]), axis(6, 0, ONE[1]), axis(62, 0, ONE[2]), axis(48, -2.7, ONE[3], -1.5), axis(Math.log(350), -0.022, Math.log(ONE[4]), -0.01), axis(46, 0, ONE[5]), axis(46, 0, ONE[6])];
export const campusView = (T: number): View => HANG.map((f, j) => (j === 4 ? Math.exp(f(T)) : f(T))) as View;
export const hang = ([x, y, z, az, r, el, fov]: View): Pose => {
	const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
	return {pos: V(x + Math.sin(a) * Math.cos(e) * r, y + Math.sin(e) * r, z + Math.cos(a) * Math.cos(e) * r), target: V(x, y, z), fov, roll: 0};
};
const viewAt = (T: number) => {
	const v = campusView(drift(T));
	v[6] = (Math.atan(Math.tan((v[6] * Math.PI) / 360) / 1.1 ** taken(T, LENS)) * 360) / Math.PI; // the lens closes, the camera stays
	const k = stepped(T, LOOK, 0, 1), on = Math.max(0, T - M.xray); // steeper and closer, to look into the ground floor
	return k > 0 ? (v.map((a, j) => lerp(a, [23, 2, -71, -64 - 4 * on, 80 - 1.6 * on, 53, 36][j], k)) as View) : v;
};
export const selectPose = (T: number): Pose => {
	// down like a stone: slow to tip over, then all at once, caught just above the ground
	const v = viewAt(T), k = ramp(T, M.drop, M.land), a = hang(v), w = 1 - (1 - k ** 2.3) ** 2.4;
	if (k <= 0) return a;
	const b = ridePose(clock(T), true), pos = a.pos.clone().lerp(b.pos, w);
	const over = a.target.clone().sub(pos).normalize(), dir = over.lerp(b.target.clone().sub(b.pos).normalize(), smooth(ramp(k, 0.45, 1))).normalize();
	return {pos, target: pos.clone().addScaledVector(dir, 10), fov: lerp(a.fov, b.fov, w), roll: b.roll * w};
};
/** Centres of the five buildings. */
const CENTRE = [[45, 54], [16, 130], [-68, 138], [-53, 57], [21, -78]];
export const selectState = (T: number) => {
	const i = M.checks.findLastIndex((c) => T >= c), d = i < 0 ? 0 : T - M.checks[i], down = smooth(ramp(T, M.drop, M.land)), hit = T >= M.chosen, e = T - M.chosen;
	const scan = new THREE.Vector4(0, 0, -1, 0);
	if (atOnce() && !hit) scan.copy(bulkScan(T));
	else if (hit) scan.set(...(CENTRE[4] as [number, number]), 260 * easeOut(ramp(e, 0, 1.6), 1.5), 0.8 * (1 - ramp(e, 0.5, 1.6)));
	else if (i >= 0) scan.set(CENTRE[i][0], CENTRE[i][1], 75 * easeOut(ramp(d, 0, 1), 1.4), 0.55 * (1 - ramp(d, 0.4, 1)));
	const dim = lerp(1, 0.72, smooth(ramp(T, SELECT, M.checks[0])));
	return {scan, noise: {len: hit ? 70 : 26, cell: 1}, bold: hit ? 1 : 0, climb: 2, fog: lerp(1 / 1500, 1 / 900, down), line: lerp(0.42, 0.6, down), gain: lerp(lerp(dim, 1.15, smooth(ramp(T, M.xray, M.xray + 1))), 1.25, down), rush: 0.6 * Math.sin(Math.PI * ramp(T, M.drop, M.land)), shadow: [0, 10, 330] as [number, number, number]};
};

const vert = 'attribute vec4 aB; varying vec4 vB; varying vec3 vP; void main(){ vB = aB; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }';
/** aB: building, kind (0 wall, 1 roof, 2 curtain of light above the walls), height of the building, metres along the wall. uB: height of the front 0..1, verdict 0..1, hit, strength. */
const frag = common + /* glsl */ `
uniform vec4 uB[5]; varying vec4 vB; varying vec3 vP;
void main(){
  vec4 s = vec4(0.0); int id = int(vB.x+0.5); for(int i=0;i<5;i++) if(i==id) s = uB[i];
  if(s.w<=0.0) discard;
  float h = vB.z, front = s.x*(h+1.0), y = vP.y, miss = s.y*(1.0-s.z), hit = s.y*s.z, a = 0.0; vec3 col = HOT;
  if(vB.y<0.5){
    float below = front-y, px = max(fwidth(y), 1e-4); if(below<0.0) discard;
    float line = 1.0-smoothstep(0.0, max(0.10, px), abs(fract(y/2.0+0.5)-0.5)*2.0);
    a = 0.16 + 0.30*line*(1.0-smoothstep(0.4,1.0,px)) + (1.0-s.y)*(1.6*exp(-below/0.7) + 0.35*exp(-below/4.0));
  } else if(vB.y<1.5){
    float k = smoothstep(0.96,1.0,s.x), g = abs(fract((vP.x+vP.z)/5.0 - uTime*0.7)-0.5);
    a = k*(0.17 + 0.5*(1.0-s.y)*smoothstep(1.0,0.9,s.y) + hit*0.22*smoothstep(0.30,0.34,g));
  } else {
    float up = (y-h)/mix(16.0, 46.0, hit); float px = fwidth(vB.w);
    float bar = mix(1.0, smoothstep(0.32,0.40,abs(fract(vB.w/1.6)-0.5)), 1.0-smoothstep(0.3,0.9,px/1.6));
    a = smoothstep(0.9,1.0,s.x)*pow(max(1.0-up,0.0),2.0)*(0.05+0.16*bar)*mix(1.0-s.y, 1.0, s.z);
  }
  if(uNoise.w>0.0){ // the shell is read in as points, and closes with the verdict
    vec2 g = (vB.y<0.5 ? vec2(vB.w, y) : vP.xz)/0.8, fw = fwidth(g), id = floor(g); float aa = max(max(fw.x,fw.y),1e-4);
    float pt = mix(1.0-smoothstep(0.36-aa,0.36+aa,length(fract(g)-0.5)), 0.41, smoothstep(0.30,0.60,aa));
    float keep = step(cellHash(id+uNoise.z*7.31), mix(0.45,0.92,s.x))*step(mix(0.30,0.05,s.x), cellHash(floor(id/vec2(9.0,3.0))+uNoise.z*3.17));
    if(vB.y<1.5) a *= mix(1.0, pt*keep*2.2, (1.0-s.y)*uNoise.w);
  }
  col = mix(col, LINE*0.35, miss); a *= mix(1.0, 0.45, miss)*(1.0+0.5*hit);
  gl_FragColor = vec4(col*a*s.w, 1.0);
}`;
/** Shells of light round the five buildings. */
export class Picks {
	private o: THREE.Mesh; private s = CHECKS.map(() => new THREE.Vector4(0, 0, 0, 0));
	constructor(data: CityData, u: Record<string, THREE.IUniform>, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial, add: (o: THREE.Object3D, order: number) => void) {
		const pos: number[] = [], inf: number[] = [];
		CHECKS.forEach((c, id) => volumesOf(data, c.full).forEach(({p, h}) => {
			const n = p.length / 2, ring = Array.from({length: n}, (_, i) => new THREE.Vector2(p[2 * i], p[2 * i + 1])), s = THREE.ShapeUtils.area(ring) > 0 ? 1 : -1;
			// a hand's breadth outside the wall
			const out = ring.map((q, i) => { const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], d = b.clone().sub(a).normalize(); return new THREE.Vector2(q.x + d.y * 0.25 * s, q.y - d.x * 0.25 * s); });
			let along = 0;
			out.forEach((a, i) => {
				const b = out[(i + 1) % n], L = a.distanceTo(b);
				for (const [y0, y1, kind] of [[0, h + 0.3, 0], [h + 0.3, h + 46, 2]]) for (const [q, y, d] of [[a, y0, 0], [b, y0, L], [b, y1, L], [a, y0, 0], [b, y1, L], [a, y1, 0]] as [THREE.Vector2, number, number][]) { pos.push(q.x, y, q.y); inf.push(id, kind, h, along + d); }
				along += L;
			});
			THREE.ShapeUtils.triangulateShape(out, []).flat().forEach((i) => { pos.push(out[i].x, h + 0.3, out[i].y); inf.push(id, 1, h, 0); });
		}));
		const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(inf), 4));
		const m = mat(vert, frag, {transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending}); m.uniforms = {...u, uB: {value: this.s}};
		this.o = new THREE.Mesh(g, m); this.o.visible = false; add(this.o, 3.5);
	}
	show(T: number | null) {
		this.o.visible = T !== null && T >= M.checks[0]; if (T === null) return; const all = atOnce();
		const out = 1 - smooth(ramp(T, M.land - 0.5, M.land - 0.05));
		this.s.forEach((v, i) => {
			const d = T - M.checks[i], hit = CHECKS[i].hit ? 1 : 0, lost = hit ? 1 : lerp(1, 0.4, ramp(T, M.chosen, M.chosen + 0.3));
			const flash = hit && T >= M.chosen ? 1 + 1.6 * (1 - clamp01((T - M.chosen) / 0.35)) : 1;
			const thin = hit ? 1 - ramp(T, M.xray - 0.1, M.xray + 0.35) : 1;
			if (all) { const b = bulk(i, T); v.set(b.front, b.done, hit, b.on ? flash * out * thin * (hit ? 1 : 1 - ramp(b.done, 0.99, 1) * (b.front < 0.01 ? 1 : 0)) : 0); return; }
			v.set(easeOut(ramp(d, 0, JUDGE * 0.85), 1.3), ramp(d, JUDGE, JUDGE + 0.12), hit, d < 0 ? 0 : lost * flash * out * thin);
		});
	}
}
