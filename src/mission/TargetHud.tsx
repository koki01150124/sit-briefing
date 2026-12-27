/** HUD of the lock on Building 1 and of the look through its walls. */
import type * as THREE from 'three';
import {Abs, Callout, DIM, HAIR, HOT, INK, M as EDGE, type V2, blinkIn, typed} from '../hud/Hud.tsx';
import {COND, MONO} from '../hud/fonts.ts';
import {P, PEOPLE} from '../search/room.ts';
import {HEIGHT, WIDTH, easeOut, ramp} from '../timeline.ts';
import {M} from './timeline.ts';
import {TICKS, planeAt, seenFrom, sightAt, storeyAt} from './xray.ts';

const Panel = ({children, right, opacity}: {children: React.ReactNode; right?: boolean; opacity: number}) => (
	<Abs style={{...(right ? {right: EDGE} : {left: EDGE}), top: 168, width: right ? 360 : 330, isolation: 'isolate', opacity}}>
		<div style={{position: 'absolute', inset: '-10px -16px -14px', background: 'rgba(2,5,10,0.72)', zIndex: -1}} />{children}
	</Abs>
);
export const TargetHud = ({T, vols, project, pos}: {T: number; vols: {p: number[]; h: number}[]; project: (x: number, y: number, z: number) => V2; pos: THREE.Vector3}) => {
	const pts = vols.flatMap(({p, h}) => Array.from({length: p.length / 2}, (_, i) => [project(p[2 * i], 0, p[2 * i + 1]), project(p[2 * i], h, p[2 * i + 1])]).flat());
	if (!pts.every((p) => p.ok)) return null;
	const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
	const locked = T >= M.target, k = sightAt(T), R = Math.min(330, Math.max(...pts.map((p) => Math.hypot(p.x - cx, p.y - cy))) * 0.86) * k, c = locked ? HOT : INK, flash = locked ? 1 - ramp(T, M.target, M.target + 0.35) : 0;
	const turn = locked ? 45 * (1 - easeOut(ramp(T, M.target, M.target + 0.3))) : 45 + (T - M.acquire) * 110, sight = blinkIn(T, M.acquire) * (1 - ramp(T, M.xray - 0.1, M.xray + 0.5));
	const out = 1 - ramp(T, M.drop, M.drop + 0.4), n = seenFrom.filter((s) => T >= s).length, lab = P(5, 0.2, 12), x = T >= M.xray, floor = storeyAt(T), range = Math.hypot(pos.x - 21.5, pos.y - 6, pos.z + 78);
	const rows = [['BUILDING', 'BLDG 1'], ['DEPT', 'INFORMATICS'], ['MATCH', '96.4%'], ['HEIGHT', `${Math.max(...vols.map((v) => v.h)).toFixed(1)} m`], ['RANGE', `${range.toFixed(0)} m`]];
	return (
		<>
			{sight > 0 ? (
				<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0, opacity: sight}}>
					<g transform={`translate(${cx} ${cy})`} fill="none" stroke={c}>
						<circle r={R} strokeWidth={2 + flash * 6} strokeOpacity={0.9} fill={HOT} fillOpacity={flash * 0.18} />
						<circle r={R * 1.07} strokeWidth={7} strokeOpacity={0.45} strokeDasharray={`${R * 0.05} ${R * 0.0997}`} transform={`rotate(${-turn * 0.6})`} />
						<g transform={`rotate(${turn})`}>{[0, 90, 180, 270].map((a) => <path key={a} transform={`rotate(${a})`} d={`M${R * 1.02 + 30} -20L${R * 1.02} 0L${R * 1.02 + 30} 20Z`} fill={c} stroke="none" />)}</g>
						<path d="M-26 0h16M10 0h16M0 -26v16M0 10v16" strokeWidth={2} /><circle r={3} fill={c} />
					</g>
				</svg>
			) : null}
			{sight > 0 && !locked ? <Abs style={{left: cx - 110, width: 220, top: 150, textAlign: 'center', background: 'rgba(2,5,10,0.74)', fontFamily: MONO, fontWeight: 500, fontSize: 24, lineHeight: '38px'}}>ACQUIRING {TICKS.filter((q) => T >= q).length}/3</Abs> : null}
			{locked && !x ? <Abs style={{left: cx - 190, width: 380, top: 146, textAlign: 'center', background: HOT, color: '#0a0704', textShadow: 'none', fontFamily: COND, fontWeight: 600, fontSize: 46, lineHeight: '60px', letterSpacing: '0.04em', opacity: blinkIn(T, M.target)}}>TARGET LOCKED</Abs> : null}
			<Panel opacity={out}>
				<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px'}}>{x ? 'X-RAY SCAN' : 'TARGET'}</div>
				{x ? <div style={{fontFamily: MONO, fontWeight: 500, fontSize: 72, lineHeight: '80px', color: floor === 1 ? HOT : INK}}>{floor}F</div> : <div style={{fontFamily: COND, fontWeight: 600, fontSize: 68, lineHeight: '80px', color: HOT}}>BUILDING 1</div>}
				<div style={{height: 3, background: HAIR, marginTop: 8}}><div style={{width: `${x ? 100 * (1 - planeAt(Math.min(T, M.drop - 0.01)) / 18.6) : 100 * ramp(T, M.acquire, M.target)}%`, height: 3, background: HOT}} /></div>
				{x ? <div style={{fontFamily: COND, fontWeight: 500, fontSize: 28, lineHeight: '40px', marginTop: 12}}>HEAT SOURCES <span style={{fontFamily: MONO, color: n ? HOT : DIM}}>{n}</span></div> : null}
			</Panel>
			<Panel right opacity={blinkIn(T, M.target) * out}>
				{rows.map(([a, b], i) => <div key={a} style={{display: 'flex', fontFamily: MONO, fontWeight: 500, fontSize: 22, lineHeight: '36px', whiteSpace: 'nowrap'}}><span style={{width: 150, color: DIM}}>{typed(a, T, M.target + 0.05 + i * 0.06, 60)}</span><span style={{fontFamily: i < 2 ? COND : MONO, color: a === 'MATCH' ? HOT : INK}}>{typed(b, T, M.target + 0.12 + i * 0.06, 50)}</span></div>)}
			</Panel>
			<div style={{position: 'absolute', inset: 0, isolation: 'isolate', opacity: out}}>
				<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}>
					{PEOPLE.map((q, i) => {
						const p = P(q.u, q.seat ? 0.75 : 0.95, q.v), s = project(p.x, p.y, p.z), e = easeOut(ramp(T, seenFrom[i], seenFrom[i] + 0.25)), r = 25 + 40 * (1 - e);
						return T >= seenFrom[i] && s.ok ? <path key={i} d={[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => `M${s.x + a * r} ${s.y + b * (r - 9)}V${s.y + b * r}H${s.x + a * (r - 9)}`).join('')} fill="none" stroke={HOT} strokeWidth={2.5} strokeOpacity={e} /> : null;
					})}
				</svg>
				<Callout t={T} at={M.xray + 1.5} until={M.drop + 0.4} p={project(lab.x, lab.y, lab.z)} dx={250} dy={-50} jp="AI R&D CENTER" en="BUILDING 1 / 1F" hot />
			</div>
		</>
	);
};
