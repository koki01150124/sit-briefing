import {Audio} from '@remotion/media';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, Sequence, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {EndCard} from '../hud/EndCard.tsx';
import {MONO, loadFonts} from '../hud/fonts.ts';
import {Subtitles} from '../hud/Subtitles.tsx';
import {LOOKS, type LookId} from '../looks.ts';
import type {CityData} from '../scene/city.ts';
import {CityRenderer} from '../scene/renderer.ts';
import {campus} from '../sites/campus.ts';
import type {Site} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, ramp} from '../timeline.ts';
import timing from './narration-timing.json';
import {NARRATION} from './narration.ts';
import {RideHud} from './RideHud.tsx';
import {SearchHud} from './SearchHud.tsx';
import {CUE, INSIDE, OUTRO, OUTRO_SHIFT} from './timeline.ts';

const site: Site = {...campus, audio: 'audio/mix-search.wav'};

/** Temperature scale of the heat camera. */
const Thermal = () => (
	<div style={{position: 'absolute', right: 56, top: 420, fontFamily: MONO, fontSize: 15, color: '#fff', textAlign: 'right', textShadow: '0 0 4px #000'}}>
		<div>38.0 °C</div><div style={{width: 18, height: 250, margin: '6px 0 6px auto', border: '1px solid rgba(255,255,255,0.7)', background: 'linear-gradient(0deg, #040317, #4d0885, #db264d, #ff990f, #fffacc)'}} /><div>4.0 °C</div>
	</div>
);

export const Search = ({ssaa, subframes, hud, look: id}: {ssaa: number; subframes: number; hud: boolean; look?: LookId}) => {
	const look = id && LOOKS[id], hold = look?.hold ?? 1, now = useCurrentFrame(), t = now / FPS;
	// a held picture never reaches back over a hit
	const frame = Math.max(now - (now % hold), t < INSIDE ? 0 : t < OUTRO.start ? INSIDE * FPS : OUTRO.start * FPS);
	const canvas = useRef<HTMLCanvasElement>(null);
	const [handle] = useState(() => delayRender('city', {timeoutInMilliseconds: 180000}));
	const [data, setData] = useState<CityData | null>(null);
	const [engine, setEngine] = useState<CityRenderer | null>(null);
	useEffect(() => {
		Promise.all([fetch(staticFile(site.data)).then((r) => r.json()), loadFonts()]).then(([d]: [CityData, unknown]) => {
			const [x, z] = d.named!.find((b) => b.name === '1号館')!.parts[0].p;
			const index = d.buildings.findIndex((b) => b.p[0] === x && b.p[1] === z);
			if (index < 0) throw new Error('Building 1 not found');
			setData(d);
			setEngine(new CityRenderer(canvas.current!, d, WIDTH, HEIGHT, {ssaa, subframes, look: id}, site, {index}));
		}).catch((e) => cancelRender(e));
	}, [ssaa, subframes, id]);
	useLayoutEffect(() => {
		if (!engine) return;
		if (t < INSIDE) engine.renderRide(frame);
		else if (t < OUTRO.start) engine.renderInside(frame);
		else engine.render(frame - OUTRO_SHIFT);
		continueRender(handle);
	}, [engine, frame, handle, t]);
	return (
		<AbsoluteFill style={{background: '#000'}}>
			<canvas ref={canvas} width={WIDTH} height={HEIGHT} style={{width: WIDTH, height: HEIGHT}} />
			{look?.hud ? <svg width={0} height={0} style={{position: 'absolute'}}><filter id="hud" colorInterpolationFilters="sRGB" x="0" y="0" width="1" height="1"><feColorMatrix type="matrix" values={look.hud} /></filter></svg> : null}
			{look?.bars ? <><div style={{position: 'absolute', left: 0, right: 0, top: 0, height: 128, background: '#000'}} /><div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 128, background: '#000'}} /></> : null}
			<div style={{position: 'absolute', inset: 0, filter: look?.hud ? 'url(#hud)' : undefined}}>{hud && data ? t < INSIDE ? <RideHud data={data} site={site} /> : <SearchHud site={site} /> : null}</div>
			{look?.thermal && t < CUE.blackout ? <Thermal /> : null}
			{data ? <div style={{position: 'absolute', inset: 0, filter: look?.invertCard ? 'url(#hud)' : undefined}}><Subtitles lines={NARRATION} len={timing} end={CUE.blackout} speaker="Claude" /></div> : null}
			{look?.scanlines ? <div style={{position: 'absolute', inset: 0, background: 'repeating-linear-gradient(0deg, rgba(0,10,4,0.30) 0 1.5px, rgba(0,0,0,0) 1.5px 3px)'}} /> : null}
			{look?.vignette ? <div style={{position: 'absolute', inset: 0, background: look.vignette}} /> : null}
			<Sequence from={OUTRO_SHIFT}>{data ? <>{look?.invertCard ? <div style={{position: 'absolute', inset: 0, opacity: ramp(t, OUTRO.start + 0.1, OUTRO.start + 0.6) * (1 - ramp(t, OUTRO.fade, OUTRO.end - 0.05)), background: 'radial-gradient(ellipse 48% 24% at 50% 50%, rgba(250,251,252,0.96) 0, rgba(250,251,252,0.86) 60%, rgba(250,251,252,0) 100%), linear-gradient(0deg, rgba(250,251,252,0.95) 0, rgba(250,251,252,0) 26%)'}} /> : null}<div style={{position: 'absolute', inset: 0, ...(look?.invertCard ? {filter: 'url(#hud)', mixBlendMode: 'multiply'} : {})}}><EndCard credits={[...campus.outro!, '1号館の外形は実データ、室内は写真をもとにしたイメージです', '専攻と建物の対応は2026年8月のオープンキャンパス資料による']} /></div></> : null}</Sequence>
			<Audio src={staticFile(site.audio)} />
		</AbsoluteFill>
	);
};
