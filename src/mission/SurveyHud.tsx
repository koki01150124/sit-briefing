/** HUD of the climb over the campus: buildings are named and counted as the wave has crossed their roofs. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Abs, Callout, Chrome, DIM, HAIR, HOT, INK, M as EDGE, blinkIn, makeProjector} from '../hud/Hud.tsx';
import {COND, MONO} from '../hud/fonts.ts';
import {applyPose} from '../scene/camera.ts';
import type {CityData} from '../scene/city.ts';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, ramp} from '../timeline.ts';
import {S, reached, surveyPose} from './survey.ts';
import {M} from './timeline.ts';

/** Which ones get a label, and where it goes. */
const LABELS: Record<string, [string, number, number]> = {
	'本館': ['MAIN BLDG', 120, -90], '糸山英太郎記念教育研究総合センター': ['BLDG A', 90, 120], '1号館': ['BLDG 1', 120, -120], '4号館': ['BLDG 4', -110, -50], '9号館': ['BLDG 9', -130, -50], '5号館': ['BLDG 5', 80, 90],
};
export const SurveyHud = ({data, site}: {data: CityData; site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, t = T - M.survey;
	const cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.2, 7000), []), pose = surveyPose(T + 0.2 / FPS);
	const list = useMemo(() => data.named!.filter((b) => !b.name.startsWith('高校')).map((b) => {
		const p = b.parts.flatMap((q) => q.p), xs = p.filter((_, i) => i % 2 === 0), zs = p.filter((_, i) => i % 2), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
		return {name: b.name, h: b.h, x, z, at: reached(x, b.h, z)};
	}), [data]);
	applyPose(cam, pose);
	const project = makeProjector(cam), dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const n = list.filter((b) => t >= b.at).length, out = 1 - ramp(t, S.len - 0.25, S.len);
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${pose.pos.y.toFixed(1)} m`], ['PITCH', `${((Math.asin(dir.y) * 180) / Math.PI).toFixed(1)}°`]];
	return (
		<div style={{position: 'absolute', inset: 0, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={T} frame={frame} site={site} shot={8} name="CAMPUS SCAN" nameAt={M.survey} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={() => 1} cross={false} />
			<Abs style={{left: EDGE, top: 168, width: 330, isolation: 'isolate', opacity: blinkIn(t, S.scan - 0.2) * out}}>
				<div style={{position: 'absolute', inset: '-10px -16px -14px', background: 'rgba(2,5,10,0.66)', zIndex: -1}} />
				<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px'}}>BUILDING SCAN</div>
				<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 72, lineHeight: '80px', color: n === list.length ? HOT : INK}}>{n}<span style={{fontSize: 30, color: DIM}}> / {list.length} BLDGS</span></div>
				<div style={{height: 3, background: HAIR, marginTop: 8}}><div style={{width: `${(100 * n) / list.length}%`, height: 3, background: HOT}} /></div>
			</Abs>
			<div style={{position: 'absolute', inset: 0, isolation: 'isolate', opacity: out}}>
				{list.filter((b) => LABELS[b.name]).map((b) => { const [jp, dx, dy] = LABELS[b.name]; return <Callout key={b.name} t={t} at={b.at} until={S.len} p={project(b.x, b.h, b.z)} dx={dx} dy={dy} jp={jp} en={`H ${b.h.toFixed(1)} m`} hot={t < b.at + 0.4} />; })}
			</div>
		</div>
	);
};
