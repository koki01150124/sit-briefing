/** Places on the globe in metres round Shibuya station: x east, y up, z south, the globe hanging below. */
import * as THREE from 'three';

/** The scramble crossing side of Shibuya station. */
export const LAT = 35.6585, LON = 139.7013;
export const R = 6371000;
const rad = Math.PI / 180, s0 = Math.sin(LAT * rad), c0 = Math.cos(LAT * rad);
/** Point over a place, `h` metres up. */
export const spot = (lat: number, lon: number, h = 0): [number, number, number] => {
	const a = lat * rad, b = (lon - LON) * rad, r = R + h, ca = Math.cos(a), sa = Math.sin(a), k = ca * Math.cos(b);
	return [r * ca * Math.sin(b), r * (s0 * sa + c0 * k) - R, -r * (c0 * sa - s0 * k)];
};
/** Moves a local frame (x east, z south, as the campus data) standing at a place into the frame of Shibuya. */
export const frameAt = (lat: number, lon: number) => {
	const o = new THREE.Vector3(...spot(lat, lon)), up = new THREE.Vector3(...spot(lat, lon, 1000)).sub(o).normalize();
	const south = new THREE.Vector3(...spot(lat - 0.001, lon)).sub(o); south.addScaledVector(up, -south.dot(up)).normalize();
	return new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, south).normalize(), up, south).setPosition(o);
};
/** Up at a point of the frame. */
export const upAt = (p: THREE.Vector3) => new THREE.Vector3(p.x, p.y + R, p.z).normalize();
export const altitude = (p: THREE.Vector3) => Math.hypot(p.x, p.y + R, p.z) - R;
/** Latitude and longitude under a point. */
export const under = (p: THREE.Vector3): [number, number] => {
	const u = upAt(p), n = u.y * s0 - u.z * c0, q = u.y * c0 + u.z * s0;
	return [Math.asin(n) / rad, LON + Math.atan2(u.x, q) / rad];
};
