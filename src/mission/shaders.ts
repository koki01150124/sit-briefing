import {common} from '../scene/shaders.ts';
/** Routes on the map, drawn over the town. vI = side, metres along, width. uWay = drawn length, 0 dashed .. 1 solid white, strength. */
export const wayVert = common + /* glsl */ `
attribute vec4 aInfo; uniform vec3 uWay; varying vec4 vI; varying vec3 vP;
void main(){ vP = position; vI = aInfo; gl_Position = projectionMatrix*viewMatrix*vec4(position+vec3(0.0,2.0,0.0),1.0); }`;
export const wayFrag = common + /* glsl */ `
uniform vec3 uWay; varying vec4 vI; varying vec3 vP;
void main(){
  if(vI.y>uWay.x || uWay.z<=0.0) discard;
  float x = abs(vI.x), px = max(fwidth(vI.x),1e-4), w = mix(0.24,0.86,uWay.y);
  float core = 1.0-smoothstep(w-px,w+px,x);
  float dash = mix(step(fract(vI.y/46.0),0.58),1.0,uWay.y);
  float head = exp(-(uWay.x-vI.y)/50.0)*step(uWay.x,1e5);
  float run = uWay.y*exp(-abs(fract(vI.y/420.0-uTime*0.9)-0.5)*16.0);
  vec3 c = mix(vec3(0.55,0.66,0.82),vec3(0.80,0.88,0.98),uWay.y);
  gl_FragColor = vec4(mix(c,HOT*2.0,clamp(head+run*0.85,0.0,1.0)), core*dash*uWay.z);
}`;
/** Columns of height marks over the map. */
export const postVert = common + /* glsl */ `
uniform float uPosts, uPx; varying float vA;
void main(){ vec4 c = projectionMatrix*viewMatrix*vec4(position,1.0); vA = uPosts*exp(-position.y/170.0)*smoothstep(9000.0,1500.0,c.w); gl_PointSize = uPx*1.6; gl_Position = c; }`;
export const postFrag = `precision highp float; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.62,0.78,1.0)*0.55,vA*0.6); }`;

/** Camera modes in the final pass: uVis = mode before, mode now, progress of the change (block by block). */
export const patchVision = (f: string) => f
	.replace('uniform float uSeed,', 'uniform vec3 uVis; uniform float uSeed,')
	.replace('void main(){\n  vec2 u = vUv;', `vec2 cellOf(){ return floor(gl_FragCoord.xy/vec2(80.0,60.0)); }
float turn(){ vec2 q = cellOf(); return h(q*1.7+3.1)*0.8+h(floor(q/3.0)+11.0)*0.2; }
vec3 mode(vec3 x, vec3 plain, float id, float r2){
  if(id<0.5) return plain;
  float n = h(floor(gl_FragCoord.xy/2.0)+uSeed*9.0)-0.5;
  if(id<1.5){
    float l = clamp(pow(max(dot(x,vec3(0.36,0.46,0.18)),0.0)*4.2,0.42)*0.92-0.05+n*0.05,0.0,1.0);
    vec3 k = mix(vec3(0.015,0.01,0.08),vec3(0.27,0.03,0.50),smoothstep(0.0,0.30,l)); k = mix(k,vec3(0.86,0.15,0.30),smoothstep(0.28,0.55,l));
    k = mix(k,vec3(1.0,0.60,0.06),smoothstep(0.52,0.76,l)); return mix(k,vec3(1.0,0.98,0.80),smoothstep(0.76,0.98,l));
  }
  float l = pow(max(dot(x,vec3(0.3,0.5,0.2)),0.0)*5.0,0.5)*0.85+n*0.10; l *= 0.86+0.14*cos(gl_FragCoord.y*2.0944);
  return (mix(vec3(0.02,0.13,0.05),vec3(0.25,1.0,0.42),clamp(l,0.0,1.0))+vec3(0.5)*smoothstep(0.85,1.3,l))*(1.0-smoothstep(0.14,0.33,r2)*0.75);
}
void main(){
  vec2 u = vUv;`)
	.replace('vec2 u = vUv; vec2 c = u-0.5;', 'vec2 u = vUv; vec2 c = u-0.5;')
	.replace('  // cut glitch', '  if(uVis.z<1.0){ float q = turn()-uVis.z; u += (vec2(h(cellOf()+5.0),h(cellOf()+9.0))-0.5)*0.10*(1.0-smoothstep(0.0,0.16,abs(q))); c = u-0.5; }\n  // cut glitch')
	.replace('  col = col*1.12; col = col/', '  vec3 lin = col;\n  col = col*1.12; col = col/')
	.replace('  float n = h(gl_FragCoord.xy+uSeed*17.3)', '  if(uVis.x+uVis.y>0.5) col = mode(lin, col, turn()<uVis.z ? uVis.y : uVis.x, r2);\n  float n = h(gl_FragCoord.xy+uSeed*17.3)');
