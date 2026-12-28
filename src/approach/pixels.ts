/**
 * People and cars as the watcher's machine knows them: a pin each, a square on a thin line that stands where they are, and behind it the way they came.
 * The feed is slow: positions are read a few times a second and only in whole steps, so everything hops.
 */
import * as THREE from 'three';
import {lineGeometry} from '../scene/city.ts';
import {PACE} from '../mission/timeline.ts';
import {common} from '../scene/shaders.ts';
import {fromGlsl} from './transfer.ts';

/** Readings per second; four frames of film each, so that no reading falls inside a frame. */
const RATE = 7.5 / PACE;
export const reading = (T: number) => Math.floor(T * RATE + 1e-3) / RATE;
/** Metres in whole steps. */
export const hop = (s: number, step: number) => (Math.floor(s / step) + 0.5) * step;
/** Length of one hop: people, cars, trains. */
export const HOP = {walk: 0.8, car: 5, train: 8};

/** Height of the head of a pin over the ground at p: its metres, but never less than some pixels of the screen. */
const pinGlsl = `float pin(vec3 p, float metres){ float w = (projectionMatrix*viewMatrix*vec4(p,1.0)).w; return max(metres, uPx*13.0*max(w,0.1)/(projectionMatrix[1][1]*uRes.y*0.5)); }\n`;
/** aP = metres across, brightness, orange (0..1); aH = height of the pin. A square never gets smaller than a few pixels of the screen. */
export const pixelVert = common + fromGlsl + /* glsl */ `
attribute vec3 aP; attribute float aH; uniform vec2 uRes, uPass; uniform float uPx, uTown, uTick; varying vec3 vC;
${pinGlsl}void main(){
  float far = fromHere(position.xz), wait = step(uPass.y,far);
  vec3 p = position+wait*(vec3(cellHash(position.xz*0.01+uTick),0.5,cellHash(position.zx*0.01-uTick))-0.5)*vec3(5.0,3.0,5.0); p.y += pin(position,aH);
  vec4 c = projectionMatrix*viewMatrix*vec4(p,1.0); float want = aP.x*projectionMatrix[1][1]*uRes.y*0.5/max(c.w,0.1), s = max(want, uPx*2.6);
  vC = mix(vec3(0.72,0.86,1.0), vec3(1.0,0.30,0.05)*2.0, aP.z)*aP.y*clamp(want/s,0.30,1.0)*mix(0.35,1.0,fogOf(position))*uTown*step(far,uPass.x);
  vC = mix(vC, vC.r*vec3(1.5,0.5,0.15), wait*step(0.7,cellHash(position.zx*0.02+uTick)));
  gl_PointSize = floor(s+0.5); c.z -= 0.0002*c.w; gl_Position = aP.y<=0.0 || c.w<0.6 || far>uPass.x ? vec4(2.0,2.0,2.0,1.0) : c;
}`;
/** In the pass for the bloom (uEmit) only the orange ones shine; the pale ones glow a little. */
export const pixelFrag = 'precision highp float; uniform float uEmit; varying vec3 vC; void main(){ gl_FragColor = vec4(vC*(1.0-0.97*uEmit*step(vC.r,vC.b)), 1.0); }';
/** aM = age at both ends (0 = now, 1 = gone), aK = brightness, orange. */
const trailVert = common + fromGlsl + /* glsl */ `
attribute vec3 aA, aB; attribute vec2 aM, aK; uniform vec2 uRes, uPass; uniform float uPx, uTown, uWidth; varying vec3 vC;
void main(){
  vec4 ca = projectionMatrix*viewMatrix*vec4(aA,1.0), cb = projectionMatrix*viewMatrix*vec4(aB,1.0); float n = 0.6, a = aM.x, b = aM.y, far = fromHere(aA.xz);
  if(aK.x<=0.0 || far>uPass.y || (ca.w<n && cb.w<n)){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  if(ca.w<n){ float t=(n-ca.w)/(cb.w-ca.w); ca=mix(ca,cb,t); a=mix(a,b,t); } if(cb.w<n){ float t=(n-cb.w)/(ca.w-cb.w); cb=mix(cb,ca,t); b=mix(b,a,t); }
  vec2 e = (cb.xy/cb.w-ca.xy/ca.w)*uRes; float l = length(e); e = l>1e-4 ? e/l : vec2(1.0,0.0);
  vec4 c = mix(ca,cb,position.x); c.xy += vec2(-e.y,e.x)*position.y*uPx*uWidth/uRes*2.0*c.w; c.z -= 0.0002*c.w;
  float k = 1.0-mix(a,b,position.x); vC = mix(vec3(0.50,0.70,1.0), vec3(1.0,0.28,0.05)*1.6, aK.y)*aK.x*(0.12+0.88*k)*k*mix(0.25,1.0,fogOf(mix(aA,aB,position.x)))*uTown; gl_Position = c;
}`;
/** The line under the square: aA = the place, aM = height of the pin, brightness; aK as above. */
const stemVert = common + fromGlsl + /* glsl */ `
attribute vec3 aA; attribute vec2 aM, aK; uniform vec2 uRes, uPass; uniform float uPx, uTown; varying vec3 vC;
${pinGlsl}void main(){
  float far = fromHere(aA.xz); vec4 c = projectionMatrix*viewMatrix*vec4(aA+vec3(0.0,pin(aA,aM.x)*position.x,0.0),1.0);
  if(aM.y<=0.0 || far>uPass.y || c.w<0.6){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  c.x += position.y*uPx*0.7/uRes.x*2.0*c.w; c.z -= 0.0002*c.w; vC = mix(vec3(0.62,0.80,1.0), vec3(1.0,0.28,0.05)*1.8, aK.y)*aM.y*(0.35+0.45*position.x)*mix(0.3,1.0,fogOf(aA))*uTown; gl_Position = c;
}`;
type Mat = (vs: string, fs: string, own: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial;
const GLOW: THREE.ShaderMaterialParameters = {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide};

/** `n` squares with `parts` pieces of line behind each. `width` = half the width of the lines on the screen. */
export class Pixels {
	readonly dots: THREE.Points; readonly lines: THREE.Mesh; readonly stems: THREE.Mesh;
	private p; private q; private a; private b; private m; private k; private parts: number; private h; private foot; private stem; private tint;
	constructor(n: number, parts: number, mat: Mat, width: number) {
		this.parts = parts; const g = new THREE.BufferGeometry(), F = (c: number, s: number) => new Float32Array(c * s);
		this.p = new THREE.BufferAttribute(F(n, 3), 3); this.q = new THREE.BufferAttribute(F(n, 3), 3); g.setAttribute('position', this.p); g.setAttribute('aP', this.q); this.h = new THREE.BufferAttribute(F(n, 1), 1); g.setAttribute('aH', this.h);
		const s = lineGeometry(F(n, 3), F(n, 3), F(n, 2)); this.foot = s.getAttribute('aA') as THREE.BufferAttribute; this.stem = s.getAttribute('aM') as THREE.BufferAttribute; this.tint = new THREE.InstancedBufferAttribute(F(n, 2), 2); s.setAttribute('aK', this.tint); this.stems = new THREE.Mesh(s, mat(stemVert, pixelFrag, {}, GLOW));
		const l = lineGeometry(F(n * parts, 3), F(n * parts, 3), F(n * parts, 2)), of = (k: string) => l.getAttribute(k) as THREE.BufferAttribute;
		this.a = of('aA'); this.b = of('aB'); this.m = of('aM'); this.k = new THREE.InstancedBufferAttribute(F(n * parts, 2), 2); l.setAttribute('aK', this.k);
		this.dots = new THREE.Points(g, mat(pixelVert, pixelFrag, {}, GLOW)); this.lines = new THREE.Mesh(l, mat(trailVert, pixelFrag, {uWidth: {value: width}}, GLOW));
	}
	/** The pin `i`, `high` metres, standing on (x, y, z). */
	dot(i: number, x: number, y: number, z: number, high: number, size: number, lum: number, hot = 0) { this.p.setXYZ(i, x, y, z); this.h.setX(i, high); this.q.setXYZ(i, size, lum, hot); this.foot.setXYZ(i, x, y, z); this.stem.setXY(i, high, lum); this.tint.setXY(i, 0, hot); }
	/** Its line: `at(j)` = the way at the j-th of parts + 1 points, from now backwards. */
	trail(i: number, lum: number, hot: number, at: (j: number) => readonly [number, number, number]) {
		const n = this.parts; let u = lum > 0 ? at(0) : ([0, 0, 0] as const);
		for (let j = 0; j < n; j++) { const o = i * n + j, v = lum > 0 ? at(j + 1) : u; this.a.setXYZ(o, u[0], u[1], u[2]); this.b.setXYZ(o, v[0], v[1], v[2]); this.m.setXY(o, j / n, (j + 1) / n); this.k.setXY(o, lum, hot); u = v; }
	}
	done() { for (const x of [this.p, this.q, this.a, this.b, this.m, this.k, this.h, this.foot, this.stem, this.tint]) x.needsUpdate = true; }
}
