/** The long film: aerial briefing, dive, the ride of the search film on a stretched clock, dossier, logo card. */
import {Audio} from '@remotion/media';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, Freeze, Sequence, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {EndCard} from '../hud/EndCard.tsx';
import {Chrome, Credit, Shade, FilmClock, INK} from '../hud/Hud.tsx';
import {Subtitles} from '../hud/Subtitles.tsx';
import {loadFonts} from '../hud/fonts.ts';
import type {CityData} from '../scene/city.ts';
import {CityRenderer} from '../scene/renderer.ts';
import {RideHud} from '../search/RideHud.tsx';
import {SearchHud} from '../search/SearchHud.tsx';
import {INSIDE} from '../search/timeline.ts';
import {campus} from '../sites/campus.ts';
import type {Site} from '../sites/types.ts';
import {FPS, HEIGHT, WIDTH, ramp} from '../timeline.ts';
import {Board} from './Board.tsx';
import {Log} from './Log.tsx';
import {LEAVE, Logos} from './Logos.tsx';
import {type Entry, drawFound, settled} from './Found.ts';
import {type Ending, drawLost, loadLockup} from './Lost.ts';
import * as THREE from 'three';
import {type Photo, photoFiles} from '../approach/photo.ts';
import type {Quality} from '../approach/quality.ts';
import {Tube} from '../hud/Tube.tsx';
import {joined} from '../approach/street.ts';
import {ApproachHud} from '../approach/ApproachHud.tsx';
import {FILES, type Network, type Shibuya} from '../approach/scene.ts';
import {MissionHud, type Routes} from './MissionHud.tsx';
import timing from './narration-timing.json';
import {NARRATION} from './narration.ts';
import {StationHud} from '../station/StationHud.tsx';
import {PlungeHud} from './PlungeHud.tsx';
import {SelectHud} from './SelectHud.tsx';
import {SurveyHud} from './SurveyHud.tsx';
import {SELECT} from './select.ts';
import {Torn} from './Tear.tsx';
import {ago} from './record.ts';
import {M, PACE, clock, rate} from './timeline.ts';
import type {Stops} from '../approach/run.ts';
import {type Build, setBuild} from '../approach/place.ts';
import {type Transit, setTransit} from '../approach/transit.ts';
import {ADOPTED, type Campus, READ, hunting, oneTake, plungeFrom, setCampus, stage} from './campus.ts';
import {CampusHud} from './CampusHud.tsx';
import {CHOSEN, FROM, type Walk, filmTime, lengthOf, setWalk} from './walk.ts';
import {WalkHud} from './WalkHud.tsx';

const site: Site = {...campus, audio: 'audio/mix-mission.wav'};
/** Sources, as their terms ask, and what is made up. */
const CREDITS = [
	'3D CITY MODEL: PROJECT PLATEAU (MLIT, JAPAN), PROCESSED / © OPENSTREETMAP CONTRIBUTORS',
	'SHIBUYA ELEVATION (EXAGGERATED) AND SHIBUYA–TSUJIDO IMAGERY: GSI TILES (ELEVATION, SEAMLESS PHOTO, LANDSAT 8, GEBCO), PROCESSED',
	'SHIBUYA PHOTOGRAPHS: PROJECT PLATEAU 2025 (MLIT, JAPAN), GSI TILES (SEAMLESS PHOTO), PROCESSED',
	'EARTH AT NIGHT: NASA BLACK MARBLE / BLUE MARBLE. RAILWAYS: NATIONAL LAND NUMERICAL INFORMATION, RAILWAY DATA (MLIT, JAPAN), PROCESSED',
	'PEDESTRIANS, PAST RECORDS, MOVEMENTS, TIMES AND THE INTERIOR OF BUILDING 1 ARE FICTIONAL',
	'TSUJIDO STATION IS RECONSTRUCTED FROM OPENSTREETMAP AND PLATEAU; HEIGHTS AND INTERIOR ARE ESTIMATED',
];
const loadPhoto = async (): Promise<Photo> => {
	const at = (f: string) => staticFile(`photo/${f}`), mesh: Photo['mesh'] = await fetch(at('mesh.json')).then((r) => r.json());
	const [data, ...pics] = await Promise.all([fetch(at('mesh.bin')).then((r) => r.arrayBuffer()), ...photoFiles(mesh).map((f) => new THREE.TextureLoader().loadAsync(at(f)).then((t) => [f, t] as const))]);
	return {mesh, data, pics: Object.fromEntries(pics)};
};

type Props = {/** how Shibuya comes about: 'scan' = in the wake of a scan, 'place' = out of nothing, part by part, see approach/place.ts */ build?: Build; /** how the logos come, see Found.ts */ entry?: Entry; /** how they go at the very end, see Lost.ts */ ending?: Ending; /** the way from Shibuya to Tsujido, see approach/transit.ts */ transit?: Transit; /** the way from the station to the campus, see walk.ts */ walk?: Walk; /** from the gate to the one who is looked for, see campus.ts */ campus?: Campus; quality?: Quality; ssaa: number; subframes: number; hud: boolean; mode?: number; noise?: boolean};
/** The film on its own clock (PACE), the sound on that of the screen. `mode` = fixed camera mode and no board, for the pictures on the dossier (see scripts/build-tiles.sh). */
export const Mission = (props: Props) => {
	const screen = useCurrentFrame(), way = props.walk ?? CHOSEN, end = props.campus ?? ADOPTED;
	return (
		<AbsoluteFill>
			{/* the rate of the sequence keeps the faster clock, and what is left out of the film, inside the length of the composition: beyond it Remotion holds the last frame, and the logos at the end would never come */}
			<Sequence layout="none" playbackRate={(PACE * M.total * 1.002) / lengthOf(way, end)}><Freeze frame={filmTime((screen * PACE) / FPS, way, end) * FPS}><Film {...props} screen={screen} /></Freeze></Sequence>
			{SOUND && props.hud ? <Audio src={staticFile(site.audio)} /> : null}
		</AbsoluteFill>
	);
};
/** Voice and effects, made by scripts/build-sound.ts. */
const SOUND: boolean = true;
/** The first picture of the logo card on the screen. */
const cardFrame = (way: Walk, end: Campus) => { let f = Math.floor((lengthOf(way, end) / PACE) * FPS); while (f > 0 && filmTime(((f - 1) * PACE) / FPS, way, end) >= M.card) f--; return f; };
const Film = ({entry = 'noise', ending = 'fade', transit = 'AC', build = 'place', walk = CHOSEN, campus = ADOPTED, ssaa, subframes, hud, mode, noise, quality, screen}: Props & {screen: number}) => {
	const frame = useCurrentFrame(), T = frame / FPS, canvas = useRef<HTMLCanvasElement>(null), lost = useRef<HTMLCanvasElement>(null);
	setBuild(build); setTransit(transit); setWalk(walk); setCampus(campus);
	const [handle] = useState(() => delayRender('city', {timeoutInMilliseconds: 180000}));
	const [data, setData] = useState<{d: CityData; routes: Routes; town: Shibuya; net: Network} | null>(null), [engine, setEngine] = useState<CityRenderer | null>(null);
	useEffect(() => {
		const get = (f: string) => fetch(staticFile(f)).then((r) => r.json());
		const pic = (f: string) => new THREE.TextureLoader().loadAsync(staticFile(`earth/${f}.jpg`)).then((t) => [f, t] as const);
		Promise.all([get(site.data), get('data/routes.json'), get('data/shibuya.json'), get('data/network.json'), Promise.all(FILES.map(pic)), get('data/relief.json'), get('data/street.json'), get('data/hall.json'), Promise.all([loadFonts(), ending === 'noise' || entry === 'noise' ? loadLockup() : undefined]), quality === 'E' ? loadPhoto() : undefined, transit ? get('data/stops.json') : undefined]).then(([d, routes, bare, net, pics, relief, street, hall, , photo, stops]: [CityData, Routes, Omit<Shibuya, 'relief' | 'street' | 'hall'>, Network, (readonly [string, THREE.Texture])[], Shibuya['relief'], Shibuya['street'], Shibuya['hall'], unknown, Photo | undefined, Stops | undefined]) => {
			const town = {...bare, rails: joined(bare.rails).filter((p) => p.len > 150).map((p) => p.p), relief, street, hall}; // without the ends of tracks that come out of a tunnel for a moment
			const [x, z] = d.named!.find((b) => b.name === '1号館')!.parts[0].p, index = d.buildings.findIndex((b) => b.p[0] === x && b.p[1] === z);
			if (index < 0) throw new Error('Building 1 not found');
			setData({d, routes, town, net}); setEngine(new CityRenderer(canvas.current!, d, WIDTH, HEIGHT, {ssaa, subframes, routes, mode, noise, quality, sky: {town, net, stops, photo, pics: Object.fromEntries(pics)}}, site, {index}));
		}).catch((e) => cancelRender(e));
	}, [ssaa, subframes, mode, noise, quality, transit, walk, ending, entry]);
	const from = entry === 'noise' ? 12.7 : 12, card = from + ((T - M.card) / (M.total - M.card)) * ((ending === 'noise' ? 14.54 : 15) - from), since = screen - cardFrame(walk, campus); // the logo card on the campus film's clock, with its own fade to black (from 14.55 on); it begins with the town in full light when the logos come out of noise
	useLayoutEffect(() => {
		if (!engine) return;
		if (T < M.card) engine.renderMission(frame); else engine.render(card * FPS);
		if (lost.current) { const g = lost.current.getContext('2d')!; g.clearRect(0, 0, WIDTH, HEIGHT); if (ending === 'noise') drawLost(g, canvas.current!, CREDITS, T, screen); if (entry === 'noise') drawFound(g, canvas.current!, since); }
		continueRender(handle);
	}, [build, engine, frame, handle, T, card, screen, since, entry, ending]);

	const t = clock(Math.min(T, M.board - 1e-3)), riding = T >= M.ride && T < M.board && !(T >= M.survey && T < M.land), board = T >= M.board && T < plungeFrom() && !oneTake(T);
	const film = {ago: ago(T), frame: screen, rate: riding ? rate(T) : 1, cam: riding ? (T < M.survey ? 5 : 6) : 0};
	return (
		<AbsoluteFill style={{background: '#000'}}>
			<Torn on={hud && mode === undefined}>
				<canvas ref={canvas} width={WIDTH} height={HEIGHT} style={{width: WIDTH, height: HEIGHT, filter: board && hud ? 'brightness(0.22) blur(3px)' : undefined}} />
				{hud && data && T >= M.city - 0.3 && T < M.card ? <Shade k={0.6} /> : null}
				{hud && data && mode === undefined && T < LEAVE.end ? <Logos /> : null}
				{hud ? <Tube><div style={{position: 'absolute', inset: 0, textTransform: 'uppercase'}}>
				{data && T >= M.city - 0.3 && T < M.card ? <Credit text={CREDITS[0]} opacity={0.62 * ramp(T, M.city, M.city + 0.4)} /> : null}
				{hud && data ? (
					<FilmClock.Provider value={film}>
						{walk && T >= FROM - 1e-6 && T < M.survey ? <WalkHud site={site} /> : stage(T) || (hunting(T) && T < READ) ? <CampusHud site={site} /> : riding ? <Freeze frame={t * FPS}>{t < INSIDE ? <RideHud data={data.d} site={site} /> : <SearchHud site={site} />}</Freeze> : board ? (
							<>
								<div style={{position: 'absolute', inset: 0, color: INK, fontVariantNumeric: 'tabular-nums'}}><Chrome t={T} frame={frame} site={site} shot={12} name="DOSSIER" nameAt={M.board} hdg={-28} rows={[]} vis={() => 1} cross={false} /></div>
								<Board />
							</>
						) : T >= plungeFrom() && T < M.card ? <PlungeHud site={site} /> : T >= SELECT && T < M.land ? <SelectHud data={data.d} site={site} /> : T >= M.survey && T < SELECT ? <SurveyHud data={data.d} site={site} /> : T >= M.station && T < M.ride ? <StationHud site={site} /> : T < M.title ? <ApproachHud data={data.town} net={data.net} site={site} /> : T >= M.title && T < M.station ? <MissionHud data={data.d} site={site} routes={data.routes} /> : null}
					</FilmClock.Provider>
				) : null}
				{hud && data && mode === undefined ? <Log /> : null}
				{hud && data ? <Subtitles lines={NARRATION} len={timing} end={M.card - 0.1} speaker="Claude" /> : null}
				</div></Tube> : null}
				{data && T >= M.card ? <Freeze frame={card * FPS}><EndCard credits={CREDITS} logos={entry === 'noise' ? settled(since) : undefined} /></Freeze> : null}
				{ending === 'noise' || entry === 'noise' ? <canvas ref={lost} width={WIDTH} height={HEIGHT} style={{position: 'absolute', left: 0, top: 0}} /> : null}
			</Torn>
		</AbsoluteFill>
	);
};
