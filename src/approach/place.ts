/**
 * The way in which Shibuya comes about (`build` = 'place'): there is nothing at first, not even the picture of the ground; then part after part is put
 * down, each from a little above, and lies still: a piece of track, a passage of the station, a layer of the land, a piece of road, a lamp, a building. Near ones first, a little out of order.
 * No scan runs over it, so nothing is orange; a part shines white for a moment as it lands. The shaders are those of the scan ('scan'); they get this in front.
 */
import * as THREE from 'three';
import {M} from '../mission/timeline.ts';
import {FROM} from './transfer.ts';

export type Build = 'scan' | 'place';
let build: Build = 'place';
export const setBuild = (b: Build) => { build = b; };
/** Clock of M: first part, time over which they come (seconds), height from which they fall (metres). */
export const LAY = {
	rails: [M.logoOut + 0.07, 0.5, 26], hall: [M.logoOut + 0.25, 0.45, 26], land: [M.city - 0.4, 0.4, 0], roads: [M.city - 0.35, 0.6, 26], things: [M.city - 0.1, 0.65, 26], blocks: [M.city - 0.1, 0.95, 70],
} as const;
export type Part = keyof typeof LAY;
/** People and cars, once the buildings have come. */
export const ALIVE = M.done - 0.25;
/** Until then something may still be on its way down. */
const OVER = M.done + 0.35;
export const placing = (T: number) => build === 'place' && T < OVER;
/** x = first part, y = time over which they come, z = now (-1: all is there), w = height of the fall. */
export const layAt = (part: Part, T: number, v: THREE.Vector4) => { const [at, len, high] = LAY[part]; return v.set(at, len, placing(T) ? T : -1, high); };

/** Metres from the lower edge of the picture to the horizon; the farther away, the more parts at a time, so that on the picture they come evenly. */
const NEAR = 250, EDGE = 3000, FALL = 0.13;
const HEAD = /* glsl */ `uniform vec4 uLay; varying float vAge;
float laid(vec2 at){
  if(uLay.z<0.0){ vAge = 9.0; return 0.0; }
  float h = fract(sin(dot(at,vec2(12.9898,78.233)))*43758.5453), k = pow(clamp((length(at-vec2(${FROM[0].toFixed(1)},${FROM[1].toFixed(1)}))-${NEAR.toFixed(1)})/${(EDGE - NEAR).toFixed(1)},0.0,1.0),0.42);
  vAge = uLay.z-uLay.x-uLay.y*clamp(k*0.9+0.16*(h-0.35),0.0,1.0); float u = clamp(1.0-vAge/${FALL},0.0,1.0); return uLay.w*u*u;
}
`;
const GONE = 'if(vAge<0.0){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }';
const put = (s: string, from: string, to: string) => { if (!s.includes(from)) throw new Error(`place.ts: shader without "${from}"`); return s.replace(from, to); };
const head = (vs: string, own = 'attribute vec2 aAt; ') => put(vs, 'void main(){', `${own}${HEAD}void main(){`);
/** What lies on the land, faces of buildings, their edges, lines and faces of the stations. */
export const laidFlat = (vs: string) => put(head(vs), 'gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0)', `vP.y += laid(aAt); ${GONE} gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0)`);
export const laidBlock = (vs: string) => put(head(vs), 'p.y += vLift;', `vLift += laid(aAt); ${GONE} p.y += vLift;`);
export const laidEdge = (vs: string) => put(head(vs), 'b.y += aLiftB*uRelief;', `b.y += aLiftB*uRelief; { float fall = laid(aAt); ${GONE} a.y += fall; b.y += fall; }`);
export const laidHall = (vs: string) => put(head(vs, ''), 'pb = aB+vec3(0.0,land(aB.xz),0.0);', `pb = aB+vec3(0.0,land(aB.xz),0.0); { float fall = laid(floor(aA.xz/30.0)*30.0); ${GONE} pa.y += fall; pb.y += fall; }`);
/** White for a moment as it lands. */
export const landing = (fs: string, before: string, k = 3) => put(put(fs, 'void main(){', 'varying float vAge; void main(){'), before, `c *= 1.0+${k.toFixed(1)}*exp(-max(vAge-${FALL * 0.6},0.0)*14.0); ${before}`);
/** The layers of the land are put down one by one, from the bottom of the valley up, each from here to the horizon. */
export const laidLand = (fs: string) => put(put(put(fs, 'float seen(vec3 p, float k){', 'uniform vec4 uLay; float seen(vec3 p, float k){ if(uLay.z>=0.0) return step(uLay.x+uLay.y*(0.55*k+0.45*min(fromHere(p.xz)/2600.0,1.0)),uLay.z)*(1.0-smoothstep(1500.0,2250.0,length(p.xz)))*uTown*uLand.y;'), 'float fresh(vec3 p, float k){', 'float fresh(vec3 p, float k){ if(uLay.z>=0.0) return 0.0;'), 'void main(){', 'void main(){');

/** Says for every corner to which part it belongs (aAt = a place on it): a whole building, told by its number, or what lies in one cell of the ground. */
export const parts = (g: THREE.BufferGeometry, by: 'number' | number) => {
	const lines = g.getAttribute('aA') !== undefined, p = (lines ? g.getAttribute('aA') : g.getAttribute('position')).array, q = lines ? g.getAttribute('aB').array : p, n = p.length / 3, o = new Float32Array(n * 2);
	if (by === 'number') { const id = (lines ? g.getAttribute('aM') : g.getAttribute('aDist')).array, w = lines ? 2 : 1; for (let i = 0, a = 0; i < n; i++) { if (id[i * w] !== id[a * w]) a = i; o[i * 2] = p[a * 3]; o[i * 2 + 1] = p[a * 3 + 2]; } }
	else for (let i = 0, k = lines ? 1 : 3; i < n; i += k) {
		// a triangle stays whole
		const x = lines ? (p[i * 3] + q[i * 3]) / 2 : (p[i * 3] + p[i * 3 + 3] + p[i * 3 + 6]) / 3, z = lines ? (p[i * 3 + 2] + q[i * 3 + 2]) / 2 : (p[i * 3 + 2] + p[i * 3 + 5] + p[i * 3 + 8]) / 3;
		for (let j = 0; j < k; j++) { o[(i + j) * 2] = Math.floor(x / by) * by; o[(i + j) * 2 + 1] = Math.floor(z / by) * by; }
	}
	g.setAttribute('aAt', lines ? new THREE.InstancedBufferAttribute(o, 2) : new THREE.BufferAttribute(o, 2)); return g;
};
