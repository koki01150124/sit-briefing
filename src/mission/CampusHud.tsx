/** Display of the other ways to the one who is looked for (campus.ts): the frame of the picture, for R also a tag on the ground floor. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Callout, Chrome, INK, makeProjector} from '../hud/Hud.tsx';
import {applyPose} from '../scene/camera.ts';
import {ridePose} from '../search/ride.ts';
import {P} from '../search/room.ts';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH} from '../timeline.ts';
import {DIVE, DROP_FROM, PART_FROM, SLOT, hunting, stage, stageName, stagePose} from './campus.ts';
import {selectPose} from './select.ts';
import {M, clock} from './timeline.ts';

export const CampusHud = ({site}: {site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, s = stage(T), cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.2, 7000), []);
	const p = hunting(T) ? ridePose(clock(T), true) : stagePose(T, selectPose(s === 'D' ? DROP_FROM : PART_FROM)), d = p.target.clone().sub(p.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, p.pos.x, p.pos.z);
	applyPose(cam, p);
	const project = makeProjector(cam), lab = P(9, 0.2, 9);
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${p.pos.y.toFixed(1)} m`], ['PITCH', `${((Math.asin(d.y) * 180) / Math.PI).toFixed(1)}°`]];
	return (
		<div style={{position: 'absolute', inset: 0, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={T} frame={frame} site={site} shot={10} name={stageName(T)} nameAt={s ? SLOT[s] : M.room} hdg={(Math.atan2(d.x, -d.z) * 180) / Math.PI} rows={rows} vis={() => 1} cross={false} />
			{s === 'R' ? <Callout t={T} at={SLOT.R + 1.1} until={DIVE} p={project(lab.x, lab.y, lab.z)} dx={300} dy={-120} jp="AI R&D CENTER" en="BUILDING 1 / 1F" hot /> : null}
		</div>
	);
};
