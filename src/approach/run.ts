/** What the camera meets on the other ways to Tsujido (transit.ts): the bare line with its stations, the watching posts, the train. In the frame of the campus. */
import * as THREE from 'three';
import {buildCity, lineGeometry, mulberry} from '../scene/city.ts';
import {SHONAN_SHINJUKU, lightOf} from './linecolours.ts';
import {M} from '../mission/timeline.ts';
import {ramp} from '../timeline.ts';
import {CUM, LINE} from './path.ts';
import {spot} from './geo.ts';
import {CAMS} from './stops.ts';
import {RUN, current, inside, modelAt, onRun, onTrack, passing, postAt, runAt} from './transit.ts';

export type Stops = {file: string; buildings: {p: number[]; h: number; s: number}[]; rails: number[][]; platforms: number[][]; roads: number[][]}[];
/** Lines of a width in metres, never thinner than on a screen can be seen. aM.x unused, aM.y = brightness. */
const lineVert = /* glsl */ `
attribute vec3 aA, aB; attribute vec2 aM; uniform vec2 uRes; uniform float uPx, uWide; varying float vL, vD, vS, vW;
void main(){
  mat4 mv = viewMatrix*modelMatrix; vec4 ca = projectionMatrix*mv*vec4(aA,1.0), cb = projectionMatrix*mv*vec4(aB,1.0); float n = 0.6;
  if(ca.w<n && cb.w<n){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  if(ca.w<n) ca = mix(ca,cb,(n-ca.w)/(cb.w-ca.w)); if(cb.w<n) cb = mix(cb,ca,(n-cb.w)/(ca.w-cb.w));
  vec2 e = (cb.xy/cb.w-ca.xy/ca.w)*uRes; float l = length(e); e = l>1e-4 ? e/l : vec2(1.0,0.0);
  vec4 c = mix(ca,cb,position.x); float w = max(uPx*1.5, uWide*projectionMatrix[1][1]*uRes.y*0.5/c.w); w = min(w, uPx*6.0);
  c.xy += (vec2(-e.y,e.x)*position.y*w + e*(position.x*2.0-1.0)*uPx*0.5)/uRes*c.w;
  vL = aM.y; vD = c.w; vS = position.y; vW = w/uPx; gl_Position = c; gl_Position.z -= 0.0004*c.w;
}`;
const lineFrag = /* glsl */ `precision highp float; varying float vL, vD, vS, vW; uniform vec3 uTone; uniform float uFar;
void main(){ float a = 1.0-smoothstep(1.0-min(0.9,1.4/vW), 1.0, abs(vS)); gl_FragColor = vec4(uTone*vL*a*exp(-pow(vD/uFar,1.3)), 1.0); }`;
const solidVert = `varying float vD; void main(){ gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); vD = gl_Position.w; }`;
const solidFrag = `precision highp float; varying float vD; uniform vec3 uTone; uniform float uFar; void main(){ gl_FragColor = vec4(uTone*exp(-pow(vD/uFar,1.3)), 1.0); }`;
const dotVert = `attribute float aL; uniform float uPx, uSize; varying float vL; void main(){ gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); float d = gl_Position.w; vL = aL*exp(-d/900.0); gl_PointSize = uPx*clamp(uSize*900.0/d, 1.6, uSize>3.0 ? 13.0 : 7.0); }`;
const dotFrag = `precision highp float; varying float vL; uniform vec3 uTone; void main(){ gl_FragColor = vec4(uTone*vL, 1.0); }`;

const PALE = [0.62, 0.78, 1.0], ORANGE = [1.0, 0.235, 0.035] as const, CARS = 10, LIT = 4;
export class Run {
	readonly scene = new THREE.Scene();
	private line = new THREE.Group(); private posts: THREE.Group[] = []; private cars: THREE.Group[] = []; private mark!: THREE.Points;

	constructor(stops: Stops, u: Record<string, THREE.IUniform>) {
		const res = {uRes: u.uRes, uPx: u.uPx};
		const top = {transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor} as const;
		const mat = (vs: string, fs: string, own: Record<string, unknown>, o: THREE.ShaderMaterialParameters = {}) => { const m = new THREE.ShaderMaterial({vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, ...o}); m.uniforms = {...res, ...Object.fromEntries(Object.entries(own).map(([k, v]) => [k, {value: Array.isArray(v) ? new THREE.Vector3(...(v as [number, number, number])) : v}]))}; return m; };
		const add = (g: THREE.Object3D, o: THREE.Object3D, order: number) => { o.frustumCulled = false; o.renderOrder = order; g.add(o); };
		class Lines { a: number[] = []; b: number[] = []; m: number[] = []; put(p: number[], q: number[], k: number) { this.a.push(...p); this.b.push(...q); this.m.push(0, k); } mesh(tone: number[], wide: number, far: number) { return new THREE.Mesh(lineGeometry(new Float32Array(this.a), new Float32Array(this.b), new Float32Array(this.m)), mat(lineVert, lineFrag, {uTone: tone, uWide: wide, uFar: far}, top)); } }
		const at = (s: number, side: number, y: number) => onRun(s, side, y).p.toArray();

		// --- the bare line ---
		const L = RUN.cum[RUN.cum.length - 1], mine = new Lines(), rails = new Lines(), wire = new Lines(), gate = new Lines(), hall = new Lines(), rnd = mulberry(54763);
		const along = (g: Lines, a: number, b: number, step: number, side: number, y: number, k: number) => { for (let s = a; s < b - 0.1; s += step) g.put(at(s, side, y), at(Math.min(b, s + step), side, y), k); };
		for (const t of [-1.9, 1.9, -7.4, 7.4, -11.2, 11.2]) for (const r of [-0.53, 0.53]) along(t === -1.9 ? mine : rails, 0, L, 9, t + r, 0, Math.abs(t) < 2 ? 1 : 0.42);
		for (const t of [-1.9, 1.9]) along(wire, 0, L, 18, t, 5.6, 0.3);
		for (let s = 40; s < L; s += 62 + 50 * rnd()) { gate.put(at(s, -4.6, 0), at(s, -4.6, 7.2), 0.5); gate.put(at(s, 4.6, 0), at(s, 4.6, 7.2), 0.5); gate.put(at(s, -5.4, 6.6), at(s, 5.4, 6.6), 0.5); }
		for (let s = 0; s < L; s += 0.9 * 3) if (s < 900 || s > RUN.end - 900) rails.put(at(s, -3.1, -0.05), at(s, -0.7, -0.05), 0.07);
		// the real stations of the line, in their places
		const STATIONS = [[35.6467, 139.7101], [35.6197, 139.7283], [35.6007, 139.7143], [35.5766, 139.6596], [35.5527, 139.6716], [35.4657, 139.6223], [35.4464, 139.5939], [35.4307, 139.5574], [35.4006, 139.5340], [35.3535, 139.5312], [35.3386, 139.4873]];
		for (const [la, lo] of STATIONS) {
			const o = new THREE.Vector3(...spot(la, lo, 6)), n = LINE.reduce((b, p, j) => (p.distanceTo(o) < LINE[b].distanceTo(o) ? j : b), 0), c = modelAt(CUM[n]);
			for (const d of [-1, 1]) { for (const [side, y, k] of [[3.7, 1.1, 1.0], [3.7, 0, 0.35], [9, 1.1, 0.4], [3.9, 4.9, 0.6], [8.8, 5.4, 0.35]]) along(hall, c - 85, c + 85, 8, d * side, y, k); for (let s = c - 85; s <= c + 85; s += 10) { hall.put(at(s, d * 6.4, 1.1), at(s, d * 6.4, 5.1), 0.7); hall.put(at(s, d * 3.9, 4.9), at(s, d * 8.8, 5.4), 0.8); } }
			for (const s of [c - 85, c + 85]) { hall.put(at(s, -3.9, 4.9), at(s, -3.9, 9), 1.2); hall.put(at(s, 3.9, 4.9), at(s, 3.9, 9), 1.2); hall.put(at(s, -9, 9), at(s, 9, 9), 1.6); }
		}
		const own = lightOf(SHONAN_SHINJUKU).map((v) => v * 2.2);
		add(this.line, mine.mesh(own, 0.09, 900), 3); add(this.line, rails.mesh(PALE.map((v) => v * 0.55), 0.09, 700), 2); add(this.line, wire.mesh(PALE, 0.03, 420), 3); add(this.line, gate.mesh(PALE, 0.14, 420), 3); add(this.line, hall.mesh(PALE, 0.1, 800), 4);
		// the land beside it: nothing but returns of the scan
		const p: number[] = [], l: number[] = []; for (let i = 0; i < 26000; i++) { const side = (rnd() < 0.5 ? -1 : 1) * (14 + 330 * rnd() ** 1.7); p.push(...at(rnd() * L, side, rnd() < 0.75 ? 0 : 9 * rnd() ** 2)); l.push(0.12 + 0.6 * rnd() ** 3); }
		const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); dots.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(l), 1));
		add(this.line, new THREE.Points(dots, mat(dotVert, dotFrag, {uSize: 0.35, uTone: PALE}, top)), 1);
		this.scene.add(this.line);

		// --- the posts ---
		stops.forEach((q) => {
			const g = new THREE.Group(), city = buildCity({...q, roads: [], rails: []}, undefined, undefined, true), flat = new Lines(), plat = new Lines(), line = new Lines();
			const run = (o: Lines, r: number[], y: number, k: number) => { for (let i = 2; i < r.length; i += 2) o.put([r[i - 2], y, r[i - 1]], [r[i], y, r[i + 1]], k); };
			for (const r of q.roads) run(flat, r, 0.05, 0.22); for (const r of q.platforms) { run(plat, r, 1.1, 1); run(plat, r, 0, 0.4); }
			for (const r of q.rails) for (const side of [-0.6, 0.6]) for (let i = 2; i < r.length; i += 2) { const dx = r[i] - r[i - 2], dz = r[i + 1] - r[i - 1], d = Math.hypot(dx, dz) || 1, ox = (-dz / d) * side, oz = (dx / d) * side; line.put([r[i - 2] + ox, 0.1, r[i - 1] + oz], [r[i] + ox, 0.1, r[i + 1] + oz], 0.75); }
			add(g, new THREE.Mesh(city.geo, mat(solidVert, solidFrag, {uTone: [0.0016, 0.0022, 0.0034], uFar: 1200})), 0);
			add(g, new THREE.Mesh(city.lines, mat(lineVert, lineFrag, {uTone: PALE.map((v) => v * 0.42), uWide: 0.12, uFar: 800}, top)), 2);
			add(g, flat.mesh(PALE, 0.2, 800), 1); add(g, line.mesh(lightOf(SHONAN_SHINJUKU).map((v) => 0.5 * v + 0.35), 0.1, 900), 2); add(g, plat.mesh(PALE, 0.12, 900), 2);
			this.posts.push(g); this.scene.add(g);
		});

		// --- the train ---
		const W = 1.45, H = [1.0, 4.4], X = 9.6, body = new THREE.BoxGeometry(2 * X, H[1] - H[0], 2 * W - 0.05); body.translate(0, (H[0] + H[1]) / 2, 0);
		for (let c = 0; c < CARS; c++) {
			const g = new THREE.Group(), edge = new Lines(), quads: number[] = [], hot: number[] = [];
			for (const z of [-W, W]) { for (const y of H) edge.put([-X, y, z], [X, y, z], 1); edge.put([-X, 2.0, z], [X, 2.0, z], 0.45); for (const x of [-X, X]) edge.put([x, H[0], z], [x, H[1], z], 1); for (const x of [-6.2, 0, 6.2]) for (const d of [-0.65, 0.65]) edge.put([x + d, H[0], z], [x + d, 3.5, z], 0.4); }
			for (const x of [-X, X]) for (const y of H) edge.put([x, y, -W], [x, y, W], 1);
			for (const z of [-W - 0.02, W + 0.02]) for (const x of [-8.3, -4.1, -2.2, 2.2, 4.1, 8.3]) { const lit = c === LIT && x === 2.2, w = lit ? 0.95 : 0.8; (lit ? hot : quads).push(x - w, 2.3, z, x + w, 2.3, z, x + w, 3.4, z, x - w, 2.3, z, x + w, 3.4, z, x - w, 3.4, z); }
			const pane = (v: number[], tone: number[], order: number) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); add(g, new THREE.Mesh(q, mat(solidVert, solidFrag, {uTone: tone, uFar: 1500})), order); };
			add(g, new THREE.Mesh(body, mat(solidVert, solidFrag, {uTone: [0.002, 0.0026, 0.004], uFar: 1500})), 0); add(g, edge.mesh(PALE.map((v) => v * 0.8), 0.05, 1200), 4); pane(quads, PALE.map((v) => v * 0.05), 5);
			if (hot.length) {
				pane(hot, ORANGE.map((v) => v * 2.4), 6);
				const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(new Float32Array([2.2, 4.9, 0]), 3)); o.setAttribute('aL', new THREE.BufferAttribute(new Float32Array([4]), 1)); this.mark = new THREE.Points(o, mat(dotVert, dotFrag, {uSize: 6, uTone: ORANGE}, {...top, depthTest: false})); add(g, this.mark, 7); // for the posts, from which the window itself is too small
			}
			this.cars.push(g); this.scene.add(g);
		}
	}

	/** Puts everything where it is at T; false = nothing of it is in the picture. */
	place(T: number) {
		if (!inside(T)) return false;
		const i = postAt(T); this.line.visible = i < 0; this.posts.forEach((g, n) => { g.visible = n === i; });
		this.mark.visible = i >= 0 || (current === 'AC' && T > M.arrive - 0.9); this.mark.position.set(0, current === 'AC' ? -2.05 : 0, current === 'AC' ? 1.47 : 0); // AC: on the window itself
		this.cars.forEach((g, c) => {
			g.visible = current !== 'A'; if (!g.visible) return;
			const d = (LIT - c) * 20.2, q = i < 0 ? onRun(runAt(T) + d, current === 'AC' ? -1.9 : 1.9) : onTrack(i, passing(T) + d);
			g.position.copy(q.p); g.rotation.y = Math.atan2(-q.dz, q.dx);
		});
		return true;
	}
	/** From high above only the light on the train is left; it stands over the real town, until the scan starts there. */
	light(T: number, on: boolean) {
		if (current !== 'AC' || T < M.arrive - 0.9 || T >= M.title) return false;
		const q = onRun(runAt(T), -1.9), g = this.cars[LIT]; g.position.copy(q.p); g.rotation.y = Math.atan2(-q.dz, q.dx);
		const u = (this.mark.material as THREE.ShaderMaterial).uniforms; u.uSize.value = 14; u.uTone.value.set(...ORANGE).multiplyScalar(1 + 6 * ramp(T, M.arrive - 0.8, M.arrive - 0.2)); this.line.visible = false; this.posts.forEach((p) => { p.visible = false; });
		this.cars.forEach((c, n) => { c.visible = n === LIT; }); g.children.forEach((c) => { c.visible = !on || c === this.mark; }); this.mark.visible = true;
		return true;
	}
	static readonly posts = CAMS.length;
}
