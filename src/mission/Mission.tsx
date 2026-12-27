/** The long film: aerial briefing, dive, the ride of the search film on a stretched clock, dossier, logo card. */
import {Audio} from '@remotion/media';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, Freeze, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {EndCard} from '../hud/EndCard.tsx';
import {Chrome, FilmClock, INK} from '../hud/Hud.tsx';
import {Subtitles} from '../hud/Subtitles.tsx';
import {loadFonts} from '../hud/fonts.ts';
import type {CityData} from '../scene/city.ts';
import {CityRenderer} from '../scene/renderer.ts';
import {RideHud} from '../search/RideHud.tsx';
import {SearchHud} from '../search/SearchHud.tsx';
import {INSIDE} from '../search/timeline.ts';
import {campus} from '../sites/campus.ts';
import type {Site} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH} from '../timeline.ts';
import {Board} from './Board.tsx';
import {Call} from './Call.tsx';
import {MissionHud, type Routes} from './MissionHud.tsx';
import timing from './narration-timing.json';
import {NARRATION} from './narration.ts';
import {StationHud} from '../station/StationHud.tsx';
import {PlungeHud} from './PlungeHud.tsx';
import {SelectHud} from './SelectHud.tsx';
import {SurveyHud} from './SurveyHud.tsx';
import {SELECT} from './select.ts';
import {M, clock, rate, vision} from './timeline.ts';

const site: Site = {...campus, audio: 'audio/mix-mission.wav'};
const NOTE = ['', '// VISION THERMAL', '// VISION NIGHT'];

/** `mode` = fixed camera mode and no board, for the pictures on the dossier (see scripts/build-tiles.sh). */
export const Mission = ({ssaa, subframes, hud, mode}: {ssaa: number; subframes: number; hud: boolean; mode?: number}) => {
	const frame = useCurrentFrame(), T = frame / FPS, canvas = useRef<HTMLCanvasElement>(null);
	const [handle] = useState(() => delayRender('city', {timeoutInMilliseconds: 180000}));
	const [data, setData] = useState<{d: CityData; routes: Routes} | null>(null), [engine, setEngine] = useState<CityRenderer | null>(null);
	useEffect(() => {
		const get = (f: string) => fetch(staticFile(f)).then((r) => r.json());
		Promise.all([get(site.data), get('data/routes.json'), loadFonts()]).then(([d, routes]: [CityData, Routes, unknown]) => {
			const [x, z] = d.named!.find((b) => b.name === '1号館')!.parts[0].p, index = d.buildings.findIndex((b) => b.p[0] === x && b.p[1] === z);
			if (index < 0) throw new Error('Building 1 not found');
			setData({d, routes}); setEngine(new CityRenderer(canvas.current!, d, WIDTH, HEIGHT, {ssaa, subframes, routes, mode}, site, {index}));
		}).catch((e) => cancelRender(e));
	}, [ssaa, subframes, mode]);
	const card = 12 + ((T - M.card) / (M.total - M.card)) * 3; // the logo card on the campus film's clock, with its own fade to black
	useLayoutEffect(() => {
		if (!engine) return;
		if (T < M.leave) { /* behind the comm call */ } else if (T < M.card) engine.renderMission(frame); else engine.render(card * FPS);
		continueRender(handle);
	}, [engine, frame, handle, T, card]);

	const t = clock(Math.min(T, M.board - 1e-3)), riding = T >= M.ride && T < M.board && !(T >= M.survey && T < M.land), v = vision(T), board = T >= M.board && T < M.end;
	const film = {frame, rate: riding ? rate(T) : 1, cam: riding ? (T < M.survey ? 5 : 6) : 0, note: riding ? NOTE[v.k > 0.5 ? v.to : v.from] : ''};
	return (
		<AbsoluteFill style={{background: '#000'}}>
			<div style={{position: 'absolute', inset: 0}}>
				<canvas ref={canvas} width={WIDTH} height={HEIGHT} style={{width: WIDTH, height: HEIGHT, visibility: T < M.leave ? 'hidden' : undefined, filter: board && hud ? 'brightness(0.22) blur(3px)' : undefined}} />
				{hud && data ? (
					<FilmClock.Provider value={film}>
						{riding ? <Freeze frame={t * FPS}>{t < INSIDE ? <RideHud data={data.d} site={site} /> : <SearchHud site={site} />}</Freeze> : board ? (
							<>
								<div style={{position: 'absolute', inset: 0, color: INK, fontVariantNumeric: 'tabular-nums'}}><Chrome t={T} frame={frame} site={site} shot={12} name="DOSSIER" nameAt={M.board} hdg={-28} rows={[]} vis={() => 1} cross={false} /></div>
								<Board />
							</>
						) : T >= M.end && T < M.card ? <PlungeHud site={site} /> : T >= SELECT && T < M.land ? <SelectHud data={data.d} site={site} /> : T >= M.survey && T < SELECT ? <SurveyHud data={data.d} site={site} /> : T >= M.station && T < M.ride ? <StationHud site={site} /> : T >= M.title && T < M.station ? <MissionHud data={data.d} site={site} routes={data.routes} /> : null}
					</FilmClock.Provider>
				) : null}
				{hud && data && mode === undefined ? <Call /> : null}
				{hud && data ? <Subtitles lines={NARRATION} len={timing} end={M.card - 0.1} speaker="Claude" /> : null}
				{data && T >= M.card ? <Freeze frame={card * FPS}><EndCard credits={[...campus.outro!, '1号館の外形は実データ、室内と照合の数値は演出用のイメージです', '辻堂駅の構内は OpenStreetMap と PLATEAU をもとにした再現で、高さと内装は推定です', '専攻と建物の対応は2026年8月のオープンキャンパス資料による']} /></Freeze> : null}
			</div>
			{hud ? <Audio src={staticFile(site.audio)} /> : null}
		</AbsoluteFill>
	);
};
