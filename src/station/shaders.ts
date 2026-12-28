import {common, scanSurface} from '../scene/shaders.ts';

export const vert = common + /* glsl */ `
attribute float aK; varying vec3 vP, vN; varying float vK;
void main(){ vP = position; vN = normal; vK = aK; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;
/** Lit from the strips overhead: floors and treads bright, ceilings from below, everything sinks with distance. aK: see K in model.ts. */
export const frag = common + scanSurface + /* glsl */ `
uniform float uPx; uniform vec4 uFrame; uniform vec3 uSkin; varying vec3 vP, vN; varying float vK;
float bump(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x), mix(hash(i+vec2(0.0,1.0)),hash(i+1.0),f.x), f.y); }
// lines at every whole m, w pixels wide, gone before they alias
float seams(vec2 m, float w){ vec2 f = max(fwidth(m),1e-4), g = 1.0-smoothstep(f*w*0.5, f*(w*0.5+1.0), abs(fract(m-0.5)-0.5)); return max(g.x*(1.0-smoothstep(0.12,0.45,f.x)), g.y*(1.0-smoothstep(0.12,0.45,f.y))); }
/** Only lines: black faces, the floor a grid, the walls in strips. */
vec3 bare(float k, vec3 n, vec2 m, float d){
  vec3 c = vec3(0.0016,0.0021,0.0030); float far = exp(-d/42.0);
  if(k==6.0) c += LINE*seams(m/vec2(1.5),1.3)*0.34*far;
  else if(k==1.0) c += LINE*seams(vec2(m.x/1.5,0.5),1.1)*0.20*far;
  else if(k==7.0) c += LINE*seams(vec2(m.x/3.0,0.5),1.1)*0.16*far;
  else if(k==4.0) c = LINE*0.16;
  else if(k==5.0) c = vec3(0.10,0.028,0.004);
  return c;
}
/** What it is made of: worn tiles, panels with joints and stains, boards that are lit from behind; all of it under the strips. */
vec3 made(float k, vec3 n, vec2 m, vec3 p, float d, float up){
  float px = max(length(fwidth(m)),1e-4), worn = 0.5+0.5*bump(m*0.35)+0.35*(bump(m*1.7)-0.5), grain = (bump(m*23.0)-0.5)*(1.0-smoothstep(0.01,0.05,px)); vec3 c;
  if(k==6.0){ vec2 t = m/0.6; c = vec3(0.150,0.146,0.138)*(0.72+0.42*hash(floor(t)+5.0))*(0.70+0.42*worn+0.5*grain)*(1.0-0.62*seams(t,1.2)); c += vec3(0.10)*pow(1.0-abs(normalize(p-uCam).y),5.0)*(0.5+0.5*sin(m.y*2.1)); }
  else if(k==1.0){ vec2 t = m/vec2(1.2,1.35); float foot = 1.0-smoothstep(0.0,1.5,abs(fract(p.y/100.0)*100.0-7.0)*step(6.5,p.y)+10.0*step(p.y,6.5)*step(2.6,p.y)); c = vec3(0.178,0.172,0.160)*(0.84+0.24*hash(floor(t)+11.0))*(0.62+0.46*bump(m*vec2(2.6,0.28))+0.25*(worn-0.5)+0.3*grain)*(1.0-0.70*seams(t,1.6))*(1.0-0.35*foot); }
  else if(k==7.0){ vec2 t = m/vec2(1.2,0.6); c = vec3(0.105,0.103,0.099)*(0.86+0.2*hash(floor(t)+23.0))*(1.0-0.55*seams(t,1.2)); }
  else if(k==2.0){ vec2 t = fract(m/vec2(1.0,0.5)); c = vec3(0.34,0.35,0.36)*(0.72+0.35*bump(m*1.3)); }
  else if(k==3.0) c = vec3(0.030,0.040,0.062);
  else if(k==4.0) c = vec3(0.98,0.97,0.93);
  else if(k==5.0){ vec2 t = fract(m/0.075)-0.5; c = vec3(0.30,0.125,0.020)*(0.75+0.45*worn)*(1.0+0.5*(1.0-smoothstep(0.2,0.32,length(t)))*(1.0-smoothstep(0.02,0.05,px))); }
  else if(k==8.0) c = vec3(0.140,0.138,0.132)*(0.7+0.5*worn);
  else c = vec3(0.110,0.112,0.115)*(0.8+0.35*bump(m*vec2(9.0,0.6)));
  return c*(k==4.0 ? 0.8 : 0.60)*(k==4.0 ? 1.0 : 0.50+0.50*up+0.22*max(-n.y,0.0))*(0.22+0.78*exp(-d/46.0));
}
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
  col = col*(0.12+0.88*s);
  // the picture changes between lines and surfaces at once, in blocks for a frame or two
  float pick = step(hash(floor(gl_FragCoord.xy/vec2(uPx*64.0,uPx*28.0))+floor(uSkin.z*3.0)*7.0+uSkin.x), uSkin.z), skin = mix(uSkin.x,uSkin.y,pick);
  if(skin<1.5){ vec2 m = abs(n.y)>0.5 ? ab : vec2(abs(dot(n.xz,vec2(uFrame.z,-uFrame.w)))>0.5 ? ab.y : ab.x, vP.y); col = (skin<0.5 ? bare(k,n,m,d) : made(k,n,m,vP,d,up)); }
  col += scanLight(vP, 1.0-up)*0.5;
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
