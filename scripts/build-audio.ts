/**
 * Synthesises the whole soundtrack from the cues in src/timeline.ts
 *   node scripts/build-audio.ts          -> public/audio/mix.wav         (12 s, station version)
 *   node scripts/build-audio.ts campus   -> public/audio/mix-campus.wav  (15 s, with voice-over and logo card)
 *   node scripts/build-audio.ts search   -> public/audio/mix-search.wav  (21 s, station -> campus -> Building 1)
 *   node scripts/build-audio.ts mission  -> public/audio/mix-mission-beat.wav (109 s, the earlier sound of the long film, now scripts/build-score.ts: the search sounds on a stretched clock and more)
 */
import {readFileSync, writeFileSync} from 'node:fs';
import * as campusVoice from '../src/narration.ts';
import * as searchVoice from '../src/search/narration.ts';
import * as searchOwn from '../src/search/timeline.ts';
import {seenAt} from '../src/search/director.ts';
import {CORNERS, SPIN, VERDICT, speedAt} from '../src/search/ride.ts';
import * as missionCues from '../src/mission/cues.ts';
import * as missionVoice from '../src/mission/narration.ts';
import {checkedAt} from '../src/approach/crowd.ts';
import {FLASHES} from '../src/approach/photo.ts';
import {TILES} from '../src/mission/tiles.ts';
import {S as SURVEY, reached} from '../src/mission/survey.ts';
import {M, SWITCH, clock, rate} from '../src/mission/timeline.ts';
import {JUDGE} from '../src/mission/select.ts';
import {CLEAR, DOWN, FIND, HOLD, LENS, LOOK, MAP, OUT} from '../src/mission/zoom.ts';
import {LOG} from '../src/mission/story.ts';
import {mulberry} from '../src/scene/city.ts';
import {TEARS} from '../src/mission/tear.ts';
import {TICKS, seenFrom} from '../src/mission/xray.ts';
import {AT} from '../src/station/path.ts';
import * as baseTime from '../src/timeline.ts';
import {DURATION, ramp} from '../src/timeline.ts';

const SR = 48000;
const MISSION = process.argv[2] === 'mission';
const SEARCH = process.argv[2] === 'search' || MISSION;
const searchTime = MISSION ? missionCues : searchOwn;
/** Moment of the search film on the clock of this film. */
const on = (t: number) => (MISSION ? missionCues.at(t) : t);
/** Same for a short length starting there. */
const span = (t: number, len: number) => on(t + len) - on(t);
const CAMPUS = process.argv[2] === 'campus' || SEARCH; // versions with voice-over and logo card
const {CUE, OUTRO, SCAN_WINDOWS, SHOTS} = SEARCH ? searchTime : baseTime;
const {NARRATION} = MISSION ? missionVoice : SEARCH ? searchVoice : campusVoice;
/** Extra hits of the search film: arrivals on campus. */
const CHECKS = SEARCH ? searchTime.CUE.checks : [];
const VOICE = MISSION ? 'assets/voice-mission' : SEARCH ? 'assets/voice-search' : 'assets/voice';
const N = SR * (CAMPUS ? OUTRO.end : DURATION);
const bus = () => [new Float32Array(N), new Float32Array(N)];
const dry = bus(), wet = bus(), duckable = bus();
const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const noise = () => rnd() * 2 - 1;

type Fn = (t: number, i: number) => number;
/** Mix a voice: start, length, generator, gain, pan(-1..1 or fn), reverb send. */
const voice = (b: Float32Array[], at: number, len: number, fn: Fn, gain: number, pan: number | Fn = 0, send = 0.2) => {
	const s0 = Math.round(at * SR), n = Math.round(len * SR);
	for (let i = 0; i < n; i++) {
		const k = s0 + i;
		if (k < 0 || k >= N) continue;
		const t = i / SR;
		// 2 ms edges avoid clicks
		const v = fn(t, i) * gain * Math.min(1, i / 96, (n - i) / 96);
		const p = ((typeof pan === 'number' ? pan : pan(t, i)) + 1) * Math.PI / 4;
		const l = v * Math.cos(p), r = v * Math.sin(p);
		b[0][k] += l; b[1][k] += r; wet[0][k] += l * send; wet[1][k] += r * send;
	}
};
/** State variable filter with a moving cutoff. */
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

// --- elements ---------------------------------------------------------------
const impact = (at: number, g = 1) => {
	const o = phasor();
	voice(dry, at, 1.5, (t) => Math.tanh(o(34 + 95 * Math.exp(-t * 17)) * 1.8) * Math.exp(-t * 3.1), 0.85 * g, 0, 0.12);
	const f = svf('lp', 0.8);
	voice(dry, at, 0.7, (t) => f(noise(), 300 + 9500 * Math.exp(-t * 16)) * Math.exp(-t * 8), 0.85 * g, 0, 0.5);
	const m = [211, 317, 463, 742].map(() => phasor());
	voice(dry, at, 1.4, (t) => m.reduce((a, x, i) => a + x([211, 317, 463, 742][i]) * Math.exp(-t * (3 + i * 1.6)), 0), 0.035 * g, 0.2, 0.9);
};
const riser = (end: number, len: number, g = 1) => {
	const f = svf('bp', 1.6), o = saw(), o2 = saw();
	const L = len - 0.07; // a breath of silence lets the hit land
	voice(dry, end - len, L, (t) => { const k = t / len; return (f(noise(), 300 + 6000 * k * k) * 1.2 + (o(70 * 2 ** (k * 2)) + o2(70.7 * 2 ** (k * 2))) * 0.1) * k ** 3 * Math.min(1, (L - t) / 0.03); }, 0.3 * g, (t) => Math.sin(t * 9) * 0.3, 0.35);
};
const blip = (at: number, f: number, g = 0.12, len = 0.06, pan = 0, send = 0.25) => {
	const o = phasor(), o2 = phasor();
	voice(dry, at, len, (t) => (o(f) + 0.3 * o2(f * 2.01)) * Math.exp(-t * 3.5 / len), g, pan, send);
};
const tick = (at: number, g: number, pan: number) => {
	const f = svf('hp', 0.8);
	voice(dry, at, 0.012, (t) => f(noise(), 5200) * Math.exp(-t * 420), g, pan, 0.1);
};
const glitch = (at: number) => {
	let h = 0;
	voice(dry, at, 0.16, (t, i) => { if (i % 90 === 0) h = noise(); return (Math.floor(t * 60) % 3 ? h : 0) * Math.exp(-t * 9); }, 0.13, 0, 0.1);
};
/** Scan wave: air sweep + resonant tone, moving with the visible radius. */
const scanSweep = (at: number, len: number, g: number, side: number) => {
	const a = svf('bp', 2.2), b = svf('lp', 3), s = saw(), s2 = saw(), o = phasor();
	voice(dry, at, len, (t) => {
		const k = t / len, env = Math.min(1, t * 9) * (1 - k) ** 1.3;
		const fr = 500 + 4600 * k ** 0.8;
		return (a(noise(), fr) * 1.1 + b(s(73.4) + s2(73.9), 260 + 2600 * k) * 0.32) * env * (0.8 + 0.2 * Math.sin(TAU * 24 * t));
	}, 0.42 * g, (t) => side * Math.sin(Math.PI * t / len), 0.45);
	voice(dry, at, 1.1, (t) => o(1174 + 20 * Math.sin(t * 30)) * Math.exp(-t * 4.2), 0.17 * g, 0, 0.8); // sonar ping
};

// --- bed ----------------------------------------------------------------------
{
	const f1 = svf('lp', 1.4), f2 = svf('lp', 1.4), f3 = svf('bp', 0.8), f4 = svf('bp', 0.8);
	const L = [36.71, 36.95, 73.42].map(saw), R = [36.62, 37.02, 73.7].map(saw), sub = phasor();
	const fr = [36.71, 36.95, 73.42];
	for (let i = 0; i < N; i++) {
		const t = i / SR;
		const shape = ramp(t, 0, 0.8) * (t > CUE.blackout ? Math.exp(-(t - CUE.blackout) * 11) : 1);
		const cut = 130 + 110 * Math.sin(t * 0.9) + 260 * ramp(t, 6, MISSION ? 79 : SEARCH ? 16 : 11.5);
		const s = sub(36.71) * 0.13;
		duckable[0][i] += (f1(L.reduce((a, o, j) => a + o(fr[j]), 0), cut) * 0.13 + f3(noise(), 900) * 0.012 + s) * shape;
		duckable[1][i] += (f2(R.reduce((a, o, j) => a + o(fr[j] * 1.004), 0), cut) * 0.13 + f4(noise(), 1000) * 0.012 + s) * shape;
	}
}
// pulse: 120 BPM from the first cut
for (let b = CUE.cut2; b < (MISSION ? M.end : CUE.blackout) - 0.01; b += 0.5) {
	if (MISSION && b >= M.locked - 1 && b < M.locked) continue; // the last second before the find holds its breath
	const o = phasor();
	voice(dry, b, 0.32, (t) => Math.tanh(o(46 + 60 * Math.exp(-t * 38)) * 1.5) * Math.exp(-t * 11), 0.24, 0, 0.05);
	for (const [d, g] of [[0.125, 0.05], [0.25, 0.1], [0.375, 0.06]]) tick(b + d, g, d === 0.25 ? 0.25 : -0.3);
	const a = saw(), f = svf('lp', 5);
	const note = [73.42, 73.42, 87.31, 73.42, 65.41, 73.42][Math.round((b - CUE.cut2) * 2) % 6];
	voice(duckable, b + 0.25, 0.22, (t) => f(a(note), 1500 * Math.exp(-t * 15) + 130) * Math.exp(-t * 9), 0.17, 0, 0.15);
}

// --- cues ---------------------------------------------------------------------
blip(CUE.boot, 880, 0.16, 0.05, -0.2); blip(CUE.boot + 0.1, 1318, 0.16, 0.09, 0.2);
{ // map reveal
	const f = svf('bp', 1.5);
	voice(dry, CUE.mapReveal, 1.3, (t) => f(noise(), 700 + 2200 * t) * Math.sin(Math.PI * Math.min(1, t / 1.3)) ** 1.5, 0.22, (t) => t - 0.6, 0.5);
}
// buildings rising: a run of ticks that thickens as the front spreads
for (let i = 0; i < 120; i++) {
	const k = i / 120, at = CUE.riseStart + (CUE.riseEnd - CUE.riseStart) * k ** 0.7;
	tick(at, 0.05 + 0.1 * rnd(), rnd() * 1.6 - 0.8);
	if (i % 6 === 0) blip(at, [587, 698, 880, 1174, 1397][(i / 6) % 5] * (k > 0.5 ? 2 : 1), 0.035, 0.05, rnd() * 1.2 - 0.6, 0.5);
}
{ // structural groan under the rise
	const s = saw(), s2 = saw(), f = svf('lp', 2);
	voice(dry, CUE.riseStart, 2.1, (t) => f(s(36.7 * (1 + t * 0.5)) + s2(37 * (1 + t * 0.5)), 90 + 420 * t) * (t / 2.1) ** 1.3, 0.24, 0, 0.3);
}
if (!SEARCH) SHOTS.slice(1, 4).forEach((s, i) => { impact(s.start, i === 0 ? 1 : 0.85); riser(s.start, i === 0 ? 1.4 : 0.9, i === 0 ? 1 : 0.7); glitch(s.start); });
SCAN_WINDOWS.forEach((s, i) => scanSweep(s.start, Math.min(s.end, CUE.blackout) - s.start, (SEARCH ? [0.9, 0.6, 0.6, 0.6, 0.6, 0.9, 1, 1] : [0.9, 0.7, 1, 1.1])[i], i % 2 ? 0.6 : -0.6));
impact(CUE.pulse, 0.75);
CUE.lockTicks.forEach((t, i) => { blip(t, 1175 + i * 220, 0.17, 0.07, (i - 1) * 0.35); blip(t + 0.05, 1175 + i * 220, 0.08, 0.05, (i - 1) * 0.35); });
[0, 0.085, 0.17].forEach((d) => blip(CUE.locked + d, 1975, 0.2, 0.065, 0, 0.35));
{ const o = phasor(); voice(dry, CUE.locked, 0.5, (t) => o(98) * Math.exp(-t * 7), 0.3, 0, 0.3); }
// readout chatter whenever callouts type on
for (const [a, n] of (MISSION ? [[M.city + 0.4, 14], [M.net + 0.1, 14], [M.found + 0.2, 20], [M.travel + 0.15, 18], [M.cross + 0.6, 12], [M.past + 0.1, 14], [M.hit + 0.3, 18], [M.title + 0.3, 12], [M.roads, 14], [M.rails + 0.5, 10], [M.build, 20], [M.coast, 14], [M.routes + 0.2, 16], [M.choose, 10], [M.station + 0.3, 14], [M.station + AT.gate, 10], [M.ride + 0.6, 9], ...CHECKS.map((c) => [c, 9]), [on(11.4), 8], [M.locked + 0.1, 24], [M.board + 0.4, 20], [M.board + 2.2, 20]] : SEARCH ? [[0.55, 9], [2.75, 9], ...CHECKS.map((c) => [c, 7]), [11.4, 8], [15.3, 18]] : [[0.5, 9], [3.2, 10], [6.3, 9], [9.55, 16]]))
	for (let i = 0; i < n; i++) blip(a + i * 0.045, 2300 + Math.floor(rnd() * 4) * 310, 0.022, 0.018, 0.5, 0.1);
glitch(CUE.blackout + 0.03);
{ const o = phasor(); voice(dry, CUE.blackout, 0.4, (t) => Math.tanh(o(30 + 90 * Math.exp(-t * 30)) * 2) * Math.exp(-t * 9), 0.55, 0, 0.35); }

if (SEARCH) {
	const {cut2, cut5, cut6, checks} = searchTime.CUE, C0 = MISSION ? M.ride : 0, WAY = checks[0] - cut2;
	([[cut2, 1, 1.5, 1], [checks[0], 1, 0.9, 0.8], [checks[1], 0.6, 0.35, 0.5], [checks[2], 0.6, 0.35, 0.5], [checks[3], 0.6, 0.35, 0.5], [checks[4], 0.95, 0.5, 0.8], [CUE.cut4, 0.6, 0.4, 0.5], [cut5, 0.6, 0.6, 0.6], [cut6, 0.9, 0.7, 0.8]] as const)
		.forEach(([at, g, len, r]) => { impact(at, g * 0.62); riser(at, len, r); glitch(at); });
	{ // rolling start in front of the station: tyres and an engine that winds up
		const f = svf('lp', 1.3), g = svf('lp', 3), s = saw();
		voice(dry, C0 + 0.05, 1.95, (t) => (f(noise(), 500 + 700 * t) * 0.7 + g(s(38 + 34 * t * t), 200 + 500 * t) * 0.6) * Math.min(1, t * 5) * (0.4 + 0.35 * t), 0.3, (t) => 0.4 - t * 0.4, 0.2);
	}
	{ // the straight: wind and turbine, following the speed of the camera, chopped by the houses going by
		const a = svf('bp', 0.9), b = svf('lp', 2.5), s = saw(), s2 = saw(), sp = Array.from({length: Math.round(WAY * 100) + 1}, (_, i) => Math.min(1, MISSION ? (speedAt(clock(cut2 + i / 100)) * rate(cut2 + i / 100)) / 330 : speedAt(2 + i / 100) / 700));
		voice(dry, cut2, WAY, (t) => {
			const v = sp[Math.floor(t * 100)], e = Math.min(1, t * 6) * Math.min(1, (WAY - t) / 0.12);
			return (a(noise(), 350 + 3300 * v) * (0.9 + 0.5 * Math.sin(TAU * 13 * t) * v) + b(s(55 + 150 * v) + s2(55.6 + 151 * v), 300 + 2600 * v) * 0.3) * e * (0.25 + 0.75 * v);
		}, 0.42, (t) => Math.sin(t * 5) * 0.35, 0.3);
	}
	// the two big corners: a sliding swish
	CORNERS.forEach((c, i) => { const f = svf('bp', 2.4); voice(dry, on(c) - 0.22, 0.5, (t) => { const k = t / 0.5; return f(noise(), 900 + 3400 * k) * Math.sin(Math.PI * k) ** 2; }, 0.6, (t) => (i ? -1 : 1) * (0.9 - 3.6 * t), 0.3); });
	// whips between buildings: a short swish that crosses the stereo field
	checks.slice(1).forEach((c, i) => {
		const f = svf('bp', 1.8), side = i % 2 ? -1 : 1;
		voice(dry, c - 0.34, 0.44, (t) => { const k = t / 0.44; return f(noise(), 700 + 5200 * Math.sin(Math.PI * k)) * Math.sin(Math.PI * k) ** 2; }, 0.55, (t) => side * (1 - 4.5 * t) * 0.8, 0.25);
	});
	// verdicts: low double tone = no, rising triple = signal
	checks.forEach((c, i) => {
		const at = MISSION ? c + JUDGE : c + VERDICT;
		if (i < 4) { blip(at, 392, 0.12, 0.07, 0.3, 0.2); blip(at + 0.09, 311, 0.12, 0.1, 0.3, 0.2); } else [1175, 1568, 1975].forEach((hz, j) => blip(at + j * 0.075, hz, 0.18, 0.08, 0.2, 0.45));
	});
	// double time: extra kick on the half beat and a running 16th hat while searching outside and in the room
	for (let b = cut2; b < cut6 - 0.01; b += 0.125) {
		if (b >= CUE.cut4 && b < cut5) continue;
		const n = Math.round((b - cut2) * 8); tick(b, n % 2 ? 0.055 : 0.09, n % 4 < 2 ? 0.4 : -0.4);
		if (n % 4 === 2) { const o = phasor(); voice(dry, b, 0.2, (t) => Math.tanh(o(48 + 60 * Math.exp(-t * 40)) * 1.4) * Math.exp(-t * 15), 0.15, 0, 0.05); }
	}
	// storeys unlatch one after another, then slide up and break into blocks
	[0, 1, 2].forEach((i) => {
		const at = on(searchOwn.CUE.lift + i * 0.11), o = phasor(), f = svf('bp', 2.5);
		voice(dry, at, 0.35, (t) => Math.tanh(o(58 + 120 * Math.exp(-t * 40)) * 1.6) * Math.exp(-t * 12), 0.34, (i - 1) * 0.3, 0.3);
		let h = 0;
		voice(dry, at + 0.05, 1.1, (t, k) => { if (k % 60 === 0) h = noise(); const e = Math.sin(Math.PI * Math.min(1, t / 1.1)); return (f(noise(), 500 + 2600 * t * t) * 0.8 + (t > 0.4 && Math.floor(t * 45) % 3 ? h * 0.25 : 0)) * e; }, 0.2, (i - 1) * 0.5, 0.4);
	});
	blip(on(11.35), 1175, 0.14, 0.09, 0.2, 0.5); blip(on(11.35) + 0.09, 1568, 0.14, 0.12, 0.2, 0.5); // the room lights up
	// a ping per person, a low double tone when it is not the one
	seenAt.forEach((seen, i) => {
		const at = on(seen);
		const last = i === seenAt.length - 1, pan = -0.7 + 1.2 * (i / seenAt.length);
		blip(at, last ? 1975 : 1480, last ? 0.2 : 0.13, 0.09, pan, 0.6);
		if (!last && seen < 14.1) { blip(at + 0.35, 392, 0.07, 0.07, pan, 0.2); blip(at + 0.43, 330, 0.07, 0.09, pan, 0.2); }
	});
	{ // light plane reading the body
		const s = saw(), f = svf('bp', 6);
		const L = span(14.6, 0.62);
		voice(dry, on(14.6), L, (t) => f(s(110), 500 + 2600 * (t / L)) * Math.sin(Math.PI * Math.min(1, t / L)), 0.22, (t) => t / L * 0.62 - 0.4, 0.4);
	}
}
/** One jump of the digital zoom: a relay, static while the picture is in blocks, a thin tone that runs down with the line and closes. */
const zoom = (at: number, g: number, pan: number) => {
	const o = phasor(), f = svf('bp', 1.1), q = phasor(); let h = 0;
	voice(dry, at, 0.09, (t) => Math.tanh(o(150 + 420 * Math.exp(-t * 90)) * 1.6) * Math.exp(-t * 42), 0.30 * g, pan * 0.5, 0.15);
	voice(dry, at, CLEAR, (t, i) => { if (i % 14 === 0) h = noise(); return (h * 0.6 + f(noise(), 3400) * 0.8) * (Math.floor(t * 60) % 3 ? 1 : 0.45) * (1 - t / CLEAR) ** 0.7; }, 0.20 * g, pan, 0.12);
	voice(dry, at + HOLD, CLEAR - HOLD, (t) => q(2900 - 5200 * t) * Math.sin(Math.PI * Math.min(1, t / (CLEAR - HOLD))) ** 0.6, 0.07 * g, pan, 0.3);
	blip(at + CLEAR, 1760, 0.07 * g, 0.05, pan, 0.4);
};
if (MISSION) {
	// the picture tears sideways: a rip of held noise that crosses from one side to the other
	TEARS.forEach(({at, k, dir}) => {
		const f = svf('bp', 1.3), L = 0.07 + 0.09 * k; let h = 0;
		voice(dry, at, L, (t, i) => { if (i % 22 === 0) h = noise(); return (h * 0.7 + f(noise(), 2600 + 2400 * (t / L)) * 0.8) * (Math.floor(t * 90) % 3 === 1 ? 0.25 : 1) * (1 - t / L) ** 0.5; }, 0.06 + 0.14 * k, (t) => dir * (1.6 * t / L - 0.8), 0.1);
	});
	[...DOWN, ...FIND, ...OUT, ...MAP, ...LENS, ...LOOK].forEach((at, i) => zoom(at, 0.7, i % 2 ? 0.3 : -0.3));
	// logos: one soft chord that rises and dies away with them
	[587.33, 880, 1174.66].forEach((hz, i) => { const a = phasor(), b = phasor(); voice(dry, M.logo + 0.1, 1.9, (t) => (a(hz) + 0.35 * b(hz * 2.003) * Math.exp(-t * 4)) * Math.min(1, t / 0.25) * Math.exp(-t * 2.4), 0.09, (i - 1) * 0.4, 0.8); });
	// the log: a soft key per line, two notes for a finding
	LOG.forEach((l) => { for (let i = 0; i < Math.min(12, l.text.length); i++) tick(l.at + i / 34 * (l.text.length / 12), 0.07, -0.1 + rnd() * 0.2); if (l.hot) [880, 1318.5].forEach((hz, i) => blip(l.at + i * 0.07, hz, 0.09, 0.12, 0, 0.5)); });
	{ // the crossing as it is: the hush of a crowd, steps, a ring that runs out and a note for those it passes; then nothing, low and flat
		const L = M.past - M.cross, a = svf('bp', 0.9), b = svf('bp', 1.4), c = svf('lp', 0.9);
		impact(M.cross, 0.7);
		voice(dry, M.cross, L, (t) => (a(noise(), 520 + 140 * Math.sin(t * 2.3)) * (0.8 + 0.2 * Math.sin(t * 11 + 3 * Math.sin(t * 5))) + b(noise(), 1500) * 0.22 + c(noise(), 160) * 1.2) * Math.min(1, t * 3) * (1 - 0.8 * ramp(t, M.absent - M.cross - 0.05, M.absent - M.cross)), 0.2, (t) => Math.sin(t * 0.8) * 0.4, 0.4);
		for (let i = 0; i < 90; i++) { const f = svf('bp', 2), hz = 1500 + 900 * rnd(); voice(dry, M.cross + 0.1 + (M.absent - M.cross - 0.2) * rnd(), 0.09, (t) => f(noise(), hz) * Math.exp(-t * 55), 0.05 + 0.08 * rnd(), rnd() * 1.8 - 0.9, 0.3); }
		scanSweep(M.sweep, M.absent - M.sweep, 0.8, 0.6);
		checkedAt.forEach((at, i) => { if (i % 6 === 0) blip(at, [587, 698, 880, 1047][i % 4], 0.05, 0.05, rnd() * 1.6 - 0.8, 0.5); });
		impact(M.absent, 0.9); [220, 207.65].forEach((hz, i) => { const o = phasor(), q = saw(), f = svf('lp', 2); voice(dry, M.absent + i * 0.24, 0.34, (t) => (o(hz) + f(q(hz / 2), 700) * 0.6) * Math.exp(-t * 6), 0.3, 0, 0.5); });
	}
	{ // the record runs back: the crowd played backwards, a tape that speeds up and slows, then he is in it
		const L = M.hit - M.past, a = svf('bp', 1.5), b = svf('lp', 3), s1 = saw(), s2 = saw();
		impact(M.past, 0.55); glitch(M.past);
		voice(dry, M.past, L - 0.06, (t) => { const k = t / L, v = Math.sin(Math.PI * k ** 0.85) ** 0.8, fl = 0.5 + 0.5 * Math.sin(TAU * (5 + 13 * v) * t); return (a(noise(), 600 + 3600 * v) * (0.35 + 0.9 * fl) + b(s1(90 + 420 * v) + s2(91 + 424 * v), 400 + 2600 * v) * 0.3) * (0.15 + v); }, 0.36, (t) => Math.sin(t * 5) * 0.6, 0.35);
		for (let i = 0; i < 70; i++) { const k = i / 70, at = M.past + 0.1 + (L - 0.2) * k; const f = svf('bp', 3); voice(dry, at, 0.07, (t) => f(noise(), 2600 - 1200 * k) * (t / 0.07) ** 3, 0.22, i % 2 ? 0.4 : -0.4, 0.2); }
		riser(M.hit, 1.4, 0.9); impact(M.hit, 1); [1175, 1568, 1975].forEach((hz, j) => blip(M.hit + 0.02 + j * 0.08, hz, 0.18, 0.12, 0.2, 0.7));
		// after him: his steps, quicker and quicker, a tone that climbs with the camera
		for (let t = M.hit + 0.35; t < M.rise - 0.1; t += t < M.follow ? 0.375 : 0.125) { const h = svf('bp', 2), o = phasor(); voice(dry, t, 0.13, (x) => (h(noise(), 2000) * 0.8 + o(92) * 0.5) * Math.exp(-x * 42), 0.24, 0, 0.45); }
		riser(M.rise, 1.9, 0.8);
	}
	{ // the logos: a wide open chord and the hush of nothing, drawn in by the first scan
		const s = [73.42, 110, 146.83, 220.5].map(saw), f = svf('lp', 1.1), g = svf('bp', 0.7);
		voice(dry, 0, M.city + 0.1, (t) => (f(s.reduce((a, o, i) => a + o([73.42, 110, 146.83, 220.5][i]), 0), 170 + 260 * t) * 0.2 + g(noise(), 5200) * 0.05) * ramp(t, 0, 1) * (1 - ramp(t, M.city - 0.2, M.city + 0.1)), 0.5, (t) => Math.sin(t) * 0.3, 0.8);
		riser(M.city, 1.6, 0.8); impact(M.city, 1); glitch(M.city);
	}
	// the real town breaks through: a torn piece of signal, open air for a moment, gone
	FLASHES.forEach((at, i) => {
		glitch(at); const f = svf('bp', 0.7), g = svf('lp', 0.8); let h = 0;
		voice(dry, at, 0.3, (t, k) => { if (k % 9 === 0) h = noise(); return (f(noise(), 1500) * 0.7 + g(noise(), 420) * 0.9 + h * (t < 0.07 || t > 0.17 ? 0.5 : 0.06)) * Math.sin(Math.PI * Math.min(1, t / 0.3)) ** 0.4; }, 0.24, i % 2 ? 0.25 : -0.25, 0.1);
	});
	// Shibuya is put together within a second: one wash, a rung of a ladder for every wave, the pieces rattling into place behind them
	{
		const L = M.done - M.city, f = svf('bp', 1.2), e = mulberry(650), s = saw(), s2 = saw(), g = svf('lp', 2); let h = 0, on = 1;
		scanSweep(M.city, L, 0.9, -0.6);
		([[M.streets, 587.33], [M.things, 783.99], [M.frames, 880], [M.life, 1174.66]] as const).forEach(([at, hz], i) => blip(at + 0.02, hz, 0.15, 0.12, i % 2 ? 0.35 : -0.35, 0.7));
		voice(dry, M.city, L, (t, i) => { if (i % 14 === 0) h = noise(); if (i % 1600 === 0) on = e() < 0.7 ? 1 : 0.15; return f(h, 2600 + 2600 * t) * on * Math.sin(Math.PI * t / L) ** 0.7; }, 0.12, (t) => Math.sin(t * 9) * 0.6, 0.15); // what is still being sent
		voice(dry, M.frames, 0.8, (t) => { const k = t / 0.8; return g(s(36.7 * (1 + k)) + s2(37 * (1 + k)), 100 + 900 * k) * Math.sin(Math.PI * k ** 0.8) ** 0.9; }, 0.3, 0, 0.35);
		for (let j = 0; j < 150; j++) { const t = M.city + 0.95 * L * (j / 150) ** 0.8; tick(t, 0.04 + 0.07 * rnd(), rnd() * 1.8 - 0.9); }
	}
	riser(M.done, 0.6, 0.5); impact(M.done, 0.9); [1175, 1568, 1975].forEach((hz, j) => blip(M.done + j * 0.08, hz, 0.17, 0.12, 0.2, 0.7));
	for (let b = M.city; b < M.travel - 0.01; b += 0.5) { if (b >= M.absent && b < M.hit) continue; // it holds its breath while he is lost // the briefing's walk, already in step
		const n = Math.round((b - M.city) * 2), o = phasor(), a = saw(), f = svf('lp', 4), hz = [73.42, 73.42, 87.31, 65.41][(n >> 1) % 4];
		if (n % 2 === 0 || b >= M.done) voice(dry, b, 0.4, (t) => Math.tanh(o(44 + 55 * Math.exp(-t * 34)) * 1.4) * Math.exp(-t * 9), 0.2, 0, 0.1);
		voice(duckable, b + 0.25, 0.22, (t) => f(a(hz), 1100 * Math.exp(-t * 12) + 120) * Math.exp(-t * 8), 0.14, 0, 0.25);
		for (const [d, g] of [[0.25, 0.07], [0.375, 0.04]]) tick(b + d, g, d === 0.25 ? 0.3 : -0.3);
	}
	{ // straight up: air and a tone that climb together and thin out
		const L = M.search - 0.6 - M.rise, a = svf('bp', 1.1), b = svf('lp', 3), s = saw(), s2 = saw();
		impact(M.rise, 0.85); glitch(M.rise);
		voice(dry, M.rise, L, (t) => { const k = t / L; return (a(noise(), 400 + 5200 * k ** 0.7) * 1.1 + b(s(55 * 2 ** (2.8 * k)) + s2(55.5 * 2 ** (2.8 * k)), 300 + 2600 * k) * 0.32) * Math.min(1, t * 8) * (1 - k) ** 0.8; }, 0.5, (t) => Math.sin(t * 3) * 0.45, 0.45);
	}
	{ // the railways run out over the map: a wash and a crowd of small bells
		scanSweep(M.net, 2.2, 0.7, 0.6);
		for (let j = 0; j < 90; j++) { const t = M.net + 2.2 * (j / 90) ** 0.6; tick(t, 0.05 + 0.07 * rnd(), rnd() * 1.8 - 0.9); if (j % 5 === 0) blip(t, [587, 698, 880, 1047, 1175, 1397][Math.floor(rnd() * 6)] * 2, 0.04, 0.06, rnd() * 1.8 - 0.9, 0.8); }
	}
	{ // the search: a pulse that quickens as it nears the station, then three finds and the choice
		const L = M.found - M.search; impact(M.search, 0.45);
		for (let t = 0, i = 0; t < L - 0.06; i++, t += 0.17 - 0.11 * (t / L)) blip(M.search + t, 620 + 900 * (t / L) + (i % 2) * 110, 0.09, 0.05, Math.sin(i * 1.3) * 0.7, 0.4);
		riser(M.found, 1.6, 0.7); impact(M.found, 0.8); [1175, 1568, 1975].forEach((hz, j) => blip(M.found + j * 0.075, hz, 0.18, 0.09, -0.2, 0.5));
		[0.1, 0.28, 0.46].forEach((d, i) => { blip(M.found + d + 0.15, 784 + i * 98, 0.12, 0.09, i * 0.4 - 0.4, 0.5); for (let j = 0; j < 10; j++) tick(M.found + d + 0.15 + j * 0.05, 0.05, i * 0.4 - 0.4); });
		impact(M.take, 0.6); [1175, 1568].forEach((hz, j) => blip(M.take + j * 0.09, hz, 0.18, 0.1, 0.3, 0.5));
	}
	{ // along the railway: up, a rush with the beat of rail joints in it, down on Tsujido; a chime per station
		const A = M.travel, L = M.arrive - A, a = svf('bp', 1), b = svf('lp', 2.6), s = saw(), s2 = saw(), c = svf('lp', 1.4);
		impact(A, 0.6);
		voice(dry, A, L - 0.06, (t) => { const k = t / L, v = Math.sin(Math.PI * Math.min(1, k * 1.02)) ** 0.8; return (a(noise(), 500 + 3600 * v) * 1.1 + b(s(60 + 150 * v) + s2(60.7 + 151 * v), 300 + 2400 * v) * 0.32 + c(noise(), 260) * 1.3 * (Math.floor(t * 16) % 4 < 2 ? 1 : 0.35)) * v; }, 0.46, (t) => Math.sin(t * 2.1) * 0.5, 0.35);
		[0.95, 1.35, 1.85, 2.4, 2.65].forEach((d, i) => blip(A + d, [1175, 1319, 1480, 1760, 1975][i], 0.13, 0.12, i * 0.25 - 0.5, 0.7));
	}
	// title: one hit, then the briefing walks in half time
	riser(M.title, 0.8, 0.5); impact(M.title, 0.7); glitch(M.title); riser(M.map, 1.2, 0.6); impact(M.map, 0.5); glitch(M.map);
	for (let b = M.map; b < M.dive - 0.3; b += 1) {
		const o = phasor(), a = saw(), f = svf('lp', 4), hz = [73.42, 87.31, 65.41, 73.42][Math.round(b - M.map) % 4];
		voice(dry, b, 0.4, (t) => Math.tanh(o(44 + 55 * Math.exp(-t * 34)) * 1.4) * Math.exp(-t * 9), 0.2, 0, 0.1);
		voice(duckable, b + 0.5, 0.4, (t) => f(a(hz), 900 * Math.exp(-t * 9) + 120) * Math.exp(-t * 6), 0.15, 0, 0.3);
		for (const [d, g] of [[0.25, 0.04], [0.5, 0.08], [0.75, 0.05]]) tick(b + d, g, d === 0.5 ? 0.3 : -0.3);
	}
	// each layer of the map: a wash that opens and a note, one step higher every time
	[M.roads, M.rails, M.build, M.coast].forEach((at, i) => {
		const f = svf('bp', 1.7), side = i % 2 ? 1 : -1;
		voice(dry, at, 1.6, (t) => { const k = t / 1.6; return f(noise(), 500 + (2200 + i * 500) * k) * Math.sin(Math.PI * k ** 0.6) ** 1.4; }, 0.26, (t) => side * (0.7 - t * 0.8), 0.45);
		blip(at, [587.33, 698.46, 880, 1174.66][i], 0.14, 0.16, side * 0.3, 0.8);
	});
	// three routes are drawn, one is taken
	[0.2, 0.5, 0.8].forEach((d, i) => { blip(M.routes + d, 784 + i * 98, 0.12, 0.09, i * 0.4 - 0.4, 0.5); for (let j = 0; j < 14; j++) tick(M.routes + d + j * 0.07, 0.05, i * 0.4 - 0.4); });
	impact(M.choose, 0.45); [1175, 1568].forEach((hz, j) => blip(M.choose + j * 0.09, hz, 0.18, 0.1, 0.3, 0.5));
	{ // the dive: wind that rises in level and falls in pitch, cut off on the ground
		const L = M.station - M.dive, a = svf('bp', 1.1), b = svf('lp', 3), s = saw(), s2 = saw();
		voice(dry, M.dive, L - 0.05, (t) => { const k = t / L; return (a(noise(), 700 + 3800 * Math.sin(Math.PI * k * 0.75)) * 1.2 + b(s(330 * 2 ** (-2.4 * k)) + s2(333 * 2 ** (-2.4 * k)), 400 + 2400 * k) * 0.28) * Math.min(1, t * 4) * (0.3 + 0.9 * k * k); }, 0.42, (t) => Math.sin(t * 6) * 0.4, 0.3);
		impact(M.station, 0.7); glitch(M.station);
	}
	{ // the station: a train running through, steps that ring on the stairs and in the passage, the gate, the way out
		const f = svf('lp', 1.2), g = svf('bp', 1.4), A = M.station, L = 2.6;
		voice(dry, A + 0.05, L, (t) => (f(noise(), 240) * 1.5 + g(noise(), 1500) * 0.28) * Math.sin(Math.PI * t / L) ** 0.8 * (0.72 + 0.28 * Math.sin(TAU * 5.3 * t)), 0.34, (t) => 0.7 - t * 0.5, 0.35);
		for (let t = 0.1, i = 0; t < AT.end - 0.1; i++, t += t > AT.foot && t < AT.top ? 0.125 : 0.25) { const h = svf('bp', 2), o = phasor(); voice(dry, A + t, 0.14, (x) => (h(noise(), 1900 + (i % 2) * 400) * 0.8 + o(92) * 0.5) * Math.exp(-x * 42), 0.2, i % 2 ? 0.15 : -0.15, t > AT.foot && t < AT.out ? 0.8 : 0.25); }
		[0, 0.11].forEach((d) => blip(A + AT.gate - 0.12 + d, 2093, 0.15, 0.07, 0.15, 0.6));
		for (let b = A; b < M.ride - 0.01; b += 1) { const o = phasor(), a = saw(), q = svf('lp', 4), hz = [73.42, 87.31, 65.41][Math.round(b - A) % 3]; voice(dry, b, 0.4, (t) => Math.tanh(o(44 + 55 * Math.exp(-t * 34)) * 1.4) * Math.exp(-t * 9), 0.2, 0, 0.1); voice(duckable, b + 0.5, 0.4, (t) => q(a(hz), 900 * Math.exp(-t * 9) + 120) * Math.exp(-t * 6), 0.15, 0, 0.3); }
		riser(M.ride, 0.9, 0.5); impact(M.ride, 0.45);
	}
	// camera modes: blocks flip over, then the hum of the new eye
	[M.thermal, M.night, M.normal].forEach((at, i) => {
		let h = 0; voice(dry, at - SWITCH / 2, SWITCH, (t, k) => { if (k % (40 + i * 25) === 0) h = noise(); return Math.floor(t * 50) % 2 ? h : h * 0.3; }, 0.12, (t) => 0.5 - t * 2.4, 0.2);
		blip(at + SWITCH / 2, [1568, 1318, 1760][i], 0.13, 0.07, 0, 0.4);
		if (i < 2) { const o = phasor(), q = phasor(); voice(dry, at + 0.2, 1.1, (t) => (o([196, 247][i]) + 0.5 * q([197.5, 249][i])) * Math.sin(Math.PI * t / 1.1) * (0.7 + 0.3 * Math.sin(TAU * [9, 15][i] * t)), 0.07, 0, 0.4); }
	});
	{ // over the campus: pulled up, the wave runs out and climbs, a note per building
		const A = M.survey, f = svf('bp', 1.3), g = svf('bp', 1.3), s = saw(), h = svf('lp', 3);
		voice(dry, A, 1.5, (t) => { const k = t / 1.5; return (f(noise(), 500 + 3600 * k) + h(s(60 * 2 ** (1.6 * k)), 300 + 1500 * k) * 0.4) * Math.sin(Math.PI * k ** 0.8) ** 1.3; }, 0.42, (t) => 0.5 - t * 0.6, 0.4);
		impact(A + SURVEY.scan, 0.6); scanSweep(A + SURVEY.scan, SURVEY.sweep, 1, 0.5);
		for (let i = 0; i < 11; i++) blip(A + reached(110 - i * 21, 15, 20), [587, 698, 880, 1047, 1175][i % 5] * (i > 5 ? 2 : 1), 0.08, 0.07, 0.6 - i * 0.12, 0.6);
		// Building 1 is chosen: a hit under the chime, a rising hum, then the drop
		impact(M.chosen, 0.7); { const o = phasor(), q = phasor(), L = M.acquire - M.chosen; voice(dry, M.chosen, L, (t) => (o(147) + 0.6 * q(220.5)) * Math.sin(Math.PI * t / L) * (0.75 + 0.25 * Math.sin(TAU * 8 * t)), 0.08, 0, 0.5); }
		// the lock: three beeps and a double note; the look through the walls: a hum that sinks with the plane, a ping per warm body, a shimmer while it stands
		TICKS.forEach((at, i) => { blip(at, 1320 + i * 220, 0.09, 0.16, 0, 0.3); tick(at, 0.25, 0); });
		impact(M.target, 0.95); glitch(M.target); blip(M.target, 1975, 0.1, 0.16, 0, 0.4); blip(M.target + 0.1, 1975, 0.22, 0.16, 0, 0.5);
		impact(M.xray, 0.6); { const q = svf('bp', 5), n = svf('bp', 1.4), s1 = saw(), L = 1.45; voice(dry, M.xray, L, (t) => { const k = t / L; return (q(s1(82), 3200 * 2 ** (-3.2 * k)) * 1.2 + n(noise(), 5200 - 4300 * k) * 0.35) * Math.sin(Math.PI * k ** 0.7) ** 0.8; }, 0.4, (t) => 0.5 * Math.sin(t * 4), 0.4); }
		seenFrom.forEach((at, i) => blip(at, [1175, 1319, 1480, 1568, 1760, 1975, 2349][i], 0.16, 0.09, -0.6 + i * 0.2, 0.7));
		{ const a = phasor(), b = phasor(), A2 = M.xray + 1.4, L = M.drop - A2; voice(dry, A2, L, (t) => (a(294) + 0.7 * b(441.5)) * Math.sin(Math.PI * t / L) * (0.7 + 0.3 * Math.sin(TAU * 6 * t)), 0.06, 0, 0.6); }
		{ const L = M.land - M.drop; voice(dry, M.drop, L, (t) => { const k = t / L; return g(noise(), 4200 - 3300 * k) * k ** 1.2 * (1 - k ** 12); }, 0.55, (t) => t * 0.35 - 0.3, 0.3); }
	}
	{ // the roll on the straight: air that swells and goes once round the head
		const [a, b] = SPIN.map(on), L = b - a, f = svf('bp', 1.6), g = svf('lp', 3), s = saw();
		voice(dry, a, L, (t) => { const k = t / L, e = Math.sin(Math.PI * k) ** 1.5; return (f(noise(), 500 + 3200 * e) * 1.1 + g(s(70 + 90 * e), 300 + 900 * e) * 0.35) * e; }, 0.5, (t) => Math.sin(TAU * t / L) * 0.9, 0.4);
	}
	// dossier: a hit, then every piece lands with a knock; stickers are stamped
	impact(M.board, 0.8); riser(M.board, 0.9, 0.9); glitch(M.board);
	TILES.forEach((d, i) => {
		if (i === 0) return; const at = M.board + d, stamp = i > 8, pan = [0, 0.6, 0.4, -0.7, -0.4, 0, 0.8, 0.4, 0.8, -0.4, 0.2, 0.5][i], o = phasor(), f = svf('bp', 1.2);
		voice(dry, at, 0.16, (t) => (Math.tanh(o((stamp ? 62 : 120) + 90 * Math.exp(-t * 60)) * 1.6) * 0.8 + f(noise(), stamp ? 1400 : 2600) * 0.9) * Math.exp(-t * (stamp ? 18 : 34)), stamp ? 0.42 : 0.2, pan, 0.3);
		if (!stamp) blip(at + 0.02, 1175 + (i % 4) * 196, 0.06, 0.05, pan, 0.4);
	});
	for (let i = 0; i < 24; i++) blip(M.board + TILES[5] + 0.25 + i * 0.05, 440 + i * 40, 0.03, 0.03, 0, 0.2); // the bars grow
	// the last shot: keys, then a pull that climbs faster and faster and is cut off at the glass
	impact(M.end, 0.6); glitch(M.end);
	for (let i = 0; i < 22; i++) tick(M.end + 0.25 + i * 0.075 + 0.03 * rnd(), 0.09 + 0.06 * rnd(), rnd() * 0.5 - 0.25);
	[0.3, 0.6, 0.9].forEach((d, i) => blip(M.end + d, 880 + i * 220, 0.08, 0.07, 0, 0.4));
	{ const L = M.card - M.end - 0.75, f = svf('bp', 1.2), g = svf('lp', 3), s = saw(), s2 = saw(); voice(dry, M.end + 0.65, L, (t) => { const k = t / L, hz = 55 * 2 ** (3.4 * k * k); return (f(noise(), 400 + 6200 * k * k) * 0.9 + g(s(hz) + s2(hz * 1.007), 250 + 3600 * k * k) * 0.35) * k ** 1.7; }, 0.55, (t) => Math.sin(t * (3 + 5 * t / L)) * 0.35, 0.35); }
}
if (CAMPUS) {
	// logo card: soft low swell, then one note per mark
	const T = OUTRO.start, f = svf('lp', 1.2), s = [73.42, 73.8, 110, 146.83].map(saw), sub = phasor();
	voice(dry, T, 3, (t) => (f(s.reduce((a, o, i) => a + o([73.42, 73.8, 110, 146.83][i]), 0), 180 + 500 * ramp(t, 0, 1.2)) * 0.16 + sub(36.71) * 0.3) * ramp(t, 0, 0.35) * (1 - ramp(t, 1.9, 2.95)), 0.8, 0, 0.5);
	([[0.25, 587.33], [0.5, 880], [0.75, 1174.66]] as const).forEach(([d, hz], i) => {
		const a = phasor(), b = phasor();
		voice(dry, T + d, 1.6, (t) => (a(hz) + 0.35 * b(hz * 2.003) * Math.exp(-t * 4)) * Math.exp(-t * 2.8), 0.13, (i - 1) * 0.4, 0.9);
	});
}

// --- space and master -----------------------------------------------------------
const reverb = (x: Float32Array, tune: number) => {
	const y = new Float32Array(N);
	for (const d0 of [1557, 1617, 1491, 1422, 1277, 1356]) {
		const d = Math.round((d0 * SR) / 44100 * 1.35) + tune, buf = new Float32Array(d); let p = 0, lp = 0;
		for (let i = 0; i < N; i++) { const o = buf[p]; lp = o * 0.72 + lp * 0.28; buf[p] = x[i] + lp * 0.85; p = (p + 1) % d; y[i] += o / 6; }
	}
	for (const d0 of [556, 441, 341, 225]) {
		const d = d0 + tune, buf = new Float32Array(d); let p = 0;
		for (let i = 0; i < N; i++) { const o = buf[p], v = y[i]; y[i] = o - v * 0.5; buf[p] = v + o * 0.5; p = (p + 1) % d; }
	}
	return y;
};
const out = [0, 1].map((c) => {
	const w = reverb(wet[c], c * 23), o = new Float32Array(N);
	const hits = [CUE.cut2, CUE.cut3, CUE.cut4, ...(SEARCH ? [searchTime.CUE.cut5, searchTime.CUE.cut6, ...CHECKS] : []), ...(MISSION ? [M.city, M.done, M.cross, M.absent, M.past, M.hit, M.rise, M.found, M.travel, M.title, M.map, M.choose, M.station, M.ride, M.board, M.end] : []), CUE.pulse];
	for (let i = 0; i < N; i++) {
		const t = i / SR; let duck = 0.8, gap = 1;
		for (const h of hits) if (t > h - 0.07 && t < h) gap = Math.min(gap, 0.12 + 0.88 * Math.max(0, 1 - (t - h + 0.07) / 0.025));
		for (const h of hits) if (t >= h) duck = Math.min(duck, 0.8 - 0.65 * Math.exp(-(t - h) * 5));
		if (t >= CUE.cut2) duck *= 1 - 0.3 * Math.exp(-((t - 3) % 0.5) * 9);
		o[i] = (dry[c][i] + duckable[c][i] * duck + w[i] * 0.45) * gap;
	}
	return o;
});
// voice-over: cleaned up, slightly forward, with everything else pulled down under it
if (CAMPUS) {
	const vo = new Float32Array(N), duck = new Float32Array(N).fill(1);
	for (const l of NARRATION) {
		const b = readFileSync(`${VOICE}/${l.id}.wav`), n = (b.length - 44) >> 1, s0 = Math.round(l.at * SR);
		const hp = svf('hp', 0.7), pres = svf('bp', 0.9);
		let sum = 0, c = 0;
		const x = Float32Array.from({length: n}, (_, i) => { const v = b.readInt16LE(44 + i * 2) / 32768, h = hp(v, 95); return h + pres(h, 3000) * 0.35; });
		for (const v of x) if (Math.abs(v) > 0.01) { sum += v * v; c++; }
		const g = 0.2 / Math.sqrt(sum / c); // same loudness for every line
		for (let i = 0; i < n && s0 + i < N; i++) vo[s0 + i] += Math.tanh(x[i] * g * 1.25) * 0.95;
		for (let i = 0; i < N; i++) { const t = i / SR - l.at; duck[i] = Math.min(duck[i], 1 - 0.6 * ramp(t, -0.08, 0) * (1 - ramp(t, n / SR, n / SR + 0.3))); }
	}
	const room = reverb(vo, 11);
	// voice against everything else, 300-3400 Hz (where speech is understood)
	const inBand = (x: (i: number) => number, a: number, b: number) => { const h = svf('hp', 0.7), l = svf('lp', 0.7); let e = 0; for (let i = a; i < b; i++) e += l(h(x(i), 300), 3400) ** 2; return 10 * Math.log10(e / (b - a)); };
	for (const l of NARRATION) {
		const a = Math.round(l.at * SR), b = a + ((readFileSync(`${VOICE}/${l.id}.wav`).length - 44) >> 1);
		console.log(l.id, 'voice over bed:', (inBand((i) => vo[i], a, b) - inBand((i) => (out[0][i] + out[1][i]) / 2 * duck[i] * 0.85, a, b)).toFixed(1), 'dB');
	}
	out.forEach((o) => { for (let i = 0; i < N; i++) o[i] = o[i] * duck[i] * 0.85 + vo[i] + room[i] * 0.05; });
}
// soft-knee drive, then peak normalise to -1.2 dBFS
let peak = 0;
for (const o of out) for (let i = 0; i < N; i++) { o[i] = Math.tanh(o[i] * 1.05) * Math.min(1, (N - i) / 1500); peak = Math.max(peak, Math.abs(o[i])); }
if (SEARCH) { // denser film: hold the few loudest hits down so the voice keeps its level
	const x = out.map((o) => o.slice()), A = 240, T = 0.62; let g = 1;
	for (let i = 0; i < N; i++) {
		let p = 0; for (let j = i; j < Math.min(N, i + A); j += 4) p = Math.max(p, Math.abs(x[0][j]), Math.abs(x[1][j]));
		const want = p > T ? T / p : 1; g += (want - g) * (want < g ? 0.02 : 0.0002);
		for (const c of [0, 1]) out[c][i] = Math.max(-T * 1.06, Math.min(T * 1.06, x[c][i] * g));
	}
	peak = T * 1.06;
}
const gain = (SEARCH ? 0.79 : 0.87) / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) for (const c of [0, 1]) buf.writeInt16LE(Math.round(out[c][i] * gain * 32767), 44 + i * 4 + c * 2);
writeFileSync(`public/audio/${MISSION ? 'mix-mission-beat' : SEARCH ? 'mix-search' : CAMPUS ? 'mix-campus' : 'mix'}.wav`, buf);
console.log('mix.wav', {peakBeforeNormalise: peak.toFixed(3)});
