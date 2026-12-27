/** The analyst on the line: full picture at the start, a small window later. The face is nobody's: a mix of head models (see CREDITS.md). */
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {cancelRender, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {type CommState, FaceRenderer} from '../comm/face.ts';
import {DIM, HAIR, HOT, INK, blinkIn, typed} from '../hud/Hud.tsx';
import {COND} from '../hud/fonts.ts';
import {FPS, HEIGHT, WIDTH, ramp} from '../timeline.ts';
import {callState, speech, windowAt} from './call.ts';
import {M} from './timeline.ts';

const Face = ({state, w, h, ss, cols}: {state: CommState; w: number; h: number; ss: number; cols: number}) => {
	const canvas = useRef<HTMLCanvasElement>(null), [face, setFace] = useState<FaceRenderer | null>(null), [handle] = useState(() => delayRender('face'));
	useEffect(() => {
		let made: FaceRenderer | null = null, off = false;
		fetch(staticFile('face/face.bin')).then((r) => r.arrayBuffer()).then((b) => { if (!off) setFace(made = new FaceRenderer(canvas.current!, b, w, h, ss, cols)); }).catch((e) => cancelRender(e));
		return () => { off = true; made?.dispose(); continueRender(handle); };
	}, [w, h, ss, cols, handle]);
	useLayoutEffect(() => { if (face) { face.render(state); continueRender(handle); } });
	return <canvas ref={canvas} style={{display: 'block', width: w, height: h}} />;
};
const Wave = ({T, w, h, n}: {T: number; w: number; h: number; n: number}) => (
	<svg width={w} height={h} style={{display: 'block'}}>
		{Array.from({length: n}, (_, i) => { const v = speech(T - ((n - 1 - i) * 0.5) / FPS).jaw, y = Math.max(2, v * h * (0.65 + 0.35 * Math.sin(i * 2.4 + T * 9))); return <rect key={i} x={(i * w) / n} y={(h - y) / 2} width={w / n - 2} height={y} fill={v > 0.03 ? HOT : HAIR} />; })}
	</svg>
);
const Big = ({T}: {T: number}) => {
	const out = 1 - ramp(T, M.leave, M.leave + 0.35), linked = T >= M.face + 0.95, row = (a: string, b: string, at: number, size = 64) => (
		<div style={{opacity: blinkIn(T, at), marginBottom: 14}}>
			<div style={{fontFamily: COND, fontWeight: 500, fontSize: 24, lineHeight: '30px', letterSpacing: '0.12em', color: DIM}}>{a}</div>
			<div style={{fontFamily: COND, fontWeight: 600, fontSize: size, lineHeight: `${size * 1.08}px`, letterSpacing: '0.06em', color: INK}}>{typed(b, T, at, 30)}</div>
		</div>
	);
	return (
		<div style={{position: 'absolute', inset: 0, background: `rgba(3,5,9,${1 - ramp(T, M.leave + 0.2, M.title)})`}}>
			<div style={{position: 'absolute', inset: 0, mixBlendMode: 'screen'}}><Face state={callState(T)} w={WIDTH} h={HEIGHT} ss={1.5} cols={190} /></div>
			<div style={{position: 'absolute', left: 150, top: 268, width: 640, opacity: out, fontVariantNumeric: 'tabular-nums'}}>
				<div style={{display: 'inline-block', padding: '0 14px', marginBottom: 34, fontFamily: COND, fontWeight: 600, fontSize: 30, lineHeight: '44px', letterSpacing: '0.12em', background: linked ? HOT : 'transparent', color: linked ? '#0a0704' : HOT, border: `2px solid ${HOT}`, opacity: linked ? 1 : Math.floor(T * 8) % 2 ? 1 : 0.35}}>{linked ? 'COMM LINK' : 'CONNECTING'}</div>
				{row('FROM', 'CLAUDE', 0.45, 92)}
				{row('TO', '621', 0.75, 92)}
				<div style={{opacity: blinkIn(T, 1.05), marginTop: 26}}><Wave T={T} w={560} h={74} n={70} /></div>
			</div>
		</div>
	);
};
const IDLE = callState(0);
const Small = ({T}: {T: number}) => {
	const v = windowAt(T);
	return (
		<div style={{position: 'absolute', left: 56, top: 540, width: 250, height: 330, visibility: v ? 'visible' : 'hidden', clipPath: `inset(${50 - 50 * (v?.open ?? 0)}% 0)`, background: 'rgba(3,5,9,0.86)', border: `1.5px solid ${DIM}`, boxSizing: 'border-box', overflow: 'hidden'}}>
			<div style={{display: 'flex', justifyContent: 'space-between', padding: '0 10px', fontFamily: COND, fontWeight: 600, fontSize: 21, lineHeight: '32px', letterSpacing: '0.06em', color: INK, borderBottom: `1px solid ${HAIR}`}}><span>CLAUDE</span><span style={{color: HOT}}>COMM</span></div>
			<Face state={v?.state ?? IDLE} w={247} h={262} ss={3} cols={112} />
			<div style={{padding: '4px 10px'}}><Wave T={T} w={226} h={22} n={38} /></div>
		</div>
	);
};
export const Call = () => { const T = useCurrentFrame() / FPS; return T < M.title ? <Big T={T} /> : <Small T={T} />; };
