/**
 * Directing styles of the search film. A look changes how the world is drawn (shader patches), the air,
 * the lens and the HUD colours; route, cuts and sound stay the same. No look = the original picture.
 */
export type LookId = 'neon' | 'haze' | 'lidar' | 'crt' | 'thermal' | 'white';
export type Look = {
	jp: string;
	/** colours as linear light */
	line: string; hot: string; air: string;
	sky?: [number, number, number];
	/** fog density factor */
	fog?: number;
	/** replaces the end of the building / ground / room shaders; `col` is the finished colour */
	city?: string; ground?: string; room?: string;
	lines?: number; gain?: number; bloom?: number;
	/** share of the scene mirrored in the ground */
	gloss?: number;
	/** share of the frame time the shutter is open (0.4 = film) */
	shutter?: number;
	/** hold every picture for n frames */
	hold?: number;
	/** after tone mapping; `col` 0..1, `u` 0..1 on the frame, `c` = u-0.5 */
	grade?: string;
	/** 4x5 colour matrix for the HUD */
	hud?: string;
	/** haze for the wide shot behind the logo, relative to the ride */
	cardFog?: number;
	bars?: boolean; scanlines?: boolean; vignette?: string; thermal?: boolean;
	invertCard?: boolean;
};
const DOTS = /* glsl */ `
vec3 ramp3(float h){ return mix(mix(vec3(0.10,0.06,0.55),vec3(0.03,0.55,0.95),smoothstep(0.0,7.0,h)),vec3(0.95,0.95,0.55),smoothstep(8.0,30.0,h)); }
float cloud(vec2 q, float seed){
  float px = max(max(fwidth(q.x),fwidth(q.y)),1e-4), s = 0.16*exp2(max(0.0,ceil(log2(px*4.2/0.16))));
  vec2 g = q/s, i = floor(g), o = 0.25+0.5*vec2(hash(i*0.71+seed),hash(i*0.53+seed+4.7)); float r = max(0.17,px/s*0.75);
  return (1.0-smoothstep(r*0.6,r*1.25,length(fract(g)-o)))*step(0.28,hash(i*0.37+seed+1.3))*(0.35+0.9*hash(i*0.91+seed+8.1));
}
float beam(vec3 p){ float d = length(p-uCam); return 0.45+1.9*exp(-fract(d/70.0-uTime*1.6)*7.0)*exp(-d/260.0) + 3.2*smoothstep(250.0,700.0,d); }`;

export const LOOKS: Record<LookId, Look> = {
	neon: {
		jp: '光の床', line: '0.10, 0.75, 1.0', hot: '1.0, 0.20, 0.02', air: '0.0004,0.0030,0.0052', sky: [0.0004, 0.003, 0.0052],
		city: 'col = col*0.45 + LINE*wall*0.05*exp(-vP.y/2.2)*f + LINE*wall*(1.0-smoothstep(0.0,max(0.06,fwidth(vP.y)),abs(fract(vP.y/6.8)*6.8-0.5)))*0.16*f*step(1.0,vP.y);',
		ground: 'col = col*0.35;', lines: 2.1, bloom: 1.05, gloss: 0.72,
		grade: 'vec3 st = vec3(0.0); for(int i=-10;i<=10;i++){ float w = 1.0-abs(float(i))/11.0; st += texture2D(tB,u+vec2(float(i)*0.022,0.0)).rgb*w*w; } col += pow(max(st,0.0),vec3(0.7))*vec3(0.05,0.12,0.17)*0.55; col = mix(col, col*col*(3.0-2.0*col), 0.35);',
		hud: '1.4 -0.84 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0',
	},
	haze: {
		jp: '砂塵', line: '1.0, 0.62, 0.30', hot: '0.10, 0.85, 0.95', air: '0.330,0.098,0.016', sky: [0.41, 0.122, 0.02], fog: 7,
		city: 'col = mix(vec3(0.330,0.098,0.016), (col-mix(vec3(0.330,0.098,0.016),vec3(0.0),f))/max(f,0.02)*vec3(1.5,0.8,0.5), f);',
		lines: 0.32, bloom: 0.3, shutter: 0.5,
		grade: 'float lum = dot(col,vec3(0.3,0.55,0.15)); col = mix(vec3(lum)*vec3(1.18,0.86,0.55), col, 0.78); float sun = exp(-dot(c-vec2(0.0,0.06),(c-vec2(0.0,0.06))*vec2(1.0,2.6))*9.0); col += vec3(0.20,0.095,0.02)*sun*lum*1.6; col = col*0.94+vec3(0.030,0.014,0.010); col += (h(floor(gl_FragCoord.xy/1.7)+uSeed*31.0)-0.5)*0.075;',
		hud: '-0.304 1.368 0 0 0  0.748 0.319 0 0 0  0.918 0.067 0 0 0  0 0 0 1 0', bars: true, cardFog: 0.16,
	},
	lidar: {
		jp: '点群', line: '0.20, 0.55, 1.0', hot: '1.0, 0.16, 0.35', air: '0.0003,0.0004,0.0012',
		city: 'vec2 lq = wall>0.5 ? vec2(vI.x,vP.y) : vP.xz; float ld = cloud(lq, floor(n.x*7.0)); col = ramp3(vP.y)*ld*beam(vP)*0.62*(0.12+0.88*f) + col*0.10 + scanLight(vP,wall)*(0.15+ld*1.3);',
		ground: 'vec2 lr = vP.xz-uCam.xz; float ll = length(lr); vec2 lq = vec2(atan(lr.y,lr.x)*46.0, log(max(ll,0.2))*15.0); float ld = cloud(lq*0.55,2.0)*(1.0-smoothstep(0.25,0.5,abs(fract(lq.y)-0.5))); col = mix(vec3(0.05,0.09,0.55),vec3(0.03,0.5,0.75),exp(-ll/40.0))*(ld*1.5)*beam(vP)*exp(-ll/150.0) + vec3(0.02,0.07,0.16)*smoothstep(250.0,700.0,ll)*0.12 + scanLight(vP,0.0)*(0.12+ld);',
		room: 'float ld = cloud(vec2(vP.x+vP.z*0.77, vP.y+vP.z*0.31+vP.x*0.23)*2.4, 1.0); col = col*0.35 + ramp3(vP.y*9.0+2.0)*ld*0.42 + scanLight(vP,0.5)*ld*0.5;',
		lines: 0.10, bloom: 0.8, hud: '1.06 -0.12 0 0 0  -0.328 1.313 0 0 0  -0.057 1.166 0 0 0  0 0 0 1 0',
	},
	crt: {
		jp: 'ブラウン管', line: '0.62, 0.78, 1.0', hot: '0.9, 0.9, 0.9', air: '0.0,0.0,0.0',
		city: 'col = scanLight(vP,wall)*0.5;', room: 'col *= 0.25;',
		ground: 'vec2 gw = fwidth(vP.xz/5.0); vec2 ga = 1.0-smoothstep(gw*0.7,gw*1.8,abs(fract(vP.xz/5.0-0.5)-0.5)); col = LINE*max(ga.x*(1.0-smoothstep(0.15,0.5,gw.x)),ga.y*(1.0-smoothstep(0.15,0.5,gw.y)))*0.22*fogOf(vP) + scanLight(vP,0.0)*0.45;',
		lines: 2.4, bloom: 1.0, shutter: 0.95,
		grade: 'float lum = dot(col,vec3(0.34,0.5,0.16)); float row = 0.5+0.5*cos(gl_FragCoord.y*2.0944); lum = pow(lum,0.9)*(0.70+0.42*row)*(1.0-0.10*exp(-abs(fract(u.y+uSeed*0.13)-0.5)*20.0)); col = mix(vec3(0.05,0.95,0.32)*lum*1.15, vec3(0.75,1.0,0.8)*lum, smoothstep(0.62,1.0,lum)) + vec3(0.003,0.022,0.010);',
		hud: `0.08 0.14 0.04 0 0  0.36 0.62 0.2 0 0  0.14 0.24 0.08 0 0  0 0 0 1 0`, scanlines: true, vignette: 'radial-gradient(ellipse 78% 82% at 50% 50%, rgba(0,0,0,0) 62%, rgba(0,8,3,0.62) 92%, rgba(0,4,2,0.95) 108%)',
	},
	thermal: {
		jp: '熱感知', line: '0.62, 0.78, 1.0', hot: '1.0, 0.30, 0.05', air: '0.010,0.010,0.010', sky: [0.0035, 0.0035, 0.0035],
		city: 'float th = hash(vec2(vI.w*91.0,3.0)); col = col*vec3(3.2) + vec3(0.016+0.034*th)*(0.5+0.5*exp(-vP.y/5.0))*mix(0.4,1.0,f);',
		ground: 'col = col*1.4 + vec3(0.020)*(0.6+0.5*hash(floor(vP.xz/3.0)))*fogOf(vP);', room: 'col = col*1.6 + vec3(0.012);',
		lines: 0.22, bloom: 0.75, hold: 2,
		grade: 'float lum = clamp(dot(col,vec3(0.36,0.46,0.18))*1.18+(h(floor(gl_FragCoord.xy/3.0)+uSeed*9.0)-0.5)*0.055,0.0,1.0); vec3 k1 = mix(vec3(0.015,0.01,0.09),vec3(0.30,0.03,0.52),smoothstep(0.0,0.26,lum)); k1 = mix(k1,vec3(0.86,0.15,0.30),smoothstep(0.22,0.48,lum)); k1 = mix(k1,vec3(1.0,0.60,0.06),smoothstep(0.45,0.70,lum)); col = mix(k1,vec3(1.0,0.98,0.80),smoothstep(0.68,0.95,lum));',
		hud: '0.65 0.35 0.1 0 0  0.65 0.35 0.1 0 0  0.65 0.3 0.05 0 0  0 0 0 1 0', thermal: true,
	},
	white: {
		jp: '白い未来', line: '0.80, 0.80, 0.80', hot: '1.0, 0.235, 0.035', air: '0.0004,0.0005,0.0007',
		city: 'col = (col-scanLight(vP,wall)*mix(0.35,1.0,f))*0.9 + scanLight(vP,wall)*0.8;', lines: 1.0, bloom: 0.22,
		grade: 'float mx = max(col.r,max(col.g,col.b)), mn = min(col.r,min(col.g,col.b)), sat = smoothstep(0.12,0.45,mx-mn)*step(col.b,col.r); float lum = dot(col,vec3(0.3,0.5,0.2)); vec3 pap = mix(vec3(0.955,0.965,0.975), vec3(0.09,0.12,0.17), smoothstep(0.02,0.95,lum*1.12)); vec3 acc = mix(pap, vec3(1.0,0.36,0.08), clamp(mx*1.25,0.0,1.0)); col = mix(pap, acc, sat);',
		hud: '0.88 -1.84 0 0 1  -0.327 -0.654 0 0 1  -0.892 -0.059 0 0 1  0 0 0 1 0', invertCard: true,
	},
};

/** Applies a look to any world shader. */
export const patchFrag = (f: string, k?: Look) => {
	if (!k) return f;
	let s = f.replace('const vec3 LINE = vec3(0.62, 0.78, 1.0);', `const vec3 LINE = vec3(${k.line});`).replace('const vec3 HOT = vec3(1.0, 0.235, 0.035);', `const vec3 HOT = vec3(${k.hot});`)
		.replaceAll('vec3(0.0011,0.0017,0.0028)', `vec3(${k.air})`);
	if (k.fog) s = s.replace('pow(d*uFog, 1.35)', `pow(d*uFog*${k.fog.toFixed(1)}, 1.0)`);
	const isCity = s.includes('float fl = 3.4'), isRoom = s.includes('uniform float uRoom'), isGround = !isCity && !isRoom && /survey grid|float dash = step\(0\.5/.test(s);
	const add = isCity ? k.city : isRoom ? k.room : isGround ? k.ground : undefined;
	if (!add) return s;
	const at = s.lastIndexOf('gl_FragColor');
	const end = isGround && k.gloss ? s.slice(at).replace(/, ?1\.0\);/, `, ${k.gloss.toFixed(2)});`) : s.slice(at); // alpha = how much of the mirrored town stays
	s = s.slice(0, at) + add + '\n  ' + end;
	return k === LOOKS.lidar ? s.replace('float riseOf(', `${DOTS}\nfloat riseOf(`) : s;
};
export const patchFinal = (f: string, k?: Look) => (!k ? f : f.replace('texture2D(tB,u).rgb*0.55', `texture2D(tB,u).rgb*${(k.bloom ?? 0.55).toFixed(2)}`)
	.replace(/\n {2}float n = h\(gl_FragCoord\.xy\+uSeed\*17\.3\)/, (m) => `\n  ${k.grade ?? ''}${m}`));
