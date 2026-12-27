/**
 * The face on the comm line. Two steps, as in a halftone picture with depth:
 *  1. the head is drawn from the front, light in one channel and depth in another;
 *  2. an even grid of dots reads that picture and stands in space, so the camera can go round it.
 */
import * as THREE from 'three';

export type Mood = Record<string, number>;
export type CommState = {
	t: number; frame: number;
	/** camera round the face, degrees; distance factor */
	yaw: number; pitch: number; zoom: number;
	/** sideways place of the face on the picture, -1..1 */
	shift: number;
	mood: Mood;
	/** share of the dots that has arrived, 0..1; progress of the scan that brings them, 0..1 */
	keep: number; scan: number;
	/** strength of the transmission fault, 0..1, and frames since it began */
	fault: number; age: number; seed: number;
	/** loudness of the voice, 0..1 */
	voice: number;
	glow: number;
};
const BOX = {x: 12.4, y0: -17.5, y1: 13};

const headVert = /* glsl */ `
precision highp float; attribute vec4 aA; attribute float aHollow; uniform vec4 uEyeL, uEyeR; uniform vec2 uGaze; uniform vec4 uBox;
#include <morphtarget_pars_vertex>
varying vec4 vA; varying vec3 vN, vP; varying float vH; varying vec3 vE;
mat3 turn(vec2 g){ float a=g.x,b=g.y; return mat3(cos(a),0.0,-sin(a),0.0,1.0,0.0,sin(a),0.0,cos(a))*mat3(1.0,0.0,0.0,0.0,cos(b),-sin(b),0.0,sin(b),cos(b)); }
void main(){
  #include <begin_vertex>
  vec3 objectNormal = normal;
  #include <morphinstance_vertex>
  #include <morphtarget_vertex>
  vec3 p = transformed; vA = aA; vH = aHollow; vE = vec3(0.0,0.0,1.0); vN = normal;
  if(aA.x>2.5){ vec4 e = aA.x<3.5 ? uEyeL : uEyeR; vE = (position-e.xyz)/e.w; p = e.xyz+turn(uGaze)*(position-e.xyz); }
  vP = p;
  gl_Position = vec4(p.x/uBox.x, (p.y-uBox.y)/(uBox.z-uBox.y)*2.0-1.0, -(p.z+8.0)/14.0, 1.0);
}`;
const headFrag = /* glsl */ `
precision highp float; varying vec4 vA; varying vec3 vN, vP, vE; varying float vH;
float h1(float x){ return fract(sin(x*127.1)*43758.5); }
float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(h1(i),h1(i+1.0),f); }
void main(){
  vec3 n = normalize(cross(dFdx(vP),dFdy(vP))); if(n.z<0.0) n = -n; n = normalize(mix(n, normalize(vN), 0.75));
  vec3 key = normalize(vec3(-0.62,0.52,0.60)), fill = normalize(vec3(0.75,0.05,0.55)), top = normalize(vec3(0.1,1.0,-0.1));
  float d = max(dot(n,key),0.0), l = 0.055 + 0.82*pow(d,1.25) + 0.14*max(dot(n,fill),0.0) + 0.10*max(dot(n,top),0.0);
  vec3 hv = normalize(key+vec3(0.0,0.0,1.0)); float spec = pow(max(dot(n,hv),0.0),26.0);
  float a = 0.86;
  if(vA.x<0.5){
    l *= 1.0-clamp(vH*9.0,0.0,0.75);
    float strand = n1(vP.x*5.5+vP.y*0.6+n1(vP.z*1.3)*1.5)*0.6+n1(vP.x*17.0+vP.z*2.0)*0.4;
    a = mix(a, 0.42, vA.y); a = mix(a, 0.16, vA.z*0.92); a = mix(a, 0.10+0.62*strand*strand, vA.w);
    l = l*a + spec*0.22*(1.0-vA.w)*(1.0-vA.z) + spec*0.2*vA.y + pow(max(dot(n,normalize(vec3(-0.35,0.9,0.4))),0.0),7.0)*strand*0.4*vA.w;
  } else if(vA.x<1.5) l *= 0.05;
  else if(vA.x<2.5) l *= 0.62;
  else {
    float r = length(vE.xy), front = step(0.0,vE.z), iris = (1.0-smoothstep(0.42,0.47,r))*front, pupil = (1.0-smoothstep(0.17,0.21,r))*front;
    l = (0.10+0.55*d); l = mix(l, 0.20*smoothstep(0.15,0.42,r)*(0.7+0.6*d), iris); l = mix(l, 0.015, pupil);
    l += 1.1*(1.0-smoothstep(0.05,0.11,length(vP.xy-(vP.xy-vE.xy)-vec2(-0.20,0.22))))*front;   // catch light
  }
  gl_FragColor = vec4(l, vP.z, 1.0, 1.0);
}`;
const dotVert = (COLS: number, ROWS: number) => /* glsl */ `
precision highp float; attribute vec2 aG; uniform sampler2D tH; uniform vec4 uBox; uniform mat4 uCam; uniform vec2 uRes; uniform vec3 uPass; uniform float uT,uKeep,uScan,uFault,uAge,uSeed,uVoice,uGlow,uCell,uShift,uBack; uniform vec3 uEye; varying vec3 vC;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 px = 1.0/vec2(${COLS}.0,${ROWS}.0); vec4 s = texture2D(tH,aG); vec2 e = px*0.27;
  float lum = (texture2D(tH,aG+e).r+texture2D(tH,aG-e).r+texture2D(tH,aG+vec2(e.x,-e.y)).r+texture2D(tH,aG+vec2(-e.x,e.y)).r)*0.25;
  if(s.b<0.5){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  float edge = 1.0-min(min(texture2D(tH,aG+vec2(px.x*1.5,0.0)).b,texture2D(tH,aG-vec2(px.x*1.5,0.0)).b),texture2D(tH,aG+vec2(0.0,px.y*1.5)).b);
  vec3 p = vec3((aG.x*2.0-1.0)*uBox.x, mix(uBox.y,uBox.z,aG.y), s.g); float r0 = h(aG*913.0);
  // transmission fault: a few bands of rows slip sideways and spring out of the face
  float band = floor(aG.y*34.0), hit = step(0.72,h(vec2(band,uSeed)))*uFault, spring = exp(-uAge/4.0)*cos(6.2832*uAge/7.0);
  p.z += hit*spring*(2.0+2.2*h(vec2(band,uSeed+3.0)))*(h(vec2(band,uSeed+9.0))<0.5?-1.0:1.0); p.x += hit*exp(-uAge/5.0)*(h(vec2(band,uSeed+5.0))-0.5)*5.0;
  p.z += uVoice*0.10*sin(aG.y*70.0-uT*38.0);
  // arrival: the scan runs down the face and sets the dots; before it they hang in the air behind
  float arrive = smoothstep(0.0,0.10,(1.0-aG.y)*-1.0+uScan*1.15), away = 1.0-arrive;
  float gone = step(uKeep, r0*0.999), far = (r0*0.6+0.4);
  vec3 drift = (vec3(h(aG*37.0),h(aG*53.0),h(aG*71.0))-0.5)*vec3(26.0,20.0,30.0);
  float loose = max(away, gone*(1.0-uKeep)); p = mix(p, p+drift*vec3(0.55,0.5,1.0)-vec3(0.0,0.0,6.0), loose*far);
  float line = exp(-abs((1.0-aG.y)-uScan*1.15+0.02)*55.0)*step(0.001,uScan)*step(uScan,0.999);
  float show = mix(1.0, step(0.80,h(aG*19.0))*0.5, clamp(loose*1.4,0.0,1.0))*(1.0-smoothstep(0.86,1.0,loose)*step(uKeep,0.02));
  float neck = smoothstep(uBox.y+0.3,uBox.y+5.5,p.y+sin(aG.x*40.0)*0.5);
  vec4 c = uCam*vec4(p,1.0); float cell = uCell/c.w;
  c.x += uShift*c.w + (uPass.x-uPass.z)*(0.0012+0.010*hit*exp(-uAge/5.0))*c.w;
  // dots crowd together where the skin turns away from the camera; they get darker there
  float zx = (texture2D(tH,aG+vec2(px.x,0.0)).g-texture2D(tH,aG-vec2(px.x,0.0)).g)/(4.0*uBox.x*px.x), zy = (texture2D(tH,aG+vec2(0.0,px.y)).g-texture2D(tH,aG-vec2(0.0,px.y)).g)/(2.0*(uBox.z-uBox.y)*px.y);
  float face = clamp(dot(normalize(vec3(-zx,-zy,1.0)),normalize(uEye-p)),0.0,1.0); face = smoothstep(0.02,0.75,face);
  vec3 cool = vec3(0.86,0.93,1.0), hot = vec3(1.0,0.42,0.10);
  float v = 1.12*(1.0-exp(-pow(max(lum,0.0),0.95)*2.1))*(0.12+0.88*face)*(0.9+0.1*h(aG*7.0+uT))*neck*show;
  vec3 col = cool*v; col = mix(col, hot*(0.35+v), clamp(line+loose*0.9,0.0,1.0)); col += hot*edge*uGlow*neck*(0.5+0.5*h(aG*311.0+floor(uT*12.0)))*0.9 + hot*line*1.2;
  vC = col*uPass; gl_PointSize = max(1.0,cell*(uBack>0.5?1.8:0.76)); gl_Position = c; if(uBack>0.5){ gl_Position.z += 0.006*c.w; if(loose>0.3) gl_Position = vec4(2.0,2.0,2.0,1.0); }
}`;
const dotFrag = `precision highp float; varying vec3 vC; void main(){ gl_FragColor = vec4(vC,1.0); }`;
/** A field of cubes drawn with dots, far behind the face; the scan lights them after it has passed the head. */
const cubeVert = /* glsl */ `
precision highp float; attribute float aR; uniform mat4 uCam; uniform float uT,uWave,uPx,uShift,uKeep; varying vec3 vC;
void main(){ vec4 c = uCam*vec4(position,1.0); c.x += uShift*0.6*c.w; float w = exp(-abs(position.z+uWave)*0.09); vC = (vec3(0.30,0.40,0.56)*0.20*(0.5+aR)+vec3(1.0,0.42,0.10)*w*1.1)*uKeep; gl_PointSize = uPx*(1.3+1.2*w); gl_Position = c; }`;

export class FaceRenderer {
	private r: THREE.WebGLRenderer; private pic: THREE.WebGLRenderTarget; private flat = new THREE.Scene(); private space = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(24, 1, 20, 900);
	private head: THREE.Mesh; private dots: THREE.ShaderMaterial; private cubes: THREE.ShaderMaterial; private hm: THREE.ShaderMaterial; private names: string[];
	constructor(canvas: HTMLCanvasElement, bin: ArrayBuffer, private W: number, private H: number, private ss = 2, private cols = 190) {
		const COLS = cols, ROWS = Math.round(cols * 1.242);
		const info = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 0, 1024))) as {n: number; tri: number; shapes: string[]; peak: number; eye: number[][]}, {n} = info; let o = 1024;
		const f = (k: number) => { const a = new Float32Array(bin.slice(o, o + n * k * 4)); o += n * k * 4; return a; };
		const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f(3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(f(4), 4)); g.setAttribute('aHollow', new THREE.BufferAttribute(f(1), 1));
		g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin.slice(o, o + info.tri * 4)), 1)); o += info.tri * 4; g.computeVertexNormals();
		g.morphTargetsRelative = true; g.morphAttributes.position = info.shapes.map(() => { const a = new Int16Array(bin.slice(o, o + n * 6)); o += n * 6; return new THREE.BufferAttribute(Float32Array.from(a, (x) => (x / 32767) * info.peak), 3); });
		this.names = info.shapes;
		const box = {value: new THREE.Vector4(BOX.x, BOX.y0, BOX.y1, 0)};
		this.r = new THREE.WebGLRenderer({canvas, antialias: false, alpha: true, preserveDrawingBuffer: true}); this.r.setPixelRatio(1); this.r.setSize(W * ss, H * ss, false); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.autoClear = false;
		this.pic = new THREE.WebGLRenderTarget(COLS * 6, ROWS * 6, {type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter});
		this.hm = new THREE.ShaderMaterial({vertexShader: headVert, fragmentShader: headFrag, side: THREE.DoubleSide, uniforms: {uEyeL: {value: new THREE.Vector4(...info.eye[0])}, uEyeR: {value: new THREE.Vector4(...info.eye[1])}, uGaze: {value: new THREE.Vector2()}, uBox: box}});
		this.head = new THREE.Mesh(g, this.hm); this.head.frustumCulled = false; this.head.morphTargetInfluences = info.shapes.map(() => 0); this.flat.add(this.head);
		const q = new Float32Array(COLS * ROWS * 2); for (let i = 0; i < COLS * ROWS; i++) { q[i * 2] = ((i % COLS) + 0.5) / COLS; q[i * 2 + 1] = (Math.floor(i / COLS) + 0.5) / ROWS; }
		const d = new THREE.BufferGeometry(); d.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COLS * ROWS * 3), 3)); d.setAttribute('aG', new THREE.BufferAttribute(q, 2));
		const num = (v = 0) => ({value: v}), cam = {value: new THREE.Matrix4()}, T = num(), shift = num(), keep = num(1), add = {transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending};
		this.dots = new THREE.ShaderMaterial({vertexShader: dotVert(COLS, ROWS), fragmentShader: dotFrag, ...add, depthTest: true, depthWrite: true, uniforms: {tH: {value: this.pic.texture}, uBox: box, uCam: cam, uRes: {value: new THREE.Vector2(W * ss, H * ss)}, uPass: {value: new THREE.Vector3(1, 1, 1)}, uT: T, uKeep: keep, uScan: num(1), uFault: num(), uAge: num(), uSeed: num(), uVoice: num(), uGlow: num(), uCell: num(), uShift: shift, uBack: num(), uEye: {value: null}}});
		this.dots.uniforms.uEye.value = this.cam.position;
		const p = new THREE.Points(d, this.dots); p.frustumCulled = false; this.space.add(p);
		let s = 11; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), cp: number[] = [], cr: number[] = [];
		for (let i = 0; i < 90; i++) { const a = 4 + rnd() * 8, x = (rnd() - 0.5) * 230, y = (rnd() - 0.5) * 120, z = -45 - rnd() * 170, k = rnd(), m = 14; for (let e = 0; e < 12; e++) for (let j = 0; j < m; j++) { const v = [((e & 1) - 0.5) * a, (((e >> 1) & 1) - 0.5) * a], w = (j / m - 0.5) * a, ax = e >> 2; const c = ax === 0 ? [w, v[0], v[1]] : ax === 1 ? [v[0], w, v[1]] : [v[0], v[1], w]; cp.push(x + c[0], y + c[1], z + c[2]); cr.push(k); } }
		const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cp), 3)); cg.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(cr), 1));
		this.cubes = new THREE.ShaderMaterial({vertexShader: cubeVert, fragmentShader: dotFrag, ...add, depthTest: true, uniforms: {uCam: cam, uT: T, uWave: num(-99), uPx: num(ss), uShift: shift, uKeep: keep}});
		const cc = new THREE.Points(cg, this.cubes); cc.frustumCulled = false; cc.renderOrder = -1; this.space.add(cc);
	}
	dispose() { this.pic.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
	render(s: CommState) {
		this.names.forEach((n, i) => { this.head.morphTargetInfluences![i] = s.mood[n] ?? 0; });
		const yaw = (s.yaw * Math.PI) / 180, pitch = (s.pitch * Math.PI) / 180, D = 78 / s.zoom, c = this.cam, u = this.dots.uniforms;
		// the eyes stay on the viewer while the camera goes round
		this.hm.uniforms.uGaze.value.set(yaw * 0.72, -pitch * 0.6);
		c.aspect = this.W / this.H; c.position.set(Math.sin(yaw) * Math.cos(pitch) * D, Math.sin(pitch) * D - 1.6, Math.cos(yaw) * Math.cos(pitch) * D - 2); c.lookAt(0, -1.6, -2); c.updateProjectionMatrix(); c.updateMatrixWorld();
		u.uCam.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
		u.uT.value = s.t; u.uKeep.value = s.keep; u.uScan.value = s.scan; u.uFault.value = s.fault; u.uAge.value = s.age; u.uSeed.value = s.seed; u.uVoice.value = s.voice; u.uGlow.value = s.glow; u.uShift.value = s.shift;
		u.uCell.value = ((2 * BOX.x) / this.cols) * c.projectionMatrix.elements[5] * this.H * this.ss * 0.5;
		this.cubes.uniforms.uWave.value = ((s.t * 0.55) % 1) * 260 - 10;
		this.r.setRenderTarget(this.pic); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(this.flat, c);
		this.r.setRenderTarget(null); this.r.setClearColor(0, 0); this.r.clear();
		const [dots, cubes] = this.space.children;
		// a backing without colour hides the cubes and the far side of the face
		const back = () => { u.uBack.value = 1; this.dots.colorWrite = false; this.r.render(this.space, c); this.dots.colorWrite = true; u.uBack.value = 0; };
		cubes.visible = false; back();
		cubes.visible = true; dots.visible = false; this.r.render(this.space, c); cubes.visible = false; dots.visible = true;
		for (const p of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) { u.uPass.value.set(...p); this.r.clearDepth(); back(); this.r.render(this.space, c); }
		this.r.getContext().finish();
	}
}
