/** Display of the other ways to the one who is looked for (campus.ts): the frame of the picture, for R also a tag on the ground floor. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Callout, Chrome, INK, makeProjector} from '../hud/Hud.tsx';
import {applyPose} from '../scene/camera.ts';
import {ridePose} from '../search/ride.ts';
import {P} from '../search/room.ts';
import {Brackets} from '../hud/model.tsx';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, ramp} from '../timeline.ts';
import {DIVE, DROP_FROM, FALLEN, LOCK, PART_FROM, SLOT, hunting, stage, stageName, stagePose} from './campus.ts';
import {TARGET} from './lab.ts';
import {selectPose} from './select.ts';
import {M, clock} from './timeline.ts';

/** He is caught and kept in the brackets all the way down to his back. */
export const Lock = ({T, cam}: {T: number; cam: THREE.PerspectiveCamera}) => {
	const project = makeProjector(cam), at = P(TARGET.u, 1.05, TARGET.v), p = project(at.x, at.y, at.z), q = project(at.x, at.y + 0.75, at.z), out = 1 - ramp(T, FALLEN - 0.35, FALLEN - 0.05);
	return (
		<>
			<Brackets t={T} at={LOCK} x={p.x} y={p.y} size={Math.max(40, 1.25 * Math.hypot(q.x - p.x, q.y - p.y))} opacity={out} />
			<Callout t={T} at={LOCK + 0.25} until={DIVE + 0.55} p={p} dx={300} dy={-120} jp="SUBJECT LOCKED" en="BUILDING 1 / 1F" hot />
		</>
	);
};
export const CampusHud = ({site}: {site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, s = stage(T), cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.2, 7000), []);
	const p = hunting(T) ? ridePose(clock(T), true) : stagePose(T, selectPose(s === 'D' ? DROP_FROM : PART_FROM)), d = p.target.clone().sub(p.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, p.pos.x, p.pos.z);
	applyPose(cam, p);
	const project = makeProjector(cam), lab = P(-8, 0.2, -9);
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${p.pos.y.toFixed(1)} m`], ['PITCH', `${((Math.asin(d.y) * 180) / Math.PI).toFixed(1)}°`]];
	return (
		<div style={{position: 'absolute', inset: 0, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={T} frame={frame} site={site} shot={s === 'R' ? 8 : 10} name={s === 'R' && T >= LOCK ? 'SUBJECT LOCKED' : stageName(T)} nameAt={s === 'R' && T >= LOCK ? LOCK : s ? SLOT[s] : M.room} hdg={(Math.atan2(d.x, -d.z) * 180) / Math.PI} rows={rows} vis={() => 1} cross={false} />
			{s === 'R' ? <Callout t={T} at={SLOT.R + 1.15} until={LOCK - 0.05} p={project(lab.x, lab.y, lab.z)} dx={300} dy={-120} jp="AI R&D CENTER" en="BUILDING 1 / 1F" hot /> : null}
			{s === 'R' ? <Lock T={T} cam={cam} /> : null}
		</div>
	);
};
