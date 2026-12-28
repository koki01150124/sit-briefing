import {useContext, useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Abs, Callout, Chrome, DIM, FilmClock, HAIR, HOT, INK, M, type V2, blinkIn, makeProjector, pad, typed} from '../hud/Hud.tsx';
import {useWords} from '../hud/english.ts';
import {COND, MONO} from '../hud/fonts.ts';
import {applyPose} from '../scene/camera.ts';
import type {CityData} from '../scene/city.ts';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, clamp01, easeOut, lerp, ramp, smooth} from '../timeline.ts';
import {CHECKS, STATION, VERDICT, rideGlitch, ridePose, rideState, speedAt, spinAt, volumesOf} from './ride.ts';
import {DIRECT_XZ} from './route.ts';
import {CUE, SHOTS} from './timeline.ts';

const NAMES: Record<number, string> = {1: 'TSUJIDO STATION', 2: 'HIGH SPEED TRANSIT', 3: 'CAMPUS SEARCH'};
const path = (p: number[], close = false) => { let s = ''; for (let i = 0; i < p.length; i += 2) s += `${i ? 'L' : 'M'}${p[i].toFixed(1)} ${p[i + 1].toFixed(1)}`; return s + (close ? 'Z' : ''); };

/** Outline of a volume as seen from the ground. */
const hull = (q: V2[]) => {
	const p = [...q].sort((a, b) => a.x - b.x || a.y - b.y), turn = (o: V2, a: V2, b: V2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
	const half = (r: V2[]) => { const h: V2[] = []; for (const c of r) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], c) <= 0) h.pop(); h.push(c); } return h.slice(0, -1); };
	return [...half(p), ...half(p.reverse())];
};

/** Brackets and outline on the building being checked. */
export const Check = ({t, i, vols, project}: {t: number; i: number; vols: {p: number[]; h: number}[]; project: (x: number, y: number, z: number) => V2}) => {
	const {on, say, face} = useWords(), c = CHECKS[i], done = t >= c.at + VERDICT, hot = !!c.hit, col = hot && done ? HOT : INK;
	const ring = (p: number[], y: number) => { const o: V2[] = []; for (let j = 0; j < p.length; j += 2) o.push(project(p[j], y, p[j + 1])); return o; };
	const v = vols.map((b) => ({roof: ring(b.p, b.h), base: ring(b.p, 0)})), all = v.flatMap((b) => [...b.roof, ...b.base]);
	if (!all.every((p) => p.ok)) return null;
	const s = lerp(1.7, 1.08, easeOut(ramp(t, c.at - 0.06, c.at + 0.2)));
	const x0 = Math.min(...all.map((p) => p.x)), x1 = Math.max(...all.map((p) => p.x)), y0 = Math.min(...all.map((p) => p.y)), y1 = Math.max(...all.map((p) => p.y));
	const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, hw = ((x1 - x0) / 2) * s, hh = ((y1 - y0) / 2) * s, L = 34;
	// brackets stay clear of the list, the readouts and the subtitle
	const bx0 = Math.max(M + 20, mx - hw), bx1 = Math.min(1400, mx + hw), by0 = Math.max(270, my - hh), by1 = Math.min(796, my + hh);
	const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, w = (bx1 - bx0) / 2, h = (by1 - by0) / 2;
	const line = (a: V2[]) => a.map((p, j) => `${j ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + 'Z';
	const k = easeOut(ramp(t, c.at, c.at + 0.25)), flash = done ? 1 - ramp(t, c.at + VERDICT, c.at + VERDICT + 0.25) : 0;
	const score = hot ? 96.4 : [12.8, 21.5, 17.2, 26.9][i];
	const lx = Math.max(M, Math.min(cx - w, 1000)), ly = Math.max(150, cy - h - 118);
	return (
		<div style={{opacity: blinkIn(t, c.at - 0.04)}}>
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}>
				{v.map((b, j) => <g key={j} fill="none" stroke={col}><path d={line(hull([...b.roof, ...b.base]))} fill={col} fillOpacity={(hot && done ? 0.1 : 0.05) + flash * 0.15} strokeWidth={2.2} strokeOpacity={0.9} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} /></g>)}
				{[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => <path key={`${a}${b}`} d={`M${cx + a * w} ${cy + b * (h - L)}V${cy + b * h}H${cx + a * (w - L)}`} fill="none" stroke={col} strokeWidth={3} />)}
			</svg>
			<Abs style={{left: lx, top: ly, whiteSpace: 'nowrap', background: 'rgba(2,5,10,0.74)', padding: '6px 16px 8px', borderLeft: `4px solid ${col}`}}>
				<div style={{fontFamily: face, letterSpacing: on ? '0.04em' : undefined, fontWeight: 500, fontSize: 34, lineHeight: '46px', color: INK}}>{typed(on ? `${say(c.bldg)} / ${say(c.dept)}` : `${c.bldg}　${c.dept}`, t, c.at, on ? 260 : 90)}</div>
				<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 20, lineHeight: '28px', color: hot && done ? HOT : DIM}}>
					{done ? (hot ? `SIGNAL DETECTED ${score}%` : `NO MATCH ${score}%`) : `MATCHING ${(score * ramp(t, c.at, c.at + VERDICT)).toFixed(1)}%`}
				</div>
			</Abs>
		</div>
	);
};

/** Everything checked so far, readable for the whole campus part. */
export const List = ({t, share}: {t: number; /** all at once: how far each check is, 1 = verdict */ share?: (i: number) => number}) => {
	const {say, face} = useWords();
	return <Abs style={{right: M, top: 150, width: 420, opacity: blinkIn(t, CUE.checks[0] - 0.2)}}>
		<div style={{position: 'absolute', inset: '-8px -10px -12px -16px', background: 'rgba(2,5,10,0.7)', zIndex: -1}} />
		{CHECKS.map((c, i) => {
			const on = share ? share(i) >= 0 : t >= c.at, done = share ? share(i) >= 1 : t >= c.at + VERDICT, col = done && c.hit ? HOT : on ? INK : DIM;
			return (
				<div key={c.bldg}>
					{i === 0 || c.hit ? <div style={{fontFamily: face, fontWeight: 500, fontSize: 18, lineHeight: '30px', color: DIM, marginTop: i ? 8 : 0, borderBottom: `1px solid ${HAIR}`}}>{say(c.hit ? '情報学部' : '工学部 工学科')}</div> : null}
					<div style={{display: 'flex', alignItems: 'center', fontFamily: face, fontWeight: 500, fontSize: 20, lineHeight: '34px', color: col, whiteSpace: 'nowrap', background: on && !done ? 'rgba(219,231,247,0.14)' : done && c.hit ? 'rgba(255,122,46,0.16)' : 'none'}}>
						<span style={{width: 222}}>{say(c.hit ? '情報学科' : c.dept)}</span><span style={{width: 74}}>{say(c.bldg)}</span>
						<span style={{fontFamily: MONO, fontSize: 17}}>{done ? (c.hit ? 'SIGNAL' : 'NO MATCH') : on ? 'MATCHING' : '--'}</span>
					</div>
				</div>
			);
		})}
	</Abs>;
};

/** Route from the station; closes in on the campus on arrival. */
const Route = ({t, data, pos, long}: {long: boolean; t: number; data: CityData; pos: THREE.Vector3}) => {
	const S = 232, z = smooth(ramp(t, 4.8, 5.4)), span = lerp(1650, 330, z), cx = lerp(-150, 5, z), cz = lerp(-650, 20, z), k = S / span;
	const st = useMemo(() => ({
		major: data.roads.filter((r) => r.c === 2).map((r) => path(r.p)).join(''), rail: data.rails.map((r) => path(r)).join(''),
		b: CHECKS.map((c) => volumesOf(data, c.full).map((v) => path(v.p, true)).join('')), all: data.named!.flatMap((n) => n.parts).map((v) => path(v.p, true)).join(''), site: path(data.site!, true),
	}), [data]);
	const s = rideState(t).scan[0];
	const trail = useMemo(() => Array.from({length: 400}, (_, i) => { const p = ridePose((i / 399) * CUE.cut4).pos; return [p.x, p.z]; }), []);
	const n = Math.floor((t / CUE.cut4) * 399), from = Math.ceil((CUE.checks[4] / CUE.cut4) * 399), way = long && t > CUE.checks[4] ? [...DIRECT_XZ, ...trail.slice(from, n + 1)] : trail.slice(0, n + 1); // the long film flies over the campus
	return (
		<svg width={S} height={S} style={{display: 'block'}}>
			<defs><clipPath id="route"><rect width={S} height={S} /></clipPath></defs>
			<rect width={S} height={S} fill="rgba(2,5,10,0.8)" />
			<g clipPath="url(#route)"><g transform={`translate(${S / 2} ${S / 2}) scale(${k}) translate(${-cx} ${-cz})`} fill="none">
				<path d={st.major} stroke={INK} strokeOpacity={0.35} strokeWidth={1.4 / k} /><path d={st.rail} stroke={INK} strokeWidth={1.2 / k} />
				<path d={st.site} stroke={INK} strokeOpacity={0.6} strokeWidth={1.2 / k} /><path d={st.all} fill={INK} fillOpacity={0.16} />
				{CHECKS.map((c, i) => (t >= c.at ? <path key={i} d={st.b[i]} fill={c.hit && t > c.at + VERDICT ? HOT : INK} fillOpacity={t > c.at + VERDICT && !c.hit ? 0.45 : 0.95} /> : null))}
				{s.z > 0 ? <circle cx={s.x} cy={s.y} r={s.z} stroke={HOT} strokeWidth={2 / k} /> : null}
				<path d={`M${[...way, [pos.x, pos.z]].map((p) => p.join(' ')).join('L')}`} stroke={HOT} strokeWidth={2.2 / k} />
				<circle cx={STATION[0]} cy={STATION[1]} r={4 / k} fill={INK} /><circle cx={pos.x} cy={pos.z} r={4.5 / k} fill={HOT} />
			</g></g>
			<rect x={0.75} y={0.75} width={S - 1.5} height={S - 1.5} fill="none" stroke={DIM} strokeWidth={1.5} />
			<text x={S - 12} y={22} textAnchor="end" fontFamily={MONO} fontSize={14} fill={INK}>N</text>
			{z > 0.5 ? <><path d={`M12 ${S - 12}h${100 * k}`} stroke={INK} strokeWidth={2} /><text x={12} y={S - 20} fontFamily={MONO} fontSize={14} fill={INK}>100 m</text></>
				: <><path d={`M12 ${S - 12}h${500 * k}`} stroke={INK} strokeWidth={2} /><text x={12} y={S - 20} fontFamily={MONO} fontSize={14} fill={INK}>500 m</text></>}
		</svg>
	);
};

export const RideHud = ({data, site}: {data: CityData; site: Site}) => {
	const frame = useCurrentFrame(), t = frame / FPS;
	const cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 1, 7000), []);
	const vols = useMemo(() => CHECKS.map((c) => volumesOf(data, c.full)), [data]);
	const shot = SHOTS.find((s) => t < s.end - 1e-6)!, long = !!useContext(FilmClock), pose = ridePose(Math.min(CUE.cut4 - 1e-3, t + 0.2 / FPS), long);
	applyPose(cam, pose);
	const project = makeProjector(cam), dir = pose.target.clone().sub(pose.pos).normalize();
	const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), flat = Math.abs(dir.y) > 0.995 ? up : dir;
	const [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const g = rideGlitch(t), vis = (at: number) => blinkIn(t, at) * (g > 0.25 && Math.floor(frame) % 2 ? 0.6 : 1);
	const i = CHECKS.findLastIndex((c) => t >= c.at - 0.04), film = useContext(FilmClock), kmh = speedAt(t) * 3.6 * (film?.rate ?? 1), checked = CHECKS.filter((c) => t >= c.at + VERDICT).length;
	const left = Math.hypot(pose.pos.x - 150, pose.pos.z - 3), bar = clamp01(kmh / (film ? 1100 : 2800));
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${pose.pos.y.toFixed(1)} m`], long && spinAt(t) > 0 && spinAt(t) < 1 ? ['ROLL', `${(360 * spinAt(t)).toFixed(0)}°`] : ['PITCH', `${((Math.asin(dir.y) * 180) / Math.PI).toFixed(1)}°`]];
	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateX(${g > 0.05 ? Math.sin(frame * 91.7) * g * 14 : 0}px)`, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={long ? t + 9 : t} frame={frame} site={site} shot={shot.id} name={long && shot.id === 1 ? 'SOUTH EXIT' : NAMES[shot.id]} nameAt={shot.start + (long ? (shot.id === 1 ? 0 : 9.05) : 0.05)} hdg={(Math.atan2(flat.x, -flat.z) * 180) / Math.PI} rows={rows} vis={long ? () => vis(-1) : vis} cross={shot.id === 2} />
			<Abs style={{left: M + 290, bottom: 84, opacity: vis(0.3), borderLeft: `1.5px solid ${HAIR}`, paddingLeft: 24}}>
				<div style={{fontFamily: COND, fontWeight: 500, fontSize: 19, lineHeight: '24px', color: DIM, letterSpacing: '0.03em'}}>{shot.id === 3 ? 'Programmes checked' : 'Ground speed'}</div>
				<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 42, lineHeight: '48px', color: shot.id === 2 || checked === 5 ? HOT : INK, whiteSpace: 'nowrap'}}>{shot.id === 3 ? `${checked}/5` : <>{Math.round(kmh).toLocaleString('en-US')} <span style={{fontSize: 20}}>km/h</span></>}</div>
				{shot.id === 3 ? <div style={{fontFamily: MONO, fontSize: 15, lineHeight: '24px', color: DIM}}>SHONAN INST. OF TECH.</div> : (
					<div style={{position: 'relative', width: 240, height: 24}}><div style={{position: 'absolute', top: 9, left: 0, right: 0, height: 5, background: HAIR}} /><div style={{position: 'absolute', top: 9, left: 0, width: 240 * bar, height: 5, background: HOT}} /></div>)}
			</Abs>
			<Abs style={{right: M, bottom: 84, opacity: vis(0.3)}}><Route t={t} data={data} pos={pose.pos} long={long} /></Abs>
			{shot.id === 1 ? <Callout t={t} at={0.3} p={project(STATION[0], 12, STATION[1] + 20)} dx={170} dy={-170} jp="辻堂駅" en="TSUJIDO STATION" sub="SEARCH START" hot /> : null}
			{shot.id === 2 ? <Callout t={t} at={2.75} until={4.2} p={project(0, 18, 10)} dx={190} dy={-150} jp="湘南工科大学" en="CAMPUS" sub={`RANGE ${pad(left, 4)} m`} hot /> : null}
			{shot.id === 2 && !(film && project(131, 9, -45).y < 350) ? <Callout t={t} at={4.2} until={4.9} p={project(131, 9, -45)} dx={90} dy={-190} jp="正門・本館" en="MAIN GATE" /> : null}
			{i >= 0 ? <Check t={t} i={i} vols={vols[i]} project={project} /> : null}
			{t >= CUE.checks[0] - 0.2 ? <List t={t} /> : null}
		</div>
	);
};
