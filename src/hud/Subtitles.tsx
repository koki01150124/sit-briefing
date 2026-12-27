import {Img, staticFile, useCurrentFrame} from 'remotion';
import timing from '../narration-timing.json';
import type {Line} from '../narration.ts';
import {CUE, FPS, ramp} from '../timeline.ts';
import {JP} from './fonts.ts';

/** Who is talking: the mark cut out of the supplied logo picture, and the name. */
const Speaker = ({name}: {name: string}) => (
	<span style={{display: 'flex', alignItems: 'center', gap: 10, marginRight: 22, paddingRight: 22, borderRight: '2px solid rgba(217,119,87,0.75)', color: '#f08a68', fontSize: 31, letterSpacing: '0.02em'}}>
		<span style={{position: 'relative', width: 36, height: 36, overflow: 'hidden', mixBlendMode: 'screen'}}>
			<Img src={staticFile('logo/lockup.png')} style={{position: 'absolute', left: -11.5, top: -21.5, width: 1107 * 0.52, height: 142 * 0.52, maxWidth: 'none', filter: 'contrast(1.16)'}} />
		</span>
		{name}
	</span>
);

export const Subtitles = ({lines, len = timing, end: last = CUE.blackout, speaker, top = () => 812}: {top?: (at: number) => number; speaker?: string; lines: Line[]; len?: Record<string, number>; end?: number}) => {
	const t = useCurrentFrame() / FPS;
	return lines.map((l, i) => {
		// hold a little after the voice, but never over the next line or the blackout
		const end = Math.min(l.at + (len[l.id] ?? 2) + 0.35, (lines[i + 1]?.at ?? 99) - 0.05, last + 0.03);
		if (t < l.at - 0.05 || t > end) return null;
		return (
			<div key={l.id} style={{position: 'absolute', left: 0, right: 0, top: top(l.at), display: 'flex', justifyContent: 'center', opacity: Math.min(ramp(t, l.at - 0.05, l.at + 0.08), 1 - ramp(t, end - 0.12, end))}}>
				<div style={{fontFamily: JP, fontWeight: 500, fontSize: 38, lineHeight: '54px', padding: '3px 24px 5px', color: '#f4f8ff', background: 'rgba(2,5,10,0.72)', letterSpacing: '0.04em', whiteSpace: 'nowrap', ...(speaker ? {display: 'flex', alignItems: 'center'} : {})}}>{speaker ? <Speaker name={speaker} /> : null}{l.text}</div>
			</div>
		);
	});
};
