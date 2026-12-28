/**
 * The HUD of the long film, after the film it is modelled on: thin letters laid straight over the picture, no plates behind them.
 * Clock at the top right, two lines of state and two of data below it, a scale of the height at the right edge, tables with a single rule at the bottom left.
 * The strengths were measured on stills of that film (grey 108, data 160, clock 200, orange 180/90/50 on black).
 */
import {type ReactNode, createContext, useContext} from 'react';
import {HEIGHT, WIDTH, clamp01, easeOut, ramp} from '../timeline.ts';

export const HEAD = '"Rajdhani", "Barlow Condensed", sans-serif', DATA = '"JetBrains Mono", "IBM Plex Mono", monospace', SPOKEN = '"M PLUS 1p", "IBM Plex Sans JP", sans-serif';
export const GREY = 'rgba(200,204,214,0.54)', FAINT = 'rgba(200,204,214,0.36)', PLAIN = 'rgba(212,220,234,0.78)', CLOCK = 'rgba(218,228,242,0.88)', ORANGE = 'rgba(255,124,52,0.86)', RULE = 'rgba(200,204,214,0.30)';
/** Behind letters on a bright ground only. */
export const TAG = 'rgba(4,7,10,0.62)';
const EDGE = 62, LEFT = 89, SHADOW = '0 0 5px rgba(0,0,0,0.75), 0 0 2px rgba(0,0,0,0.8)';
const line = (px: number, color: string) => ({fontFamily: DATA, fontWeight: 500, fontSize: px, color, whiteSpace: 'nowrap' as const, textShadow: SHADOW});

/** A height on the scale: its steps grow with it, 200 m from one mark to the next, or 2, or 20 000. */
const Scale = ({alt}: {alt: number}) => {
	const X = 1780, ZERO = 806, ONE = 155, a = Math.max(0, alt); let step = 1;
	for (let e = 0; e < 8 && a > step * 3.3; e++) for (const m of [1, 2, 5, 10]) { step = m * 10 ** e; if (a <= step * 3.3) break; }
	const y = ZERO - (a / step) * ONE, name = (v: number) => (v === 0 ? '0' : v >= 1000 ? `+${v / 1000}K` : `+${v}`), far = a >= 10000;
	return (
		<>
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}>
				<path d={`M${X} 252V850`} stroke={GREY} strokeWidth={1.25} />
				{Array.from({length: 15}, (_, i) => i - 1).map((i) => <path key={i} d={`M${X} ${ZERO - (i * ONE) / 4}h${i % 4 ? -7 : -14}`} stroke={GREY} strokeWidth={1.25} />)}
				<path d={`M${X + 8} ${y}l13 -7v14z`} fill={ORANGE} />
			</svg>
			{[0, 1, 2, 3].map((i) => <div key={i} style={{position: 'absolute', right: WIDTH - X + 24, top: ZERO - i * ONE - 10, ...line(15, FAINT), lineHeight: '20px'}}>{name(i * step)}</div>)}
			<div style={{position: 'absolute', left: X + 26, top: y - 30, fontFamily: HEAD, fontWeight: 600, fontSize: 20, lineHeight: '24px', letterSpacing: '0.06em', color: GREY, textShadow: SHADOW}}>ALT</div>
			<div style={{position: 'absolute', left: X + 26, top: y + 2, ...line(16, ORANGE), lineHeight: '22px'}}>{far ? `${(a / 1000).toFixed(1)} KM` : `${a.toFixed(1).padStart(6, '0')} M`}</div>
		</>
	);
};
/** Further orange lines under the name of the picture. */
export const Notes = createContext<string[]>([]);
export const Frame = ({clock, shot, frame, name, hdg, rows, vis}: {clock: string; shot: string; frame: number; name: string; hdg: number; rows: [string, string][]; vis: (at: number) => number}) => {
	const get = (k: string) => rows.find((r) => r[0] === k)?.[1], alt = get('ALT'), notes = useContext(Notes), at = (((hdg % 360) + 360) % 360).toFixed(1).padStart(5, '0');
	const metres = alt ? parseFloat(alt.replace(/,/g, '')) * (/km/.test(alt) ? 1000 : 1) : undefined, place = get('LAT') && `${get('LAT')} ${get('LON')}`.replace('°', ' N').replace('°', ' E');
	const state = [name, ...notes], data = [...(place ? [place] : []), ...rows.filter(([k]) => !['LAT', 'LON', 'ALT', 'PITCH'].includes(k)).map(([k, v]) => `${k} ${v}`)];
	return (
		<>
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0, opacity: vis(0.12)}}>
				{[[EDGE, 64, 1, 1], [WIDTH - EDGE, 64, -1, 1], [WIDTH - EDGE, 1014, -1, -1], [EDGE, 1014, 1, -1]].map(([x, y, a, b], i) => <path key={i} d={`M${x} ${y + b * 38}V${y}H${x + a * 38}`} fill="none" stroke={GREY} strokeWidth={1.5} />)}
			</svg>
			<div style={{position: 'absolute', left: 424, top: 62, opacity: vis(0.4), ...line(15, FAINT), lineHeight: '20px', fontStyle: 'italic'}}>
				<span style={{display: 'inline-block', width: 9, height: 9, background: ORANGE, marginRight: 11, opacity: frame % 30 < 15 ? 0.9 : 0.25}} />HDG {at}{get('PITCH') ? ` PITCH ${get('PITCH')!.replace('°', '')}` : ''}
			</div>
			<div style={{position: 'absolute', right: 94, top: 84, textAlign: 'right', opacity: vis(0.3)}}>
				<div style={{fontFamily: HEAD, fontWeight: 600, fontSize: 23, lineHeight: '26px', letterSpacing: '0.06em', color: clock[0] === '-' ? ORANGE : GREY, textShadow: SHADOW}}>{clock[0] === '-' ? 'RECORD' : 'TIME'}</div>
				<div style={{...line(35, CLOCK), fontWeight: 600, lineHeight: '40px'}}>{clock}</div>
				<div style={{...line(15, GREY), lineHeight: '26px'}}>FR {String(frame).padStart(6, '0')} CAM {shot}</div>
			</div>
			<div style={{position: 'absolute', right: 181, top: 230, textAlign: 'right', opacity: vis(0.5), lineHeight: '27px'}}>
				{state.map((s, i) => <div key={i} style={line(17, ORANGE)}>{s || '\u00a0'}</div>)}
				{data.map((s) => <div key={s.split(' ')[0]} style={line(17, PLAIN)}>{s}</div>)}
			</div>
			{metres !== undefined && Number.isFinite(metres) ? <div style={{opacity: vis(0.5)}}><Scale alt={metres} /></div> : null}
		</>
	);
};
/** A table at the bottom left: its name, one rule, its rows. */
export const Table = ({title, side, width, opacity, children}: {title: string; side?: ReactNode; width: number; opacity: number; children: ReactNode}) => (
	<div style={{position: 'absolute', left: LEFT, bottom: 92, width, opacity, isolation: 'isolate'}}>
		<div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontFamily: HEAD, fontWeight: 600, fontSize: 23, lineHeight: '30px', letterSpacing: '0.06em', color: GREY, borderBottom: `1.25px solid ${RULE}`, paddingBottom: 3, marginBottom: 9, whiteSpace: 'nowrap', textShadow: SHADOW}}><span>{title}</span>{side}</div>
		{children}
	</div>
);
/** `hot` = the one it is about, with a mark in front; `dim` = out of the question. Cells: text and width, the last one stands at the right. */
export const Row = ({cells, hot, dim, show = 1}: {cells: [string, number][]; hot?: boolean; dim?: boolean; show?: number}) => (
	<div style={{position: 'relative', display: 'flex', paddingLeft: 15, opacity: show, ...line(17, hot ? ORANGE : dim ? FAINT : GREY), lineHeight: '30px'}}>
		{hot ? <span style={{position: 'absolute', left: 0, top: 7, width: 5, height: 16, background: ORANGE}} /> : null}
		{cells.map(([s, w], i) => <span key={i} style={i === cells.length - 1 ? {marginLeft: 'auto', textAlign: 'right'} : {width: w}}>{s}</span>)}
	</div>
);
/** Name of a thing in the picture: a thin line from it, a short upright, the letters beside it. */
export const Label = ({t, at, x, y, dx, dy, main, second, sub, hot, typed}: {t: number; at: number; x: number; y: number; dx: number; dy: number; main: string; second?: string; sub?: string; hot?: boolean; typed: (s: string, t: number, at: number, cps?: number) => string}) => {
	const k = easeOut(ramp(t, at, at + 0.2)), ex = x + dx, ey = y + dy, right = dx >= 0, n = 1 + (second ? 1 : 0) + (sub ? 1 : 0), up = 14, down = 14 + (n - 1) * 22;
	return (
		<>
			<svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0}}>
				<path d={`M${x} ${y}L${x + dx * k} ${y + dy * k}`} stroke={PLAIN} strokeOpacity={0.62} strokeWidth={1.1} />
				<circle cx={x} cy={y} r={2.2} fill={hot ? ORANGE : PLAIN} />
				{k > 0.98 ? <path d={`M${ex} ${ey - up}V${ey + down}`} stroke={PLAIN} strokeWidth={1.75} opacity={clamp01((t - at) * 9 - 1.4)} /> : null}
			</svg>
			<div style={{position: 'absolute', top: ey - 13, ...(right ? {left: ex + 13} : {right: WIDTH - ex + 13, textAlign: 'right'})}}>
				<div style={{...line(18, hot ? ORANGE : 'rgba(228,234,244,0.92)'), fontWeight: 600, lineHeight: '24px'}}>{typed(main, t, at + 0.12, 45)}</div>
				{[second, sub].map((s, i) => (s ? <div key={i} style={{...line(15, GREY), lineHeight: '22px'}}>{typed(s, t, at + 0.2 + i * 0.12, 70)}</div> : null))}
			</div>
		</>
	);
};
/** Four thin corners that close round the one who is found, and stay on him. size = half their width on the picture. */
export const Brackets = ({t, at, x, y, size, opacity = 1}: {t: number; at: number; x: number; y: number; size: number; opacity?: number}) => {
	if (t < at || opacity <= 0) return null;
	const k = easeOut(ramp(t, at, at + 0.3), 3), s = size + (1 - k) * 420, l = Math.max(9, Math.min(26, s * 0.4)), on = t > at + 0.3 && t < at + 0.62 && Math.floor((t - at) * 18) % 2 ? 0.3 : 1;
	return <svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0, opacity: opacity * on * Math.min(1, k * 2.5)}}>{[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => <path key={i} d={`M${x + a * (s - l)} ${y + b * s}H${x + a * s}V${y + b * (s - l)}`} fill="none" stroke="rgba(236,242,252,0.95)" strokeWidth={2.5} />)}</svg>;
};
/** Words on dark strips that let the picture through, each as long as its line. */
export const Strips = ({lines, left, top}: {lines: [string, boolean][]; left: number; top: number}) => (
	<div style={{position: 'absolute', left, top}}>{lines.map(([s, hot], i) => <div key={s}><span style={{display: 'inline-block', background: TAG, padding: '0 6px', marginBottom: 4, ...line(i ? 16 : 20, hot ? ORANGE : CLOCK), fontWeight: 600, lineHeight: i ? '23px' : '27px'}}>{s}</span></div>)}</div>
);
