/**
 * The buildings do not stand quite still: now and then a pulse of noise runs through them and they jump out of place, white as they are
 * (orange belongs to the scans). The jump is so many metres in the town, not pixels on the screen: large in front, small far away.
 */
import {M} from '../mission/timeline.ts';
import {mulberry} from '../scene/city.ts';
import {FLASHES} from './photo.ts';

export type Pulse = {at: number; len: number; k: number; seed: number};
/** Irregular: single ones, and now and then two close together. None while the town is put together or the photograph shows. */
export const PULSES: Pulse[] = (() => {
	const r = mulberry(77), list: Pulse[] = [];
	for (let t = M.done + 0.12, n = 0; t < M.rise + 0.9; n++) {
		const len = 0.13 + 0.17 * r(), k = 0.45 + 0.55 * r();
		if (!FLASHES.some((f) => t + len > f - 0.05 && t < f + 0.35)) list.push({at: t, len, k, seed: n + 1});
		t += len + (r() < 0.35 ? 0.05 + 0.08 * r() : 0.28 + 0.75 * r());
	}
	return list;
})();
/** x = metres, y = seconds since it began, z = its number, w = its length; between two of them only a tremble is left. */
export const pulseAt = (T: number, away: number): [number, number, number, number] => {
	const p = PULSES.find((q) => T >= q.at && T < q.at + q.len), m = 0.024 * away;
	return p ? [m * p.k, T - p.at, p.seed, p.len] : [m, -1, 0, 1];
};
/** d = number of the building, y = height over its foot; returns how far it is out of place (x, z) and how strongly the pulse is in it. */
export const pulseGlsl = /* glsl */ `
uniform vec4 uPulse; uniform float uGhost;
vec3 jolt(float d, float y, float tick){
  float id = fract(d*7.137)*97.0+floor(d*0.31), k = 0.0;
  if(uPulse.y>=0.0){ float wait = cellHash(vec2(id,uPulse.z+11.0))*0.35*uPulse.w, a = uPulse.y-wait; k = step(cellHash(vec2(id,uPulse.z)),0.70)*step(0.0,a)*(1.0-0.65*a/uPulse.w); }
  float rest = 0.035*step(0.80,cellHash(vec2(id,tick+7.0)));
  vec2 o = vec2(cellHash(vec2(id+1.7,tick)),cellHash(vec2(tick+3.1,id)))-0.5; o += 0.35*sign(o);
  float s = max(k,rest)*mix(0.45,1.0,step(1.0,y))*mix(1.0,-1.5,uGhost);
  return vec3(o*s*uPulse.x,k);
}
// the same slices for the faces and the edges: thick or thin, others at every reading; metres as well
float sliceOf(float d, float y, float tick){ float h = max(uPulse.x*(0.10+0.42*cellHash(vec2(d,tick))),0.02); return cellHash(vec2(floor(y/h),d+tick*3.3)); }
`;
