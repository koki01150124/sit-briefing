/**
 * Better picture of the town, in steps that can be compared (prop `quality` of the long film; without it nothing here is used):
 *   B  a key light from the side, light roofs and dark walls, soft shadows, ambient occlusion
 *   C  B + haze that takes the contrast out of the distance, outlines that fade with it
 *   D  C + a material for each building, bloom from what shines and nothing else, film grain
 *   E  D with bare blocks: black faces, thin white edges, no windows, no plant on the roofs, no light and shade
 */
import * as THREE from 'three';
import {common, cityFrag, shadowGlsl} from '../scene/shaders.ts';
import {frameFrag, frameVert, streetFrag} from './shaders.ts';
import {sheetFrag} from './relief.ts';
import {transferGlsl} from './transfer.ts';
import {CENTRE} from './crowd.ts';
import {realGlsl} from './photo.ts';
import {pulseGlsl} from './pulse.ts';
import {M} from '../mission/timeline.ts';

export type Quality = 'A' | 'B' | 'C' | 'D' | 'E';
export const stepOf = (q?: Quality) => (q ? 'ABCDE'.indexOf(q) : 0);
/** From the left and a little from beyond, so that the walls towards the camera lie in the shade. */
export const KEY = new THREE.Vector3(0.30, 0.52, -0.80).normalize();

const swap = (s: string, pairs: [string, string][]) => pairs.reduce((q, [a, b]) => { if (q.split(a).length !== 2) throw new Error(`quality: ${q.split(a).length - 1} x ${a}`); return q.replace(a, () => b); }, s);
const WHITE = 'const vec3 LINE = vec3(0.62, 0.78, 1.0);';
/** In the pass for the bloom (uEmit) everything drawn in the pale colour of the lines goes out; the orange and the lamps stay. */
export const emitting = (f: string) => (f.includes(WHITE) ? f.replace(WHITE, 'uniform float uEmit, uQ;\n#define LINE (vec3(0.62,0.78,1.0)*(1.0-uEmit))') : f);

const light = /* glsl */ `
uniform sampler2D tAO; uniform vec2 uRes; uniform vec3 uSun;
const vec3 KEYC = vec3(0.168,0.196,0.236), SKYC = vec3(0.0066,0.0088,0.0124);
float aoHere(){ return texture2D(tAO, gl_FragCoord.xy/uRes).r; }
float h31(vec3 p){ p = fract(p*0.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
// sixteen taps on a turned spiral: the edge of the shadow is about two metres soft
float softShadow(vec3 p, vec3 n){
  vec4 q = uShadowMat*vec4(p+n*0.7, 1.0); vec3 c = q.xyz/q.w*0.5+0.5; if(c.x<0.01||c.x>0.99||c.y<0.01||c.y>0.99) return 1.0;
  float s = 0.0, a0 = h31(vec3(gl_FragCoord.xy,uTime*30.0))*6.2832;
  for(int i=0;i<16;i++){ float r = sqrt((float(i)+0.5)/16.0)*3.2, a = a0+float(i)*2.39996; s += step(c.z-0.0007, texture2D(uShadow, c.xy+vec2(cos(a),sin(a))*r*uTexel).r); }
  return s/16.0;
}
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(cellHash(i),cellHash(i+vec2(1.0,0.0)),f.x), mix(cellHash(i+vec2(0.0,1.0)),cellHash(i+1.0),f.x), f.y); }
`;
/** The crossing lights what stands round it: screens and signs, cool, strongest at the foot of the walls. */
const square = `
vec3 square(vec3 p, vec3 n){ vec3 d = vec3(${CENTRE[0].toFixed(1)},11.0,${CENTRE[1].toFixed(1)})-p; float r = length(d); return vec3(0.105,0.128,0.160)*(0.25+0.75*max(dot(n,d/r),0.0))/(1.0+r*r/900.0)*smoothstep(${(M.cross - 0.9).toFixed(2)},${(M.cross + 0.2).toFixed(2)},uTime)*step(uTime,${M.rise.toFixed(2)}); }
`;
/** Buildings. vP.y - vLift = height over the foot of the building. */
export const cityQ = common + shadowGlsl + light + square + transferGlsl + /* glsl */ `
uniform float uTown; varying float vLift; varying vec3 vP, vN; varying vec4 vI; varying float vR;
void main(){
  float y = vP.y-vLift, at = reachOf(vP,y); if(at>uPass.x) discard;
  if(at>uPass.y){ // still being sent: only the points of the surface, but what is behind it stays hidden
    float up = step(0.5,abs(vN.y)); vec2 m = up>0.5 ? vP.xz : vec2(vI.w>=0.0 ? vI.x : vP.x+vP.z, y);
    gl_FragColor = vec4((sent(m+vI.w*61.0, at, mix(0.75,1.15,up)) + SKYC*0.12*(1.0-uEmit))*uGain*uTown*mix(0.2,1.0,exp(-max(length(vP-uCam)-300.0,0.0)/900.0)), 1.0); return;
  }
  vec3 n = normalize(vN); float wall = 1.0-step(0.5,n.y), ao = aoHere(), D = step(2.5,uQ);
  float ndl = max(dot(n,uSun),0.0), sh = ndl>0.0 ? softShadow(vP,n) : 0.0;
  float seed = vI.w>=0.0 ? vI.w : h31(vec3(vLift*7.0,vI.z*3.0,1.0)), kind = h31(vec3(seed*911.0,3.0,7.0));
  vec3 alb = vec3(mix(0.92,0.42,wall)); float gloss = 0.0;
  if(D>0.5){
    // each building its own tone, some a little colder, some a little warmer; stains and dust, gone before they alias
    alb *= mix(0.42,1.42,h31(vec3(seed*517.0,1.0,2.0)))*mix(vec3(0.97,1.0,1.04),vec3(1.03,1.0,0.96),h31(vec3(seed*233.0,5.0,2.0)));
    vec2 m = wall>0.5 ? vec2(vI.x,y) : vP.xz; float px = max(length(fwidth(m)),1e-3);
    float big = vn(m*vec2(0.16,wall>0.5?0.05:0.16)+seed*91.0), mid = vn(m*vec2(0.9,wall>0.5?0.22:0.9)+seed*37.0), fine = vn(m*3.1);
    alb *= 1.0+(big-0.5)*0.24+(mid-0.5)*0.26*(1.0-smoothstep(0.4,1.2,px))+(fine-0.5)*0.22*(1.0-smoothstep(0.10,0.35,px));
    gloss = wall*step(0.62,kind)*smoothstep(18.0,45.0,vI.z);
  }
  // the lower on the wall, the less sky there is over the street
  float street = mix(1.0, mix(0.30,1.0,smoothstep(0.0,26.0,y)), wall);
  vec3 col = alb*(KEYC*ndl*sh*mix(1.0,ao,0.40) + SKYC*(0.62+0.38*n.y+0.20*max(-n.x,0.0))*street*ao*ao + square(vP,n)*ao);
  vec3 lamp = vec3(0.0);
  if(wall>0.5 && vI.w>=0.0){
    float fl = 3.4, cw = 2.7; vec2 g = vec2(vI.x/cw,y/fl), fw = fwidth(g), c = floor(g), q = fract(g); float vis = 1.0-smoothstep(0.16,0.5,max(fw.x,fw.y));
    float edge = step(0.6,vI.x)*step(vI.x,vI.y-0.6)*step(y,vI.z-1.0)*step(1.0,y);
    float win = smoothstep(0.14,0.14+fw.x,q.x)*smoothstep(0.86,0.86-fw.x,q.x)*smoothstep(0.26,0.26+fw.y,q.y)*smoothstep(0.80,0.80-fw.y,q.y)*edge;
    float sd = floor(vI.w*997.0+0.5), r = hash(c+vec2(sd,floor(n.x*13.0+0.21)+sd*0.37)), lit = step(1.0-0.09*smoothstep(4.0,14.0,vI.z),r);
    // whole runs of rooms on a floor are lit or dark together, not one window here and there
    if(D>0.5){ float run = hash(vec2(floor((c.x+floor(hash(vec2(c.y,sd))*5.0))/5.0),c.y)+sd*0.71); lit = step(1.0-0.13*smoothstep(4.0,14.0,vI.z)*mix(0.3,1.6,kind),run)*step(0.22,r)+step(0.988,r); lit = min(lit,1.0); }
    col *= 1.0-0.42*win*vis*(D>0.5 ? 0.7+0.6*hash(c+sd*1.3) : 1.0);
    lamp = vis*win*lit*vec3(0.050,0.057,0.066)*(0.4+hash(c*1.7+sd)*0.9)*mix(1.0,2.0,D);
    // glass takes the sky: brighter where it is seen at a flat angle
    if(gloss>0.0){ vec3 v = normalize(vP-uCam), R = reflect(v,n); float fr = 0.10+0.90*pow(1.0-abs(dot(v,n)),4.0); col += gloss*fr*mix(0.35,1.0,win*vis)*SKYC*(0.8+3.4*smoothstep(-0.25,0.5,R.y))*mix(0.4,1.0,ao); }
  }
  if(uQ<1.5){ float f = fogOf(vP); col = mix(vec3(0.0011,0.0017,0.0028),col,f); lamp *= f; }
  gl_FragColor = vec4((col*(1.0-uEmit)+lamp+settle(at))*uGain*uTown,1.0);
}`;
/** E: a black block. It hides what is behind it, and that is all it does. */
export const cityE = common + transferGlsl + pulseGlsl + realGlsl + /* glsl */ `
uniform float uTown; varying float vLift, vJolt, vNum; varying vec3 vP, vN; varying vec4 vI; varying float vR;
void main(){
  float y = vP.y-vLift, at = reachOf(vP,y); if(at>uPass.x) discard; vec3 c = settle(at);
  if(vJolt>0.0 && at<uPass.y){ // the pulse on the black faces: thin pale slices, grain in them
    float s = sliceOf(vNum,y,uTick), u = vI.w>=0.0 ? vI.x : vP.x+vP.z, g = cellHash(floor(vec2(u,y)/max(uPulse.x*0.06,0.02))+uTick*2.7);
    c += vec3(0.62,0.78,1.0)*(1.0-uEmit)*vJolt*step(0.91,s)*(0.012+0.13*step(0.66,g))*(abs(vN.y)>0.5 ? 0.35 : 1.0);
  }
  if(at>uPass.y){ float up = step(0.5,abs(vN.y)); vec2 m = up>0.5 ? vP.xz : vec2(vI.w>=0.0 ? vI.x : vP.x+vP.z, y); c = sent(m+vI.w*61.0, at, mix(0.75,1.15,up))*mix(0.2,1.0,exp(-max(length(vP-uCam)-300.0,0.0)/900.0)); }
  else if(real()>0.5){ // for a moment the photograph: ours makes room for the one that has its own, the others take the picture from above
    if(vI.w>1.5) discard;
    c = seen(above(vP.xz))*(abs(vN.y)>0.5 ? 1.0 : 0.38+0.25*abs(vN.x))*(1.0-uEmit)/uGain;
  }
  c += wave(vP,y,abs(vN.y)>0.5 ? vP.xz : vec2(vI.w>=0.0 ? vI.x : vP.x+vP.z, y))/uGain;
  gl_FragColor = vec4(c*uGain*uTown,1.0);
}`;
/** The land under the town takes light, shadow and occlusion as well, so that the buildings stand on something. */
export const sheetQ = swap(sheetFrag, [
	['uniform float uEvery;', `${shadowGlsl}${light}uniform float uEvery;`],
	['  gl_FragColor = vec4(LINE*', '  vec3 up = vec3(0.0,1.0,0.0); float ao = aoHere(); vec3 ground = (KEYC*0.17*uSun.y*softShadow(vP,up)*mix(1.0,ao,0.5)+SKYC*0.42*ao*ao)*(1.0-uEmit)*step(0.5,uRelief);\n  gl_FragColor = vec4(ground*on*mix(0.12,1.0,fogOf(vP))+0.5*ao*LINE*'],
]);
/** The street on the crossing, where the land is drawn flat. */
export const floorQ = common + shadowGlsl + light + square + /* glsl */ `
uniform float uTown; varying vec3 vP;
void main(){
  vec3 up = vec3(0.0,1.0,0.0); float ao = aoHere(), px = max(length(fwidth(vP.xz)),1e-3), dirt = 1.0+(vn(vP.xz*0.11)-0.5)*0.35+(vn(vP.xz*0.8)-0.5)*0.22*(1.0-smoothstep(0.4,1.2,px))+(vn(vP.xz*5.0)-0.5)*0.22*(1.0-smoothstep(0.06,0.22,px));
  vec3 c = (KEYC*0.115*uSun.y*softShadow(vP,up)*mix(1.0,ao,0.5)+SKYC*0.40*ao*ao+square(vP,up)*0.16*ao)*dirt;
  float on = uTown*(1.0-smoothstep(1250.0,1500.0,length(vP.xz))); if(on<=0.0) discard; gl_FragColor = vec4(c*(1.0-uEmit),on);
}`;
export const floorE = common + light.replace(/float softShadow[\s\S]*?\n}\n/, '') + square + /* glsl */ `
uniform float uTown; varying vec3 vP;
void main(){
  vec3 c = vec3(0.0010,0.0019,0.0030) + square(vP,vec3(0.0,1.0,0.0))*0.05*aoHere();
  float on = uTown*(1.0-smoothstep(1250.0,1500.0,length(vP.xz))); if(on<=0.0) discard; gl_FragColor = vec4(c*(1.0-uEmit),on);
}`;
export const streetQ = swap(streetFrag, [
	['varying vec3 vP;', 'uniform sampler2D tAO; uniform vec2 uRes; varying vec3 vP;'],
	['  c += HOT*edge', '  c *= mix(0.25,1.0,texture2D(tAO, gl_FragCoord.xy/uRes).r)*(1.0-uEmit);\n  c += HOT*edge'],
]);
/** Outlines: near ones a little softer, far ones nearly gone. The orange front keeps its strength. */
export const frameQ = swap(frameFrag, [
	['  gl_FragColor = vec4(c*mix(0.06,1.0,f)*uTown, a*mix(dash,1.0,set));', `  float al = a*mix(dash,1.0,set);
  if(uQ>1.5){ float d = length(vP-uCam), k = exp(-max(d-160.0,0.0)/330.0), q = clamp(hot,0.0,1.0); k = mix(max(k,0.62),k,set); c *= mix(0.12+0.56*k,1.0,q); al *= mix(0.10+0.78*k,1.0,q); }
  gl_FragColor = vec4(c*mix(0.06,1.0,f)*uTown, al);`],
]);

/** E: grey and a hair wide, all edges alike; far ones dim, never gone. */
export const frameVertE = swap(frameVert, [['uPx*mix(0.62,1.2,exp(-length(vP-uCam)/420.0))', 'uPx*mix(0.34,0.46,exp(-length(vP-uCam)/420.0))']]);
export const frameE = swap(frameFrag, [
	['LINE*uPunch*vI*0.8','LINE*uPunch*vI*0.2'],
	['full = LINE*(0.42*vI + 0.6*vI*vI)','full = vec3(0.80,0.90,1.0)*(1.0-uEmit)*0.18*vI'],
	['  gl_FragColor = vec4(c*mix(0.06,1.0,f)*uTown, a*mix(dash,1.0,set));', `  float far = 0.34+0.66*exp(-max(length(vP-uCam)-260.0,0.0)/520.0), near1 = clamp(hot,0.0,1.0);
  gl_FragColor = vec4(c*mix(far,1.0,near1)*mix(0.3,1.0,f)*uTown, a*mix(dash,1.0,set));`],
]);

// --- passes over the whole picture -------------------------------------------------------------------------------------------------
const deep = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D tD; uniform vec4 uLens; uniform vec2 uT; // tan x, tan y, near, far
float zAt(vec2 u){ return uLens.z/max(1.0-texture2D(tD,u).r*(1.0-uLens.z/uLens.w),1e-7); }
vec3 at(vec2 u){ float z = zAt(u); return vec3((u*2.0-1.0)*uLens.xy*z,-z); }
`;
/** How much of the sky is hidden: eight directions, six steps each, up to 48 m away, the near ones closest together. */
export const aoFrag = deep + /* glsl */ `uniform float uSeed;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 p = at(vUv); if(-p.z>6000.0){ gl_FragColor = vec4(1.0); return; }
  vec3 r = at(vUv+vec2(uT.x,0.0))-p, l = p-at(vUv-vec2(uT.x,0.0)), t = at(vUv+vec2(0.0,uT.y))-p, b = p-at(vUv-vec2(0.0,uT.y));
  vec3 n = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b));
  const float R = 48.0; vec2 reach = min(vec2(R)/(uLens.xy*2.0*-p.z), vec2(0.22)); float a0 = h(gl_FragCoord.xy+uSeed*17.0), j = h(gl_FragCoord.yx+uSeed*31.0+9.0), sum = 0.0;
  for(int i=0;i<8;i++){
    float a = (float(i)+a0)*0.785398, top = 0.0; vec2 d = vec2(cos(a),sin(a))*reach;
    for(int k=0;k<6;k++){ float s = (float(k)+0.25+0.75*j)/6.0; vec2 u = vUv+d*s*s; if(u.x<0.0||u.y<0.0||u.x>1.0||u.y>1.0) break; vec3 v = at(u)-p; float m = length(v); top = max(top,(dot(n,v)/max(m,1e-3)-0.08)*(1.0-smoothstep(R*0.25,R,m))); }
    sum += top;
  }
  gl_FragColor = vec4(vec3(clamp(1.0-sum/8.0*1.45,0.0,1.0)),1.0);
}`;
/** Evens out the grain of the pass before, not across edges. */
export const aoSoftFrag = deep + /* glsl */ `uniform sampler2D tA;
void main(){ float z = zAt(vUv), s = 0.0, w = 0.0; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 u = vUv+vec2(float(i),float(j))*uT; float k = exp(-abs(zAt(u)-z)/(0.004*z+0.4)); s += texture2D(tA,u).r*k; w += k; } gl_FragColor = vec4(vec3(s/w),1.0); }`;
/** Air between the camera and what it sees: thicker near the ground, a little lighter towards the light. uHaze 0 = only what it takes away. */
export const airFrag = deep + /* glsl */ `uniform sampler2D tA; uniform float uK, uAir, uHaze; uniform mat4 uView; uniform vec3 uSun;
void main(){
  vec3 p = at(vUv), w = (uView*vec4(p,1.0)).xyz, c = min(texture2D(tA,vUv).rgb, vec3(12.0)); float d = min(length(p),9000.0);
  // bare ground writes no depth: it lies where the line of sight meets the level of the street
  vec3 e = uView[3].xyz, r = normalize(w-e); if(-p.z>12000.0 && r.y<-1e-3){ d = min(e.y/-r.y,9000.0); w = e+r*d; }
  float f = uAir*(1.0-exp(-pow(max(d-380.0,0.0)/1150.0,1.30)*mix(1.0,0.62,smoothstep(20.0,260.0,w.y))));
  float side = 0.5+0.5*dot(normalize(w-uView[3].xyz),uSun);
  gl_FragColor = vec4((c*(1.0-f)+vec3(0.0118,0.0152,0.0200)*(0.75+0.7*side*side)*f*uHaze)*uK,1.0);
}`;
/** Grain of film in place of the even noise: finest in the mid tones, none in pure black and white. */
export const grain = (f: string) => swap(f, [['  col += n*0.016;', `  float lum = dot(col,vec3(0.3,0.5,0.2)), n2 = h(gl_FragCoord.xy*0.77+uSeed*5.1)+h(gl_FragCoord.yx*1.13+uSeed*11.9)-1.0;
  col += (n*0.6+n2*0.6)*0.017*(0.30+0.70*smoothstep(0.02,0.30,lum)*(1.0-smoothstep(0.55,1.0,lum)));`]]);
