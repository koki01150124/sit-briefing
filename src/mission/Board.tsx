/** Dossier of the find: a wall of pictures from the film itself, charts and labels, put up piece by piece. */
import type {CSSProperties, ReactNode} from 'react';
import {Img, staticFile, useCurrentFrame} from 'remotion';
import {DIM, HAIR, HOT, INK, blinkIn, typed} from '../hud/Hud.tsx';
import {COND, MONO} from '../hud/fonts.ts';
import {english} from '../hud/english.ts';
import {CHECKS} from '../search/ride.ts';
import {TARGET} from '../search/room.ts';
import {FPS, HEIGHT, WIDTH, easeOut, ramp} from '../timeline.ts';
import {TILES} from './tiles.ts';
import {M} from './timeline.ts';

const Tile = ({t, i, x, y, w, h, children, label, depth = 1, hot}: {t: number; i: number; x: number; y: number; w: number; h: number; children?: ReactNode; label?: string; depth?: number; hot?: boolean}) => {
	const at = M.board + TILES[i], k = easeOut(ramp(t, at, at + 0.3)), s = t - M.board;
	if (t < at) return null;
	return (
		<div style={{position: 'absolute', left: x, top: y, width: w, height: h, opacity: blinkIn(t, at), transform: `translate(${(-s * 1.7 + 7) * depth}px, ${(1 - k) * 26}px)`, clipPath: `inset(0 ${(1 - k) * 100}% 0 0)`, border: `1.5px solid ${hot ? HOT : HAIR}`, background: 'rgba(3,6,11,0.9)', overflow: 'hidden', boxSizing: 'border-box'}}>
			{children}
			<div style={{position: 'absolute', left: 0, right: 0, height: 2, top: `${((s * 0.45 + i * 0.31) % 1) * 100}%`, background: 'rgba(219,231,247,0.35)'}} />
			{label ? <div style={{position: 'absolute', left: 0, bottom: 0, padding: '0 9px', fontFamily: MONO, fontSize: 15, lineHeight: '25px', color: hot ? '#0a0704' : INK, background: hot ? HOT : 'rgba(2,5,10,0.8)'}}>{label}</div> : null}
		</div>
	);
};
/** A cut from one of the film's own pictures: centre (0..1) and zoom. */
const Pic = ({name, cx, cy, z, w, h, style}: {name: string; cx: number; cy: number; z: number; w: number; h: number; style?: CSSProperties}) => (
	<Img src={staticFile(`mission/${name}.jpg`)} style={{position: 'absolute', width: WIDTH * z, height: HEIGHT * z, maxWidth: 'none', left: Math.min(0, Math.max(w - WIDTH * z, w / 2 - cx * WIDTH * z)), top: Math.min(0, Math.max(h - HEIGHT * z, h / 2 - cy * HEIGHT * z)), ...style}} />
);
const Sticker = ({t, i, x, y, r, children, solid}: {t: number; i: number; x: number; y: number; r: number; children: ReactNode; solid?: boolean}) => {
	const at = M.board + TILES[i], k = easeOut(ramp(t, at, at + 0.16));
	return t < at ? null : <div style={{position: 'absolute', left: x, top: y, transform: `rotate(${r}deg) scale(${1.7 - 0.7 * k})`, opacity: k, fontFamily: COND, fontWeight: 600, fontSize: 34, lineHeight: '50px', letterSpacing: '0.08em', padding: '0 20px', whiteSpace: 'nowrap', border: `2.5px solid ${solid ? HOT : INK}`, background: solid ? HOT : 'rgba(3,6,11,0.94)', color: solid ? '#0a0704' : INK}}>{children}</div>;
};

export const Board = () => {
	const t = useCurrentFrame() / FPS, s = t - M.board, score = [12.8, 21.5, 17.2, 26.9, 96.4], big = easeOut(ramp(s, 0.3, 0.75)), f = 2 + 22 * (1 - big);
	if (s < 0 || t >= M.end) return null;
	return (
		<div style={{position: 'absolute', inset: 0, color: INK, fontVariantNumeric: 'tabular-nums'}}>
			<div style={{position: 'absolute', inset: 0, overflow: 'hidden', opacity: 0.2 * ramp(s, 0.2, 0.9)}}>
				<div style={{position: 'absolute', left: 250 - s * 26, top: 60, whiteSpace: 'nowrap', fontFamily: COND, fontWeight: 500, fontSize: 800, lineHeight: '900px', color: 'transparent', WebkitTextStroke: '2px rgba(176,199,230,0.8)'}}>TARGET FOUND</div>
			</div>

			<Tile t={t} i={0} x={56} y={146} w={560} h={450} label="SUBJECT / POINT CLOUD" depth={1.4} hot><Pic name="person" cx={0.39} cy={0.44} z={0.8} w={560} h={450} style={{filter: 'brightness(1.35)'}} /></Tile>
			<Tile t={t} i={3} x={56} y={612} w={272} h={286} label="THERMAL"><Pic name="person-heat" cx={0.39} cy={0.4} z={0.62} w={272} h={286} /></Tile>
			<Tile t={t} i={4} x={344} y={612} w={272} h={286} label="NIGHT"><Pic name="person-night" cx={0.39} cy={0.4} z={0.62} w={272} h={286} /></Tile>

			<div style={{position: 'absolute', left: 640, width: 640, top: 150, textAlign: 'center', opacity: blinkIn(t, M.board + 0.3)}}>
				<div style={{fontFamily: COND, fontWeight: 600, fontSize: 28, lineHeight: '38px', letterSpacing: '0.3em', marginRight: '-0.3em', color: HOT}}>{typed('SUBJECT IDENTIFIED', t, M.board + 0.3, 40)}</div>
				<div style={{fontFamily: COND, fontWeight: 600, fontSize: 102, lineHeight: '118px', letterSpacing: '0.02em', whiteSpace: 'nowrap', color: '#f2f7ff', textShadow: `${-f}px 0 0 rgba(255,60,40,0.55), ${f}px 0 0 rgba(40,140,255,0.55)`}}>KOKI WATANABE</div>
				<div style={{fontFamily: COND, fontWeight: 600, fontSize: 37, lineHeight: '52px', letterSpacing: '0.12em', color: INK}}>{typed('AI R&D CENTER', t, M.board + 0.6, 40)}</div>
				<div style={{fontFamily: COND, fontWeight: 500, fontSize: 25, lineHeight: '38px', color: DIM}}>{typed('SHONAN INSTITUTE OF TECHNOLOGY / BUILDING 1 / 1F', t, M.board + 0.8, 40)}</div>
			</div>

			<Tile t={t} i={5} x={664} y={424} w={592} h={350} label="MATCH BY BUILDING" depth={0.7}>
				<div style={{padding: '18px 24px'}}>
					{CHECKS.map((c, i) => {
						const at = M.board + TILES[5] + 0.25 + i * 0.12, k = easeOut(ramp(t, at, at + 0.7)), col = c.hit ? HOT : INK;
						return (
							<div key={c.bldg} style={{display: 'flex', alignItems: 'center', height: 55, whiteSpace: 'nowrap', color: col}}>
								<span style={{fontFamily: COND, fontWeight: 500, fontSize: 24, width: 86}}>{english(c.bldg)}</span>
								<span style={{width: 330, height: 18, background: 'rgba(176,199,230,0.12)'}}><span style={{display: 'block', height: 18, width: `${score[i] * k}%`, background: col}} /></span>
								<span style={{fontFamily: MONO, fontWeight: 500, fontSize: 25, width: 126, textAlign: 'right'}}>{(score[i] * k).toFixed(1)}%</span>
							</div>
						);
					})}
				</div>
			</Tile>

			<Tile t={t} i={1} x={1304} y={146} w={560} h={300} label="ROUTE 1.5 KM / 21 MIN" depth={1.4}><Pic name="map" cx={0.5} cy={0.5} z={0.42} w={560} h={300} style={{filter: 'brightness(1.5)'}} /></Tile>
			<Tile t={t} i={2} x={1304} y={462} w={272} h={210} label="TSUJIDO STATION"><Pic name="station" cx={0.55} cy={0.55} z={0.23} w={272} h={210} style={{filter: 'brightness(1.4)'}} /></Tile>
			<Tile t={t} i={6} x={1592} y={462} w={272} h={210} label="BUILDING 1"><Pic name="building" cx={0.5} cy={0.5} z={0.23} w={272} h={210} style={{filter: 'brightness(1.4)'}} /></Tile>
			<Tile t={t} i={7} x={1304} y={688} w={272} h={210} label="ROOM"><Pic name="room" cx={0.5} cy={0.55} z={0.25} w={272} h={210} style={{filter: 'brightness(1.4)'}} /></Tile>
			<Tile t={t} i={8} x={1592} y={688} w={272} h={210}>
				<div style={{fontFamily: MONO, fontSize: 19, lineHeight: '37px', padding: '12px 16px', whiteSpace: 'nowrap'}}>
					{[['LAST SEEN', 'SHIBUYA'], ['TRACKED', 'TSUJIDO'], ['FOUND', 'BLDG 1'], ['MATCH', `${TARGET.score}%`], ['TOOL', 'CLAUDE CODE']].map(([a, b], i) => <div key={a} style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: DIM}}>{a}</span><span style={{color: i === 3 ? HOT : INK}}>{typed(b, t, M.board + TILES[8] + 0.2 + i * 0.1, 30)}</span></div>)}
				</div>
			</Tile>

			<Sticker t={t} i={9} x={392} y={566} r={-5} solid>TARGET FOUND</Sticker>
			<Sticker t={t} i={10} x={1010} y={738} r={4}>MAKING THIS FILM</Sticker>
			<Sticker t={t} i={11} x={1520} y={414} r={-3} solid>CLAUDE CODE</Sticker>
		</div>
	);
};
