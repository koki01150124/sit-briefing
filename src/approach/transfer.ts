/**
 * Two scans for everything in Shibuya. Behind the first a surface is a crowd of points that are still being sent: they sit a
 * little off, change every other frame, whole packets are missing. The second one lays the finished surface over them.
 * THE RULE FOR EVERY SCAN, at every scale: it starts in one point and runs over the surface of things. Its front lies where the way
 * over the surface is equally long: along the ground, up and down the land, up the wall from its foot, on over the roof. Never a shape laid over the picture.
 * uPass = how long the way of the two scans is by now, uBand = metres that still glow behind them, uUp = weight of a metre of wall, uTick = changes every second frame.
 */
/** Under the camera at the moment the assembly starts (path.ts, `over`): the point where the scans of the assembly start, so that they run into the picture at its lower edge and away to the horizon. */
export const FROM: [number, number] = [212, 742];
export const fromHere = (x: number, z: number) => Math.hypot(x - FROM[0], z - FROM[1]);
export const fromGlsl = `float fromHere(vec2 p){ return length(p-vec2(${FROM[0].toFixed(1)},${FROM[1].toFixed(1)})); }\n`;
/** For vertex and fragment shaders alike. */
export const passGlsl = fromGlsl + /* glsl */ `
uniform vec2 uPass; uniform float uTick, uBand, uUp;
// the way over the surface to p, which lies y over the ground: along the land and up what stands on it
float wayTo(float flat_, vec3 p, float y, float up){ return flat_+0.6*abs(p.y-y)+up*max(y,0.0); }
float reachOf(vec3 p, float y){ return wayTo(fromHere(p.xz),p,y,uUp); }
float behind(float f, float d, float w){ return step(d,f)*exp(-max(f-d,0.0)/w)*step(f,1e5); }
`;
/** One more scan over what already stands. uWave = where it starts (x, z), length of its way, metres that glow behind it; uWaveK = strength, weight of a metre of wall. m = metres on the surface. */
export const waveGlsl = /* glsl */ `
uniform vec4 uWave; uniform vec2 uWaveK;
vec3 wave(vec3 p, float y, vec2 m){
  float d = wayTo(length(p.xz-uWave.xy),p,y,uWaveK.y), px = clamp(fwidth(d),1e-3,uWave.w), pm = max(max(fwidth(m.x),fwidth(m.y)),1e-4), x = uWave.z-d, b = uWave.w;
  if(uWaveK.x<=0.0 || x<-px*2.0) return vec3(0.0);
  float w = max(px*1.2,b*0.018), line = 1.0-smoothstep(w*0.5,w*1.5,abs(x)), tail = step(0.0,x)*exp(-x/b);
  float s = b*0.16, q = abs(fract(x/s)-0.5)*s, iso = smoothstep(s*0.5-max(px*1.4,s*0.10),s*0.5,q)*(1.0-smoothstep(0.18,0.45,px/s)); // rings of equal way
  float c = b*0.045; vec2 g = fract(m/c)-0.5; float dots = (1.0-smoothstep(0.10,0.10+max(pm/c,0.10),length(g)))*(1.0-smoothstep(0.15,0.4,pm/c)); // the points at which it reads
  return (vec3(1.0,0.46,0.18)*line*1.5 + HOT*tail*(0.13+0.75*iso+1.1*dots))*uWaveK.x;
}
`;
export const transferGlsl = passGlsl + waveGlsl + /* glsl */ `
// m = metres on the surface, px = metres of it in a pixel, k = 0 just sent .. 1 nearly there; x = the point, y = whether it is a hot one
vec2 cloud(vec2 m, float px, float k){
  float cell = max(0.7, exp2(ceil(log2(max(px,1e-3)*4.2)))); vec2 g = m/cell, id = floor(g);
  vec2 still = vec2(cellHash(id+3.1),cellHash(id+91.7))-0.5, shake = vec2(cellHash(id+uTick*5.3),cellHash(id+uTick*2.9+40.0))-0.5;
  float d = length(fract(g)-0.5-still*0.45-shake*0.5*(1.0-0.6*k))*cell/max(px,1e-3);
  float keep = step(cellHash(id+uTick*7.31), mix(0.42,0.92,k))*step(mix(0.38,0.04,k), cellHash(floor(id/vec2(9.0,3.0))+uTick*3.17+50.0));
  return vec2((1.0-smoothstep(0.75,1.6,d))*keep*(0.45+0.75*cellHash(id+17.0)), step(0.955,cellHash(id+uTick*1.7+9.0)));
}
vec3 sent(vec2 m, float r, float lum){
  float px = max(length(dFdx(m)),length(dFdy(m))), k = clamp((uPass.x-r)/420.0,0.0,1.0); vec2 c = cloud(m,px,k);
  return (LINE*0.42*lum*(1.0-c.y) + HOT*1.5*c.y)*c.x + HOT*behind(uPass.x,r,uBand)*(0.16+1.6*c.x);
}
// the edge of the second scan
vec3 settle(float r){ float px = max(fwidth(r),1e-3); return px>40.0 ? vec3(0.0) : vec3(1.0,0.42,0.16)*behind(uPass.y,r,max(2.0,px*1.6))*0.8 + HOT*behind(uPass.y,r,uBand*0.7)*0.07; }
`;
/** Cars, buses and trains: boxes; uHalf = half their size. */
export const boxVert = (common: string) => common + /* glsl */ `
uniform vec3 uHalf; varying vec3 vP, vL, vN; varying float vS;
void main(){ vL = position*uHalf; vN = normal; vS = float(gl_InstanceID); vec4 w = instanceMatrix*vec4(vL,1.0); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const boxFrag = (common: string) => common + transferGlsl + /* glsl */ `
uniform vec3 uHalf; uniform float uTown, uKindOf; varying vec3 vP, vL, vN; varying float vS;
void main(){
  float r = reachOf(vP,0.0); if(r>uPass.x) discard;
  vec3 an = abs(vN), e = uHalf-abs(vL), fw = max(fwidth(vL),1e-4)*1.1, q = 1.0-smoothstep(fw*0.5,fw*1.6,e);
  float edge = max(max(q.x*(1.0-an.x),q.y*(1.0-an.y)),q.z*(1.0-an.z)), px = max(fw.x,fw.z); vec3 c;
  if(r>uPass.y){
    vec2 m = an.y>0.5 ? vL.xz : an.z>0.5 ? vL.xy : vL.zy; m += vS*13.0; c = sent(m*2.2,r,2.4) + HOT*edge*0.5*step(0.35,cellHash(floor(vL.xy*1.5)+uTick*3.0+vS));
  } else {
    float win = uKindOf>0.5 ? an.z*step(0.05,vL.y)*step(vL.y,0.95)*step(0.16,fract(vL.x/2.44+0.5)) : (1.0-an.y)*step(0.1*uHalf.y,vL.y)*step(vL.y,0.75*uHalf.y);
    c = vec3(0.020,0.025,0.032)*(0.35+an.y*1.5)*(1.0-0.0) + vec3(0.55,0.66,0.8)*win*(uKindOf>0.5?0.75:0.05) + LINE*edge*(uKindOf>0.5?0.55:0.45);
    if(uKindOf<0.5) c += an.x*(vN.x>0.0 ? vec3(0.8,0.9,1.0) : vec3(1.0,0.10,0.03))*step(0.45*uHalf.z,abs(vL.z))*step(vL.y,0.0)*0.9;
    c += settle(r);
  }
  gl_FragColor = vec4(c*uTown*mix(0.15,1.0,fogOf(vP)),1.0);
}`;
