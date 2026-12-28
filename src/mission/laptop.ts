/**
 * The laptop of the person found: a flat base with keys and a touchpad, a hinge, a thin lid leaning back with a 16:10 screen, all corners round.
 * Its edges are drawn on its own faces and not as lines of the room: those are pulled 6 cm towards the camera and would show the far edges of a thing this small.
 */
import * as THREE from 'three';
import {common} from '../scene/shaders.ts';
import {P} from '../search/room.ts';
import {PACE} from './timeline.ts';

/** Metres. The hinge is at the far side from him, on the high table (top at 1.01). */
const U = 9.3, HINGE = 9.158, TABLE = 1.01, HW = 0.157, DEPTH = 0.222, BASE = 0.011, FOOT = 0.002, LID = 0.212, THICK = 0.0045, LEAN = (19 * Math.PI) / 180, ROUND = 0.0095;
const SW = 0.1505, SH = 0.094, UP = 0.0028; // half size of the screen and how far it sits above the middle of the lid
const c = Math.cos(LEAN), s = Math.sin(LEAN), DECK = TABLE + FOOT + BASE, FOLD = DECK + 0.002;
/** x to his right, y up the lid from its middle, z out of the screen. He looks south, so his right is west. */
const lid = (x: number, y: number, z = 0) => { const h = y + LID / 2; return P(U - x, FOLD + h * c + z * s, HINGE + h * s - z * c); };
/** x to his right, y towards the hinge from the middle of the base, z height above the table. */
const base = (x: number, y: number, z: number) => P(U - x, TABLE + z, HINGE - DEPTH / 2 + y);
/** The page on the screen in its own pixels, and where the mark of Claude at work stands on it: that is where the camera goes in. */
const PW = 900, PH = 562.5, MARK = [302, 418], TOP = 281, ROW = 34, END = 388;
const AIM = [(MARK[0] / PW * 2 - 1) * SW, UP + (1 - MARK[1] / PH * 2) * SH];
export const SCREEN = lid(AIM[0], AIM[1]);
/** The point `d` metres in front of it. */
export const before = (d: number) => lid(AIM[0], AIM[1], d);

/** Its background in dark mode. */
const BG = [31, 30, 29];
const vert = 'attribute vec2 aM; attribute vec4 aH; varying vec2 vM; varying vec4 vH; varying vec3 vP; void main(){ vM = aM; vH = aH; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }';
/** aM: metres on the face; aH: half size, radius, kind (0 deck, 1 lid with the screen, 2 plain face, 3 rim). Close up the screen falls apart into its red, green and blue dots. */
const frag = common + /* glsl */ `
uniform sampler2D tScreen, tDeck; uniform float uLines; varying vec2 vM; varying vec4 vH; varying vec3 vP;
vec3 shown(vec2 uv){
  vec2 n = vec2(960.0,600.0), g = uv*n, c = (floor(g)+0.5)/n; float px = max(fwidth(g.x), fwidth(g.y));
  float close = 1.0-smoothstep(0.06, 0.22, px);
  vec3 t = pow(mix(texture2D(tScreen, uv).rgb, texture2D(tScreen, c).rgb, close), vec3(2.2));
  float y = (1.0-uv.y)*${PH}; if(y>uLines && y<${END}.0 && uv.x>0.25) t = pow(vec3(${BG.map((v) => (v / 255).toFixed(4)).join(',')}), vec3(2.2));      // the answers come one by one
  vec2 q = fract(g); vec3 rgb = vec3(0.0);
  for(int i=0;i<3;i++){ float x = (q.x-(float(i)+0.5)/3.0)*3.0; float a = smoothstep(0.52,0.36,abs(x))*smoothstep(0.50,0.42,abs(q.y-0.5)); if(i==0) rgb.r=a; else if(i==1) rgb.g=a; else rgb.b=a; }
  return mix(t, t*(0.25+rgb*2.1), close)*0.95 + vec3(0.004,0.006,0.010);
}
void main(){
  vec3 edge = LINE*0.42, col = vec3(0.0065,0.0088,0.0128);
  if(vH.w>2.5) col = vec3(0.020,0.027,0.039);
  else {
    vec2 q = abs(vM)-vH.xy+vH.z; float sd = length(max(q,0.0))+min(max(q.x,q.y),0.0)-vH.z; if(sd>0.0) discard;
    float px = max(fwidth(vM.x), fwidth(vM.y)), rim = 1.0-smoothstep(px*0.9, px*1.9, -sd);
    vec2 uv = (vM-vec2(0.0,${UP}))/vec2(${SW},${SH})*0.5+0.5;
    if(vH.w<0.5){
      vec2 d = vM/vH.xy*0.5+0.5; float lit = exp(-(1.0-d.y)*2.6)*(1.0-0.5*abs(d.x-0.5));
      col += pow(texture2D(tDeck, d).rgb, vec3(2.2))*(0.7+1.5*lit) + vec3(0.010,0.013,0.019)*lit;    // the screen shines on the keys
    } else if(vH.w<1.5){
      col = vec3(0.0022,0.0030,0.0045);
      vec2 m = step(vec2(0.0),uv)*step(uv,vec2(1.0)); if(m.x*m.y>0.5) col = shown(uv);
    }
    col = mix(col, edge, rim);
  }
  gl_FragColor = vec4(col*uGain, 1.0);
}`;

const canvas = (w: number, h: number) => { const e = document.createElement('canvas'); e.width = w; e.height = h; return e; };
const texture = (e: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(e); t.anisotropy = 16; return t; };
/**
 * Claude Code at claude.ai/code in dark mode, joined to the session on this computer by Remote Control. `frames` = length of the film as it is shown.
 * Laid out after the real page: sessions on the left, a laptop beside the title, the request in a bubble, the mark of Claude at work under the answers, the prompt box with the model below.
 */
const screen = (frames: number) => {
	const e = canvas(2048, 1280), g = e.getContext('2d')!, INK = '#f3f1ea', DIM = '#a3a099', FAINT = '#77746d', LINE = '#3b3a37', ORANGE = '#e07a55';
	g.scale(2048 / PW, 1280 / PH); g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';
	const put = (t: string, x: number, y: number, px = 14, col = INK, w = 400, al: CanvasTextAlign = 'left', font = '"Inter"') => { g.font = `${w} ${px}px ${font}, sans-serif`; g.fillStyle = col; g.textAlign = al; g.fillText(t, x, y); return g.measureText(t).width; };
	const box = (x: number, y: number, w: number, h: number, r: number, fill?: string, line?: string) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = 1; g.stroke(); } };
	const draw = (d: string, x: number, y: number, col = DIM, k = 1) => { g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = col; g.lineWidth = 1.3 / k; g.stroke(new Path2D(d)); g.restore(); }; // round the point x, y
	const laptop = 'M-5 -4H5V3H-5ZM-7 5H7', plus = 'M-5 0H5M0 -5V5', down = 'M-4 -2L0 2L4 -2', right = 'M-2 -4L2 0L-2 4', dots = 'M0 -5V-4.9M0 0V0.1M0 5V5.1';
	g.fillStyle = `rgb(${BG})`; g.fillRect(0, 0, PW, PH);
	// sessions
	box(6, 6, 200, PH - 12, 9, '#262523', '#33322f');
	put('Claude Code', 18, 27, 17, INK, 500, 'left', '"Source Serif 4"');
	draw('M-6 -5H6V5H-6ZM-2 -5V5', 170, 27); draw('M3 0A4 4 0 1 1 -5 0A4 4 0 1 1 3 0M2 3L6 7', 191, 26);
	([[plus, 'New session'], ['M-5 1H-1V5H-5ZM1 1H5V5H1ZM0 -6L3 -2H-3Z', 'Artifacts'], ['M-6 -3H6V5H-6ZM-2 -3V-5H2V-3M-6 1H6', 'Customize'], [down, 'More']] as const).forEach(([d, t], i) => { draw(d, 25, 63 + i * 25); put(t, 40, 63.5 + i * 25, 13, i === 3 ? DIM : INK); });
	put('Recents', 18, 178, 11.5, FAINT);
	box(12, 191, 188, 27, 6, '#383633');
	['Make a film finding me', 'Scan Shibuya crossing', 'Trace the rail network', 'Walk to the campus'].forEach((t, i) => { const y = 204.5 + i * 28; put(t, 40, y + 0.5, 12.5, i ? DIM : INK, i ? 400 : 500); if (!i) { draw(laptop, 26, y, INK, 0.85); g.fillStyle = '#4fb477'; g.beginPath(); g.arc(32, y + 4.5, 2.6, 0, 7); g.fill(); draw(dots, 191, y, DIM, 0.8); } });
	// title
	draw(laptop, 228, 27, INK); put('Make a film finding me', 243, 27.5, 13.5, INK, 500);
	draw('M-6 -6H6V6H-6ZM-3 -1H3M0 -4V2M-3 4H3', 822, 27); draw('M0 3V-6M-3 -3L0 -6L3 -3M-6 2V6H6V2', 850, 27); draw(dots, 876, 27);
	// request and answers
	g.font = '400 16px "Inter", sans-serif'; const w = g.measureText('Make a film finding me').width + 30;
	box(800 - w, 194, w, 40, 10, '#343330'); put('Make a film finding me', 815 - w, 214.5, 16);
	const row = (i: number, t: string, col: string) => { const y = TOP - ROW / 2 + i * ROW, n = put(t, 290, y, 16, col); if (i === 1 || i === 2) draw(right, 290 + n + 12, y, FAINT); };
	row(0, 'I\u2019ll find you, then film it.', INK); row(1, 'Loaded 26,781 buildings', DIM); row(2, `Rendered ${frames.toLocaleString('en-US')} frames`, DIM); row(3, 'Target found: Building 1, 1F', INK);
	// at work
	g.fillStyle = ORANGE; g.save(); g.translate(MARK[0], MARK[1]);
	for (let i = 0; i < 12; i++) { const l = [14, 12.6, 13.6, 12.2, 14, 13][i % 6]; g.save(); g.rotate((i / 12) * Math.PI * 2 + [0.05, -0.06, 0.03, -0.02][i % 4]); g.beginPath(); g.moveTo(0, -1.1); g.lineTo(l, -1.55); g.lineTo(l + 0.7, 0); g.lineTo(l, 1.55); g.lineTo(0, 1.1); g.fill(); g.restore(); }
	g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); g.restore();
	// prompt box
	box(290, 462, 510, 46, 11, '#2b2a28', '#4a4844'); put('Type / for commands', 305, 485.5, 15, FAINT); draw('M6 -5V1H-5M-2 -2L-5 1L-2 4', 779, 485, FAINT);
	put('Accept edits', 296, 529, 13, DIM); draw(plus, 391, 528.5); draw('M-2 -6H2V1H-2ZM-5 0V1A5 4 0 0 0 5 1V0M0 5V7', 415, 527.5, DIM, 0.85); draw(down, 432, 529, DIM, 0.7);
	g.strokeStyle = LINE; g.lineWidth = 2; g.beginPath(); g.arc(790, 528.5, 5.5, 0, 7); g.stroke(); g.strokeStyle = DIM; g.beginPath(); g.arc(790, 528.5, 5.5, -1.57, 0.6); g.stroke();
	put('High', 774, 529, 14, DIM, 400, 'right'); put('Opus 5.6', 733, 529, 14, INK, 500, 'right');
	return texture(e);
};
/** Keys and touchpad, in millimetres of the base; the hinge is at the top. */
const deck = () => {
	const k = 1884 / (HW * 2000), e = canvas(1884, Math.round(DEPTH * 1000 * k)), g = e.getContext('2d')!;
	const box = (x: number, y: number, w: number, h: number, r: number, fill: string, line: string, lw = 0.45) => { g.beginPath(); g.roundRect(x * k, y * k, w * k, h * k, r * k); g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = lw * k; g.stroke(); };
	g.fillStyle = '#000'; g.fillRect(0, 0, e.width, e.height);
	const x0 = 20, w = HW * 2000 - 2 * x0, gap = 2.6;
	box(x0 - 3, 19, w + 6, 106.5, 3, '#0a0d12', '#2b3442', 0.4);
	let y = 21.5;
	const rows: [number, number[]][] = [[9, Array(14).fill(1)], [15.6, [...Array(13).fill(1), 1.6]], [15.6, [1.6, ...Array(13).fill(1)]], [15.6, [1.9, ...Array(11).fill(1), 1.9]], [15.6, [2.4, ...Array(10).fill(1), 2.4]], [15.6, [1, 1, 1, 1.3, 5.4, 1.3, 1, 1, 1, 1]]];
	for (const [h, keys] of rows) {
		const one = (w - gap * (keys.length - 1)) / keys.reduce((a, b) => a + b, 0); let x = x0;
		for (const n of keys) { box(x, y, n * one, h, 1.6, '#1a2130', '#66758f'); x += n * one + gap; }
		y += h + gap;
	}
	box(HW * 1000 - 62, 133, 124, 78, 4, '#10151e', '#66758f', 0.55);
	return texture(e);
};

/** All of it in one mesh. `add` puts it in the scene; it is shown and hidden with the room (Interior.furnish). */
export class Laptop {
	private lines = {value: PH};
	readonly o: THREE.Mesh;
	constructor(u: Record<string, THREE.IUniform>, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial, add: (o: THREE.Object3D, order: number) => void, frames: number) {
		const pos: number[] = [], m: number[] = [], h: number[] = [];
		const put = (p: THREE.Vector3, x: number, y: number, k: number[]) => { pos.push(p.x, p.y, p.z); m.push(x, y); h.push(...k); };
		const face = (at: (x: number, y: number) => THREE.Vector3, hh: number, kind: number) => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) put(at(i * HW, j * hh), i * HW, j * hh, [HW, hh, ROUND, kind]); };
		const rim = (a: (x: number, y: number) => THREE.Vector3, b: (x: number, y: number) => THREE.Vector3, hh: number) => {
			const q: [number, number][] = [];
			[[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([i, j], n) => { for (let e = 0; e <= 6; e++) { const w = ((n + e / 6) * Math.PI) / 2; q.push([i * (HW - ROUND) + Math.cos(w) * ROUND, j * (hh - ROUND) + Math.sin(w) * ROUND]); } });
			q.forEach((p, i) => { const r = q[(i + 1) % q.length]; for (const [f, t] of [[a, p], [a, r], [b, r], [a, p], [b, r], [b, p]] as const) put(f(t[0], t[1]), 0, 0, [0, 0, 0, 3]); });
		};
		const top = (x: number, y: number) => base(x, y, FOOT + BASE), under = (x: number, y: number) => base(x, y, FOOT), front = (x: number, y: number) => lid(x, y), back = (x: number, y: number) => lid(x, y, -THICK);
		face(top, DEPTH / 2, 0); face(under, DEPTH / 2, 2); rim(top, under, DEPTH / 2);
		face(front, LID / 2, 1); face(back, LID / 2, 2); rim(front, back, LID / 2);
		// the hinge: a round bar between the two
		const R = 0.0038, L = HW * 0.8, bar = (w: number, x: number) => P(U - x, FOLD - 0.001 + Math.sin(w) * R, HINGE - 0.001 + Math.cos(w) * R);
		for (let i = 0; i < 10; i++) { const a = (i / 5) * Math.PI, b = ((i + 1) / 5) * Math.PI; for (const [w, x] of [[a, -L], [a, L], [b, L], [a, -L], [b, L], [b, -L]]) put(bar(w, x), 0, 0, [0, 0, 0, 3]); }
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(m, 2)); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 4));
		const k = mat(vert, frag); k.uniforms = {...u, tScreen: {value: screen(frames)}, tDeck: {value: deck()}, uLines: this.lines};
		this.o = new THREE.Mesh(g, k); this.o.visible = false; add(this.o, 1);
	}
	/** Answers on the screen, 0..3; all of them unless told otherwise. */
	show(n = 3) { this.lines.value = TOP + ROW * n; }
}
export const framesOf = (seconds: number) => Math.floor((seconds * 30) / PACE);
