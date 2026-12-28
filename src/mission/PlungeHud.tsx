/** HUD of the last shot; it goes out before the camera reaches the glass. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {applyPose} from '../scene/camera.ts';
import {Chrome, INK} from '../hud/Hud.tsx';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, ramp} from '../timeline.ts';
import {FALLEN, LOCK, plungeFrom} from './campus.ts';
import {Lock} from './CampusHud.tsx';
import {plungePose, range} from './plunge.ts';
import {M} from './timeline.ts';

export const PlungeHud = ({site}: {site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, pose = plungePose(T), dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${pose.pos.y.toFixed(2)} m`], ['RANGE', range(T) >= 10 ? `${range(T).toFixed(1)} m` : `${(range(T) * 1000).toFixed(0)} mm`]];
	const cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.02, 7000), []), take = plungeFrom() < M.end, locked = take && T < FALLEN; applyPose(cam, pose);
	return (
		<div style={{position: 'absolute', inset: 0, opacity: 1 - ramp(T, M.card - 1.95, M.card - 1.6), color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={T} frame={frame} site={site} shot={take ? 8 : 13} name={locked ? 'SUBJECT LOCKED' : 'SCREEN ENTRY'} nameAt={locked ? LOCK : take ? FALLEN : plungeFrom()} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={() => 1} cross={false} />
			{locked ? <Lock T={T} cam={cam} /> : null}
		</div>
	);
};
