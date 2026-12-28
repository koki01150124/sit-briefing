/**
 * Sound of the long film: the voice of Claude over the radio (src/mission/narration.ts, assets/voice-mission/), an old disk and water, over a deep beat of its own.
 *   node scripts/build-voice-gemini.ts use Vindemiatrix mission   (only when the words change)
 *   node scripts/build-sound.ts                                   -> public/audio/mix-mission.wav
 * Every moment is taken from the film itself and brought to the clock of the screen (`on`), so after a change of tempo it is enough to run this again.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {setTransit} from '../src/approach/transit.ts';
import {FLASHES} from '../src/approach/photo.ts';
import {FLY} from '../src/approach/path.ts';
import {ADOPTED, DIVE, FALLEN, LOCK, SLOT, setCampus} from '../src/mission/campus.ts';
import {LINES} from '../src/mission/narration.ts';
import {TEARS} from '../src/mission/tear.ts';
import {M as F, PACE} from '../src/mission/timeline.ts';
import {CHOSEN, FROM, LEN, filmTime, lengthOf, metres, setWalk} from '../src/mission/walk.ts';
import {INTO, STEPS, jumps} from '../src/mission/zoom.ts';
import {AT, SKINS, speed, walked} from '../src/station/path.ts';

setTransit('AC'); setWalk(CHOSEN); setCampus(ADOPTED);
const SR = 48000, TAU = Math.PI * 2, FPS = 30, FRAMES = Math.floor((lengthOf(CHOSEN, ADOPTED) * FPS) / PACE), END = FRAMES / FPS, N = Math.round(END * SR);
/** Moment of the film at a second of the screen, and back. */
const film = (s: number) => filmTime(s * PACE, CHOSEN, ADOPTED);
const TABLE = Array.from({length: Math.ceil(END * 240) + 1}, (_, i) => film(i / 240));
const on = (T: number) => { let a = 0, b = TABLE.length - 1; while (a < b) { const m = (a + b) >> 1; if (TABLE[m] < T - 1e-6) a = m + 1; else b = m; } return a / 240; };
/** Is this moment shown at all, or left out of the film? */
const shown = (T: number) => Math.abs(film(on(T)) - T) < 0.03;

type Bus = [Float32Array, Float32Array];
const bus = (): Bus => [new Float32Array(N), new Float32Array(N)];
const fx = bus(), air = bus(), wet = bus(), said = bus(), key = bus(), blow = bus();
let seed = 7;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), noise = () => rnd() * 2 - 1;
const cl = (v: number) => Math.min(1, Math.max(0, v)), sm = (a: number, b: number, v: number) => { const k = cl((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const curve = (p: [number, number][]) => (t: number) => { const j = p.findIndex(([x]) => x > t); if (j < 0) return p[p.length - 1][1]; if (!j) return p[0][1]; const [a, u] = p[j - 1], [b, v] = p[j]; return u + ((v - u) * (t - a)) / (b - a || 1); };
const svf = (mode: 'lp' | 'bp' | 'hp', q: number) => { let a = 0, b = 0; return (x: number, f: number) => { const g = Math.tan(Math.PI * Math.min(0.45, f / SR)), k = 1 / q, a1 = 1 / (1 + g * (g + k)), v1 = a1 * (a + g * (x - b)), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; return mode === 'lp' ? v2 : mode === 'bp' ? v1 * k : x - k * v1 - v2; }; };
const sine = () => { let p = rnd(); return (f: number) => { p += f / SR; return Math.sin(TAU * p); }; };
type Fn = (t: number, k: number) => number;
/** One sound: `fn(seconds, share of its length)`. */
const put = (at: number, len: number, gain: number, fn: Fn, pan: number | Fn = 0, send = 0.15, b: Bus = fx) => {
	const s0 = Math.round(at * SR), n = Math.round(len * SR);
	for (let i = 0; i < n; i++) {
		const q = s0 + i, t = i / SR; if (q < 0) { fn(t, i / n); continue; } if (q >= N) break;
		const v = fn(t, i / n) * gain * Math.min(1, i / 48, (n - i) / 240), p = (((typeof pan === 'number' ? pan : pan(t, i / n)) + 1) * Math.PI) / 4, l = v * Math.cos(p), r = v * Math.sin(p);
		b[0][q] += l; b[1][q] += r; wet[0][q] += l * send; wet[1][q] += r * send;
	}
};

/** The music. `deep` (the film): a short, heavy kick in fours that drops from high up, a breath of air round every blow, and far behind it one dark chord that stands still and slowly grows thicker; nothing else. `step`: the kick goes on in fours and answers itself, long, short, clap (zu - zu te, two beats), a dull bass on one note under it and open fifths that stand still. `bare`: kick and one muted note in eighths, no harmony at all. `bright`: chords, the note in front, hats. TUNE=... */
const TUNE = process.env.TUNE ?? 'deep', bright = TUNE === 'bright';

// --- the kit ------------------------------------------------------------------------------------------------------------
// Made after measurements on the film this one is modelled on (how high, how long, how loud), nothing is taken from it: relays of a radio, an old disk, square terminal tones, a hum far down.
/** A tick of the disk: a small hard body, a few milliseconds. */
const tick = (at: number, g = 0.12, hz = 3290, pan = 0) => { const a = svf('bp', 16), b = svf('bp', 12), c = svf('bp', 9); put(at, 0.05, g, (t) => { const x = t < 0.0006 ? 14 : noise() * 0.25 * Math.exp(-t * 500); return (a(x, hz) + b(x, hz * 1.56) * 0.6 + c(x, 430) * 0.8) * Math.exp(-t * 60); }, pan, 0.12); };
/** The head seeks: ticks in fours, 35 ms apart, the fours a little irregular. `k` = how hard it works. */
const seek = (a: number, b: number, g = 0.12, k = 0.7) => { for (let t = a, n = 0; t < b; n++) { const hz = [3290, 3710, 4130, 2950][n % 4], pan = Math.sin(n * 1.9) * 0.5; for (let i = 0; i < 4 && t + i * 0.035 < b; i++) tick(t + i * 0.035, g * (i ? 0.7 : 1) * (0.8 + 0.4 * rnd()), hz, pan); t += 0.14 + (0.05 + 0.24 * rnd()) * (1.3 - k); } };
/** A square tone as terminals had it: only odd overtones. */
const square = (hz: number) => { const o = [1, 3, 5].map(() => sine()); return () => o[0](hz) + o[1](hz * 3) * 0.16 + o[2](hz * 5) * 0.06; };
const tone = (at: number, hz: number, len: number, g: number, pan = 0, fall = 5) => { const o = square(hz); put(at, len, g, (t) => o() * Math.min(1, t * 500) * Math.exp((-t * fall) / len), pan, 0.45); };
/** Something is found: twice the same tone, then a fifth above, which rings. */
const chirp = (at: number, g = 0.12, hz = 1568) => { tone(at, hz, 0.075, g, -0.1, 2); tone(at + 0.08, hz, 0.075, g, -0.1, 2); tone(at + 0.16, hz * 1.5, 0.32, g * 0.95, 0.1, 5); };
/** The relay of the radio: it opens hard, and shuts softer. */
const relay = (at: number, open: boolean) => { const f = [2250, 3100, 4700, 5700].map((h) => [svf('bp', 5), h * (open ? 1 : 0.86)] as const); put(at, 0.045, open ? 0.5 : 0.36, (t) => { const x = noise() * (t < 0.012 ? 1 : Math.exp(-(t - 0.012) * 420)); return f.reduce((v, [h, hz]) => v + h(x, hz), 0) * 0.9; }, 0, 0.05, key); };
/** Static, broad and dull, in pieces. */
const crackle = (at: number, len: number, g = 0.12, pieces = 2) => { const l = svf('lp', 0.8), h = svf('hp', 0.7); put(at, len, g * 1.5, (_, k) => h(l(noise(), 3000), 260) * (((k * pieces) % 1) < 0.86 ? 1 : 0.06), () => 0, 0.1); };
/** A blow far down; the weight is felt rather than heard. */
const thud = (at: number, g = 0.6, hz = 44) => { const o = sine(), q = sine(), f = svf('lp', 0.8); put(at, 0.7, g, (t) => Math.tanh(o(hz + 75 * Math.exp(-t * 30)) * 1.6) * Math.exp(-t * 8) + q(108 + 50 * Math.exp(-t * 30)) * Math.exp(-t * 8) * 0.35 + f(noise(), 200 + 1300 * Math.exp(-t * 34)) * Math.exp(-t * 12) * 0.6, 0, 0.12, blow); };
/** The water gives way as the camera moves: low and muffled, no wind. */
const rush = (at: number, len: number, g: number, shape: Fn, hi = 420, pan: number | Fn = 0) => { const a = svf('lp', 0.9), a2 = svf('lp', 0.8), s = saw(), q = saw(), b = svf('lp', 2.2); put(at, len, g * 0.3, (t, k) => { const e = shape(t, k), c = 90 + hz(e, hi) * 0.8; return (a2(a(noise(), c), c * 1.4) * 1.5 + b(s(43 + 26 * e) + q(43.4 + 27 * e), 130 + 420 * e) * 0.3) * e; }, pan, 0.35); };
const hz = (e: number, hi: number) => hi * e * e;
const saw = () => { let p = rnd(); return (f: number) => { p = (p + f / SR) % 1; return p * 2 - 1; }; };
const RIDE = curve([[0, 0], [0.2, 0.6], [0.45, 1], [0.8, 0.85], [1, 0]]);
const swell = (peak = 0.6): Fn => (_, k) => (k < peak ? sm(0, peak, k) : 1 - sm(peak, 1, k));
/** One step of the zoom: a knock, static, a dull tone when the picture is clear. */
const jump = (at: number, g = 1) => { thud(at, 0.22 * g, 58); crackle(at, 0.14, 0.12 * g, 3); tick(at, 0.3 * g, 2950); tone(at + 0.28, 220, 0.09, 0.05 * g); };
const heart = (at: number, g: number) => [0, 0.19].forEach((d, i) => { const o = sine(); put(at + d, 0.4, g * (i ? 0.62 : 1), (t) => Math.tanh(o(46 + 38 * Math.exp(-t * 42)) * 1.7) * Math.exp(-t * 13), 0, 0.15); });

// --- the air ------------------------------------------------------------------------------------------------
const S = {out: on(F.logoOut), gone: on(F.logoGone), city: on(F.city), done: on(F.done), fly: on(FLY.at), cross: on(F.cross), sweep: on(F.sweep), absent: on(F.absent), past: on(F.past), hit: on(F.hit), follow: on(F.follow), rise: on(F.rise), search: on(F.search), found: on(F.found), take: on(F.take), travel: on(F.travel), arrive: on(F.arrive), routes: on(F.routes), choose: on(F.choose), station: on(F.station), walk: on(FROM), survey: on(F.survey), R: on(SLOT.R), lock: on(LOCK), fall: on(DIVE), fallen: on(FALLEN), card: on(F.card)};
{ // deep down: open fifths, heard through water, the weight of the water itself, and the thin whine of the tube
	const level = curve([[0, 0], [1.2, 0.35], [S.city, 0.8], [S.done, 1], [S.absent - 0.03, 1], [S.absent + 0.12, 0.3], [S.past, 0.4], [S.hit - 0.3, 1.15], [S.hit - 0.12, 0.15], [S.hit, 1], [S.lock - 0.15, 1], [S.lock, 0.8], [S.fall + 0.6, 1.1], [S.fallen, 0.25], [S.fallen + 1.3, 0.45], [S.card - 0.05, 1.15], [S.card + 0.05, 0.6], [END - 1.2, 0.5], [END, 0.4]]);
	const HUM = bright ? 0.022 : 0; const parts = [73.42, 110, 146.83, 220, 220.5, 293.66, 440, 587.3], amt = [0.12, 0.2, 0.8, 0.7, 0.45, 0.35, 0.16, 0.07];
	for (const c of [0, 1]) {
		const o = parts.map(() => sine()), f = svf('lp', 0.8), g = svf('bp', 1.1), tube = sine();
		for (let i = 0; i < N; i++) { const t = i / SR; let v = 0; for (let j = 0; j < 8; j++) v += o[j](parts[j] * (1 + (c ? 0.0016 : -0.0016) * Math.sin(t * 0.5 + j))) * amt[j] * (0.7 + 0.3 * Math.sin(t * (0.35 + 0.11 * j) + j * 2 + c)); air[c][i] += (v * HUM + f(noise(), 170 + 60 * Math.sin(t * 0.55)) * 0.045 + g(noise(), 4600) * 0.0028) * level(t) + tube(15600) * 0.0009 * Math.min(1, t * 4) * level(t); }
	}
}
const place = (a: number, b: number, g: number, fn: () => Fn, fade = 0.25) => { for (const c of [-0.8, 0.8]) { const f = fn(), n = b - a; put(a, n, g, (t, k) => f(t, k) * Math.min(1, t / fade, (n - t) / fade), c, 0.3, air); } };
const crowd = (f0: number): (() => Fn) => () => { const f = svf('bp', 1.1), g = svf('bp', 2.2), l = svf('lp', 0.8), w = [rnd() * 9, rnd() * 9]; return (t) => { const n = noise(); return l(f(n, f0) * (0.7 + 0.3 * Math.sin(t * 5.3 + w[0]) * Math.sin(t * 3.1 + w[1])) + g(n, f0 * 2.1) * 0.4 * (0.5 + 0.5 * Math.sin(t * 7.7 + w[1])), 1300); }; };
place(S.fly + 0.8, S.past, 0.09, crowd(520), 0.7); place(S.past, S.hit - 0.1, 0.13, crowd(340), 0.3); place(S.hit, S.follow + 0.3, 0.07, crowd(400), 0.2);
{ const wide = [S.city, S.done, S.sweep, S.search, S.R]; for (let t = 0.6; t < S.card; t += 0.45 + 1.1 * rnd()) if (!wide.some((w) => Math.abs(w - t) < 0.4) && !(t > S.fallen - 0.2 && t < S.fallen + 1.5)) seek(t, t + 0.12, 0.045 + 0.03 * rnd(), 0.3); } // the disk never quite rests

// The scans are silent: their wave is only seen.
// --- what happens -----------------------------------------------------------------------------------------------------------
tick(0.08, 0.32); tick(0.18, 0.24, 2950); tone(0.23, 1372, 0.09, 0.05); // switched on
{ const a = on(F.logoOut - 0.04); crackle(a, on(F.logoOut + 0.2) - a, 0.4, 1); } // as long as the picture breaks (LEAVE in Logos.tsx)
([F.streets, F.things, F.frames, F.solid, F.life] as number[]).forEach((T, i) => { tick(on(T), 0.4, 2950 + i * 290, i % 2 ? 0.4 : -0.4); tone(on(T), [146.8, 174.6, 196, 220, 293.7][i], 0.22, 0.09, i % 2 ? 0.4 : -0.4); });
thud(S.city, 0.35); thud(S.done, 0.6); 
FLASHES.filter(shown).forEach((T) => { const t = on(T); crackle(t, 0.3, 0.16, 3); tick(t, 0.3); tick(t + 0.3, 0.2, 2950); });
rush(S.fly, S.cross - S.fly + 0.25, 0.6, (_, k) => sm(0, 0.45, k) * (1 - sm(0.6, 1, k)), 700, (_, k) => 0.5 * Math.sin(k * 7)); thud(S.cross - 0.05, 0.45);
tone(S.absent, 174.6, 0.34, 0.2, 0, 2); tone(S.absent + 0.24, 146.8, 0.45, 0.2, 0, 3); tick(S.absent, 0.35, 2950);
{ // the record is wound back: the disk races, open fifths climb, and all of it is cut off a breath before he is there
	const len = S.hit - 0.13 - S.past, n = [73.42, 110, 146.83, 220], o = n.map(() => saw()), f = svf('lp', 3), a = svf('bp', 1.1); crackle(S.past, 0.16, 0.18, 2); thud(S.past, 0.45);
	for (let t = S.past; t < S.hit - 0.15; t += 0.075 - 0.045 * ((t - S.past) / len)) tick(t, 0.13 + 0.1 * rnd(), [3290, 3710, 4130][Math.floor(rnd() * 3)], noise() * 0.5);
	put(S.past, len, 0.17, (t, k) => { const p = (t * (2.2 + 3 * k)) % 1; return f(o.reduce((v, x, i) => v + x(n[i]), 0), 180 + 1500 * k * k) * k ** 1.5 * (bright ? 0.8 : 0) + a(noise(), 380 + 700 * k) * p ** 2.5 * 1.3; }, (t) => Math.sin(t * 3) * 0.4, 0.45);
}
thud(S.hit, 0.75); chirp(S.hit - 0.3, 0.17); 
rush(S.follow - 0.1, 0.9, 0.42, swell(0.3)); tick(S.follow, 0.35, 2950);
rush(S.rise, S.search - S.rise - 0.5, 0.6, (_, k) => sm(0, 0.3, k) * (1 - sm(0.45, 1, k)), 620); thud(S.rise, 0.5); 
chirp(S.found, 0.13); thud(S.take, 0.45); 
{ // along the track: a carriage somewhere behind a wall, joints of the rail
	const a = S.travel - 0.2, b = S.arrive + 0.1; thud(S.travel, 0.45); rush(a, b - a, 0.62, (_, k) => RIDE(k), 520, (t) => 0.2 * Math.sin(t * 2));
	for (let t = a + 0.55; t < b - 0.5; t += 0.32) [0, 0.1].forEach((d) => { const f = svf('lp', 1.6), o = sine(); put(t + d, 0.2, 0.34, (x) => f(noise(), 420) * Math.exp(-x * 26) * 1.5 + o(92) * Math.exp(-x * 30) * 0.7, -0.2, 0.45); });
}
rush(S.arrive + 0.35, 1.2, 0.35, swell(0.5), 300, (_, k) => 0.7 - 1.4 * k);
[0.2, 0.5, 0.8].forEach((d, i) => { const t = on(F.routes + d); tone(t, [146.8, 174.6, 220][i], 0.2, 0.09, i * 0.4 - 0.4); seek(t, t + 0.13, 0.14, 1); });
chirp(S.choose, 0.14); thud(S.choose, 0.4); 
for (const T of [...new Set([...STEPS, ...jumps])].filter(shown)) if (T < F.title || INTO.includes(T)) jump(on(T), T === F.hit ? 0.5 : 1);
// through the station, underground: the walls change over, the gate, steps in a hall

rush(S.station, S.walk - S.station, 0.42, (t) => cl(speed(film(S.station + t)) / 42) ** 0.8, 330);
SKINS.slice(1).forEach(([t]) => { const x = on(F.station + t); crackle(x, 0.1, 0.12, 2); tick(x, 0.32, 2950); });
{ const t = on(F.station + AT.gate); tone(t - 0.03, 1568, 0.06, 0.07, 0, 2); tone(t + 0.06, 1568, 0.06, 0.07, 0, 2); }
{ let last = 0; for (let s = S.station; s < S.walk; s += 0.01) { const n = Math.floor((walked(film(s)) - 4) / 5.2); if (n > last) { const f = svf('bp', 1.8), o = sine(); put(s, 0.16, 0.3, (x) => f(noise(), 900) * Math.exp(-x * 55) + o(98) * Math.exp(-x * 42) * 0.7, n % 2 ? 0.35 : -0.35, 1); } last = Math.max(last, n); } }
{ // along the road: the wave goes out ahead, the weight of the speed, the disk hurrying after him
	const v = (s: number) => cl((metres(film(s + 0.02)) - metres(film(s - 0.02))) / 0.04 / 900); thud(S.walk, 0.4);
	rush(S.walk, S.survey - S.walk, 0.62, (t) => 0.1 + 0.9 * v(S.walk + t) ** 0.6, 620, (t) => 0.25 * Math.sin(t * 3));
	for (let t = S.walk + 1; t < S.survey - 0.9; t += 0.16) if (v(t) > 0.1) seek(t, t + 0.1, 0.1, 1);
	crackle(on(FROM + LEN - 0.55), 0.45, 0.07, 9);
}
// up over the campus, two waves, round and in
rush(S.survey, 1.1, 0.55, swell(0.4), 560); thud(S.survey, 0.45); 
rush(S.R - 0.2, 1.5, 0.35, swell(0.5), 300, (_, k) => 0.6 - 1.2 * k);
{ const t = on(SLOT.R + 0.85); thud(t, 0.5); for (let i = 0; i < 7; i++) tone(on(SLOT.R + 1.3 + i * 0.05), 440, 0.035, 0.05, noise() * 0.5, 2); }
chirp(S.lock, 0.16); thud(S.lock, 0.4);
// the fall, caught behind him; the film holds its breath, only a heart
rush(S.fall, S.fallen - S.fall + 0.1, 0.8, (_, k) => k ** 1.6 * (1 - sm(0.9, 1, k)), 900); thud(S.fallen - 0.08, 0.8, 40); [0.35, 1.02].forEach((d) => heart(S.fallen + d, 0.4));
// through him, grain by grain, into the glass, down to its pixels
{ const a = on(FALLEN + 0.62); crackle(a, 0.5, 0.07, 11); seek(a, S.card - 0.1, 0.13, 0.9); }
// the logos burst in and stand; they fade out, and the sound with them, nothing is switched off
thud(S.card, 0.95, 38); for (let i = 0; i < 17; i++) { const t = S.card + (i * 2) / FPS; if (i < 3 || rnd() < 0.7) crackle(t, 0.055, 0.25 * (1 - i / 22), 1); if (i % 3 === 0) tick(t, 0.3, 2950 + 1200 * rnd(), noise() * 0.6); }
chirp(S.card + 1.3, 0.1); 
for (const x of TEARS) if (shown(x.at) && x.at > F.done + 0.3 && x.at < SLOT.R && !STEPS.some((s) => Math.abs(s - x.at) < 0.1)) crackle(on(x.at), 0.13, 0.07 + 0.08 * x.k, 2);

// --- the music ---------------------------------------------------------------------------------------------
// Written for this film, in the manner of the one it is modelled on: 126 a minute, nothing but a kick far down behind walls and a calm pad with a muted note in eighths; no hats. The beat falls on the moment he is found.
const BEAT = 60 / 126, music = bus();
/**
 * How the music ends. FINISH=...
 *   fade   it goes on to the last picture and sinks with it
 *   cut    (the film) it breaks off as the camera goes into the screen (S.card, on a beat); the logos come in their own noise alone
 *   blow   it stops there with one last heavy blow, which dies away under the logos
 *   still  the same, but after her last word everything is silent until that blow
 *   logo   it goes on while the logos are being found, and the blow falls as they stand
 *   chord  the kick stops there, the dark chord stays and goes with the picture
 *   thin   from there on only every second beat, three times, then the chord alone
 */
const FINISH = process.env.FINISH ?? 'cut', near = (t: number) => S.hit + Math.round((t - S.hit) / BEAT) * BEAT, LAST = near(FINISH === 'logo' ? S.card + 56 / FPS : S.card);
const beats = (t: number) => { const n = Math.round((t - LAST) / BEAT); return n <= 0 || (FINISH === 'thin' ? n % 2 === 0 && n <= 4 : FINISH !== 'chord'); };

/** It comes in once the town stands, is all there two bars later, and then keeps one level and one beat to the end: no scene stops, muffles or lowers it. */
const FROM_ = S.done + 0.2, strength = (t: number) => 0.7 + 0.3 * sm(FROM_, FROM_ + 8 * BEAT, t);
const kicks: number[] = [];
if (TUNE === 'deep') { // D, A, E and a high A: neither major nor minor, no half step, no movement. Far behind the kick at first; in the course of the film it grows a little thicker, never thinner
	for (const side of [-1, 1]) {
		const hz = [146.83, 220, 329.63, 440, 659.26], o = hz.map(() => saw()), u = hz.map(() => sine()), f = svf('lp', 0.7), h = svf('hp', 0.7), haze = svf('bp', 0.5), len = END - FROM_;
		put(FROM_, len, 0.0185, (t) => { const more = sm(0, 0.85 * len, t); return (haze(noise(), 1500) * (0.4 + 0.4 * more) + h(f(hz.reduce((v, x, i) => v + (o[i](x * (1 + side * 0.0007)) * 0.3 + u[i](x)) * [0.6, 1, 0.9, 0.35 + 0.25 * more, 0.1 + 0.2 * more][i], 0), 750), 130)) * sm(0, 8 * BEAT, t) * (0.8 + 0.45 * more); }, side * 0.35, 0.5, music);
	}
	for (let n = -Math.floor(S.hit / BEAT); S.hit + n * BEAT < END - 0.4; n++) { const at = S.hit + n * BEAT; if (at < FROM_ + 0.2 || !beats(at)) continue; const f = svf('bp', 0.6), g = svf('hp', 0.7); put(at - 0.1, 0.36, 0.05 * strength(at), (x) => g(f(noise(), 3200), 900) * sm(0, 0.12, x) * (1 - sm(0.12, 0.36, x)), 0, 0.15, music); } // every blow stirs up some air
}
if (TUNE === 'step') {
	// all on one note, D, and dull: nothing here is cheerful, nothing slides or wavers either
	const D = 73.42;
	for (let n = -2 * Math.floor(S.hit / BEAT / 2); S.hit + n * BEAT < END - 0.2; n += 2) {
		const at = S.hit + n * BEAT; if (at < FROM_ - 0.01) continue; const g = strength(at), c = at + 1.5 * BEAT;
		([[0, 0.34, 1], [1, 0.16, 0.85]] as const).forEach(([b, len, v]) => { const s = saw(), q = sine(), f = svf('lp', 1); put(at + b * BEAT, len, 0.1 * g * v, (x, u) => (f(s(D), 130 + 220 * Math.exp(-x * 20)) * 0.9 + q(D) * 0.5) * Math.min(1, x * 160) * (1 - sm(0.5, 1, u)), 0, 0.02, music); }); // zu - zu
		if (c < END - 0.3) { const f = svf('lp', 0.8), h = svf('hp', 0.7), o = sine(); put(c, 0.16, 0.36 * g, (x) => h(f(noise(), 950), 220) * Math.exp(-x * 38) * 1.6 + o(150 + 60 * Math.exp(-x * 70)) * Math.exp(-x * 42) * 0.4, 0, 0.35, music); } // te, behind a wall
	}
	// what lies under it: open fifths that stand still, far off
	for (const side of [-1, 1]) { const hz = [D * 2, D * 3, D * 4, D * 6], o = hz.map(() => saw()), u = hz.map(() => sine()), f = svf('lp', 0.7), air2 = svf('bp', 0.5), len = END - FROM_; put(FROM_, len, 0.021, (t) => (air2(noise(), 1500) * 0.55 + f(hz.reduce((v, x, i) => v + (o[i](x * (1 + side * 0.0008)) * 0.4 + u[i](x)) * [0.8, 1, 0.8, 0.35][i], 0), 430)) * sm(0, 8 * BEAT, t), side * 0.6, 0.4, music); }
}
{
	for (let n = -Math.floor(S.hit / BEAT); S.hit + n * BEAT < END - 0.1; n++) if (S.hit + n * BEAT >= FROM_ && beats(S.hit + n * BEAT)) kicks.push(S.hit + n * BEAT);
	if (TUNE === 'deep') for (const t of kicks) { const o = sine(), f = svf('lp', 0.7), h = svf('lp', 0.8); put(t, 0.3, 0.4 * strength(t), (x) => f(Math.tanh(o(45 + 30 * Math.exp(-x * 16) + 260 * Math.exp(-x * 70)) * 1.6) * Math.min(1, x * 500) * Math.exp(-x * 5.5) * (1 - sm(0.12, 0.25, x)), 160 + 1500 * Math.exp(-x * 45)) + h(noise(), 2600) * Math.exp(-x * 190) * 0.22, 0, 0.02, music); }
	else for (const t of kicks) { const o = sine(), f = svf('lp', 0.7), h = svf('lp', 0.8); put(t, 0.36, 0.29 * strength(t), (x) => f(Math.tanh(o(43 + 27 * Math.exp(-x * 13) + 120 * Math.exp(-x * 75)) * 1.5) * Math.min(1, x * 260) * Math.exp(-x * 4.5) * (1 - sm(0.13, 0.28, x)) + h(noise(), 900) * Math.exp(-x * 90) * 0.5, 420), 0, 0.02, music); }
}
{ // four open chords of eight beats, all from five notes (D F G A C) that have no half step between them, steady in pitch; they step back at every kick and swell between, and a soft muted note runs along in eighths: it goes somewhere, it does not lurk
	const chords = [[220, 261.63, 349.23, 440], [220, 261.63, 293.66, 392], [196, 261.63, 293.66, 392], [196, 261.63, 293.66, 349.23]], bass = [87.31, 73.42, 130.81, 98], L = 8 * BEAT;
	const level = (t: number) => sm(FROM_, FROM_ + 8 * BEAT, t);
	const since = (t: number) => ((((t - S.hit) / BEAT) % 1) + 1) % 1, breath = (t: number) => 0.45 + 0.55 * sm(0.05, 0.75, since(t));
	for (let n = -2; S.hit + n * L < END; n++) {
		if (TUNE === 'step' || TUNE === 'deep') break; const at = S.hit + n * L, k = ((n % 4) + 4) % 4, c = chords[k], from = Math.max(0, at - 0.12);
		if (bright) for (const side of [-1, 1]) { const s = c.map(() => saw()), u = c.map(() => sine()), low = sine(), low2 = sine(), f = svf('lp', 0.8); put(from, L + 0.5, 0.036, (t) => (f(c.reduce((v, x, i) => { const w = x * (1 + side * 0.0012); return v + s[i](w) * 0.4 + u[i](w) * 0.8; }, 0), 950) + low(bass[k]) * 0.7 + low2(bass[k] * 2) * 0.4) * sm(0, 0.25, t) * (1 - sm(L, L + 0.45, t)) * level(from + t) * breath(from + t), side * 0.6, 0.45, music); }
		for (let e = 0; e < 16; e++) { const t = at + (e * BEAT) / 2; if (t < FROM_ || t > END - 0.3) continue; const q = bright ? c[[0, 2, 1, 3, 2, 1, 3, 2][e % 8]] : 293.66, o = sine(), h = sine(), g = level(t) * (e % 2 ? 1 : 0.7); if (g > 0) put(t, 0.22, (bright ? 0.14 : 0.11) * g, (x) => (o(q) + h(q * 2) * 0.25 * Math.exp(-x * 30)) * Math.min(1, x * 250) * Math.exp(-x * 17), e % 2 ? 0.35 : -0.35, bright ? 0.4 : 0.12, music); }
		if (bright) for (let e = 0; e < 32; e++) { const t = at + (e * BEAT) / 4, q = e % 4, g = level(t); if (t < S.hit || t > END - 0.3 || q === 0) continue; const f = svf('hp', 0.8), h = svf('lp', 0.8), open = q === 2; put(t, open ? 0.14 : 0.05, (open ? 0.13 : 0.05) * g, (x) => h(f(noise(), 6500), 11000) * Math.exp(-x * (open ? 28 : 90)), open ? 0.1 : q === 1 ? 0.35 : -0.35, 0.08, music); }
	}
}

// --- the voice ----------------------------------------------------------------------------------------------------------------
const spoken: [number, number, string][] = [];
for (const l of LINES) {
	const b = readFileSync(`assets/voice-mission/${l.id}.wav`), d = b.subarray(b.indexOf('data') + 8), n = d.length >> 1, s0 = Math.round(on(l.at) * SR), hp = svf('hp', 0.9), h2 = svf('hp', 0.7), lp = svf('lp', 0.9), l2 = svf('lp', 0.8), pr = svf('bp', 0.9), hs = svf('bp', 0.7); let sum = 0, c = 0;
	const x = Float32Array.from({length: n}, (_, i) => d.readInt16LE(i * 2) / 32768); for (const v of x) if (Math.abs(v) > 0.02) { sum += v * v; c++; }
	const g = 0.15 / Math.sqrt(sum / Math.max(1, c)); // every line as loud as the others
	for (let i = 0; i < n && s0 + i < N; i++) { let v = h2(hp(x[i] * g, 210), 170); v += pr(v, 1900) * 0.55; v = Math.tanh(v * 2.4) / 1.9; v = l2(lp(v + hs(noise(), 2600) * 0.004, 3500), 4200) * Math.min(1, i / 240, (n - i) / 960); /* the band of a radio, driven a little */ said[0][s0 + i] += v; said[1][s0 + i] += v; wet[0][s0 + i] += v * 0.07; wet[1][s0 + i] += v * 0.07; }
	const shut = (s0 + n) / SR; relay(s0 / SR - 0.075, true); relay(shut + 0.02, false); spoken.push([s0 / SR, shut, l.text]);
}
spoken.forEach(([a, b, s], i) => console.log(`${a.toFixed(2)}-${b.toFixed(2)}s ${s}${spoken[i + 1] && spoken[i + 1][0] < b - 0.05 ? '   <- RUNS INTO THE NEXT LINE' : ''}`));

// the words at the foot of the picture come with the voice and go with it (Log.tsx); a hair of air on both sides, never into the next line
{
	const times = LINES.map((l, i) => { const [a, z] = spoken[i]; return [l.id, [film(Math.max(a - 0.04, i ? spoken[i - 1][1] + 0.02 : 0)), film(Math.min(z + 0.12, (spoken[i + 1]?.[0] ?? END) - 0.06))].map((t) => Number(t.toFixed(3)))]; });
	writeFileSync('src/mission/log-times.json', JSON.stringify(Object.fromEntries(times), null, '\t').replace(/\[\s+([\d.]+),\s+([\d.]+)\s+\]/g, '[$1, $2]') + '\n');
}

// --- together ------------------------------------------------------------------------------------------------------------------------
const room: Bus = [new Float32Array(N), new Float32Array(N)];
for (const c of [0, 1]) for (const [d0, fb] of [[1557, 0.74], [1861, 0.72], [2239, 0.7], [2711, 0.68]]) { const d = d0 + c * 37, line = new Float32Array(d), lp = svf('lp', 0.7); for (let i = 0, p = 0; i < N; i++, p = (p + 1) % d) { const y = line[p]; line[p] = wet[c][i] + lp(y, 3800) * fb; room[c][i] += y * 0.16; } }
/** The music and the effects go on as they are while she speaks. DUCK=1: they step back for the voice. */
const DUCK = Number(process.env.DUCK ?? 0), OUT = process.env.OUT ?? 'public/audio/mix-mission.wav';
const duck = new Float32Array(N); { let v = 0; for (let i = 0; i < N; i++) { const t = i / SR, talk = spoken.some(([a, b]) => t > a - 0.06 && t < b - 0.03) ? DUCK : 0; v += (talk - v) * (talk > v ? 1 / (0.05 * SR) : 1 / (0.28 * SR)); duck[i] = v; } }
const out: Bus = [new Float32Array(N), new Float32Array(N)];
const MUSIC = Number(process.env.MUSIC ?? 0.72);
/** With DUCK=1, while she speaks the hum sinks by 18 dB, the music by 16, the places and the effects by 11: the voice stands alone, as in the films this one follows. */
/** What lies below 130 Hz belongs to the beat: the effects and the room leave it free, the blows are short. Between two kicks it is quiet down there. */
for (const b of [fx, room]) for (const x of b) { const f = svf('hp', 0.7), g = svf('hp', 0.7); for (let i = 0; i < N; i++) x[i] = g(f(x[i], 130), 110); }
/** ONLY=music: without voice and effects, to measure it. */
if (process.env.ONLY === 'music') for (const b of [air, fx, room, blow, said, key]) for (const x of b) x.fill(0);
const HUSH = spoken.at(-1)![1] + 0.05;
if (['cut', 'blow', 'still', 'logo'].includes(FINISH)) {
	for (const x of music) for (let i = Math.round((LAST - 0.11) * SR); i < N; i++) { const t = i / SR; x[i] *= 1 - sm(LAST - 0.11, LAST - 0.002, t); }
	const wide = bus(), D = 36.71;
	if (FINISH === 'cut') for (const x of blow) x.fill(0, Math.round((S.card - 0.01) * SR));
	else { const o = sine(), q = sine(), f = svf('lp', 0.7), h = svf('lp', 0.8); put(LAST, 2.6, 0.62, (x) => f(Math.tanh(o(D + 40 * Math.exp(-x * 14) + 260 * Math.exp(-x * 70)) * 1.7) * Math.min(1, x * 500) * Math.exp(-x * 2.1) + q(D * 2) * 0.22 * Math.exp(-x * 1.7), 140 + 1700 * Math.exp(-x * 30)) + h(noise(), 2400) * Math.exp(-x * 90) * 0.3, 0, 0, wide); }
	// the dark chord, struck once more and let go; it only gets duller, no note is heard on its own
	if (FINISH !== 'cut') for (const side of [-1, 1]) { const hz = [146.83, 220, 329.63, 440, 659.26], o = hz.map(() => saw()), u = hz.map(() => sine()), f = svf('lp', 0.7), haze = svf('bp', 0.5); put(LAST, Math.min(2.8, END - LAST), 0.05, (x) => (f(hz.reduce((v, z, i) => v + (o[i](z * (1 + side * 0.0007)) * 0.3 + u[i](z)) * [0.8, 1, 0.8, 0.45, 0.2][i], 0), 160 + 800 * Math.exp(-x * 1.6)) + haze(noise(), 1300) * 0.9 * Math.exp(-x * 2)) * sm(0, 0.03, x) * Math.exp(-x * 1.25), side * 0.5, 0, wide); }
	for (const c of [0, 1]) for (let i = 0; i < N; i++) music[c][i] += wide[c][i];
}
/** The silence before the blow: only the radio closes in it. */
const open = (i: number) => { const t = i / SR; return FINISH !== 'still' || t < HUSH || t >= LAST ? 1 : 1 - sm(HUSH, HUSH + 0.06, t); };
const under = (c: number, i: number) => open(i) * ( air[c][i] * 0.6 * (1 - 0.875 * duck[i]) + music[c][i] * MUSIC * (1 - 0.84 * duck[i]) + (fx[c][i] * 0.85 + room[c][i] + blow[c][i] * 0.32) * (1 - 0.72 * duck[i]));
for (const c of [0, 1]) for (let i = 0; i < N; i++) out[c][i] = (under(c, i) + said[c][i] * 1.8 + key[c][i] * 0.55) * (1 - sm(END - 1.3, END - 0.08, i / SR));
/** Loudness as in ITU-R BS.1770 (K-weighting, gated blocks of 0.4 s), in LUFS. */
const loud = (b: Bus) => {
	const biquad = (x: Float32Array, [b0, b1, b2, a1, a2]: number[]) => { const y = new Float32Array(N); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < N; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
	const k = b.map((x) => biquad(biquad(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621])), W = 0.4 * SR, p: number[] = [];
	for (let a = 0; a + W <= N; a += W / 4) { let s = 0; for (const x of k) for (let i = a; i < a + W; i++) s += x[i] * x[i]; p.push(s / W); }
	const L = (v: number) => -0.691 + 10 * Math.log10(v), mean = (q: number[]) => q.reduce((s, v) => s + v, 0) / Math.max(1, q.length), a = p.filter((v) => v > 0 && L(v) > -70), r = L(mean(a)) - 10; return L(mean(a.filter((v) => L(v) > r)));
};
let gain = 1, peak = 0;
for (let n = 0; n < 3; n++) { const g = 10 ** ((-16 - loud(out)) / 20); gain *= g; for (const x of out) for (let i = 0; i < N; i++) { const v = x[i] * g, a = Math.abs(v); x[i] = a > 0.6 ? Math.sign(v) * (0.6 + 0.26 * Math.tanh((a - 0.6) / 0.26)) : v; } }
for (const x of out) for (const v of x) peak = Math.max(peak, Math.abs(v));
const w = Buffer.alloc(44 + N * 4); w.write('RIFF', 0); w.writeUInt32LE(36 + N * 4, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(2, 22); w.writeUInt32LE(SR, 24); w.writeUInt32LE(SR * 4, 28); w.writeUInt16LE(4, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { w.writeInt16LE(Math.round(out[0][i] * 32767), 44 + i * 4); w.writeInt16LE(Math.round(out[1][i] * 32767), 46 + i * 4); }
writeFileSync(OUT, w);
const rms = (b: Bus, a: number, z: number) => { let s = 0; for (let i = Math.round(a * SR); i < Math.min(N, z * SR); i++) s += b[0][i] ** 2 + b[1][i] ** 2; return 10 * Math.log10(s / 2 / ((z - a) * SR) + 1e-12); };
console.log('voice over the rest (dB):', spoken.map(([a, b], i) => { let v = 0, o = 0; for (let j = Math.round(a * SR); j < Math.min(N, b * SR); j++) { v += (said[0][j] * 1.8) ** 2; o += (under(0, j)) ** 2; } return `m${i + 1} ${(10 * Math.log10(v / o)).toFixed(0)}`; }).join('  '));
{ const v = kicks.map((t) => rms(music, t, t + 0.25)), late = v.filter((_, i) => kicks[i] > FROM_ + 9 * BEAT); console.log(`music: ${kicks.length} beats, longest gap ${Math.max(...kicks.slice(1).map((t, i) => t - kicks[i])).toFixed(3)} s, from the third bar on between ${Math.min(...late).toFixed(1)} and ${Math.max(...late).toFixed(1)} dB`); }
console.log('level each second:', Array.from({length: Math.floor(END)}, (_, s) => rms(out, s, s + 1).toFixed(0)).join(' '));
console.log(`length ${END.toFixed(2)} s, ${loud(out).toFixed(1)} LUFS, peak ${(20 * Math.log10(peak)).toFixed(1)} dB, gain ${gain.toFixed(2)}`);
