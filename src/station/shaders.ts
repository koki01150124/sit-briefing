import {common, scanSurface} from '../scene/shaders.ts';

export const vert = common + /* glsl */ `
attribute float aK; varying vec3 vP, vN; varying float vK;
void main(){ vP = position; vN = normal; vK = aK; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
/** Lit from the strips overhead: floors and treads bright, ceilings from below, everything sinks with distance. aK: see K in model.ts. */
export const frag = common + scanSurface + /* glsl */ `
uniform vec4 uFrame; varying vec3 vP, vN; varying float vK;
void main(){
  vec3 n = normalize(vN); if(dot(n, uCam-vP)<0.0) n = -n;
  float k = floor(vK+0.5), up = max(n.y,0.0), d = length(vP-uCam);
  vec2 q = vP.xz-uFrame.xy, ab = vec2(q.x*uFrame.z-q.y*uFrame.w, q.x*uFrame.w+q.y*uFrame.z);
  float side = 0.5+0.5*dot(n.xz, normalize(vec2(-0.6,0.8)));
  vec3 col = vec3(0.0060,0.0083,0.0125)*(0.35+0.9*up+0.55*side*(1.0-up));
  if(k==1.0) col *= 1.35;
  else if(k==2.0) col = vec3(0.050,0.072,0.105)*(0.55+0.45*step(0.3,fract(vP.y*7.0)))*(0.6+0.8*hash(floor(ab*0.24)+3.0));
  else if(k==3.0) col = vec3(0.012,0.046,0.115)*(0.5+up);
  else if(k==4.0) col = vec3(0.62,0.78,1.0)*0.95;
  else if(k==5.0) col = vec3(0.10,0.046,0.012)*(0.7+0.3*step(0.25,fract((ab.x+ab.y)*3.3)));
  else if(k==6.0){
    // tiles with the strips mirrored in them
    vec2 w = fwidth(ab/0.9), g = 1.0-smoothstep(w*0.5, w*1.5, abs(fract(ab/0.9-0.5)-0.5));
    col = vec3(0.0085,0.0118,0.0175) + LINE*max(g.x,g.y)*0.022*(1.0-smoothstep(0.1,0.45,max(w.x,w.y)));
    vec3 v = normalize(vP-uCam); float graze = pow(1.0-abs(v.y),4.0);
    col += LINE*0.05*graze*(0.5+0.5*sin(ab.x*1.57))*exp(-d/30.0);
  }
  else if(k==7.0) col = vec3(0.0050,0.0068,0.0100)*(n.y<0.0?1.5:0.8);
  else if(k==8.0) col *= 1.5;
  float s = k==4.0 ? exp(-d/90.0) : exp(-d/38.0);
  col = col*(0.12+0.88*s) + scanLight(vP, 1.0-up)*0.5;
  gl_FragColor = vec4(col*uGain, 1.0);
}`;
export const signVert = `varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
export const signFrag = common + `uniform sampler2D tSign; varying vec2 vU; varying vec3 vP;
void main(){ gl_FragColor = vec4(pow(texture2D(tSign, vU).rgb, vec3(2.2))*0.42*uGain*exp(-length(vP-uCam)/80.0), 1.0); }`;
export const crowdVert = common + /* glsl */ `
attribute vec2 aS; uniform vec2 uRes; uniform float uPx; varying vec3 vC;
void main(){
  vec4 c = projectionMatrix*viewMatrix*vec4(position,1.0); float ppm = projectionMatrix[1][1]*uRes.y*0.5/max(c.w,0.1);
  float want = 0.02*ppm, s = clamp(want, uPx*1.1, uPx*4.0);
  vC = vec3(0.60,0.78,1.0)*(0.3+0.45*fract(aS.x*37.0))*clamp(want/s*1.4,0.25,1.0)*uGain*0.55*exp(-c.w/45.0);
  gl_PointSize = s; gl_Position = c;
}`;
