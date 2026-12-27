/** HUD of the parts seen from the air: title, layer counts, route choice, end title. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Abs, Callout, Chrome, DIM, HAIR, HOT, INK, M as EDGE, blinkIn, makeProjector, pad, typed} from '../hud/Hud.tsx';
import {COND, JP, MONO} from '../hud/fonts.ts';
import {applyPose} from '../scene/camera.ts';
import type {CityData} from '../scene/city.ts';
import {STATION} from '../search/ride.ts';
import {along, mark} from '../search/route.ts';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, easeOut, lerp, ramp} from '../timeline.ts';
import {briefGlitch, briefPose, layerAt} from './brief.ts';
import {M} from './timeline.ts';

export type Routes = {m: number; p: number[]}[];
const length = (p: number[]) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };

/** Big words with a colour fringe that settles. */
export const Title = ({t, at, small, big, sub, size = 150}: {t: number; at: number; small: string; big: string; sub: string; size?: number}) => {
	const k = easeOut(ramp(t, at, at + 0.5)), f = 2 + 16 * (1 - k);
	return (
		<div style={{position: 'absolute', left: 0, right: 0, top: 372, textAlign: 'center', opacity: blinkIn(t, at)}}>
			<div style={{fontFamily: COND, fontWeight: 600, fontSize: 34, lineHeight: '44px', letterSpacing: '0.3em', marginRight: '-0.3em', color: HOT}}>{typed(small, t, at + 0.1, 40)}</div>
			<div style={{fontFamily: COND, fontWeight: 600, fontSize: size, lineHeight: `${size * 1.08}px`, letterSpacing: `${lerp(0.3, 0.08, k)}em`, marginRight: `${-lerp(0.3, 0.08, k)}em`, color: '#eef4fd', textShadow: `${-f}px 0 0 rgba(255,60,40,0.55), ${f}px 0 0 rgba(40,140,255,0.55), 0 0 34px rgba(0,0,0,0.9)`}}>{big}</div>
			<div style={{width: 900 * k, height: 2, background: HAIR, margin: '14px auto'}} />
			<div style={{fontFamily: JP, fontWeight: 500, fontSize: 30, lineHeight: '44px', letterSpacing: '0.16em', color: INK}}>{typed(sub, t, at + 0.25, 40)}</div>
		</div>
	);
};

const Layers = ({t, data}: {t: number; data: CityData}) => {
	const total = useMemo(() => [data.roads.reduce((s, r) => s + length(r.p), 0) / 1000, data.rails.reduce((s, r) => s + length(r), 0) / 1000, data.buildings.length, length(data.coast!) / 1000], [data]);
	const rows: [string, string, number, number, string][] = [['道路', 'ROADS', M.roads, 1, ' km'], ['鉄道', 'RAIL TRACK', M.rails, 1, ' km'], ['建物', 'BUILDINGS', M.build, 0, ''], ['海岸線', 'COASTLINE', M.coast, 1, ' km']];
	const all = rows.reduce((s, r) => s + layerAt(t, r[2]), 0) / rows.length, out = 1 - ramp(t, M.dive - 0.1, M.dive + 0.15);
	return (
		<Abs style={{left: EDGE, top: 168, width: 430, opacity: blinkIn(t, M.map + 0.1) * out}}>
			<div style={{position: 'absolute', inset: '-10px -16px -14px', background: 'rgba(2,5,10,0.62)', zIndex: -1}} />
			<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 84, lineHeight: '88px', color: INK}}>{pad(all * 100, 3)}<span style={{fontSize: 30, color: DIM}}> %</span></div>
			<div style={{height: 3, background: HAIR, margin: '6px 0 14px'}}><div style={{width: `${all * 100}%`, height: 3, background: HOT}} /></div>
			{rows.map(([jp, en, at, d, unit], i) => {
				const k = layerAt(t, at), on = t >= at, busy = on && k < 1;
				return (
					<div key={en} style={{display: 'flex', alignItems: 'baseline', whiteSpace: 'nowrap', lineHeight: '42px', color: busy ? HOT : on ? INK : DIM, opacity: on ? 1 : 0.5}}>
						<span style={{fontFamily: JP, fontWeight: 500, fontSize: 25, width: 92}}>{jp}</span><span style={{fontFamily: COND, fontWeight: 500, fontSize: 21, letterSpacing: '0.05em', width: 150, color: busy ? HOT : DIM}}>{en}</span>
						<span style={{fontFamily: MONO, fontWeight: 500, fontSize: 25, width: 188, textAlign: 'right'}}>{on ? (total[i] * k).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}) + unit : '--'}</span>
					</div>
				);
			})}
		</Abs>
	);
};

const Choice = ({t, routes}: {t: number; routes: Routes}) => {
	const rows = [{n: '経路 1', m: mark('gate'), at: M.routes + 0.2, hot: true}, ...routes.map((r, i) => ({n: `経路 ${i + 2}`, m: r.m, at: M.routes + 0.5 + i * 0.3, hot: false}))];
	const done = t >= M.choose, out = 1 - ramp(t, M.dive - 0.1, M.dive + 0.15);
	return (
		<Abs style={{right: EDGE, top: 168, width: 520, opacity: blinkIn(t, M.routes) * out}}>
			<div style={{position: 'absolute', inset: '-10px -16px -14px', background: 'rgba(2,5,10,0.7)', zIndex: -1}} />
			<div style={{fontFamily: JP, fontWeight: 500, fontSize: 22, lineHeight: '36px', color: DIM, borderBottom: `1px solid ${HAIR}`, marginBottom: 10}}>辻堂駅 → 湘南工科大学</div>
			{rows.map((r) => {
				const k = easeOut(ramp(t, r.at, r.at + 0.7)), c = done && r.hot ? HOT : INK;
				return (
					<div key={r.n} style={{display: 'flex', alignItems: 'center', height: 48, opacity: t < r.at ? 0 : done && !r.hot ? 0.45 : 1, color: c, whiteSpace: 'nowrap'}}>
						<span style={{fontFamily: JP, fontWeight: 500, fontSize: 23, width: 92}}>{r.n}</span>
						<span style={{width: 300, height: 14, background: 'rgba(176,199,230,0.13)'}}><span style={{display: 'block', height: 14, width: (300 * r.m * k) / 2000, background: c}} /></span>
						<span style={{fontFamily: MONO, fontWeight: 500, fontSize: 25, width: 128, textAlign: 'right'}}>{((r.m * k) / 1000).toFixed(1)} km</span>
					</div>
				);
			})}
			<div style={{height: 46, marginTop: 6}}>{done ? <span style={{display: 'inline-block', background: HOT, color: '#0a0704', fontFamily: JP, fontWeight: 500, fontSize: 24, lineHeight: '40px', padding: '0 14px', textShadow: 'none', opacity: blinkIn(t, M.choose)}}>経路 1 を選択　徒歩 21 分</span> : null}</div>
		</Abs>
	);
};

export const MissionHud = ({data, site, routes}: {data: CityData; site: Site; routes: Routes}) => {
	const frame = useCurrentFrame(), t = frame / FPS;
	const cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 1, 7000), []), pose = briefPose(t + 0.2 / FPS);
	applyPose(cam, pose);
	const project = makeProjector(cam), dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const g = briefGlitch(t), vis = (at: number) => blinkIn(t, at) * (g > 0.5 && frame % 2 ? 0.55 : 1), end = t >= M.end;
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${pose.pos.y.toFixed(1)} m`], ['PITCH', `${((Math.asin(dir.y) * 180) / Math.PI).toFixed(1)}°`]];
	const name = end ? 'BRIEFING END' : t < M.map ? 'BRIEFING' : t < M.routes ? 'DATA LAYERS' : t < M.dive ? 'ROUTE SELECT' : 'DESCENT', at = end ? M.end : t < M.map ? M.title : t < M.routes ? M.map : t < M.dive ? M.routes : M.dive;
	const [mx, mz] = along(mark('gate') * 0.55), top = t < M.dive;
	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateX(${g > 0.05 ? Math.sin(frame * 91.7) * g * 14 : 0}px)`, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={t} frame={frame} site={site} shot={end ? 12 : t < M.map ? 1 : t < M.routes ? 2 : t < M.dive ? 3 : 4} name={name} nameAt={at} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={vis} cross={false} />
			{t < M.map ? <Title t={t} at={M.title} small="OBJECTIVE" big="PERSON SEARCH" sub="辻堂駅から、AI R&D Center まで" /> : null}
			{end ? <Title t={t} at={M.end + 0.15} small="TARGET FOUND" big="SEARCH BRIEFING" sub="END" size={132} /> : null}
			{t >= M.map && !end ? <Layers t={t} data={data} /> : null}
			{t >= M.routes && !end ? <Choice t={t} routes={routes} /> : null}
			{t >= M.map && top ? <>
				<Callout t={t} at={M.roads + 0.5} p={project(0, 18, 0)} dx={150} dy={-130} jp="湘南工科大学" en="DESTINATION" hot={t >= M.choose} />
				<Callout t={t} at={t < M.routes ? M.rails + 0.7 : M.routes} until={t < M.routes ? M.coast - 0.9 : 99} p={project(STATION[0], 12, STATION[1])} dx={130} dy={-30} jp="辻堂駅" en="START" hot={t >= M.choose} />
				<Callout t={t} at={M.choose + 0.15} p={project(mx, 4, mz)} dx={190} dy={60} jp="歩く道" en="ROUTE 1" sub="1.5 km" hot />
			</> : null}
			{!top && !end ? <Callout t={t} at={M.dive + 0.1} until={M.station - 0.15} p={project(STATION[0], 9, STATION[1] + 14)} dx={170} dy={-150} jp="辻堂駅" en="TSUJIDO STATION" sub={`ALT ${pad(pose.pos.y, 4)} m`} hot /> : null}
		</div>
	);
};
