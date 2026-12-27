/** HUD of the crossing: everybody checked, nobody found; the record run back, he is found in it and followed. */
import {Abs, Callout, DIM, HAIR, HOT, INK, M as EDGE, type V2, blinkIn, pad} from '../hud/Hud.tsx';
import {COND, MONO} from '../hud/fonts.ts';
import {HEIGHT, WIDTH, easeOut, ramp} from '../timeline.ts';
import {M} from '../mission/timeline.ts';
import {COUNT, SIZE, TALL, checkedAt, himSeen, recordBack, walkerAt} from './crowd.ts';

type Project = (x: number, y: number, z: number) => V2;
const corners = (x0: number, y0: number, x1: number, y1: number, L: number) => [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].map(([x, y, a, b]) => `M${x} ${y + b * L}V${y}H${x + a * L}`).join('');
const Panel = ({children, opacity}: {children: React.ReactNode; opacity: number}) => (
	<Abs style={{left: EDGE, top: 168, width: 440, isolation: 'isolate', opacity}}><div style={{position: 'absolute', inset: '-10px -16px -14px', background: 'rgba(2,5,10,0.7)', zIndex: -1}} />{children}</Abs>
);
/** Every sixth of the crowd is framed as the ring passes. */
const SHOWN = Array.from({length: COUNT}, (_, i) => i).filter((i) => i % 6 === 0);

export const CrossingHud = ({T, project}: {T: number; project: Project}) => {
	if (T < M.past) {
		const n = checkedAt.filter((a) => T >= a).length, none = T >= M.absent, out = 1 - ramp(T, M.past - 0.12, M.past);
		return (
			<>
				<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}>
					{SHOWN.map((i) => {
						const age = T - checkedAt[i]; if (age < 0 || age > 0.9) return null;
						const q = walkerAt(i, T), a = project(q.x, TALL - SIZE / 2, q.z), b = project(q.x, TALL + SIZE / 2, q.z), h = a.y - b.y, w = h * 0.5 + 7;
						if (!a.ok || q.on < 0.5 || a.x < 530 || a.x > WIDTH - 90 || b.y < 130 || a.y > 790) return null;
						return <g key={i} opacity={1 - ramp(age, 0.6, 0.9)}><path d={corners(a.x - w, b.y - 7, a.x + w, a.y + 7, 7)} fill="none" stroke={age < 0.25 ? HOT : INK} strokeWidth={1.75} />{i % 18 === 0 ? <text x={a.x - w} y={b.y - 15} fontFamily={MONO} fontSize={16} fill={INK}>NO MATCH</text> : null}</g>;
					})}
				</svg>
				<Panel opacity={blinkIn(T, M.cross + 0.6) * out}>
					<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px'}}>LIVE FEED / PEDESTRIAN MATCH</div>
					<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 72, lineHeight: '80px'}}>{pad(n, 3)}<span style={{fontSize: 30, color: DIM}}> / {COUNT}</span></div>
					<div style={{height: 3, background: HAIR, margin: '6px 0 10px'}}><div style={{width: `${(100 * n) / COUNT}%`, height: 3, background: HOT}} /></div>
					<div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontFamily: COND, fontWeight: 500, fontSize: 25, lineHeight: '46px'}}><span>MATCHES</span><span style={{fontFamily: MONO, fontSize: 32, color: none ? HOT : INK}}>0</span></div>
				</Panel>
				{none ? (
					<Abs style={{left: 0, right: 0, top: 400, textAlign: 'center', opacity: blinkIn(T, M.absent) * out}}>
						<div style={{display: 'inline-block', padding: '6px 54px 14px', background: 'rgba(3,5,9,0.86)', border: `3px solid ${HOT}`, color: HOT}}>
							<div style={{fontFamily: COND, fontWeight: 600, fontSize: 124, lineHeight: '136px', letterSpacing: '0.05em', marginRight: '-0.05em'}}>NO MATCH</div>
							<div style={{fontFamily: COND, fontWeight: 500, fontSize: 32, lineHeight: '44px', color: INK}}>SUBJECT NOT PRESENT</div>
						</div>
					</Abs>
				) : null}
			</>
		);
	}
	const found = T >= M.hit, sec = Math.floor(recordBack(T) * 3600), clock = [sec / 3600, (sec / 60) % 60, sec % 60].map((v) => pad(v, 2)).join(':'), k = recordBack(T) / 3.7, out = 1 - ramp(T, M.rise - 0.5, M.rise - 0.15);
	const h = himSeen(T), foot = project(h.x, 0, h.z), rise = Math.max(13, foot.y - project(h.x, TALL * 1.25, h.z).y), half = Math.max(3, (foot.y - project(h.x, SIZE * 1.6, h.z).y) / 2), a = {...foot, y: foot.y - rise + half}, b = {...foot, y: foot.y - rise - half}, tight = 3 - 1 * easeOut(ramp(T, M.hit, M.hit + 0.4)), hh = ((a.y - b.y) / 2) * tight, cy = (a.y + b.y) / 2, w = Math.max(16, hh);
	return (
		<>
			{/* the record looks like a record: lines, a frame, a mark */}
			<div style={{position: 'absolute', inset: 0, opacity: out, background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.16) 0 2px, rgba(0,0,0,0) 2px 5px), radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)'}} />
			<Abs style={{right: EDGE, top: 168, opacity: blinkIn(T, M.past) * out, display: 'flex', alignItems: 'center', gap: 16, padding: '4px 20px 6px', background: 'rgba(2,5,10,0.7)', border: `2px solid ${HOT}`, fontFamily: COND, fontWeight: 600, fontSize: 44, lineHeight: '54px', letterSpacing: '0.06em', color: HOT, whiteSpace: 'nowrap'}}>
				<svg width={44} height={30}>{found ? <path d="M10 2L36 15L10 28Z" fill={HOT} /> : <path d="M22 2L2 15L22 28ZM42 2L22 15L42 28Z" fill={HOT} />}</svg>ARCHIVE
			</Abs>
			<Panel opacity={blinkIn(T, M.past) * out}>
				<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '36px'}}>PAST RECORD / SHIBUYA CROSSING</div>
				<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 72, lineHeight: '80px', color: found ? HOT : INK}}>−{clock}</div>
				{/* the record as a strip: its head runs back from now */}
				<svg width={440} height={44} style={{display: 'block', marginTop: 8}}>
					{Array.from({length: 56}, (_, i) => { const x = 436 - i * 7.8, on = i / 55 <= k * 0.86; return <rect key={i} x={x} y={14 - 6 * Math.abs(Math.sin(i * 1.9))} width={2.5} height={16 + 12 * Math.abs(Math.sin(i * 1.9))} fill={on ? HOT : INK} opacity={on ? 0.95 : 0.3} />; })}
					<rect x={436 - 429 * k * 0.86} y={0} width={4} height={44} fill={INK} />
				</svg>
				<div style={{display: 'flex', justifyContent: 'space-between', fontFamily: COND, fontWeight: 500, fontSize: 25, lineHeight: '46px'}}><span>{found ? 'SUBJECT / NAME UNKNOWN' : 'SEARCHING BACKWARD'}</span><span style={{color: HOT, opacity: found || Math.floor(T * 6) % 2 ? 1 : 0.35}}>{found ? 'MATCH' : 'ANALYZING'}</span></div>
			</Panel>
			{found && a.ok ? (
				<div style={{opacity: blinkIn(T, M.hit + 0.27) * (1 - ramp(T, M.follow + 1, M.follow + 1.4))}}>
					<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}><path d={corners(a.x - w, cy - hh, a.x + w, cy + hh, Math.min(34, w * 0.6))} fill="none" stroke={HOT} strokeWidth={3} /></svg>
					<Abs style={{left: a.x + w + 26, top: cy - hh, background: 'rgba(2,5,10,0.78)', padding: '6px 18px 10px', whiteSpace: 'nowrap'}}>
						<div style={{display: 'inline-block', background: HOT, color: '#0a0704', textShadow: 'none', fontFamily: COND, fontWeight: 600, fontSize: 30, lineHeight: '40px', padding: '0 14px'}}>FOUND IN RECORD</div>
						<div style={{fontFamily: COND, fontWeight: 500, fontSize: 28, lineHeight: '42px', marginTop: 6}}>SUBJECT / NAME UNKNOWN</div>
					</Abs>
				</div>
			) : null}
			{T >= M.follow ? <Callout t={T} at={M.follow + 0.5} until={M.rise + 0.2} p={project(-4, 4, -92)} dx={170} dy={-120} jp="SHIBUYA STATION" en="ENTERED" hot /> : null}
		</>
	);
};
