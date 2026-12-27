/** The film opens on the three logos. They leave as a signal that is lost: rows slip, colours part, cells drop out into static. */
import {useLayoutEffect, useRef, useState} from 'react';
import {cancelRender, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {FPS, HEIGHT, WIDTH, clamp01, easeOut, lerp, ramp} from '../timeline.ts';
import {M} from './timeline.ts';

/** Pieces of public/logo/lockup.png (1107 x 142): x range, seconds after the first one. */
const PARTS = [[0, 500, 0], [500, 552, 0.2], [552, 820, 0.25], [820, 872, 0.45], [872, 1107, 0.5]];
const LW = 1107, LH = 142, PX = 300, PY = 210, W = LW + PX * 2, H = LH + PY * 2, CELL = 3;
const hash = (a: number, b: number, c: number) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const draw = (g: CanvasRenderingContext2D, src: Uint8ClampedArray, T: number, frame: number) => {
	const im = g.createImageData(W, H), d = im.data, two = frame >> 1, k = ramp(T, M.logoOut, M.call);
	const shown = PARTS.map(([, , at]) => easeOut(clamp01((T - M.logo - at) / 0.45)));
	const part = (x: number) => PARTS.findIndex(([a, b]) => x >= a && x < b);
	/** One colour of the logos, lifted off the compression noise of the picture. */
	const at = (x: number, y: number, c: number) => (x < 0 || y < 0 || x >= LW || y >= LH ? 0 : Math.max(0, (src[(y * LW + x) * 4 + c] * 0.94 - 128) * 1.16 + 128) * shown[part(x)]);
	for (let y = 0; y < H; y++) {
		// bands of rows slip sideways, more of them and further as the signal goes
		const band = Math.floor((y + hash(two, 1, 5) * 14) / 9), slip = hash(band, two, 1) < k * 1.3 ? Math.round((hash(band, two, 2) - 0.5) * 240 * k ** 1.4) : 0, split = Math.round(k * 9 * (0.4 + hash(band, two, 3)));
		for (let x = 0; x < W; x++) {
			const lx = x - PX - slip, ly = y - PY, i = (y * W + x) * 4, cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
			let r = at(lx - split, ly, 0), v = at(lx, ly, 1), b = at(lx + split, ly, 2);
			if (k > 0) {
				// a cell is lost for good at its own moment; what is left flickers
				const life = hash(cx, cy, 11), left = clamp01((life * 0.85 + 0.2 - k) / 0.08), f = left * lerp(1, 0.45 + 0.9 * hash(cx, cy, two + 20), Math.min(1, k * 2));
				r *= f; v *= f; b *= f;
				// static round the logos, thinning out with the distance; strongest half way, gone at the end
				const ex = Math.max(0, Math.abs(x - W / 2) - LW * 0.36) / 150, ey = (y - H / 2) / 62, s = Math.sin(Math.PI * k) * Math.exp(-(ex * ex + ey * ey) / 2);
				if (hash(cx, cy, two + 900) < 0.24 * s) { const n = 40 + 170 * hash(cx, cy, two + 1800); r += n * 0.92; v += n * 0.96; b += n; }
			}
			d[i] = r; d[i + 1] = v; d[i + 2] = b; d[i + 3] = 255;
		}
	}
	g.putImageData(im, 0, 0);
};

export const Logos = () => {
	const frame = useCurrentFrame(), T = frame / FPS, canvas = useRef<HTMLCanvasElement>(null), [src, setSrc] = useState<Uint8ClampedArray | null>(null), [handle] = useState(() => delayRender('logos'));
	useLayoutEffect(() => {
		const img = new Image();
		img.onload = () => { const c = document.createElement('canvas'); c.width = LW; c.height = LH; const g = c.getContext('2d')!; g.drawImage(img, 0, 0); setSrc(g.getImageData(0, 0, LW, LH).data); };
		img.onerror = () => cancelRender(new Error('logo/lockup.png not found'));
		img.src = staticFile('logo/lockup.png');
		return () => continueRender(handle);
	}, [handle]);
	useLayoutEffect(() => { if (src) { draw(canvas.current!.getContext('2d')!, src, T, frame); continueRender(handle); } });
	return (
		<div style={{position: 'absolute', inset: 0, background: '#000'}}>
			<canvas ref={canvas} width={W} height={H} style={{position: 'absolute', left: (WIDTH - W) / 2, top: (HEIGHT - H) / 2}} />
		</div>
	);
};
