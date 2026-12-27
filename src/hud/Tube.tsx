/**
 * The HUD on the same picture tube as the scene: bent with it, and moved pixel by pixel, so that lines and letters get small steps.
 * Nothing is missing from the letters; only a few rows sit one pixel to the side.
 */
import {type ReactNode, useEffect, useState} from 'react';
import {cancelRender, continueRender, delayRender} from 'remotion';
import {mulberry} from '../scene/city.ts';
import {HEIGHT, WIDTH} from '../timeline.ts';
import {HudLook} from './Hud.tsx';
import {bend} from './crt.ts';

const SMALL = 0.74, REACH = 64;
let made: string | undefined;
/** Red and green = how far to the side and down each pixel is fetched. */
const map = () => {
	if (made) return made;
	const c = document.createElement('canvas'); c.width = WIDTH; c.height = HEIGHT;
	const g = c.getContext('2d')!, d = g.createImageData(WIDTH, HEIGHT), rnd = mulberry(77), row: number[] = [];
	while (row.length < HEIGHT) { const n = 4 + Math.floor(rnd() * 14), off = rnd() < 0.09 ? (rnd() < 0.5 ? -1 : 1) : 0; for (let i = 0; i < n; i++) row.push(off); }
	const code = (v: number) => Math.round((v / REACH + 0.5) * 255);
	for (let j = 0, k = 0; j < HEIGHT; j++) for (let i = 0; i < WIDTH; i++, k += 4) {
		const x = (2 * i + 1) / WIDTH - 1, y = (2 * j + 1) / HEIGHT - 1, [u, v] = bend(x, y);
		d.data[k] = code(((u - x) * WIDTH) / 2 + row[j]); d.data[k + 1] = code(((v - y) * HEIGHT) / 2); d.data[k + 3] = 255;
	}
	g.putImageData(d, 0, 0); return (made = c.toDataURL('image/png'));
};
export const Tube = ({children}: {children: ReactNode}) => {
	const [wait] = useState(() => delayRender('tube')), [url, setUrl] = useState<string>(), box = {x: 0, y: 0, width: WIDTH, height: HEIGHT};
	useEffect(() => { const u = map(), i = new Image(); i.src = u; i.decode().then(() => setUrl(u)).catch(cancelRender); }, []);
	useEffect(() => { if (url) requestAnimationFrame(() => requestAnimationFrame(() => continueRender(wait))); }, [url, wait]);
	return (
		<HudLook.Provider value={{small: SMALL, shade: 0.55}}>
			<svg width={0} height={0} style={{position: 'absolute'}}>
				<filter id="tube" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" {...box} colorInterpolationFilters="sRGB">
					{url ? <feImage href={url} {...box} preserveAspectRatio="none" result="map" /> : null}
					{url ? <feDisplacementMap in="SourceGraphic" in2="map" scale={REACH} xChannelSelector="R" yChannelSelector="G" {...box} /> : null}
				</filter>
			</svg>
			<div style={{position: 'absolute', inset: 0, filter: url ? 'url(#tube)' : undefined}}>{children}</div>
			{/* the lines of the tube run over the letters as well */}
			<div style={{position: 'absolute', inset: 0, background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.13) 0 1px, rgba(0,0,0,0) 1px 3px)'}} />
		</HudLook.Provider>
	);
};
