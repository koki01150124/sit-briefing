import * as THREE from 'three';
import {applyPose} from '../scene/camera.ts';
import {lineGeometry} from '../scene/city.ts';
import * as S from '../scene/shaders.ts';
import {peopleFrag} from '../search/shaders.ts';
import {ramp} from '../timeline.ts';
import {M} from '../mission/timeline.ts';
import {SIGNS, buildCrowd, buildStation, drawSign} from './model.ts';
import {P, skin, speed, stationPose, waved} from './path.ts';
import * as R from './shaders.ts';

/** The station from the inside. While it is open, the PLATEAU blocks standing in its place are hidden (`blocks`). */
export class Station {
	private inner: THREE.Object3D[] = []; private skin = {value: new THREE.Vector3(2, 2, 1)};
	constructor(private blocks: THREE.Object3D[], private u: Record<string, THREE.IUniform>, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial, add: (o: THREE.Object3D, order: number) => void) {
		const o0 = P(0, 0, 0), o1 = P(1, 0, 0), soft = {transparent: true, depthWrite: false};
		const put = (o: THREE.Mesh | THREE.Points, order: number, extra: Record<string, THREE.IUniform> = {}) => { (o.material as THREE.ShaderMaterial).uniforms = {...u, ...extra}; add(o, order); this.inner.push(o); };
		const m = buildStation();
		put(new THREE.Mesh(m.geo, mat(R.vert, R.frag)), 0, {uSkin: this.skin, uFrame: {value: new THREE.Vector4(o0.x, o0.z, o1.x - o0.x, o0.z - o1.z)}});
		put(new THREE.Mesh(lineGeometry(...m.lines), mat(S.lineVert, S.lineFrag, soft)), 3);
		for (const s of SIGNS) { const {geo, tex} = drawSign(s); put(new THREE.Mesh(geo, mat(R.signVert, R.signFrag, {side: THREE.FrontSide})), 1, {tSign: {value: tex}}); }
		put(new THREE.Points(buildCrowd(), mat(R.crowdVert, peopleFrag, {...soft, blending: THREE.AdditiveBlending})), 4);
		this.close();
	}
	close() { for (const o of this.inner) o.visible = false; for (const o of this.blocks) o.visible = true; }
	open(T: number, cam: THREE.PerspectiveCamera) {
		for (const o of this.inner) o.visible = true; for (const o of this.blocks) o.visible = false;
		const u = this.u; applyPose(cam, stationPose(T)); cam.near = 0.1; cam.updateProjectionMatrix();
		u.uTime.value = T; u.uCam.value.copy(cam.position); u.uRise.value = u.uMap.value = 1e6;
		// same light as the ride at the end, so the change of model is not seen
		const out = ramp(T, M.ride - 1.2, M.ride - 0.1);
		u.uFog.value = 1 / 60 + (1 / 900 - 1 / 60) * out ** 2; u.uLine.value = 0.6 + 0.4 * out; u.uGain.value = 1.35 - 0.1 * out; u.uClimb.value = 1;
		this.skin.value.set(...skin(T)); const drawn = this.skin.value.y; u.uLine.value *= drawn === 0 ? 1.35 : drawn === 1 ? 0.22 : 1;
		const p = P(-58, 0, 0), r = waved(T); // the wave gets away from the camera and is never cut off
		u.uScan.value[0].set(p.x, p.z, r, r > 0 ? 0.38 : 0); u.uScan.value[1].set(0, 0, -1, 0);
	}
	rush(T: number) { return Math.min(0.3, Math.max(0, speed(T) - 14) / 60); }
}
