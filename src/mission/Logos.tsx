/** The film opens on the three logos: faded in together, faded out together. */
import {Img, staticFile, useCurrentFrame} from 'remotion';
import {FPS, HEIGHT, WIDTH, ramp, smooth} from '../timeline.ts';
import {M} from './timeline.ts';

/** Size of public/logo/lockup.png. */
const W = 1107, H = 142;

export const Logos = () => {
	const T = useCurrentFrame() / FPS, shown = smooth(ramp(T, M.logo, M.logo + 0.6)) * (1 - smooth(ramp(T, M.logoOut, M.call - 0.1)));
	return (
		<div style={{position: 'absolute', inset: 0, background: '#000'}}>
			{/* the filter lifts the logos off the compression noise of the picture */}
			<Img src={staticFile('logo/lockup.png')} style={{position: 'absolute', left: (WIDTH - W) / 2, top: (HEIGHT - H) / 2, width: W, height: H, opacity: shown, filter: 'brightness(0.94) contrast(1.16)'}} />
		</div>
	);
};
