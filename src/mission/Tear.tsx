/** The tear of this frame (tear.ts) as a filter on the finished picture, and the streaks over it. */
import type {ReactNode} from 'react';
import {useCurrentFrame} from 'remotion';
import {HEIGHT, WIDTH} from '../timeline.ts';
import {tearAt} from './tear.ts';

export const Torn = ({on, children}: {on: boolean; children: ReactNode}) => {
	const frame = useCurrentFrame(), q = on ? tearAt(Math.floor(frame + 1e-3)) : null;
	return (
		<>
			<svg width={0} height={0} style={{position: 'absolute'}}>
				{q ? (
					<filter id={`tear${Math.round(frame * 100)}`} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x={0} y={0} width={WIDTH} height={HEIGHT} colorInterpolationFilters="sRGB">
						{q.strips.flatMap(({y, h, dx, fringe}, i) => {
							const box = {x: 0, y, width: WIDTH, height: h};
							return [
								<feFlood key={`f${i}`} {...box} floodColor="#03060b" floodOpacity={0.86} result={`f${i}`} />,
								// red runs ahead, green and blue follow
								<feOffset key={`a${i}`} in="SourceGraphic" {...box} dx={dx + fringe} dy={0} result={`a${i}`} />, <feColorMatrix key={`r${i}`} in={`a${i}`} {...box} values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result={`r${i}`} />,
								<feOffset key={`b${i}`} in="SourceGraphic" {...box} dx={dx - fringe} dy={0} result={`b${i}`} />, <feColorMatrix key={`c${i}`} in={`b${i}`} {...box} values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result={`c${i}`} />,
								<feBlend key={`m${i}`} in={`r${i}`} in2={`c${i}`} mode="screen" {...box} result={`m${i}`} />,
							];
						})}
						<feMerge><feMergeNode in="SourceGraphic" />{q.strips.flatMap((_, i) => [<feMergeNode key={`f${i}`} in={`f${i}`} />, <feMergeNode key={`m${i}`} in={`m${i}`} />])}</feMerge>
					</filter>
				) : null}
			</svg>
			<div style={{position: 'absolute', inset: 0, background: '#000', filter: q ? `url(#tear${Math.round(frame * 100)})` : undefined}}>{children}</div>
			{q?.streaks.map(({x, y, w, h}, i) => <div key={i} style={{position: 'absolute', left: x, top: y, width: w, height: h, background: `linear-gradient(90deg, rgba(0,0,0,0), rgba(205,225,255,0.7) 70%, rgba(0,0,0,0))`, mixBlendMode: 'screen'}} />)}
		</>
	);
};
