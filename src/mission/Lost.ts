/**
 * Another end of the film (`ending: 'noise'`, not in use): the logo card does not fade, its signal is lost. Row by row the picture falls into coarse blocks, the rows slip out to the sides
 * and leave black, and at last a few bright bars flash across.
 */
import {staticFile} from 'remotion';
import {JP} from '../hud/fonts.ts';
import {mulberry} from '../scene/city.ts';
import {HEIGHT, WIDTH, clamp01, lerp} from '../timeline.ts';
import {M} from './timeline.ts';

export type Ending = 'fade' | 'noise';
export const LOST = {from: M.total - 1.2, gone: M.total - 0.56};
let lockup: HTMLImageElement | undefined;
export const loadLockup = async () => { const i = new Image(); i.src = staticFile('logo/lockup.png'); await i.decode(); lockup = i; };
export const lockupImage = () => lockup!;

/** Rows of the picture: when they break, when they leave and which way. */
type Row = {y: number; h: number; at: number; leave: number; dir: number; x0: number; x1: number};
export const ROWS: Row[] = (() => {
	const r = mulberry(808), o: Row[] = [];
	for (let y = 0; y < HEIGHT;) {
		const logo = y > 440 && y < 610, h = Math.min(HEIGHT - y, Math.round(logo ? lerp(12, 34, r()) : lerp(10, 62, r() ** 1.6)));
		const at = 0.42 * r(); o.push({y, h, at, leave: Math.max(at + 0.2, lerp(0.34, 0.92, r())), dir: r() < 0.5 ? -1 : 1, x0: r() * 0.6, x1: 0.4 + r() * 0.6}); y += h;
	}
	return o;
})();
/** Orange, a cold pale blue and white: place, thickness, from the left or the right edge, when. */
const BARS = [{y: 596, h: 26, left: 0.14, right: 1, from: 0.80, to: 1.02, col: '255,104,24'}, {y: 930, h: 17, left: 0, right: 0.76, from: 0.92, to: 1.16, col: '150,190,255'}, {y: 224, h: 16, left: 0.13, right: 1, from: 1.02, to: 1.28, col: '255,255,255'}];

/** `k` = how far the loss has got; the bars outlast it, to 1.28. */
export const drawBars = (g: CanvasRenderingContext2D, k: number) => {
	for (const {y, h, left, right, from, to, col} of BARS) {
		if (k < from || k >= to) continue;
		const p = (k - from) / (to - from), a = left > 0 ? (left + 0.12 * p) * WIDTH : -60, b = right < 1 ? (right - 0.12 * p) * WIDTH : WIDTH + 60;
		g.save(); g.shadowColor = `rgba(${col},0.95)`; g.fillStyle = `rgb(${col})`; for (const blur of [70, 26]) { g.shadowBlur = blur; g.fillRect(a, y, b - a, h); } g.restore();
		g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(a, y + h * 0.3, b - a, h * 0.4);
	}
};

const SW = 480, SH = 270;
let whole: CanvasRenderingContext2D | undefined;
/** The card once more in small, to take the colours of the blocks from. */
const sampled = (town: HTMLCanvasElement, credits: string[]) => {
	if (!whole) { const c = document.createElement('canvas'); c.width = SW; c.height = SH; whole = c.getContext('2d', {willReadFrequently: true})!; }
	const g = whole; g.setTransform(SW / WIDTH, 0, 0, SH / HEIGHT, 0, 0); g.globalCompositeOperation = 'source-over'; g.drawImage(town, 0, 0, WIDTH, HEIGHT);
	g.globalCompositeOperation = 'screen'; if (lockup) g.drawImage(lockup, (WIDTH - 1107) / 2, 464, 1107, 142);
	g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(205,220,242,0.9)'; g.font = `500 19px ${JP}`; g.textAlign = 'center'; credits.forEach((c, i) => g.fillText(c, WIDTH / 2, HEIGHT - 64 - (credits.length - i - 0.7) * 31));
	return g.getImageData(0, 0, SW, SH).data;
};

/** Drawn over the card: what still stands is left as it is. `frame` = picture on the screen. */
export const drawLost = (g: CanvasRenderingContext2D, town: HTMLCanvasElement, credits: string[], T: number, frame: number) => {
	g.clearRect(0, 0, WIDTH, HEIGHT); if (T < LOST.from) return;
	const k = (T - LOST.from) / (LOST.gone - LOST.from), two = Math.floor(frame + 1e-3) >> 1;
	if (k >= 1) { g.fillStyle = '#000'; g.fillRect(0, 0, WIDTH, HEIGHT); }
	else {
		const d = sampled(town, credits);
		ROWS.forEach((q, n) => {
			if (k < q.at) return;
			const r = mulberry(n * 7919 + 13), flick = mulberry(n * 104729 + two * 31), young = k - q.at < 0.1, gone = clamp01((k - q.leave) / 0.2);
			// it breaks in one stretch first, then all along; while it leaves, it jumps and does not glide
			const a = young ? q.x0 * WIDTH : 0, b = young ? Math.max(q.x0 + 0.15, q.x1) * WIDTH : WIDTH, dx = q.dir * (gone > 0 ? WIDTH * Math.min(1.05, gone ** 1.5 + 0.12 + 0.14 * flick()) : young ? 0 : Math.round((flick() - 0.5) * 90));
			g.fillStyle = '#000'; g.fillRect(a, q.y, b - a, q.h); if (gone >= 1) return;
			const low = q.h > 30 && r() < 0.6 ? 2 : 1, h = q.h / low;
			for (let l = 0; l < low; l++) for (let x = 0; x < WIDTH;) {
				const w = Math.round(lerp(0.7, 3.2, r() ** 2) * Math.max(h, 14)), sx = Math.min(SW - 1, Math.floor(((x + w * r()) / WIDTH) * SW)), sy = Math.min(SH - 1, Math.floor(((q.y + h * (l + r())) / HEIGHT) * SH)), i = (sy * SW + sx) * 4, up = lerp(0.8, 1.9, r()), grey = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2], own = d[i] > d[i + 2] * 1.6 && d[i] > 90 ? 1 : 0; // of the colours only the orange stays
				if (x + w > a && x < b) { g.fillStyle = `rgb(${[0, 1, 2].map((c) => Math.min(255, Math.round((own ? d[i + c] : grey * [0.9, 1, 1.16][c]) * up + [4, 6, 9][c])))})`; const L = Math.max(a, x + dx), R = Math.min(b, x + w + dx); if (R > L) g.fillRect(L, q.y + l * h, R - L + 0.5, h + 0.5); }
				x += w;
			}
		});
	}
	drawBars(g, k);
};
