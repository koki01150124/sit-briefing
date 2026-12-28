import * as THREE from 'three';
import {applyPose} from '../scene/camera.ts';
import {type buildCity, lineGeometry} from '../scene/city.ts';
import * as S from '../scene/shaders.ts';
import {lerp, ramp} from '../timeline.ts';
import {STOREY, bodyScan, scansAt, searchGlitch, searchPose, seenAt, shells, shotOf} from './director.ts';
import {OUTLINE, PEOPLE, TARGET, type Person, buildPeople, buildRoom, storeyLines} from './room.ts';
import * as R from './shaders.ts';
import {CUE} from './timeline.ts';

/** When the room lights up on the ground floor. */
export const ZONE = CUE.lift + 0.85;
type Uniforms = Record<string, THREE.IUniform>;
/** Another ground floor in place of the one of room.ts; `parts` = u0, u1, v0, v1 of what is lit on it. */
export type Floor = {room: ReturnType<typeof buildRoom>; people: Person[]; outline: number[][]; parts: number[][]};
/** Building 1 as a separate object: solid for the city shots, opened up for the search. */
export class Interior {
	private solid: THREE.Object3D[] = [];
	private shell: {cut: THREE.Vector4; o: THREE.Object3D[]}[] = [];
	private room: THREE.Object3D[] = [];
	private under: THREE.Object3D[] = [];
	private reach = {value: -1}; private shown = {value: 1}; private warm = {value: [] as number[]};
	private own: Uniforms = {
		uRoom: {value: 1}, uZone: {value: 0}, uTarget: {value: new THREE.Vector4(TARGET.u, TARGET.v, 0, 0)},
		uBody: {value: -9}, uLock: {value: 0}, uHeat: {value: 0}, uSeen: {value: PEOPLE.map(() => 0)}, uGather: {value: 0},
	};
	constructor(b1: ReturnType<typeof buildCity>, private u: Uniforms, mat: (v: string, f: string, o?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial,
		add: (o: THREE.Object3D, order: number) => void, cast: (o: THREE.Object3D) => void, laptop = true, other?: Floor) {
		const people = other?.people ?? PEOPLE, he = people[people.length - 1]; if (other) this.own.uTarget.value.set(he.u, he.v, 0, 0);
		const thin = (f: string) => (laptop ? f : S.thin(f)); // the long film has none of its own on the table
		const lineOpt = {transparent: true, depthWrite: false};
		const make = (g: THREE.BufferGeometry, v: string, f: string, order: number, extra?: Uniforms, o: THREE.ShaderMaterialParameters = {}, points = false) => {
			const m = mat(v, f, o);
			if (extra) m.uniforms = {...u, ...extra};
			const x = points ? new THREE.Points(g, m) : new THREE.Mesh(g, m);
			add(x, order); return x;
		};
		this.solid = [make(b1.geo, S.cityVert, S.cityFrag, 0), make(b1.lines, thin(S.lineVert), thin(S.lineFrag), 3, undefined, lineOpt)];
		cast(new THREE.Mesh(b1.geo, mat(S.cityVert, S.depthFrag)));
		[0, 1, 2, 3].forEach((i) => {
			const cut = new THREE.Vector4(i * STOREY, i === 3 ? 99 : (i + 1) * STOREY, 0, 0), own = {uCut: {value: cut}};
			const ring = lineGeometry(...storeyLines(i === 3 ? [i * STOREY] : [i * STOREY + 0.02, (i + 1) * STOREY]));
			this.shell.push({cut, o: [make(b1.geo, R.shellVert, R.shellFrag, 0, own), make(b1.lines, thin(R.shellLineVert), thin(R.shellLineFrag), 3, own, lineOpt), make(ring, thin(R.shellLineVert), thin(R.shellLineFrag), 3, own, lineOpt)]});
		});
		const r = other?.room ?? buildRoom(laptop);
		this.room = [
			make(r.floor, R.floorVert, other ? R.floorOf(other.parts) : R.floorFrag, 0, this.own), make(r.geo, R.roomVert, R.roomFrag, 0, this.own),
			make(lineGeometry(...r.lines), S.lineVert, S.lineFrag, 3, undefined, lineOpt),
			make(buildPeople(people), R.peopleVert, R.peopleFrag, 4, this.own, {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}, true),
		];
		// the ground floor drawn over whatever stands in front of it
		const over = {transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending}, [a, b, m] = storeyLines([0.02, STOREY], other?.outline ?? OUTLINE), [c, d, n] = r.lines;
		const all = [[a, c], [b, d], [m, n]].map(([p, q]) => Float32Array.from([...p, ...q])) as [Float32Array, Float32Array, Float32Array];
		this.under = [make(lineGeometry(...all), S.lineVert, R.underFrag, 8, {uReach: this.reach, uShown: this.shown}, over), make(buildPeople(people), R.peopleVert, R.peopleFrag, 9, {...this.own, uSeen: this.warm, uHeat: {value: 1}}, over, true)];
		this.close();
	}
	/** Something more that comes and goes with the room. */
	furnish(o: THREE.Object3D) { o.visible = false; this.room.push(o); }
	/** Closed, but its ground floor shows through roofs and walls, as far as `reach` metres from its middle. */
	beneath(reach: number, seen: number[]) {
		this.close(); this.reach.value = reach; this.shown.value = 1; this.warm.value = seen;
		for (const o of this.under) o.visible = true;
		this.own.uBody.value = -9; this.own.uLock.value = 0;
	}
	/** After `open`: the storeys that are still there, and what is left of the lines and warm points drawn over them. */
	enter(gone: number[], over: number) {
		this.shell.forEach(({cut, o}, i) => { cut.z = 0; cut.w = gone[i]; o.forEach((x, j) => { x.visible = gone[i] < 1 && j < 2; }); });
		this.reach.value = 1e3; this.shown.value = over; this.warm.value = PEOPLE.map(() => 1.4 * over);
		for (const o of this.under) o.visible = over > 0;
	}
	/** Plain closed building. */
	close() {
		this.whole();
		this.u.uPeel.value = 0;
		for (const o of this.solid) o.visible = true;
		for (const o of [...this.shell.flatMap((s) => s.o), ...this.room, ...this.under]) o.visible = false;
	}
	private whole() { for (const o of this.under) o.visible = false; this.own.uHeat.value = 0; this.own.uGather.value = 0; this.shell.forEach(({cut}, i) => { cut.y = i === 3 ? 99 : (i + 1) * STOREY; }); }
	/** Seen from the air with everything above `plane` taken away, the people as warm bodies. */
	through({plane, zone, seen}: {plane: number; zone: number; seen: number[]}) {
		this.whole(); this.u.uPeel.value = 0;
		for (const o of [...this.solid]) o.visible = false;
		this.shell.forEach(({cut, o}, i) => { cut.z = cut.w = 0; cut.y = Math.min(cut.y, plane); for (const x of o) x.visible = plane > i * STOREY + 0.05; });
		for (const o of this.room) o.visible = true;
		this.own.uZone.value = zone; this.own.uSeen.value = seen; this.own.uBody.value = -9; this.own.uLock.value = 0; this.own.uHeat.value = 1; (this.own.uTarget.value as THREE.Vector4).z = 0;
	}
	/** Its storeys lifted off one another, over the open ground floor. */
	apart(s: {lift: number; gone: number}[], peel: number, zone: number) {
		this.whole(); this.u.uPeel.value = peel;
		for (const o of this.solid) o.visible = false; for (const o of this.room) o.visible = true;
		this.shell.forEach(({cut, o}, i) => { cut.z = s[i].lift; cut.w = s[i].gone; for (const x of o) x.visible = s[i].gone < 1; });
		this.own.uZone.value = zone; this.own.uSeen.value = PEOPLE.map(() => 0); this.own.uBody.value = -9; this.own.uLock.value = 0; (this.own.uTarget.value as THREE.Vector4).z = 0;
	}
	/** After `open`: who is seen, and how far the one we look for has come together (gather 1 = scattered). */
	hunt(h: {seen: number[]; gather: number; lock: number; ring: number}) {
		this.own.uSeen.value = h.seen; this.own.uGather.value = h.gather; this.own.uLock.value = h.lock; this.own.uBody.value = -9; this.own.uZone.value = 0; (this.own.uTarget.value as THREE.Vector4).z = h.ring;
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
