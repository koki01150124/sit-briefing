/** HUD of the approach: height over the target, the town as it is put together, the way along the railway. */
import {fromHere} from './transfer.ts';
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Abs, Callout, Chrome, DIM, HAIR, HOT, INK, M as EDGE, blinkIn, makeProjector, pad} from '../hud/Hud.tsx';
import {english} from '../hud/english.ts';
import {COND, MONO} from '../hud/fonts.ts';
import type {Site} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, easeOut, ramp, smooth} from '../timeline.ts';
import {briefGlitch} from '../mission/brief.ts';
import {M} from '../mission/timeline.ts';
import {CrossingHud} from './CrossingHud.tsx';
import {LAT, LON, altitude, spot, under} from './geo.ts';
import line from './line.json' with {type: 'json'};
import {LINE, TOTAL, applySky, approachPose, approachState, candidate, wentAt} from './path.ts';
import {heightOf, reliefAt} from './relief.ts';
import {countStreet} from './street.ts';
import type {Network, Shibuya} from './scene.ts';

const length = (p: number[]) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
const comma = (n: number, d = 0) => n.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
const Plate = ({pad: p = '-10px -16px -14px'}: {pad?: string}) => <div style={{position: 'absolute', inset: p, background: 'rgba(2,5,10,0.66)', zIndex: -1}} />;

const Build = ({T, data}: {T: number; data: Shibuya}) => {
	const rows = useMemo(() => {
		const sorted = (a: [number, number][]) => a.sort((p, q) => p[0] - q[0]), sum = (list: {p: number[]}[]) => sorted(list.map((r) => [fromHere(r.p[0], r.p[1]), length(r.p) / 1000]));
		return {land: data.relief.levels.map((_, i, a): [number, number] => [(i / (a.length - 1)) * 420 + 150, 1]), rails: sum(data.rails.map((p) => ({p}))), roads: sum(data.roads), things: sorted([...countStreet(data.street), ...data.crossings.map((p): [number, number] => [fromHere(p[0], p[1]), 1])]), blocks: sorted(data.buildings.map((b) => [fromHere(b.p[0], b.p[1]), 1]))};
	}, [data]);
	const s = approachState(T), upTo = (a: [number, number][], r: number) => { let n = 0, all = 0; for (const [d, v] of a) { all += v; if (d <= r) n += v; } return [n, all]; };
	// what the second scan has set counts as there; orange while something of it is still being sent
	const list: [string, [number, number][], number, number, number, string][] = [['RAIL TRACK', rows.rails, 1e6, M.city, 1, ' km'], ['CONTOURS', rows.land, s.land, M.streets, 0, ' LEVELS'], ['ROADS', rows.roads, s.set[0], M.streets, 1, ' km'], ['STREET', rows.things, s.set[1], M.things, 0, ''], ['BUILDINGS', rows.blocks, s.set[2], M.frames, 0, '']];
	const got = list.map(([, a, r]) => upTo(a, r)), life = ramp(T, M.life + 0.17, M.done), k = ([1, 2, 3, 4].reduce((q, i) => q + got[i][0] / got[i][1], 0) + life) / 5, done = T >= M.done;
	return (
		<Abs style={{left: EDGE, top: 168, width: 440, isolation: 'isolate', opacity: blinkIn(T, M.city) * (1 - ramp(T, M.cross - 0.2, M.cross))}}>
			<Plate />
			<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 84, lineHeight: '88px', color: done ? HOT : INK}}>{pad(k * 100 + 1e-6, 3)}<span style={{fontSize: 30, color: DIM}}> %</span></div>
			<div style={{height: 3, background: HAIR, margin: '6px 0 14px'}}><div style={{width: `${k * 100}%`, height: 3, background: HOT}} /></div>
			{list.map(([en, , , at, d, unit], i) => {
				const [n, all] = got[i], on = T >= at, busy = on && n < all;
				return (
					<div key={en} style={{display: 'flex', alignItems: 'baseline', whiteSpace: 'nowrap', lineHeight: '42px', color: busy ? HOT : INK, opacity: on ? 1 : 0.45}}>
						<span style={{fontFamily: COND, fontWeight: 500, fontSize: 27, letterSpacing: '0.05em', width: 246}}>{en}</span>
						<span style={{fontFamily: MONO, fontWeight: 500, fontSize: 25, width: 194, textAlign: 'right'}}>{on ? comma(n, d) + unit : '--'}</span>
					</div>
				);
			})}
			<div style={{display: 'flex', alignItems: 'baseline', whiteSpace: 'nowrap', lineHeight: '42px', color: T >= M.life && !done ? HOT : INK, opacity: T >= M.life ? 1 : 0.45}}><span style={{fontFamily: COND, fontWeight: 500, fontSize: 25, width: 246}}>PEOPLE / CARS / TRAINS</span><span style={{fontFamily: COND, fontWeight: 500, fontSize: 25, width: 194, textAlign: 'right'}}>{T < M.life ? '--' : done ? 'TRACKING' : 'RECEIVING'}</span></div>
		</Abs>
	);
};

/** Stations of the line that are named on the way: place, and metres along the track. */
const STOPS = ([['SHIBUYA', LAT, LON], ['MUSASHI-KOSUGI', 35.5766, 139.6596], ['YOKOHAMA', 35.4657, 139.6223], ['OFUNA', 35.3535, 139.5312], ['FUJISAWA', 35.3386, 139.4873], ['TSUJIDO', 35.33685, 139.44706]] as const).map(([en, la, lo]) => {
	const p = new THREE.Vector3(...spot(la, lo, 6)); let best = 1e9, s = 0, c = 0;
	LINE.forEach((q, i) => { if (i) c += q.distanceTo(LINE[i - 1]); const d = q.distanceTo(p); if (d < best) { best = d; s = c; } });
	return {en, p, s};
});
const Way = ({T}: {T: number}) => {
	const s = wentAt(T), left = (line.m / 1000) * (1 - s / TOTAL), W = 420;
	return (
		<Abs style={{right: EDGE, top: 168, width: W, isolation: 'isolate', opacity: blinkIn(T, M.travel + 0.25) * (1 - ramp(T, M.arrive - 0.25, M.arrive))}}>
			<Plate />
			<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px', borderBottom: `1px solid ${HAIR}`, marginBottom: 8}}>SHIBUYA → TSUJIDO STATION</div>
			<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 64, lineHeight: '74px', textAlign: 'right'}}><span style={{fontFamily: COND, fontSize: 24, color: DIM, marginRight: 14}}>REMAINING</span>{left.toFixed(1)}<span style={{fontSize: 28, color: DIM}}> km</span></div>
			<div style={{position: 'relative', height: 3, background: HAIR, margin: '12px 0 14px'}}><div style={{width: (W * s) / TOTAL, height: 3, background: HOT}} />{STOPS.map((q) => <span key={q.en} style={{position: 'absolute', left: (q.s / TOTAL) * W - 5, top: -4, width: 11, height: 11, borderRadius: 6, background: s >= q.s - 300 ? HOT : '#5c6b80'}} />)}</div>
			{STOPS.map((q) => <div key={q.en} style={{display: 'flex', alignItems: 'baseline', lineHeight: '36px', color: s >= q.s - 300 ? INK : DIM, opacity: s >= q.s - 300 ? 1 : 0.55, whiteSpace: 'nowrap'}}><span style={{fontFamily: COND, fontWeight: 500, fontSize: 24, letterSpacing: '0.04em', width: 310}}>{q.en}</span><span style={{fontFamily: MONO, fontWeight: 500, fontSize: 21, width: 110, textAlign: 'right'}}>{((line.m * q.s) / TOTAL / 1000).toFixed(1)} km</span></div>)}
		</Abs>
	);
};

/** The railways as they are drawn. */
const Rails = ({T, net}: {T: number; net: Network}) => {
	const far = useMemo(() => net.stations.map(([la, lo]) => { const p = spot(la, lo); return Math.hypot(p[0], p[2]); }).sort((a, b) => a - b), [net]);
	const w = approachState(T).wave, n = far.findIndex((d) => d > w), k = (n < 0 ? far.length : n) / far.length, busy = k < 1;
	return (
		<Abs style={{left: EDGE, top: 168, width: 400, isolation: 'isolate', opacity: blinkIn(T, M.net) * (1 - ramp(T, M.travel - 0.1, M.travel + 0.2))}}>
			<Plate />
			<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px'}}>RAIL NETWORK / GREATER TOKYO</div>
			<div style={{height: 3, background: HAIR, margin: '6px 0 12px'}}><div style={{width: `${k * 100}%`, height: 3, background: HOT}} /></div>
			{([['LINES', net.names, ''], ['STATIONS', net.stations.length, ''], ['LENGTH', net.km, ' km']] as const).map(([jp, v, unit]) => <div key={jp} style={{display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', lineHeight: '46px', whiteSpace: 'nowrap', color: busy ? HOT : INK}}><span style={{fontFamily: COND, fontWeight: 500, fontSize: 25}}>{jp}</span><span style={{fontFamily: MONO, fontWeight: 500, fontSize: 32}}>{comma(v * k)}{unit}</span></div>)}
		</Abs>
	);
};
/** The search along the tracks, and what it has found. */
const Search = ({T, net}: {T: number; net: Network}) => {
	const f = approachState(T).front, n = net.stations.filter((q) => q[2] <= f).length, found = T >= M.found, done = T >= M.take, W = 520;
	return (
		<Abs style={{right: EDGE, top: 168, width: W, isolation: 'isolate', opacity: blinkIn(T, M.search - 0.1) * (1 - ramp(T, M.travel - 0.1, M.travel + 0.2))}}>
			<Plate />
			<div style={{display: 'flex', justifyContent: 'space-between', fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px', borderBottom: `1px solid ${HAIR}`, marginBottom: 8}}><span>ROUTE SEARCH / FROM SHIBUYA</span><span style={{color: HOT, opacity: found || Math.floor(T * 6) % 2 ? 1 : 0.35}}>{done ? 'IDENTIFIED' : found ? '3 CANDIDATES' : 'SEARCHING'}</span></div>
			<div style={{display: 'flex', alignItems: 'baseline', whiteSpace: 'nowrap', lineHeight: '58px'}}><span style={{fontFamily: COND, fontSize: 22, color: DIM, width: 120}}>STATIONS</span><span style={{fontFamily: MONO, fontWeight: 500, fontSize: 46, width: 150, textAlign: 'right'}}>{comma(n)}</span><span style={{fontFamily: MONO, fontWeight: 500, fontSize: 26, color: DIM, width: 250, textAlign: 'right'}}>{(Math.max(0, f) / 1000).toFixed(1)} KM OUT</span></div>
			{found ? net.routes.map((r, i) => {
				const k = easeOut(candidate(T, i)), hot = done && i === 0;
				return (
					<div key={r.jp} style={{marginTop: 8, opacity: k === 0 ? 0 : done && i ? 0.42 : 1, color: hot ? HOT : INK, whiteSpace: 'nowrap'}}>
						<div style={{display: 'flex', alignItems: 'baseline', fontFamily: COND, fontWeight: 500, fontSize: 22, lineHeight: '32px'}}><span style={{width: 278}}>{english(r.jp)}</span><span style={{width: 122, fontSize: 19, color: hot ? HOT : DIM}}>{english(r.change)}</span><span style={{width: 120, textAlign: 'right', fontFamily: MONO, fontSize: 23}}>{((r.m * k) / 1000).toFixed(1)} km</span></div>
						<div style={{height: 5, background: 'rgba(176,199,230,0.13)'}}><div style={{height: 5, width: `${(100 * r.m * k) / 60000}%`, background: hot ? HOT : INK}} /></div>
					</div>
				);
			}) : null}
			{found ? <div style={{height: 46, marginTop: 14}}>{done ? <span style={{display: 'inline-block', background: HOT, color: '#0a0704', fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '40px', padding: '0 14px', textShadow: 'none', opacity: blinkIn(T, M.take)}}>RECORD MATCH / SHONAN-SHINJUKU LINE</span> : null}</div> : null}
		</Abs>
	);
};
/** Names on the map of the railways. */
const TOWNS = ([['TOKYO', 35.6812, 139.7671], ['OMIYA', 35.9063, 139.6239], ['CHIBA', 35.6131, 140.1134], ['HACHIOJI', 35.6556, 139.3389], ['YOKOHAMA', 35.4657, 139.6223], ['ODAWARA', 35.2564, 139.1553], ['NARITA', 35.7776, 140.3186], ['KUMAGAYA', 36.1395, 139.3895]] as const).map(([jp, la, lo]) => ({jp, p: spot(la, lo, 5)}));

export const ApproachHud = ({data, net, site}: {data: Shibuya; net: Network; site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 1, 4e7), []);
	const tall = useMemo(() => data.buildings.reduce((a, b) => (b.h > a.h ? b : a)), [data]);
	if (T < M.city - 0.3) return null;
	const pose = approachPose(T + 0.2 / FPS); applySky(cam, pose);
	const project = makeProjector(cam), dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = under(pose.pos), h = altitude(pose.pos), g = briefGlitch(T);
	const fly = T >= M.travel, down = T >= M.cross && T < M.rise;
	const vis = (at: number) => smooth(ramp(T, M.city - 0.3 + at * 0.4, M.city + at * 0.4)) * (g > 0.5 && frame % 2 ? 0.55 : 1);
	const rows: [string, string][] = [['LAT', `${la.toFixed(4)}°`], ['LON', `${lo.toFixed(4)}°`], ['ALT', h >= 10000 ? `${comma(h / 1000, 1)} km` : `${h.toFixed(0)} m`], ['PITCH', `${((Math.asin(dir.y) * 180) / Math.PI).toFixed(1)}°`]];
	const place: Site = {...site, title: fly ? {jp: 'TSUJIDO', en: 'TSUJIDO', jpSize: 40} : T >= M.net ? {jp: 'RAIL NETWORK', en: 'RAIL NETWORK', jpSize: 40} : {jp: 'SHIBUYA', en: 'SHIBUYA', jpSize: 40}};
	const name = fly ? 'TRANSIT' : down ? (T >= M.past ? 'RECORD ANALYSIS' : 'LIVE CHECK') : T >= M.search ? 'ROUTE SEARCH' : T >= M.rise ? 'NETWORK VIEW' : 'CITY ASSEMBLY', at = fly ? M.travel : down ? (T >= M.past ? M.past : M.cross) : T >= M.search ? M.search : T >= M.rise ? M.rise : M.city;
	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateX(${g > 0.05 ? Math.sin(frame * 91.7) * g * 14 : 0}px)`, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)', isolation: 'isolate'}}>
			<Chrome t={T} frame={frame} site={place} shot={T < M.cross ? 1 : down ? 2 : fly ? 4 : 3} name={name} nameAt={at} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={vis} cross={false} />
			{T >= M.city && T < M.cross ? <Build T={T} data={data} /> : null}
			{down ? <CrossingHud T={T} project={project} /> : null}
			{T >= M.net && T < M.travel + 0.2 ? <Rails T={T} net={net} /> : null}
			{T >= M.search - 0.1 && T < M.travel + 0.2 ? <Search T={T} net={net} /> : null}
			{T >= M.net && T < M.travel + 0.3 ? TOWNS.map((q) => { const p = project(...q.p), on = ramp(T, M.net + 0.9, M.net + 1.4) * (1 - ramp(T, M.travel, M.travel + 0.3)), clear = p.x > 520 && p.x < (T >= M.search - 0.2 ? WIDTH - 640 : WIDTH - 80) && p.y > 110 && p.y < HEIGHT - 90; return clear ? <div key={q.jp} style={{position: 'absolute', left: p.x + 10, top: p.y - 30, fontFamily: COND, fontWeight: 500, fontSize: 20, lineHeight: '26px', color: INK, textShadow: '0 0 5px #000, 0 0 5px #000, 0 0 3px #000', opacity: on}}>{q.jp}</div> : null; }) : null}
			{fly && T < M.arrive ? <Way T={T} /> : null}
			<div style={{position: 'absolute', inset: 0}}>
				<Callout t={T} at={M.done + 0.1} until={M.cross - 0.05} p={project(-70, 0, -110)} dx={-120} dy={130} jp="SHIBUYA CROSSING" en="LAST KNOWN POSITION" hot />
				<Callout t={T} at={M.done + 0.35} until={M.cross - 0.05} p={project(tall.p[0], tall.h + heightOf(data.relief)(tall.p[0], tall.p[1]) * reliefAt(T), tall.p[1])} dx={170} dy={-70} jp="SCRAMBLE SQUARE" en={`H ${tall.h.toFixed(0)} m`} hot={T < M.solid + 1.3} />
				<Callout t={T} at={M.net + 0.1} until={M.travel - 0.1} p={project(0, 0, 0)} dx={-110} dy={-150} jp="SHIBUYA" en="FROM" hot={T >= M.take} />
				<Callout t={T} at={M.search + 0.1} until={M.travel - 0.1} p={project(...spot(35.33685, 139.44706))} dx={110} dy={130} jp="TSUJIDO STATION" en="TO" hot={T >= M.found} />
				{fly ? STOPS.slice(1).map((q, i) => ({q, i, p: project(q.p.x, q.p.y, q.p.z)})).filter(({p}) => p.x < WIDTH - EDGE - 460 || p.y > 660).map(({q, i, p}) => <Callout key={q.en} t={T} at={i === 4 ? M.arrive - 1.5 : timeAt(q.s) - 0.15} until={M.arrive - 0.1} p={p} dx={-170} dy={i === 4 ? 130 : -110} jp={q.en} en={`${(q.s / 1000).toFixed(1)} KM`} hot={i === 4} />) : null}
			</div>
		</div>
	);
};
/** When the head of the line passes a place. */
const timeAt = (s: number) => { let a = M.travel, b = M.arrive; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (wentAt(m) < s) a = m; else b = m; } return b; };
