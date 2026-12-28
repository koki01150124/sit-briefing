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

/** The record shows the crossing at its fullest: those who walk from corner to corner, and those who stand there and wait. */
const CORNERS: XZ[] = [[-98, -132], [-104, -98], [-73, -135], [-43, -126], [-49, -87], [-60, -86], [-36, -78], [-88, -92]];
const FULL = Array.from({length: 2600}, () => {
	const a = Math.floor(rnd() * CORNERS.length), b = (a + 1 + Math.floor(rnd() * (CORNERS.length - 1))) % CORNERS.length, wide = () => (rnd() + rnd() - 1) * 13;
	const p: XZ = [CORNERS[a][0] + wide(), CORNERS[a][1] + wide()], q: XZ = [CORNERS[b][0] + wide(), CORNERS[b][1] + wide()], L = Math.max(4, Math.hypot(q[0] - p[0], q[1] - p[1]));
	return {p, q, L, s0: rnd() * L, v: rnd() < 0.3 ? 0 : 0.95 + rnd() * 0.8, tall: 0.92 + rnd() * 0.13};
});
/** Where those of the record were last read. */
const fullAt = (i: number, t: number): XZ => { const w = FULL[i], s = w.v ? (((hop(w.s0 + w.v * t, HOP.walk)) % w.L) + w.L) % w.L : w.s0 * 0.12, k = s / w.L; return [lerp(w.p[0], w.q[0], k), lerp(w.p[1], w.q[1], k)]; };
/** How many stood where, as a map on the ground: opens out of the middle of the crossing in a circle, and is wiped away again by a circle that starts where he is about to be found. */
export const HEAT = {at: M.past + 0.75, off: M.hit - 0.75, len: 0.62};
const HERE = (() => { const [x, z] = onWay(HIS, HIS_CUM, START); return [x, z] as XZ; })();
const wide = (T: number, at: number) => { const k = (T - at) / HEAT.len; return k <= 0 ? -1 : 150 * k ** 1.5; };
const inHeat = (x: number, z: number, on: number, off: number) => Math.hypot(x - CENTRE[0], z - CENTRE[1]) < on && Math.hypot(x - HERE[0], z - HERE[1]) > off;
const CELLS = 128, SPAN = 128;

/** The check of everybody there: a scan from the middle of the crossing, over the street and up the walls round it (transfer.ts). */
const REACH = 160, SWEEP = M.absent - 0.35 - M.sweep;
/** Past the crossing it does not stop: faster and faster up the walls, until it has left the picture. */
export const checkRing = (T: number) => { const k = Math.max(0, (T - M.sweep) / SWEEP); return REACH * k ** (k < 1 ? 1.15 : 1.9); };
export const checkedAt = WALK.map((_, i) => { const q = walkerAt(i, M.sweep + SWEEP * 0.4); return M.sweep + SWEEP * Math.min(1, Math.hypot(q.x - CENTRE[0], q.z - CENTRE[1]) / REACH) ** (1 / 1.15); });

const floorVert = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }';
/** A fine grid on the street, clearer in the record. */
const floorFrag = common + /* glsl */ `
uniform vec2 uC; uniform float uTown, uPast; varying vec3 vP;
void main(){
  float r = length(vP.xz-uC); vec3 c = vec3(0.0);
  vec2 g = vP.xz/2.0, q = fwidth(g), a = 1.0-smoothstep(q*0.4,q*1.4,abs(fract(g-0.5)-0.5)); c += LINE*max(a.x,a.y)*0.022*exp(-r*r/2600.0)*(1.0-smoothstep(0.2,0.6,max(q.x,q.y)))*(1.0+uPast);
  gl_FragColor = vec4(c*uTown, 1.0);
}`;
/** The map: cells of a metre in a few steps from black over grey and orange to white, a thin line where one step meets the next. */
const heatFrag = common + /* glsl */ `
uniform sampler2D tHeat; uniform vec4 uOn, uOff; uniform float uTown, uTick; varying vec3 vP;
vec3 tone(float h){ return h<0.30 ? mix(vec3(0.0035,0.0045,0.006),vec3(0.030,0.034,0.041),h/0.30) : h<0.62 ? mix(vec3(0.030,0.034,0.041),vec3(0.62,0.13,0.015),(h-0.30)/0.32) : mix(vec3(0.62,0.13,0.015),vec3(1.0,0.74,0.46),(h-0.62)/0.38); }
float at(vec2 p){ return texture2D(tHeat, (p-uOn.xy)/${SPAN.toFixed(1)}+0.5).r; }
float ring(float d, float w){ return exp(-d*d/(w*w)); }
void main(){
  float a = length(vP.xz-uOn.xy), b = length(vP.xz-uOff.xy); if(a>uOn.z || b<uOff.z) discard;
  vec2 c = floor(vP.xz)+0.5; float h = at(c)*(0.93+0.14*cellHash(c+uTick*3.1)), N = 9.0, q = floor(h*N)/N;
  float s = at(vP.xz)*N, e = 1.0-smoothstep(0.6,1.6,abs(fract(s-0.5)-0.5)/max(fwidth(s),1e-4));
  vec3 col = tone(clamp(q,0.0,1.0)) + vec3(0.05,0.055,0.06)*e*step(0.6,s);
  float ang = atan(vP.z-uOn.y, vP.x-uOn.x), dash = step(0.22,fract(ang*9.0));
  col += vec3(1.0,0.62,0.34)*(ring(uOn.z-a,0.7)*dash*step(0.0,uOn.z)+ring(b-uOff.z,0.7)*step(0.0,uOff.z))*1.4;
  gl_FragColor = vec4(col*uTown, 1.0);
}`;
const trailVert = /* glsl */ `attribute vec2 aM, aN; varying vec2 vM; void main(){ vM = aM; // seen from far off it keeps its width on the screen
  float w = max(0.9, (projectionMatrix*viewMatrix*vec4(position,1.0)).w*0.011); gl_Position = projectionMatrix*viewMatrix*vec4(position+vec3(aN.x,0.0,aN.y)*w,1.0); }`;
const trailFrag = /* glsl */ `precision highp float; varying vec2 vM; uniform float uHead, uTown;
void main(){ if(vM.y>uHead) discard; float x = abs(vM.x), h = exp(-(uHead-vM.y)/6.0), px = fwidth(vM.x); gl_FragColor = vec4(vec3(1.0,0.235,0.035)*((1.0-smoothstep(0.10,0.16+px,x))*(0.9+1.8*h) + exp(-x*x*9.0)*(0.16+0.4*h))*min(1.0,uHead-${START.toFixed(1)}+1.0)*uTown, 1.0); }`;

type Mat = (vs: string, fs: string, own: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial;
export class Crowd {
	readonly group = new THREE.Group();
	private px: Pixels; private full: Pixels; private heat: THREE.Mesh; private map = new THREE.DataTexture(new Float32Array(CELLS * CELLS), CELLS, CELLS, THREE.RedFormat, THREE.FloatType); private mapped = NaN; private on = {value: new THREE.Vector4(...CENTRE, -1, 0)}; private off = {value: new THREE.Vector4(...HERE, -1, 0)}; private past = {value: 0}; private head = {value: 0};
	constructor(mat: Mat) {
		const glow = {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide};
		this.px = new Pixels(COUNT + 1, PARTS, mat, 1.1);
		this.full = new Pixels(FULL.length, 1, mat, 1.1); this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
		const sheet = new THREE.PlaneGeometry(300, 300); sheet.rotateX(-Math.PI / 2); sheet.translate(CENTRE[0], 0.045, CENTRE[1]);
		this.heat = new THREE.Mesh(sheet, mat(floorVert, heatFrag, {tHeat: {value: this.map}, uOn: this.on, uOff: this.off}, {transparent: true, depthWrite: false}));
		const plane = new THREE.PlaneGeometry(150, 150); plane.rotateX(-Math.PI / 2); plane.translate(CENTRE[0], 0.03, CENTRE[1]);
		// a ribbon a little wider than its light, 5 cm over the ground
		const v: number[] = [], m: number[] = [], nn: number[] = [], ix: number[] = [], N = 400;
		for (let i = 0; i <= N; i++) { const s = (ALL * i) / N, [x, z, dx, dz] = onWay(HIS, HIS_CUM, s); for (const k of [-1, 1]) { v.push(x, 0.05, z); nn.push(-dz * k, dx * k); m.push(k * 0.9, s); } if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a, a - 1, a + 1); } }
		const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); t.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(m), 2)); t.setAttribute('aN', new THREE.BufferAttribute(new Float32Array(nn), 2)); t.setIndex(ix);
		const add = (o: THREE.Object3D, order: number) => { o.frustumCulled = false; o.renderOrder = order; this.group.add(o); };
		add(new THREE.Mesh(plane, mat(floorVert, floorFrag, {uC: {value: new THREE.Vector2(...CENTRE)}, uPast: this.past}, glow)), 10);
		add(new THREE.Mesh(t, mat(trailVert, trailFrag, {uHead: this.head}, {...glow, depthTest: false})), 11);
		add(this.heat, 11.5); add(this.full.stems, 12); add(this.full.dots, 13);
		add(this.px.lines, 12); add(this.px.stems, 12); add(this.px.dots, 13);
	}
	/** Those of the record: there within half a second from the middle outwards; those next to him make room once he is found. */
	private fill(T: number, on: number, off: number, found: number, far: number) {
		const t = crowdTime(reading(T)), out = 95 * ramp(T, M.past, M.past + 0.6), h = himSeen(T);
		for (let i = 0; i < FULL.length; i++) {
			const [x, z] = fullAt(i, t), k = Math.hypot(x - CENTRE[0], z - CENTRE[1]) > out || inHeat(x, z, on, off) ? 0 : lerp(0.8, 0.34, found) * far * (found > 0 && Math.hypot(x - h.x, z - h.z) < 3.2 ? 1 - found : 1);
			this.full.dot(i, x, 0, z, TALL * FULL[i].tall, SIZE, k);
		}
		this.full.done();
	}
	/** Everybody of the record counted into the map, smoothed over a few metres; anew with every reading. */
	private count(T: number) {
		const r = reading(T); if (r === this.mapped) return; this.mapped = r;
		const d = this.map.image.data as unknown as Float32Array, t = crowdTime(r), K = 5; d.fill(0);
		for (let i = 0; i < FULL.length; i++) {
			const [x, z] = fullAt(i, t), u = ((x - CENTRE[0]) / SPAN + 0.5) * CELLS, v = ((z - CENTRE[1]) / SPAN + 0.5) * CELLS, a = Math.floor(u), b = Math.floor(v);
			for (let p = -K; p <= K; p++) for (let q = -K; q <= K; q++) { const m = a + p, n = b + q; if (m < 0 || n < 0 || m >= CELLS || n >= CELLS) continue; d[n * CELLS + m] += Math.exp(-((m + 0.5 - u) ** 2 + (n + 0.5 - v) ** 2) / 7); }
		}
		const top = Math.max(...d); for (let i = 0; i < d.length; i++) d[i] = (d[i] / top) ** 0.75; this.map.needsUpdate = true;
	}
	show(T: number) {
		this.group.visible = T >= M.life && T < M.net + 0.7; if (!this.group.visible) return;
		const past = T >= M.past, found = smooth(ramp(T, M.hit, M.hit + 0.3)), far = 1 - 0.75 * ramp(T, M.follow, M.rise), on = wide(T, HEAT.at), off = wide(T, HEAT.off), map = on > 0 && off < 150;
		this.heat.visible = map; this.on.value.z = on; this.off.value.z = off; if (map) this.count(T);
		this.full.dots.visible = this.full.stems.visible = past; if (past) this.fill(T, on, off, found, far);
		for (let i = 0; i < COUNT; i++) {
			const q = walkerAt(i, T), d = T - checkedAt[i], hot = !past && d >= 0 ? Math.exp(-d * 4.5) : 0, k = q.on * (past ? lerp(0.95, 0.55, found) * far : d >= 0 ? 0.62 + 0.9 * hot : lerp(0.6, 0.95, ramp(T, M.cross - 0.3, M.cross + 0.4))) * (map && inHeat(q.x, q.z, on, off) ? 0 : 1);
			this.px.dot(i, q.x, 0, q.z, TALL, SIZE, k, hot); this.px.trail(i, k * 1.5, hot, (j) => { const p = behind(i, T, (TAIL * j) / PARTS); return [p.x, 0.05, p.z]; });
		}
		const h = himSeen(T); this.px.dot(COUNT, h.x, 0, h.z, TALL * 1.25, SIZE * 1.6, past ? ramp(T, M.hit - 0.25, M.hit) * (1.1 + 0.8 * found) * (1 - ramp(h.s, 88, 100)) : 0, 1); this.px.trail(COUNT, 0, 1, () => [0, 0, 0]);
		this.px.done();
		this.past.value = past ? 1.5 : 0; this.head.value = T >= M.hit ? h.s : 0;
	}
}
