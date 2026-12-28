export const common = /* glsl */ `
precision highp float;
uniform float uTime, uRise, uMap, uGain;
uniform vec4 uScan[2];      // x, z, radius, strength
uniform vec3 uCam;
uniform float uFog, uClimb, uTop;
uniform vec4 uNoise;        // data coming in behind the first wave: metres until the second pass sets it, size of a cell, tick, on
const vec3 LINE = vec3(0.62, 0.78, 1.0);
const vec3 HOT = vec3(1.0, 0.235, 0.035);
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float cellHash(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float riseOf(float d){ float k = clamp((uRise-d)/260.0, 0.0, 1.0); k = 1.0-k; return 1.0-k*k*k*k; }
// path length of the wave: across the ground, up the wall, over the roof
// uTop > 0: it starts on the roof of Building 1 (this high), runs down its walls, then on over the ground and up the others
float scanDist(vec4 s, vec3 p){
  float up = uClimb*max(p.y,0.0);
  if(uTop>0.0){ vec2 q = p.xz-vec2(21.5,-78.0), l = abs(vec2(q.x*0.99556-q.y*0.09409, q.x*0.09409+q.y*0.99556)); up = l.x<21.9 && l.y<19.0 ? uClimb*max(uTop-p.y,0.0) : uClimb*uTop+up; }
  return s.z - (length(p.xz-s.xy) + up);
}
float fogOf(vec3 p){ float d = length(p-uCam); return exp(-pow(d*uFog, 1.35)); }
`;

export const shadowGlsl = /* glsl */ `
uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform float uTexel;
float shadowAt(vec3 p, vec3 n){
  vec4 q = uShadowMat*vec4(p+n*0.55, 1.0); vec3 c = q.xyz/q.w*0.5+0.5;
  if(c.x<0.01||c.x>0.99||c.y<0.01||c.y>0.99) return 1.0;
  float s = 0.0;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++)
    s += step(c.z-0.0006, texture2D(uShadow, c.xy+vec2(float(i),float(j))*uTexel*1.3).r);
  return s/9.0;
}`;

/** What the wave has just reached arrives as a lattice of points with holes that change every tick; the second pass sets it. q = metres on the surface. */
const arriveGlsl = /* glsl */ `
vec3 arrive(vec3 col, vec3 light, vec3 p, vec2 q){
  vec2 g = q/max(uNoise.y, 0.01); vec2 w = fwidth(g); float aa = max(max(w.x, w.y), 1e-4);
  float f = scanDist(uScan[0], p), on = uNoise.w*smoothstep(0.0, 0.25, uScan[0].w);
  if(on<=0.0 || f<=0.0) return col+light;
  float k = clamp(f/uNoise.x, 0.0, 1.0), zone = on*smoothstep(0.0, 5.0, f)*step(f, uNoise.x);
  vec2 id = floor(g);
  float pt = mix(1.0-smoothstep(0.34-aa, 0.34+aa, length(fract(g)-0.5)), 0.36, smoothstep(0.30, 0.60, aa));
  float keep = step(cellHash(id+uNoise.z*7.31), mix(0.42, 0.90, k));                                 // single points
  keep *= step(mix(0.34, 0.06, k), cellHash(floor(id/vec2(9.0,3.0))+uNoise.z*3.17+50.0));             // whole packets
  vec3 got = (light*2.1 + col*2.4 + LINE*0.030)*pt*keep + col*0.30 + light*0.10;
  float set = max(f-uNoise.x, 0.0), px = max(fwidth(f), 1e-4);
  vec3 second = vec3(1.0,0.62,0.40)*step(uNoise.x, f)*exp(-set/max(0.8, px*1.2))*0.42*on*(1.0-smoothstep(12.0,60.0,px));
  return mix(col+light, got, zone) + second;
}`;

/** Surface response to the wave: sharp front, contour lines and a decaying wash. */
export const scanSurface = /* glsl */ `
uniform float uBold;            // 1 = broad band with a white edge that climbs the walls
vec3 scanLight(vec3 p, float wall){
  vec3 o = vec3(0.0);
  for(int i=0;i<2;i++){
    if(uScan[i].w<=0.0) continue;
    float f = scanDist(uScan[i], p);
    float px = max(fwidth(f), 1e-4);
    if(px>60.0) continue;            // horizon: the footprint is wider than the wave
    float w = clamp(px*1.1, 0.55, 14.0);
    float front = smoothstep(-w, 0.0, f)*exp(-max(f,0.0)/w*0.8);
    float inside = step(0.0, f);
    if(uBold>0.5 && i==0){
      float q = max(f, 0.0), band = inside*exp(-q/46.0)*(1.0-smoothstep(120.0,170.0,q));
      float ring = 1.0-smoothstep(0.0, max(0.9, px), abs(fract(f/11.0+0.5)-0.5)*11.0);
      float edge = smoothstep(-px*1.2, 0.0, f)*exp(-q/max(3.2, px*1.6));
      o += uScan[i].w*(HOT*band*mix(0.55,1.35,wall)*(0.62 + 0.5*ring*(1.0-smoothstep(3.0,8.0,px))) + vec3(1.0,0.62,0.40)*edge*mix(1.3,2.1,wall));
      continue;
    }
    float fp = max(f, 0.0);            // exp() of a large negative f overflows to inf
    float wash = inside*exp(-fp/26.0);
    float body = inside*exp(-fp/7.0);
    // contour lines follow the travelled distance, so they wrap round corners
    float per = 3.0; float g = abs(fract(f/per)-0.5)*per; 
    float line = (1.0-smoothstep(0.0, max(0.12, px*0.9), abs(g-per*0.5)))*(1.0-smoothstep(0.25,0.7,px/per));
    float k = mix(0.55, 1.0, wall);
    o += HOT*uScan[i].w*(1.0-smoothstep(12.0,60.0,px))*(front*3.4 + body*0.42*k + wash*(0.055 + line*0.5)*k);
  }
  return o;
}` + arriveGlsl;

export const cityVert = common + /* glsl */ `
attribute vec4 aInfo; attribute float aDist;
varying vec3 vP, vN; varying vec4 vI; varying float vR;
void main(){
  vR = riseOf(aDist);
  vec3 p = position; p.y *= vR;
  if(vR<=0.0){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  vP = p; vN = normal; vI = aInfo;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0);
}`;

export const cityFrag = common + shadowGlsl + scanSurface + /* glsl */ `
uniform vec3 uSun;
varying vec3 vP, vN; varying vec4 vI; varying float vR;
void main(){
  vec3 n = normalize(vN);
  float wall = 1.0-step(0.5, n.y);
  float ndl = max(dot(n, uSun), 0.0);
  float sh = ndl>0.0 ? shadowAt(vP, n) : 0.0;
  // cool key, faint opposite fill, darkening towards the street
  float grad = mix(1.0, smoothstep(-6.0, 34.0, vP.y)*0.8+0.2, wall);
  vec3 col = vec3(0.0105,0.0142,0.0205)*ndl*sh*1.7;
  col += vec3(0.0012,0.0017,0.0027)*(0.55+1.1*n.x*n.x*step(0.0,n.x))*grad;
  col *= mix(1.0, 0.45+0.55*grad, wall);
  if(wall>0.5 && vI.w>=0.0){
    // facade: floor bands and window cells, faded out before they alias
    float fl = 3.4, cw = 2.7;
    vec2 g = vec2(vI.x/cw, vP.y/fl); vec2 fw = fwidth(g);
    float vis = 1.0-smoothstep(0.16, 0.5, max(fw.x, fw.y));
    vec2 c = floor(g), q = fract(g);
    float edge = step(0.6, vI.x)*step(vI.x, vI.y-0.6)*step(vP.y, vI.z-1.0)*step(1.0, vP.y);
    float win = smoothstep(0.14,0.14+fw.x,q.x)*smoothstep(0.86,0.86-fw.x,q.x)*smoothstep(0.26,0.26+fw.y,q.y)*smoothstep(0.80,0.80-fw.y,q.y)*edge;
    float sd = floor(vI.w*997.0+0.5); float r = hash(c+vec2(sd, floor(n.x*13.0+0.21)+sd*0.37));
    float lit = step(1.0-0.09*smoothstep(4.0,14.0,vI.z), r);
    col += vis*win*vec3(0.0022,0.0031,0.0046);
    col += vis*win*lit*vec3(0.044,0.057,0.076)*(0.4+hash(c*1.7+sd)*0.9);
    float band = 1.0-smoothstep(0.0, max(0.035, fw.y), abs(q.y-0.02));
    col += vis*band*edge*vec3(0.0035,0.0048,0.0070);
  }
  float f = fogOf(vP);
  col = mix(vec3(0.0011,0.0017,0.0028), col, f);
  col = arrive(col, scanLight(vP, wall)*mix(0.35,1.0,f), vP, wall>0.5 ? vec2(vI.x, vP.y) : vP.xz);
  gl_FragColor = vec4(col*uGain, 1.0);
}`;

export const depthFrag = `void main(){ gl_FragColor = vec4(1.0); }`;

export const lineVert = common + /* glsl */ `
attribute vec3 aA, aB; attribute vec2 aM;
uniform vec2 uRes; uniform float uPx;
varying vec3 vP; varying float vI, vS, vW;
void main(){
  float r = riseOf(aM.x);
  vec3 a = aA, b = aB; a.y *= r; b.y *= r;
  float shown = max(step(0.001, r), step(aM.x, uMap)*step(aA.y,0.1)*step(aB.y,0.1));
  vec4 ca = projectionMatrix*viewMatrix*vec4(a,1.0), cb = projectionMatrix*viewMatrix*vec4(b,1.0);
  float nearW = 0.6;
  if((ca.w<nearW && cb.w<nearW) || shown<0.5){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
  if(ca.w<nearW){ float k=(nearW-ca.w)/(cb.w-ca.w); ca=mix(ca,cb,k); a=mix(a,b,k);} 
  if(cb.w<nearW){ float k=(nearW-cb.w)/(ca.w-cb.w); cb=mix(cb,ca,k); b=mix(b,a,k);} 
  vec2 d = (cb.xy/cb.w-ca.xy/ca.w)*uRes; float l = length(d); d = l>1e-4 ? d/l : vec2(1.0,0.0);
  vec4 c = mix(ca, cb, position.x); vP = mix(a, b, position.x);
  float dist = length(vP-uCam);
  // nearer lines are heavier: gives depth to the drawing
  float w = uPx*mix(0.62, 1.15, exp(-dist/330.0));
  float ow = w+uPx*0.5;
  c.xy += vec2(-d.y,d.x)*position.y*ow/uRes*2.0*c.w;
  float wb = c.w*0.9988-0.06; c.z = (projectionMatrix[2][2]*(-wb)+projectionMatrix[3][2])/wb*c.w;
  vS = position.y*ow; vW = w; vI = aM.y;
  gl_Position = c;
}`;
export const lineFrag = common + /* glsl */ `
uniform float uPx, uLine;
varying vec3 vP; varying float vI, vS, vW;
void main(){
  if(length(vP.xz)>uMap) discard;
  float a = 1.0-smoothstep(vW-uPx*0.5, vW+uPx*0.5, abs(vS));
  float f = fogOf(vP);
  vec3 col = LINE*vI*uLine*mix(0.03,1.0,f);
  float d = uRise-length(vP.xz);
  col += LINE*1.3*vI*exp(-abs(d-60.0)/90.0)*step(uRise,1e5);
  for(int i=0;i<2;i++){
    if(uScan[i].w<=0.0) continue;
    float s = scanDist(uScan[i], vP);
    float sp = max(s, 0.0); float k = step(0.0,s)*(exp(-sp/14.0)*2.4+exp(-sp/75.0)*0.75);
    col = mix(col, col*0.35, clamp(k,0.0,1.0)) + HOT*k*uScan[i].w*max(vI,0.3)*mix(0.25,1.0,f);
  }
  if(uNoise.w>0.0 && uScan[0].w>0.0){ // outlines break up with the surface they belong to
    float s = scanDist(uScan[0], vP), k = clamp(s/uNoise.x, 0.0, 1.0); vec3 c = floor(vP/(uNoise.y*2.5));
    float gap = step(0.0,s)*step(s,uNoise.x)*step(cellHash(c.xz+c.y*17.0+uNoise.z*5.7), mix(0.62,0.12,k)); a *= 1.0-gap*0.88*uNoise.w*smoothstep(0.0,0.25,uScan[0].w);
  }
  gl_FragColor = vec4(col*uGain, a*mix(0.05,1.0,pow(f,1.3)));
}`;

/** Outlines of the houses in the long film: a hair wide and grey, as in the model film. For lineVert, lineFrag and what is made from them. */
export const thin = (f: string, k = 0.85) => f.replace('uPx*mix(0.62, 1.15, exp(-dist/330.0))', 'uPx*mix(0.36, 0.60, exp(-dist/330.0))').replace('LINE*vI*uLine*mix(0.03,1.0,f)', `LINE*vI*uLine*${k.toFixed(2)}*mix(0.03,1.0,f)`);

export const flatVert = common + /* glsl */ `
attribute vec4 aInfo; varying vec3 vP; varying vec4 vI;
void main(){ vP = position; vI = aInfo; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`;

export const groundFrag = common + shadowGlsl + scanSurface + /* glsl */ `
varying vec3 vP;
void main(){
  float sh = shadowAt(vP, vec3(0.0,1.0,0.0));
  float f = fogOf(vP);
  vec3 col = vec3(0.0009,0.0013,0.0020) + vec3(0.0044,0.0060,0.0088)*sh;
  // 100 m survey grid
  vec2 g = vP.xz/100.0; vec2 w = fwidth(g);
  vec2 a = 1.0-smoothstep(w*0.4, w*1.3, abs(fract(g-0.5)-0.5));
  float r = length(vP.xz);
  col += LINE*max(a.x,a.y)*0.012*(1.0-smoothstep(0.03,0.12,max(w.x,w.y)));
  col *= step(r, uMap);
  col = mix(vec3(0.0011,0.0017,0.0028), col, f);
  col += LINE*0.42*exp(-abs(r-uMap)/4.0)*step(uMap,1e5)*step(1.0,uMap);
  col = arrive(col, scanLight(vP, 0.0)*mix(0.3,1.0,f), vP, vP.xz);
  gl_FragColor = vec4(col*uGain,1.0);
}`;

export const seaFrag = common + scanSurface + /* glsl */ `
varying vec3 vP;
// smooth, cell-free noise from incommensurate sines, 0..1
float sm(vec2 p){ return 0.5 + 0.25*sin(p.x*1.9+1.7*sin(p.y*1.3+0.6)) + 0.25*sin(p.y*2.3-p.x*0.83+1.4*sin(p.x*1.1+2.0)); }
void main(){
  float r = length(vP.xz); if(r>uMap) discard;
  float f = fogOf(vP);
  // long swell running at the beach, broken up along the crest
  float warp = sm(vP.xz/vec2(120.0,60.0))*2.6 + sm(vP.xz/vec2(31.0,17.0))*0.7;
  float ph = vP.z/21.0 + warp - uTime*0.35; float px = fwidth(ph);
  float g = abs(fract(ph)-0.5); float crest = smoothstep(0.5-max(0.05,px*1.1), 0.5, g)*(1.0-smoothstep(0.22,0.65,px));
  crest *= smoothstep(0.42,0.75, sm(vP.xz/vec2(46.0,24.0)+uTime*0.05));
  vec3 col = vec3(0.0007,0.0014,0.0027) + LINE*crest*0.17;
  col += vec3(0.0010,0.0019,0.0032)*sm(vP.xz/vec2(260.0,90.0));
  col = mix(vec3(0.0011,0.0017,0.0028), col, f);
  col += scanLight(vP, 0.0)*mix(0.3,1.0,f)*0.8;
  gl_FragColor = vec4(col*uGain,1.0);
}`;
export const beachFrag = common + scanSurface + /* glsl */ `
varying vec3 vP;
void main(){
  float r = length(vP.xz); if(r>uMap) discard;
  float f = fogOf(vP); vec2 q = vP.xz/3.2; float px = max(fwidth(q.x),fwidth(q.y));
  vec2 c = floor(q); vec2 o = vec2(hash(c),hash(c+7.3))*0.5+0.25;
  float d = 1.0-smoothstep(0.07, 0.07+max(px,0.05), length(fract(q)-o));
  vec3 col = vec3(0.0052,0.0062,0.0078) + LINE*0.05*d*step(0.45,hash(c+3.1))*(1.0-smoothstep(0.25,0.7,px));
  col = mix(vec3(0.0011,0.0017,0.0028), col, f) + scanLight(vP, 0.0)*mix(0.3,1.0,f);
  gl_FragColor = vec4(col*uGain,1.0);
}`;
export const coastFrag = common + /* glsl */ `
varying vec3 vP; varying vec4 vI;
void main(){ if(length(vP.xz)>uMap) discard; float a = pow(1.0-abs(vI.x), 1.5); gl_FragColor = vec4(LINE*0.17*a*mix(0.2,1.0,fogOf(vP))*uGain, 1.0); }`;

export const roadFrag = common + shadowGlsl + scanSurface + /* glsl */ `
varying vec3 vP; varying vec4 vI;
void main(){
  float r = length(vP.xz); if(r>uMap) discard;
  float x = abs(vI.x)*vI.z*0.5;               // metres from centre
  float px = max(fwidth(vI.x*vI.z*0.5), 1e-4);
  float edge = 1.0-smoothstep(px*0.6, px*1.7, abs(x-(vI.z*0.5-px)));
  float c = vI.w; float f = fogOf(vP);
  float sh = shadowAt(vP, vec3(0.0,1.0,0.0));
  float thin = clamp(vI.z/px/5.0, 0.0, 1.0);
  vec3 fill = vec3(0.0030,0.0044,0.0068)*(0.45+0.75*sh)*(0.8+c*0.45);
  float dash = step(0.5, fract(vI.y/10.0))*(1.0-smoothstep(max(0.09,px*0.5), max(0.18,px*1.3), x))*step(1.5,c);
  vec3 col = fill + LINE*(edge*(0.018+0.03*c)*mix(0.45,1.0,thin) + dash*0.06*thin);
  col += LINE*0.3*exp(-abs(r-uMap)/50.0)*edge*step(uMap,1e5);
  col = mix(vec3(0.0011,0.0017,0.0028), col, f);
  col = arrive(col, scanLight(vP, 0.0)*mix(0.3,1.0,f), vP, vP.xz);
  gl_FragColor = vec4(col*uGain, 1.0);
}`;

export const railFrag = common + scanSurface + /* glsl */ `
varying vec3 vP; varying vec4 vI;
void main(){
  float r = length(vP.xz); if(r>uMap) discard;
  float x = abs(vI.x)*vI.z*0.5; float px = max(fwidth(vI.x*vI.z*0.5), 1e-4); float f = fogOf(vP);
  float rail = 1.0-smoothstep(max(0.07,px*0.5), max(0.13,px*1.2), abs(x-0.53));
  float py = fwidth(vI.y/0.8);
  float tie = step(x,1.05)*smoothstep(0.55,0.6,fract(vI.y/0.8))*(1.0-smoothstep(0.2,0.6,py));
  vec3 col = vec3(0.0024,0.0032,0.0048) + LINE*(rail*0.34 + tie*0.028);
  col += LINE*0.3*exp(-abs(r-uMap)/50.0)*step(uMap,1e5);
  col = mix(vec3(0.0011,0.0017,0.0028), col, max(f,0.12));
  col += scanLight(vP, 0.0)*mix(0.3,1.0,f);
  gl_FragColor = vec4(col*uGain,1.0);
}`;

export const trainVert = common + /* glsl */ `
varying vec3 vP, vL, vN;
void main(){ vL = position; vN = normal; vec4 w = instanceMatrix*vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const trainFrag = common + scanSurface + /* glsl */ `
varying vec3 vP, vL, vN;
void main(){
  vec3 h = vec3(9.75,1.75,1.45); vec3 e = h-abs(vL); vec3 fw = max(fwidth(vL), 1e-4)*1.1;
  vec3 k = 1.0-smoothstep(fw*0.5, fw*1.6, e);
  vec3 an = abs(vN); float edge = max(max(k.x*(1.0-an.x), k.y*(1.0-an.y)), k.z*(1.0-an.z));
  float side = an.z; float f = fogOf(vP);
  float win = side*step(0.05,vL.y)*step(vL.y,0.95)*step(0.16,fract(vL.x/2.44+0.5))*step(abs(vL.x),9.0);
  vec3 col = vec3(0.004,0.0055,0.008)*(0.5+an.y*1.4) + vec3(0.55,0.66,0.8)*win*0.75 + LINE*edge*0.6;
  col = col*mix(0.15,1.0,f) + scanLight(vP, side)*0.8;
  gl_FragColor = vec4(col*uGain,1.0);
}`;

export const dotVert = common + /* glsl */ `
attribute vec2 aD; uniform vec2 uRes; uniform float uPx; varying float vA;
void main(){
  vec4 c = projectionMatrix*viewMatrix*vec4(position,1.0);
  float ppm = projectionMatrix[1][1]*uRes.y*0.5/max(c.w,0.1);
  float want = aD.x*2.0*ppm; float s = clamp(want, uPx*1.5, uPx*4.6);
  vA = aD.y*clamp(want/s*1.6, 0.22, 1.0)*fogOf(position)*step(length(position.xz), uMap);
  gl_PointSize = s; c.z -= 0.0002*c.w; gl_Position = c;
}`;
export const dotFrag = common + /* glsl */ `
varying float vA;
void main(){ float d = length(gl_PointCoord-0.5); float a = 1.0-smoothstep(0.32,0.5,d); gl_FragColor = vec4(vec3(0.72,0.88,1.0)*vA*1.15*uGain, a); }`;

export const quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }`;
export const copyFrag = `precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform float uK; void main(){ gl_FragColor = vec4(min(texture2D(tA,vUv).rgb, vec3(12.0))*uK, 1.0); }`;
export const downFrag = `precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uT; uniform float uFirst;
vec3 s(vec2 o){ vec3 c = texture2D(tA, vUv+o*uT).rgb; if(uFirst>0.5){ float l = max(c.r,max(c.g,c.b)); c *= smoothstep(0.12,0.9,l); c = min(c, vec3(5.0)); } return c; }
void main(){ vec3 c = s(vec2(0.0))*0.25; c += (s(vec2(1.0,1.0))+s(vec2(-1.0,1.0))+s(vec2(1.0,-1.0))+s(vec2(-1.0,-1.0)))*0.125; c += (s(vec2(2.0,0.0))+s(vec2(-2.0,0.0))+s(vec2(0.0,2.0))+s(vec2(0.0,-2.0)))*0.0625; gl_FragColor = vec4(c,1.0); }`;
export const upFrag = `precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uT; uniform float uK;
void main(){ vec3 c = texture2D(tA,vUv).rgb*4.0; vec2 e=vec2(1.0,0.0);
 c += (texture2D(tA,vUv+uT*e.xy).rgb+texture2D(tA,vUv-uT*e.xy).rgb+texture2D(tA,vUv+uT*e.yx).rgb+texture2D(tA,vUv-uT*e.yx).rgb)*2.0;
 c += texture2D(tA,vUv+uT).rgb+texture2D(tA,vUv-uT).rgb+texture2D(tA,vUv+uT*vec2(1.0,-1.0)).rgb+texture2D(tA,vUv+uT*vec2(-1.0,1.0)).rgb;
 gl_FragColor = vec4(c/16.0*uK,1.0); }`;
export const finalFrag = `precision highp float; varying vec2 vUv; uniform sampler2D tA, tB; uniform float uSeed, uGlitch, uFade, uRush;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 g(vec2 u){ return texture2D(tA,u).rgb + texture2D(tB,u).rgb*0.55; }
void main(){
  vec2 u = vUv; vec2 c = u-0.5;
  // cut glitch: lens bulge and slice offsets, a few frames only
  u = 0.5 + c*(1.0-uGlitch*0.22*(0.6-dot(c,c)*1.6));
  float sl = floor(u.y*42.0); u.x += uGlitch*(h(vec2(sl,uSeed))-0.5)*0.05*step(0.62,h(vec2(uSeed,sl)));
  c = u-0.5; float r2 = dot(c,c);
  vec2 ca = c*(r2*0.0042 + uGlitch*0.018);
  vec3 col = vec3(g(u+ca).r, g(u).g, g(u-ca).b);
  if(uRush > 0.001){ // speed: the frame edge smears outwards, the centre stays sharp
    vec3 a = vec3(0.0); float j = h(gl_FragCoord.xy+uSeed), k = uRush*0.2*smoothstep(0.015,0.3,r2);
    for(int i=0;i<18;i++){ vec2 q = 0.5+c*(1.0-k*(float(i)+j)/18.0); a += vec3(g(q+ca*(1.0+uRush*2.0)).r, g(q).g, g(q-ca*(1.0+uRush*2.0)).b); }
    col = mix(col, a/18.0, smoothstep(0.015,0.08,r2));
  }
  col *= mix(1.0, 0.36, smoothstep(0.12,0.56,r2));
  col = col*1.12; col = col/(1.0+max(max(col.r,col.g),col.b)*0.42)*1.16;
  col = mix(col, vec3(dot(col,vec3(0.3,0.5,0.2))), -0.04);
  col = pow(max(col,0.0), vec3(1.0/2.2));
  float n = h(gl_FragCoord.xy+uSeed*17.3)+h(gl_FragCoord.xy*1.31+uSeed*7.7)-1.0;
  col += n*0.016;
  col *= 1.0-0.035*step(0.5,fract(gl_FragCoord.y/3.0));
  gl_FragColor = vec4(col*uFade,1.0);
}`;
