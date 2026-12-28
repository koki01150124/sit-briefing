import {common} from '../scene/shaders.ts';
import {pulseGlsl} from './pulse.ts';
import {passGlsl, transferGlsl} from './transfer.ts';

/** Globe and picture layers. uKind: 0 whole globe, 1 night lights of Japan, 2 aerial pictures. */
export const earthVert = /* glsl */ `
attribute vec2 aUv; varying vec2 vU; varying vec3 vN, vP; uniform vec3 uCentre;
void main(){ vU = aUv; vP = position; vN = normalize(position-uCentre); gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
export const earthFrag = /* glsl */ `precision highp float;
varying vec2 vU; varying vec3 vN, vP; uniform sampler2D tA, tB; uniform vec3 uEye, uLight; uniform float uKind, uNight, uPhoto, uShow, uAlt;
const vec3 LINE = vec3(0.62,0.78,1.0);
void main(){
  vec3 v = normalize(uEye-vP); float up = max(dot(v,vN),0.0), rim = pow(1.0-up, 3.0), sun = smoothstep(-0.02,0.42,dot(vN,uLight));
  vec2 q = min(vU, 1.0-vU); vec3 a = texture2D(tA,vU).rgb; float al = 1.0; vec3 c = vec3(0.0);
  if(uKind<1.5){
    // lamps are what is brighter and redder than the blue of the ground
    float lamp = max(a.r-0.55*a.b-0.035, 0.0); float l2 = lamp*lamp;
    c = vec3(1.0,0.55,0.24)*(l2*2.0+lamp*0.16) + vec3(1.0,0.84,0.66)*l2*l2*3.4;
    {
      // the sheet of Japan lies on the same ground as the globe, only its lamps are finer
      vec2 w = uKind<0.5 ? vU : vec2((127.7013+24.0*vU.x+180.0)/360.0, (25.6585+20.0*vU.y+90.0)/180.0);
      float g = pow(texture2D(tB,w).r, 1.6);
      c += LINE*(0.0035+0.05*g)*(0.3+0.7*up);
      c = mix(c, LINE*(0.05+0.62*g)*(0.25+0.75*sun), sun*0.8);
      c += vec3(0.16,0.36,0.85)*rim*(0.12+1.5*sun);
    }
    if(uKind>0.5) al = smoothstep(0.0,0.14,min(q.x,q.y));
    c *= uNight*smoothstep(300.0,1000.0,uAlt); // nothing of it from among the towers
  } else {
    float g = a.r; al = smoothstep(0.0,0.10,min(q.x,q.y))*smoothstep(0.015,0.05,g);
    float d = length(uEye-vP), haze = exp(-pow(d/(uAlt*5.0+9000.0), 2.0));
    // streets and roofs stand out, woods and water sink
    float k = smoothstep(0.24,0.86,g);
    c = (LINE*(k*k*0.10+k*0.004) + vec3(0.0011,0.0017,0.0028))*uPhoto*mix(0.10*smoothstep(300.0,1000.0,uAlt),1.0,haze);
  }
  gl_FragColor = vec4(c, al*uShow);
}`;
/** Air seen edge on, outside the globe. */
export const airFrag = /* glsl */ `precision highp float;
varying vec3 vN, vP; varying vec2 vU; uniform vec3 uEye, uCentre, uLight; uniform float uNight, uAlt;
void main(){
  // height at which the line of sight passes over the ground
  vec3 d = normalize(vP-uEye); float t = dot(uCentre-uEye, d); vec3 m = uEye+d*t; float h = (length(m-uCentre)-6371000.0)/1000.0;
  if(h<0.0) discard;
  float sun = smoothstep(-0.25,0.5,dot(normalize(m-uCentre),uLight));
  gl_FragColor = vec4((vec3(0.14,0.36,0.95)*exp(-h/95.0)*0.9 + vec3(0.55,0.75,1.0)*exp(-h/22.0)*0.9)*(0.10+1.6*sun)*uNight*smoothstep(300.0,1000.0,uAlt), 1.0); // from among the towers only a hard strip of it would be left
}`;
export const starVert = `attribute vec2 aS; uniform float uPx, uStars; varying float vA; void main(){ vec4 c = projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.0); vA = aS.y*uStars; gl_PointSize = aS.x*uPx; gl_Position = c; }`;
export const starFrag = `precision highp float; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(vec3(0.75,0.86,1.0)*vA*(1.0-smoothstep(0.2,0.5,d)),1.0); }`;

/** The town in the making. uF, uG = radii of the first and the second scan: roads, what stands along them, buildings, traffic. uTown = what is left of it when the camera leaves. */
const ringsV = common + passGlsl + /* glsl */ `uniform float uTown;
`;
const rings = common + /* glsl */ `
uniform vec4 uF, uG; uniform float uTown, uPunch, uRail;
float near(float f, float d, float w){ return step(d,f)*exp(-max(f-d,0.0)/w)*step(f,1e5); }
` + transferGlsl;
export const ringFrag = rings + /* glsl */ `
varying vec3 vP;
float ring(float r, float f, float px){ float x = abs(r-f), w = max(1.3, px*1.1); return (1.0-smoothstep(w*0.4,w,x))*1.5 + 0.12*exp(-max(f-r,0.0)/uBand)*step(r,f); }
void main(){
  float r = length(vP.xz), run = reachOf(vP,0.0), px = fwidth(run); vec3 c = wave(vP,0.0,vP.xz)*(1.0-smoothstep(1300.0,1600.0,r));
  for(int i=0;i<4;i++){ float f = uF[i]; if(f<=0.0 || f>1e5) continue; c += HOT*ring(run,f,px)*0.8*(1.0-smoothstep(1700.0,2200.0,f)); }
  for(int i=0;i<4;i++){ float f = uG[i]; if(f<=0.0 || f>1e5) continue; c += vec3(1.0,0.42,0.16)*ring(run,f,px)*0.5*(1.0-smoothstep(1700.0,2200.0,f)); }
  vec2 g = vP.xz/100.0, w = fwidth(g), a = 1.0-smoothstep(w*0.4, w*1.3, abs(fract(g-0.5)-0.5));
  c += LINE*max(a.x,a.y)*step(run,uF.x)*0.010*(1.0-smoothstep(1100.0,1500.0,r));
  c += LINE*uPunch*0.03*exp(-r/500.0);
  gl_FragColor = vec4(c*uTown, 1.0);
}`;
export const trackFrag = rings + /* glsl */ `
varying vec3 vTint; varying vec3 vP; varying vec4 vI;
void main(){
  float r = length(vP.xz); if(uRail<=0.0) discard;
  float x = vI.x*vI.z*0.5, px = max(fwidth(x),1e-4), a = 1.0-smoothstep(max(0.10,px*0.5), max(0.20,px*1.3), abs(abs(x)-0.55));
  float tie = step(abs(x),1.2)*step(0.55,fract(vI.y/1.6))*(1.0-smoothstep(0.2,0.6,fwidth(vI.y/1.6)));
  // the brighter the less there is beside them
  vec3 c = vTint*(a*mix(0.8,0.7,smoothstep(0.0,900.0,uG.x))+tie*0.09);
  gl_FragColor = vec4(c*uRail*uTown*mix(0.15,1.0,fogOf(vP)), 1.0);
}`;
export const streetFrag = rings + /* glsl */ `
varying vec3 vP; varying vec4 vI;
void main(){
  float r = reachOf(vP,0.0); if(r>uPass.x) discard;
  float x = abs(vI.x)*vI.z*0.5, px = max(fwidth(vI.x*vI.z*0.5),1e-4), edge = 1.0-smoothstep(px*0.6, px*1.7, abs(x-(vI.z*0.5-px)));
  float thin = clamp(vI.z/px/5.0,0.0,1.0);
  float mid = step(0.5,fract(vI.y/10.0))*(1.0-smoothstep(max(0.09,px*0.5),max(0.18,px*1.3),x))*step(1.5,vI.w);
  vec3 c = vec3(0.0030,0.0044,0.0068)*(0.7+vI.w*0.4) + LINE*(edge*(0.05+0.055*vI.w) + mid*0.08)*mix(0.45,1.0,thin);
  vec3 raw = sent(vP.xz,r,0.75+0.35*vI.w); c = r>uPass.y ? raw : c;
  c += HOT*edge*near(uPass.x,r,uBand)*1.2 + (r>uPass.y ? vec3(0.0) : settle(r));
  gl_FragColor = vec4(c*uTown*mix(0.15,1.0,fogOf(vP)), 1.0);
}`;
export const zebraFrag = rings + /* glsl */ `
varying vec3 vP; varying vec4 vI;
void main(){
  float r = reachOf(vP,0.0); if(r>uPass.x) discard;
  float p = vI.y/1.0, w = max(fwidth(p),1e-4), bar = mix(smoothstep(0.5-w,0.5+w,abs(fract(p)-0.5)*2.0), 0.5, smoothstep(0.35,0.9,w)), far = 1.0-smoothstep(250.0,900.0,length(vP.xz));
  float hot = near(uPass.x,r,40.0), wait = r>uPass.y ? 1.0 : 0.0; bar *= mix(1.0,step(0.45,cellHash(floor(vP.xz/0.9)+uTick*3.1)),wait);
  gl_FragColor = vec4((LINE*0.42*(0.3+0.7*far) + HOT*hot*2.0)*bar*uTown*mix(0.15,1.0,fogOf(vP)), 1.0);
}`;
/**
 * Outlines. Behind the first scan broken and shaking, behind the second whole. Nothing is ever quite at rest: pulses of noise
 * run through the buildings and pull them out of place (pulse.ts). uGhost 1 = the second picture that such a pulse leaves beside them. aM.x = distance of the building, its number as well.
 */
export const frameVert = ringsV + pulseGlsl + /* glsl */ `
attribute vec3 aA, aB; attribute vec2 aM; attribute float aLift, aLiftB; uniform float uRelief, uLive; uniform vec2 uRes; uniform float uPx;
varying vec3 vP; varying float vI, vS, vW, vL, vY, vD, vUp, vRun, vPh;
void main(){
  float d = aM.x, there = fromHere(aA.xz), id = fract(d*7.137)*97.0+floor(d*0.31);
  vec3 ja = jolt(d,aA.y,uTick), jb = jolt(d,aB.y,uTick); vRun = ja.z; vPh = uPulse.y/uPulse.w;
  if(uGhost>0.5 && vRun<=0.0){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  vec3 a = aA, b = aB; a.xz += ja.xy; b.xz += jb.xy; a.y += aLift*uRelief; b.y += aLiftB*uRelief;
  vec4 ca = projectionMatrix*viewMatrix*vec4(a,1.0), cb = projectionMatrix*viewMatrix*vec4(b,1.0); float n = 1.0, len = length(b-a);
  if(uPass.x<there-60.0 || (ca.w<n && cb.w<n)){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  if(ca.w<n){ float t=(n-ca.w)/(cb.w-ca.w); ca=mix(ca,cb,t); a=mix(a,b,t); }
  if(cb.w<n){ float t=(n-cb.w)/(ca.w-cb.w); cb=mix(cb,ca,t); b=mix(b,a,t); }
  vec2 e = (cb.xy/cb.w-ca.xy/ca.w)*uRes; float l = length(e); e = l>1e-4 ? e/l : vec2(1.0,0.0);
  vec4 c = mix(ca,cb,position.x); vP = mix(a,b,position.x); vL = len*position.x; vY = mix(aA.y,aB.y,position.x); vD = d; vUp = step(0.5,abs(aB.y-aA.y));
  float w = uPx*mix(0.62,1.2,exp(-length(vP-uCam)/420.0)), ow = w+uPx*0.5;
  c.xy += vec2(-e.y,e.x)*position.y*ow/uRes*2.0*c.w;
  // still being sent: out of place on the screen
  float wait = step(uPass.y,there), k = wait*1.7; vec2 off = vec2(cellHash(vec2(id+floor(aA.y*0.2),uTick)),cellHash(vec2(uTick,id)))-0.5;
  c.xy += off*vec2(2.0,0.7)*k*uPx/uRes*2.0*c.w;
  float wb = c.w*0.9988-0.06; c.z = (projectionMatrix[2][2]*(-wb)+projectionMatrix[3][2])/wb*c.w;
  vS = position.y*ow; vW = w; vI = aM.y; gl_Position = c;
}`;
export const frameFrag = rings + pulseGlsl + /* glsl */ `
uniform float uPx; varying vec3 vP; varying float vI, vS, vW, vL, vY, vD, vUp, vRun, vPh;
void main(){
  float r = reachOf(vP,vY); if(r>uPass.x) discard;
  float a = 1.0-smoothstep(vW-uPx*0.5, vW+uPx*0.5, abs(vS)), f = fogOf(vP), set = step(r,uPass.y);
  float p = 2.2, px = fwidth(vL/p), dash = mix(step(cellHash(vec2(floor(vL/p),floor(vY/p)+vD)+uTick*3.7),0.46), 0.42, smoothstep(0.3,0.8,px));
  // the pulse: slices of the building brighter or missing, others every time
  float c1 = sliceOf(vD,vY,uTick), torn = step(0.001,vRun)*step(c1,0.42), run = vRun*step(0.70,c1), gone = mix(1.0-torn,torn,uGhost); // a torn slice is drawn beside its place, by the ghost
  float hot = near(uPass.x,r,uBand) + near(uPass.y,r,40.0)*0.7;
  vec3 dashed = LINE*0.50*max(vI,0.35)*dash + HOT*near(uPass.x,r,uBand)*1.5*dash, full = LINE*(0.42*vI + 0.6*vI*vI)*(1.0+1.1*run)*gone + HOT*near(uPass.y,r,80.0)*0.7;
  // the edges take the light of the scan that runs over the faces between them
  float we = uWave.z-wayTo(length(vP.xz-uWave.xy),vP,vY,uWaveK.y), lit = uWaveK.x*step(0.0,we)*exp(-max(we,0.0)/(uWave.w*0.8)); hot = max(hot,lit);
  vec3 c = mix(dashed, mix(full,HOT*1.9*max(vI,0.5),min(lit*1.3,1.0)), set) + LINE*uPunch*vI*0.8;
  gl_FragColor = vec4(c*mix(0.06,1.0,f)*uTown, a*mix(dash,1.0,set));
}`;
/** The railway to Tsujido, a fixed width on the screen; aM.x = metres along it. */
export const wayVert = /* glsl */ `
attribute vec3 aA, aB; attribute vec2 aM; uniform vec2 uRes; uniform float uPx; varying float vS, vL;
void main(){
  vec4 ca = projectionMatrix*viewMatrix*vec4(aA,1.0), cb = projectionMatrix*viewMatrix*vec4(aB,1.0); float n = 5.0;
  if(ca.w<n && cb.w<n){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  if(ca.w<n) ca = mix(ca,cb,(n-ca.w)/(cb.w-ca.w)); if(cb.w<n) cb = mix(cb,ca,(n-cb.w)/(ca.w-cb.w));
  vec2 e = (cb.xy/cb.w-ca.xy/ca.w)*uRes; float l = length(e); e = l>1e-4 ? e/l : vec2(1.0,0.0);
  vec4 c = mix(ca,cb,position.x); float w = uPx*9.0; c.xy += (vec2(-e.y,e.x)*position.y*w + e*(position.x*2.0-1.0)*uPx*1.2)/uRes*2.0*c.w;
  vS = position.y*9.0; vL = aM.x + aM.y*position.x; gl_Position = c;
}`;
export const wayFrag = /* glsl */ `precision highp float; varying float vS, vL; uniform float uHead, uWay, uGo; uniform vec3 uTone;
void main(){ if(vL>uHead) discard; float x = abs(vS), h = max(exp(-(uHead-vL)/1500.0)*step(uGo,1.0), exp(-abs(uGo-vL)/1600.0)); float a = (1.0-smoothstep(1.6,2.8,x))*(1.1+2.5*h) + exp(-x*x/16.0)*(0.16+0.5*h); gl_FragColor = vec4(uTone*a*uWay, 1.0); }`;
/** All railways. aM = metres along the tracks from Shibuya at both ends; uSearch = wave over the map, front of the search, strength of the whole, of the searched part. */
/** The same line, pulled straight by uPull (transit.ts, D). */
export const pullVert = wayVert.replace('attribute vec2 aM;', 'attribute vec2 aM; attribute vec3 aA2, aB2; uniform float uPull;').replace('vec4(aA,1.0)', 'vec4(mix(aA,aA2,uPull),1.0)').replace('vec4(aB,1.0)', 'vec4(mix(aB,aB2,uPull),1.0)');
export const netVert = wayVert.replace('varying float vS, vL;', 'attribute vec3 aTint; varying vec3 vTint; varying float vS, vL; varying vec3 vP; uniform float uWide;').replace('float w = uPx*9.0;', 'float w = uPx*uWide;').replace('vS = position.y*9.0; vL = aM.x + aM.y*position.x;', 'vS = position.y*uWide; vL = mix(aM.x,aM.y,position.x); vP = mix(aA,aB,position.x); vTint = aTint;');
export const netFrag = /* glsl */ `precision highp float; varying vec3 vTint; varying float vS, vL; varying vec3 vP; uniform vec4 uSearch; uniform float uTint, uWide, uGone;
void main(){
  // on another way to Tsujido the lines go out, one after the other
  if(uGone>0.0 && fract(dot(vTint,vec3(97.3,57.1,131.7)))<uGone*1.02) discard;
  float r = vL; if(r>uSearch.x) discard; // along the tracks, not across the map
  float a = 1.0-smoothstep(uWide-1.2, uWide, abs(vS)), born = exp(-(uSearch.x-r)/11000.0)*step(uSearch.x,9e6);
  float on = step(vL,uSearch.y), tip = on*exp(-(uSearch.y-vL)/1500.0);
  // every line in its own colour; while the search runs, what it has not reached steps back, and only its front is orange
  float going = clamp(uSearch.y/4000.0,0.0,1.0)*uSearch.w;
  vec3 c = vTint*(uTint*uSearch.z*(1.0-0.55*going*(1.0-on)) + born*0.6 + on*uSearch.w*0.12) + vec3(1.0,0.235,0.035)*on*uSearch.w*2.2*tip;
  gl_FragColor = vec4(c*a, 1.0);
}`;
/** One of the ways that were found; uHead = drawn length, uWay = strength. */
export const pathFrag = /* glsl */ `precision highp float; varying vec3 vTint; varying float vS, vL; uniform float uHead, uWay;
void main(){ if(vL>uHead) discard; float x = abs(vS); gl_FragColor = vec4(vTint*((1.0-smoothstep(1.6,2.8,x))*(1.1+1.6*exp(-(uHead-vL)/1500.0)) + exp(-x*x/14.0)*0.10)*uWay, 1.0); }`;
export const stopVert = /* glsl */ `attribute float aD; uniform float uPx, uGone; uniform vec4 uSearch; varying vec3 vC;
void main(){
  float r = aD, on = step(aD,uSearch.y), tip = on*exp(-(uSearch.y-aD)/1800.0); gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0);
  gl_PointSize = uPx*(2.2+3.2*tip*uSearch.w); vC = step(r,uSearch.x)*(vec3(0.62,0.78,1.0)*0.55*uSearch.z*(1.0-on*uSearch.w) + (vec3(0.62,0.78,1.0)*0.5 + vec3(1.0,0.42,0.16)*2.6*tip)*on*uSearch.w)*(1.0-uGone);
}`;
export const stopFrag = `precision highp float; varying vec3 vC; void main(){ gl_FragColor = vec4(vC*(1.0-smoothstep(0.3,0.5,length(gl_PointCoord-0.5))), 1.0); }`;
