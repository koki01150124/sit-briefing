import {cityFrag, cityVert, common, lineFrag, lineVert, scanSurface} from '../scene/shaders.ts';

/** City shaders for one storey of Building 1: cut to a height range, lifted, dissolved in blocks. */
const gone = 'if(vP.y<uCut.x-0.01||vP.y>uCut.y+0.01||hash(floor(gl_FragCoord.xy/(uPx*3.0))*0.37+0.11)<uCut.w) discard;';
export const shellVert = cityVert.replace('void main(){', 'uniform vec4 uCut;\nvoid main(){').replace('vec4(p,1.0);', 'vec4(p+vec3(0.0,uCut.z,0.0),1.0);');
export const shellFrag = cityFrag.replace('uniform vec3 uSun;', 'uniform vec3 uSun; uniform vec4 uCut; uniform float uPx;').replace('void main(){\n  vec3 n', `void main(){\n  ${gone}\n  vec3 n`);
export const shellLineVert = lineVert.replace('void main(){', 'uniform vec4 uCut;\nvoid main(){').replace('vec4 ca =', 'vec3 up = vec3(0.0,uCut.z,0.0); vec4 ca =').replace('vec4(a,1.0), cb', 'vec4(a+up,1.0), cb').replace('viewMatrix*vec4(b,1.0);', 'viewMatrix*vec4(b+up,1.0);');
export const shellLineFrag = lineFrag.replace('uniform float uPx, uLine;', 'uniform float uPx, uLine; uniform vec4 uCut;').replace('void main(){', `void main(){\n  ${gone}`);

export const roomVert = common + /* glsl */ `
attribute float aK; varying vec3 vP, vN; varying float vK;
void main(){ vP = position; vN = normal; vK = aK; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
export const roomFrag = common + scanSurface + /* glsl */ `
uniform float uRoom; varying vec3 vP, vN; varying float vK;
void main(){
  vec3 n = normalize(vN); float top = step(0.5, n.y);
  float key = max(dot(n, normalize(vec3(-0.55,0.75,0.5))), 0.0);
  vec3 col = vec3(0.0052,0.0072,0.0108)*key + vec3(0.0016,0.0023,0.0036);
  if(vK>0.5 && vK<1.5) col = mix(col*1.2, vec3(0.030,0.039,0.053), top);          // cut face of a wall
  if(vK>2.5) col = mix(vec3(0.010,0.040,0.105), vec3(0.016,0.058,0.145), step(0.5,n.y)); // the blue of the room
  else if(vK>1.5) col = vec3(0.10,0.14,0.20)*(0.45+0.55*step(0.35,fract(vP.y*16.0)))*(1.0-top);  // screens
  col += scanLight(vP, 1.0-top)*0.42;
  gl_FragColor = vec4(col*uGain*uRoom, 1.0);
}`;

export const floorVert = common + /* glsl */ `
attribute vec2 aUv; varying vec2 vUvm; varying vec3 vP;
void main(){ vP = position; vUvm = aUv; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
export const floorFrag = common + scanSurface + /* glsl */ `
uniform float uRoom, uZone; uniform vec4 uTarget; varying vec2 vUvm; varying vec3 vP;
void main(){
  vec2 w = fwidth(vUvm); vec2 a = 1.0-smoothstep(w*0.5, w*1.4, abs(fract(vUvm-0.5)-0.5));
  vec3 col = vec3(0.0024,0.0033,0.0050) + LINE*max(a.x,a.y)*0.016*(1.0-smoothstep(0.1,0.4,max(w.x,w.y)));
  float lab = step(-11.3,vUvm.x)*step(vUvm.x,17.4)*step(5.0,vUvm.y)*step(vUvm.y,18.05);
  col *= mix(0.55, 1.35, lab);
  float d = min(min(vUvm.x+11.2, 17.3-vUvm.x), min(vUvm.y-5.1, 17.95-vUvm.y));
  col += HOT*uZone*lab*(0.035 + 0.35*exp(-max(d,0.0)/0.35));
  // found: rings on the floor round the person
  float r = length(vUvm-uTarget.xy); float q = max(fwidth(r),0.004);
  float ring = (1.0-smoothstep(q,q*2.5,abs(r-0.95))) + 0.5*(1.0-smoothstep(q,q*2.2,abs(r-1.25)))*step(0.5,fract(atan(vUvm.y-uTarget.y,vUvm.x-uTarget.x)*5.7296*0.5+uTime*0.6));
  col += HOT*uTarget.z*(ring*0.8 + 0.10*exp(-r*r/0.7));
  col += scanLight(vP, 0.0)*0.42;
  gl_FragColor = vec4(col*uGain*uRoom, 1.0);
}`;

/** The same with other parts lit, each u0, u1, v0, v1. */
export const floorOf = (parts: number[][]) => floorFrag.split('\n').map((l) => (l.startsWith('  float lab = ') ? `  float d = -1.0; ${parts.map((p) => { const [a, b, c, e] = p.map((v) => v.toFixed(3)); return `d = max(d, min(min(vUvm.x-(${a}), (${b})-vUvm.x), min(vUvm.y-(${c}), (${e})-vUvm.y)));`; }).join(' ')} float lab = step(0.0, d);` : l.startsWith('  float d = min(min(') ? '' : l)).join('\n');

export const peopleVert = common + /* glsl */ `
attribute vec2 aS; uniform vec2 uRes; uniform float uPx, uBody, uLock, uHeat, uGather; uniform float uSeen[7]; varying vec3 vC;
void main(){
  int id = int(aS.y+0.5); float seen = 0.0; for(int i=0;i<7;i++) if(i==id) seen = uSeen[i];
  float me = step(5.5, aS.y);
  vec3 p = position; if(uGather>0.0 && me>0.5){ float g = clamp(uGather*1.7-aS.x*0.7, 0.0, 1.0), a = aS.x*251.0; g *= g; p += g*vec3(cos(a)*(0.7+1.7*fract(aS.x*17.0)), 1.5*fract(aS.x*91.0)-0.25, sin(a)*(0.7+1.7*fract(aS.x*43.0))); }
  vec4 c = projectionMatrix*viewMatrix*vec4(p,1.0);
  if(seen<=aS.x*0.999){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }   // points arrive one after another
  float ppm = projectionMatrix[1][1]*uRes.y*0.5/max(c.w,0.1);
  float want = 0.017*ppm; float s = clamp(want, uPx*1.15, uPx*3.6);
  vec3 cool = vec3(0.60,0.78,1.0)*0.55, hot = vec3(1.0,0.34,0.08)*1.05;
  vec3 col = mix(cool, hot*(1.0+uHeat), max(me*uLock, uHeat));
  col *= 0.55+0.75*fract(aS.x*37.0) + 0.25*sin(uTime*7.0+aS.x*60.0);
  float band = exp(-abs(position.y-uBody)*26.0)*me; col += vec3(1.0,0.42,0.12)*band*2.6;
  col += vec3(1.0,0.45,0.15)*(1.0-smoothstep(1.0,1.35,seen))*step(seen,1.34)*0.6;   // still warm from the wave
  vC = col*clamp(want/s*1.5, 0.35, 1.0)*uGain*0.62;
  gl_PointSize = s; c.z -= 0.00002*c.w; gl_Position = c;
}`;
export const peopleFrag = `precision highp float; varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(vC, 1.0-smoothstep(0.3,0.5,d)); }`;

/** Neighbouring buildings dissolve down to their outline on the ground; uPeel = 0 leaves everything as it is. */
export const peel = (frag: string) => frag.replace('void main(){', `uniform float uPeel;
void main(){
  if(uPeel>0.0 && vP.y>0.3 && length(vP.xz-vec2(21.5,-78.0))<150.0 && hash(floor(gl_FragCoord.xy/6.0)*0.37+0.11)<uPeel*1.01) discard;`);

/** The chosen route, dashed on the road like a navigation line. vI = side, metres along, width. */
export const routeFrag = common + /* glsl */ `
varying vec3 vP; varying vec4 vI;
void main(){
  float x = abs(vI.x)*vI.z*0.5, px = max(fwidth(vI.x*vI.z*0.5), 1e-4), py = fwidth(vI.y/7.0);
  float core = 1.0-smoothstep(0.16, 0.16+max(px*1.2,0.03), x);
  float dash = mix(smoothstep(0.0,0.03+py,fract(vI.y/7.0))*(1.0-smoothstep(0.62,0.65+py,fract(vI.y/7.0))), 0.62, smoothstep(0.3,0.9,py));
  float glow = exp(-x*x*2.2)*0.10;
  float run = exp(-abs(fract(vI.y/90.0-uTime*3.0)-0.5)*14.0);
  float far = exp(-length(vP-uCam)/420.0);
  gl_FragColor = vec4(HOT*(core*dash*(0.55+1.6*run)+glow*(0.6+run))*uGain*far*smoothstep(0.15,0.7,uTime), 1.0);
}`;

/** Lines of the ground floor seen through the town: thin, orange, brightest where they have just been reached. */
export const underFrag = common + /* glsl */ `
uniform float uPx, uReach, uShown; varying vec3 vP; varying float vI, vS, vW;
void main(){
  float d = uReach-length(vP.xz-vec2(21.5,-78.0)); if(d<0.0) discard;
  if(d<5.0 && hash(floor(gl_FragCoord.xy/3.0)*0.37+floor(uTime*15.0))>d/5.0) discard;
  float w = vW*0.6, a = 1.0-smoothstep(w-uPx*0.5, w+uPx*0.5, abs(vS));
  gl_FragColor = vec4(HOT*(0.18+0.75*vI)*(1.0+2.2*exp(-d/4.0))*uGain*0.95*uShown*a, 1.0);
}`;
