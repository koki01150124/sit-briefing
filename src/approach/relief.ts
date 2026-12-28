/** The lie of the land round Shibuya: contour lines laid one over the other, the town standing on them. Heights are drawn larger than they are. */
import * as THREE from 'three';
import {M} from '../mission/timeline.ts';
import {lerp, ramp, smooth, smoother} from '../timeline.ts';
import {lineGeometry} from '../scene/city.ts';
import {common} from '../scene/shaders.ts';
import {fromGlsl} from './transfer.ts';

/** scripts/build-relief.ts: `base` = metres over the sea at the crossing, `grid` = n x n heights over it, `levels` = lines of equal height. */
export type Relief = {base: number; every: number; span: number; n: number; grid: number[]; levels: {h: number; p: number[][]}[]};
export const heightOf = (r: Relief) => (x: number, z: number) => {
	const k = (r.n - 1) / r.span, u = Math.min(r.n - 1.001, Math.max(0, (x + r.span / 2) * k)), v = Math.min(r.n - 1.001, Math.max(0, (z + r.span / 2) * k)), i = Math.floor(u), j = Math.floor(v), g = (a: number, b: number) => r.grid[b * r.n + a];
	return lerp(lerp(g(i, j), g(i + 1, j), u - i), lerp(g(i, j + 1), g(i + 1, j + 1), u - i), v - j);
};
/** How many times its height the land is drawn: it opens out of the flat map, and lies flat again on the crossing, behind the noise of the jump down. */
export const reliefAt = (T: number) => (T >= M.cross ? 0 : lerp(8.5, 4, smooth(ramp(T, M.frames, M.done))) * smoother(ramp(T, M.streets - 0.1, M.streets + 0.42)));

/** Put in front of a vertex shader that lies on the land. */
export const liftGlsl = /* glsl */ `
uniform sampler2D tRelief; uniform float uRelief, uSpan;
float land(vec2 p){ return (texture2D(tRelief, p/uSpan+0.5).r+0.35)*uRelief; }
`;
export const reliefUniforms = (r: Relief) => {
	const h = new Uint16Array(r.grid.length); r.grid.forEach((v, i) => { h[i] = THREE.DataUtils.toHalfFloat(v); });
	const t = new THREE.DataTexture(h, r.n, r.n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
	return {tRelief: {value: t}, uRelief: {value: 0}, uSpan: {value: r.span}, uLand: {value: new THREE.Vector2(-1, 1)}};
};
/** Line geometry (aM.x = 1 on every fifth line, aM.y = share of the height) and the edges of the layers under it. */
export const contours = (r: Relief) => {
	const a: number[] = [], b: number[] = [], m: number[] = [], wall: number[] = [], edge: number[] = [], lo = r.levels[0].h, all = r.levels[r.levels.length - 1].h - lo;
	for (const l of r.levels) {
		const y = l.h - r.base, bold = l.h % (r.every * 5) === 0 ? 1 : 0, k = (l.h - lo) / all;
		for (const p of l.p) for (let i = 2; i < p.length; i += 2) {
			const [x0, z0, x1, z1] = [p[i - 2], p[i - 1], p[i], p[i + 1]]; a.push(x0, y, z0); b.push(x1, y, z1); m.push(bold, k);
			const u = y - r.every; wall.push(x0, y, z0, x1, y, z1, x1, u, z1, x0, y, z0, x1, u, z1, x0, u, z0); edge.push(1, k, 1, k, 0, k, 1, k, 0, k, 0, k);
		}
	}
	const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wall), 3)); w.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(edge), 2));
	// one sheet for each level, cut out along its line
	const q = r.span / 2, sheets = new THREE.InstancedBufferGeometry(); sheets.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-q, 0, -q, -q, 0, q, q, 0, q, q, 0, -q]), 3)); sheets.setIndex([0, 1, 2, 0, 2, 3]);
	sheets.setAttribute('aL', new THREE.InstancedBufferAttribute(new Float32Array(r.levels.flatMap((l) => [l.h - r.base, (l.h - lo) / all])), 2)); sheets.instanceCount = r.levels.length;
	return {sheets, lines: lineGeometry(new Float32Array(a), new Float32Array(b), new Float32Array(m)), walls: w};
};
/** uLand = radius that is drawn, strength. The layers come one after the other, from the bottom of the valley up. */
const show = common + fromGlsl + /* glsl */ `
uniform vec2 uLand; uniform float uTown;
float seen(vec3 p, float k){ float r = length(p.xz); return step(fromHere(p.xz)+0.6*abs(p.y), uLand.x-k*420.0)*(1.0-smoothstep(1500.0,2250.0,r))*uTown*uLand.y; }
float fresh(vec3 p, float k){ float d = uLand.x-k*420.0-fromHere(p.xz)-0.6*abs(p.y); return exp(-max(d,0.0)/90.0)*step(uLand.x,1e5); }
`;
export const contourVert = common + /* glsl */ `
attribute vec3 aA, aB; attribute vec2 aM; uniform vec2 uRes; uniform float uPx, uRelief; varying vec3 vP; varying float vS, vW, vK, vB;
void main(){
  vec3 a = aA, b = aB; a.y *= uRelief; b.y *= uRelief; vec4 ca = projectionMatrix*viewMatrix*vec4(a,1.0), cb = projectionMatrix*viewMatrix*vec4(b,1.0); float n = 1.0;
  if(ca.w<n && cb.w<n){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  if(ca.w<n){ float t=(n-ca.w)/(cb.w-ca.w); ca=mix(ca,cb,t); a=mix(a,b,t); }
  if(cb.w<n){ float t=(n-cb.w)/(ca.w-cb.w); cb=mix(cb,ca,t); b=mix(b,a,t); }
  vec2 e = (cb.xy/cb.w-ca.xy/ca.w)*uRes; float l = length(e); e = l>1e-4 ? e/l : vec2(1.0,0.0);
  vec4 c = mix(ca,cb,position.x); c.z -= 0.0004*c.w; vP = mix(a,b,position.x); vB = aM.x; vK = aM.y;
  float w = uPx*(0.62+0.55*aM.x), ow = w+uPx*0.5; c.xy += (vec2(-e.y,e.x)*position.y*ow + e*(position.x*2.0-1.0)*uPx*0.3)/uRes*2.0*c.w; vS = position.y*ow; vW = w; gl_Position = c;
}`;
export const contourFrag = show + /* glsl */ `
uniform float uPx; varying vec3 vP; varying float vS, vW, vK, vB;
void main(){
  float a = (1.0-smoothstep(vW-uPx*0.5, vW+uPx*0.5, abs(vS)))*seen(vP,vK); if(a<=0.0) discard;
  gl_FragColor = vec4((LINE*(0.17+0.20*vK+0.30*vB) + HOT*fresh(vP,vK)*1.3)*a*mix(0.12,1.0,fogOf(vP)), 1.0);
}`;
export const wallVert = common + /* glsl */ `attribute vec2 aE; uniform float uRelief; varying vec3 vP; varying vec2 vE; void main(){ vec3 p = position; p.y *= uRelief; vP = p; vE = aE; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`;
export const wallFrag = show + /* glsl */ `varying vec3 vP; varying vec2 vE;
void main(){ float on = seen(vP,vE.y); if(on<=0.0) discard; gl_FragColor = vec4((LINE*mix(0.004,0.020,vE.x)*(0.5+vE.y) + HOT*fresh(vP,vE.y)*0.10)*on*mix(0.12,1.0,fogOf(vP)), 1.0); }`;
/** The sheets: each dark, the higher the lighter, in the shade of the next one. */
export const sheetVert = common + /* glsl */ `attribute vec2 aL; uniform float uRelief; varying vec3 vP; varying vec2 vL; void main(){ vec3 p = position; p.y = aL.x*uRelief; vP = p; vL = aL; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`;
export const sheetFrag = show + liftGlsl + /* glsl */ `uniform float uEvery; varying vec3 vP; varying vec2 vL;
float h(vec2 p){ return texture2D(tRelief, p/uSpan+0.5).r-vL.x; }
void main(){
  float on = seen(vP,vL.y); if(h(vP.xz)<0.0 || on<=0.0) discard;
  float s = 0.0; for(int i=1;i<=6;i++) s += smoothstep(-0.10,0.10,h(vP.xz+vec2(-0.80,-0.60)*float(i)*uEvery*uRelief*0.34)-uEvery);
  gl_FragColor = vec4(LINE*(0.0045+0.020*vL.y)*mix(1.0,0.22,s/6.0)*on*mix(0.12,1.0,fogOf(vP)), 1.0);
}`;
