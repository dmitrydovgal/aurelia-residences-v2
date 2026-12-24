import * as THREE from 'three';
import { Geo } from '../engine/geo.js';
import { HASH, NOISE, WORLD_PARS, SHADOW_PARS, BRDF } from '../engine/glsl.js';
import { U, COMMON_DEFINES } from '../engine/uniforms.js';
import { INTERIOR_LAYER, SHADOW_LAYER } from '../engine/shadows.js';
import { LINES } from '../world/materials.js';
import { WATER_LAYER } from '../world/river.js';
import { floorY } from '../world/plan.js';
import { BAGS } from '../world/tower.js';
import { windows, depthLookup } from '../world/windows.js';
import { TYPES, typeOf } from './homes.js';
import { FLATS } from './flats.js';
import { makeMaterial, MATS } from './materials.js';
import { paint, ART } from './pictures.js';

const V3 = THREE.Vector3;
export const MIRROR_LAYER = 6;

/** what the workers sent, as geometry again; without workers everything is made here */
function receive(flat, spec) {
  if (!flat) return spec.build();
  for (const p of flat.parts) { p.geo = new THREE.BufferGeometry(); for (const [n, a, k, norm] of p.attributes) p.geo.setAttribute(n, new THREE.BufferAttribute(a, k, norm)); p.geo.setIndex(new THREE.BufferAttribute(p.index, 1)); p.geo.boundingSphere = new THREE.Sphere(new V3(...p.ball), p.ball[3]); p.geo.boundingBox = new THREE.Box3(new V3(...p.box.slice(0, 3)), new V3(...p.box.slice(3))); }
  return flat;
}
const picture = (c) => { const t = new THREE.Texture(c); t.flipY = !(c instanceof ImageBitmap); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };

/** One of the three residences: a set of meshes that moves to whichever storey is opened. The building hides its own windows there */
class Flat {
  constructor(engine, id, { hosts, baked, flat, art, mirror, pool }) {
    const spec = this.spec = FLATS[id]; this.id = id; this.engine = engine; this.host = hosts[spec.host]; this.hosts = hosts; this.group = new THREE.Group(); this.group.name = `apartment-${id}`; this.group.visible = false; this.floor = null; this.gain = 1.7; this.lamps = 1.5; this.pool = pool;
    this.data = receive(flat, spec); this.probes = spec.probes;
    this.light = { uLight: { value: new THREE.Vector4(1, 1, 1, 0.35) }, uKey: { value: new V3(0, 0.45, 0.85).normalize() }, uLmA: { value: null }, uLmB: { value: null } }; const mir = this.mirror = mirror;
    this.rooms = Object.fromEntries(Object.keys(this.probes).map((k) => [k, { uRoom: { value: null }, uRoomPos: { value: new V3() }, uRoomMin: { value: new V3() }, uRoomMax: { value: new V3() }, uRoomK: { value: 1 } }]));
    this.setLight(baked);

    this.sliding = new THREE.Group(); this.group.add(this.sliding); this.meshes = [];
    for (const p of this.data.parts) {
      const room = this.rooms[spec.probeOf[p.room] || p.room], lm = p.lightmap, polished = MATS[p.mat].o(() => null).mirror, flame = p.mat === 'fire'; if (polished && p.mat !== 'mirror') this.polishedFloor = true;
      const m = new THREE.Mesh(p.geo, makeMaterial(p.mat, engine.tex, room, this.light, { ...art, plan: spec.sdf, defines: { ...(lm ? { LIGHTMAP: 1 } : {}), ...(polished ? { MIRROR: 1 } : {}) }, uniforms: polished ? { uMirror: mir.uMirror, uMirrorM: mir.uMirrorM, uMirrorK: p.mat === 'mirror' ? mir.wallK : mir.floorK } : {} }));
      const solid = p.mat !== 'glow' && p.mat !== 'contact' && !flame; m.name = `apt:${p.key}`; if (solid) m.layers.enable(INTERIOR_LAYER); if (p.room === 'terrace' && solid) m.layers.enable(SHADOW_LAYER); if (p.mat === 'contact') m.renderOrder = 2; if (flame) m.renderOrder = 12; if (!polished && p.room !== 'halo') m.layers.enable(MIRROR_LAYER); (p.room === 'door' ? this.sliding : this.group).add(m); this.meshes.push(m);
    }
    this.#glass(); this.back = []; if (spec.backBays) this.#backFacade();
    { const g = new Geo(); for (const b of spec.solids) g.box(...b); const m = new THREE.Mesh(g.build(), new THREE.MeshBasicMaterial()); m.layers.set(INTERIOR_LAYER); m.name = 'apt:caster'; this.group.add(m); }
    engine.scene.add(this.group); this.raw = {};
  }

  /* ---- light ---- */
  /** b: result of loadLight() or of a fresh bake; without it every surface gets the same soft light */
  setLight(b) {
    const parts = this.data.parts, n = this.data.size;
    const ok = b && b.hash === this.data.hash; this.isBaked = ok;
    if (b && !ok) console.warn(`light of the ${this.id} residence is out of date, bake again`, b.hash, this.data.hash);
    let o = 0; const mean = {}; // average daylight and lamplight of every room: tells how far a reflection has to be dimmed later in the evening
    for (const p of parts) if (!p.lightmap) {
      const c = p.geo.attributes.position.count; let A, B;
      if (ok) { A = b.vertexA.subarray(o * 4, (o + c) * 4); B = b.vertexB.subarray(o * 4, (o + c) * 4); } else { A = new Uint8Array(c * 4).fill(76); B = new Uint8Array(c * 4).fill(84); }
      p.geo.setAttribute('aIrrA', new THREE.BufferAttribute(A, 4, true)); p.geo.setAttribute('aIrrB', new THREE.BufferAttribute(B, 4, true)); o += c;
      const q = mean[this.spec.probeOf[p.room] || p.room] ||= [0, 0, 0, 0, 0]; for (let i = 0; i < c * 4; i += 16) { for (let j = 0; j < 3; j++) q[j] += A[i + j] ** 2; q[3] += 0.3 * B[i] ** 2 + 0.59 * B[i + 1] ** 2 + 0.11 * B[i + 2] ** 2; }
    }
    this.mean = mean;
    const tex = (img, v) => { const t = img ? new THREE.Texture(img) : new THREE.DataTexture(new Uint8Array(4).fill(v), 1, 1); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    this.light.uLmA.value = tex(ok && b.mapA, 76); this.light.uLmB.value = tex(ok && b.mapB, 84); this.texels = n; this.day = (ok && b.day) || [[1, 1, 1], [0.42, 0.55, 0.85], [0.05, 0.08, 0.16]];
  }

  /** daylight and lamps for the present moment of the evening */
  #at(t) { const i = Math.min(1, Math.floor(t)), f = t - i, a = this.day[i], b = this.day[i + 1], c = (j) => (a[j] + (b[j] - a[j]) * f) * this.gain; return [c(0), c(1), c(2), this.lamps * (0.62 + 0.38 * THREE.MathUtils.smoothstep(t, 0.1, 1.2))]; }
  applyLight(t) {
    const now = this.#at(t), k = THREE.MathUtils.smoothstep(t, 0.1, 1.2), c = (j) => now[j];
    this.light.uLight.value.set(...now); this.light.uKey.value.set(0, 0.45 + 0.5 * k, 0.85 - 0.5 * k).normalize();
    if (this.moments) { const m = this.moments[t < 0.5 ? 0 : 1]; for (const k2 of Object.keys(this.probes)) this.rooms[k2].uRoom.value = m[k2].texture; }
    const then = this.moments && this.#at(t < 0.5 ? 0 : 1), sum = (q, l) => q[0] * l[0] * 0.3 + q[1] * l[1] * 0.59 + q[2] * l[2] * 0.11 + q[3] * l[3]; for (const k2 of Object.keys(this.probes)) { const q = this.mean[k2]; this.rooms[k2].uRoomK.value = then && q ? sum(q, now) / Math.max(1e-6, sum(q, then)) : 1; }
  }

  /** daylight on the pictures behind all the other windows */
  dayOf(t) { const q = this.#at(t); return [q[0] * 1.12, q[1], q[2] * 0.86]; }

  /* ---- panes ---- */
  #glass() {
    const g = new Geo(), leaf = new Geo(), pane = (q, path, y0, y1, room) => { let s = 0; const b = q.count; path.forEach((p, i) => { if (i) s += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z); for (const y of [y0, y1]) { q.color(room / 8, 0, 0, 0); q.v(p.x, y, p.z, p.nx, 0, p.nz, s, y); } }); for (let i = 0; i + 1 < path.length; i++) { const k = b + i * 2; q.quad(k, k + 2, k + 3, k + 1); } };
    this.spec.panes(pane, g, leaf);
    const mat = this.glassMat = heroGlass(this.rooms, this.light, this.spec.glass); for (const [q, p] of [[g, this.group], [leaf, this.sliding]]) { const m = new THREE.Mesh(q.build(), mat); m.name = 'apt:glass'; m.renderOrder = 19; p.add(m); (this.panes ||= []).push(m); }
  }

  /** the half of the storey that is not part of this flat keeps the tower's own windows */
  #backFacade() {
    const tower = this.host, bags = Object.fromEntries(BAGS.map((k) => [k, new Geo()])); windows(bags, { bays: this.spec.backBays, depth: depthLookup(tower.outline, 1), seed: 12 }); 
    for (const n of ['frame', 'glass']) { const geo = bags[n].build(); geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([5, 0.3, 0, 0]), 4)); const m = new THREE.InstancedMesh(geo, tower.mats[n], 1); m.setMatrixAt(0, new THREE.Matrix4()); m.frustumCulled = false; m.name = `apt:back-${n}`; this.group.add(m); this.back.push(m); }
  }

  /** take the place of what the building shows on this storey, or give it back */
  #replace(k, on) {
    const { tower, crown, decor } = this.hosts; decor?.show(k, !on); if (this.spec.host === 'crown') { crown.meshes.frame.visible = crown.meshes.glass.visible = !on; return; }
    const Z = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(); for (const n of ['frame', 'glass']) for (const m of tower.meshes[n]) { const i = m.userData.floors.indexOf(k); if (i >= 0) { m.setMatrixAt(i, on ? Z : M.makeTranslation(0, floorY(k), 0)); m.instanceMatrix.needsUpdate = true; } }
  }

  /** put the flat into a storey (null: close it) */
  open(floor) {
    if (floor === this.floor) return; if (this.floor !== null) this.#replace(this.floor, false); this.floor = floor; this.group.visible = floor !== null; if (floor === null) return;
    this.#replace(floor, true); const y = floorY(floor), { shadows, scene, sun } = this.engine; this.group.position.set(0, y, 0); this.group.updateMatrixWorld(true);
    for (const m of this.back) { m.geometry.attributes.aInst.array[0] = floor; m.geometry.attributes.aInst.needsUpdate = true; }
    for (const [k, p] of Object.entries(this.probes)) { const u = this.rooms[k]; u.uRoomPos.value.set(p.at[0], p.at[1] + y, p.at[2]); u.uRoomMin.value.set(p.min[0], p.min[1] + y, p.min[2]); u.uRoomMax.value.set(p.max[0], p.max[1] + y, p.max[2]); }
    shadows.renderInterior(scene, sun, y, this.spec.shadow);
  }

  /** exposure for somebody standing at p (storey coordinates) */
  exposureAt(p, t) { let s = 0, w = 0; const i = Math.min(1, Math.floor(t)), f = t - i; for (const e of Object.values(this.spec.eye)) { const d = Math.exp(-((p.x - e[0]) ** 2 + (p.z - e[1]) ** 2) / 5.5) + 1e-9; w += d; s += d * (e[2 + i] + (e[3 + i] - e[2 + i]) * f); } return s / w; }

  /** 0 closed … 1 open */
  setDoor(t) { this.sliding.position.x = -1.735 * t; }

  /** everything that must not be there while the flat is photographed for reflections */
  #photograph(fn) {
    const { engine } = this, r = engine.renderer, old = r.getRenderTarget(), auto = r.autoClear, alpha = r.getClearAlpha(), m = this.mirror, k0 = [m.floorK.value, m.wallK.value]; r.autoClear = true; U.uRaw.value = 1; m.floorK.value = m.wallK.value = 0; this.panes.forEach((q) => { q.visible = false; });
    fn(r); U.uRaw.value = 0; this.panes.forEach((q) => { q.visible = true; }); [m.floorK.value, m.wallK.value] = k0; r.setRenderTarget(old); r.autoClear = auto; r.setClearAlpha(alpha);
  }

  /** reflections of all rooms in the present light; two passes, so that rooms see each other's reflections */
  captureRooms(passes = 1, only = null) {
    const { engine } = this; if (this.floor === null) return {}; this.pm ||= new THREE.PMREMGenerator(engine.renderer); const out = {}, size = engine.quality.name === 'low' ? 128 : 256; this.moments = null; engine.applyLight();
    this.#photograph((r) => {
      const cam = this.cubeCam ||= new THREE.CubeCamera(0.05, 9000, null); for (const u of Object.values(this.rooms)) u.uRoom.value = u.rt?.texture || U.uEnvA.value;
      for (let i = 0; i < passes; i++) for (const [k, p] of Object.entries(this.probes)) {
        if (only && !only.includes(k)) continue; const raw = this.raw[k] ||= new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter });
        cam.renderTarget = raw; cam.position.set(p.at[0], p.at[1] + this.group.position.y, p.at[2]); cam.updateMatrixWorld(true); cam.update(r, engine.scene);
        out[k]?.dispose(); const rt = out[k] = this.pm.fromCubemap(raw.texture); this.rooms[k].rt = rt; this.rooms[k].uRoom.value = rt.texture;
      }
    });
    return out;
  }

  /** the reflections at golden hour and after sunset, taken once and kept: they hardly change from storey to storey */
  async captureMoments(floor, pause = () => {}) {
    const { engine } = this, t0 = engine.evening, was = this.floor, all = []; this.open(floor); for (const t of [0, 1]) { engine.evening = t; all.push(this.captureRooms(2)); await pause(); }
    this.moments = all; this.open(was); engine.evening = t0; engine.applyLight(); for (const q of Object.values(this.raw)) q.dispose(); this.raw = {}; this.pm.dispose(); this.pm = null;
  }

  /** pictures of three rooms for the windows of all the other storeys: lamps in rgb, daylight in alpha, −1 where one looks out through a window */
  captureFacade(out) {
    const { engine } = this, size = engine.quality.name === 'high' ? 512 : 256, scene = new THREE.Scene(), home = this.group.parent, vis = this.group.visible, black = new THREE.WebGLCubeRenderTarget(1), hidden = [], day = this.light.uLight.value, sun = U.uSunCol.value.clone(), y = this.group.position.y;
    engine.applyLight(); const L = day.clone(); scene.add(this.group); this.group.visible = true; for (const m of [...this.meshes, ...this.back]) if (/terrace\||sheer|concrete|back-|contact/.test(m.name) && m.visible) { m.visible = false; hidden.push(m); }
    for (const u of Object.values(this.rooms)) u.uRoom.value = black.texture;
    const opt = { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter }, A = new THREE.WebGLCubeRenderTarget(size, opt), B = new THREE.WebGLCubeRenderTarget(size, opt), cam = new THREE.CubeCamera(0.05, 60, null), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
    const mat = new THREE.ShaderMaterial({ uniforms: { uA: { value: A.texture }, uB: { value: B.texture }, uF: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 vUv; uniform samplerCube uA, uB; uniform int uF; void main(){ vec2 p = vUv; vec3 d = uF == 0 ? vec3(1., -p.y, -p.x) : uF == 1 ? vec3(-1., -p.y, p.x) : uF == 2 ? vec3(p.x, 1., p.y) : uF == 3 ? vec3(p.x, -1., -p.y) : uF == 4 ? vec3(p.x, -p.y, 1.) : vec3(-p.x, -p.y, -1.); vec4 a = textureLod(uA, d, 0.), b = textureLod(uB, d, 0.); float l = dot(b.rgb, vec3(.3, .59, .11)); gl_FragColor = vec4(min(a.rgb, vec3(12.)), mix(-1., min(l, 6.), b.a)); }' }); quad.material = mat;
    this.#photograph((r) => {
      r.setClearColor(0x000000, 0);
      for (const [k, at] of [['a', [-5.6, 1.6, 5.8]], ['b', [1.575, 1.6, 5.8]], ['c', [7.25, 1.6, 8.0]]]) {
        cam.position.set(at[0], at[1] + y, at[2]); cam.updateMatrixWorld(true); U.uSunCol.value.setRGB(0, 0, 0);
        for (const [rt, v] of [[A, [0, 0, 0, 1]], [B, [1, 1, 1, 0]]]) { day.set(...v); cam.renderTarget = rt; cam.update(r, scene); }
        const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); for (let f = 0; f < 6; f++) { mat.uniforms.uF.value = f; r.setRenderTarget(rt, f); r.render(quad, flat); } out[k].value = rt.texture;
      }
    });
    U.uSunCol.value.copy(sun); day.copy(L); hidden.forEach((m) => { m.visible = true; }); home.add(this.group); this.group.visible = vis; A.dispose(); B.dispose(); mat.dispose(); quad.geometry.dispose(); out.size.value = size; out.on.value = 1; for (const u of Object.values(this.rooms)) u.uRoom.value = u.rt?.texture || U.uEnvA.value; black.dispose();
  }

  /* ---- polished floor, bathroom mirror, pool ---- */
  reflect(e) {
    const m = this.mirror, c = e.camera, y = this.group.position.y, p = c.position, { spec } = this; m.floorK.value = m.wallK.value = m.poolK.value = 0;
    this.inside = this.floor !== null && spec.inside(p, p.y - y); const room = this.inside && spec.indoors(p); this.panes?.forEach((q) => { q.renderOrder = room ? 21 : 19; });
    if (!this.inside || !e.quality.mirror) return; const bath = spec.mirror.seen(p), pool = !room && this.pool; if (!bath && !pool && !this.polishedFloor) return;
    const k = e.quality.mirror * (bath ? 1.6 : 1), aa = bath ? 4 : 0, w = Math.max(4, Math.round(e.size.x * k)), h = Math.max(4, Math.round(e.size.y * k));
    if (!m.rt || m.rt.width !== w || m.rt.height !== h || m.rt.samples !== aa) { m.rt?.dispose(); m.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true, samples: aa, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); }
    const M = m.cam, axis = bath ? spec.mirror.axis : 'y', plane = bath ? spec.mirror.at : pool ? y - 0.05 : y, dir = c.getWorldDirection(new V3()), look = p.clone().add(dir), up = new V3(0, 1, 0).applyQuaternion(c.quaternion), flip = (v) => { v[axis] = 2 * plane - v[axis]; return v; };
    M.layers.set(MIRROR_LAYER); if (bath) M.layers.enable(WATER_LAYER); M.position.copy(flip(p.clone())); up[axis] *= -1; M.up.copy(up); M.lookAt(flip(look)); M.fov = c.fov; M.aspect = c.aspect; M.near = 0.05; M.far = 9000; M._reversedDepth = c._reversedDepth; M.updateProjectionMatrix(); M.updateMatrixWorld(true);
    (pool ? pool.uPoolM : m.uMirrorM).value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(M.projectionMatrix).multiply(M.matrixWorldInverse);
    m.uMirror.value = m.pool.value = null; e.renderer.setRenderTarget(m.rt); e.renderer.clear(true, true, false); e.renderer.render(e.scene, M); (pool ? m.pool : m.uMirror).value = m.rt.texture; (pool ? m.poolK : bath ? m.wallK : m.floorK).value = 1;
  }
}

/** The residence a visitor is in: opens the right one of the three on every storey. The others wait, invisible */
export class Apartment {
  constructor(engine, { tower, crown, decor }, baked, sent) {
    this.engine = engine; this.floor = null; this.door = 0; const pics = (sent?.pictures || ART.map((i) => paint(i))).map(picture), grey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); grey.needsUpdate = true;
    const mirror = this.mirror = { rt: null, uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, floorK: { value: 0 }, wallK: { value: 0 }, pool: crown.pool.uPool, poolK: crown.pool.uPoolK, cam: new THREE.PerspectiveCamera() };
    this.flats = {}; for (const id of Object.keys(TYPES)) this.flats[id] = new Flat(engine, id, { hosts: { tower, crown, decor }, baked: baked[id], flat: sent?.[id], art: { art: pics, flat: grey }, mirror, pool: id === 'penthouse' ? crown.pool : null });
    this.now = this.flats.signature;
    for (const n of ['stone', 'soffit', 'rail']) tower.meshes[n].forEach((m) => m.layers.enable(INTERIOR_LAYER)); for (const n of ['stone', 'soffit', 'rail', 'paver', 'ring', 'under', 'roof', 'coreFrame', 'beds']) crown.meshes[n].layers.enable(INTERIOR_LAYER); // the storey above shades the terrace and the rooms
    for (const n of ['ring', 'under', 'coreFrame', 'coreGlass', 'lamp', 'beds', 'rail']) crown.meshes[n].layers.enable(MIRROR_LAYER); decor.group.traverse((m) => m.layers.enable(MIRROR_LAYER));
    engine.onPrepass((e) => this.now.reflect(e));
  }
  get group() { return this.now.group; } get data() { return this.now.data; } get plan() { return TYPES[this.now.id].plan; } get type() { return this.now.id; } get isBaked() { return Object.values(this.flats).every((f) => f.isBaked); }

  open(floor) {
    if (floor === this.floor) return; const { engine } = this, next = floor === null ? this.now : this.flats[typeOf(floor)]; if (next !== this.now) this.now.open(null); this.now = next; this.floor = floor;
    next.setDoor(this.door); next.open(floor); next.applyLight(engine.evening); engine.shadows.renderNear(engine.scene);
  }
  setDoor(t) { this.door = t; this.now.setDoor(t); }
  exposureAt(p, t) { return this.now.exposureAt(p, t); }
  applyLight(t) { this.now.applyLight(t); this.facade?.day.value.set(...this.flats.signature.dayOf(t)); }
  setLight(id, b) { this.flats[id].setLight(b); }
  captureRooms(...a) { return this.now.captureRooms(...a); }
  /** every residence photographs its rooms once, on a storey of its own */
  async capture(rooms, pause = () => {}) {
    for (const [id, f] of Object.entries(this.flats)) { this.open(f.spec.home); if (id === 'signature') { f.captureFacade(rooms); this.facade = rooms; await pause(); } await f.captureMoments(f.spec.home, pause); } this.open(null);
  }
}

/** window panes of the opened storey: from outside they mirror the city, from inside the room */
function heroGlass(rooms, light, { room, soffit: [s0, s1, reach], shower }) {
  const F = (v) => v.toFixed(3);
  const L = rooms.living;
  return new THREE.ShaderMaterial({
    name: 'hero-glass', defines: { ...COMMON_DEFINES, INTERIOR: 1 }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    uniforms: { ...U, ...light, uK0: L.uRoomK, uK1: rooms.dining.uRoomK, uK2: rooms.bedroom.uRoomK, uK3: rooms.bath.uRoomK, uR0: L.uRoom, uP0: L.uRoomPos, uA0: L.uRoomMin, uB0: L.uRoomMax, uR1: rooms.dining.uRoom, uP1: rooms.dining.uRoomPos, uA1: rooms.dining.uRoomMin, uB1: rooms.dining.uRoomMax, uR3: rooms.bath.uRoom, uP3: rooms.bath.uRoomPos, uA3: rooms.bath.uRoomMin, uB3: rooms.bath.uRoomMax, uR2: rooms.bedroom.uRoom, uP2: rooms.bedroom.uRoomPos, uA2: rooms.bedroom.uRoomMin, uB2: rooms.bedroom.uRoomMax },
    vertexShader: 'attribute vec4 color; varying vec3 vWp; varying vec3 vN; varying vec2 vUv; flat varying float vK; void main(){ vK = color.r; vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.); vWp = wp.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `${HASH}${NOISE}${WORLD_PARS}${SHADOW_PARS}${BRDF}${LINES} varying vec3 vWp; varying vec3 vN; varying vec2 vUv; flat varying float vK;
      uniform samplerCube uReflA, uReflB, uR0, uR1, uR2, uR3; uniform vec3 uP3, uA3, uB3, uP0, uA0, uB0, uP1, uA1, uB1, uP2, uA2, uB2, uBounce, uWarm; uniform vec4 uLight; uniform float uK0, uK1, uK2, uK3;
      vec3 boxed(vec3 r, vec3 lo, vec3 hi, vec3 c){ vec3 i = 1. / (abs(r) + 1e-4) * sign(r), m = max((hi - vWp) * i, (lo - vWp) * i); return vWp + r * max(0., min(min(m.x, m.y), m.z)) - c; }
      void main(){
        vec3 V = normalize(cameraPosition - vWp), N = normalize(vN); bool out_ = dot(N, V) > 0.; if (!out_) N = -N;
        float id = floor(vWp.x * .9) + floor(vWp.z * .7) * 7.; vec3 T = normalize(cross(vec3(0., 1., 0.), N)); vec3 n = normalize(N + T * (hash11(id) - .5) * .006 + vec3(0., 1., 0.) * (hash11(id + 3.) - .5) * .006);
        float nv = max(dot(n, V), 1e-3), F = .05 + .95 * pow(1. - nv, 5.); vec3 R = reflect(-V, n), refl; float a;
        if (out_ && vK < .06) { refl = mix(textureLod(uReflA, R, 0.).rgb, textureLod(uReflB, R, 0.).rgb, uEnvMix); float o = max(1e-3, dot(R, N)), y = vWp.y - uA0.y; float up = smoothstep(${F(s0)}, ${F(s1)}, y + R.y / o * ${F(reach)}), dn = smoothstep(.12, .02, y + R.y / o * ${F(reach)});
          vec3 day = envAt(N, ENV_MAX_LOD); refl = mix(refl, vec3(.60, .555, .485) * (day * .3 + uBounce * .55 + uWarm * .3), up); refl = mix(refl, vec3(.50, .455, .395) * (day * .45 + uSunCol * .10), dn * .9); F = clamp(F * 1.9 + .05, 0., 1.); a = F + (1. - F) * .20; }
        else if (vK > .06) { refl = textureLod(uR3, boxed(R, uA3, uB3, uP3), .35).rgb * uK3; a = F + (1. - F) * .05; }
        else { int q = ${room}; refl = q == 0 ? textureLod(uR0, boxed(R, uA0, uB0, uP0), .35).rgb * uK0 : q == 1 ? textureLod(uR1, boxed(R, uA1, uB1, uP1), .35).rgb * uK1 : q == 2 ? textureLod(uR2, boxed(R, uA2, uB2, uP2), .35).rgb * uK2 : textureLod(uR3, boxed(R, uA3, uB3, uP3), .35).rgb * uK3; F = clamp(F * 1.7, 0., 1.); a = F + (1. - F) * .06; }
        vec3 col = refl * F;
        if (dot(vN, uSunDir) > 0.) { vec3 H = normalize(uSunDir + V); float s = sunShadow(vWp, vN) * (vK > .06 ? .3 : 1.); if (out_) col += uSunCol * s * D_GGX(.0008, max(dot(n, H), 0.)) * .010 * F; col += uSunCol * s * .0035 * (.4 + vnoise(vWp.xy * 6. + vWp.z * 5.)); }
        if (vK > .06) { vec2 aa = fwidth(vUv) + 1e-5; float e = lineCov(abs(vUv.y - ${F(shower)}), .014, aa.y); col += vec3(.20, .28, .25) * e * .4; a = max(a, e * .6); }
        vec4 o = finalizeNoHaze(col / max(a, 1e-3), 1.); gl_FragColor = vec4(o.rgb * a, a);
      }`,
  });
}
