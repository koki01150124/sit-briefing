/** HUD of the selection from the air: frame and score on the building being scanned, list of the programmes, and the choice. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Abs, Chrome, DIM, HAIR, HOT, INK, M as EDGE, blinkIn, makeProjector, typed} from '../hud/Hud.tsx';
import {COND, MONO} from '../hud/fonts.ts';
import {applyPose} from '../scene/camera.ts';
import type {CityData} from '../scene/city.ts';
import {Check, List} from '../search/RideHud.tsx';
import {CHECKS, volumesOf} from '../search/ride.ts';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH} from '../timeline.ts';
import {TargetHud} from './TargetHud.tsx';
import {JUDGE, selectClock, selectPose} from './select.ts';
import {M} from './timeline.ts';

export const SelectHud = ({data, site}: {data: CityData; site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, t = selectClock(T), cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.2, 7000), []);
	const vols = useMemo(() => CHECKS.map((c) => volumesOf(data, c.full)), [data]), pose = selectPose(Math.min(M.land - 1e-3, T + 0.2 / FPS));
	applyPose(cam, pose);
	const dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const project = makeProjector(cam), aim = T >= M.acquire && T < M.drop + 0.4;
	const i = M.checks.findLastIndex((c) => T >= c), n = M.checks.filter((c) => T >= c + JUDGE).length, hit = T >= M.chosen;
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${pose.pos.y.toFixed(1)} m`], ['PITCH', `${((Math.asin(dir.y) * 180) / Math.PI).toFixed(1)}°`]];
	return (
		<div style={{position: 'absolute', inset: 0, isolation: 'isolate', color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={T} frame={frame} site={site} shot={9} name={T >= M.drop + 1 ? 'APPROACH' : T >= M.xray ? 'X-RAY VISION' : T >= M.acquire ? 'TARGET LOCK' : 'DEPARTMENT SCAN'} nameAt={T >= M.drop + 1 ? M.drop + 1 : T >= M.xray ? M.xray : T >= M.acquire ? M.acquire : M.checks[0]} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={() => 1} cross={false} />
			{i >= 0 && (T < M.acquire || T >= M.drop + 1) ? <Check t={t} i={i} vols={vols[i]} project={project} /> : null}
			{aim ? <TargetHud T={T} vols={vols[4]} project={project} pos={pose.pos} /> : null}
			{T < M.acquire ? <Abs style={{left: EDGE, top: 168, width: 330, isolation: 'isolate', opacity: blinkIn(T, M.checks[0] - 0.2)}}>
				<div style={{position: 'absolute', inset: '-10px -16px -14px', background: 'rgba(2,5,10,0.66)', zIndex: -1}} />
				<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px'}}>{hit ? 'SELECTED' : 'DEPARTMENT SCAN'}</div>
				{hit ? <div style={{fontFamily: COND, fontWeight: 600, fontSize: 68, lineHeight: '80px', color: HOT}}>{typed('BUILDING 1', T, M.chosen, 30)}</div>
					: <div style={{fontFamily: MONO, fontWeight: 500, fontSize: 72, lineHeight: '80px'}}>{n}<span style={{fontSize: 30, color: DIM}}> / {CHECKS.length} BLDGS</span></div>}
				<div style={{height: 3, background: HAIR, marginTop: 8}}><div style={{width: `${(100 * n) / CHECKS.length}%`, height: 3, background: HOT}} /></div>
			</Abs> : null}
			{T < M.acquire || T >= M.drop + 1 ? <List t={t} /> : null}
		</div>
	);
};
