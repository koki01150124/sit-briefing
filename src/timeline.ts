/**
 * Single source of truth for picture AND sound (seconds, 120 BPM = 0.5 s grid).
 * scripts/build-audio.ts reads the same constants, so a cue moved here moves in both.
 */
export const FPS = 30;
export const DURATION = 12;
/** Logo card after the 12 s film. */
export const OUTRO = {start: 12, fade: 14.55, end: 15};
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const SHOTS = [
	{id: 1, start: 0, end: 3},
	{id: 2, start: 3, end: 6},
	{id: 3, start: 6, end: 8.5},
	{id: 4, start: 8.5, end: 12},
	{id: 5, start: 12, end: 15}, // end card, only in versions with an outro
] as const;

export const CUE = {
	boot: 0.1,
	mapReveal: 0.35,
	riseStart: 0.9,
	riseEnd: 2.9,
	cut2: 3,
	scan1: 3.5,
	scan1b: 4.5,
	cut3: 6,
	scan2: 6.25,
	cut4: 8.5,
	lockTicks: [8.75, 9, 9.25],
	locked: 9.5,
	pulse: 10.5,
	blackout: 11.6,
};

export type Scan = {start: number; end: number; x: number; z: number; from: number; to: number; pow: number};
/** Expanding scan waves. Radius = distance on the ground + height climbed. */
/** When each wave runs; where it starts and how far it goes is up to the site. */
export const SCAN_WINDOWS = [
	{start: CUE.scan1, end: 6},
	{start: CUE.scan1b, end: 6},
	{start: CUE.scan2, end: 8.5},
	{start: CUE.pulse, end: 12},
];

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
export const easeOut = (x: number, p = 3) => 1 - Math.pow(1 - x, p);

export const shotAt = (t: number) => SHOTS.find((s) => t < s.end - 1e-6) ?? SHOTS[SHOTS.length - 1];
export const scanRadius = (s: Scan, t: number) =>
	t < s.start || t >= s.end ? -1 : s.from + (s.to - s.from) * Math.pow((t - s.start) / (s.end - s.start), s.pow);
export const activeScan = (scans: Scan[], t: number) => scans.find((s) => t >= s.start && t < s.end) ?? null;
/** Radius up to which buildings have risen. */
export const riseFront = (t: number) =>
	t >= CUE.cut2 ? 1e6 : t < CUE.riseStart ? -1e3 : 2300 * Math.pow(ramp(t, CUE.riseStart, CUE.riseEnd), 1.5);
export const mapFront = (t: number) =>
	t >= CUE.cut2 ? 1e6 : 2600 * Math.pow(ramp(t, CUE.mapReveal, CUE.mapReveal + 1.3), 1.4) - 1;
