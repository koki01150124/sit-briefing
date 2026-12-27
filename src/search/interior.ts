import * as THREE from 'three';
import {applyPose} from '../scene/camera.ts';
import {type buildCity, lineGeometry} from '../scene/city.ts';
import * as S from '../scene/shaders.ts';
import {lerp, ramp} from '../timeline.ts';
import {STOREY, bodyScan, scansAt, searchGlitch, searchPose, seenAt, shells, shotOf} from './director.ts';
import {PEOPLE, TARGET, buildPeople, buildRoom, storeyLines} from './room.ts';
import * as R from './shaders.ts';
import {CUE} from './timeline.ts';

/** When the room lights up on the ground floor. */
export const ZONE = CUE.lift + 0.85;
type Uniforms = Record<string, THREE.IUniform>;
/** Building 1 as a separate object: solid for the city shots, opened up for the search. */
export class Interior {
	private solid: THREE.Object3D[] = [];
	private shell: {cut: THREE.Vector4; o: THREE.Object3D[]}[] = [];
	private room: THREE.Object3D[] = [];
	private own: Uniforms = {
		uRoom: {value: 1}, uZone: {value: 0}, uTarget: {value: new THREE.Vector4(TARGET.u, TARGET.v, 0, 0)},
		uBody: {value: -9}, uLock: {value: 0}, uHeat: {value: 0}, uSeen: {value: PEOPLE.map(() => 0)},
	};
	constructor(b1: ReturnType<typeof buildCity>, private u: Uniforms, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial,
		add: (o: THREE.Object3D, order: number) => void, cast: (o: THREE.Object3D) => void) {
		const lineOpt = {transparent: true, depthWrite: false};
		const make = (g: THREE.BufferGeometry, v: string, f: string, order: number, extra?: Uniforms, o: THREE.ShaderMaterialParameters = {}, points = false) => {
			const m = mat(v, f, o);
			if (extra) m.uniforms = {...u, ...extra};
			const x = points ? new THREE.Points(g, m) : new THREE.Mesh(g, m);
			add(x, order); return x;
		};
		this.solid = [make(b1.geo, S.cityVert, S.cityFrag, 0), make(b1.lines, S.lineVert, S.lineFrag, 3, undefined, lineOpt)];
		cast(new THREE.Mesh(b1.geo, mat(S.cityVert, S.depthFrag)));
		[0, 1, 2, 3].forEach((i) => {
			const cut = new THREE.Vector4(i * STOREY, i === 3 ? 99 : (i + 1) * STOREY, 0, 0), own = {uCut: {value: cut}};
			const ring = lineGeometry(...storeyLines(i === 3 ? [i * STOREY] : [i * STOREY + 0.02, (i + 1) * STOREY]));
			this.shell.push({cut, o: [make(b1.geo, R.shellVert, R.shellFrag, 0, own), make(b1.lines, R.shellLineVert, R.shellLineFrag, 3, own, lineOpt), make(ring, R.shellLineVert, R.shellLineFrag, 3, own, lineOpt)]});
		});
		const r = buildRoom();
		this.room = [
			make(r.floor, R.floorVert, R.floorFrag, 0, this.own), make(r.geo, R.roomVert, R.roomFrag, 0, this.own),
			make(lineGeometry(...r.lines), S.lineVert, S.lineFrag, 3, undefined, lineOpt),
			make(buildPeople(), R.peopleVert, R.peopleFrag, 4, this.own, {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}, true),
		];
		this.close();
	}
	/** Plain closed building. */
	close() {
		this.whole();
		this.u.uPeel.value = 0;
		for (const o of this.solid) o.visible = true;
		for (const o of [...this.shell.flatMap((s) => s.o), ...this.room]) o.visible = false;
	}
	private whole() { this.own.uHeat.value = 0; this.shell.forEach(({cut}, i) => { cut.y = i === 3 ? 99 : (i + 1) * STOREY; }); }
	/** Seen from the air with everything above `plane` taken away, the people as warm bodies. */
	through({plane, zone, seen}: {plane: number; zone: number; seen: number[]}) {
		this.whole(); this.u.uPeel.value = 0;
		for (const o of [...this.solid]) o.visible = false;
		this.shell.forEach(({cut, o}, i) => { cut.z = cut.w = 0; cut.y = Math.min(cut.y, plane); for (const x of o) x.visible = plane > i * STOREY + 0.05; });
		for (const o of this.room) o.visible = true;
		this.own.uZone.value = zone; this.own.uSeen.value = seen; this.own.uBody.value = -9; this.own.uLock.value = 0; this.own.uHeat.value = 1; (this.own.uTarget.value as THREE.Vector4).z = 0;
	}
	open(t: number, cam: THREE.PerspectiveCamera) {
		this.whole();
		const u = this.u, shot = shotOf(t).id;
		const pose = searchPose(t);
		applyPose(cam, pose);
		cam.near = 0.2; cam.updateProjectionMatrix();
		u.uTime.value = t; u.uCam.value.copy(cam.position);
		u.uPeel.value = ramp(t, CUE.lift + 0.1, CUE.lift + 0.75);
		const lifted = t >= CUE.lift;
		for (const o of this.solid) o.visible = !lifted;
		shells(t).forEach((s, i) => { this.shell[i].cut.z = s.lift; this.shell[i].cut.w = s.gone; for (const o of this.shell[i].o) o.visible = lifted && s.gone < 1; });
		for (const o of this.room) o.visible = lifted;
		// the town sinks into the dark as we go in
		u.uFog.value = lerp(lerp(1 / 900, 1 / 80, ramp(t, CUE.lift + 0.1, CUE.cut5)), 1 / 34, ramp(t, CUE.cut6 - 0.5, CUE.cut6 + 0.3));
		u.uLine.value = lerp(0.6, 0.5, ramp(t, CUE.cut6 - 0.5, CUE.cut6 + 0.3));
		u.uGain.value = lerp(1.25, 1.35, ramp(t, CUE.lift, CUE.cut5));
		u.uClimb.value = 1;
		const s = scansAt(t);
		u.uScan.value[0].set(s.x, s.z, s.r, s.r > 0 ? (shot === 6 ? 0.4 : 1) : 0); u.uScan.value[1].set(0, 0, -1, 0);
		this.own.uZone.value = shot === 4 ? ramp(t, ZONE, ZONE + 0.15) * (1 - 0.35 * ramp(t, ZONE + 0.15, ZONE + 0.7)) : shot === 5 ? 0.3 * (1 - ramp(t, CUE.cut5 + 0.15, CUE.cut5 + 0.6)) : 0;
		(this.own.uSeen.value as number[]).forEach((_, i, a) => { a[i] = Math.max(0, (t - seenAt[i]) / 0.35); });
		this.own.uBody.value = bodyScan(t);
		this.own.uLock.value = ramp(t, CUE.locked, CUE.locked + 0.12);
		(this.own.uTarget.value as THREE.Vector4).z = this.own.uLock.value;
	}
	shotEnd(t: number) { return shotOf(t).end; }
	glitch(t: number) { return searchGlitch(t); }
	fade(t: number) { return t >= CUE.blackout ? 0 : 1; }
}
