import {type CSSProperties, type ReactNode, createContext, useContext, useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {applyPose, poseAt} from '../scene/camera.ts';
import type {CityData} from '../scene/city.ts';
import {glitchAt} from '../scene/renderer.ts';
import {CUE, FPS, HEIGHT, SHOTS, WIDTH, activeScan, clamp01, easeOut, lerp, ramp, riseFront, scanRadius, shotAt} from '../timeline.ts';
import {type LockTarget, type Site, latLon} from '../sites/types.ts';
import {useWords} from './english.ts';
import {COND, JP, MONO} from './fonts.ts';
import {Frame, Label} from './model.tsx';

export const INK = '#dbe7f7';
export const DIM = 'rgba(184,206,236,0.84)';
export const HAIR = 'rgba(176,199,230,0.34)';
export const HOT = '#ff7a2e';
export const M = 56;

export const pad = (n: number, w: number) => String(Math.floor(n)).padStart(w, '0');
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export const typed = (s: string, t: number, at: number, cps = 40) => s.slice(0, Math.max(0, Math.floor((t - at) * cps)));
/** On/off flicker for the first few frames of an element. */
export const blinkIn = (t: number, at: number) => (t < at ? 0 : t < at + 0.034 ? 0.9 : t < at + 0.067 ? 0.15 : t < at + 0.1 ? 0.7 : 1);

/** `small` = size of every block, `shade` = strength of the dark bands behind the HUD, which are then drawn by the film itself (Shade). */
export const HudLook = createContext<{small: number; shade: number} | null>(null);
/** A block of the HUD. A smaller one shrinks towards the edge or the point it hangs on. */
export const Abs = ({children, style}: {children: ReactNode; style: CSSProperties}) => {
	const k = useContext(HudLook)?.small ?? 1; if (k === 1) return <div style={{position: 'absolute', ...style}}>{children}</div>;
	const both = style.left !== undefined && style.right !== undefined, x = style.textAlign === 'center' || both ? 'center' : style.right !== undefined ? 'right' : 'left', y = style.bottom !== undefined ? 'bottom' : 'top';
	// the panels under the title move up with it
	return <div style={{position: 'absolute', transform: `scale(${k})`, transformOrigin: `${x} ${y}`, ...style, ...(style.top === 168 ? {top: 46 + 122 * k} : {})}}>{children}</div>;
};
/** Dark bands behind the top and the bottom of the HUD. */
export const Shade = ({k = 1}: {k?: number}) => (
	<div style={{position: 'absolute', inset: 0, opacity: k}}>
		<div style={{position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0.62) 0, rgba(0,0,0,0) 190px, rgba(0,0,0,0) 760px, rgba(0,0,0,0.72) 1080px)'}} />
		<div style={{position: 'absolute', left: 0, bottom: 0, width: 1100, height: 330, background: 'radial-gradient(ellipse 100% 100% at 0% 100%, rgba(0,2,5,0.88) 0, rgba(0,2,5,0.7) 50%, rgba(0,2,5,0) 100%)'}} />
	</div>
);
export const Credit = ({opacity = 1, text = '3D都市モデル（Project PLATEAU）（国土交通省）を加工して作成　© OpenStreetMap contributors'}: {opacity?: number; text?: string}) => (
	<div style={{position: 'absolute', left: M, right: M, bottom: 42, display: 'flex', justifyContent: 'space-between', fontFamily: JP, fontWeight: 500, fontSize: 14, lineHeight: '20px', color: DIM, opacity}}>
		<span>{text}</span>
	</div>
);
/** In a film with a look of its own the credit has to stay legible: it lays it over the picture itself. */
const Sources = ({opacity}: {opacity: number}) => (useContext(HudLook) ? null : <Credit opacity={opacity} />);
const Bands = () => (useContext(HudLook) ? null : <Shade />);

export type V2 = {x: number; y: number; ok: boolean};
export const makeProjector = (cam: THREE.PerspectiveCamera) => (x: number, y: number, z: number): V2 => {
	const v = new THREE.Vector3(x, y, z).project(cam);
	return {x: (v.x * 0.5 + 0.5) * WIDTH, y: (0.5 - v.y * 0.5) * HEIGHT, ok: v.z < 1};
};

const lowerBound = (a: Float64Array, v: number) => {
	let lo = 0, hi = a.length;
	while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; }
	return lo;
};

const useStats = (data: CityData, site: Site) => useMemo(() => {
	const sorted = (x: number, z: number) => Float64Array.from(data.buildings.map((b) => Math.hypot(b.p[0] - x, b.p[1] - z))).sort();
	const bins = new Array(24).fill(0);
	for (const b of data.buildings) if (b.s === 0) bins[Math.min(23, Math.floor(b.h / 2.5))]++;
	const target = site.lock(data);
	const path = (p: number[]) => { let s = ''; for (let i = 0; i < p.length; i += 2) s += `${i ? 'L' : 'M'}${p[i].toFixed(0)} ${p[i + 1].toFixed(0)}`; return s; };
	const near = (p: number[]) => { for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i], p[i + 1]) < 1000) return true; return false; };
	return {
		origin: sorted(0, 0),
		scans: site.scans.map((s) => sorted(s.x, s.z)),
		bins, target,
		major: data.roads.filter((r) => r.c === 2 && near(r.p)).map((r) => path(r.p)).join(''),
		minor: data.roads.filter((r) => r.c === 1 && near(r.p)).map((r) => path(r.p)).join(''),
		rail: data.rails.map(path).join(''),
	};
}, [data, site]);

const HeadingTape = ({hdg}: {hdg: number}) => {
	const W = 520, px = 6.5;
	const marks: ReactNode[] = [];
	for (let d = Math.ceil((hdg - 40) / 5) * 5; d <= hdg + 40; d += 5) {
		const x = W / 2 + (d - hdg) * px;
		const o = clamp01(1 - Math.abs(d - hdg) / 40) ** 0.7;
		const n = ((d % 360) + 360) % 360, big = n % 15 === 0;
		marks.push(
			<g key={d} opacity={o}>
				<line x1={x} x2={x} y1={0} y2={big ? 11 : 6} stroke={INK} strokeWidth={1.25} />
				{big && Math.abs(d - hdg) > 8 ? <text x={x} y={29} fill={DIM} fontSize={15} fontFamily={MONO} textAnchor="middle">{({0: 'N', 90: 'E', 180: 'S', 270: 'W'} as Record<number, string>)[n] ?? pad(n, 3)}</text> : null}
			</g>);
	}
	return (
		<svg width={W} height={52} style={{overflow: 'visible'}}>
			{marks}
			<path d={`M${W / 2 - 6} -11 h12 l-6 8 z`} fill={INK} />
			<text x={W / 2} y={34} fill={INK} fontSize={21} fontWeight={500} fontFamily={MONO} textAnchor="middle">{pad(((hdg % 360) + 360) % 360, 3)}°</text>
		</svg>
	);
};

export const Callout = ({at, t, p, dx, dy, jp, en, sub, hot, until = 99}: {until?: number; at: number; t: number; p: V2; dx: number; dy: number; jp: string; en: string; sub?: string; hot?: boolean}) => {
	const small = useContext(HudLook)?.small ?? 1, {on, say, face} = useWords(), main = say(jp), second = on && en === main ? '' : en;
	if (t < at || t > until || !p.ok || p.x < 40 || p.x > WIDTH - 40 || p.y < 40 || p.y > HEIGHT - 40) return null;
	if (on) return <Label t={t} at={at} x={p.x} y={p.y} dx={dx} dy={dy} main={main} second={second} sub={sub} hot={hot} typed={typed} />;
	const k = easeOut(ramp(t, at, at + 0.25));
	const c = hot ? HOT : INK;
	const ex = p.x + dx, ey = p.y + dy, dir = Math.sign(dx) || 1;
	const wide = 210;
	return (
		<>
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}>
				<circle cx={p.x} cy={p.y} r={lerp(16, 5, k)} fill="none" stroke={c} strokeWidth={1.5} />
				<circle cx={p.x} cy={p.y} r={1.8} fill={c} />
				<path d={`M${p.x + (dx * 5) / Math.hypot(dx, dy)} ${p.y + (dy * 5) / Math.hypot(dx, dy)} L${ex} ${ey} h${dir * wide * small}`} fill="none" stroke={c} strokeWidth={1.25} strokeOpacity={0.85}
					pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />
			</svg>
			<Abs style={{left: dir > 0 ? ex + 10 * small : ex - wide * small, top: ey - 34 * small, width: wide, whiteSpace: 'nowrap'}}>
				<div style={{position: 'absolute', left: -10, right: 0, top: -4, bottom: -5, background: 'rgba(2,5,10,0.66)', zIndex: -1, opacity: k}} />
				<div style={{fontFamily: face, fontWeight: 500, fontSize: on ? 24 : 21, letterSpacing: on ? '0.05em' : undefined, lineHeight: '30px', color: INK}}>{typed(main, t, at + 0.12, 45)}</div>
				{second ? <div style={{fontFamily: MONO, fontSize: 14, lineHeight: '20px', color: DIM, marginTop: 7}}>{typed(second, t, at + 0.2, 70)}</div> : null}
				{sub ? <div style={{fontFamily: MONO, fontSize: 14, lineHeight: '20px', color: hot ? HOT : DIM}}>{typed(sub, t, at + 0.35, 70)}</div> : null}
			</Abs>
		</>
	);
};

const Lock = ({t, project, target}: {t: number; project: (x: number, y: number, z: number) => V2; target: LockTarget}) => {
	if (t < CUE.cut4 + 0.1) return null;
	const ring = (p: number[], y: number) => { const o: V2[] = []; for (let i = 0; i < p.length; i += 2) o.push(project(p[i], y, p[i + 1])); return o; };
	const vols = target.volumes.map((b) => ({roof: ring(b.p, b.h), base: ring(b.p, 0)}));
	const ground = target.ground ? ring(target.ground, 0) : [];
	const all = [...vols.flatMap((b) => [...b.roof, ...b.base]), ...ground];
	const x0 = Math.min(...all.map((p) => p.x)), x1 = Math.max(...all.map((p) => p.x));
	const y0 = Math.min(...all.map((p) => p.y)), y1 = Math.max(...all.map((p) => p.y));
	const locked = t >= CUE.locked;
	// brackets close in one step per beep
	const stages = [1.5, 1.36, 1.24, 1.13];
	const cues = [CUE.cut4, ...CUE.lockTicks, CUE.locked];
	let s = stages[0];
	for (let i = 1; i < cues.length; i++) s = lerp(s, i === 4 ? 1.06 : stages[i], easeOut(ramp(t, cues[i], cues[i] + 0.13)));
	const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = ((x1 - x0) / 2) * s, h = ((y1 - y0) / 2) * s;
	const c = locked ? HOT : INK, L = locked ? 34 : 26;
	const corner = (sx: number, sy: number) => `M${cx + sx * w} ${cy + sy * (h - L)} V${cy + sy * h} H${cx + sx * (w - L)}`;
	const line = (a: V2[]) => a.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + 'Z';
	const k = easeOut(ramp(t, CUE.locked, CUE.locked + 0.45));
	const flash = locked ? 1 - ramp(t, CUE.locked, CUE.locked + 0.35) : 0;
	const vis = blinkIn(t, CUE.cut4 + 0.1);
	const px = Math.min(cx + w + 28, WIDTH - M - 290), py = cy - h;
	const rows = target.rows;
	return (
		<div style={{opacity: vis}}>
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}>
				{locked ? (
					<g fill="none" stroke={HOT}>
						{ground.length ? <path d={line(ground)} fill={HOT} fillOpacity={0.05 + flash * 0.16} strokeWidth={2.2} strokeDasharray="10 6" strokeOpacity={k} /> : null}
						{vols.map(({roof, base}, v) => (
							<g key={v}>
								<path d={line(roof)} fill={HOT} fillOpacity={0.07 + flash * 0.3} strokeWidth={2.4} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />
								<path d={line(base)} strokeWidth={1.2} strokeOpacity={0.45} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />
								{roof.map((p, i) => (i % Math.ceil(roof.length / 14) === 0 ? <line key={i} x1={p.x} y1={p.y} x2={lerp(p.x, base[i].x, k)} y2={lerp(p.y, base[i].y, k)} strokeWidth={1.1} strokeOpacity={0.5} /> : null))}
							</g>
						))}
					</g>
				) : null}
				{[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => <path key={`${a}${b}`} d={corner(a, b)} fill="none" stroke={c} strokeWidth={2.5} />)}
				<path d={`M${cx - 9} ${cy}h18M${cx} ${cy - 9}v18`} stroke={c} strokeWidth={1.5} />
			</svg>
			{!locked ? (
				<Abs style={{left: cx - w, top: cy - h - 30, background: 'rgba(2,5,10,0.74)', padding: '0 8px', fontFamily: MONO, fontSize: 17, color: INK}}>ACQUIRING {CUE.lockTicks.filter((q) => t >= q).length}/3</Abs>
			) : (
				<Abs style={{left: px, top: py, width: 290}}>
					<div style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: -12, background: 'rgba(2,5,10,0.74)', zIndex: -1, opacity: k}} />
					<div style={{display: 'inline-block', background: HOT, color: '#0a0704', fontFamily: COND, fontWeight: 600, fontSize: 25, lineHeight: '34px', padding: '0 12px', textShadow: 'none', opacity: blinkIn(t, CUE.locked)}}>TARGET LOCKED</div>
					<div style={{fontFamily: JP, fontWeight: 500, fontSize: 29, lineHeight: '42px', color: INK, marginTop: 10, paddingLeft: 12, whiteSpace: 'nowrap'}}>{typed(target.jp, t, CUE.locked + 0.08, 40)}</div>
					{target.en ? <div style={{fontFamily: COND, fontWeight: 500, fontSize: 19, lineHeight: '24px', color: DIM, paddingLeft: 12, letterSpacing: '0.03em', whiteSpace: 'nowrap'}}>{typed(target.en, t, CUE.locked + 0.14, 60)}</div> : null}
					<div style={{fontFamily: MONO, fontSize: 15, lineHeight: '24px', marginTop: 6, paddingLeft: 12}}>
						{rows.map(([a, b], i) => (
							<div key={a} style={{display: 'flex'}}>
								<span style={{width: 112, color: DIM}}>{typed(a, t, CUE.locked + 0.2 + i * 0.08, 80)}</span>
								<span style={{color: INK}}>{typed(b, t, CUE.locked + 0.26 + i * 0.08, 60)}</span>
							</div>
						))}
					</div>
				</Abs>
			)}
		</div>
	);
};

/** What every shot shares: gradients, corners, title, compass, clock, camera readout, credit. */
/** Set by a film that runs its scenes on a stretched clock: the real frame, and how fast the inner clock runs. */
export const FilmClock = createContext<{frame: number; rate: number; cam: number; /** seconds before now, while a record is looked at */ ago?: number} | null>(null);
const Timecode = ({t, frame}: {t: number; frame: number}) => {
	const c = useContext(FilmClock), f = c ? c.frame : frame, s = c ? f / FPS : t;
	return (
		<>
			<span style={{display: 'inline-block', width: 11, height: 11, borderRadius: 6, background: HOT, marginRight: 14, marginBottom: 4, opacity: s % 1 < 0.5 ? 1 : 0.15}} />
			{`00:${pad(Math.floor(s / 60), 2)}:${pad(s % 60, 2)}:${pad(f % FPS, 2)}`}
		</>
	);
};
const Cam = ({shot}: {shot: number}) => <>{pad(shot + (useContext(FilmClock)?.cam ?? 0), 2)}</>;
/** Name of the place, top left; the long film keeps that corner empty. */
const Place = ({t, site, opacity}: {t: number; site: Site; opacity: number}) => useContext(FilmClock) ? null : (
		<Abs style={{left: M, top: 46, opacity}}>
			<div style={{display: 'flex', alignItems: 'center', gap: 18}}>
				<Native><div style={{fontFamily: JP, fontWeight: 500, fontSize: site.title.jpSize, lineHeight: '58px', letterSpacing: '0.06em', whiteSpace: 'nowrap'}}>{site.title.jp}</div></Native>
				<div>
					<div style={{fontFamily: COND, fontWeight: 600, fontSize: site.title.en.length > 12 ? 23 : 28, lineHeight: '30px', letterSpacing: site.title.en.length > 12 ? '0.02em' : '0.05em', whiteSpace: 'nowrap'}}>{typed(site.title.en, t, 0.3, Math.max(30, site.title.en.length * 4))}</div>
					<div style={{fontFamily: COND, fontWeight: 500, fontSize: 19, lineHeight: '24px', color: DIM, letterSpacing: '0.03em'}}>{typed('Urban surveillance briefing', t, 0.45, 50)}</div>
				</div>
			</div>
		</Abs>
);

/** The name in Japanese stands beside the English one, except in the film that has none. */
const Native = ({children}: {children: ReactNode}) => (useContext(HudLook) ? null : <>{children}</>);
type ChromeProps = {t: number; frame: number; site: Site; shot: number; name: string; nameAt: number; hdg: number; rows: [string, string][]; vis: (at: number) => number; cross: boolean};
/** The long film has a frame of its own (model.tsx). */
export const Chrome = (p: ChromeProps) => {
	const film = useContext(FilmClock), long = useContext(HudLook) !== null, f = film ? film.frame : p.frame, s = film ? f / FPS : p.t, w = Math.abs(s - (film?.ago ?? 0)), back = s < (film?.ago ?? 0);
	return long ? <Frame clock={`${back ? '-' : ''}${pad(w / 3600, 2)}:${pad((w / 60) % 60, 2)}:${pad(w % 60, 2)}`} shot={pad(p.shot + (film?.cam ?? 0), 2)} frame={Math.floor(f)} name={typed(p.name, p.t, p.nameAt, 45)} hdg={p.hdg} rows={p.rows} vis={p.vis} /> : <Plain {...p} />;
};
const Plain = ({t, frame, site, shot, name, nameAt, hdg, rows, vis, cross}: ChromeProps) => (
		<>
			{/* legibility gradients behind the top and bottom bands */}
			<Bands />
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0, opacity: vis(0.12)}}>
				{[[28, 28, 1, 1], [WIDTH - 28, 28, -1, 1], [WIDTH - 28, HEIGHT - 28, -1, -1], [28, HEIGHT - 28, 1, -1]].map(([x, y, a, b], i) => (
					<path key={i} d={`M${x} ${y + b * 30}V${y}H${x + a * 30}`} fill="none" stroke={DIM} strokeWidth={1.5} />
				))}
				{[0.25, 0.5, 0.75].map((k) => <path key={k} d={`M28 ${HEIGHT * k}h9M${WIDTH - 28} ${HEIGHT * k}h-9`} stroke={HAIR} strokeWidth={1.5} />)}
				{cross ? <path d={`M${WIDTH / 2 - 26} 540h14M${WIDTH / 2 + 12} 540h14M960 514v14M960 552v14`} stroke={INK} strokeOpacity={0.6} strokeWidth={1.5} /> : null}
			</svg>

			<Place t={t} site={site} opacity={vis(0.2)} />

			<Abs style={{left: WIDTH / 2 - 260, top: 56, transformOrigin: 'center top', opacity: vis(0.4)}}><HeadingTape hdg={hdg} /></Abs>

			<Abs style={{right: M, top: 46, textAlign: 'right', opacity: vis(0.3)}}>
				<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 26, lineHeight: '32px'}}>
					<Timecode t={t} frame={frame} />
				</div>
				<div style={{fontFamily: COND, fontWeight: 500, fontSize: 21, lineHeight: '28px', letterSpacing: '0.04em', color: DIM}}>
					CAM <Cam shot={shot} /> <span style={{color: INK, marginLeft: 8}}>{typed(name, t, nameAt, 45)}</span>
				</div>
			</Abs>

			<Abs style={{left: M, bottom: 84, opacity: vis(0.5), fontFamily: MONO, fontSize: 17, lineHeight: '26px'}}>
				{rows.map(([a, b]) => (
					<div key={a} style={{display: 'flex', whiteSpace: 'pre'}}><span style={{width: 76, color: DIM}}>{a}</span><span style={{width: 150, textAlign: 'right'}}>{b}</span></div>
				))}
			</Abs>

			<Sources opacity={vis(0.8)} />
		</>
);

export const Hud = ({data, site}: {data: CityData; site: Site}) => {
	const frame = useCurrentFrame();
	const t = frame / FPS;
	const st = useStats(data, site);
	const cam = useMemo(() => new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 1, 7000), []);
	const shot = shotAt(t);
	const pose = poseAt(Math.min(shot.end - 1e-3, t + 0.2 / FPS), site);
	applyPose(cam, pose);
	const project = makeProjector(cam);
	if (t >= CUE.blackout) return null;

	const dir = pose.target.clone().sub(pose.pos).normalize();
	const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
	const flat = Math.abs(dir.y) > 0.995 ? up : dir;
	const hdg = (Math.atan2(flat.x, -flat.z) * 180) / Math.PI;
	const pitch = (Math.asin(dir.y) * 180) / Math.PI;
	const [lat, lon] = latLon(site.lat, site.lon, pose.pos.x, pose.pos.z);
	const scan = activeScan(site.scans, t);
	const R = scan ? scanRadius(scan, t) : -1;

	// real number of structures inside the front
	const count = scan ? lowerBound(st.scans[site.scans.indexOf(scan)], R) : lowerBound(st.origin, t >= CUE.cut2 ? 1e9 : Math.max(0, riseFront(t)));
	const g = glitchAt(t);
	const jitter = g > 0.05 ? Math.sin(frame * 91.7) * g * 10 : 0;
	const vis = (at: number) => blinkIn(t, at) * (g > 0.5 && frame % 2 ? 0.55 : 1);
	const maxBin = Math.max(...st.bins);
	const rows: [string, string][] = [
		['LAT', lat], ['LON', lon],
		['ALT', `${pose.pos.y.toFixed(1)} m`], ['PITCH', `${pitch.toFixed(1)}°`],
	];
	const MAP = 232, span = 900;
	const mx = (x: number) => ((x + span) / (2 * span)) * MAP, scale = MAP / (2 * span);
	const half = Math.atan(Math.tan((pose.fov * Math.PI) / 360) * (WIDTH / HEIGHT));
	const a0 = Math.atan2(flat.x, -flat.z), len = 520;
	const fr = [a0 - half, a0 + half].map((a) => [pose.pos.x + Math.sin(a) * len, pose.pos.z - Math.cos(a) * len]);
	const cueStart = SHOTS.find((s) => s.id === shot.id)!.start;

	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateX(${jitter}px)`, color: INK, fontVariantNumeric: 'tabular-nums', textShadow: '0 0 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)'}}>
			<Chrome t={t} frame={frame} site={site} shot={shot.id} name={site.shotNames[shot.id - 1]} nameAt={cueStart + (shot.id === 1 ? 0.5 : 0.05)} hdg={hdg} rows={rows} vis={vis} cross={shot.id < 4} />

			<Abs style={{left: M + 290, bottom: 84, opacity: vis(0.65), borderLeft: `1.5px solid ${HAIR}`, paddingLeft: 24}}>
				<div style={{display: 'flex', alignItems: 'flex-end', gap: 26}}>
					<div style={{width: 168}}>
						<div style={{fontFamily: COND, fontWeight: 500, fontSize: 19, lineHeight: '24px', color: DIM, letterSpacing: '0.03em'}}>{scan ? 'Structures scanned' : 'Structures mapped'}</div>
						<div style={{fontFamily: MONO, fontWeight: 500, fontSize: 42, lineHeight: '48px', color: scan ? HOT : INK}}>{fmt(count)}</div>
						<div style={{fontFamily: MONO, fontSize: 15, lineHeight: '24px', color: DIM}}>{scan ? `RADIUS ${fmt(R)} m` : `OF ${fmt(st.origin.length)}`}</div>
					</div>
					<svg width={24 * 9} height={84} style={{overflow: 'visible'}}>
						{st.bins.map((b: number, i: number) => {
							const h = (Math.log1p(b) / Math.log1p(maxBin)) * 60 * easeOut(ramp(t, 0.7 + i * 0.03, 1.2 + i * 0.03));
							return <rect key={i} x={i * 9} y={62 - h} width={6} height={h} fill={INK} opacity={0.72} />;
						})}
						<line x1={0} x2={213} y1={64} y2={64} stroke={DIM} strokeWidth={1.25} />
						{[0, 20, 40].map((h) => <text key={h} x={(h / 2.5) * 9} y={82} fontFamily={MONO} fontSize={14} fill={DIM}>{h}</text>)}
						<text x={216} y={82} textAnchor="end" fontFamily={MONO} fontSize={14} fill={DIM}>m</text>
					</svg>
				</div>
			</Abs>

			<Abs style={{right: M, bottom: 84, width: MAP, height: MAP, opacity: vis(0.6)}}>
				<svg width={MAP} height={MAP} style={{display: 'block'}}>
					<defs><clipPath id="mm"><rect width={MAP} height={MAP} /></clipPath></defs>
					<rect width={MAP} height={MAP} fill="rgba(2,5,10,0.74)" />
					<g clipPath="url(#mm)">
						<g transform={`translate(${MAP / 2} ${MAP / 2}) scale(${scale})`} fill="none">
							<path d={st.minor} stroke={INK} strokeOpacity={0.17} strokeWidth={6} />
							<path d={st.major} stroke={INK} strokeOpacity={0.42} strokeWidth={10} />
							<path d={st.rail} stroke={INK} strokeOpacity={0.95} strokeWidth={8} />
							{site.scans.map((s, i) => { const r = scanRadius(s, t); return r > 0 ? <circle key={i} cx={s.x} cy={s.z} r={r} stroke={HOT} strokeWidth={15} fill={HOT} fillOpacity={0.1} /> : null; })}
						</g>
						<path d={`M${mx(pose.pos.x)} ${mx(pose.pos.z)}L${mx(fr[0][0])} ${mx(fr[0][1])}L${mx(fr[1][0])} ${mx(fr[1][1])}Z`} fill={INK} fillOpacity={0.16} stroke={INK} strokeOpacity={0.7} strokeWidth={1} />
						<circle cx={mx(pose.pos.x)} cy={mx(pose.pos.z)} r={3.5} fill={INK} />
					</g>
					<rect x={0.75} y={0.75} width={MAP - 1.5} height={MAP - 1.5} fill="none" stroke={DIM} strokeWidth={1.5} />
					<path d={`M12 ${MAP - 12}h${500 * scale}`} stroke={INK} strokeWidth={2} />
					<text x={12} y={MAP - 20} fontFamily={MONO} fontSize={14} fill={INK}>500 m</text>
					<text x={MAP - 12} y={24} textAnchor="end" fontFamily={MONO} fontSize={14} fill={INK}>N</text>
				</svg>
			</Abs>

			{site.labels.filter((l) => l.shot === shot.id).map((l) => (
				<Callout key={l.jp + l.en} t={t} at={l.at} until={l.until} p={project(...l.pos)} dx={l.dx} dy={l.dy} jp={l.jp} en={l.en} hot={l.hot}
					sub={l.wavefront ? `WAVEFRONT ${fmt(Math.max(0, R))} m` : l.sub} />
			))}
			{shot.id === 4 ? <Lock t={t} project={project} target={st.target} /> : null}
		</div>
	);
};
