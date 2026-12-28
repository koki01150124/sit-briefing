/** What the other ways on foot (walk.ts) draw: the walking figure, the trail and its dot, the floors of the houses that are cut open; and the shader parts for the dark and the cut. */
import earcut from 'earcut';
import * as THREE from 'three';
import {type CityData, mulberry, ribbons} from '../scene/city.ts';
import {common} from '../scene/shaders.ts';
import {along} from '../search/route.ts';
import type {Placed} from './campus.ts';
import {AXIS, END, beside, ghosts, walkState} from './walk.ts';

/** uVeil = centre, how far it has been seen, darkness. uAxis = start and direction of the cut, uBore = half width, height, open up to. */
export const veiled = (f: string) => {
	if (!f.includes('uniform vec4 uScan[2]') || !/varying vec3 [^;]*\bvP\b/.test(f) || !f.includes('void main(){')) return f;
	const i = f.lastIndexOf('void main(){');
	return `${f.slice(0, i)}uniform vec4 uVeil, uAxis; uniform vec3 uBore;
void main0(){${f.slice(i + 'void main(){'.length)}
void main(){
  float cut = 0.0, warm = 0.0;
  if(uBore.x>0.0){
    vec2 q = vP.xz-uAxis.xy; float s = dot(q, uAxis.zw), l = abs(q.x*uAxis.w-q.y*uAxis.z);
    float e = max(l-uBore.x, vP.y-uBore.y), px = max(fwidth(e), 1e-4), o = uBore.z-s;
    float jag = 5.0*cellHash(floor(vP.xy*1.3)+floor(vP.zy*1.3)*3.7);
    if(vP.y>0.06 && s>1.0){ if(e<0.0 && o>jag) discard; float w = max(0.055, px*1.3); cut = (1.0-smoothstep(w*0.6, w, e))*step(0.0, e)*step(jag, o)*(1.0-smoothstep(0.35, 1.2, px)); warm = exp(-max(o,0.0)/22.0); }
  }
  main0();
  if(cut>0.0) gl_FragColor = vec4(mix(gl_FragColor.rgb, mix(LINE*0.75, HOT*2.6, warm)*fogOf(vP)*uGain, cut), max(gl_FragColor.a, cut));
  if(uVeil.w>0.0){
    float f = uVeil.z-(length(vP.xz-uVeil.xy)+max(vP.y,0.0)), seen = smoothstep(0.0, 1.5, f);
    if(uScan[0].w>0.0) seen = max(seen, smoothstep(0.0, 2.0, scanDist(uScan[0], vP)));
    gl_FragColor.rgb *= mix(1.0-uVeil.w, 1.0+1.3*exp(-max(f,0.0)/30.0), seen);
  }
}`;
};

// --- the figure: a smooth body from rounded limbs, points on its surface in level rows, eight moments of one double step --------------------
const STEPS = 8, STRIDE = 1.5;
type P3 = [number, number, number];
const body = (phase: number) => {
	const c: {a: P3; b: P3; r0: number; r1: number; f: number}[] = [], cap = (a: P3, b: P3, r0: number, r1: number, f = 1) => c.push({a, b, r0, r1, f}), bob = 0.022 * Math.cos(2 * phase), y = 0.93 + bob;
	cap([0, y + 0.02, 0], [0, y + 0.18, 0.005], 0.145, 0.135, 0.68); cap([0, y + 0.18, 0.005], [0, y + 0.42, 0.03], 0.14, 0.165, 0.66); cap([-0.15, y + 0.47, 0.03], [0.15, y + 0.47, 0.03], 0.062, 0.062); cap([0, y + 0.5, 0.035], [0, y + 0.6, 0.055], 0.055, 0.052);
	cap([0, y + 0.69, 0.07], [0, y + 0.745, 0.065], 0.078, 0.088, 1.12);
	cap([-0.07, y + 0.16, -0.17], [-0.07, y + 0.4, -0.165], 0.085, 0.08); cap([0.07, y + 0.16, -0.17], [0.07, y + 0.4, -0.165], 0.085, 0.08); // a rucksack
	for (const k of [-1, 1]) {
		const q = phase + (k > 0 ? 0 : Math.PI), th = 0.08 + 0.44 * Math.sin(q), bend = 0.12 + 0.95 * Math.max(0, Math.cos(q + 0.35)) ** 2, hip: P3 = [k * 0.088, y, 0], knee: P3 = [k * 0.092, y - 0.43 * Math.cos(th), 0.43 * Math.sin(th)], sh = th - bend;
		const heel: P3 = [k * 0.095, knee[1] - 0.42 * Math.cos(sh), knee[2] + 0.42 * Math.sin(sh)], toe = sh + 0.1 + 0.2 * Math.sin(q);
		cap(hip, knee, 0.088, 0.062); cap(knee, heel, 0.058, 0.042); cap([heel[0], heel[1] - 0.035, heel[2] - 0.02], [heel[0] + k * 0.015, heel[1] - 0.04 + 0.17 * Math.sin(toe), heel[2] + 0.17 * Math.cos(toe)], 0.043, 0.035);
		const ar = -0.42 * Math.sin(q), el: P3 = [k * 0.235, y + 0.45 - 0.27 * Math.cos(ar), 0.03 + 0.27 * Math.sin(ar)], fo = ar + 0.45;
		cap([k * 0.195, y + 0.46, 0.03], el, 0.055, 0.044); cap(el, [k * 0.22, el[1] - 0.26 * Math.cos(fo), el[2] + 0.26 * Math.sin(fo)], 0.041, 0.033);
	}
	return c;
};
const field = (c: ReturnType<typeof body>) => (x: number, y: number, z: number) => {
	let s = 0; const K = 42; // smooth union
	for (const {a, b, r0, r1, f} of c) {
		const bx = b[0] - a[0], by = b[1] - a[1], bz = (b[2] - a[2]) / f, px = x - a[0], py = y - a[1], pz = (z - a[2]) / f, k = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
		s += Math.exp(-K * (Math.hypot(px - bx * k, py - by * k, pz - bz * k) - r0 - (r1 - r0) * k));
	}
	return -Math.log(s) / K;
};
const figure = (n: number, count: number) => {
	const c = body((n / STEPS) * Math.PI * 2), d = field(c), rnd = mulberry(90 + n), pos: number[] = [], nor: number[] = [], seed: number[] = [], w = c.map((q) => (Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) + 1.4 * q.r0) * (q.r0 + q.r1)), W = w.reduce((a, b) => a + b, 0);
	for (let tries = 0; pos.length < count * 3 && tries < count * 4; tries++) {
		let r = rnd() * W, i = 0; while (r > w[i] && i < w.length - 1) r -= w[i++];
		const q = c[i], k = rnd() * 1.3 - 0.15, u = rnd() * 6.2832, h = rnd() * 2 - 1, g = Math.sqrt(1 - h * h), R = 1.15 * (q.r0 + (q.r1 - q.r0) * k);
		let x = q.a[0] + (q.b[0] - q.a[0]) * k + Math.cos(u) * g * R, z = q.a[2] + (q.b[2] - q.a[2]) * k + Math.sin(u) * g * R * q.f; const y = Math.round((q.a[1] + (q.b[1] - q.a[1]) * k + h * R) / 0.0145) * 0.0145, e = 0.004;
		let v = 1, gx = 0, gz = 0; for (let j = 0; j < 7; j++) { v = d(x, y, z); gx = (d(x + e, y, z) - v) / e; gz = (d(x, y, z + e) - v) / e; const m = gx * gx + gz * gz; if (m < 0.02) break; const st = Math.max(-0.05, Math.min(0.05, v / m)); x -= gx * st; z -= gz * st; if (Math.abs(v) < 0.001) break; }
		v = d(x, y, z); if (Math.abs(v) > 0.004) continue;
		const gy = (d(x, y + e, z) - v) / e, l = Math.hypot(gx, gy, gz) || 1; pos.push(x, y, z); nor.push(gx / l, gy / l, gz / l); seed.push(rnd());
	}
	return {pos: new THREE.BufferAttribute(new Float32Array(pos), 3), nor: new THREE.BufferAttribute(new Float32Array(nor), 3), seed: new THREE.BufferAttribute(new Float32Array(seed), 1)};
};
const ghostVert = common + /* glsl */ `
attribute vec3 aN; attribute float aR; attribute vec4 aAt, aHow; uniform vec2 uRes; uniform float uPx; uniform vec4 uVeil; varying vec3 vC;
void main(){
  vec3 p = position; float t = floor(uTime*11.0), row = floor(p.y*16.0);
  p.x += (cellHash(vec2(row, t+aHow.z*31.0))-0.5)*0.34*step(0.945, cellHash(vec2(row+40.0, t+aHow.z*17.0)));     // a row out of place now and then
  float go = 1.0-min(aHow.y,1.0); p.y += go*go*0.7*aR; p.x += go*(aR-0.5)*0.5;
  vec2 f = aAt.zw, r = vec2(-f.y, f.x); vec3 w = vec3(aAt.x+r.x*p.x+f.x*p.z, p.y+aHow.w, aAt.y+r.y*p.x+f.y*p.z), n = vec3(r.x*aN.x+f.x*aN.z, aN.y, r.y*aN.x+f.y*aN.z);
  vec4 c = projectionMatrix*viewMatrix*vec4(w,1.0); float v = dot(n, normalize(uCam-w));
  float there = step(aR, aHow.y*1.02); if(uVeil.w>0.0 && aHow.y<1.5) there *= step(length(w.xz-uVeil.xy)+w.y+3.0*aR, uVeil.z);
  if(v<-0.05 || there<0.5 || c.w<0.25){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  float ppm = projectionMatrix[1][1]*uRes.y*0.5/c.w, want = 0.0125*ppm, s = clamp(want, uPx*1.1, uPx*4.5);
  float rim = pow(1.0-clamp(v,0.0,1.0), 1.6), key = max(dot(n, normalize(vec3(-0.5,0.7,-0.4))), 0.0);
  vC = (vec3(1.0,0.26,0.045)*(0.10+0.42*key) + vec3(1.0,0.42,0.14)*rim*1.25)*aHow.x*clamp(want/s, 0.3, 1.0)*(0.8+0.4*aR)*uGain*smoothstep(0.25,1.6,c.w)*exp(-c.w/85.0);
  gl_PointSize = s; gl_Position = c;
}`;
const ghostFrag = `precision highp float; varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(vC, 1.0-smoothstep(0.3,0.5,d)); }`;

const flatVert = common + `attribute vec4 aInfo; varying vec3 vP; varying vec4 vI; void main(){ vP = position; vI = aInfo; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
const trailFrag = common + /* glsl */ `
uniform float uTrail; varying vec3 vP; varying vec4 vI;
void main(){
  float b = uTrail-vI.y; if(b<0.0) discard; float x = abs(vI.x)*vI.z*0.5, px = max(fwidth(x), 1e-4);
  float core = 1.0-smoothstep(max(0.35,px*0.9), max(0.5,px*1.9), x);
  gl_FragColor = vec4(HOT*(core*(0.55+2.2*exp(-b/55.0))+exp(-x*x*0.5)*0.12*(0.3+exp(-b/55.0)))*uGain, 1.0);
}`;
const dotVert = common + `uniform float uPx, uDot; void main(){ gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); gl_PointSize = uDot>0.0 ? uPx*13.0 : 0.0; if(uDot<=0.0) gl_Position = vec4(2.0,2.0,2.0,1.0); }`;
const dotFrag = common + `uniform float uDot; void main(){ vec2 q = abs(gl_PointCoord-0.5); float m = max(q.x,q.y); gl_FragColor = vec4(vec3(1.0,0.34,0.07)*uDot*3.0*step(m,0.34), 1.0); }`;
const slabVert = common + `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
const slabFrag = common + `varying vec3 vP; void main(){ vec2 g = vP.xz/0.9, w = fwidth(g), a = 1.0-smoothstep(w*0.5, w*1.5, abs(fract(g-0.5)-0.5)); vec3 c = vec3(0.0042,0.0057,0.0085)+LINE*max(a.x,a.y)*0.018*(1.0-smoothstep(0.1,0.45,max(w.x,w.y))); gl_FragColor = vec4(mix(vec3(0.0011,0.0017,0.0028), c, fogOf(vP))*uGain, 1.0); }`;

/** Points of a figure near by and far off; as many figures at once. */
const FULL = 9000, FAR = 1400, MANY = 40;
type Row = {geo: THREE.InstancedBufferGeometry; at: THREE.InstancedBufferAttribute; how: THREE.InstancedBufferAttribute; n: number};
export class Walker {
	private rows: {near: Row; far: Row}[] = []; private own: THREE.Object3D[] = []; private slabs?: THREE.Object3D; private trail = {value: -1}; private dot = {value: 0}; private spot!: THREE.Points;
	constructor(data: CityData, private u: Record<string, THREE.IUniform>, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial, add: (o: THREE.Object3D, order: number) => void, addFlat: (o: THREE.Object3D, order: number) => void) {
		const glow = {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}, gm = mat(ghostVert, ghostFrag, glow);
		for (let n = 0; n < STEPS; n++) {
			const f = figure(n, FULL), make = (count: number): Row => {
				const geo = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4), how = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4);
				geo.setAttribute('position', f.pos); geo.setAttribute('aN', f.nor); geo.setAttribute('aR', f.seed); geo.setAttribute('aAt', at); geo.setAttribute('aHow', how); geo.setDrawRange(0, Math.min(count, f.pos.count)); geo.instanceCount = 0;
				const o = new THREE.Points(geo, gm); add(o, 4); this.own.push(o); return {geo, at, how, n: 0};
			};
			this.rows.push({near: make(FULL), far: make(FAR)});
		}
		const p: number[] = []; for (let s = 0; s <= END; s += 3) p.push(...along(s));
		const with1 = (m: THREE.ShaderMaterial, k: Record<string, THREE.IUniform>) => { m.uniforms = {...u, ...k}; return m; };
		const t = new THREE.Mesh(ribbons([{p, w: 7, c: 0}], 0), with1(mat(flatVert, trailFrag, {...glow, depthTest: false}), {uTrail: this.trail})); addFlat(t, 7); this.own.push(t);
		const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); this.spot = new THREE.Points(g, with1(mat(dotVert, dotFrag, {...glow, depthTest: false}), {uDot: this.dot})); add(this.spot, 9); this.own.push(this.spot);
		// floors of the houses on the straight line
		const v: number[] = [];
		for (const b of data.buildings) {
			const q = b.p, s = [], l = []; for (let i = 0; i < q.length; i += 2) { const x = q[i] - AXIS.x, z = q[i + 1] - AXIS.z; s.push(x * AXIS.dx + z * AXIS.dz); l.push(x * AXIS.dz - z * AXIS.dx); }
			if (Math.max(...s) < 0 || Math.min(...s) > AXIS.len + 20 || Math.min(...l) > 4 || Math.max(...l) < -4) continue;
			const tri = earcut(q); for (let y = 0.08; y < Math.min(b.h - 1, 12); y += 2.85) for (const i of tri) v.push(q[i * 2], y, q[i * 2 + 1]);
		}
		const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); this.slabs = new THREE.Mesh(sg, mat(slabVert, slabFrag)); add(this.slabs, 0);
		this.hide();
	}
	hide() { for (const o of this.own) o.visible = false; if (this.slabs) this.slabs.visible = false; this.u.uVeil.value.w = 0; this.u.uBore.value.x = 0; }
	show(T: number) {
		const s = walkState(T), u = this.u; u.uVeil.value.copy(s.veil); u.uBore.value.copy(s.bore); u.uAxis.value.set(AXIS.x, AXIS.z, AXIS.dx, AXIS.dz); this.slabs!.visible = s.bore.x > 0;
		this.trail.value = s.trail; this.dot.value = s.dot; if (s.trail >= 0) { const p = beside(s.trail); this.spot.geometry.getAttribute('position').setXYZ(0, p.x, 1, p.z); this.spot.geometry.getAttribute('position').needsUpdate = true; }
		for (const o of this.own) o.visible = true;
		this.figures(ghosts(T));
	}
	/** Only the figures; everything else is hidden. */
	only(list: Placed[]) { for (const o of this.own) o.visible = o instanceof THREE.Points && o !== this.spot; this.dot.value = 0; this.figures(list); }
	private figures(list: Placed[]) {
		for (const r of this.rows) r.near.n = r.far.n = 0;
		const c = this.u.uCam.value as THREE.Vector3;
		list.forEach((p) => {
			const g = p, k = ((Math.round((g.s / STRIDE) * STEPS) % STEPS) + STEPS) % STEPS, r = this.rows[k][Math.hypot(p.x - c.x, p.z - c.z) < 22 ? 'near' : 'far']; if (r.n >= MANY) return;
			r.at.setXYZW(r.n, p.x, p.z, p.dx, p.dz); r.how.setXYZW(r.n, g.k * (r === this.rows[k].far ? 1.5 : 1), g.there, (g.s * 0.37) % 1, g.y ?? 0); r.n++;
		});
		for (const q of this.rows) for (const r of [q.near, q.far]) { r.geo.instanceCount = r.n; r.at.needsUpdate = r.how.needsUpdate = true; }
	}
}
