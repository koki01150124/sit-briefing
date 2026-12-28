/**
 * Sideways tears: for a few frames strips of the whole picture, HUD and subtitles included, slip to the left or right and
 * a streak runs across. On every cut, and between them a light one now and then, on the grid of the music.
 */
import {mulberry} from '../scene/city.ts';
import {FPS} from '../timeline.ts';
import {oneTake} from './campus.ts';
import {M} from './timeline.ts';
import {STEPS} from './zoom.ts';

/** `k` 1 = heavy, less = light; `dir` = the way it runs. */
export type Tear = {at: number; k: number; dir: 1 | -1; seed: number};
const CUTS = [M.past, M.rise, M.title, M.map, M.station, M.board, M.end], LAST = M.card + 0.75;
export const TEARS: Tear[] = (() => {
	const rnd = mulberry(412), list: Tear[] = CUTS.map((at, i) => ({at, k: 1, dir: i % 2 ? -1 : 1, seed: 900 + i}));
	// the digital zoom brings its own noise: none on top of it
	const free = (t: number) => !STEPS.some((s) => t > s - 0.2 && t < s + 0.4) && !CUTS.some((c) => Math.abs(t - c) < 0.7) && !(t > M.city - 0.2 && t < M.done + 0.3) && !(t > M.locked - 1.1 && t < M.locked + 0.5); // and none while the film holds its breath
	let n = 0;
	for (let t = 1.25; t < LAST; t += 6 + 0.5 * Math.floor(rnd() * 9)) {
		if (!free(t)) { t -= 5.5; continue; }
		list.push({at: t, k: 0.3 + 0.2 * rnd(), dir: rnd() < 0.5 ? -1 : 1, seed: n++});
	}
	return list.sort((a, b) => a.at - b.at);
})();

export type Strip = {y: number; h: number; dx: number; fringe: number};
export type Streak = {y: number; h: number; x: number; w: number};
const LEFT = [1, 0.85, 0.5, 0.22, 0.1];
/** Strips and streaks of this frame, or nothing. */
export const tearAt = (frame: number): {strips: Strip[]; streaks: Streak[]} | null => {
	const q = TEARS.find((x) => { if (oneTake(x.at)) return false; const i = frame - Math.ceil(x.at * FPS - 1e-6); return i >= 0 && i < (x.k > 0.6 ? 5 : 4); });
	if (!q) return null;
	const i = frame - Math.ceil(q.at * FPS - 1e-6), big = q.k > 0.6;
	// strips hold for two frames, then others tear; the slip dies away
	const r = mulberry(q.seed * 131 + Math.floor(i / 2) * 17 + 5), s = mulberry(q.seed * 57 + 3), strips: Strip[] = [], streaks: Streak[] = [];
	for (let j = 0, n = big ? 6 : 3; j < n; j++) {
		const wide = big ? j < 3 : j < 1, h = Math.round(wide ? 50 + r() * (big ? 130 : 50) : 3 + r() * 22), y = Math.round(r() * (1080 - h));
		const dx = q.dir * (r() < 0.78 ? 1 : -0.6) * (wide ? 40 + r() * 170 : 60 + r() * 330) * q.k * LEFT[i];
		strips.push({y, h, dx: Math.round(dx), fringe: Math.round((3 + 9 * q.k) * LEFT[i])});
	}
	for (let j = 0, n = big ? 3 : 1; j < n; j++) {
		const w = 260 + s() * 760, y = Math.round(s() * 1070), h = s() < 0.7 ? 2 : 4, k = (i + 0.3 + s() * 0.8) / 4.2, x = -w + (1920 + w) * k;
		if (k < 1) streaks.push({y, h, w, x: q.dir > 0 ? x : 1920 - x - w});
	}
	return {strips, streaks};
};
