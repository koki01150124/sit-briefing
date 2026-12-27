/**
 * For a few frames the real Shibuya shows through the model: photographs on the same walls, roofs and streets, breaking in and
 * out in blocks of noise. Buildings near the crossing: PLATEAU with its photographs; everything else: the aerial picture from
 * straight above (scripts/build-photo.ts).
 */
import * as THREE from 'three';
import {M} from '../mission/timeline.ts';
import {FPS} from '../timeline.ts';
import {common} from '../scene/shaders.ts';
import {LAT, LON} from './geo.ts';

/** `v` corners, `tex` = picture of each part; `covered` = numbers of our buildings that have a photographed one in their place. */
export type Photo = {mesh: {groups: {v: number; tex: string}[]; covered: number[]}; data: ArrayBuffer; pics: Record<string, THREE.Texture>};

/** The town as it stands, the crossing before the verdict, his way to the station. */
export const FLASHES = [M.done + 0.2, M.absent - 0.4, M.follow + 1];
/** Share of the picture that is real, frame by frame. */
const SHARE = [0.3, 0.8, 1, 1, 1, 0.82, 0.45, 0.22, 0.08];
export const photoAt = (T: number) => {
	const f = Math.floor(T * FPS + 1e-3), at = FLASHES.find((a) => { const i = f - Math.round(a * FPS); return i >= 0 && i < SHARE.length; });
	if (at === undefined) return {share: 0, tick: 0, glitch: 0};
	const i = f - Math.round(at * FPS), share = SHARE[i]; return {share, tick: f % 89, glitch: share < 1 ? 0.16 : 0.05};
};

/** Metres of our frame -> place in a square sheet of map tiles. */
const place = (z: number, x0: number, y0: number, n: number) => {
	const k = 2 ** z, MX = 111320 * Math.cos((LAT * Math.PI) / 180), Y = (la: number) => ((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2) * k, a = Y(LAT), b = Y(LAT - 1000 / 110940);
	return `vec2((${(((LON + 180) / 360) * k - x0).toFixed(6)}+p.x*${(k / 360 / MX).toFixed(9)})/${n}.0, 1.0-(${(a - y0).toFixed(6)}+p.y*${((b - a) / 1000).toFixed(9)})/${n}.0)`;
};
export const realGlsl = /* glsl */ `
uniform vec3 uReal; uniform float uPx; uniform sampler2D tWide, tNear;
// 1 where the picture is real just now: large blocks and small ones together
float real(){ if(uReal.x<=0.0) return 0.0; vec2 b = floor(gl_FragCoord.xy/(uPx*vec2(30.0,10.0))); float v = 0.62*cellHash(floor(b/vec2(5.0,6.0))+uReal.y*3.1)+0.38*cellHash(b+uReal.y*7.7); return step(v,uReal.x); }
vec3 above(vec2 p){ vec2 a = ${place(17, 116394, 51617, 12)}, b = ${place(18, 232795, 103242, 8)}; return b.x>0.01&&b.y>0.01&&b.x<0.99&&b.y<0.99 ? texture2D(tNear,b).rgb : texture2D(tWide,a).rgb; }
// from the picture to light, with the grain and the dropped lines of a bad signal
vec3 seen(vec3 c){
  vec2 q = floor(gl_FragCoord.xy/(uPx*2.0)); c = pow(c,vec3(2.0)); c = mix(vec3(dot(c,vec3(0.3,0.59,0.11))),c,1.15)*0.95;
  float n = cellHash(q+uReal.y*13.0), line = step(0.93,cellHash(vec2(floor(gl_FragCoord.y/(uPx*3.0)),uReal.y))); return c*(0.72+0.56*n)*(1.0-0.5*line);
}
`;
export const photoVert = common + /* glsl */ `attribute vec4 aP; attribute vec2 aUv; uniform float uRelief; varying vec2 vU; varying vec3 vP; void main(){ vec3 p = aP.xyz/40.0; p.y += aP.w/40.0*uRelief; vU = aUv; vP = p; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`;
export const photoFrag = common + realGlsl + /* glsl */ `uniform sampler2D tA; uniform float uTown; varying vec2 vU; varying vec3 vP; void main(){ if(real()<0.5) discard; gl_FragColor = vec4(seen(texture2D(tA,vU).rgb)*(1.0-uEmit)*uTown,1.0); }`;
export const groundFrag = common + realGlsl + /* glsl */ `uniform float uTown; varying vec3 vP; void main(){ if(real()<0.5 || length(vP.xz)>1500.0) discard; gl_FragColor = vec4(seen(above(vP.xz))*mix(0.5,1.0,smoothstep(30.0,220.0,length(vP-uCam)))*(1.0-uEmit)*uTown,1.0); }`;

export const photoParts = (p: Photo) => {
	let at = 0;
	return p.mesh.groups.map(({v, tex}) => {
		const g = new THREE.BufferGeometry(); g.setAttribute('aP', new THREE.BufferAttribute(new Int16Array(p.data, at, v * 4), 4)); at += v * 8;
		g.setAttribute('aUv', new THREE.BufferAttribute(new Uint16Array(p.data, at, v * 2), 2, true)); at += v * 4; g.setDrawRange(0, v); return {g, tex: p.pics[tex]};
	});
};
export const photoFiles = (m: Photo['mesh']) => ['wide.jpg', 'near.jpg', ...m.groups.map((g) => g.tex)];
