import * as THREE from 'three';
import {smooth, CUE, FPS, OUTRO, SHOTS, lerp, mapFront, ramp, riseFront, scanRadius, shotAt} from '../timeline.ts';
import {applyPose, poseAt} from './camera.ts';
import type {Site} from '../sites/types.ts';
import {type CityData, Path, area, buildCity, seaOf, buildTraffic, ribbons} from './city.ts';
import * as S from './shaders.ts';
import {LOOKS, type Look, type LookId, patchFinal, patchFrag} from '../looks.ts';
import {Interior} from '../search/interior.ts';
import {ridePose, rideGlitch, rideState, rushAt} from '../search/ride.ts';
import {Station} from '../station/index.ts';
import stationData from '../station/station.json' with {type: 'json'};
import {INSIDE as CUE_INSIDE} from '../search/timeline.ts';
import {DIRECT_XZ, LINE_XZ} from '../search/route.ts';
import {peel, routeFrag} from '../search/shaders.ts';
import {briefGlitch, briefPose, briefState} from '../mission/brief.ts';
import {patchVision, postFrag, postVert, wayFrag, wayVert} from '../mission/shaders.ts';
import {Laptop, framesOf} from '../mission/laptop.ts';
import {answers, plungeFade, plungePose, range, plungeRush, plungeShutter} from '../mission/plunge.ts';
import {Picks, SELECT, selectPose, selectState} from '../mission/select.ts';
import {Xray, xrayState} from '../mission/xray.ts';
import {patchZoom, nextCut, zoomState} from '../mission/zoom.ts';
import {CLIMB, surveyPose, surveyState} from '../mission/survey.ts';
import {tempo} from '../mission/tempo.ts';
import {M, clock, rate, vision} from '../mission/timeline.ts';
import {along, mark} from '../search/route.ts';
import {patchTube} from '../hud/crt.ts';
import {type Photo, photoAt} from '../approach/photo.ts';
import {KEY, type Quality, airFrag, aoFrag, aoSoftFrag, grain, stepOf} from '../approach/quality.ts';
import {Approach, type Network, type Pictures, type Shibuya} from '../approach/scene.ts';
import {DIVE, DROP_FROM, GAP, PART_FROM, abovePose, entering, oneTake, SLOT, campus, hunt, hunting, leadLight, stage, stagePose, storeys, through, trail} from '../mission/campus.ts';
import {firstSteps, FROM, afterGlow, afterVeil, lengthOf, walk, walkPose, walkState, walking} from '../mission/walk.ts';
import {AT, footprints} from '../station/path.ts';
import {Walker, veiled} from '../mission/walker.ts';
import {Road} from '../mission/road.ts';
import {GROUND, PARTS, PEOPLE, buildLab, real} from '../mission/lab.ts';
import {altitude} from '../approach/geo.ts';
import {Run, type Stops} from '../approach/run.ts';
import {ODAKYU, TOKAIDO, glslOf} from '../approach/linecolours.ts';
import {FLY, approachPose, approachState, homePose} from '../approach/path.ts';

const SHADOW = 4096;
const LINE: Record<number, number> = {1: 0.62, 2: 0.6, 3: 0.5, 4: 0.62, 5: 0.62};

export type RenderOptions = {/** the town of Shibuya with better light, see approach/quality.ts */ quality?: Quality; ssaa: number; subframes: number; look?: LookId; pose?: number[]; /** false = the scan over the campus without the noise of arriving data */ noise?: boolean; /** the long film: other routes to draw, and its camera modes */ routes?: {p: number[]}[]; mode?: number; /** Shibuya and the pictures of the globe */ sky?: {stops?: Stops; photo?: Photo; town: Shibuya; net: Network; pics: Pictures}};

export class CityRenderer {
	private r: THREE.WebGLRenderer;
	private scene = new THREE.Scene();
	private flat = new THREE.Scene();
	private shadowScene = new THREE.Scene();
	private cam = new THREE.PerspectiveCamera(40, 16 / 9, 1, 7000);
	private sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
	private sun = new THREE.Vector3(-0.62, 0.5, -0.36).normalize();
	private u: Record<string, THREE.IUniform>;
	private rtScene: THREE.WebGLRenderTarget;
	private rtAcc: THREE.WebGLRenderTarget;
	private rtShadow: THREE.WebGLRenderTarget;
	private down: THREE.WebGLRenderTarget[] = [];
	private up: THREE.WebGLRenderTarget[] = [];
	private quad: THREE.Mesh;
	private quadScene = new THREE.Scene();
	private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
	private pass: Record<string, THREE.ShaderMaterial> = {};
	private dots;
	private dotGeo = new THREE.BufferGeometry();
	private interior?: Interior;
	private station?: Station;
	private laptop?: Laptop;
	private run?: Run;
	private walker?: Walker; private road?: Road;
	private guide?: THREE.Object3D;
	private picks?: Picks;
	private xray?: Xray;
	private approach?: Approach;
	private look?: Look;
	/** targets of the better picture; `on` while it is used */
	private better?: {q: number; on: boolean; ao: THREE.WebGLRenderTarget; soft: THREE.WebGLRenderTarget; emit: THREE.WebGLRenderTarget; glow: THREE.WebGLRenderTarget; sun: THREE.Vector3; white: THREE.DataTexture};
	private mirror = new THREE.PerspectiveCamera();
	/** Fronts of the map layers, free of each other while the map is built. */
	private layer: Record<'roads' | 'rails' | 'coast' | 'edges' | 'base', THREE.IUniform> = {base: {value: 1e6}, roads: {value: 1e6}, rails: {value: 1e6}, coast: {value: 1e6}, edges: {value: 1e6}};
	private brief?: ReturnType<typeof briefState>;
	private way: {o: THREE.Mesh; v: THREE.Vector3}[] = [];
	private posts?: {o: THREE.Object3D; v: THREE.IUniform};
	private trains: {path: Path; s: (t: number) => number; mesh: THREE.InstancedMesh}[] = [];

	constructor(canvas: HTMLCanvasElement, data: CityData, private W: number, private H: number, private opt: RenderOptions, private site: Site, private inside?: {index: number}) {
		this.look = opt.look && LOOKS[opt.look];
		const look = this.look;
		this.r = new THREE.WebGLRenderer({canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
		this.r.setPixelRatio(1);
		this.r.setSize(W, H, false);
		this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
		this.r.autoClear = false;
		const gl = this.r.getContext();
		const ext = gl.getExtension('WEBGL_debug_renderer_info');
		console.log('[gl]', ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown');

		const w = Math.round(W * opt.ssaa), h = Math.round(H * opt.ssaa);
		const hf = {type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false};
		this.rtScene = new THREE.WebGLRenderTarget(w, h, {...hf, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType)});
		this.rtAcc = new THREE.WebGLRenderTarget(W, H, hf);
		for (let i = 1; i <= 6; i++) {
			this.down.push(new THREE.WebGLRenderTarget(W >> i, H >> i, hf));
			this.up.push(new THREE.WebGLRenderTarget(W >> i, H >> i, hf));
		}
		this.rtShadow = new THREE.WebGLRenderTarget(SHADOW, SHADOW, {depthTexture: new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedIntType)});

		this.u = {
			uTime: {value: 0}, uRise: {value: 1e6}, uMap: {value: 1e6}, uGain: {value: 1}, uClimb: {value: 1}, uTop: {value: 0}, uFog: {value: 0.001}, uLine: {value: 0.4},
			uScan: {value: [new THREE.Vector4(), new THREE.Vector4()]}, uCam: {value: new THREE.Vector3()}, uSun: {value: this.sun},
			uShadow: {value: this.rtShadow.depthTexture}, uShadowMat: {value: new THREE.Matrix4()}, uTexel: {value: 1 / SHADOW},
			uRes: {value: new THREE.Vector2(w, h)}, uPx: {value: opt.ssaa}, uPeel: {value: 0}, uBold: {value: 0}, uNoise: {value: new THREE.Vector4(1, 1, 0, 0)},
			uVeil: {value: new THREE.Vector4(0, 0, 0, 0)}, uAxis: {value: new THREE.Vector4(0, 0, 0, 0)}, uBore: {value: new THREE.Vector3()},
		};
		const mat = (v: string, f: string, o: THREE.ShaderMaterialParameters = {}) => {
			const m = new THREE.ShaderMaterial({vertexShader: v, fragmentShader: opt.sky ? veiled(patchFrag(f, look)) : patchFrag(f, look), side: THREE.DoubleSide, ...o});
			m.uniforms = this.u;
			return m;
		};
		/** Same material with its own front. */
		const own = (m: THREE.ShaderMaterial, k: Record<string, THREE.IUniform>) => { m.uniforms = {...this.u, ...k}; return m; };
		const L = this.layer, thin = (f: string) => (opt.sky ? S.thin(f) : f);
		const add = (scene: THREE.Scene, o: THREE.Object3D, order: number) => {
			o.frustumCulled = false; o.renderOrder = order; scene.add(o);
		};
		const cut = this.inside?.index;
		const covers = new Set(opt.routes ? stationData.cover.map((c) => c.i) : []); // blocks standing where the long film walks through the station
		const city = buildCity(data, (i) => i !== cut && !covers.has(i));
		if (cut !== undefined) this.interior = new Interior(buildCity(data, (i) => i === cut), this.u, mat, (o, n) => add(this.scene, o, n), (o) => add(this.shadowScene, o, 0), !opt.sky, opt.sky && real() ? {room: buildLab(), people: PEOPLE, outline: GROUND, parts: PARTS} : undefined);
		const open = cut === undefined ? (f: string) => f : peel;
		add(this.scene, new THREE.Mesh(city.geo, mat(S.cityVert, open(S.cityFrag))), 0);
		add(this.shadowScene, new THREE.Mesh(city.geo, mat(S.cityVert, S.depthFrag)), 0);

		if (covers.size) {
			const b = buildCity(data, (i) => covers.has(i)), solid = [new THREE.Mesh(b.geo, mat(S.cityVert, S.cityFrag)), new THREE.Mesh(b.lines, own(mat(thin(S.lineVert), thin(S.lineFrag), {transparent: true, depthWrite: false}), {uMap: L.base, uRise: L.edges}))];
			add(this.scene, solid[0], 0); add(this.scene, solid[1], 3); add(this.shadowScene, new THREE.Mesh(b.geo, mat(S.cityVert, S.depthFrag)), 0);
			this.station = new Station(solid, this.u, mat, (o, n) => add(this.scene, o, n));
			this.laptop = new Laptop(this.u, mat, (o, n) => add(this.scene, o, n), framesOf(lengthOf(walk, campus))); this.interior?.furnish(this.laptop.o);
			this.picks = new Picks(data, this.u, mat, (o, n) => add(this.scene, o, n));
			this.xray = new Xray(data, this.u, mat, (o, n) => add(this.scene, o, n));
			if (opt.sky && walk) this.walker = new Walker(data, this.u, mat, (o, n) => add(this.scene, o, n), (o, n) => add(this.flat, o, n));
			if (opt.sky && walk === 'AE') this.road = new Road(data, this.u, mat, (o, n) => add(this.scene, o, n));
		}

		const ground = new THREE.PlaneGeometry(12000, 12000);
		ground.rotateX(-Math.PI / 2);
		// Ground layers are drawn first, in order, without depth writes: no z-fighting.
		const noDepth: THREE.ShaderMaterialParameters = {depthTest: false, depthWrite: false,
			// polished ground: what is already there (the mirrored town) shines through
			...(look?.gloss ? {transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor} : {})};
		const gv = S.flatVert.replace('attribute vec4 aInfo;', '').replace('vI = aInfo;', '');
		add(this.flat, new THREE.Mesh(ground, mat(gv, S.groundFrag, noDepth)), 0);
		if (data.coast) {
			for (const b of data.beaches ?? []) add(this.flat, new THREE.Mesh(area(b), own(mat(gv, S.beachFrag, noDepth), {uMap: L.coast})), 0.3);
			add(this.flat, new THREE.Mesh(area(seaOf(data.coast)), own(mat(gv, S.seaFrag, noDepth), {uMap: L.coast})), 0.5);
			add(this.flat, new THREE.Mesh(ribbons([{p: data.coast, w: 7, c: 0}], 0), own(mat(S.flatVert, S.coastFrag, {...noDepth, transparent: true, blending: THREE.AdditiveBlending}), {uMap: L.coast})), 0.7);
		}
		[0, 1, 2].forEach((c) =>
			add(this.flat, new THREE.Mesh(ribbons(data.roads.filter((r) => r.c === c), 0), own(mat(S.flatVert, S.roadFrag, noDepth), {uMap: L.roads})), 1 + c));
		// round Tsujido: 東海道線 in the north, 小田急江ノ島線 down the east side; in the long film each has its colour
		add(this.flat, new THREE.Mesh(ribbons(data.rails.map((p) => ({p, w: 3.4, c: 0})), 0), own(mat(S.flatVert, opt.sky ? S.railFrag.replace('LINE*(rail*0.34', `(vP.z>-1000.0 ? ${glslOf(ODAKYU)} : ${glslOf(TOKAIDO)})*(rail*0.6`) : S.railFrag, noDepth), {uMap: L.rails})), 5);

		if (cut !== undefined) add(this.flat, this.guide = new THREE.Mesh(ribbons([{p: (opt.routes ? DIRECT_XZ : LINE_XZ).flat(), w: 3, c: 0}], 0), mat(S.flatVert, routeFrag, {...noDepth, transparent: true, blending: THREE.AdditiveBlending})), 6);

		const glow = {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending};
		add(this.scene, new THREE.Mesh(city.lines, own(mat(thin(S.lineVert), thin(open(S.lineFrag)), {transparent: true, depthWrite: false}), {uMap: L.base, uRise: L.edges})), 3);

		this.dots = buildTraffic(data);
		this.dotGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.dots.length * 3), 3));
		this.dotGeo.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(this.dots.flatMap((d) => [d.size, d.lum])), 2));
		add(this.scene, new THREE.Points(this.dotGeo, mat(S.dotVert, S.dotFrag, glow)), 4);

		if (opt.routes) {
			const own1: number[] = []; for (let q = 0; q < mark('gate'); q += 4) own1.push(...along(q));
			[...opt.routes.map((x) => x.p), own1].forEach((p, i) => {
				const v = new THREE.Vector3(), o = new THREE.Mesh(ribbons([{p, w: 17, c: 0}], 0), own(mat(wayVert, wayFrag, {transparent: true, depthTest: false, depthWrite: false}), {uWay: {value: v}}));
				add(this.scene, o, 6 + i); this.way.push({o, v});
			});
			const q: number[] = []; for (let x = -1800; x <= 1800; x += 200) for (let z = -1800; z <= 1000; z += 200) for (let y = 15; y < 320; y += 22) q.push(x, y, z);
			const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q), 3));
			const v = {value: 0}, o = new THREE.Points(g, own(mat(postVert, postFrag, {transparent: true, depthWrite: false}), {uPosts: v}));
			add(this.scene, o, 5); this.posts = {o, v};
		}

		// two 15-car trains on the longest tracks that pass the station
		const tracks = data.rails.map((p) => new Path(p)).filter((p) => p.len > 1200);
		const near = (p: Path) => {
			let best = 1e9, s = 0; const o = [0, 0, 0, 0];
			for (let q = 0; q < p.len; q += 10) { p.at(q, o); const d = Math.hypot(o[0] - site.station[0], o[1] - site.station[1]); if (d < best) { best = d; s = q; } }
			return {s, best};
		};
		const usable = tracks.map((p) => ({p, ...near(p)})).filter((x) => x.best < 120);
		usable.slice(0, 3).forEach(({p, s}, i) => {
			const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(19.5, 3.5, 2.9), mat(S.trainVert, S.trainFrag), 15);
			add(this.scene, mesh, 1);
			const dir = i % 2 ? -1 : 1;
			this.trains.push({path: p, mesh, s: (t) => s + dir * (-330 + i * 260 + (t - 3) * (i === 2 ? 27 : 20)) + 150});
		});

		if (opt.sky) {
			for (const t of Object.values(opt.sky.pics)) { t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
			const q = stepOf(opt.quality);
			if (q) {
				const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
				this.better = {q, on: false, white, sun: this.sun.clone(), ao: new THREE.WebGLRenderTarget(W, H, hf), soft: new THREE.WebGLRenderTarget(W, H, hf), emit: new THREE.WebGLRenderTarget(W, H, {...hf, depthBuffer: true}), glow: new THREE.WebGLRenderTarget(W, H, hf)};
				Object.assign(this.u, {uQ: {value: q}, uEmit: {value: 0}, tAO: {value: white}});
			}
			this.approach = new Approach(opt.sky.town, opt.sky.net, opt.sky.pics, this.u, q > 0, q > 3, opt.sky.photo);
			if (opt.sky.stops) this.run = new Run(opt.sky.stops, this.u);
		}
		this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
		this.quad.frustumCulled = false;
		this.quadScene.add(this.quad);
		const pass = (f: string, uniforms: Record<string, THREE.IUniform>, o = {}) =>
			new THREE.ShaderMaterial({vertexShader: S.quadVert, fragmentShader: f, uniforms, depthTest: false, depthWrite: false, ...o});
		const one = {blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true};
		this.pass.copy = pass(S.copyFrag, {tA: {value: null}, uK: {value: 1}}, one);
		this.pass.down = pass(S.downFrag, {tA: {value: null}, uT: {value: new THREE.Vector2()}, uFirst: {value: 0}});
		this.pass.up = pass(S.upFrag, {tA: {value: null}, uT: {value: new THREE.Vector2()}, uK: {value: 1}}, one);
		if (this.better) {
			const deep = {tD: {value: this.rtScene.depthTexture}, uLens: {value: new THREE.Vector4()}, uT: {value: new THREE.Vector2(1 / W, 1 / H)}};
			this.pass.ao = pass(aoFrag, {...deep, uSeed: {value: 0}}); this.pass.aoSoft = pass(aoSoftFrag, {...deep, tA: {value: this.better.ao.texture}});
			this.pass.air = pass(airFrag, {...deep, tA: {value: null}, uK: {value: 1}, uAir: {value: 1}, uHaze: {value: 1}, uView: {value: new THREE.Matrix4()}, uSun: {value: KEY}}, one);
		}
		const tube = (f: string) => (opt.routes ? patchTube(f) : f), grade = (f: string) => tube(this.better && this.better.q > 2 ? grain(f) : f);
		this.pass.final = pass(grade(patchFinal(opt.routes ? patchZoom(patchVision(S.finalFrag)) : S.finalFrag, look)), {uStep: {value: new THREE.Vector3(1, 0, 0)}, uVis: {value: new THREE.Vector3(opt.mode ?? 0, opt.mode ?? 0, 1)}, tA: {value: null}, tB: {value: null}, uSeed: {value: 0}, uGlitch: {value: 0}, uRush: {value: 0}, uFade: {value: 1}});
	}

	private blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true) {
		this.quad.material = m;
		this.r.setRenderTarget(to);
		if (clear) this.r.clear();
		this.r.render(this.quadScene, this.quadCam);
	}

	private world(t: number, shot: number) {
		const u = this.u;
		const d = this.opt.pose;
		const pose = d ? {pos: new THREE.Vector3(d[0], d[1], d[2]), target: new THREE.Vector3(d[3], d[4], d[5]), fov: d[6], roll: 0} : poseAt(t, this.site);
		applyPose(this.cam, pose);
		u.uTime.value = t;
		u.uCam.value.copy(this.cam.position);
		u.uRise.value = riseFront(t);
		u.uMap.value = mapFront(t);
		u.uFog.value = shot === 1 ? 1 / (2700 + pose.pos.y * 1.6) : this.site.fog[shot];
		u.uLine.value = shot === 1 ? lerp(1.25, LINE[1], ramp(t, 1, 2.6)) : LINE[shot];
		u.uClimb.value = shot === 3 ? 2 : 1;
		u.uGain.value = this.site.gain[shot];
		this.site.scans.filter((s) => t >= s.start && t < s.end).slice(0, 2).forEach((s, i) => u.uScan.value[i].set(s.x, s.z, scanRadius(s, t), 1));
		const active = this.site.scans.filter((s) => t >= s.start && t < s.end).length;
		for (let i = active; i < 2; i++) u.uScan.value[i].set(0, 0, -1, 0);

		this.traffic(t);
	}

	/** Holes in the arriving data change every second frame, not within one. */
	private noise(frame: number, len: number, cell: number) { this.u.uNoise.value.set(len, cell, Math.floor(frame / 2) % 512, this.opt.noise === false ? 0 : 1); }

	private traffic(t: number) {
		const o = [0, 0, 0, 0];
		const pos = this.dotGeo.getAttribute('position') as THREE.BufferAttribute;
		const a = pos.array as Float32Array;
		this.dots.forEach((d, i) => {
			const L = d.path.len;
			d.path.at((((d.s0 + d.v * t) % L) + L) % L, o);
			a[i * 3] = o[0] - o[3] * d.off; a[i * 3 + 1] = d.size; a[i * 3 + 2] = o[1] + o[2] * d.off;
		});
		pos.needsUpdate = true;

		const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
		for (const tr of this.trains) {
			tr.mesh.visible = this.brief ? this.brief.rails > 1300 : t > 1.4;
			const head = tr.s(t);
			for (let i = 0; i < 15; i++) {
				tr.path.at(head - i * 20.2, o);
				q.setFromAxisAngle(up, -Math.atan2(o[3], o[2]));
				tr.mesh.setMatrixAt(i, m.compose(new THREE.Vector3(o[0], 2.4, o[1]), q, one));
			}
			tr.mesh.instanceMatrix.needsUpdate = true;
		}
	}

	private shadow([x, z, e]: [number, number, number], scene = this.shadowScene) {
		const c = this.sunCam;
		c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 10; c.far = 3600;
		c.position.set(x, 0, z).addScaledVector(this.sun, 1800);
		c.lookAt(x, 0, z);
		c.updateProjectionMatrix(); c.updateMatrixWorld();
		this.u.uShadowMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
		this.u.uShadow.value = null;
		this.r.setRenderTarget(this.rtShadow);
		this.r.clear();
		this.r.render(scene, c);
		this.u.uShadow.value = this.rtShadow.depthTexture;
	}

	render(frame: number) {
		const t0 = frame / FPS;
		const shot = shotAt(t0).id;
		const def = SHOTS.find((s) => s.id === shot)!;
		this.interior?.close(); this.station?.close(); this.laptop?.show(); this.picks?.show(null); this.xray?.show(null);
		const fade = t0 >= OUTRO.start ? ramp(t0, OUTRO.start, OUTRO.start + 0.6) * (1 - ramp(t0, OUTRO.fade, OUTRO.end - 0.05)) : t0 >= CUE.blackout ? 0 : ramp(t0, 0, 0.3);
		this.expose(frame, def.end, (t) => { this.world(t, shot); if (this.look?.cardFog) this.u.uFog.value *= this.look.cardFog; }, () => this.shadow(this.site.shadow[shot]), glitchAt(t0), fade);
	}

	/** The ride of the search film: station to Building 1. */
	renderRide(frame: number) {
		const t0 = frame / FPS;
		this.interior!.close();
		this.expose(frame, CUE_INSIDE, (t) => {
			this.ride(t);
			this.traffic(t + 2);
		}, () => this.shadow(rideState(t0).shadow), rideGlitch(t0), ramp(t0, 0, 0.12), rushAt(t0));
	}

	private ride(t: number, ahead = false) {
		const s = rideState(t), u = this.u;
		applyPose(this.cam, ridePose(t, ahead)); this.cam.near = 0.2; this.cam.updateProjectionMatrix();
		u.uTime.value = ahead ? t + M.ride : t; u.uCam.value.copy(this.cam.position); u.uRise.value = u.uMap.value = 1e6;
		u.uFog.value = s.fog; u.uLine.value = s.line; u.uGain.value = s.gain; u.uClimb.value = 1;
		s.scan.forEach((v, i) => u.uScan.value[i].copy(v));
	}

	/** The part inside Building 1; t is on the search film's clock. */
	renderInside(frame: number) {
		const t0 = frame / FPS, int = this.interior!;
		this.expose(frame, int.shotEnd(t0), (t) => { this.u.uRise.value = this.u.uMap.value = 1e6; this.traffic(t + 2); int.open(t, this.cam); }, () => this.shadow([20, -70, 260]), int.glitch(t0), int.fade(t0), rushAt(t0));
	}

	/** One picture of the long film, T on its own clock. */
	renderMission(frame: number) {
		if (this.better) { this.better.on = false; this.sun.copy(this.better.sun); }
		this.walker?.hide(); this.road?.hide(); if (campus === 'R' && frame / FPS >= M.survey && frame / FPS < DIVE) this.road?.keep(); if (this.guide) this.guide.visible = !walk || campus !== 'R' && frame / FPS >= (campus && campus !== 'B' && campus !== 'E' ? M.room : M.land);
		this.open = 1.25 * tempo(frame / FPS);
		const T0 = frame / FPS, u = this.u, vis = this.pass.final.uniforms.uVis.value as THREE.Vector3, v = vision(T0);
		if (this.opt.mode === undefined) vis.set(walking(T0) ? 0 : v.from, walking(T0) ? 0 : v.to, v.k);
		const z = zoomState(T0, frame); (this.pass.final.uniforms.uStep.value as THREE.Vector3).set(z.line, z.on, z.tick);
		if (T0 < M.title) { if ((T0 >= FLY.at && T0 < FLY.land) || (T0 >= M.past && T0 < M.hit)) this.open *= 0.35; this.renderApproach(frame); return; } // the flight down to the crossing and the look at the record are sharp, as in the model film
		if (T0 >= M.station && T0 < M.ride) {
			const st = this.station!; this.interior!.close(); this.open *= 0.3; // sharp like the walk that follows, or nothing is seen of what the walls are made of
			if (walk && T0 >= M.station + AT.down) this.road?.show(FROM, FROM); // the street he comes out on is there already
			this.expose(frame, Math.min(M.ride - 1e-3, nextCut(T0)), (T) => { st.open(T, this.cam); this.traffic(T); this.walker?.only([...footprints(T), ...firstSteps(T)]); }, () => this.shadow(rideState(0).shadow), briefGlitch(T0), 1, st.rush(T0));
			return;
		}
		this.station?.close(); this.laptop?.show(); this.picks?.show(null); this.xray?.show(null);
		if (oneTake(T0)) { // from the air through the storeys to his back and into the screen
			const int = this.interior!, room = clock(M.board) - 1e-3;
			const last = T0 < SLOT.R + 0.7; if (last) { const n = surveyState(T0 - GAP).noise; this.noise(frame, n.len, n.cell); } // the wave from the gate is still on its way out
			this.expose(frame, M.card - 1e-3, (now) => {
				const T = T0 + (now - T0) * plungeShutter(T0), w = through(T), e = entering(T), k = e.look, far = range(T);
				if (T < DIVE) int.beneath(w.reach, w.seen); else { int.open(room, this.cam); int.enter(e.gone, e.over); }
				this.laptop!.show(answers(T)); applyPose(this.cam, T < DIVE ? abovePose(T) : plungePose(T));
				this.cam.near = Math.min(0.2, Math.max(0.002, far * 0.03)); this.cam.far = lerp(4000, 600, k); this.cam.updateProjectionMatrix();
				u.uRise.value = u.uMap.value = 1e6; u.uTime.value = T; u.uCam.value.copy(this.cam.position); u.uClimb.value = 1; u.uTop.value = 16.8; u.uBold.value = T < DIVE ? 1 : 0; u.uScan.value[0].copy(w.scan); u.uScan.value[1].set(0, 0, -1, 0);
				const c = smooth(ramp(T, SLOT.R, SLOT.R + 1.6)); if (last) { u.uScan.value[0].copy(surveyState(T - GAP).scan); u.uClimb.value = CLIMB; }
				u.uPeel.value = k; u.uFog.value = Math.exp(lerp(Math.log(lerp(1 / 1500, 1 / 900, c)), Math.log(1 / 34), k)); u.uLine.value = lerp(0.42, 0.5, k); u.uGain.value = lerp(lerp(1, 0.85, c), 1.35, k);
				this.traffic(T - GAP);
			}, () => this.shadow([0, 10, 330]), briefGlitch(T0), plungeFade(T0), plungeRush(T0));
			u.uTop.value = 0; u.uBold.value = 0; u.uNoise.value.w = 0;
			return;
		}
		if (T0 >= M.end) {
			const int = this.interior!, room = clock(M.board) - 1e-3;
			this.expose(frame, Math.min(M.card - 1e-3, nextCut(T0)), (T) => {
				u.uRise.value = u.uMap.value = 1e6; int.open(room, this.cam); this.laptop!.show(answers(T));
				applyPose(this.cam, plungePose(T)); this.cam.near = 0.002; this.cam.far = 600; this.cam.updateProjectionMatrix();
				u.uTime.value = T; u.uCam.value.copy(this.cam.position); u.uScan.value[0].set(0, 0, -1, 0); u.uScan.value[1].set(0, 0, -1, 0);
				this.traffic(T);
			}, () => this.shadow([20, -70, 260]), briefGlitch(T0), plungeFade(T0), plungeRush(T0));
			return;
		}
		if (walking(T0)) {
			this.interior!.close(); const w = walkState(T0); if (this.road) this.open *= 0.12; // sharp pictures, as in the model film
			this.expose(frame, Math.min(M.survey - 1e-3, walk === 'B' ? nextCut(T0) : Infinity), (T) => {
				const s = walkState(T); applyPose(this.cam, walkPose(T)); this.cam.near = 0.2; this.cam.updateProjectionMatrix();
				u.uTime.value = T; u.uCam.value.copy(this.cam.position); u.uRise.value = u.uMap.value = 1e6; u.uFog.value = s.fog; u.uLine.value = s.line; u.uGain.value = s.gain; u.uClimb.value = 1;
				u.uScan.value[0].copy(s.scan); u.uScan.value[1].set(0, 0, -1, 0); this.traffic(T); this.walker!.show(T); this.road?.show(T, T0);
			}, () => this.shadow(w.shadow), Math.max(briefGlitch(T0), z.bend), 1, w.rush);
			return;
		}
		const st = stage(T0);
		if (st === 'A') {
			this.interior!.close();
			this.expose(frame, M.lift - 1e-3, (T) => {
				const l = leadLight(T); applyPose(this.cam, stagePose(T, ridePose(0))); this.cam.near = 0.2; this.cam.updateProjectionMatrix();
				u.uTime.value = T; u.uCam.value.copy(this.cam.position); u.uRise.value = u.uMap.value = 1e6; u.uFog.value = 1 / 600; u.uLine.value = 0.85; u.uGain.value = 1.25; u.uClimb.value = 1;
				u.uVeil.value.copy(l.veil); u.uScan.value[0].copy(l.scan); u.uScan.value[1].set(0, 0, -1, 0); this.traffic(T); this.walker?.only(trail(T));
			}, () => this.shadow([60, -20, 240]), 0, 1, 0.3);
			return;
		}
		if (st) { // into Building 1 from above
			const at = st === 'D' ? DROP_FROM : PART_FROM, from = selectPose(at), s = selectState(at);
			this.expose(frame, M.room - 1e-3, (T) => {
				const k = ramp(T, SLOT[st], M.room), x = st === 'D' ? xrayState(at)! : null;
				if (x) this.interior!.through(x); else this.interior!.apart(storeys(T), ramp(T, SLOT.C + 1, SLOT.C + 2.2), 0.8 * ramp(T, SLOT.C + 1, SLOT.C + 1.6));
				this.xray!.show(x ? x.plane : null); this.picks!.show(null);
				applyPose(this.cam, stagePose(T, from)); this.cam.near = 0.2; this.cam.updateProjectionMatrix();
				u.uTime.value = T; u.uCam.value.copy(this.cam.position); u.uRise.value = u.uMap.value = 1e6; if (x) u.uPeel.value = ramp(k, 0.3, 0.8);
				u.uFog.value = lerp(s.fog, 1 / 80, k ** 3); u.uLine.value = lerp(s.line, 0.55, k); u.uGain.value = lerp(s.gain, 1.35, k); u.uClimb.value = 1; u.uScan.value[0].set(0, 0, -1, 0); u.uScan.value[1].set(0, 0, -1, 0);
				this.traffic(T);
			}, () => this.shadow([20, -70, 260]), 0, 1, st === 'D' ? 0.6 * Math.sin(Math.PI * ramp(T0, SLOT.D + 0.4, M.room)) : 0.15 * Math.sin(Math.PI * ramp(T0, SLOT.C + 1.5, M.room)));
			return;
		}
		if (T0 >= SELECT && T0 < M.land) {
			this.interior!.close();
			const n = selectState(T0).noise; this.noise(frame, n.len, n.cell);
			this.expose(frame, Math.min(M.land - 1e-3, nextCut(T0)), (T) => {
				const s = selectState(T), x = xrayState(T);
				if (x) this.interior!.through(x); else this.interior!.close();
				this.xray!.show(x ? x.plane : null);
				applyPose(this.cam, selectPose(T)); this.cam.near = 0.2; this.cam.updateProjectionMatrix(); this.picks!.show(T);
				u.uTime.value = clock(T) + M.ride; u.uCam.value.copy(this.cam.position); u.uRise.value = u.uMap.value = 1e6;
				u.uFog.value = s.fog; u.uLine.value = s.line; u.uGain.value = s.gain; u.uClimb.value = s.climb; u.uBold.value = s.bold;
				u.uScan.value[0].copy(s.scan); u.uScan.value[1].set(0, 0, -1, 0);
				this.traffic(T);
			}, () => this.shadow(selectState(T0).shadow), z.bend, 1, selectState(T0).rush);
			u.uBold.value = 0; u.uNoise.value.w = 0;
			return;
		}
		if (T0 >= M.survey && T0 < SELECT) {
			this.interior!.close();
			const n = surveyState(T0).noise; this.noise(frame, n.len, n.cell);
			this.expose(frame, Math.min(SELECT - 1e-3, nextCut(T0)), (T) => {
				const s = surveyState(T);
				applyPose(this.cam, surveyPose(T)); this.cam.near = 0.2; this.cam.updateProjectionMatrix();
				u.uTime.value = clock(T) + M.ride; u.uCam.value.copy(this.cam.position); u.uRise.value = u.uMap.value = 1e6;
				u.uFog.value = s.fog; u.uLine.value = s.line; u.uGain.value = s.gain; u.uClimb.value = CLIMB; u.uBold.value = s.bold;
				u.uScan.value[0].copy(s.scan); u.uScan.value[1].set(0, 0, -1, 0); if (this.walker) { u.uVeil.value.copy(afterVeil(T)); const g = afterGlow(T); if (g) u.uScan.value[1].copy(g); }
				this.traffic(T);
			}, () => this.shadow(surveyState(T0).shadow), walk ? z.bend : 0, 1, surveyState(T0).rush);
			u.uBold.value = 0; u.uNoise.value.w = 0;
			return;
		}
		if (T0 >= M.ride) {
			const t0 = clock(Math.min(T0, M.board)), inside = t0 >= CUE_INSIDE, int = this.interior!, end = inside ? int.shotEnd(t0) - 1e-3 : CUE_INSIDE - 1e-3;
			if (!inside) int.close();
			this.expose(frame, Math.min(T0 + 1, nextCut(T0)), (T) => {
				const t = Math.min(end, clock(Math.min(T, M.board)));
				if (inside) { u.uRise.value = u.uMap.value = 1e6; int.open(t, this.cam); } else this.ride(t, true);
				if (hunting(T)) { const h = hunt(T); int.hunt(h); u.uVeil.value.copy(h.veil); if (T < M.pulse) u.uScan.value[0].copy(h.scan); }
				else if (campus === 'A' && T < M.lift + 2.4) { const l = leadLight(T); u.uVeil.value.copy(l.veil); if (l.veil.w > 0) u.uScan.value[0].copy(l.scan); this.walker?.only(trail(T)); }
				this.traffic(T);
			}, () => this.shadow(inside ? [20, -70, 260] : rideState(t0).shadow), Math.max(briefGlitch(T0), hunting(T0) ? 0 : inside ? int.glitch(t0) : rideGlitch(t0), campus && T0 >= M.room && T0 < M.room + 0.3 ? z.bend : 0), inside ? int.fade(t0) : 1, rushAt(t0) * Math.min(1, 0.45 + 0.6 * rate(T0)));
			return;
		}
		this.interior!.close();
		this.expose(frame, Math.min(T0 < M.map ? M.map : T0 + 1, nextCut(T0)), (T) => {
			const s = this.brief = briefState(T);
			applyPose(this.cam, briefPose(T)); if (this.cam.position.y < 60) { this.cam.near = 0.2; this.cam.updateProjectionMatrix(); }
			u.uTime.value = T; u.uCam.value.copy(this.cam.position); u.uRise.value = s.faces; u.uMap.value = s.roads;
			u.uFog.value = s.fog; u.uLine.value = s.line; u.uGain.value = s.gain; u.uClimb.value = 1;
			s.scan.forEach((v, i) => u.uScan.value[i].copy(v));
			this.traffic(T);
		}, () => this.shadow(briefState(T0).shadow), briefGlitch(T0), 1, briefState(T0).rush);
		this.brief = undefined;
	}

	/** Space, Shibuya and the flight to Tsujido; at the end the town of the briefing comes through, seen by the same camera. */
	private renderApproach(frame: number) {
		const T0 = frame / FPS, u = this.u, ap = this.approach!, s0 = approachState(T0);
		this.interior!.close(); this.station?.close(); this.laptop?.show(); this.picks?.show(null); this.xray?.show(null);
		const better = this.better;
		if (better) { better.on = T0 < M.rise + 1.7; this.sun.copy(better.on ? KEY : better.sun); u.tAO.value = better.white; u.uEmit.value = 0; if (better.on && better.q > 2) { this.r.setRenderTarget(better.glow); this.r.clear(); } }
		const draw = (T: number, w: number) => {
			const k = approachState(T).home;
			const add = (g: number) => { this.pass.copy.uniforms.tA.value = this.rtScene.texture; this.pass.copy.uniforms.uK.value = g; this.blit(this.pass.copy, this.rtAcc, false); };
			this.r.setRenderTarget(this.rtScene);
			if (better?.on) { this.drawBetter(T, w, ap); return; }
			if (k < 1 && this.run?.place(T)) { // another way to Tsujido, close to the ground
				const hp = homePose(approachPose(T)); applyPose(this.cam, hp); this.cam.up.copy(hp.up); this.cam.lookAt(hp.target); this.cam.rotateZ((hp.roll * Math.PI) / 180); this.cam.near = 0.5; this.cam.far = 20000; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
				this.r.clear(); this.r.render(this.run.scene, this.cam); add(w * (1 - k)); this.cam.near = 1;
			} else if (k < 1) { ap.place(T, this.cam); this.r.clear(); this.r.render(ap.sky, this.cam); this.r.render(ap.ground, this.cam); this.r.render(ap.town, this.cam); this.r.render(ap.net, this.cam); add(w * (1 - k)); }
			if (k > 0) {
				const p = approachPose(T), b = this.brief = briefState(M.title), h = altitude(p.pos);
				const hp = homePose(p); applyPose(this.cam, hp); this.cam.up.copy(hp.up); this.cam.lookAt(hp.target); this.cam.far = 60000; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
				u.uTime.value = T; u.uCam.value.copy(this.cam.position); u.uRise.value = b.faces; u.uMap.value = b.roads; u.uFog.value = 1 / Math.max(4600, h * 3.2); u.uLine.value = b.line; u.uGain.value = b.gain; u.uClimb.value = 1;
				u.uScan.value[0].set(0, 0, -1, 0); u.uScan.value[1].set(0, 0, -1, 0);
				this.traffic(T); this.sync(); this.posts!.v.value = 0;
				this.r.setRenderTarget(this.rtScene); this.r.clear(); this.r.render(this.flat, this.cam); this.r.render(this.scene, this.cam);
				if (this.run?.light(T, true)) { this.r.render(this.run.scene, this.cam); this.run.light(T, false); }
				add(w * k);
			}
		};
		this.expose(frame, Math.min(M.title - 1e-3, nextCut(T0)), () => {}, () => (s0.home > 0 ? this.shadow(briefState(M.title).shadow) : T0 > M.city - 0.5 ? (ap.place(T0, this.cam), this.shadow([0, 0, 1150], ap.shade)) : undefined), Math.max(briefGlitch(T0), zoomState(T0, frame).bend, photoAt(T0).glitch), s0.fade, s0.rush, draw);
		this.brief = undefined;
	}

	/** The town once for its depth, then the occlusion from it, then the picture; at D once more for what shines. */
	private drawBetter(T: number, w: number, ap: Approach) {
		const b = this.better!, u = this.u, r = this.r, c = this.cam, P = this.pass;
		const town = (to: THREE.WebGLRenderTarget, sky: boolean) => { r.setRenderTarget(to); r.clear(); if (sky) r.render(ap.sky, c); r.render(ap.ground, c); r.render(ap.town, c); };
		ap.place(T, c); if (b.q > 1) u.uFog.value = 1 / 9000; // the air is laid over the finished picture instead
		(P.ao.uniforms.uLens.value as THREE.Vector4).set(Math.tan((c.fov * Math.PI) / 360) * c.aspect, Math.tan((c.fov * Math.PI) / 360), c.near, c.far); // shared by the three passes
		u.tAO.value = b.white; town(this.rtScene, false);
		P.ao.uniforms.uSeed.value = (T * 977) % 61; this.blit(P.ao, b.ao); this.blit(P.aoSoft, b.soft);
		u.tAO.value = b.soft.texture; town(this.rtScene, true);
		const a = P.air.uniforms; a.tA.value = this.rtScene.texture; a.uK.value = w; a.uAir.value = b.q > 1 ? ramp(T, M.city, M.city + 1.2) * (1 - ramp(T, M.rise, M.rise + 0.7)) : 0; a.uHaze.value = b.q > 3 ? 0.22 : 1; a.uView.value.copy(c.matrixWorld);
		this.blit(P.air, this.rtAcc, false);
		if (b.q > 2) { u.uEmit.value = 1; town(b.emit, false); u.uEmit.value = 0; a.tA.value = b.emit.texture; a.uHaze.value = 0; a.uK.value = w * 1.15; this.blit(P.air, b.glow, false); }
		if (ap.net.visible) { // the railways lie over everything, out of the air
			r.setRenderTarget(this.rtScene); r.clear(); r.render(ap.net, c); const q = P.copy.uniforms; q.tA.value = this.rtScene.texture;
			q.uK.value = w; this.blit(P.copy, this.rtAcc, false); if (b.q > 2) { q.uK.value = w * 0.4; this.blit(P.copy, b.glow, false); }
		}
	}

	/** Every front follows the common one, except while the map is being built. */
	private sync() {
		const b = this.brief, L = this.layer, u = this.u;
		L.roads.value = b ? b.roads : u.uMap.value; L.rails.value = b ? b.rails : u.uMap.value; L.coast.value = b ? b.coast : u.uMap.value;
		L.edges.value = b ? b.edges : u.uRise.value; L.base.value = b ? b.edges : u.uMap.value;
		this.way.forEach((w, i) => { const mine = i === this.way.length - 1; w.o.visible = !!b && b.show > 0; if (b) w.v.set(mine ? b.chosen : b.others, mine ? b.wide : 0, mine ? b.show : b.show * b.dim * (b.others > 0 ? 0.8 : 0)); });
		if (this.posts) { this.posts.o.visible = !!b; this.posts.v.value = b?.posts ?? 0; }
	}

	/** The scene upside down under the ground. */
	private reflect() {
		const m = this.mirror;
		this.cam.updateMatrixWorld();
		m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
		m.projectionMatrix.copy(this.cam.projectionMatrix);
		m.matrixWorldInverse.copy(this.cam.matrixWorldInverse).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
		this.r.render(this.scene, m);
		this.r.clearDepth();
	}

	/** The shutter stays open longer the faster the long film runs. */
	private open = 1;
	private expose(frame: number, end: number, place: (t: number) => void, shadow: () => void, glitch: number, fade: number, rush = 0, draw?: (t: number, weight: number) => void) {
		const t0 = frame / FPS;
		const n = Math.round(this.opt.subframes * (rush > 0.5 ? 3 : rush > 0.2 ? 1.75 : 1)); // fast moves need finer steps
		this.r.setClearColor(0x000000, 1);
		this.r.setRenderTarget(this.rtAcc);
		this.r.clear();
		for (let k = 0; k < n; k++) {
			// ~145 degree shutter, never crossing a cut
			const t = Math.min(end - 1e-4, t0 + (k / n) * (this.look?.shutter ?? 0.4) * this.open / FPS);
			if (draw) { if (k === 0) shadow(); draw(t, 1 / n); continue; }
			place(t); this.sync();
			if (this.look) { this.u.uLine.value *= this.look.lines ?? 1; this.u.uGain.value *= this.look.gain ?? 1; }
			if (k === 0) shadow();
			this.r.setRenderTarget(this.rtScene);
			this.r.clear();
			if (this.look?.sky) { this.r.setClearColor(new THREE.Color().setRGB(...this.look.sky, THREE.LinearSRGBColorSpace), 1); this.r.clear(); this.r.setClearColor(0x000000, 1); }
			if (this.look?.gloss) this.reflect();
			this.r.render(this.flat, this.cam);
			this.r.render(this.scene, this.cam);
			this.pass.copy.uniforms.tA.value = this.rtScene.texture;
			this.pass.copy.uniforms.uK.value = 1 / n;
			this.blit(this.pass.copy, this.rtAcc, false);
		}
		// bloom
		const lamps = this.better?.on && this.better.q > 2; let src = lamps ? this.better!.glow : this.rtAcc;
		this.down.forEach((d, i) => {
			const u = this.pass.down.uniforms;
			u.tA.value = src.texture; u.uT.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i === 0 && !lamps ? 1 : 0;
			this.blit(this.pass.down, d); src = d;
		});
		for (let i = this.down.length - 1; i >= 0; i--) {
			const u = this.pass.up.uniforms, c = this.pass.copy.uniforms;
			c.tA.value = this.down[i].texture; c.uK.value = 0.5;
			this.blit(this.pass.copy, this.up[i]);
			if (i < this.down.length - 1) {
				const s = this.up[i + 1];
				u.tA.value = s.texture; u.uT.value.set(1 / s.width, 1 / s.height); u.uK.value = 0.62;
				this.blit(this.pass.up, this.up[i], false);
			}
		}
		const f = this.pass.final.uniforms;
		f.tA.value = this.rtAcc.texture; f.tB.value = this.up[0].texture; f.uSeed.value = (frame * 0.6180339) % 1 * 97;
		f.uGlitch.value = glitch; f.uRush.value = rush;
		f.uFade.value = fade;
		this.blit(this.pass.final, null);
		this.r.getContext().finish();
	}
}

/** Distortion burst around each cut (2 frames before, 4 after). */
export const glitchAt = (t: number) => {
	let g = 0;
	for (const c of [CUE.cut2, CUE.cut3, CUE.cut4, CUE.blackout]) {
		const d = t - c;
		if (d >= -0.07 && d < 0) g = Math.max(g, 0.55 + d * 5);
		if (d >= 0 && d < 0.14 && c !== CUE.blackout) g = Math.max(g, 0.9 * Math.pow(1 - d / 0.14, 2));
	}
	return g;
};
