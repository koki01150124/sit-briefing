/** The bend of a picture tube, weak: the middle of each edge stays, the corners come in by one or two per cent. The picture (final pass) and the HUD (Tube.tsx) use the same one. */
export const BEND = [0.016, 0.022] as const;
/** Where a point of the screen looks in the flat picture; both -1..1 from the centre. */
export const bend = (x: number, y: number): [number, number] => [x * (1 + BEND[0] * y * y), y * (1 + BEND[1] * x * x)];
/** Final pass with the bend in it, dark outside the picture. */
export const patchTube = (f: string) => {
	const put = (s: string, a: string, b: string) => { if (s.split(a).length !== 2) throw new Error(`final pass: "${a}"`); return s.replace(a, b); };
	const s = put(f, 'vec2 u = vUv; vec2 c = u-0.5;', `vec2 tube = vUv*2.0-1.0; tube *= 1.0+vec2(${BEND[0].toFixed(4)},${BEND[1].toFixed(4)})*tube.yx*tube.yx; vec2 u = tube*0.5+0.5; vec2 c = u-0.5;`);
	return put(s, 'gl_FragColor = vec4(col*uFade,1.0);', 'vec2 rim = (1.0-abs(tube))*vec2(960.0,540.0); col *= smoothstep(-0.5,2.5,min(rim.x,rim.y));\n  gl_FragColor = vec4(col*uFade,1.0);');
};
