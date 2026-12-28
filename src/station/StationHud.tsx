/** HUD inside the station: what is what, with the OSM object behind it, and a plan with the own position. */
import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Abs, Callout, Chrome, DIM, HAIR, HOT, INK, M as EDGE, blinkIn, makeProjector} from '../hud/Hud.tsx';
import {COND, MONO} from '../hud/fonts.ts';
import {applyPose} from '../scene/camera.ts';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH} from '../timeline.ts';
import {briefGlitch} from '../mission/brief.ts';
import {M} from '../mission/timeline.ts';
import {AT, EXIT, GATE, LOW, NAME_BOARD, P, PASS, UP, speed, stationPose} from './path.ts';
import st from './station.json' with {type: 'json'};

const PX = 4, X0 = -72, Z0 = -40, W = 480, H = 336;
const d = (p: number[], close = false) => { let s = ''; for (let i = 0; i < p.length; i += 2) s += `${i ? 'L' : 'M'}${((p[i] - X0) * PX).toFixed(1)} ${((p[i + 1] - Z0) * PX).toFixed(1)}`; return s + (close ? 'Z' : ''); };
const Plan = ({T, pos}: {T: number; pos: THREE.Vector3}) => {
	const trail = useMemo(() => Array.from({length: 121}, (_, i) => { const p = stationPose(M.station + (AT.end * i) / 120).pos; return [p.x - st.origin[0], p.z - st.origin[1]]; }), []);
	const n = Math.max(1, Math.round(((T - M.station) / AT.end) * 120)), x = (pos.x - st.origin[0] - X0) * PX, y = (pos.z - st.origin[1] - Z0) * PX;
	return (
		<Abs style={{right: EDGE, top: 168, width: W, opacity: blinkIn(T, M.station + 0.15)}}>
			<div style={{position: 'absolute', inset: '-10px -16px -12px', background: 'rgba(2,5,10,0.74)', zIndex: -1}} />
			<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px', color: INK, borderBottom: `1px solid ${HAIR}`, marginBottom: 8}}>STATION PLAN / TSUJIDO</div>
			<svg width={W} height={H} style={{display: 'block', overflow: 'hidden'}}>
				{st.cover.map((c) => <path key={c.i} d={d(c.p, true)} fill="rgba(176,199,230,0.07)" stroke={HAIR} strokeWidth={1} />)}
				<path d={d(st.platform.p, true)} fill="rgba(176,199,230,0.16)" stroke={INK} strokeWidth={1.6} />
				{st.paths.map((p) => <path key={p.id} d={d(p.p)} fill="none" stroke={DIM} strokeOpacity={0.45} strokeWidth={Math.max(3, p.w * PX)} />)}
				{st.steps.map((p) => <path key={p.id} d={d(p.p)} fill="none" stroke={INK} strokeOpacity={0.75} strokeWidth={9} strokeDasharray="2 3" />)}
				<path d={d(trail.flat())} fill="none" stroke={HOT} strokeOpacity={0.35} strokeWidth={2} strokeDasharray="4 5" /><path d={d(trail.slice(0, n + 1).flat())} fill="none" stroke={HOT} strokeWidth={3.5} />
				<rect x={(st.gate.p[0] - X0) * PX - 5} y={(st.gate.p[1] - Z0) * PX - 5} width={10} height={10} fill="none" stroke={INK} strokeWidth={2} />
				<circle cx={x} cy={y} r={7} fill={HOT} /><circle cx={x} cy={y} r={7 + 14 * ((T * 2) % 1)} fill="none" stroke={HOT} strokeOpacity={1 - ((T * 2) % 1)} strokeWidth={2} />
			</svg>
			<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 20, lineHeight: '30px', color: DIM, marginTop: 6}}>DATA OpenStreetMap / PLATEAU</div>
		</Abs>
	);
};

export const StationHud = ({site}: {site: Site}) => {
	const frame = useCurrentFrame(), T = frame / FPS, t = T - M.station;
	const cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.1, 7000), []), pose = stationPose(T + 0.2 / FPS);
	applyPose(cam, pose);
	const project = makeProjector(cam), dir = pose.target.clone().sub(pose.pos).normalize(), [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z), g = briefGlitch(T);
	const vis = (at: number) => (at < 1 ? 1 : 0) * (g > 0.5 && Math.floor(frame) % 2 ? 0.55 : 1), spot = (p: THREE.Vector3) => project(p.x, p.y, p.z);
	const floor = pose.pos.y > UP + 0.6 ? 'GATES' : t < AT.top ? 'PLATFORM' : 'STREET', at = t < AT.foot ? 0 : t < AT.corner ? AT.foot : AT.corner;
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['FLOOR', floor], ['SPEED', `${(speed(T) * 3.6).toFixed(0)} km/h`]];
	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateX(${g > 0.05 ? Math.sin(frame * 91.7) * g * 14 : 0}px)`, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={T} frame={frame} site={site} shot={5} name={['PLATFORM', 'TICKET GATE', 'SOUTH EXIT'][at === 0 ? 0 : at === AT.foot ? 1 : 2]} nameAt={M.station + at} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={vis} cross={false} />
			<Plan T={T} pos={pose.pos} />
			<Callout t={t} at={0.02} until={1} p={spot(NAME_BOARD)} dx={-190} dy={-130} jp="TSUJIDO PLATFORM" en={`OSM WAY ${st.platform.id}`} hot />
			<Callout t={t} at={AT.top - 0.3} until={AT.gate - 0.05} p={spot(P(GATE, UP + 1, -0.02))} dx={-200} dy={-150} jp="TICKET GATES" en={`OSM NODE ${st.gate.id}`} hot />
			<Callout t={t} at={AT.gate} until={AT.down} p={spot(P((PASS.a0 + PASS.a1) / 2, UP + 0.1, EXIT.b))} dx={-200} dy={-190} jp="PASSAGE" en="OSM WAY 560333291" />
			<Callout t={t} at={AT.down - 0.1} until={AT.out + 0.1} p={spot(P(EXIT.east, LOW * 0, EXIT.b))} dx={-200} dy={-170} jp="SOUTH EXIT STAIRS" en="OSM WAY 560333289" />
		</div>
	);
};
