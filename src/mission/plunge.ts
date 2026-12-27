/** The end: over the shoulder of the person found, into the screen of the laptop, down to its pixels. The logo card follows. */
import * as THREE from 'three';
import type {Pose} from '../scene/camera.ts';
import {common} from '../scene/shaders.ts';
import {P} from '../search/room.ts';
import {lerp, ramp, smooth} from '../timeline.ts';
import {M} from './timeline.ts';

/** The laptop stands at u 9.3, v 9.13 (see room.ts); its screen looks north, to the person. */
const U = 9.3, FACE = 9.117, Y = 1.115, HW = 0.166, HH = 0.081;
export const SCREEN = P(U, Y, FACE);
const curve = new THREE.CatmullRomCurve3([[8.5, 1.86, 6.5], [8.78, 1.66, 7.6], [8.96, 1.48, 8.38], [9.14, 1.28, 8.72], [9.27, 1.15, 8.92], [U, Y, 9.02], [U, Y, FACE]].map(([u, y, v]) => P(u, y, v)), false, 'centripetal');
curve.arcLengthDivisions = 800;
const LEN = curve.getLength(), NEAR = 0.004;
/** Way left to the glass: shrinks by the same factor in equal times, so the picture keeps growing evenly. */
export const left = (T: number) => { const k = ramp(T, M.end, M.card); return LEN * (NEAR / LEN) ** (0.12 * k + 0.88 * k ** 2.1); };
export const plungePose = (T: number): Pose => {
	const d = left(T), pos = curve.getPointAt(1 - d / LEN), straight = smooth(ramp(d, 0.3, 0.08)), south = P(U, Y, FACE + 1).sub(SCREEN);
	const dir = SCREEN.clone().sub(pos).normalize().lerp(south, d < 0.08 ? 1 : straight).normalize();
	return {pos, target: pos.clone().addScaledVector(dir, 10), fov: lerp(46, 64, smooth(ramp(T, M.end + 0.8, M.card))), roll: -4 * (1 - smooth(ramp(T, M.end, M.card - 0.6)))};
};
export const plungeRush = (T: number) => 0.5 * ramp(T, M.card - 0.9, M.card - 0.15);
/** Light floods the picture just before the cut to black. */
export const plungeFade = (T: number) => 1 + 0.7 * ramp(T, M.card - 0.3, M.card - 0.03) ** 2;

const vert = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }';
/** The picture on the screen, line by line; close up it falls apart into its red, green and blue dots. */
const frag = common + /* glsl */ `
uniform sampler2D tScreen; uniform float uLines; varying vec2 vU;
void main(){
  vec2 n = vec2(384.0,188.0), g = vU*n, c = (floor(g)+0.5)/n; float px = max(fwidth(g.x), fwidth(g.y));
  float close = 1.0-smoothstep(0.06, 0.22, px);
  vec3 t = pow(mix(texture2D(tScreen, vU).rgb, texture2D(tScreen, c).rgb, close), vec3(2.2));
  t *= mix(1.0, step(1.0-vU.y, uLines), step(vU.y, 0.40));      // the answers below the prompt come one by one
  vec2 q = fract(g); vec3 rgb = vec3(0.0);
  for(int i=0;i<3;i++){ float x = (q.x-(float(i)+0.5)/3.0)*3.0; float a = smoothstep(0.52,0.36,abs(x))*smoothstep(0.50,0.42,abs(q.y-0.5)); if(i==0) rgb.r=a; else if(i==1) rgb.g=a; else rgb.b=a; }
  vec3 col = mix(t, t*(0.25+rgb*2.1), close) + vec3(0.004,0.006,0.010);
  gl_FragColor = vec4(col*0.95*uGain, 1.0);
}`;
const draw = () => {
	const c = document.createElement('canvas'); c.width = 2048; c.height = 1000;
	const g = c.getContext('2d')!, jp = '"IBM Plex Mono", "IBM Plex Sans JP", monospace', put = (t: string, x: number, y: number, px: number, col: string, al: CanvasTextAlign = 'left') => { g.font = `500 ${px}px ${jp}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y); };
	g.fillStyle = '#0a0d13'; g.fillRect(0, 0, 2048, 1000);
	g.strokeStyle = '#ff6a2a'; g.lineWidth = 5; g.strokeRect(70, 70, 1908, 230);
	put('CLAUDE CODE', 130, 145, 74, '#ff7a3c'); put('~/SIT-BRIEFING', 130, 235, 48, '#8fa0ba');
	// the cursor sits in the middle of the screen: that is where the camera goes in
	put('> MAKE A FILM FINDING ME', 970, 500, 62, '#eef4fd', 'right'); g.fillStyle = '#ff6a2a'; g.fillRect(990, 440, 68, 120);
	['LOADED 26,781 BUILDINGS / PLATEAU, OPENSTREETMAP', `RENDERED ${(M.total * 30).toLocaleString('en-US')} FRAMES / THREE.JS`, 'TARGET FOUND / BUILDING 1, 1F'].forEach((t, i) => { put('●', 100, 670 + i * 105, 40, '#ff7a3c'); put(t, 170, 670 + i * 105, 54, '#c4d2e8'); });
	const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
};
export class Laptop {
	private o: THREE.Mesh; private lines = {value: 0};
	constructor(u: Record<string, THREE.IUniform>, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial, add: (o: THREE.Object3D, order: number) => void) {
		const g = new THREE.BufferGeometry(), v = (i: number, j: number) => P(U - i * HW, Y + j * HH, FACE).toArray(); // the reader's right is west
		g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([v(-1, -1), v(1, -1), v(1, 1), v(-1, -1), v(1, 1), v(-1, 1)].flat()), 3));
		g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2));
		const m = mat(vert, frag); m.uniforms = {...u, tScreen: {value: draw()}, uLines: this.lines};
		this.o = new THREE.Mesh(g, m); this.o.visible = false; add(this.o, 1);
	}
	show(T: number | null) { this.o.visible = T !== null; if (T !== null) this.lines.value = 0.6 + 0.105 * Math.floor(ramp(T, M.end + 0.3, M.end + 1.2) * 3.999) + 0.02; }
}
