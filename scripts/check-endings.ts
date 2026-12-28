/** Pitch at the end of every line of the long film: node scripts/check-endings.ts [voice dir]. Slope over the last 0.4 s of voice, semitones. */
import {LINES} from '../src/mission/narration.ts';
import {measure, med} from './voice-measure.ts';
const dir = process.argv[2] ?? 'assets/voice-mission', rows = LINES.map((l) => ({id: l.id, ...measure(`${dir}/${l.id}.wav`)}));
const diff = rows.slice(1).map((r, i) => Math.sqrt(r.curve.reduce((s, v, j) => s + (v - rows[i].curve[j]) ** 2, 0) / 8));
console.log(dir, '\n ', rows.map((r) => `${r.id} ${r.hz.toFixed(0)}Hz ${r.slope > 0 ? '+' : ''}${r.slope.toFixed(1)}`).join('  '), '\n  median', med(rows.map((r) => r.hz)).toFixed(0), 'Hz; difference between neighbouring endings', (diff.reduce((a, b) => a + b, 0) / diff.length).toFixed(1), 'semitones');
