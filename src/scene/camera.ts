import * as THREE from 'three';
import type {Site} from '../sites/types.ts';
import {SHOTS, clamp01, shotAt} from '../timeline.ts';

export type Pose = {pos: THREE.Vector3; target: THREE.Vector3; fov: number; roll: number};

export const poseAt = (t: number, site: Site): Pose => {
	const s = shotAt(t);
	const def = SHOTS.find((x) => x.id === s.id)!;
	const pose = site.shots[s.id](clamp01((t - def.start) / (def.end - def.start)));
	// handheld micro drift
	const a = pose.pos.distanceTo(pose.target) * 0.0011;
	pose.target.x += Math.sin(t * 1.7) * a;
	pose.target.y += Math.sin(t * 2.3 + 1) * a * 0.7;
	return pose;
};

export const applyPose = (cam: THREE.PerspectiveCamera, p: Pose) => {
	cam.fov = p.fov;
	cam.position.copy(p.pos);
	// near-vertical view needs a stable up vector
	const dir = p.target.clone().sub(p.pos).normalize();
	cam.up.set(0, 1, 0);
	if (Math.abs(dir.y) > 0.9999) cam.up.set(0, 0, -1);
	cam.lookAt(p.target);
	cam.rotateZ(THREE.MathUtils.degToRad(p.roll));
	cam.near = Math.max(1, p.pos.y * 0.04);
	cam.far = 7000;
	cam.updateProjectionMatrix();
	cam.updateMatrixWorld();
};
