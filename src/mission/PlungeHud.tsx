/** HUD of the last shot; it goes out before the camera reaches the glass. */
import {useCurrentFrame} from 'remotion';
import {Chrome, INK} from '../hud/Hud.tsx';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, ramp} from '../timeline.ts';
import {plungeFrom} from './campus.ts';
import {plungePose, range} from './plunge.ts';
import {M} from './timeline.ts';

export const PlungeHud = ({site}: {site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, pose = plungePose(T), dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${pose.pos.y.toFixed(2)} m`], ['RANGE', range(T) >= 10 ? `${range(T).toFixed(1)} m` : `${(range(T) * 1000).toFixed(0)} mm`]];
	return (
		<div style={{position: 'absolute', inset: 0, opacity: 1 - ramp(T, M.card - 0.75, M.card - 0.4), color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={T} frame={frame} site={site} shot={13} name="SCREEN ENTRY" nameAt={plungeFrom()} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={() => 1} cross={false} />
		</div>
	);
};
