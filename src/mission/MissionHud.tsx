/** HUD of the parts seen from the air: title, layer counts, route choice, end title. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Callout, Chrome, INK, blinkIn, makeProjector, pad} from '../hud/Hud.tsx';
import {Row, Table} from '../hud/model.tsx';
import {applyPose} from '../scene/camera.ts';
import type {CityData} from '../scene/city.ts';
import {STATION} from '../search/ride.ts';
import {along, mark} from '../search/route.ts';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, easeOut, ramp} from '../timeline.ts';
import {briefGlitch, briefPose} from './brief.ts';
import {M} from './timeline.ts';

export type Routes = {m: number; p: number[]}[];

const Choice = ({t, routes}: {t: number; routes: Routes}) => {
	const rows = [{n: 'ROUTE 1', m: mark('gate'), at: M.routes + 0.2, hot: true}, ...routes.map((r, i) => ({n: `ROUTE ${i + 2}`, m: r.m, at: M.routes + 0.5 + i * 0.3, hot: false}))];
	const done = t >= M.choose, out = 1 - ramp(t, M.dive - 0.1, M.dive + 0.15);
	return (
		<Table title="MOVEMENT AFTER ARRIVAL" width={360} opacity={blinkIn(t, M.routes) * out}>
			{rows.map((r) => { const k = easeOut(ramp(t, r.at, r.at + 0.7)), hot = done && r.hot; return <Row key={r.n} hot={hot} dim={done && !hot} show={t < r.at ? 0 : 1} cells={[[r.n, 130], [`${((r.m * k) / 1000).toFixed(1)} KM`, 100], [hot ? 'MATCH' : done ? 'CLEAR' : 'PEND', 0]]} />; })}
		</Table>
	);
};

export const MissionHud = ({data, site, routes}: {data: CityData; site: Site; routes: Routes}) => {
	const frame = useCurrentFrame(), t = frame / FPS;
	const cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 1, 7000), []), pose = briefPose(t < M.map ? Math.min(t + 0.2 / FPS, M.map - 1e-4) : t + 0.2 / FPS); // not into what is left out after M.map
	applyPose(cam, pose);
	const project = makeProjector(cam), dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const g = briefGlitch(t), vis = (at: number) => blinkIn(t, at) * (g > 0.5 && Math.floor(frame) % 2 ? 0.55 : 1);
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${pose.pos.y.toFixed(1)} m`], ['PITCH', `${((Math.asin(dir.y) * 180) / Math.PI).toFixed(1)}°`]];
	const name = t < M.map ? 'ARRIVAL' : t < M.routes ? 'DATA LAYERS' : t < M.dive ? 'ROUTE SELECT' : 'DESCENT', at = t < M.map ? M.title : t < M.routes ? M.map : t < M.dive ? M.routes : M.dive;
	const [mx, mz] = along(mark('gate') * 0.55), top = t < M.dive;
	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateX(${g > 0.05 ? Math.sin(frame * 91.7) * g * 14 : 0}px)`, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={t} frame={frame} site={site} shot={t < M.map ? 1 : t < M.routes ? 2 : t < M.dive ? 3 : 4} name={name} nameAt={at} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={vis} cross={false} />
			{t >= M.routes ? <Choice t={t} routes={routes} /> : null}
			{t >= M.map && top ? <>
				<Callout t={t} at={M.choose + 0.05} p={project(0, 18, 0)} dx={150} dy={-130} jp="SHONAN INST. OF TECHNOLOGY" en="DESTINATION" hot={t >= M.choose} />
				<Callout t={t} at={t < M.routes ? M.rails + 0.7 : M.routes} until={t < M.routes ? M.coast - 0.9 : 99} p={project(STATION[0], 12, STATION[1])} dx={130} dy={-30} jp="TSUJIDO STATION" en="START" hot={t >= M.choose} />
				<Callout t={t} at={M.choose + 0.15} p={project(mx, 4, mz)} dx={-170} dy={50} jp="SUBJECT TRAIL" en="ROUTE 1" sub="1.5 km" hot />
			</> : null}
			{!top ? <Callout t={t} at={M.dive + 0.1} until={M.station - 0.15} p={project(STATION[0], 9, STATION[1] + 14)} dx={170} dy={-150} jp="TSUJIDO STATION" en="JR TOKAIDO LINE" sub={`ALT ${pad(pose.pos.y, 4)} m`} hot /> : null}
		</div>
	);
};
