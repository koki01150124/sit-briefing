/** HUD of the approach: names in the town, the search along the railways, the way to Tsujido. The top left stays empty. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Callout, Chrome, INK, M as EDGE, blinkIn, makeProjector} from '../hud/Hud.tsx';
import {DATA, GREY, Notes, ORANGE, Row, Table} from '../hud/model.tsx';
import {english} from '../hud/english.ts';
import type {Site} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, easeOut, ramp, smooth} from '../timeline.ts';
import {briefGlitch} from '../mission/brief.ts';
import {M} from '../mission/timeline.ts';
import {CrossingHud} from './CrossingHud.tsx';
import {LAT, LON, altitude, spot, under} from './geo.ts';
import line from './line.json' with {type: 'json'};
import {FLY, LINE, TOTAL, aloft, applySky, approachPose, approachState, candidate, detour, wentAt} from './path.ts';
import {CAMS} from './stops.ts';
import {POSTS, current, postAt, straight} from './transit.ts';
import {heightOf, reliefAt} from './relief.ts';
import type {Network, Shibuya} from './scene.ts';

const comma = (n: number, d = 0) => n.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});

/** Stations of the line that are named on the way: place, and metres along the track. */
const STOPS = ([['SHIBUYA', LAT, LON], ['MUSASHI-KOSUGI', 35.5766, 139.6596], ['YOKOHAMA', 35.4657, 139.6223], ['OFUNA', 35.3535, 139.5312], ['FUJISAWA', 35.3386, 139.4873], ['TSUJIDO', 35.33685, 139.44706]] as const).map(([en, la, lo]) => {
	const p = new THREE.Vector3(...spot(la, lo, 6)); let best = 1e9, s = 0, c = 0;
	LINE.forEach((q, i) => { if (i) c += q.distanceTo(LINE[i - 1]); const d = q.distanceTo(p); if (d < best) { best = d; s = c; } });
	return {en, p, s};
});
const Way = ({T}: {T: number}) => {
	const s = wentAt(T), left = (line.m / 1000) * (1 - s / TOTAL), next = STOPS.findIndex((q) => s < q.s - 300);
	return (
		<Table title="SHIBUYA - TSUJIDO" side={<span style={{color: ORANGE}}>{left.toFixed(1)} KM</span>} width={360} opacity={blinkIn(T, M.travel + 0.25) * (1 - ramp(T, M.arrive - 0.25, M.arrive))}>
			{STOPS.map((q, i) => { const past = s >= q.s - 300; return <Row key={q.en} hot={i === next} dim={past} cells={[[q.en, 190], [`${((line.m * q.s) / TOTAL / 1000).toFixed(1)} KM`, 90], [past ? 'CLEAR' : i === next ? 'TRACK' : 'PEND', 0]]} />; })}
		</Table>
	);
};

/** The search along the tracks, and what it has found. */
const Search = ({T, net}: {T: number; net: Network}) => {
	const f = approachState(T).front, n = net.stations.filter((q) => q[2] <= f).length, found = T >= M.found, done = T >= M.take;
	return (
		<Table title="ROUTE SEARCH" side={<span style={{color: ORANGE, opacity: found || Math.floor(T * 6) % 2 ? 1 : 0.4}}>{done ? 'MATCH' : found ? '3 FOUND' : 'SCAN'}</span>} width={400} opacity={blinkIn(T, M.search - 0.1) * (1 - ramp(T, M.travel - 0.1, M.travel + 0.2))}>
			<Row cells={[[`STATIONS ${comma(n)}`, 200], [`${(Math.max(0, f) / 1000).toFixed(1)} KM OUT`, 0]]} />
			{net.routes.map((r, i) => { const k = easeOut(candidate(T, i)), hot = done && i === 0; return <Row key={r.jp} hot={hot} dim={done && !hot} show={k === 0 ? 0 : 1} cells={[[english(r.jp).replace(' LINE', ''), 215], [`${((r.m * k) / 1000).toFixed(1)} KM`, 90], [hot ? 'MATCH' : done ? 'CLEAR' : 'PEND', 0]]} />; })}
		</Table>
	);
};
/** Names on the map of the railways. */
const TOWNS = ([['TOKYO', 35.6812, 139.7671], ['OMIYA', 35.9063, 139.6239], ['CHIBA', 35.6131, 140.1134], ['HACHIOJI', 35.6556, 139.3389], ['YOKOHAMA', 35.4657, 139.6223], ['ODAWARA', 35.2564, 139.1553], ['NARITA', 35.7776, 140.3186], ['KUMAGAYA', 36.1395, 139.3895]] as const).map(([jp, la, lo]) => ({jp, p: spot(la, lo, 5)}));

export const ApproachHud = ({data, net, site}: {data: Shibuya; net: Network; site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 1, 4e7), []);
	const tall = useMemo(() => data.buildings.reduce((a, b) => (b.h > a.h ? b : a)), [data]);
	if (T < M.city - 0.3) return null;
	const pose = approachPose(T + 0.2 / FPS); applySky(cam, pose);
	const project = makeProjector(cam), dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = detour.place?.(T) ?? under(pose.pos), h = altitude(pose.pos), g = briefGlitch(T);
	const fly = T >= M.travel, down = T >= M.cross && T < M.rise;
	const vis = (at: number) => smooth(ramp(T, M.city - 0.3 + at * 0.4, M.city + at * 0.4)) * (g > 0.5 && Math.floor(frame) % 2 ? 0.55 : 1);
	const rows: [string, string][] = [['LAT', `${la.toFixed(4)}°`], ['LON', `${lo.toFixed(4)}°`], ['ALT', h >= 10000 ? `${comma(h / 1000, 1)} km` : `${h.toFixed(0)} m`], ['PITCH', `${((Math.asin(dir.y) * 180) / Math.PI).toFixed(1)}°`]];
	const post = CAMS[postAt(T)]?.name, name = fly ? (post ?? 'TRANSIT') : down ? (T >= M.past ? 'RECORD ANALYSIS' : 'LIVE CHECK') : T >= M.search ? 'ROUTE SEARCH' : T >= M.rise ? 'NETWORK VIEW' : 'CITY ASSEMBLY', at = fly ? (post ? POSTS[postAt(T)] : M.travel) : down ? (T >= M.past ? M.past : M.cross) : T >= M.search ? M.search : T >= M.rise ? M.rise : M.city;
	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateX(${g > 0.05 ? Math.sin(frame * 91.7) * g * 14 : 0}px)`, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)', isolation: 'isolate'}}>
			<Notes.Provider value={down && T >= M.past ? ['ARCHIVE'] : []}><Chrome t={T} frame={frame} site={site} shot={T < M.cross ? 1 : down ? 2 : fly ? 4 : 3} name={name} nameAt={at} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={vis} cross={false} /></Notes.Provider>
			{down ? <CrossingHud T={T} project={project} /> : null}
			{T >= M.search - 0.1 && T < M.travel + 0.2 ? <Search T={T} net={net} /> : null}
			{T >= M.net && T < M.travel + 0.3 ? TOWNS.map((q) => { const p = project(...q.p), on = ramp(T, M.net + 0.9, M.net + 1.4) * (1 - ramp(T, M.travel, M.travel + 0.3)), clear = p.x > 80 && p.x < WIDTH - 440 && p.y > 110 && p.y < HEIGHT - 90 && !(p.x < 520 && p.y > 760); return clear ? <div key={q.jp} style={{position: 'absolute', left: p.x + 10, top: p.y - 30, fontFamily: DATA, fontWeight: 500, fontSize: 15, lineHeight: '22px', color: GREY, textShadow: '0 0 5px #000, 0 0 5px #000, 0 0 3px #000', opacity: on}}>{q.jp}</div> : null; }) : null}
			{fly && T < M.arrive ? <Way T={T} /> : null}
			<div style={{position: 'absolute', inset: 0}}>
				<Callout t={T} at={M.done + 0.1} until={FLY.at + 0.55} p={project(-70, 0, -110)} dx={400} dy={60} jp="SHIBUYA CROSSING" en="LAST KNOWN POSITION" hot />
				<Callout t={T} at={M.done + 0.35} until={FLY.at + 0.55} p={project(tall.p[0], tall.h + heightOf(data.relief)(tall.p[0], tall.p[1]) * reliefAt(T) * aloft(T), tall.p[1])} dx={230} dy={80} jp="SCRAMBLE SQUARE" en={`H ${tall.h.toFixed(0)} m`} hot={T < M.solid + 1.3} />
				<Callout t={T} at={M.net + 0.1} until={M.travel - 0.1} p={project(0, 0, 0)} dx={-110} dy={-150} jp="SHIBUYA" en="FROM" hot={T >= M.take} />
				<Callout t={T} at={M.search + 0.1} until={M.travel - 0.1} p={project(...spot(35.33685, 139.44706))} dx={110} dy={130} jp="TSUJIDO STATION" en="TO" hot={T >= M.found} />
				{fly ? STOPS.slice(1).map((q, i) => ({q, i, p: project(...((current === 'D' ? straight(q.s) : q.p).toArray() as [number, number, number]))})).filter(({p}) => (!current || (current === 'D' && T > M.travel + 1)) && ( p.x < WIDTH - EDGE - 460 && !(p.x < 700 && p.y > 700))).map(({q, i, p}) => <Callout key={q.en} t={T} at={i === 4 ? M.arrive - 1.5 : timeAt(q.s) - 0.15} until={M.arrive - 0.1} p={p} dx={-170} dy={i === 4 ? 130 : -110} jp={q.en} en={`${(q.s / 1000).toFixed(1)} KM`} hot={i === 4} />) : null}
			</div>
		</div>
	);
};
/** When the head of the line passes a place. */
const timeAt = (s: number) => { let a = M.travel, b = M.arrive; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (wentAt(m) < s) a = m; else b = m; } return b; };
