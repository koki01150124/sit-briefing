/**
 * Digital zoom of the long film: the picture does not glide closer, it jumps, one step per beat. Right after a jump the
 * detail is not there yet (blocks, noise, a bent lens); a scan line runs down the frame and leaves the clear picture behind.
 */
import {clamp01, lerp, ramp} from '../timeline.ts';
import {M} from './timeline.ts';

/** Down to the crossing in two steps, and onto the one found in the record. */
export const DOWN = [M.cross, M.cross + 0.5], FIND = [M.hit, M.hit + 0.25];
/** Out again, over his way to the station. */
export const OUT = [M.follow];
/** On the map of the railways while the way is searched. */
export const MAP = [M.search + 0.35, M.search + 0.75, M.found];
/** The lens closing on Building 1 with the beeps of the lock, then the look down into it. */
export const LENS = [M.acquire + 0.25, M.acquire + 0.5, M.target], LOOK = [M.xray, M.xray + 0.25];
/** From the map of the town down to the station; the last one lands on the platform. */
export const INTO = [M.dive, M.dive + 0.5, M.dive + 0.95, M.dive + 1.35, M.station];
export const STEPS = [...DOWN, ...FIND, ...OUT, ...MAP, ...INTO, ...LENS, ...LOOK].sort((a, b) => a - b);

/** More of them, on another way to Tsujido (approach/transit.ts). */
export const jumps: number[] & {clear?: number} = [];
/** The same between the station and the campus (walk.ts); cleared sooner. */
export const hops: number[] = [];
/** And into Building 1 (campus.ts). */
export const drops: number[] = [];
const HOP = 0.15, E = 1e-6;
/** The next moment at which the picture may jump: the shutter closes before it. */
const CUTS = [...Object.values(M).flat(), ...STEPS].sort((a, b) => a - b);
export const nextCut = (T: number) => Math.min(CUTS.find((c) => c > T + E) ?? Infinity, jumps.find((c) => c > T + E) ?? Infinity, hops.find((c) => c > T + E) ?? Infinity, drops.find((c) => c > T + E) ?? Infinity);
/** How many of the jumps have been made. */
export const taken = (T: number, list: number[]) => list.filter((s) => T >= s - E).length;
/** Seconds from the jump until the line is at the foot of the frame. */
export const HOLD = 0.06, CLEAR = 0.3;
/** What the final pass needs: how far down the line is (0..1), how strong the noise is, a number that changes every second frame. */
export const zoomState = (T: number, frame: number) => {
	const last = (l: number[]) => l.findLast((s) => T >= s - E) ?? -1, at = Math.max(last(STEPS), last(jumps), last(hops), last(drops)), age = at < 0 ? 9 : T - at;
	const clear = Math.max(last(hops), last(drops)) === at && at >= 0 ? HOP : last(jumps) >= last(STEPS) ? jumps.clear ?? CLEAR : CLEAR;
	return {line: ramp(age, HOLD * clear / CLEAR, clear), on: age < clear ? 1 : 0, tick: Math.floor(frame / 2) % 97, bend: 0.5 * clamp01(1 - age / 0.1)};
};

/** Final pass of the long film with the step in it. uStep = line, on, tick. */
export const patchZoom = (f: string) => {
	const put = (s: string, a: string, b: string) => { if (!s.includes(a)) throw new Error(`final pass: "${a}" not found`); return s.replace(a, b); };
	let s = put(f, 'uniform float uSeed,', 'uniform vec3 uStep; uniform float uSeed,');
	s = put(s, '  // cut glitch', `  float raw = uStep.y*step(u.y, 1.0-uStep.x); vec2 res = gl_FragCoord.xy/vUv, bl = vec2(1.0);
  if(raw>0.5){ // not read in yet: coarse blocks, some rows out of place
    float size = mix(13.0, 5.0, uStep.x); bl = vec2(size*1.5, size); vec2 id = floor(u*res/bl);
    u = (id+0.5)*bl/res; u.x += (h(vec2(id.y, uStep.z))-0.5)*0.04*step(0.90, h(vec2(uStep.z+3.0, id.y))); c = u-0.5;
  }
  // cut glitch`);
	s = put(s, '  vec3 lin = col;', `  if(raw>0.5){
    vec2 q = floor(vUv*res/bl); vec2 e = bl/res*0.25;
    col = (g(u)+g(u+e)+g(u-e)+g(u+vec2(e.x,-e.y))+g(u+vec2(-e.x,e.y)))*0.25;       // one colour per block, thin lines survive
    col *= mix(1.0, 0.45, step(h(floor(q/vec2(4.0,2.0))+uStep.z*5.3), 0.12));
    float n = h(floor(gl_FragCoord.xy/vec2(3.0,2.0))+uStep.z*11.0);
    col = col*(0.86+0.28*n) + vec3(0.62,0.78,1.0)*(0.002+0.009*n*n*n) + vec3(0.62,0.78,1.0)*0.07*step(0.994, h(q*1.3+uStep.z*2.1));
  }
  if(uStep.y>0.5){ float d = vUv.y-(1.0-uStep.x); // the line, and what it has just written still glowing
    col += vec3(1.0,0.42,0.16)*(1.1*exp(-abs(d)*res.y/2.2) + 0.10*exp(-max(d,0.0)*22.0)*step(0.0,d))*step(0.001,uStep.x)*(1.0-step(0.999,uStep.x)); }
  vec3 lin = col;`);
	return s;
};
/** Value that goes from a to b in equal jumps. */
export const stepped = (T: number, list: number[], a: number, b: number) => lerp(a, b, taken(T, list) / list.length);
