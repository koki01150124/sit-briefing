/**
 * The scramble crossing. First as it is now: everybody on it is checked, the one looked for is not among them. Then the
 * record runs backwards until he is found in it, and forwards again: he walks to the station and leaves on the train.
 * Places in the frame of Shibuya (geo.ts), film time in seconds.
 */
import * as THREE from 'three';
import {mulberry} from '../scene/city.ts';
import {common} from '../scene/shaders.ts';
import {HOP, Pixels, hop, reading} from './pixels.ts';
import {M} from '../mission/timeline.ts';
import {clamp01, lerp, ramp, smooth, smoother} from '../timeline.ts';

type XZ = [number, number];
export const CENTRE: XZ = [-74, -111];
/** The ways over the crossing, from pavement to pavement (OSM), and the square in front of the station. */
const WAYS: XZ[][] = [
	[[-95, -130], [-96, -122], [-99, -105], [-101, -97]], [[-76, -132], [-68, -130], [-53, -127], [-45, -125]], [[-51, -88], [-49, -98], [-47, -115], [-46, -122]],
	[[-99, -98], [-91, -96], [-66, -91], [-58, -89]], [[-82, -132], [-76, -124], [-58, -97], [-51, -87]], [[-104, -100], [-94, -104], [-54, -121], [-45, -125]], [[-60, -92], [-52, -80], [-40, -76], [-24, -82]],
];
/** His way: over the diagonal, across the square, up to the platform, and out with the train. */
const HIS: XZ[] = [[-82, -132], [-76, -124], [-58, -97], [-49, -84], [-36, -78], [-20, -84], [0, -92], [3, -66], [6, -50], [11, -31], [16, -15], [30, 16], [43, 46]];
const sums = (p: XZ[]) => p.reduce<number[]>((a, q, i) => { a.push(i ? a[i - 1] + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0); return a; }, []);
const CUM = WAYS.map(sums), HIS_CUM = sums(HIS);
const onWay = (p: XZ[], c: number[], s: number): [number, number, number, number] => {
	const L = c[c.length - 1]; s = Math.min(L - 1e-3, Math.max(0, s)); let i = 1; while (c[i] < s) i++;
	const d = c[i] - c[i - 1], k = (s - c[i - 1]) / d, a = p[i - 1], b = p[i];
	return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), (b[0] - a[0]) / d, (b[1] - a[1]) / d];
};

const rnd = mulberry(1109);
const WALK = Array.from({length: 210}, () => {
	const way = Math.floor(rnd() * WAYS.length), L = CUM[way][CUM[way].length - 1];
	return {way, L, s0: rnd() * L, side: (rnd() * 2 - 1) * (way === 6 ? 6 : 3.4), v: (1.05 + rnd() * 0.7) * (rnd() < 0.5 ? -1 : 1), tall: 0.92 + rnd() * 0.13, seed: rnd()};
});
export const COUNT = WALK.length;
/** Seconds of the record: runs with the film, races back while the record is searched, then on again. */
const BACK = 95;
export const crowdTime = (T: number) => {
	if (T < M.past) return T - M.cross;
	const e = ramp(T, M.past, M.hit), w = M.past - M.cross - BACK * smooth(e) * (0.35 + 0.65 * e);
	return T < M.hit ? w : w + (T - M.hit) + 7 * Math.max(0, T - M.follow) ** 1.6;
};
/** How far back the record is, hours: a figure for the display. */
export const recordBack = (T: number) => 3.7 * smoother(ramp(T, M.past, M.hit));
/** Metres along his way, as last read, and `back` metres before that, on the side from which he is seen to come. */
const along = (i: number, T: number) => { const q = WALK[i], t = reading(T); return (((hop(q.s0 + q.v * crowdTime(t), HOP.walk)) % q.L) + q.L) % q.L; };
const place = (i: number, s: number) => { const q = WALK[i], [x, z, dx, dz] = onWay(WAYS[q.way], CUM[q.way], s); return {x: x - dz * q.side, z: z + dx * q.side}; };
/** x, z, how visible. */
export const walkerAt = (i: number, T: number) => { const s = along(i, T), L = WALK[i].L; return {...place(i, s), on: clamp01(s / 2.5) * clamp01((L - s) / 2.5)}; };
const PARTS = 8, TAIL = 11;
const behind = (i: number, T: number, m: number) => { const g = Math.sign(WALK[i].v) * (T >= M.past && T < M.hit ? -1 : 1), L = WALK[i].L; return place(i, Math.min(L, Math.max(0, along(i, T) - g * m))); };
const START = 26, ALL = HIS_CUM[HIS_CUM.length - 1];
export const hisWay = (T: number) => T < M.hit ? Math.max(0, START - 5 * (M.hit - T)) : Math.min(ALL, START + 1.35 * (T - M.hit) + (ALL - START - 5) * smooth(ramp(T, M.follow, M.rise - 0.5)) ** 1.5);
export const himAt = (T: number) => { const s = hisWay(T), [x, z, dx, dz] = onWay(HIS, HIS_CUM, s); return {x, z, dx, dz, s}; };
/** Where he was last read: hops like the others, while the camera keeps to himAt. */
export const himSeen = (T: number) => { const s = hop(hisWay(reading(T)), HOP.walk), [x, z] = onWay(HIS, HIS_CUM, s); return {x, z, s}; };
/** Metres across the square of a person. */
export const SIZE = 0.34;
/** Height of their pins. */
export const TALL = 1.75;

/** The check of everybody there: a ring from the middle of the crossing. */
const REACH = 62, SWEEP = M.absent - 0.35 - M.sweep;
export const checkRing = (T: number) => REACH * ramp(T, M.sweep, M.sweep + SWEEP) ** 1.15;
export const checkedAt = WALK.map((_, i) => { const q = walkerAt(i, M.sweep + SWEEP * 0.4); return M.sweep + SWEEP * Math.min(1, Math.hypot(q.x - CENTRE[0], q.z - CENTRE[1]) / REACH) ** (1 / 1.15); });

const floorVert = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }';
/** The ring of the check, and in the record the way he took. */
const floorFrag = common + /* glsl */ `
uniform vec2 uC; uniform float uRing, uTown, uPast; varying vec3 vP;
void main(){
  float r = length(vP.xz-uC), px = fwidth(r), w = max(0.12,px); vec3 c = vec3(0.0);
  if(uRing>0.0) c += vec3(1.0,0.235,0.035)*((1.0-smoothstep(w,w*2.2,abs(r-uRing)))*1.6 + 0.22*exp(-max(uRing-r,0.0)/5.0)*step(r,uRing))*(1.0-smoothstep(48.0,62.0,uRing));
  vec2 g = vP.xz/2.0, q = fwidth(g), a = 1.0-smoothstep(q*0.4,q*1.4,abs(fract(g-0.5)-0.5)); c += LINE*max(a.x,a.y)*0.022*exp(-r*r/2600.0)*(1.0-smoothstep(0.2,0.6,max(q.x,q.y)))*(1.0+uPast);
  gl_FragColor = vec4(c*uTown, 1.0);
}`;
const trailVert = /* glsl */ `attribute vec2 aM, aN; varying vec2 vM; void main(){ vM = aM; // seen from far off it keeps its width on the screen
  float w = max(0.9, (projectionMatrix*viewMatrix*vec4(position,1.0)).w*0.011); gl_Position = projectionMatrix*viewMatrix*vec4(position+vec3(aN.x,0.0,aN.y)*w,1.0); }`;
const trailFrag = /* glsl */ `precision highp float; varying vec2 vM; uniform float uHead, uTown;
void main(){ if(vM.y>uHead) discard; float x = abs(vM.x), h = exp(-(uHead-vM.y)/6.0), px = fwidth(vM.x); gl_FragColor = vec4(vec3(1.0,0.235,0.035)*((1.0-smoothstep(0.10,0.16+px,x))*(0.9+1.8*h) + exp(-x*x*9.0)*(0.16+0.4*h))*min(1.0,uHead-${START.toFixed(1)}+1.0)*uTown, 1.0); }`;

type Mat = (vs: string, fs: string, own: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial;
export class Crowd {
	readonly group = new THREE.Group();
	private px: Pixels; private ring = {value: 0}; private past = {value: 0}; private head = {value: 0};
	constructor(mat: Mat) {
		const glow = {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide};
		this.px = new Pixels(COUNT + 1, PARTS, mat, 1.1);
		const plane = new THREE.PlaneGeometry(150, 150); plane.rotateX(-Math.PI / 2); plane.translate(CENTRE[0], 0.03, CENTRE[1]);
		// a ribbon a little wider than its light, 5 cm over the ground
		const v: number[] = [], m: number[] = [], nn: number[] = [], ix: number[] = [], N = 400;
		for (let i = 0; i <= N; i++) { const s = (ALL * i) / N, [x, z, dx, dz] = onWay(HIS, HIS_CUM, s); for (const k of [-1, 1]) { v.push(x, 0.05, z); nn.push(-dz * k, dx * k); m.push(k * 0.9, s); } if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a, a - 1, a + 1); } }
		const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); t.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(m), 2)); t.setAttribute('aN', new THREE.BufferAttribute(new Float32Array(nn), 2)); t.setIndex(ix);
		const add = (o: THREE.Object3D, order: number) => { o.frustumCulled = false; o.renderOrder = order; this.group.add(o); };
		add(new THREE.Mesh(plane, mat(floorVert, floorFrag, {uC: {value: new THREE.Vector2(...CENTRE)}, uRing: this.ring, uPast: this.past}, glow)), 10);
		add(new THREE.Mesh(t, mat(trailVert, trailFrag, {uHead: this.head}, {...glow, depthTest: false})), 11);
		add(this.px.lines, 12); add(this.px.stems, 12); add(this.px.dots, 13);
	}
	show(T: number) {
		this.group.visible = T >= M.life && T < M.net + 0.7; if (!this.group.visible) return;
		const past = T >= M.past, found = smooth(ramp(T, M.hit, M.hit + 0.3)), far = 1 - 0.75 * ramp(T, M.follow, M.rise);
		for (let i = 0; i < COUNT; i++) {
			const q = walkerAt(i, T), d = T - checkedAt[i], hot = !past && d >= 0 ? Math.exp(-d * 4.5) : 0, k = q.on * (past ? lerp(0.95, 0.55, found) * far : T < M.cross ? 0.6 : d >= 0 ? 0.62 + 0.9 * hot : 0.95);
			this.px.dot(i, q.x, 0, q.z, TALL, SIZE, k, hot); this.px.trail(i, k * 1.5, hot, (j) => { const p = behind(i, T, (TAIL * j) / PARTS); return [p.x, 0.05, p.z]; });
		}
		const h = himSeen(T); this.px.dot(COUNT, h.x, 0, h.z, TALL * 1.25, SIZE * 1.6, past ? ramp(T, M.hit - 0.25, M.hit) * (1.1 + 0.8 * found) * (1 - ramp(h.s, 88, 100)) : 0, 1); this.px.trail(COUNT, 0, 1, () => [0, 0, 0]);
		this.px.done();
		this.ring.value = T < M.absent ? checkRing(T) : 0; this.past.value = past ? 1.5 : 0; this.head.value = T >= M.hit ? h.s : 0;
	}
}
