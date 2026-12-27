import {Audio} from '@remotion/media';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {loadFonts} from './hud/fonts.ts';
import {EndCard} from './hud/EndCard.tsx';
import {Hud} from './hud/Hud.tsx';
import {Subtitles} from './hud/Subtitles.tsx';
import type {CityData} from './scene/city.ts';
import {CityRenderer} from './scene/renderer.ts';
import {SITES, type SiteId} from './sites/index.ts';
import {HEIGHT, WIDTH} from './timeline.ts';

export type Props = {ssaa: number; subframes: number; hud: boolean; pose?: number[]; site: SiteId};

export const Briefing = ({ssaa, subframes, hud, pose, site: siteId}: Props) => {
	const site = SITES[siteId];
	const frame = useCurrentFrame();
	const canvas = useRef<HTMLCanvasElement>(null);
	const [handle] = useState(() => delayRender('city', {timeoutInMilliseconds: 180000}));
	const [data, setData] = useState<CityData | null>(null);
	const [engine, setEngine] = useState<CityRenderer | null>(null);

	useEffect(() => {
		Promise.all([fetch(staticFile(site.data)).then((r) => r.json()), loadFonts()])
			.then(([d]) => {
				setData(d);
				setEngine(new CityRenderer(canvas.current!, d, WIDTH, HEIGHT, {ssaa, subframes, pose}, site));
			})
			.catch((e) => cancelRender(e));
	}, [ssaa, subframes, pose, site]);

	useLayoutEffect(() => {
		if (!engine) return;
		engine.render(frame);
		continueRender(handle);
	}, [engine, frame, handle]);

	return (
		<AbsoluteFill style={{background: '#000'}}>
			<canvas ref={canvas} width={WIDTH} height={HEIGHT} style={{width: WIDTH, height: HEIGHT}} />
			{hud && data ? <Hud data={data} site={site} /> : null}
			{data && site.narration ? <Subtitles lines={site.narration} /> : null}
			{data && site.outro ? <EndCard credits={site.outro} /> : null}
			<Audio src={staticFile(site.audio)} />
		</AbsoluteFill>
	);
};
