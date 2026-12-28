/** What Claude says (narration.ts), for exactly as long as the voice is heard (log-times.json, written by scripts/build-sound.ts): one line at the foot of the picture, as in the film this one is modelled on: an orange tag, white letters, nothing behind them. It comes and goes in torn slices. */
import {useCurrentFrame} from 'remotion';
import {HEAD, SPOKEN} from '../hud/model.tsx';
import {FPS} from '../timeline.ts';
import times from './log-times.json';
import {LINES} from './narration.ts';

const AT = times as unknown as Record<string, [number, number]>;
const SLICES = 7, TORN = 0.12;
const chance = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
export const Log = () => {
	const T = useCurrentFrame() / FPS, i = LINES.findIndex((l) => T >= AT[l.id][0] && T <= AT[l.id][1]);
	if (i < 0) return null;
	const l = LINES[i], [at, end] = AT[l.id];
	const rip = Math.max(1 - (T - at) / TORN, 1 - (end - T) / TORN, 0), tick = Math.floor(T * 30);
	const text = (
		<div style={{display: 'flex', alignItems: 'baseline', justifyContent: 'center', whiteSpace: 'nowrap', textShadow: '0 0 7px rgba(0,0,0,0.85), 0 0 3px rgba(0,0,0,0.9), 0 1px 14px rgba(0,0,0,0.6)'}}>
			<span style={{fontFamily: HEAD, fontWeight: 600, fontSize: 28, letterSpacing: '0.12em', color: '#ff9440', marginRight: 17}}>CLAUDE</span>
			<span style={{fontFamily: SPOKEN, fontWeight: 700, fontSize: 36, lineHeight: '48px', color: '#f3f6fb'}}>{l.text}</span>
		</div>
	);
	return (
		<div style={{position: 'absolute', textTransform: 'none', left: 0, right: 0, top: 962, height: 48}}>
			{rip === 0 ? text : Array.from({length: SLICES}, (_, n) => {
				const r = chance(n * 7 + tick * 3 + i), gone = chance(n * 13 + tick * 5 + i) < rip * 0.55;
				return gone ? null : <div key={n} style={{position: 'absolute', inset: 0, clipPath: `inset(${(n * 100) / SLICES}% 0 ${100 - ((n + 1) * 100) / SLICES}% 0)`, transform: `translateX(${(r - 0.5) * 150 * rip}px)`}}>{text}</div>;
			})}
		</div>
	);
};
