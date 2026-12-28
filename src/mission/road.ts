/**
 * The way from the station to the campus as the model film shows its streets: thin pale lines across the road, of all lengths and not evenly spaced, a broken line along its middle,
 * passers-by as small pins at both sides, boxes of signs on the walls and wires that hang from pole to pole and over the road. All of it is invented, only the walls it hangs on are real.
 */
import * as THREE from 'three';
import {HOP, Pixels, hop, reading} from '../approach/pixels.ts';
import {type CityData, lineGeometry, mulberry} from '../scene/city.ts';
import * as S from '../scene/shaders.ts';
import {ramp, smooth} from '../timeline.ts';
import {END, FROM, LEN, beside, metres, paceAt, walkState} from './walk.ts';

const TAIL = 2, FAR = 14;
type Person = {s: number; side: number; v: number; high: number; lum: number};
/** Metres the camera makes from one picture of the film to the next where it is this fast. */
const stride = (s: number) => paceAt(s) * 0.0455;

/** Distance to the nearest wall on either side of the way, every 2 m, and the height of that house. */
const STEP = 2;
type Wall = {d: number; h: number};
const wallsOf = (data: CityData): [Wall, Wall][] => {
	const n = Math.ceil((END + 30) / STEP), at = Array.from({length: n}, (_, i) => beside(i * STEP)), out = at.map(() => [{d: FAR, h: 0}, {d: FAR, h: 0}] as [Wall, Wall]);
	const grid = new Map<string, number[]>(), key = (x: number, z: number) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
	at.forEach((q, i) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(q.x + a * 20, q.z + b * 20); if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push(i); } });
	for (const b of data.buildings) for (let i = 0; i < b.p.length; i += 2) {
		const x0 = b.p[i], z0 = b.p[i + 1], x1 = b.p[(i + 2) % b.p.length], z1 = b.p[(i + 3) % b.p.length], L = Math.hypot(x1 - x0, z1 - z0), near = new Set<number>();
		for (let k = 0; k <= Math.ceil(L / 10); k++) { const w = Math.min(1, (k * 10) / (L || 1)); for (const j of grid.get(key(x0 + (x1 - x0) * w, z0 + (z1 - z0) * w)) ?? []) near.add(j); }
		for (const j of near) {
			// along the normal of the way: x = q + r * (-dz, dx)
			const q = at[j], nx = -q.dz, nz = q.dx, ex = x1 - x0, ez = z1 - z0, det = nx * -ez + nz * ex; if (Math.abs(det) < 1e-6) continue;
			const px = x0 - q.x, pz = z0 - q.z, r = (px * -ez + pz * ex) / det, k = (nx * pz - nz * px) / det; if (k < 0 || k > 1) continue;
			const side = r > 0 ? 1 : 0, d = Math.abs(r); if (d < out[j][side].d) out[j][side] = {d, h: b.h};
		}
	}
	return out;
};

/** A line on the road: aD = direction of the way, uHold = metres it is taken along while the shutter is open, so that it stays as thin at any speed. */
const lineVert = S.common + /* glsl */ `
attribute vec3 aA, aB; attribute vec2 aM, aD; uniform vec2 uRes; uniform float uPx, uHold, uShow; uniform vec3 uFront; varying float vI, vS;
void main(){
  vec3 o = vec3(aD.x,0.0,aD.y)*uHold; vec4 ca = projectionMatrix*viewMatrix*vec4(aA+o,1.0), cb = projectionMatrix*viewMatrix*vec4(aB+o,1.0); float n = 0.35;
  if(uShow<=0.0 || (ca.w<n && cb.w<n)){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  if(ca.w<n) ca = mix(ca,cb,(n-ca.w)/(cb.w-ca.w)); if(cb.w<n) cb = mix(cb,ca,(n-cb.w)/(ca.w-cb.w));
  vec2 e = (cb.xy/cb.w-ca.xy/ca.w)*uRes; float l = length(e); e = l>1e-4 ? e/l : vec2(1.0,0.0);
  vec4 c = mix(ca,cb,position.x); float w = uPx*mix(0.55,1.25,exp(-c.w/28.0))+0.5*uPx; c.xy += vec2(-e.y,e.x)*position.y*w/uRes*2.0*c.w; c.z -= 0.0003*c.w;
  float d = uFront.z-length(aA.xz-uFront.xy); vS = position.y; vI = aM.y*uShow*(d<0.0 ? 0.55*exp(d/160.0) : 1.0)*mix(0.15,1.0,exp(-c.w/170.0)); gl_Position = c;
}`;
const lineFrag = 'precision highp float; varying float vI, vS; void main(){ gl_FragColor = vec4(vec3(0.74,0.84,1.0)*vI*(1.0-smoothstep(0.45,1.0,abs(vS))), 1.0); }';
const boxVert = S.common + 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }';
/** Dark like the houses, and lit by the wave like them. */
const boxFrag = S.common + S.scanSurface + 'varying vec3 vP; void main(){ vec3 n = normalize(cross(dFdx(vP),dFdy(vP))); vec3 c = vec3(0.0030,0.0041,0.0062)*(0.7+0.6*abs(n.x))+scanLight(vP,1.0)*0.42; gl_FragColor = vec4(mix(vec3(0.0011,0.0017,0.0028),c,fogOf(vP))*uGain,1.0); }';

export class Road {
	private px: Pixels; private own: THREE.Object3D[]; private there = {value: 0}; private hold = {value: 0}; private front = {value: new THREE.Vector3()}; private people: Person[] = [];
	constructor(data: CityData, u: Record<string, THREE.IUniform>, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial, add: (o: THREE.Object3D, order: number) => void) {
		const own = (m: THREE.ShaderMaterial, k: Record<string, THREE.IUniform>) => { m.uniforms = {...u, ...k}; return m; }, rnd = mulberry(1130), walls = wallsOf(data), between = (a: number, b: number) => a + (b - a) * rnd();
		const wall = (s: number, side: number) => walls[Math.max(0, Math.min(walls.length - 1, Math.round(s / STEP)))][side > 0 ? 1 : 0];
		const F = (a: number[]) => new Float32Array(a), at = (s: number, side: number, y: number) => { const q = beside(s, side); return [q.x, y, q.z]; };

		// on the road
		const la: number[] = [], lb: number[] = [], lm: number[] = [], ld: number[] = [];
		const mark = (s0: number, x0: number, s1: number, x1: number, k: number) => { const q = beside(s0); la.push(...at(s0, x0, 0.05)); lb.push(...at(s1, x1, 0.05)); lm.push(0, k); ld.push(q.dx, q.dz); };
		for (let s = 3; s < END + 6; s += between(1.5, 3.6)) {
			const L = -Math.min(5, wall(s, -1).d - 0.3), R = Math.min(5, wall(s, 1).d - 0.3), k = between(0.55, 1), w = R - L, c = rnd();
			if (c < 0.36) mark(s, L + w * between(0, 0.12), s, R - w * between(0, 0.12), k);                    // right across
			else if (c < 0.6) mark(s, L + w * between(0, 0.08), s, L + w * between(0.25, 0.5), k);             // from the left
			else if (c < 0.84) mark(s, R - w * between(0.25, 0.5), s, R - w * between(0, 0.08), k);            // from the right
			else { mark(s, L, s, L + w * between(0.16, 0.34), k); mark(s, R - w * between(0.16, 0.34), s, R, k); }
		}
		for (let s = 2; s < END + 6; s += 4.2) mark(s, 0, s + 1.9, 0, 0.8);
		const lg = lineGeometry(F(la), F(lb), F(lm)); lg.setAttribute('aD', new THREE.InstancedBufferAttribute(F(ld), 2));
		const glow = {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}, lines = new THREE.Mesh(lg, own(mat(lineVert, lineFrag, glow), {uShow: this.there, uHold: this.hold, uFront: this.front}));

		// signs and wires
		const ea: number[] = [], eb: number[] = [], em: number[] = [], tri: number[] = [];
		const edge = (p: number[], q: number[], k: number) => { ea.push(...p); eb.push(...q); em.push(0, k); };
		/** From s0 to s1 along the way, x0 to x1 to its side, y0 to y1 high. */
		const box = (s0: number, s1: number, x0: number, x1: number, y0: number, y1: number, k: number) => {
			const p = [[s0, x0], [s1, x0], [s1, x1], [s0, x1]], lo = p.map(([s, x]) => at(s, x, y0)), hi = p.map(([s, x]) => at(s, x, y1));
			for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri.push(...lo[i], ...lo[j], ...hi[j], ...lo[i], ...hi[j], ...hi[i]); edge(lo[i], lo[j], k); edge(hi[i], hi[j], k); edge(lo[i], hi[i], k); }
			for (const q of [lo, hi]) tri.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
		};
		for (const side of [-1, 1]) for (let s = 10; s < END - 6;) {
			const w = wall(s, side), step = between(1.6, 5); s += step; if (w.d >= FAR || w.d < 2.4 || w.h < 3) continue;
			const c = rnd(), in_ = (x: number) => side * (w.d - x), top = Math.max(w.h, 5);
			if (c < 0.55) { const out = Math.min(between(0.9, 1.7) + Math.max(0, w.d - 7) * 0.4, w.d - 1.9), y0 = between(2.7, Math.max(2.8, top - 2.6)), y1 = Math.min(top + 1.4, y0 + between(1.6, 5.5)); box(s, s + between(0.22, 0.4), in_(0.05), in_(out), y0, y1, 1.7); } // stands out from the wall
			else if (c < 0.85) { const y0 = between(2.4, 3.1); box(s, s + between(1.8, Math.min(5, step + 1.5)), in_(0), in_(Math.min(0.7, w.d - 1.9)), y0, y0 + between(0.5, 1.1), 1.4); } // over a door
			else { const y0 = between(3.4, Math.max(3.5, top - 1.4)); box(s, s + 0.8, in_(0), in_(0.45), y0, y0 + 0.65, 1.1); }
		}
		const hang = (p: number[], q: number[], sag: number, k: number) => { let o = p; for (let i = 1; i <= 9; i++) { const w = i / 9, n = [0, 1, 2].map((j) => p[j] + (q[j] - p[j]) * w - (j === 1 ? sag * 4 * w * (1 - w) : 0)); edge(o, n, k); o = n; } };
		let last: {s: number; side: number} | undefined, side = 1;
		for (let s = 12; s < END + 8; s += between(24, 31)) {
			if (rnd() < 0.22) side = -side;
			const x = side * Math.max(2.6, Math.min(4.6, wall(s, side).d - 0.45)), pole = {s, side: x};
			edge(at(s - 0.13, x, 0), at(s - 0.1, x, 9.2), 0.7); edge(at(s + 0.13, x, 0), at(s + 0.1, x, 9.2), 0.7); for (const y of [8.7, 7.9]) edge(at(s, x - 0.9, y), at(s, x + 0.9, y), 0.6);
			if (last) for (const [dx, y, sag] of [[-0.8, 8.75, 0.9], [0, 8.75, 1.05], [0.8, 8.75, 0.95], [-0.5, 7.95, 1.2], [0.5, 7.95, 1.35], [0, 6.4, 1.5]]) hang(at(last.s, last.side + dx, y), at(s, x + dx, y), sag, 0.8);
			// to the houses over the road, slanting
			for (let i = 0; i < 2; i++) { const t = s + between(4, 14) * (rnd() < 0.5 ? -1 : 1), w = wall(t, -side); hang(at(s, x, 7.9), at(t, -side * Math.min(8, w.d), Math.max(4.4, Math.min(8, w.h || 6.5))), between(0.7, 1.6), 0.7); }
			last = pole;
		}
		const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(F(tri), 3));
		const boxes = new THREE.Mesh(bg, mat(boxVert, boxFrag)), edges = new THREE.Mesh(lineGeometry(F(ea), F(eb), F(em)), mat(S.thin(S.lineVert), S.thin(S.lineFrag), {transparent: true, depthWrite: false}));

		// people, along the edges
		for (let s = 7; s < END + 2;) { const side = rnd() < 0.5 ? -1 : 1, x = Math.min(between(2.3, 4.4), Math.max(2.1, wall(s, side).d - 0.5)); this.people.push({s, side: side * x, v: (rnd() < 0.5 ? -1 : 1) * between(1, 1.6), high: between(1.55, 1.85), lum: between(0.9, 1.4)}); s += Math.min(7, Math.max(1.8, 0.5 * stride(s))) * between(0.4, 1.5); }
		const all = {uPass: {value: new THREE.Vector2(1e6, 1e6)}, uTown: {value: 1}, uTick: {value: 0}, uEmit: {value: 0}};
		this.px = new Pixels(this.people.length, TAIL, (v, f, k, o) => own(mat(v, f, o), {...all, ...k}), 0.5);
		add(boxes, 0); add(edges, 3); add(lines, 4); for (const o of [this.px.lines, this.px.stems, this.px.dots]) add(o, 5);
		this.own = [boxes, edges, lines, this.px.lines, this.px.stems, this.px.dots]; this.hide();
	}
	hide() { for (const o of this.own) o.visible = false; }
	/** Only what stands and hangs there, for the pictures from the air that follow without a cut. */
	keep() { this.own[0].visible = this.own[1].visible = true; }
	/** `still` = the moment the shutter opened: the lines on the road and the pins go along with the way made since. */
	show(T: number, still: number) {
		const t = T - FROM, {veil} = walkState(T), out = 1 - smooth(ramp(t, LEN - 0.6, LEN - 0.1)), now = reading(T), hold = metres(T) - metres(still);
		this.there.value = out; this.hold.value = hold; this.front.value.set(veil.x, veil.y, veil.z); for (const o of this.own) o.visible = true;
		this.people.forEach((p, i) => {
			const s = hop(p.s + p.v * (now - FROM), HOP.walk), q = beside(s, p.side), k = veil.z < Math.hypot(q.x - veil.x, q.z - veil.y) ? 0 : out, x = q.x + q.dx * hold, z = q.z + q.dz * hold;
			this.px.dot(i, x, 0.05, z, p.high, 0.15, p.lum * k, 0);
			this.px.trail(i, 0.35 * k, 0, (j) => { const b = beside(s - (Math.sign(p.v) * 2.4 * j) / TAIL, p.side); return [b.x + q.dx * hold, 0.05, b.z + q.dz * hold]; });
		});
		this.px.done();
	}
}
