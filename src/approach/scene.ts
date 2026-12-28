/** Globe, picture layers, the town of Shibuya in the making and the railway to Tsujido: a scene of its own, drawn by the city renderer. */
import * as THREE from 'three';
import {type CityData, type Path, buildCity, buildTraffic, lineGeometry, ribbons} from '../scene/city.ts';
import * as S from '../scene/shaders.ts';
import {mulberry} from '../scene/city.ts';
import {LAT, LON, R, altitude, spot} from './geo.ts';
import {CUM, FLY, LINE, aloft, applySky, approachPose, UP_WALLS, approachState, candidate, headAt, waveAt, wentAt} from './path.ts';
import {M} from '../mission/timeline.ts';
import {ramp, smooth} from '../timeline.ts';
import {CENTRE, Crowd} from './crowd.ts';
import {type Photo, groundFrag, photoAt, photoFrag, photoParts, photoVert} from './photo.ts';
import {type Hall, buildHall, hallFaceFrag, hallFaceVert, hallLineFrag, hallLineVert} from './hall.ts';
import {HOP, Pixels, hop, reading} from './pixels.ts';
import {pulseAt, pulseGlsl} from './pulse.ts';
import {type Street, buildStreet, joined} from './street.ts';
import {LAY, type Part, laidBlock, laidEdge, laidFlat, laidHall, laidLand, landing, layAt, parts} from './place.ts';
import {boxFrag, boxVert, passGlsl} from './transfer.ts';
import {cityE, cityQ, emitting, floorE, floorQ, frameE, frameQ, frameVertE, sheetQ, streetQ} from './quality.ts';
import {SHONAN_SHINJUKU, lightOf} from './linecolours.ts';
import {current, gone, pulled, straight} from './transit.ts';
import * as X from './shaders.ts';
import {type Relief, contourFrag, contourVert, contours, heightOf, liftGlsl, reliefAt, reliefUniforms, sheetFrag, sheetVert, wallFrag, wallVert} from './relief.ts';

export type Shibuya = CityData & {crossings: number[][]; relief: Relief; street: Street; hall: Hall};
/** scripts/build-network.ts: `d` = metres along the tracks from Shibuya; `c` = colour of the line; tracks = those on the ground in Shibuya; stations = lat, lon, metres. */
export type Network = {km: number; names: number; found: number; lines: {t: number; c: string; p: number[][]; d: number[]}[]; stations: number[][]; routes: {jp: string; change: string; m: number; p: number[][]; c: string[]}[]; tracks: {c: string; p: number[]}[]};
/** Pieces of the line behind a car. */
const TAIL = 5;
export type Pictures = Record<string, THREE.Texture>;
/** Picture layers from the ground tiles of GSI: zoom, first tile, tiles across and down. Below, the later ones lie on top. */
const TILES: [string, number, number, number, number, number][] = [['z10', 10, 905, 399, 8, 8], ['z12', 12, 3633, 1609, 8, 8], ['way', 14, 14535, 6450, 18, 25], ['z14', 14, 14546, 6449, 8, 8], ['z16', 16, 58196, 25808, 8, 8]];
export const FILES = ['night', 'day', 'japan', ...TILES.map((t) => t[0])];

const sheet = (nx: number, ny: number, at: (u: number, v: number) => [number, number]) => {
	const pos: number[] = [], uv: number[] = [], idx: number[] = [];
	for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny; pos.push(...spot(...at(u, v))); uv.push(u, 1 - v); }
	for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx);
	return g;
};
const mercator = (z: number, x: number, y: number): [number, number] => { const n = 2 ** z; return [(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI, (x / n) * 360 - 180]; };

/** For every point the colour of the nearest track that has a name. */
const tintOf = (at: ArrayLike<number>, tracks: Network['tracks']) => {
	const o = new Float32Array(at.length), light = tracks.map((t) => lightOf(t.c));
	for (let i = 0; i < at.length; i += 3) {
		let best = 1e12, c = light[0];
		tracks.forEach(({p}, n) => { for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2], az = p[k - 1], dx = p[k] - ax, dz = p[k + 1] - az, u = Math.min(1, Math.max(0, ((at[i] - ax) * dx + (at[i + 2] - az) * dz) / (dx * dx + dz * dz || 1))), d = (at[i] - ax - u * dx) ** 2 + (at[i + 2] - az - u * dz) ** 2; if (d < best) { best = d; c = light[n]; } } });
		o.set(c, i);
	}
	return o;
};

export class Approach {
	readonly sky = new THREE.Scene();
	/** what lies flat is drawn first, without depth; the buildings stand on it */
	readonly ground = new THREE.Scene();
	readonly town = new THREE.Scene();
	readonly shade = new THREE.Scene();
	/** the railways, over everything else */
	readonly net = new THREE.Scene();
	private found: {uHead: THREE.IUniform; uWay: THREE.IUniform; all: number}[] = [];
	private v: Record<string, THREE.IUniform>;
	private dots;
	private layers: THREE.ShaderMaterial[] = [];

	constructor(data: Shibuya, net: Network, pics: Pictures, private u: Record<string, THREE.IUniform>, better = false, plain = false, photo?: Photo) {
		const land = this.land = heightOf(data.relief);
		const v = this.v = {
			...reliefUniforms(data.relief),
			uCentre: {value: new THREE.Vector3(0, -R, 0)}, uEye: {value: new THREE.Vector3()}, uLight: {value: new THREE.Vector3()}, uNight: {value: 1}, uPhoto: {value: 1}, uAlt: {value: 1}, uStars: {value: 1},
			uF: {value: new THREE.Vector4()}, uG: {value: new THREE.Vector4()}, uRail: {value: 0}, uHall: {value: new THREE.Vector2()}, uTick: {value: 0}, uPulse: {value: new THREE.Vector4(0, -1, 0, 1)}, uPass: {value: new THREE.Vector2(1e6, 1e6)}, uBand: {value: 16}, uUp: {value: UP_WALLS}, uWave: {value: new THREE.Vector4(CENTRE[0], CENTRE[1], -1, 1)}, uWaveK: {value: new THREE.Vector2(0, 1)}, uTown: {value: 1}, uPunch: {value: 0}, uHead: {value: 0}, uWay: {value: 0}, uGo: {value: 0}, uPull: {value: 0}, uGone: {value: 0}, uSearch: {value: new THREE.Vector4()}, uRise: {value: 1e6}, uMap: {value: 1e6}, uBold: {value: 0}, uTop: {value: 0},
			uReal: {value: new THREE.Vector3()}, tWide: {value: null as THREE.Texture | null}, tNear: {value: null as THREE.Texture | null},
		};
		const mat = (vs: string, fs: string, own: Record<string, THREE.IUniform> = {}, o: THREE.ShaderMaterialParameters = {}) => { const m = new THREE.ShaderMaterial({vertexShader: vs, fragmentShader: better ? emitting(fs) : fs, side: THREE.DoubleSide, ...o}); m.uniforms = {...u, ...v, ...own}; return m; };
		const add = (s: THREE.Scene, o: THREE.Object3D, order: number) => { o.frustumCulled = false; o.renderOrder = order; s.add(o); };
		const flat = {depthTest: false, depthWrite: false, transparent: true}, glow = {...flat, blending: THREE.AdditiveBlending};
		// lines of many short pieces: the brightest counts, so that overlapping ends do not add up
		const top = {...flat, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor};

		// --- sky ---
		const rnd = mulberry(20261228), sp: number[] = [], ss: number[] = [];
		for (let i = 0; i < 2600; i++) { const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z) * 3e7; sp.push(r * Math.cos(a), z * 3e7, r * Math.sin(a)); const b = rnd() ** 5; ss.push(1.6 + 2.2 * b, 0.10 + 0.9 * b); }
		const stars = new THREE.BufferGeometry(); stars.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sp), 3)); stars.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(ss), 2));
		add(this.sky, new THREE.Points(stars, mat(X.starVert, X.starFrag, {}, glow)), 0);
		const shell = new THREE.SphereGeometry(R * 1.12, 128, 96); shell.translate(0, -R, 0); shell.setAttribute('aUv', shell.getAttribute('uv'));
		add(this.sky, new THREE.Mesh(shell, mat(X.earthVert, X.airFrag, {}, {...glow, side: THREE.BackSide})), 1);
		const layer = (g: THREE.BufferGeometry, tex: string, kind: number, order: number) => { const m = mat(X.earthVert, X.earthFrag, {tA: {value: pics[tex]}, tB: {value: pics.day}, uKind: {value: kind}, uShow: {value: 1}}, {...flat, side: THREE.FrontSide}); this.layers.push(m); add(this.sky, new THREE.Mesh(g, m), order); };
		layer(sheet(256, 128, (a, b) => [90 - 180 * b, a * 360 - 180]), 'night', 0, 2);
		layer(sheet(96, 80, (a, b) => [45.6585 - 20 * b, 127.7013 + 24 * a]), 'japan', 1, 3);
		TILES.forEach(([n, z, x, y, nx, ny], i) => layer(sheet(nx * 8, ny * 8, (a, b) => mercator(z, x + nx * a, y + ny * b)), n, 2, 4 + i));

		// --- town ---
		const [ROADS, THINGS, BLOCKS, LIFE] = this.pass.map((value, i) => ({uPass: {value}, uLay: {value: this.lay[(['roads', 'things', 'blocks', 'roads'] as const)[i]]}})), RAILS = {uLay: {value: this.lay.rails}}, HALL = {uLay: {value: this.lay.hall}}, LAND = {uLay: {value: this.lay.land}};
		const layers = contours(data.relief);
		// the layers hide what is behind them; what lies on the land is tested against them
		if (better) { const f = new THREE.PlaneGeometry(3200, 3200); f.rotateX(-Math.PI / 2); f.translate(0, -0.06, 0); this.floor = new THREE.Mesh(f, mat('varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }', plain ? floorE : floorQ, {}, {transparent: true})); add(this.ground, this.floor, -4); }
		const onLand = {...glow, depthTest: true};
		this.layered = [new THREE.Mesh(layers.sheets, mat(sheetVert, laidLand(better && !plain ? sheetQ : sheetFrag), {...LAND, uEvery: {value: data.relief.every}})), new THREE.Mesh(layers.walls, mat(wallVert, laidLand(wallFrag), LAND)), new THREE.Mesh(layers.lines, mat(contourVert, laidLand(contourFrag), LAND, {...top, depthTest: true}))];
		this.layered.forEach((o, i) => add(this.ground, o, i - 3));
		// everything flat lies on the land; long straight pieces are cut so that they can follow it
		const lay = (vs: string) => vs.replace('void main(){', `${liftGlsl}void main(){`).replace('vP = position;', 'vP = position; vP.y += land(position.xz);').replace('vec4(position,1.0)', 'vec4(vP,1.0)');
		const cut = (p: number[]) => { const o = [p[0], p[1]]; for (let i = 2; i < p.length; i += 2) { const n = Math.ceil(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 25); for (let k = 1; k <= n; k++) o.push(p[i - 2] + ((p[i] - p[i - 2]) * k) / n, p[i - 1] + ((p[i + 1] - p[i - 1]) * k) / n); } return o; };
		const plane = new THREE.PlaneGeometry(3200, 3200, 128, 128); plane.rotateX(-Math.PI / 2);
		const flatVert = lay(S.flatVert), gv = flatVert.replace('attribute vec4 aInfo;', '').replace('vI = aInfo;', '');
		add(this.ground, new THREE.Mesh(plane, mat(gv, X.ringFrag, {}, onLand)), 0);
		[0, 1, 2].forEach((c) => add(this.ground, new THREE.Mesh(parts(ribbons(data.roads.filter((r) => r.c === c).map((r) => ({...r, p: cut(r.p)})), 0), 45), mat(laidFlat(flatVert), landing(better ? streetQ : X.streetFrag, 'gl_FragColor'), ROADS, onLand)), 1 + c));
		add(this.ground, new THREE.Mesh(parts(ribbons(data.crossings.map((p) => ({p, w: 5, c: 0})), 0), 45), mat(laidFlat(flatVert), X.zebraFrag, THINGS, onLand)), 5);
		const track = ribbons(data.rails.map((p) => ({p: cut(p), w: 3.4, c: 0})), 0); track.setAttribute('aTint', new THREE.BufferAttribute(tintOf(track.getAttribute('position').array, net.tracks), 3));
		add(this.ground, new THREE.Mesh(parts(track, 70), mat(laidFlat(flatVert).replace('void main(){', 'attribute vec3 aTint; varying vec3 vTint; void main(){ vTint = aTint;'), landing(X.trackFrag, 'gl_FragColor', 1.5), RAILS, onLand)), 6);
		// the stations under and over the tracks, seen through the ground until the town stands
		const hall = buildHall(data.hall); add(this.ground, new THREE.Mesh(parts(hall.faces, 30), mat(laidFlat(hallFaceVert), hallFaceFrag, HALL, glow)), 6.2); add(this.ground, new THREE.Mesh(hall.lines, mat(laidHall(hallLineVert), hallLineFrag, {...HALL, uWide: {value: 1.15}}, top)), 6.4);
		const city = buildCity(data, undefined, land, plain, photo && new Set(photo.mesh.covered));
		const cityVert = S.cityVert.replace('attribute float aDist;', 'attribute float aDist, aLift; uniform float uRelief; varying float vLift;').replace('  vP = p;', '  vLift = aLift*uRelief; p.y += vLift; vP = p;'), street = buildStreet(data.street, land); for (const g of [city.geo, city.lines]) parts(g, 'number'); for (const g of [street.geo, street.lines]) parts(g, 24);
		const blockVert = plain ? cityVert.replace('void main(){', `uniform float uTick;${pulseGlsl}void main(){`).replace('p.y += vLift;', 'p.y += vLift; vec3 j = jolt(aDist,position.y,uTick); p.xz += j.xy; vJolt = j.z; vNum = aDist;').replace('attribute float aDist, aLift;', 'attribute float aDist, aLift; varying float vJolt, vNum;') : cityVert, still = {uPulse: {value: new THREE.Vector4(0, -1, 0, 1)}, uGhost: {value: 0}};
		const depth = `${S.common}${passGlsl}varying float vLift; varying vec3 vP; void main(){ if(reachOf(vP,vP.y-vLift)>uPass.y) discard; gl_FragColor = vec4(1.0); }`;
		add(this.town, new THREE.Mesh(city.geo, mat(laidBlock(blockVert), plain ? cityE : better ? cityQ : S.cityFrag.replaceAll('vP.y', '(vP.y-vLift)').replace('gl_FragColor = vec4(col*uGain, 1.0)', 'gl_FragColor = vec4(col*uGain*uTown, 1.0)').replace('uniform vec3 uSun;', 'uniform vec3 uSun; uniform float uTown; varying float vLift;'), {...BLOCKS, uGhost: {value: 0}})), 7);
		add(this.shade, new THREE.Mesh(city.geo, mat(laidBlock(cityVert), depth, BLOCKS)), 0); add(this.shade, new THREE.Mesh(street.geo, mat(laidBlock(cityVert), depth, THINGS)), 0);
		if (better) add(this.town, new THREE.Mesh(street.geo, mat(laidBlock(plain ? blockVert : cityVert), plain ? cityE : cityQ, {...THINGS, ...still})), 7);
		add(this.town, new THREE.Mesh(city.lines, mat(laidEdge(plain ? frameVertE : X.frameVert), landing(plain ? frameE : better ? frameQ : X.frameFrag, 'gl_FragColor', 5), plain ? {...BLOCKS, uGhost: {value: 0}} : {...BLOCKS, ...still}, {transparent: true, depthWrite: false})), 8);
		if (plain) { this.ghost = new THREE.Mesh(city.lines, mat(laidEdge(frameVertE), frameE, {...BLOCKS, uGhost: {value: 1}}, {transparent: true, depthWrite: false})); add(this.town, this.ghost, 8); }
		add(this.town, new THREE.Mesh(street.lines, mat(laidEdge(plain ? frameVertE : X.frameVert), landing(plain ? frameE : better ? frameQ : X.frameFrag, 'gl_FragColor', 5), {...THINGS, ...still}, {transparent: true, depthWrite: false})), 8);
		if (photo) {
			for (const [k, t] of Object.entries(photo.pics)) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.flipY = /^(wide|near)/.test(k); } // glTF counts from the top
			v.tWide.value = photo.pics['wide.jpg']; v.tNear.value = photo.pics['near.jpg'];
			const floor = new THREE.Mesh(plane, mat(gv, groundFrag)); add(this.ground, floor, -0.5); this.real.push(floor);
			for (const {g, tex} of photoParts(photo)) { const m = new THREE.Mesh(g, mat(photoVert, photoFrag, {tA: {value: tex}})); add(this.town, m, 6); this.real.push(m); }
		}
		this.dots = buildTraffic(data);
		const moved = (n: number, half: [number, number, number], kind: number) => { const o = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), mat(boxVert(S.common), boxFrag(S.common), {...LIFE, uHalf: {value: new THREE.Vector3(...half)}, uKindOf: {value: kind}}), n); add(this.town, o, 7); return o; };
		// cars and people are squares with a line behind them (pixels.ts); only the trains are bodies
		const lines = joined(data.rails).filter((p) => p.len > 2000); this.trains = lines.flatMap((path, i) => [0, 1].map((k) => ({path, s0: path.len * (0.22 + 0.5 * k + 0.09 * i), v: (i % 2 ? -1 : 1) * (15 + 2 * i)}))); this.coach = moved(this.trains.length * 10, [9.75, 1.75, 1.45], 1);
		this.px = new Pixels(this.dots.length, TAIL, (vs, fs, own, o) => mat(vs, fs, {...own, ...LIFE}, o), 0.7); add(this.town, this.px.lines, 9); add(this.town, this.px.stems, 9); add(this.town, this.px.dots, 9);

		this.crowd = new Crowd((vs, fs, own, o) => mat(vs, fs, {...own, uPass: {value: this.folk}}, o)); this.town.add(this.crowd.group);

		// --- all railways, and the ways found on them ---
		const strands = (list: {p: number[][]; c: (i: number) => string; d: (i: number, c: number) => number}[]) => {
			const tint: number[] = [], a: number[] = [], b: number[] = [], m: number[] = [];
			for (const l of list) { let c = 0, q = spot(l.p[0][0], l.p[0][1], 5); for (let i = 1; i < l.p.length; i++) { const r = spot(l.p[i][0], l.p[i][1], 5), e = c + Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]); a.push(...q); b.push(...r); m.push(l.d(i - 1, c), l.d(i, e)); tint.push(...lightOf(l.c(i))); q = r; c = e; } }
			const g = lineGeometry(new Float32Array(a), new Float32Array(b), new Float32Array(m)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 3)); return g;
		};
		[[0.80, 2.8], [0.62, 2.4], [0.62, 2.4]].forEach(([tint, wide], t) => add(this.net, new THREE.Mesh(strands(net.lines.filter((l) => l.t === t).map((l) => ({p: l.p, c: () => l.c, d: (i) => l.d[i]}))), mat(X.netVert, X.netFrag, {uTint: {value: tint}, uWide: {value: wide}}, top)), 2 - t));
		const stops = new THREE.BufferGeometry(); stops.setAttribute('position', new THREE.BufferAttribute(new Float32Array(net.stations.flatMap(([la, lo]) => spot(la, lo, 5))), 3)); stops.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(net.stations.map((q) => q[2])), 1));
		add(this.net, new THREE.Points(stops, mat(X.stopVert, X.stopFrag, {}, glow)), 3);
		net.routes.forEach((r, i) => {
			const own = {uHead: {value: 0}, uWay: {value: 0}}, g = strands([{p: r.p, c: (i) => r.c[i], d: (_, c) => c}]), m = g.getAttribute('aM').array; let all = 0; for (const x of m) all = Math.max(all, x);
			add(this.net, new THREE.Mesh(g, mat(X.netVert, X.pathFrag, {...own, uWide: {value: 8}}, top)), 4 + i); this.found.push({...own, all});
		});

		// --- railway to Tsujido ---
		const n = LINE.length - 1, a = new Float32Array(n * 3), b = new Float32Array(n * 3), m = new Float32Array(n * 2);
		for (let i = 0; i < n; i++) { LINE[i].toArray(a, i * 3); LINE[i + 1].toArray(b, i * 3); m[i * 2] = CUM[i]; m[i * 2 + 1] = CUM[i + 1] - CUM[i]; }
		const way = lineGeometry(a, b, m), a2 = new Float32Array(n * 3), b2 = new Float32Array(n * 3);
		for (let i = 0; i < n; i++) { straight(CUM[i]).toArray(a2, i * 3); straight(CUM[i + 1]).toArray(b2, i * 3); }
		way.setAttribute('aA2', new THREE.InstancedBufferAttribute(a2, 3)); way.setAttribute('aB2', new THREE.InstancedBufferAttribute(b2, 3));
		add(this.net, new THREE.Mesh(way, mat(X.pullVert, X.wayFrag, {uTone: {value: new THREE.Vector3(...lightOf(SHONAN_SHINJUKU))}}, top)), 10);
		// marks along the straight line: one every kilometre, longer ones every five
		const side = straight(1000).sub(straight(0)).normalize().cross(new THREE.Vector3(0, 1, 0)), ma: number[] = [], mb: number[] = [], mm: number[] = [];
		for (let s = 0; s < CUM[n]; s += 500) { const w = s % 5000 ? (s % 1000 ? 25 : 60) : 210, p = straight(s); ma.push(...p.clone().addScaledVector(side, -w).toArray()); mb.push(...p.addScaledVector(side, w).toArray()); mm.push(0, 0); }
		const marks = lineGeometry(new Float32Array(ma), new Float32Array(mb), new Float32Array(mm)); marks.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(ma.length).fill(0.35), 3));
		this.marks = new THREE.Mesh(marks, mat(X.netVert, 'precision highp float; varying vec3 vTint; varying float vS; uniform float uWay, uPull; void main(){ gl_FragColor = vec4(vTint*(1.0-smoothstep(1.0,2.0,abs(vS)))*uWay*uPull, 1.0); }', {uWide: {value: 2}}, top)); add(this.net, this.marks, 9);
	}
	/** first and second scan: roads, what stands along them, buildings, traffic */
	/** the same town, put down part by part (place.ts) */
	private lay = Object.fromEntries(Object.keys(LAY).map((k) => [k, new THREE.Vector4(0, 1, -1, 0)])) as Record<Part, THREE.Vector4>;
	private pass = [0, 1, 2, 3].map(() => new THREE.Vector2(-1, -1));
	/** the same as the last one, for those on the crossing */
	private folk = new THREE.Vector2(-1, -1); private px: Pixels; /** what is only there while the real town shows through */ private real: THREE.Mesh[] = []; private trains: {path: Path; s0: number; v: number}[]; private coach: THREE.InstancedMesh;
	private marks: THREE.Mesh; private floor?: THREE.Mesh; private ghost?: THREE.Mesh; private layered: THREE.Mesh[] = []; private land: (x: number, z: number) => number; private crowd: Crowd;

	place(T: number, cam: THREE.PerspectiveCamera) {
		const s = approachState(T), u = this.u, v = this.v, pose = approachPose(T);
		applySky(cam, pose);
		const h = altitude(cam.position), night = smooth(Math.min(1, Math.max(0, (Math.log(h) - Math.log(7e4)) / (Math.log(6e5) - Math.log(7e4)))));
		v.uEye.value.copy(cam.position); v.uAlt.value = h; v.uNight.value = Math.max(night, 0.02) * (T > M.rise ? 0.3 : 1); v.uPhoto.value = s.photo; v.uStars.value = s.stars;
		// the sun is just under the far edge of the globe
		v.uLight.value.set(-0.42, -0.30, -0.86).normalize();
		this.layers.forEach((m, i) => { m.uniforms.uShow.value = i < 2 ? 1 : (1 - night) * (i === 6 ? smooth(Math.min(1, Math.max(0, (22000 - h) / 14000))) : 1); });
		v.uF.value.set(s.grid, ...(s.rings ? s.sent.slice(1) : [1e6, 1e6, 1e6]) as [number, number, number]); v.uG.value.set(...(s.rings ? s.set : [1e6, 1e6, 1e6, 1e6]) as [number, number, number, number]); this.pass.forEach((p, i) => p.set(s.sent[i], s.set[i])); for (const k of Object.keys(LAY) as Part[]) layAt(k, T, this.lay[k]); v.uRail.value = s.rails; v.uHall.value.set(s.hall, s.halls); v.uTick.value = Math.floor(T * 15 + 1e-4) % 97;  v.uTown.value = s.town; v.uPunch.value = s.punch; v.uHead.value = headAt(T); v.uWay.value = s.way; v.uGo.value = wentAt(T); v.uRelief.value = reliefAt(T) * aloft(T); for (const o of this.layered) o.visible = s.layers > 0 && s.land > 0; if (this.floor) this.floor.visible = T >= M.cross; v.uLand.value.set(s.land, s.layers); v.uSearch.value.set(s.wave, s.front, s.net, s.seek); this.net.visible = T > M.net - 0.1;
		const D = current === 'D' && T >= M.travel - 0.05; v.uPull.value = D ? pulled(T) : 0; v.uGone.value = D ? gone(T) : 0; this.marks.visible = D && T > M.travel + 0.7;
		this.found.forEach((r, i) => { r.uHead.value = r.all * candidate(T, i); r.uWay.value = s.others; });
		// on the crossing the lights are red for the cars
		this.folk.copy(this.pass[3]); if (T >= FLY.at + 0.55 && T < M.follow) { const r = T < M.cross - 0.3 ? 900 * (1 - ramp(T, FLY.at + 0.55, M.cross - 0.3)) : -1; this.pass[3].set(r, r); } this.crowd.show(T); // the cars far off go first
		const f = photoAt(T); v.uReal.value.set(f.share, f.tick, 0); for (const o of this.real) o.visible = f.share > 0;
		const j = pulseAt(T, pose.pos.distanceTo(pose.target)); v.uPulse.value.set(...j); if (this.ghost) this.ghost.visible = j[1] >= 0;
		const w = waveAt(T); v.uBand.value = s.band; v.uWave.value.z = w.way; v.uWave.value.w = w.glow; v.uWaveK.value.set(w.k, w.up);
		u.uTime.value = T; u.uCam.value.copy(cam.position); u.uFog.value = 1 / 1900; u.uLine.value = 0.6; u.uGain.value = 1.25; u.uClimb.value = 1;
		u.uScan.value[0].set(0, 0, -1, 0); u.uScan.value[1].set(0, 0, -1, 0);
		this.town.visible = this.ground.visible = T > M.city - 1.5 && s.town > 0;
		const lift = reliefAt(T) * aloft(T); this.coach.visible = s.sent[3] > 0 && s.town > 0 && T < FLY.land;
		if (this.coach.visible) this.drive(T, lift);
		if (s.sent[3] > 0 && s.town > 0) this.cars(reading(T), lift);
	}
	/** Every car and everybody on the pavements, and the way each has just come. */
	private cars(t: number, lift: number) {
		const o = [0, 0, 0, 0], high = (x: number, z: number) => (lift ? this.land(x, z) * lift : 0);
		this.dots.forEach((d, i) => {
			const L = d.path.len, car = d.size > 1, g = Math.sign(d.v), s = ((hop(d.s0 + d.v * t, car ? HOP.car : HOP.walk) % L) + L) % L, long = car ? 70 : 12;
			const at = (q: number): [number, number, number] => { d.path.at(q, o); const x = o[0] - o[3] * d.off, z = o[1] + o[2] * d.off; return [x, high(x, z) + 0.3, z]; };
			const [x, y, z] = at(s); this.px.dot(i, x, y, z, car ? 6 : 3, car ? 2.6 : 1, d.lum * (car ? 1 : 0.7)); this.px.trail(i, d.lum * (car ? 0.85 : 0.4), 0, (j) => at(s - (g * long * j) / TAIL));
		});
		this.px.done();
	}
	/** The trains on their tracks. */
	private drive(T: number, lift: number) {
		const o = [0, 0, 0, 0], m = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0), high = (x: number, z: number) => (lift ? this.land(x, z) * lift : 0), t = reading(T);
		const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, dx: number, dz: number, slope = 0) => { const l = Math.hypot(1, slope); m.set(dx / l, -dx * slope / l, -dz, x, slope / l, 1 / l, 0, y, dz / l, -dz * slope / l, dx, z, 0, 0, 0, 1); mesh.setMatrixAt(i, m); };
		this.trains.forEach(({path, s0, v}, i) => { for (let c = 0; c < 10; c++) { const s = ((hop(s0 + v * t, HOP.train) % path.len) + path.len) % path.len + (c - 4.5) * 20; path.at(s, o); const h = high(o[0], o[1]); if (s < 0 || s > path.len) this.coach.setMatrixAt(i * 10 + c, none); else put(this.coach, i * 10 + c, o[0], h + 2.4, o[1], o[2], o[3], (high(o[0] + o[2] * 8, o[1] + o[3] * 8) - h) / 8); } });
		this.coach.instanceMatrix.needsUpdate = true;
	}
}
