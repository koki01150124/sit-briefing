/**
 * The film opens on the three logos, faded in together over the first rails. They leave as the whole picture is lost: row by row it falls into coarse blocks, the rows jump out to the sides
 * and the town is already there behind them, a few bright bars flash across (the rows and the bars of Lost.ts).
 */
import {useLayoutEffect, useRef, useState} from 'react';
import {cancelRender, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {mulberry} from '../scene/city.ts';
import {FPS, HEIGHT, WIDTH, clamp01, lerp, ramp, smooth} from '../timeline.ts';
import {ROWS, drawBars} from './Lost.ts';
import {M} from './timeline.ts';

/** Size of public/logo/lockup.png and its place on the screen. */
const LW = 1107, LH = 142, X = (WIDTH - LW) / 2, Y = (HEIGHT - LH) / 2;
/** The first row breaks, the last one is gone (5 to 6 pictures: at a stroke), the last bar is out. Every row is broken before the rails begin to come (M.logoOut + 0.05). */
export const LEAVE = {from: M.logoOut - 0.04, gone: M.logoOut + 0.17, end: M.logoOut + 0.24};
type Logo = {pic: HTMLCanvasElement; d: Uint8ClampedArray};

const draw = (g: CanvasRenderingContext2D, {pic, d}: Logo, T: number, frame: number) => {
	g.clearRect(0, 0, WIDTH, HEIGHT);
	const k = (T - LEAVE.from) / (LEAVE.gone - LEAVE.from), two = Math.floor(frame + 1e-3) >> 1;
	if (k < 0) { g.globalAlpha = smooth(ramp(T, M.logo, M.logo + 0.2)); g.drawImage(pic, X, Y); g.globalAlpha = 1; return; }
	if (k < 1) {
		g.drawImage(pic, X, Y);
		ROWS.forEach((q, n) => {
			if (k < q.at) return;
			const r = mulberry(n * 7919 + 13), flick = mulberry(n * 104729 + two * 31), young = k - q.at < 0.1, gone = clamp01((k - q.leave) / 0.2);
			// it breaks in one stretch first, then all along; while it leaves, it jumps and does not glide
			const a = young ? q.x0 * WIDTH : 0, b = young ? Math.max(q.x0 + 0.15, q.x1) * WIDTH : WIDTH, dx = q.dir * (gone > 0 ? WIDTH * Math.min(1.05, gone ** 1.5 + 0.12 + 0.14 * flick()) : young ? 0 : Math.round((flick() - 0.5) * 90));
			g.clearRect(a, q.y, b - a, q.h); if (gone >= 1) return;
			const low = q.h > 30 && r() < 0.6 ? 2 : 1, h = q.h / low;
			for (let l = 0; l < low; l++) for (let x = 0; x < WIDTH;) {
				const w = Math.round(lerp(0.7, 3.2, r() ** 2) * Math.max(h, 14)), sx = Math.floor(x + w * r() - X), sy = Math.floor(q.y + h * (l + r()) - Y), i = (sy * LW + sx) * 4, on = sx >= 0 && sx < LW && sy >= 0 && sy < LH;
				// the picture behind the logos is almost black: its blocks are a cold grey, a few of them warm
				const grey = lerp(9, 62, r() ** 2.2), warm = r() < 0.09, up = lerp(0.8, 1.2, r()), c = (warm ? [1.28, 0.88, 0.6] : [0.82, 0.96, 1.18]).map((m, j) => Math.min(255, Math.round(grey * m + (on ? (d[i + j] * d[i + 3]) / 255 * up : 0))));
				if (x + w > a && x < b) { const L = Math.max(a, x + dx), R = Math.min(b, x + w + dx); if (R > L) { g.fillStyle = `rgb(${c})`; g.fillRect(L, q.y + l * h, R - L + 0.5, h + 0.5); } }
				x += w;
			}
		});
	}
	drawBars(g, k);
};

export const Logos = () => {
	const frame = useCurrentFrame(), T = frame / FPS, canvas = useRef<HTMLCanvasElement>(null), [logo, setLogo] = useState<Logo | null>(null), [handle] = useState(() => delayRender('logos'));
	useLayoutEffect(() => {
		const img = new Image();
		img.onload = () => {
			const pic = document.createElement('canvas'); pic.width = LW; pic.height = LH; const g = pic.getContext('2d')!; g.drawImage(img, 0, 0); const im = g.getImageData(0, 0, LW, LH), d = im.data;
			// lifted off the compression noise of the picture; its black becomes nothing
			for (let i = 0; i < d.length; i += 4) { const c = [0, 1, 2].map((j) => Math.max(0, (d[i + j] * 0.94 - 128) * 1.3 + 128)), top = Math.max(...c); for (let j = 0; j < 3; j++) d[i + j] = top ? (c[j] / top) * 255 : 0; d[i + 3] = Math.min(255, top); }
			g.putImageData(im, 0, 0); setLogo({pic, d});
		};
		img.onerror = () => cancelRender(new Error('logo/lockup.png not found'));
		img.src = staticFile('logo/lockup.png');
		return () => continueRender(handle);
	}, [handle]);
	useLayoutEffect(() => { if (logo) { draw(canvas.current!.getContext('2d')!, logo, T, frame); continueRender(handle); } });
	return <canvas ref={canvas} width={WIDTH} height={HEIGHT} style={{position: 'absolute', left: 0, top: 0}} />;
};
