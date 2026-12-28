import {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Abs, Callout, Chrome, DIM, HAIR, HOT, INK, M, type V2, blinkIn, makeProjector, pad, typed} from '../hud/Hud.tsx';
import {useWords} from '../hud/english.ts';
import {COND, MONO} from '../hud/fonts.ts';
import {applyPose} from '../scene/camera.ts';
import {type Site, latLon} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, easeOut, lerp, ramp} from '../timeline.ts';
import {pulseRadius, searchGlitch, searchPose, seenAt, shotOf, sweepRadius} from './director.ts';
import {ZONE} from './interior.ts';
import {DOOR, LAB, OUTLINE, P, PEOPLE, TARGET, W, ZONES} from './room.ts';
import {CUE} from './timeline.ts';

const NAMES: Record<number, string> = {4: 'ENTERING BUILDING 1', 5: 'INTERIOR SEARCH', 6: 'SUBJECT'};
const corners = (x0: number, y0: number, x1: number, y1: number, L: number) =>
	[[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].map(([x, y, a, b]) => `M${x} ${y + b * L}V${y}H${x + a * L}`).join('');

/** Screen rectangle round a person. */
const frameOf = (i: number, project: (x: number, y: number, z: number) => V2) => {
	const q = PEOPLE[i], h = q.seat ? q.seat + 0.96 : 1.82, r = q.seat ? 0.36 : 0.34;
	const pts: V2[] = [];
	for (const a of [-r, r]) for (const b of [-r, r]) for (const y of [0, h]) { const p = P(q.u + a, y, q.v + b); pts.push(project(p.x, p.y, p.z)); }
	return {ok: pts.every((p) => p.ok), x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y))};
};

const People = ({t, project}: {t: number; project: (x: number, y: number, z: number) => V2}) => (
	<>
		{PEOPLE.map((q, i) => {
			const f = frameOf(i, project), at = seenAt[i] + 0.08;
			if (t < at || !f.ok || f.x1 < 30 || f.x0 > WIDTH - 30 || f.y1 < 130 || f.y0 > HEIGHT - 150) return null;
			const done = !q.target && t > at + 0.35, score = q.score * easeOut(ramp(t, at, at + 0.32));
			const c = q.target ? HOT : INK;
			return (
				<div key={i} style={{opacity: blinkIn(t, at) * (done ? 0.62 : 1)}}>
					<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}><path d={corners(f.x0, f.y0, f.x1, f.y1, 12)} fill="none" stroke={c} strokeWidth={1.75} /></svg>
					<Abs style={{left: f.x0, top: f.y0 - 44, fontFamily: MONO, fontSize: 14, lineHeight: '19px', whiteSpace: 'nowrap', color: c, background: 'rgba(2,5,10,0.66)', padding: '0 6px'}}>
						<div>ID {pad(i + 1, 2)}</div>
						<div>{q.target ? 'MATCHING' : done ? `NO MATCH ${q.score.toFixed(1)}%` : `MATCH ${score.toFixed(1)}%`}</div>
					</Abs>
				</div>
			);
		})}
	</>
);

const Found = ({t, project}: {t: number; project: (x: number, y: number, z: number) => V2}) => {
	const {say, face} = useWords(), f = frameOf(PEOPLE.length - 1, project);
	const locked = t >= CUE.locked, stages = [1.5, 1.36, 1.24, 1.13, 1.06], cues = [CUE.cut6, ...CUE.lockTicks, CUE.locked];
	let s = stages[0];
	for (let i = 1; i < cues.length; i++) s = lerp(s, stages[i], easeOut(ramp(t, cues[i], cues[i] + 0.13)));
	const cx = (f.x0 + f.x1) / 2, cy = (f.y0 + f.y1) / 2, w = ((f.x1 - f.x0) / 2) * s, h = ((f.y1 - f.y0) / 2) * s;
	const k = easeOut(ramp(t, CUE.locked, CUE.locked + 0.4)), c = locked ? HOT : INK;
	const [x, z] = W(TARGET.u, TARGET.v), [la, lo] = latLon(35.325, 139.4519, x, z);
	const match = locked ? TARGET.score : 34 + 58 * ramp(t, CUE.cut6 + 0.1, CUE.locked) + Math.sin(t * 40) * 3;
	const rows = [['BUILDING', say('1号館')], ['FLOOR', '1F'], ['ROOM', 'AI R&D CENTER'], ['MATCH', `${match.toFixed(1)}%`], ['LAT', la], ['LON', lo]];
	const px = Math.min(cx + w + 34, WIDTH - M - 330), py = Math.max(150, cy - h);
	return (
		<div style={{opacity: blinkIn(t, CUE.cut6 + 0.08)}}>
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}><path d={corners(cx - w, cy - h, cx + w, cy + h, locked ? 36 : 28)} fill="none" stroke={c} strokeWidth={2.5} /></svg>
			{!locked ? (
				<Abs style={{left: cx - w, top: cy - h - 34, background: 'rgba(2,5,10,0.74)', padding: '0 8px', fontFamily: MONO, fontSize: 17, lineHeight: '26px', color: INK, whiteSpace: 'nowrap'}}>MATCHING {match.toFixed(1)}%</Abs>
			) : (
				<Abs style={{left: px, top: py, width: 330}}>
					<div style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: -12, background: 'rgba(2,5,10,0.78)', zIndex: -1, opacity: k}} />
					<div style={{display: 'inline-block', background: HOT, color: '#0a0704', fontFamily: COND, fontWeight: 600, fontSize: 28, lineHeight: '38px', padding: '0 14px', textShadow: 'none', opacity: blinkIn(t, CUE.locked)}}>TARGET FOUND</div>
					<div style={{fontFamily: face, fontWeight: 500, fontSize: 31, lineHeight: '46px', color: INK, marginTop: 8, paddingLeft: 14}}>{typed('Koki Watanabe', t, CUE.locked + 0.08, 45)}</div>
					<div style={{fontFamily: MONO, fontSize: 16, lineHeight: '25px', marginTop: 4, paddingLeft: 14}}>
						{rows.map(([a, b], i) => (
							<div key={a} style={{display: 'flex', whiteSpace: 'nowrap'}}>
								<span style={{width: 112, color: DIM}}>{typed(a, t, CUE.locked + 0.2 + i * 0.07, 80)}</span>
								<span style={{color: a === 'MATCH' ? HOT : INK, fontFamily: a === 'BUILDING' ? face : MONO}}>{typed(b, t, CUE.locked + 0.26 + i * 0.07, 60)}</span>
							</div>
						))}
					</div>
				</Abs>
			)}
		</div>
	);
};

/** Plan of the ground floor, in place of the area map. */
const Plan = ({t, cam}: {t: number; cam: THREE.Vector3}) => {
	const S = 232, k = S / 50;
	const u = (cam.x - 21.5) * 0.99556 - (cam.z + 78) * 0.09409, v = (cam.x - 21.5) * 0.09409 + (cam.z + 78) * 0.99556;
	const r = sweepRadius(t), pr = pulseRadius(t), zone = ramp(t, ZONE, ZONE + 0.2);
	return (
		<svg width={S} height={S} style={{display: 'block'}}>
			<defs><clipPath id="plan"><path d={`M${OUTLINE.map((p) => p.join(' ')).join('L')}Z`} /></clipPath></defs>
			<rect width={S} height={S} fill="rgba(2,5,10,0.8)" />
			<g transform={`translate(${S / 2} ${S / 2}) scale(${k})`} fill="none">
				<path d={`M${OUTLINE.map((p) => p.join(' ')).join('L')}Z`} stroke={INK} strokeWidth={0.4} />
				<rect x={LAB.u0} y={LAB.v0} width={LAB.u1 - LAB.u0} height={LAB.v1 - LAB.v0} fill={HOT} fillOpacity={0.12 * zone} stroke={HOT} strokeOpacity={zone} strokeWidth={0.45} />
				{ZONES.map((z) => <rect key={z.en} x={z.u0} y={z.v0} width={z.u1 - z.u0} height={z.v1 - z.v0} stroke={INK} strokeOpacity={0.3} strokeWidth={0.2} />)}
				<g clipPath="url(#plan)">
					{r > 0 ? <circle cx={DOOR[0]} cy={DOOR[1]} r={r} stroke={HOT} strokeWidth={0.5} fill={HOT} fillOpacity={0.1} /> : null}
					{pr > 0 ? <circle cx={TARGET.u} cy={TARGET.v} r={pr} stroke={HOT} strokeWidth={0.5} /> : null}
				</g>
				{PEOPLE.map((p, i) => (t > seenAt[i] ? <circle key={i} cx={p.u} cy={p.v} r={p.target ? 1 : 0.65} fill={p.target ? HOT : INK} /> : null))}
				{Math.abs(u) < 25 && Math.abs(v) < 25 ? <circle cx={u} cy={v} r={0.7} stroke={INK} strokeWidth={0.3} /> : null}
			</g>
			<rect x={0.75} y={0.75} width={S - 1.5} height={S - 1.5} fill="none" stroke={DIM} strokeWidth={1.5} />
			<path d={`M12 ${S - 8}h${10 * k}`} stroke={INK} strokeWidth={2} />
			<text x={12 + 10 * k + 8} y={S - 5} fontFamily={MONO} fontSize={13} fill={INK}>10 m</text>
			<text x={12} y={19} fontFamily={MONO} fontSize={14} fill={INK}>1F</text>
			<text x={S - 12} y={19} textAnchor="end" fontFamily={MONO} fontSize={14} fill={INK}>N</text>
		</svg>
	);
};

export const SearchHud = ({site}: {site: Site}) => {
	const frame = useCurrentFrame(), t = frame / FPS;
	const cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 1, 7000), []);
	if (t >= CUE.blackout) return null;
	const shot = shotOf(t), pose = searchPose(Math.min(shot.end - 1e-3, t + 0.2 / FPS));
	applyPose(cam, pose);
	const project = makeProjector(cam);
	const dir = pose.target.clone().sub(pose.pos).normalize();
	const [la, lo] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const g = searchGlitch(t), vis = (at: number) => blinkIn(t, at) * (g > 0.5 && Math.floor(frame) % 2 ? 0.55 : 1);
	const n = seenAt.filter((s) => t > s).length;
	const room = P(6.6, 0.1, 11.3);
	const rows: [string, string][] = [['LAT', la], ['LON', lo], ['ALT', `${pose.pos.y.toFixed(1)} m`], ['PITCH', `${((Math.asin(dir.y) * 180) / Math.PI).toFixed(1)}°`]];
	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateX(${g > 0.05 ? Math.sin(frame * 91.7) * g * 10 : 0}px)`, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={t} frame={frame} site={site} shot={shot.id} name={NAMES[shot.id]} nameAt={shot.start + 0.05} hdg={(Math.atan2(dir.x, -dir.z) * 180) / Math.PI} rows={rows} vis={vis} cross={shot.id === 5} />
			<Abs style={{left: M + 290, bottom: 84, borderLeft: `1.5px solid ${HAIR}`, paddingLeft: 24}}>
				<div style={{fontFamily: COND, fontWeight: 500, fontSize: 19, lineHeight: '24px', color: DIM, letterSpacing: '0.03em'}}>{shot.id === 4 ? 'Search area' : 'Persons detected'}</div>
				<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 42, lineHeight: '48px', color: n ? HOT : INK}}>{shot.id === 4 ? '1F' : n}</div>
				<div style={{fontFamily: MONO, fontSize: 15, lineHeight: '24px', color: DIM}}>{shot.id === 4 ? 'BUILDING 1' : t >= CUE.locked ? 'MATCHED 1' : 'MATCHED 0'}</div>
			</Abs>
			<Abs style={{right: M, bottom: 84}}><Plan t={t} cam={pose.pos} /></Abs>
			{shot.id === 4 ? (
				<>
					<Callout t={t} at={ZONE + 0.05} p={project(room.x, room.y, room.z)} dx={330} dy={-330} jp="AI R&Dセンター" en="AI R&D CENTER" sub="BUILDING 1 / 1F" hot />
				</>
			) : null}
			{shot.id === 5 ? <People t={t} project={project} /> : null}
			{shot.id === 6 ? <Found t={t} project={project} /> : null}
		</div>
	);
};
