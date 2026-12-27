/** The search log (story.ts): one line at the foot of the picture. */
import {useCurrentFrame} from 'remotion';
import {HOT, blinkIn, typed} from '../hud/Hud.tsx';
import {JP} from '../hud/fonts.ts';
import {FPS, ramp} from '../timeline.ts';
import {LOG} from './story.ts';

export const Log = () => {
	const T = useCurrentFrame() / FPS, i = LOG.findLastIndex((l) => T >= l.at - 1e-6);
	if (i < 0) return null;
	const l = LOG[i], end = Math.min(l.at + (l.len ?? 3), (LOG[i + 1]?.at ?? 999) - 0.04);
	if (T > end) return null;
	const text = typed(l.text, T, l.at, 34), done = text.length === l.text.length;
	return (
		<div style={{position: 'absolute', textTransform: 'none', left: 0, right: 0, top: 842, transform: 'scale(0.74)', display: 'flex', justifyContent: 'center', opacity: blinkIn(T, l.at) * (1 - ramp(T, end - 0.1, end))}}>
			<div style={{position: 'relative', fontFamily: JP, fontWeight: 500, fontSize: 38, lineHeight: '54px', padding: '3px 26px 5px 34px', letterSpacing: '0.04em', whiteSpace: 'nowrap', color: l.hot ? '#ffb27d' : '#f4f8ff', background: 'rgba(2,5,10,0.76)'}}>
				<span style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: HOT}} />
				{/* the whole line keeps its place while it is typed */}
				<span style={{visibility: 'hidden'}}>{l.text}</span>
				<span style={{position: 'absolute', left: 34, top: 3}}>{text}{done ? null : <span style={{display: 'inline-block', width: 16, height: 34, marginLeft: 4, verticalAlign: '-5px', background: HOT}} />}</span>
			</div>
		</div>
	);
};
