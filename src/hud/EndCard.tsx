import {Img, staticFile, useCurrentFrame} from 'remotion';
import {FPS, OUTRO, clamp01, easeOut, ramp} from '../timeline.ts';
import {JP} from './fonts.ts';

/** Pieces of public/logo/lockup.png (1107 x 142): x range and entry time. */
const PARTS = [[0, 500, 0.25], [500, 552, 0.45], [552, 820, 0.5], [820, 872, 0.7], [872, 1107, 0.75]];

/** `logos` = given when something else brings the logos in (see mission/Found.ts): they are there at once, or not at all. */
export const EndCard = ({credits, logos}: {credits: string[]; logos?: boolean}) => {
	const t = useCurrentFrame() / FPS - OUTRO.start;
	if (t < 0) return null;
	const out = 1 - ramp(t, OUTRO.fade - OUTRO.start, OUTRO.end - OUTRO.start - 0.05);
	return (
		// each layer goes out by itself: a common opacity would cut the logos, which only add light, off from the picture under them
		<div style={{position: 'absolute', inset: 0}}>
			<div style={{position: 'absolute', inset: 0, opacity: out * ramp(t, 0, 0.5), background: 'radial-gradient(ellipse 46% 26% at 50% 50%, rgba(0,1,3,0.86) 0, rgba(0,1,3,0.66) 55%, rgba(0,1,3,0) 100%)'}} />
			<div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 260, opacity: out * ramp(t, 0.4, 1), background: 'linear-gradient(0deg, rgba(0,1,3,0.9) 0, rgba(0,1,3,0.74) 50%, rgba(0,1,3,0) 100%)'}} />
			<div style={{position: 'absolute', left: (1920 - 1107) / 2, top: 540 - 76, width: 1107, height: 142, mixBlendMode: 'screen', opacity: logos === false ? 0 : out}}>
				{PARTS.map(([a, b, at]) => {
					const k = logos ? 1 : easeOut(clamp01((t - at) / 0.45));
					return (
						<div key={a} style={{position: 'absolute', left: a, width: b - a, height: 142, overflow: 'hidden', opacity: k, transform: `translateY(${(1 - k) * 10}px)`}}>
							{/* contrast lifts the picture off its compression noise so only the marks add light */}
							<Img src={staticFile('logo/lockup.png')} style={{position: 'absolute', left: -a, top: 0, width: 1107, height: 142, maxWidth: 'none', filter: 'brightness(0.94) contrast(1.16)'}} />
						</div>
					);
				})}
			</div>
			<div style={{position: 'absolute', left: 0, right: 0, bottom: 64, textAlign: 'center', fontFamily: JP, fontWeight: 500, fontSize: 19, lineHeight: '31px', color: 'rgba(205,220,242,0.9)', textShadow: '0 0 8px #000, 0 0 3px #000', opacity: out * ramp(t, 0.95, 1.3)}}>
				{credits.map((c) => <div key={c}>{c}</div>)}
			</div>
		</div>
	);
};
