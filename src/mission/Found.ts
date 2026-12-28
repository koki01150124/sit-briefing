/**
 * Another way for the logos to come (`entry: 'noise'`): no fade, but a signal that is being found. Every second picture is another look altogether, nothing glides: huge pieces on orange,
 * then only broken outlines on black, then the whole row too large and too small, its colours turned over, gone, and at last in its place.
 */
import {mulberry} from '../scene/city.ts';
import {HEIGHT, WIDTH, clamp01} from '../timeline.ts';
import {lockupImage} from './Lost.ts';

export type Entry = 'fade' | 'noise';
/** Pictures of the screen since the logo card began. */
const STEP = 2, STANDS = 44, SETTLED = 48, AGAIN = 54;
/** Whether the card itself shows its logos: not while they are drawn here. */
export const settled = (f: number) => f >= SETTLED && !(f >= AGAIN && f < AGAIN + STEP);

const W = 1107, H = 142, UP = 4, ORANGE = '#ff6818', ICE = '#96beff', WHITE = '#ffffff';
/** Where the pieces stand in the picture of the logos: from, to. */
const MARK = [18, 92], CLAUDE = [94, 498], TRI = [562, 624], THREE = [630, 818], PLATEAU = [874, 1107], ALL = [0, W];
type Span = number[];
type Sheet = HTMLCanvasElement;
const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const pen = (c: Sheet) => c.getContext('2d')!;
let full: Sheet | undefined, edge: Sheet | undefined, own: Sheet | undefined, page: Sheet | undefined;
const inks = new Map<string, Sheet>();
/** The logos as a sharp stencil (large enough to fill the screen), its outline, and in their own colours without the black behind them. */
const prepare = () => {
	if (full) return;
	const big = sheet(W * UP, H * UP), g = big.getContext('2d', {willReadFrequently: true})!; g.imageSmoothingQuality = 'high'; g.drawImage(lockupImage(), 0, 0, W * UP, H * UP);
	const s = g.getImageData(0, 0, W * UP, H * UP), n = W * UP, a = new Uint8ClampedArray(n * H * UP), rim = 5;
	for (let i = 0; i < a.length; i++) a[i] = 255 * clamp01((Math.max(s.data[i * 4], s.data[i * 4 + 1], s.data[i * 4 + 2]) - 90) / 60);
	const put = (f: (i: number) => number) => { const c = sheet(n, H * UP), k = pen(c), d = k.createImageData(n, H * UP); for (let i = 0; i < a.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = f(i); } k.putImageData(d, 0, 0); return c; };
	full = put((i) => a[i]);
	edge = put((i) => a[i] - Math.min(a[i], a[i - rim] ?? 0, a[i + rim] ?? 0, a[i - rim * n] ?? 0, a[i + rim * n] ?? 0));
	own = sheet(W, H); const o = pen(own); o.filter = 'brightness(0.94) contrast(1.16)'; o.drawImage(lockupImage(), 0, 0); const d = o.getImageData(0, 0, W, H);
	for (let i = 0; i < d.data.length; i += 4) { const m = Math.max(d.data[i], d.data[i + 1], d.data[i + 2]); for (let c = 0; c < 3; c++) d.data[i + c] = m ? (d.data[i + c] * 255) / m : 0; d.data[i + 3] = m; }
	o.putImageData(d, 0, 0); page = sheet(WIDTH, HEIGHT);
};
const inked = (kind: 'full' | 'edge', col: string) => {
	const key = kind + col; let c = inks.get(key);
	if (!c) { c = sheet(W * UP, H * UP); const g = pen(c); g.drawImage(kind === 'full' ? full! : edge!, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, W * UP, H * UP); inks.set(key, c); }
	return c;
};
/** One piece with its middle at x, y: size, narrowing, slant, turn; `deep` gives it a thickness towards that side. */
type Place = {x: number; y: number; k: number; thin?: number; slant?: number; turn?: number; deep?: [number, number]; side?: string};
const stamp = (g: CanvasRenderingContext2D, c: Sheet, [a, b]: Span, {x, y, k, thin = 1, slant = 0, turn = 0, deep, side = '#b9c2d0'}: Place) => {
	const cos = Math.cos(turn), sin = Math.sin(turn), one = (ink: Sheet, dx: number, dy: number) => { g.setTransform(k * thin * cos, k * (thin * sin + slant), -k * sin, k * cos, x + dx, y + dy); g.drawImage(ink, a * UP, 0, (b - a) * UP, H * UP, -(b - a) / 2, -H / 2, b - a, H); };
	if (deep) { const n = Math.ceil(Math.hypot(...deep) / 3); for (let i = n; i > 0; i--) one(inked('full', side), (deep[0] * i) / n, (deep[1] * i) / n); }
	one(c, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
};
const fill = (g: CanvasRenderingContext2D, stops: string[]) => { const s = g.createLinearGradient(0, 0, 0, HEIGHT); stops.forEach((c, i) => s.addColorStop(i / (stops.length - 1), c)); g.fillStyle = s; g.fillRect(0, 0, WIDTH, HEIGHT); };
/** Only the lines of the town, lifted out of the dark. */
const lines = (g: CanvasRenderingContext2D, town: Sheet, alpha: number, zoom = 1) => { g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = alpha; g.filter = 'grayscale(1) brightness(4.5) contrast(2.6)'; g.drawImage(town, (WIDTH * (1 - zoom)) / 2, (HEIGHT * (1 - zoom)) / 2, WIDTH * zoom, HEIGHT * zoom); g.restore(); };
/** Threads from top to bottom, some of them snapped. */
const threads = (g: CanvasRenderingContext2D, seed: number, col: string, n: number) => {
	const r = mulberry(seed); g.strokeStyle = col;
	for (let i = 0; i < n; i++) { let x = r() * WIDTH; g.globalAlpha = 0.25 + 0.6 * r(); g.lineWidth = r() < 0.12 ? 2.4 : 1.1; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y < HEIGHT;) { y += 120 + 500 * r(); x += r() < 0.25 ? (r() - 0.5) * 170 : (r() - 0.5) * 9; g.lineTo(x, y); } g.stroke(); }
	g.globalAlpha = 1;
};
const dust = (g: CanvasRenderingContext2D, seed: number) => { const r = mulberry(seed); for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(190,200,220,${0.05 + 0.2 * r()})`; g.fillRect(Math.floor(r() * 640) * 3, Math.floor(r() * 360) * 3, 3, 3); } };
/** What `draw` leaves, with its rows pushed to the sides; `keep` = share of the rows that are there at all. */
const torn = (g: CanvasRenderingContext2D, seed: number, far: number, tall: number, keep: number, draw: (p: CanvasRenderingContext2D) => void) => {
	const p = pen(page!), r = mulberry(seed); p.setTransform(1, 0, 0, 1, 0, 0); p.clearRect(0, 0, WIDTH, HEIGHT); draw(p);
	for (let y = 0; y < HEIGHT;) { const h = Math.max(3, Math.round(tall * (0.25 + 1.5 * r() ** 2))), dx = Math.round((r() - 0.5) * 2 * far * (r() < 0.2 ? 2.6 : 1)); if (r() < keep) g.drawImage(page!, 0, y, WIDTH, h, dx, y, WIDTH, h); y += h; }
};
/** What `draw` leaves inside a few boxes [x, y, w, h]. */
const only = (g: CanvasRenderingContext2D, boxes: number[][], draw: () => void) => { g.save(); g.beginPath(); for (const [x, y, w, h] of boxes) g.rect(x, y, w, h); g.clip(); draw(); g.restore(); };
const glow = (g: CanvasRenderingContext2D, k: number) => { g.save(); g.translate(WIDTH / 2, 535); g.scale(1, 0.24); const s = g.createRadialGradient(0, 0, 0, 0, 0, 760 * k); s.addColorStop(0, 'rgba(200,215,245,0.26)'); s.addColorStop(1, 'rgba(200,215,245,0)'); g.fillStyle = s; g.fillRect(-WIDTH, -HEIGHT * 3, WIDTH * 2, HEIGHT * 6); g.restore(); };

const X = WIDTH / 2, Y = 464 + H / 2, HOT = ['#ff5a0c', '#c23a06', '#2a0c05'], LOW = ['#2a0c05', '#c23a06', '#ff5a0c'];
type Look = (g: CanvasRenderingContext2D, town: Sheet) => void;
const whole = (g: CanvasRenderingContext2D, col: string, k: number, dx = 0, dy = 0) => stamp(g, inked('full', col), ALL, {x: X + dx, y: Y + dy, k});
/** The two colours turned over: the box behind each word in one, the word in the other. */
const turned = (g: CanvasRenderingContext2D, box: string, word: string, k: number) => { for (const s of [MARK, CLAUDE, TRI, THREE, PLATEAU]) { g.fillStyle = box; g.fillRect(X + (s[0] - W / 2) * k, Y - 44 * k, (s[1] - s[0]) * k, 88 * k); } whole(g, word, k); };
const LOOKS: Look[] = [
	// the colour of the screen he was working at, and pieces of the logos far too near
	(g, t) => { fill(g, HOT); lines(g, t, 0.3, 1.6); stamp(g, inked('full', WHITE), MARK, {x: 900, y: 560, k: 15, slant: 0.12, deep: [150, 60], side: '#ffb488'}); },
	(g) => { fill(g, HOT); torn(g, 11, 60, 46, 1, (p) => stamp(p, inked('full', WHITE), CLAUDE, {x: 1500, y: 470, k: 8.5, turn: -0.12, deep: [-70, 90], side: '#ffa273'})); },
	(g, t) => { fill(g, LOW); lines(g, t, 0.34, 2.2); stamp(g, inked('edge', WHITE), TRI, {x: 1180, y: 520, k: 13, turn: 0.2}); stamp(g, inked('full', WHITE), THREE, {x: 420, y: 760, k: 4.6, slant: -0.18}); },
	(g) => { fill(g, LOW); torn(g, 23, 34, 18, 1, (p) => stamp(p, inked('full', WHITE), PLATEAU, {x: 760, y: 600, k: 9, thin: 0.62, slant: 0.1, deep: [90, -40], side: '#ffb488'})); },
	(g) => { fill(g, HOT); torn(g, 31, 10, 60, 0.8, (p) => stamp(p, inked('edge', WHITE), ALL, {x: X, y: 500, k: 1.55})); only(g, [[250, 380, 190, 240]], () => stamp(g, inked('full', WHITE), ALL, {x: X, y: 500, k: 1.55})); },
	// the colour is gone: what is left of the outlines
	(g) => { only(g, [[60, 300, 520, 170], [900, 440, 260, 130], [1480, 380, 120, 300]], () => stamp(g, inked('edge', WHITE), ALL, {x: X, y: 470, k: 1.55})); only(g, [[330, 420, 90, 110]], () => stamp(g, inked('full', WHITE), ALL, {x: X, y: 470, k: 1.55})); },
	(g) => { stamp(g, inked('full', WHITE), MARK, {x: 1010, y: 520, k: 6, thin: 0.1, deep: [16, 0]}); },
	(g) => { torn(g, 47, 26, 9, 0.94, (p) => stamp(p, inked('full', '#e8ecf4'), MARK, {x: 830, y: 400, k: 7, thin: 0.8, slant: 0.1, deep: [44, 26], side: '#8b93a3'})); torn(g, 48, 44, 12, 0.6, (p) => only(p, [[700, 760, 520, 200]], () => stamp(p, inked('full', '#c5ccd9'), PLATEAU, {x: 1000, y: 850, k: 3}))); },
	(g, t) => { lines(g, t, 0.26, 1.4); glow(g, 1.4); whole(g, WHITE, 1.5); },
	(g) => { only(g, [[0, 0, WIDTH, 512], [0, 526, WIDTH, 600]], () => turned(g, '#8a3208', '#0d1c38', 1.5)); only(g, [[0, 300, WIDTH, 260]], () => stamp(g, inked('full', '#a8400f'), CLAUDE, {x: 420, y: 330, k: 1.5})); },
	(g) => { only(g, [[620, 480, 74, 60], [1190, 520, 210, 26], [300, 505, 34, 60]], () => whole(g, ORANGE, 1.5)); only(g, [[600, 440, 420, 180]], () => stamp(g, inked('edge', '#8a3a12'), ALL, {x: X, y: Y, k: 1.5})); },
	// all of it, too large
	(g) => { glow(g, 1.4); whole(g, WHITE, 1.42); },
	(g) => { threads(g, 5, '#ff6818', 120); glow(g, 1.4); whole(g, WHITE, 1.42); },
	(g) => { threads(g, 6, '#c3cede', 110); torn(g, 61, 7, 7, 1, (p) => whole(p, WHITE, 1.42, 10, 4)); },
	(g) => { glow(g, 1.6); whole(g, WHITE, 1.66, 0, -6); },
	// too small, and the town behind it
	(g, t) => { lines(g, t, 0.22); whole(g, '#d5dbe6', 0.74); },
	(g) => { dust(g, 71); glow(g, 0.8); whole(g, WHITE, 0.74); },
	// the colours turn over, it is gone, it is there
	(g) => { torn(g, 83, 16, 9, 1, (p) => turned(p, ORANGE, ICE, 1)); },
	(g) => { torn(g, 84, 8, 7, 0.45, (p) => stamp(p, inked('edge', '#b0410f'), ALL, {x: X, y: Y, k: 1})); },
	(g) => { turned(g, ORANGE, '#0a1a38', 1); },
	(g) => { settle(g, [[0, 330], [562, 690], [874, 930]]); },
	(g) => { settle(g, [[0, 500], [562, 640], [700, 818], [874, 960], [1010, 1062]]); },
];
/** In its own colours and in its place, but only these stretches of it. */
const settle = (g: CanvasRenderingContext2D, spans: Span[]) => { for (const [a, b] of spans) g.drawImage(own!, a, 0, b - a, H, X - W / 2 + a, Y - H / 2, b - a, H); };

/** Drawn over the card. `f` = pictures on the screen since the card began. */
export const drawFound = (g: CanvasRenderingContext2D, town: HTMLCanvasElement, f: number) => {
	if (f < 0 || f > AGAIN + STEP) return;
	prepare();
	// black until the row is in its place, then the town comes up behind it, and the sources below
	const n = Math.floor(f / STEP + 1e-6), dark = 1 - clamp01((f - 34) / 14);
	if (dark > 0) { g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(0, 0, WIDTH, HEIGHT); }
	if (f < STANDS) LOOKS[n](g, town);
	else if (f < SETTLED) settle(g, [ALL]);
	else if (f >= AGAIN && f < AGAIN + STEP) torn(g, 97, 22, 8, 0.86, (p) => settle(p, [ALL]));
	g.setTransform(1, 0, 0, 1, 0, 0);
};
