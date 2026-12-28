/**
 * Sound of the long film: somebody sits deep below the world and watches it through old machines.
 *   node scripts/build-score.ts   -> public/audio/mix-mission.wav (102.4 s)
 * A dark techno track carries it, every cut on a beat; it is heard through water wherever the film dives. Under it, all synthesised: `deep` = pressure, hull and far-off people, heard through water; `drive` = an old hard disk,
 * close and dry; `chip` = pads, bells and data tones at a low sample rate, like a sampler of the nineties; `wet` = one long dark room.
 * the disk works hardest where the film analyses.
 * (The earlier soundtrack with a beat: node scripts/build-audio.ts mission -> mix-mission-beat.wav)
 */
import {writeFileSync} from 'node:fs';
import {checkedAt as checkedAt_} from '../src/approach/crowd.ts';
import {PULSES as PULSES_} from '../src/approach/pulse.ts';
import {TOUR as TOUR_} from '../src/approach/path.ts';
import {FLASHES as FLASHES_} from '../src/approach/photo.ts';
import {CUE as CUE_, at as on_} from '../src/mission/cues.ts';
import {JUDGE} from '../src/mission/select.ts';
import {LOG as LOG_} from '../src/mission/story.ts';
import {S as SURVEY} from '../src/mission/survey.ts';
import {TEARS as TEARS_} from '../src/mission/tear.ts';
import {TILES} from '../src/mission/tiles.ts';
import {M as M_, PACE} from '../src/mission/timeline.ts';
import {TICKS as TICKS_, seenFrom as seenFrom_} from '../src/mission/xray.ts';
import {CLEAR, STEPS as STEPS_} from '../src/mission/zoom.ts';
import {seenAt} from '../src/search/director.ts';
import {ramp} from '../src/timeline.ts';

/** The film is laid out on a clock that runs faster than the screen: all its moments, in seconds of the screen. */
const sec = (t: number) => t / PACE;
const M = Object.fromEntries(Object.entries(M_).map(([k, v]) => [k, Array.isArray(v) ? v.map(sec) : sec(v)])) as typeof M_;
const checkedAt = checkedAt_.map(sec), FLASHES = FLASHES_.map(sec), TICKS = TICKS_.map(sec), seenFrom = seenFrom_.map(sec), STEPS = STEPS_.map(sec), on = (t: number) => sec(on_(t));
const LOG = LOG_.map((l) => ({...l, at: sec(l.at)})), TEARS = TEARS_.map((x) => ({...x, at: sec(x.at)})), CUE = {lockTicks: CUE_.lockTicks.map(sec)};
/** One beat, 126 a minute: the grid on which the film is cut. */
const BEAT = 60 / 126, S16 = BEAT / 4;

const SR = 48000, N = Math.round(SR * M.total), TAU = Math.PI * 2;
type Bus = [Float32Array, Float32Array];
const bus = (): Bus => [new Float32Array(N), new Float32Array(N)];
const beat = bus(), deep = bus(), drive = bus(), chip = bus(), wet = bus();
let seed = 11;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const noise = () => rnd() * 2 - 1;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

type Fn = (t: number, i: number) => number;
const voice = (b: Bus, at: number, len: number, fn: Fn, gain: number, pan: number | Fn = 0, send = 0.2) => {
	const s0 = Math.round(at * SR), n = Math.round(len * SR);
	for (let i = 0; i < n; i++) {
		const k = s0 + i, t = i / SR;
		if (k < 0 || k >= N) continue;
		const v = fn(t, i) * gain * Math.min(1, i / 24, (n - i) / 96), p = ((typeof pan === 'number' ? pan : pan(t, i)) + 1) * Math.PI / 4;
		const l = v * Math.cos(p), r = v * Math.sin(p);
		b[0][k] += l; b[1][k] += r; wet[0][k] += l * send; wet[1][k] += r * send;
	}
};
const svf = (mode: 'lp' | 'bp' | 'hp', q: number) => {
	let a = 0, b = 0;
	return (x: number, f: number) => {
		const g = Math.tan(Math.PI * Math.min(0.45, f / SR)), k = 1 / q, a1 = 1 / (1 + g * (g + k));
		const v1 = a1 * (a + g * (x - b)), v2 = b + g * v1;
		a = 2 * v1 - a; b = 2 * v2 - b;
		return mode === 'lp' ? v2 : mode === 'bp' ? v1 * k : x - k * v1 - v2;
	};
};
const phasor = () => { let p = 0; return (f: number) => { p += f / SR; return Math.sin(TAU * p); }; };
const saw = () => { let p = rnd(); return (f: number) => { p = (p + f / SR) % 1; return p * 2 - 1; }; };
/** Straight lines between [time, value]. */
const curve = (p: [number, number][]) => (t: number) => {
	const j = p.findIndex(([x]) => x > t);
	if (j < 0) return p[p.length - 1][1];
	if (j === 0) return p[0][1];
	const [a, u] = p[j - 1], [b, v] = p[j];
	return u + (v - u) * (t - a) / (b - a);
};

// --- the floppy disk ------------------------------------------------------------
/** What the case of the drive makes of a push: a thin box of sheet metal and plastic. */
const BOX = [[205, 5, 1], [430, 7, 0.9], [890, 7, 0.75], [1720, 6, 0.5], [3300, 3, 0.3]] as const;
const box = (low = 1) => { const f = BOX.map(([, q]) => svf('bp', q)); return (x: number) => f.reduce((v, h, i) => v + h(x, BOX[i][0] * low) * BOX[i][2], 0); };
/** The head moves on by one track: the motor snaps over, the carriage settles a moment later. `low` = pitch of the case. */
const knock = (at: number, g: number, low = 1, pan = 0.12) => {
	const c = box(low * (0.97 + 0.06 * rnd())), late = Math.round(SR * (0.006 + 0.003 * rnd()));
	voice(drive, at, 0.085, (t, i) => c((i < 22 ? 9 : i >= late && i < late + 16 ? -5 : 0) + noise() * 0.9 * Math.exp(-t * 500)) * Math.exp(-t * 16), g * 1.1, pan, 0.06);
};
/** The head runs over many tracks: so many steps a second that they become a growl. `hz(k)` = steps a second along the way. */
const growl = (at: number, len: number, g: number, hz: (k: number) => number, pan: number | Fn = 0.12, low = 1) => {
	const c = box(low); let p = 1;
	voice(drive, at, len, (t) => { p += hz(t / len) / SR; let x = noise() * 0.12; if (p >= 1) { p -= 1; x += 13; } return c(x); }, g, pan, 0.06);
	knock(at + len, g * 1.5, low * 0.9, typeof pan === 'number' ? pan : 0.12);
};
/** Reading: track after track in step with the beat, `k` = how hard it works (0..1). Now and then the head runs back to the table of contents, and out again. */
const read = (a: number, b: number, k: number, g = 0.2) => {
	const first = Math.ceil(a / S16 - 0.01);
	for (let n = first; n * S16 < b - 0.03; n++) {
		const t = n * S16, q = n % 16, hurry = k > 0.6;
		if (n === first || (q === 14 && rnd() < 0.45 + 0.5 * k)) { const L = Math.min(b - t, S16 * (hurry ? 1.6 : 1.1)), hz = pick([167, 200, 333]); growl(t, L, g * 0.85, () => hz); n += hurry ? 1 : 1; continue; }
		if (q === 6 && rnd() < k * 0.7) { [0, 1, 2, 3].forEach((i) => knock(t + i * S16 / 4, g * (1.2 - 0.1 * i), 1.08)); continue; } // a bad sector: again, again, again
		if (n % (hurry ? 1 : 2) === 0 && rnd() < 0.72 + 0.28 * k) knock(t, g * (n % 4 ? 1.05 : 1.45), n % 2 ? 1.06 : 0.97);
	}
};
const speed = curve([[0.15, 0], [1.1, 0.55], [2.4, 1], [M.absent, 1], [M.absent + 0.8, 0.35], [M.past, 0.5], [M.past + 1.2, 1.18], [M.hit - 0.1, 1.3], [M.hit + 0.5, 1], [M.locked - 1, 1], [M.locked, 0.75], [M.board, 1], [M.card, 1], [M.card + 2.6, 0.12], [M.total, 0]]);
{ // 300 turns a minute: the sheet rubs in its sleeve, once a turn it catches; the motor hums
	const o = [60, 120, 300].map(phasor), f = svf('bp', 1.4), h = svf('bp', 2.5); let turn = 0;
	voice(drive, 0, M.total, (t) => { const v = speed(t); turn = (turn + 5 * v / SR) % 1; const rub = 0.25 + 0.75 * Math.sin(Math.PI * turn) ** 6, n = noise(); return ((o[0](60 * v) * 0.5 + o[1](120 * v) * 0.6 + o[2](300 * v) * 0.16) * 0.5 + f(n, 1500 + 700 * rub) * rub * 1.5 + h(n, 4200) * (turn < 0.06 ? 1.6 : 0.1)) * v ** 1.2; }, 0.05, 0.1, 0.05);
}
// switched on: the disk is seated, the head runs back until it beats against the end, then the first tracks
knock(0.05, 0.75, 0.55); knock(0.13, 0.5, 0.8);
growl(0.3, 0.42, 0.22, () => 167); [0, 1, 2, 3].forEach((i) => knock(0.78 + i * 0.055, 0.42, 0.8)); [2, 3, 4, 5].forEach((i) => knock(1.0 + (i - 2) * S16, 0.32, i % 2 ? 1.06 : 0.97));
([
	[M.city, M.done, 1, 0.3], [M.done + 0.5, M.cross, 0.25, 0.14], [M.sweep, M.absent - 0.12, 0.6, 0.2], [M.past, M.hit - 0.3, 1, 0.3], [M.hit + 0.8, M.rise - 0.3, 0.2, 0.13],
	[M.net, M.search, 0.45, 0.17], [M.search, M.found - 0.15, 0.95, 0.24], [M.take, M.take + 0.7, 0.6, 0.2], [M.travel + 0.6, M.arrive, 0.25, 0.13],
	[M.roads, M.coast + 1.4, 0.75, 0.22], [M.routes, M.choose - 0.15, 0.9, 0.22], [M.station + 0.6, M.ride, 0.2, 0.12], [M.ride + 0.6, M.survey, 0.35, 0.15],
	[M.survey + sec(SURVEY.scan), M.survey + sec(SURVEY.scan + SURVEY.sweep), 0.9, 0.24], [M.checks[0], M.chosen - 0.2, 0.55, 0.18], [M.xray, M.xray + 1.4, 1, 0.24], [M.lift, M.lift + 1.6, 0.6, 0.18],
	[M.room, M.person - 0.2, 0.5, 0.17], [M.person, M.locked - 1, 0.95, 0.22], [M.board, M.board + 3, 0.8, 0.22], [M.board + 4, M.end - 0.4, 0.2, 0.12], [M.end, M.card - 0.1, 0.7, 0.2],
] as [number, number, number, number][]).forEach(([a, b, k, g]) => read(a, b, k, Math.max(g, 0.18)));
// nothing found: the head beats against its stop, again and again
[0, 0.27, 0.54].forEach((d, i) => { knock(M.absent + d, 0.75 - i * 0.12, 0.5); knock(M.absent + d + 0.06, 0.4 - i * 0.08, 0.7); });
[0.3, 1.5].forEach((d) => knock(M.card + d, 0.3, 0.6)); knock(M.card + 2.7, 0.45, 0.5); // parked

// --- under water ------------------------------------------------------------------
{ // pressure: two low notes a hair apart, and the slow weight of the water
	const l = [36.71, 36.95, 73.42, 110.2].map(saw), r = [36.62, 37.05, 73.7, 109.8].map(saw), hz = [36.71, 36.95, 73.42, 110.2], f = [svf('lp', 1.3), svf('lp', 1.3)], w = [svf('lp', 0.8), svf('lp', 0.8)], sub = phasor(), amt = [1, 1, 0.7, 0.35];
	const level = curve([[0, 0], [1.6, 0.6], [M.city + 0.6, 1], [M.absent - 0.05, 1], [M.absent + 0.15, 0.12], [M.past - 0.1, 0.12], [M.past + 0.6, 0.8], [M.hit - 0.3, 1.25], [M.hit - 0.12, 0.1], [M.hit, 1], [M.locked - 1.1, 1], [M.locked - 0.8, 0.2], [M.locked, 1], [M.card - 0.05, 1.1], [M.card + 0.4, 0.5], [M.total - 0.6, 0]]);
	for (let i = 0; i < N; i++) {
		const t = i / SR, v = level(t), swell = 0.6 + 0.4 * Math.sin(t * 0.55) * Math.sin(t * 0.21 + 1), cut = 150 + 170 * swell, s = sub(36.71) * 0.1;
		deep[0][i] += (f[0](l.reduce((a, o, j) => a + o(hz[j]) * amt[j], 0), cut) * 0.13 + w[0](noise(), 190 + 160 * swell) * 0.3 * swell + s) * v * 0.42;
		deep[1][i] += (f[1](r.reduce((a, o, j) => a + o(hz[j] * 1.003) * amt[j], 0), cut) * 0.13 + w[1](noise(), 190 + 160 * swell) * 0.3 * swell + s) * v * 0.42;
	}
}
/** A door falls shut far below: soft, low, with a body that small speakers still carry. */
const thud = (at: number, g = 1) => {
	const o = phasor(), q = phasor(), f = svf('lp', 0.9);
	voice(deep, at, 1.9, (t) => Math.tanh(o(37 + 60 * Math.exp(-t * 22)) * 1.7) * Math.exp(-t * 2.6) + q(108 + 50 * Math.exp(-t * 30)) * Math.exp(-t * 6) * 0.5 + f(noise(), 180 + 1500 * Math.exp(-t * 30)) * Math.exp(-t * 9) * 1.1, 0.62 * g, 0, 0.55);
	knock(at, 0.42 * g, 0.62, 0);
};
/** The hull gives: a strained tone that slips. */
const groan = (at: number, len: number, hz: number, g: number, pan: number) => {
	const s = saw(), f = svf('bp', 7), h = svf('bp', 5); let j = 0;
	voice(deep, at, len, (t, i) => { if (i % 2400 === 0) j += (noise() * 0.06 - j) * 0.6; const k = t / len, x = s(hz * (1 + j) * (1 - 0.22 * k)); return (f(x, hz * 3.1) + h(x, hz * 5.3) * 0.6) * Math.sin(Math.PI * k ** 0.6) ** 2; }, g, pan, 1.1);
};
/** A sounding goes out, and comes back fainter. */
const sonar = (at: number, g: number, hz = 740) => [0, 0.62, 1.3].forEach((d, i) => { const o = phasor(); voice(deep, at + d, 1.2, (t) => o(hz * (1 - 0.012 * t)) * Math.min(1, t * 120) * Math.exp(-t * 4), g * 0.36 ** i, [0, -0.6, 0.7][i], 1.4); });
/** Everything is drawn towards a moment, like a sound played backwards. */
const draw = (end: number, len: number, g = 1) => {
	const f = svf('bp', 1.2), a = phasor(), b = phasor(), L = len - 0.09;
	voice(deep, end - len, L, (t) => { const k = t / len; return (f(noise(), 180 + 1300 * k * k) * 1.3 + (a(146.83) + b(155.56)) * 0.3) * k ** 3.5 * Math.min(1, (L - t) / 0.02); }, 0.42 * g, (t) => Math.sin(t * 4) * 0.4, 0.4);
};
/** Heart: his, or that of the one who watches. */
const heart = (at: number, g: number) => [0, 0.23].forEach((d, i) => { const o = phasor(), q = phasor(); voice(deep, at + d, 0.4, (t) => Math.tanh(o(44 + 40 * Math.exp(-t * 45)) * 1.8) * Math.exp(-t * 13) + q(96) * Math.exp(-t * 22) * 0.4, g * (i ? 0.65 : 1), 0, 0.15); });
{ // going under: the open air of the logos closes, bubbles run past
	const L = M.done - 0.6, a = svf('lp', 1.6), b = svf('bp', 0.8);
	voice(deep, 0.6, L, (t) => { const k = t / L; return (a(noise(), 200 + 3600 * (1 - k) ** 2.5) * 0.9 + b(noise(), 500 - 300 * k) * 0.6) * Math.sin(Math.PI * k ** 1.2) ** 1.2; }, 0.24, (t) => Math.sin(t * 1.7) * 0.5, 0.4);
}
const bubbles = (at: number, len: number, n: number, g: number) => { for (let i = 0; i < n; i++) { const o = phasor(), hz = 240 + 520 * rnd(), up = 5 + 9 * rnd(); voice(deep, at + len * rnd() ** 1.4, 0.09, (t) => o(hz * (1 + up * t)) * Math.sin(Math.PI * t / 0.09) ** 2, g * (0.3 + 0.7 * rnd()), noise() * 0.8, 0.5); } };
bubbles(M.city, 2.2, 34, 0.08); bubbles(M.dive + 0.4, 1.8, 26, 0.07); bubbles(M.drop, 1.7, 20, 0.07); bubbles(M.end + 1.2, 2.2, 26, 0.07);
([[4.1, 2.6, 61, 0.5, -0.5], [9.5, 1.9, 52, 0.55, 0.4], [17, 2.8, 58, 0.4, 0.6], [26, 2.6, 49, 0.4, -0.6], [35.4, 2.8, 62, 0.35, 0.5], [44.6, 3, 54, 0.4, -0.4], [57.4, 2.6, 47, 0.4, 0.5], [66.4, 2.4, 59, 0.35, -0.6], [75, 2.4, 51, 0.5, 0.3], [84.6, 3, 56, 0.4, -0.5], [97.6, 3.4, 48, 0.45, 0.4]] as const).forEach(([t, l, hz, g, p]) => groan(t, l, hz, g, p));
[M.done + 0.1, M.sweep, M.net + 0.2, M.title + 0.4, M.survey + sec(SURVEY.scan), M.xray + 1.5].forEach((t) => sonar(t, 0.16));

{ // the crowd of the crossing, heard through water; it dies when he is not among them. Then the same crowd backwards
	const L = M.absent - M.cross, a = svf('bp', 1.1), b = svf('bp', 2.2), c = svf('lp', 0.8);
	voice(deep, M.cross, L, (t) => (a(noise(), 430 + 120 * Math.sin(t * 2.1)) * (0.7 + 0.3 * Math.sin(t * 9 + 3 * Math.sin(t * 4.3))) + b(noise(), 820 + 180 * Math.sin(t * 6.1 + 2 * Math.sin(t * 2.7))) * (0.5 + 0.5 * Math.sin(t * 13 + 4 * Math.sin(t * 3.1)))) * Math.min(1, t * 1.5) * Math.min(1, (L - t) / 0.05), 0.3, (t) => Math.sin(t * 0.7) * 0.5, 0.5);
	const R = M.hit - M.past - 0.3;
	voice(deep, M.past, R, (t) => { const k = t / R, p = (t * (2.2 + 3 * k)) % 1; return (a(noise(), 380 + 900 * k) * p ** 2.5 * 1.7 + c(noise(), 300) * 0.4) * (0.35 + 0.65 * k); }, 0.42, (t) => Math.sin(t * 5) * 0.6, 0.45);
}

// --- chips of the nineties ----------------------------------------------------------
{ // pad: a slow minor chord that never settles; every third one leans on the note next door
	const D = 146.83, chords = [[73.42, 110, D, 174.61], [58.27, 116.54, D, 174.61], [73.42, 110, 155.56, 220], [49, 98, D, 233.08]], L = 16 * BEAT;
	const quiet = curve([[0, 0.5], [2, 1], [M.absent - 0.05, 1], [M.absent, 0.15], [M.past + 1, 0.4], [M.hit - 0.3, 0.9], [M.hit - 0.12, 0.1], [M.hit, 1], [M.locked - 1.05, 1], [M.locked - 0.95, 0.1], [M.locked, 1], [M.card, 1], [M.total - 0.5, 0]]);
	for (let n = 0; n * L - 1 < M.total; n++) {
		const c = chords[n % 4], at = n * L - 1;
		[-1, 1].forEach((side) => { const s = c.map(saw), f = svf('lp', 1.8); voice(chip, at, L + 2.5, (t) => f(s.reduce((a, o, i) => a + o(c[i] * (1 + side * 0.0035 * Math.sin(t * 0.9 + i))), 0), 330 + 190 * Math.sin(t * 0.6 + side)) * ramp(t, 0, 2.5) * (1 - ramp(t, L, L + 2.5)) * quiet(at + t), 0.028, side * 0.7, 0.5); });
	}
}
/** A cheap digital bell, alone in the room. */
const bell = (at: number, hz: number, g = 0.13, pan = 0, len = 2.6) => { let p = 0; voice(chip, at, len, (t) => { p += hz / SR; return Math.sin(TAU * p + 2.4 * Math.exp(-t * 5) * Math.sin(TAU * p * 3.503)) * Math.exp(-t * 1.9); }, g, pan, 1.2); };
// few notes, far apart; they fall more often than they rise
([[0.45, 293.66], [1.25, 220], [M.done + 0.35, 440], [M.done + 1.2, 349.23], [M.sweep + 0.9, 329.63], [M.absent + 0.35, 311.13], [M.absent + 0.7, 293.66], [M.follow + 0.2, 349.23], [M.follow + 1, 329.63], [M.net + 0.6, 440], [M.net + 1.4, 415.3], [M.travel + 1, 349.23], [M.travel + 2.2, 293.66], [M.title + 0.3, 220], [M.coast + 0.5, 349.23], [M.coast + 1.5, 311.13], [M.station + 1, 293.66], [M.station + 3.4, 261.63], [M.ride + 3, 220], [M.survey + 1, 440], [M.checks[0] + 0.5, 349.23], [M.checks[2] + 0.5, 329.63], [M.checks[4] + 0.2, 311.13], [M.drop + 0.4, 293.66], [M.lift + 1.2, 349.23], [M.room + 1.8, 311.13], [M.board + 1.5, 440], [M.board + 3, 349.23], [M.board + 4.6, 329.63], [M.board + 6.6, 293.66], [M.card + 0.3, 293.66], [M.card + 0.95, 220], [M.card + 1.6, 146.83]] as const).forEach(([t, hz], i) => bell(t, hz, 0.14, [-0.35, 0.3, 0, 0.45, -0.2][i % 5]));
/** Data on a telephone line: two tones, 300 changes a second, in packets. */
const line = (a: number, b: number, g = 0.03, pan = -0.4) => {
	for (let t = a, n = 0; t < b; n++) {
		const L = Math.min(b - t, 0.07 + 0.3 * rnd()), [lo, hi] = n % 3 ? [1070, 1270] : [2025, 2225], o = phasor(); let bit = 0;
		voice(chip, t, L, (_, i) => { if (i % 160 === 0) bit = rnd() < 0.5 ? lo : hi; return Math.sign(o(bit)) * 0.35 + o(0) * 0.65; }, g, pan, 0.25); t += L + 0.03 + 0.2 * rnd();
	}
};
([[M.city, M.done], [M.sweep, M.absent - 0.1], [M.past, M.hit - 0.3], [M.search, M.found - 0.12], [M.roads, M.coast], [M.routes, M.choose - 0.12], [M.survey + sec(SURVEY.scan), M.survey + sec(SURVEY.scan + SURVEY.sweep)], [M.xray, M.xray + 1.4], [M.person, M.locked - 1], [M.board, M.board + 2]] as const).forEach(([a, b], i) => line(a, b, 0.016, i % 2 ? 0.45 : -0.45));
/** The machine calculates: a low square tone that steps through values, half heard. */
const compute = (a: number, b: number, g: number, step = S16) => { const scale = [73.42, 77.78, 87.31, 110, 116.54, 146.83]; for (let t = a, n = 0; t < b - 0.02; t += step, n++) { const hz = scale[(n * 5 + (n >> 2)) % 6] * (n % 7 === 3 ? 2 : 1), s = saw(), q = saw(), f = svf('lp', 4), k = (t - a) / (b - a); voice(chip, t, step * 0.9, (x) => f(s(hz) - q(hz * 1.004), 260 + 900 * k + 900 * Math.exp(-x * 30)) * Math.exp(-x * 14), g * (0.6 + 0.4 * k), n % 2 ? 0.3 : -0.3, 0.3); } };
compute(M.sweep, M.absent, 0.2); compute(M.past, M.hit - 0.3, 0.3, S16); compute(M.search, M.found - 0.1, 0.27); compute(M.routes, M.choose - 0.1, 0.24); compute(M.checks[0], M.chosen, 0.16, 2 * S16); compute(M.room, M.locked - 1, 0.18, 2 * S16); compute(M.end + 0.5, M.card - 0.1, 0.28);
/** Dull terminal tone. */
const tone = (at: number, hz: number, g = 0.1, len = 0.09, pan = 0) => { const o = phasor(), q = phasor(); voice(chip, at, len, (t) => (Math.tanh(o(hz) * 3) * 0.5 + q(hz * 0.5) * 0.4) * Math.exp(-t * 2.5 / len), g, pan, 0.5); };
/** Signal breaks: the head loses the track and growls to and fro. `slow` = the higher, the fewer steps a second. */
const crackle = (at: number, len: number, g: number, pan: number | Fn = 0, slow = 26) => { const f = 9000 / slow, way = rnd() < 0.5 ? 1 : -1; growl(at, len, g * 1.15, (k) => f * (1 + 0.35 * way * (k - 0.5)) * (Math.floor(k * len / 0.07) % 2 ? 0.75 : 1), pan, 1.05); };

// --- moments --------------------------------------------------------------------------
([[M.city, 1.8, 0.9], [M.cross, 1.1, 0.7], [M.past, 0.5, 0.6], [M.rise, 1.4, 0.9], [M.found, 1.4, 0.8], [M.travel, 0.7, 0.6], [M.title, 1.2, 0.8], [M.map, 0.9, 0.6], [M.choose, 0.8, 0.6], [M.station, 1.5, 0.8], [M.ride, 0.9, 0.6], [M.launch, 0.8, 0.7], [M.survey, 0.9, 0.7], [M.chosen, 1.1, 0.7], [M.target, 0.8, 0.9], [M.land, 1.5, 0.8], [M.room, 1.2, 0.7], [M.board, 1, 0.9], [M.end, 0.9, 0.7], [M.card, 2.6, 1.2]] as const)
	.forEach(([at, len, g]) => { draw(at, len, g); thud(at, g); });
([[M.done, 0.75], [M.absent, 0.9], [M.search, 0.45], [M.take, 0.5], [M.xray, 0.7], [M.lift, 0.6], [M.person, 0.6]] as const).forEach(([at, g]) => thud(at, g));
M.checks.forEach((c, i) => { thud(c, 0.4); const no = i < 4; tone(c + sec(JUDGE), no ? 155.56 : 293.66, 0.16, 0.14, 0.25); tone(c + sec(JUDGE) + 0.12, no ? 146.83 : 440, 0.16, 0.26, 0.25); });
// the parts of the town come over the line, wave behind wave
[M.streets, M.things, M.frames, M.solid, M.life].forEach((at, i) => { knock(at + 0.01, 0.5, 0.7 + i * 0.12, i % 2 ? 0.4 : -0.4); tone(at + 0.01, [146.83, 174.61, 220, 233.08, 293.66][i], 0.12, 0.2, i % 2 ? 0.4 : -0.4); });
crackle(M.city, 0.95, 0.13, (t) => Math.sin(t * 8) * 0.6, 34);
{ const s = saw(), q = saw(), f = svf('lp', 2.4); voice(deep, M.city, 1, (t) => f(s(36.7 * (1 + 0.5 * t)) + q(38.9 * (1 + 0.5 * t)), 120 + 900 * t) * Math.sin(Math.PI * t ** 0.9) ** 0.8, 0.3, 0, 0.5); }
checkedAt.forEach((at, i) => { if (i % 5 === 0) tone(at, pick([293.66, 311.13, 440]), 0.045, 0.04, noise() * 0.7); });
[0.02, 0.27].forEach((d, i) => tone(M.absent + d, [155.56, 146.83][i], 0.24, 0.42)); // no match
{ // the record: two notes that rub against each other and climb, cut off a breath before he is there
	const L = M.hit - M.past - 0.3, s = [73.42, 77.78, 146.83, 155.56], o = s.map(saw), f = svf('lp', 3);
	voice(chip, M.past, L, (t) => { const k = t / L, up = 2 ** (0.6 * k * k); return f(o.reduce((a, x, i) => a + x(s[i] * up), 0), 180 + 1700 * k * k) * k ** 1.6 * (0.7 + 0.3 * Math.sin(TAU * (4 + 9 * k) * t)); }, 0.24, (t) => Math.sin(t * 3) * 0.4, 0.5);
}
// found in the record: everything stops, then one low blow, one note, and the track is there in full
thud(M.hit, 1.25); bell(M.hit + 0.02, 293.66, 0.24, 0, 3.4); bell(M.hit + 0.05, 311.13, 0.09, 0.3, 3.4);
{ // up out of the town: the pressure lets go, then closes again
	const L = M.search - M.rise, f = svf('bp', 0.9), s = saw(), g = svf('lp', 2);
	voice(deep, M.rise, L, (t) => { const k = t / L, e = Math.sin(Math.PI * k ** 0.5); return (f(noise(), 250 + 1300 * e) + g(s(55 * (1 + 0.5 * e)), 200 + 500 * e) * 0.4) * e; }, 0.3, (t) => Math.sin(t * 1.9) * 0.5, 0.5);
}
// on the way: a carriage somewhere behind a wall, joints of the rail
for (let t = M.travel + BEAT / 2; t < M.arrive - 0.2; t += BEAT) [0, 0.11].forEach((d) => { const f = svf('lp', 1.6), o = phasor(); voice(deep, t + d, 0.22, (x) => f(noise(), 340) * Math.exp(-x * 26) * 1.6 + o(88) * Math.exp(-x * 30) * 0.7, 0.26, -0.2, 0.5); });
([[M.travel, M.arrive - M.travel, 500], [M.dive, M.station - M.dive, 800], [M.launch, M.survey - M.launch, 420], [M.drop, M.land - M.drop, 600]] as const).forEach(([at, L, hz]) => { const f = svf('bp', 0.9), s = saw(), g = svf('lp', 2.2); voice(deep, at, L, (t) => { const k = t / L, e = Math.sin(Math.PI * k ** 1.2) ** 0.8; return (f(noise(), 160 + hz * e) + g(s(41 + 22 * e), 160 + 420 * e) * 0.5) * e; }, 0.34, (t) => Math.sin(t * 2.2) * 0.5, 0.4); });
// steps in an empty station
for (let t = M.station + BEAT, i = 0; t < M.ride - 0.3; t += BEAT, i++) { const f = svf('bp', 1.8), o = phasor(); voice(deep, t, 0.14, (x) => f(noise(), 1100) * Math.exp(-x * 60) + o(98) * Math.exp(-x * 45) * 0.6, 0.24, i % 2 ? 0.15 : -0.15, 1.2); }
[M.roads, M.rails, M.build, M.coast].forEach((at, i) => { knock(at, 0.5, 0.6); tone(at, [146.83, 174.61, 220, 233.08][i], 0.13, 0.3, i % 2 ? 0.4 : -0.4); });
[M.thermal, M.night, M.normal].forEach((at) => { crackle(at - 0.2, 0.4, 0.14); knock(at, 0.45, 0.6); });
TICKS.forEach((at, i) => { tone(at, 220 + i * 13, 0.18, 0.1); knock(at, 0.35, 0.8); });
seenFrom.forEach((at, i) => heart(at, 0.16 + i * 0.02));
seenAt.forEach((s, i) => { const at = on(s); tone(at, i === seenAt.length - 1 ? 440 : 220, 0.13, 0.12, -0.6 + i * 0.2); });
for (let t = M.locked - 1; t < M.locked - 0.2; t += BEAT) heart(t, 0.5);
CUE.lockTicks.forEach((t, i) => { tone(t, 220 + 13 * i, 0.18, 0.09); knock(t, 0.4, 0.8); });
thud(M.locked, 1.25); bell(M.locked + 0.02, 293.66, 0.24, 0, 3.4); bell(M.locked + 0.05, 311.13, 0.09, -0.3, 3.4); thud(M.pulse, 0.5);
TILES.forEach((d, i) => { if (i) { knock(M.board + sec(d), i > 8 ? 0.7 : 0.45, i > 8 ? 0.45 : 0.75, noise() * 0.6); if (i > 8) thud(M.board + sec(d), 0.35); } });
STEPS.forEach((at, i) => { knock(at, 0.6, 0.55, i % 2 ? 0.3 : -0.3); crackle(at, sec(CLEAR), 0.13, i % 2 ? 0.3 : -0.3, 30); tone(at + sec(CLEAR), 233.08, 0.07, 0.08); });
TEARS.forEach(({at, k, dir}) => crackle(at, 0.08 + 0.1 * k, 0.05 + 0.13 * k, (t) => dir * (1.6 * t / (0.08 + 0.1 * k) - 0.8), 38));
// the scan that runs over the finished town, and the one over the crossing: a hiss that opens as it gets away, grains where it reads
([[sec(TOUR_.at), sec(TOUR_.to), 0.3], [M.sweep, M.absent - 0.4, 0.2]] as const).forEach(([a, b, g]) => {
	const L = b - a, f = svf('bp', 2.4), h = svf('bp', 5), s = saw(); thud(a, 0.4);
	voice(chip, a, L, (t) => { const k = t / L; return (f(noise(), 380 + 3400 * k ** 0.8) * 1.2 + h(s(73.42), 300 + 2400 * k) * 0.7) * Math.min(1, t * 14) * (1 - k) ** 1.2; }, g, (t) => 0.6 * Math.sin((t / L) * 5), 0.5);
	for (let i = 0; i < 70; i++) { const k = i / 70, w = svf('bp', 6), hz = 900 + 2600 * k; voice(chip, a + L * k ** 1.2, 0.02, (t) => w(noise(), hz) * Math.exp(-t * 180), 0.5 * g * (1 - 0.7 * k), noise() * 0.8, 0.4); }
});
// the logos are lost: the head lets go
crackle(M.logoOut, M.logoGone - M.logoOut + 0.05, 0.2, 0, 30); knock(M.logoOut + 0.02, 0.4, 0.6);
// the buildings jump: a short dry crackle, no louder than the disk
PULSES_.forEach(({at, len, k}, i) => crackle(sec(at), sec(len), 0.07 * k, i % 2 ? 0.45 : -0.45, 44));
// the real town: for an instant the water is gone, open air, then it closes
FLASHES.forEach((at, i) => { crackle(at, 0.1, 0.24, i % 2 ? 0.4 : -0.4, 24); const f = svf('bp', 0.6), g = svf('hp', 0.7); voice(drive, at + 0.03, 0.2, (t) => (f(noise(), 1300) + g(noise(), 3500) * 0.25) * Math.sin(Math.PI * t / 0.2) ** 0.4, 0.26, 0, 0.1); crackle(at + 0.2, 0.12, 0.15, 0, 40); knock(at + 0.3, 0.4, 0.55); });
LOG.forEach((l) => { for (let i = 0; i < Math.min(12, l.text.length); i++) { const f = svf('bp', 1.5); voice(drive, l.at + i / 34 * (l.text.length / 12), 0.02, (t) => f(noise(), 1900) * Math.exp(-t * 260), 0.16, -0.1 + rnd() * 0.2, 0.15); } if (l.hot) tone(l.at + 0.05, 146.83, 0.11, 0.35); });

// --- the track ------------------------------------------------------------------------------
/** What plays from when: kick, hats, clap, bass, stab (0..1), and how far down we are: cutoff in Hz at the start and the end of the part. */
type Part = [from: number, kick: number, hats: number, clap: number, bass: number, stab: number, open: number, close: number];
const PARTS: Part[] = [
	[BEAT, 0.8, 0, 0, 0.5, 0, 160, 420], // from below, before anything is seen
	[M.city, 1, 0.5, 0, 0.9, 0, 9000, 16000], [M.done, 1, 0.9, 0, 1, 0.8, 16000, 16000], [M.cross, 1, 1, 1, 1, 0.8, 16000, 16000],
	[M.absent, 0, 0, 0, 0, 0, 300, 300], // he is not there: it stops
	[M.past, 0.9, 0.5, 0, 0.9, 0.6, 220, 2600], [M.hit - BEAT / 2, 0, 0, 0, 0, 0, 300, 300],
	[M.hit, 1, 1, 1, 1, 1, 16000, 16000], [M.rise, 0, 0.7, 0, 0.7, 0.7, 6000, 900], [M.net, 0.9, 0.5, 0, 0.8, 0.6, 600, 1500], [M.search, 1, 0.9, 0, 1, 0.5, 1500, 12000],
	[M.found, 1, 1, 1, 1, 1, 16000, 16000], [M.title, 0, 0.4, 0, 0.5, 0.9, 1200, 500], [M.map, 1, 0.8, 0, 0.9, 0.7, 16000, 16000], [M.coast + BEAT, 1, 1, 1, 1, 1, 16000, 16000],
	[M.dive - BEAT / 2, 0.9, 0.5, 0, 0.9, 0.5, 5000, 320], [M.station, 0.95, 0.4, 0, 0.9, 0.6, 320, 420], [M.ride - 2 * BEAT, 1, 0.8, 0, 1, 0.6, 420, 9000], // under ground
	[M.ride, 1, 1, 1, 1, 0.9, 16000, 16000], [M.survey - BEAT / 2, 0, 0.8, 0, 0.8, 0.9, 7000, 2500], [M.checks[0], 1, 1, 1, 1, 0.7, 16000, 16000], [M.acquire, 1, 0.6, 0, 0.8, 0.4, 6000, 1200],
	[M.xray, 0.9, 0.4, 0, 0.8, 0.6, 380, 380], [M.drop, 0, 0.7, 0, 0.9, 0.4, 500, 9000], [M.land + BEAT / 2, 1, 1, 1, 1, 0.8, 16000, 16000], [M.room, 0.9, 0.5, 0, 0.8, 0.5, 700, 450], [M.locked - 2 * BEAT, 0, 0, 0, 0, 0, 300, 300],
	[M.locked, 1, 1, 1, 1, 1, 16000, 16000], [M.end, 1, 0.8, 0, 1, 0.6, 700, 9000], [M.card - BEAT / 2, 0, 0, 0, 0, 0, 300, 300],
];
const part = (t: number) => PARTS.findLast((p) => t >= p[0] - 1e-4) ?? ([0, 0, 0, 0, 0, 0, 160, 160] as Part);
const opening = (t: number) => { const i = PARTS.findLastIndex((p) => t >= p[0]); if (i < 0) return 160; const p = PARTS[i], k = (t - p[0]) / ((PARTS[i + 1]?.[0] ?? M.total) - p[0]); return p[6] * (p[7] / p[6]) ** k; };
const kicks: number[] = [];
{
	const D = 36.71, bassLine = [0, 0, 12, 0, 0, 1, 0, 12, 0, 0, 0, 13, 0, 3, 0, 1], push = [0, 0.7, 0.9, 0.6, 0, 0.8, 0.75, 1, 0, 0.7, 0.55, 1, 0, 0.85, 0.7, 0.6];
	for (let n = 0; n * S16 < M.card; n++) {
		const t = n * S16, q = n % 4, n16 = n % 16, [, kick, hats, clap, bass, stab] = part(t), bar = Math.floor(n / 16);
		if (kick && q === 0) {
			kicks.push(t); const o = phasor(), c = svf('hp', 0.7);
			voice(beat, t, 0.36, (x) => Math.tanh(o(47 + 190 * Math.exp(-x * 62) + 40 * Math.exp(-x * 16)) * 2.1) * Math.exp(-x * 8.5) + c(noise(), 2500) * Math.exp(-x * 420) * 0.35, 0.8 * kick, 0, 0.02);
		}
		if (kick && q) { const o = phasor(), f = svf('lp', 1.1); voice(beat, t, S16, (x) => (o(D * 1.335) * 0.8 + f(noise(), 95) * 2.2) * Math.sin(Math.PI * x / S16) ** 0.7, 0.26 * kick * [0, 0.6, 1, 0.85][q], 0, 0.05); } // the rumble that the kick leaves in the room
		if (bass && push[n16]) {
			const hz = D * 2 * 2 ** (bassLine[n16] / 12), s = saw(), z = saw(), f = svf('lp', 5.5), top = 320 + 900 * (0.5 - 0.5 * Math.cos(t * TAU / (32 * BEAT))) + 500 * rnd();
			voice(beat, t, S16 * 1.15, (x) => Math.tanh(f(s(hz) * 0.7 + z(hz * 1.006) * 0.5, 130 + top * Math.exp(-x * 24)) * 1.7) * Math.exp(-x * 10), 0.3 * bass * push[n16], n % 2 ? 0.12 : -0.12, 0.1);
		}
		if (hats) {
			const f = svf('hp', 0.9), g = svf('bp', 1.5), open = q === 2;
			voice(beat, t, open ? 0.13 : 0.045, (x) => (f(noise(), 7200) + g(noise(), 4300) * 0.4) * Math.exp(-x * (open ? 24 : 95)), hats * (open ? 0.17 : q ? 0.065 : 0.04) * (0.8 + 0.4 * rnd()), open ? 0.12 : n % 2 ? 0.35 : -0.3, 0.08);
		}
		if (clap && n % 8 === 4) { const f = svf('bp', 1.3); voice(beat, t, 0.24, (x) => f(noise(), 1350) * (x < 0.03 ? Math.exp(-(x % 0.01) * 230) : Math.exp(-(x - 0.03) * 19)), 0.44 * clap, 0, 0.55); }
		// a sampled minor chord, off the beat, thrown into an echo that wanders
		if (stab && (n16 === 3 || (n16 === 10 && bar % 2))) [0, 3, 6, 9].forEach((d, e) => {
			const c = (bar % 4 === 3 ? [155.56, 196, 233.08] : [146.83, 174.61, 220]).map((hz) => [saw(), hz] as const), f = svf('lp', 2.2);
			voice(chip, t + d * S16, 0.3, (x) => f(c.reduce((a, [o, hz]) => a + o(hz), 0), 300 + (2100 - 380 * e) * Math.exp(-x * 13)) * Math.exp(-x * 9), 0.17 * stab * 0.52 ** e, [0, 0.6, -0.6, 0.4][e], 0.5);
		});
	}
}

// --- the room and the way out --------------------------------------------------------------
const reverb = (x: Float32Array, tune: number) => {
	const y = new Float32Array(N);
	for (const d0 of [3121, 3407, 2857, 3719, 2593, 4019]) {
		const d = d0 + tune, b = new Float32Array(d); let p = 0, lp = 0;
		for (let i = 0; i < N; i++) { const o = b[p]; lp = o * 0.42 + lp * 0.58; b[p] = x[i] + lp * 0.885; p = (p + 1) % d; y[i] += o / 6; }
	}
	for (const d0 of [605, 480, 371, 245]) { const d = d0 + tune, b = new Float32Array(d); let p = 0; for (let i = 0; i < N; i++) { const o = b[p], v = y[i]; y[i] = o - v * 0.5; b[p] = v + o * 0.5; p = (p + 1) % d; } }
	return y;
};
if (process.env.LEVELS) for (const [name, b] of Object.entries({beat, deep, drive, chip, wet})) { // loudness of each layer, dB RMS per 3 s
	const o: string[] = []; for (let s = 0; s + 3 <= M.total; s += 3) { let e = 0; for (let i = s * SR; i < (s + 3) * SR; i += 4) e += b[0][i] ** 2; o.push((10 * Math.log10(e / (SR * 3 / 4) + 1e-9)).toFixed(0)); } console.log(name.padEnd(6), o.join(' '));
}
/** The drive stands in front of the music. */
const DRIVE = 2.4;
const STOPS = [M.hit, M.locked]; // the breath before he is found
const out = [0, 1].map((c) => {
	const w = reverb(wet[c], c * 31), o = new Float32Array(N), water = svf('lp', 0.8), dive = svf('lp', 1.2), tape = svf('lp', 0.8); let held = 0, last = 0, cut = 160;
	for (let i = 0; i < N; i++) {
		const t = i / SR;
		if (i % 4 === 0) held = Math.round(chip[c][i] * 300) / 300; // 12 kHz and few bits
		let gap = 1; for (const h of STOPS) if (t > h - 0.13 && t < h) gap = 0.06;
		while (last + 1 < kicks.length && kicks[last + 1] <= t) last++;
		const since = t - kicks[last], pump = since >= 0 ? 1 - 0.62 * Math.exp(-since * 9) : 1; // everything else steps back for the kick
		cut += (opening(t) - cut) * 0.0012;
		o[i] = (dive(beat[c][i], cut) * 0.6 + (water(deep[c][i], 1500) * 0.55 + tape(held, 4800) * 0.9 + w[i] * 0.3) * pump + drive[c][i] * DRIVE) * gap;
	}
	return o;
});
for (const o of out) { const f = svf('hp', 0.7); for (let i = 0; i < N; i++) o[i] = f(o[i], 28) * Math.min(1, (N - i) / 4000); }
/** Integrated loudness, ITU-R BS.1770 (48 kHz). */
const lufs = () => {
	const Q = 4800, e = new Float64Array(Math.floor(N / Q));
	for (const o of out) {
		let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
		for (let i = 0; i < e.length * Q; i++) {
			const u = o[i] + 1.69065929318241 * a1 - 0.73248077421585 * a2, v = 1.53512485958697 * u - 2.69169618940638 * a1 + 1.19839281085285 * a2; a2 = a1; a1 = u;
			const w = v + 1.99004745483398 * b1 - 0.99007225036621 * b2, y = w - 2 * b1 + b2; b2 = b1; b1 = w;
			e[Math.floor(i / Q)] += y * y / Q;
		}
	}
	const blocks = Array.from({length: e.length - 3}, (_, i) => (e[i] + e[i + 1] + e[i + 2] + e[i + 3]) / 4), db = (x: number) => -0.691 + 10 * Math.log10(x + 1e-12), mean = (x: number[]) => x.reduce((a, v) => a + v, 0) / x.length;
	const loud = blocks.filter((x) => db(x) > -70), gate = db(mean(loud)) - 10;
	return db(mean(loud.filter((x) => db(x) > gate)));
};
// -14 LUFS, no peak above -2.2 dBFS: gain, then a limiter that looks 5 ms ahead; twice, as limiting costs a little loudness
const TOP = 10 ** (-2.2 / 20);
for (let round = 0; round < 5; round++) {
	const up = 10 ** ((-14 - lufs()) / 20), A = 240; let g = 1;
	const need = new Float32Array(N); for (let i = 0; i < N; i++) need[i] = Math.max(Math.abs(out[0][i]), Math.abs(out[1][i])) * up;
	for (let i = 0; i < N; i++) { let p = need[i]; for (let j = i; j < Math.min(N, i + A); j += 3) p = Math.max(p, need[j]); const want = p > TOP ? TOP / p : 1; g += (want - g) * (want < g ? 0.025 : 0.0003); for (const o of out) o[i] = Math.max(-TOP, Math.min(TOP, o[i] * up * g)); }
}
let peak = 0, bad = 0; for (const o of out) for (const v of o) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); }
if (bad) throw new Error(`${bad} broken samples`);
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) for (const c of [0, 1]) buf.writeInt16LE(Math.round(out[c][i] * 32767), 44 + i * 4 + c * 2);
writeFileSync('public/audio/mix-mission.wav', buf);
console.log('mix-mission.wav', {peak: peak.toFixed(3), lufs: lufs().toFixed(1)});
