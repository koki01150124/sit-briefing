/**
 * Small repairs to a spoken line without a new recording; the voice, its tone and loudness stay as they were. 48 kHz mono, 16 bit.
 *   settle  lets the end of a line sink instead of rising
 *   splice  makes a shorter line of a longer one: its beginning, and its last sound, joined where both are the same consonant
 * Pitch-synchronous overlap-add: pieces of two periods, cut out at the pulses of the voice, are set down again at other distances.
 */
const SR = 48000, H = 240, W = 1100;
const read = (pcm: Buffer) => Float64Array.from({length: pcm.length >> 1}, (_, i) => pcm.readInt16LE(i * 2));
const write = (x: Float64Array) => { const o = Buffer.alloc(x.length * 2); x.forEach((v, i) => o.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v))), i * 2)); return o; };
/** Length of a period every 5 ms, 0 where there is no voice. */
const track = (x: Float64Array) => {
	const p: number[] = [];
	for (let s = 0; s + W + 600 < x.length; s += H) {
		let e = 0, best = 0, lag = 0; for (let i = 0; i < W; i++) e += x[s + i] ** 2;
		if (Math.sqrt(e / W) >= 400) for (let q = 210; q < 600; q++) { let c = 0, d = 0; for (let i = 0; i < W; i += 2) { c += x[s + i] * x[s + i + q]; d += x[s + i + q] ** 2; } const r = c / Math.sqrt((e / 2) * d + 1); if (r > best + 0.01) { best = r; lag = q; } }
		p.push(best > 0.55 ? lag : 0);
	}
	return p;
};
/** From sample `from` to the last voice: pitch from `hz0` to `hz1`, `slow` times as long. */
const relay = (x: Float64Array, p: number[], from: number, hz0: number, hz1: number, slow = 1) => {
	let z = p.length - 1; while (z > 0 && !p[z]) z--;
	const n = x.length, to = Math.min(n, z * H + W), at = (s: number) => { for (let d = 0; d < p.length; d++) for (const i of [Math.round(s / H) - d, Math.round(s / H) + d]) if (p[i]) return p[i]; return 350; };
	const sign = (() => { let hi = 0, lo = 0; for (let i = from; i < to; i++) { hi = Math.max(hi, x[i]); lo = Math.min(lo, x[i]); } return hi > -lo ? 1 : -1; })(), peak = (c: number, r: number) => { let b = Math.max(0, Math.round(c - r)); for (let i = b; i < Math.min(n, c + r); i++) if (x[i] * sign > x[b] * sign) b = i; return b; };
	const marks = [peak(from, at(from) / 2)]; while (marks.at(-1)! < to) marks.push(peak(marks.at(-1)! + at(marks.at(-1)!), at(marks.at(-1)!) * 0.15));
	const a = marks[0], end = Math.min(n, marks.at(-1)!), more = Math.round((end - a) * (slow - 1)), y = new Float64Array(n + more), w = new Float64Array(n + more);
	for (let s = a; s < end + more;) {
		const u = (s - a) / (end + more - a), here = a + (end - a) * u, m = marks.reduce((b, v) => (Math.abs(v - here) < Math.abs(b - here) ? v : b)), q = at(m);
		for (let i = -q; i < q; i++) { const h = 0.5 + 0.5 * Math.cos((Math.PI * i) / q), o = Math.round(s) + i; if (m + i >= 0 && m + i < n && o >= 0 && o < y.length) { y[o] += x[m + i] * h; w[o] += h; } }
		s += SR / (hz0 * (hz1 / hz0) ** u);
	}
	return Float64Array.from(y, (v, i) => { const old = i < a ? x[i] : i >= end + more ? x[i - more] : 0, l = v / Math.max(0.35, w[i]); if (i < a || i >= end + more) return old; const k = Math.min(1, (i - a) / 480), e = Math.min(1, (end + more - i) / 480); return (x[i] ?? 0) * (1 - k) + l * k * e + (1 - e) * (x[i - more] ?? 0) * (k < 1 ? 0 : 1); });
};
export const settle = (pcm: Buffer, /** semitones over the settled part */ fall = -2.5) => {
	const x = read(pcm), p = track(x), mid = [...p].filter(Boolean).sort((u, v) => u - v), usual = mid[mid.length >> 1];
	p.forEach((q, i) => { if (q > usual * 1.3) p[i] = 0; }); // so low is no voice, only noise
	// the last voiced stretch, and in it the lowest point before the rise
	let z = p.length - 1; while (z > 0 && !p[z]) z--; let a = z; while (a > 0 && (p[a - 1] || p[a - 2] || p[a - 3])) a--;
	let top = z; for (let i = Math.max(a, z - 40); i <= z; i++) if (p[i] && p[i] < p[top]) top = i; let low = top; for (let i = a; i < top; i++) if (p[i] > p[low]) low = i;
	const hz = SR / p[low]; console.log(`settled from ${((low * H) / SR).toFixed(2)} s: ${hz.toFixed(0)} Hz, it rose to ${(SR / p[top]).toFixed(0)}, now down to ${(hz * 2 ** (fall / 12)).toFixed(0)}`);
	return write(relay(x, p, low * H, hz, hz * 2 ** (fall / 12)));
};
/** `first` = where the beginning ends, `last` = where the last sound begins (seconds in the trimmed take): both inside the same consonant. */
export type Splice = {of: string; first: number; last: number; slow: number; hz: [number, number]};
export const splice = (pcm: Buffer, {first, last, slow, hz}: Splice) => {
	const x = read(pcm), a = Math.round(first * SR), X = 480, L = Math.round(last * SR);
	// the periods of both sides are laid on one another
	let best = -1e18, b = L; for (let k = L - 220; k < L + 220; k++) { let c = 0, e = 1; for (let i = -X; i < X; i++) { c += x[a + i] * x[k + i]; e += x[k + i] ** 2; } if (c / Math.sqrt(e) > best) { best = c / Math.sqrt(e); b = k; } }
	const y = new Float64Array(a + x.length - b); for (let i = 0; i < y.length; i++) { const k = Math.min(1, Math.max(0, (i - a + X / 2) / X)); y[i] = (k < 1 ? x[i] * Math.cos((k * Math.PI) / 2) ** 2 : 0) + (k > 0 ? x[i - a + b] * Math.sin((k * Math.PI) / 2) ** 2 : 0); }
	return write(relay(y, track(y), a - X, hz[0], hz[1], slow));
};
