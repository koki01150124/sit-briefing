/** Display of the other ways on foot (walk.ts): only the frame of the picture. */
import {useCurrentFrame} from 'remotion';
import {Chrome, INK} from '../hud/Hud.tsx';
import {type Site, latLon} from '../sites/types.ts';
import {FPS} from '../timeline.ts';
import {FROM, NAME, POSTS, postAt, walk, walkPose} from './walk.ts';

export const WalkHud = ({site}: {site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, p = walkPose(T + 0.2 / FPS), d = p.target.clone().sub(p.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, p.pos.x, p.pos.z), i = postAt(T - FROM), b = walk === 'B';
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${p.pos.y.toFixed(1)} m`], ['PITCH', `${((Math.asin(d.y) * 180) / Math.PI).toFixed(1)}°`]];
	return (
		<div style={{position: 'absolute', inset: 0, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={T} frame={frame} site={site} shot={7} name={b ? POSTS[i].name : NAME[walk]} nameAt={FROM + (b ? POSTS[i].at : 0)} hdg={(Math.atan2(d.x, -d.z) * 180) / Math.PI} rows={rows} vis={() => 1} cross={false} />
		</div>
	);
};
