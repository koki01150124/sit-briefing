/**
 * Two scans for everything in Shibuya. Behind the first a surface is a crowd of points that are still being sent: they sit a
 * little off, change every other frame, whole packets are missing. The second one lays the finished surface over them.
 * They run from FROM, at the lower edge of the picture, away from the camera. uPass = how far the two have come (metres from there; they climb the walls as well), uTick = changes every second frame.
 */
/** East, south of the station: where the scans start. */
export const FROM: [number, number] = [291, 409];
export const fromHere = (x: number, z: number) => Math.hypot(x - FROM[0], z - FROM[1]);
export const fromGlsl = `float fromHere(vec2 p){ return length(p-vec2(${FROM[0].toFixed(1)},${FROM[1].toFixed(1)})); }\n`;
/** For vertex and fragment shaders alike. */
export const passGlsl = fromGlsl + /* glsl */ `
uniform vec2 uPass; uniform float uTick;
float reachOf(vec3 p, float y){ return fromHere(p.xz)+0.7*max(y,0.0); }
float behind(float f, float d, float w){ return step(d,f)*exp(-max(f-d,0.0)/w)*step(f,1e5); }
`;
export const transferGlsl = passGlsl + /* glsl */ `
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
  return (LINE*0.42*lum*(1.0-c.y) + HOT*1.5*c.y)*c.x + HOT*behind(uPass.x,r,16.0)*(0.10+1.6*c.x);
}
// the edge of the second scan
vec3 settle(float r){ float px = max(fwidth(r),1e-3); return px>40.0 ? vec3(0.0) : vec3(1.0,0.42,0.16)*behind(uPass.y,r,max(2.0,px*1.6))*0.8 + HOT*behind(uPass.y,r,24.0)*0.035; }
`;
/** Cars, buses and trains: boxes; uHalf = half their size. */
export const boxVert = (common: string) => common + /* glsl */ `
uniform vec3 uHalf; varying vec3 vP, vL, vN; varying float vS;
void main(){ vL = position*uHalf; vN = normal; vS = float(gl_InstanceID); vec4 w = instanceMatrix*vec4(vL,1.0); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const boxFrag = (common: string) => common + transferGlsl + /* glsl */ `
uniform vec3 uHalf; uniform float uTown, uKindOf; varying vec3 vP, vL, vN; varying float vS;
void main(){
  float r = fromHere(vP.xz); if(r>uPass.x) discard;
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
