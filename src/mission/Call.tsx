/** The comm call after the logos: who is speaking to whom, and the voice as a wave. */
import {useCurrentFrame} from 'remotion';
import {DIM, HAIR, HOT, INK, blinkIn, typed} from '../hud/Hud.tsx';
import {COND} from '../hud/fonts.ts';
import {FPS, WIDTH, ramp} from '../timeline.ts';
import {faultAt, level} from './call.ts';
import {Logos} from './Logos.tsx';
import {M} from './timeline.ts';

const W = 1120;
/** The newest sound is in the middle and runs out to both sides. */
const Wave = ({T, h, n}: {T: number; h: number; n: number}) => (
	<svg width={W} height={h} style={{display: 'block'}}>
		{Array.from({length: n}, (_, i) => { const d = Math.abs(i - (n - 1) / 2), v = level(T - (d * 0.4) / FPS) * (1 - (d / n) * 1.5), y = Math.max(2, v * h * (0.62 + 0.38 * Math.sin(i * 2.4 + T * 9))); return <rect key={i} x={(i * W) / n} y={(h - y) / 2} width={W / n - 4} height={y} fill={v > 0.03 ? HOT : HAIR} />; })}
	</svg>
);
const Party = ({T, at, label, name, right}: {T: number; at: number; label: string; name: string; right?: boolean}) => (
	<div style={{opacity: blinkIn(T, at), width: right ? 196 : 420, textAlign: right ? 'right' : 'left'}}>
		<div style={{fontFamily: COND, fontWeight: 500, fontSize: 28, lineHeight: '34px', letterSpacing: '0.12em', color: DIM}}>{label}</div>
		<div style={{fontFamily: COND, fontWeight: 600, fontSize: 132, lineHeight: '136px', letterSpacing: '0.04em', color: INK, whiteSpace: 'nowrap'}}>{typed(name, T, at, 30)}</div>
	</div>
);
const Line = ({T}: {T: number}) => {
	const linked = T >= M.linked, f = faultAt(T), jump = f * Math.sin(Math.floor(T * 30) * 12.9898) * 34, c = f * 12;
	return (
		<div style={{position: 'absolute', inset: 0, background: `rgba(3,5,9,${1 - ramp(T, M.leave + 0.2, M.title)})`}}>
			<div style={{position: 'absolute', left: (WIDTH - W) / 2, top: 292, width: W, opacity: 1 - ramp(T, M.leave, M.leave + 0.35), transform: `translateX(${jump}px) skewX(${-jump * 0.25}deg)`, textShadow: f ? `${c}px 0 rgba(255,60,40,0.75), ${-c}px 0 rgba(40,140,255,0.75)` : undefined}}>
				<div style={{textAlign: 'center', height: 48}}>
					<div style={{display: 'inline-block', padding: '0 14px', fontFamily: COND, fontWeight: 600, fontSize: 30, lineHeight: '44px', letterSpacing: '0.12em', background: linked ? HOT : 'transparent', color: linked ? '#0a0704' : HOT, border: `2px solid ${HOT}`, textShadow: 'none', opacity: linked ? 1 : Math.floor(T * 8) % 2 ? 1 : 0.35}}>{linked ? 'COMM LINK' : 'CONNECTING'}</div>
				</div>
				<div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 34}}>
					<Party T={T} at={M.call + 0.45} label="FROM" name="CLAUDE" />
					{/* the line between them is drawn until the link stands */}
					<div style={{flex: 1, height: 2, marginBottom: 66, background: HAIR}}><div style={{width: `${100 * ramp(T, M.call + 0.6, M.linked)}%`, height: 2, background: HOT}} /></div>
					<Party T={T} at={M.call + 0.75} label="TO" name="621" right />
				</div>
				<div style={{opacity: blinkIn(T, M.call + 1.05), marginTop: 44}}><Wave T={T} h={150} n={93} /></div>
			</div>
		</div>
	);
};
export const Call = () => { const T = useCurrentFrame() / FPS; return T < M.call ? <Logos /> : T < M.title ? <Line T={T} /> : null; };
