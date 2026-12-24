import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { Geo } from '../engine/geo.js';
import { floorY, FLOORS, HOMES, LEVELS, outline, offsetPath, PATTERNS, patternOf, terraceDepth, crownEdge } from '../world/plan.js';
import { homeOf, TYPES } from '../apartment/homes.js';
import { Nav } from './nav.js';
import { Walker, wrap } from './Walker.js';
import { Curve, storyView } from './story.js';
import { BLOCKS, HOLD, HOLD_RANGE, HOURS } from './meta.js';

const V3 = THREE.Vector3, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
export const roomPose = (rooms, id) => { const { eye, look } = rooms[id], dx = look[0] - eye[0], dz = look[2] - eye[2]; return { x: eye[0], z: eye[2], yaw: Math.atan2(dx, dz), pitch: Math.atan2(look[1] - eye[1], Math.hypot(dx, dz)) }; };

/**
 * Directs the visit. mode: story (camera follows the scroll) → flight (into the chosen floor) → walk (free movement in the flat).
 * `state` is what the interface shows; `subscribe` for React, `onFrame` for things that move every frame.
 */
export class Experience {
  constructor(engine, world, { reduced = false } = {}) {
    Object.assign(this, { engine, world, reduced }); this.apt = world.apartment; this.cam = engine.camera; this.cam.near = 0.08;
    this.state = { mode: 'story', block: 0, picking: false, hover: null, floor: null, room: null, hour: 1, visited: [], gliding: false }; this.subs = new Set(); this.frames = new Set();
    this.u = 0; this.target = 0; this.view = {}; this.pointer = new THREE.Vector2(0, 0); this.sway = new THREE.Vector2(); this.fade = 0; this.fadeTo = 0; this.evening = 0; this.indoor = 0; this.drag = null; this.time = 0; this.wide = 1;
    this.navs = Object.fromEntries(Object.entries(this.apt.flats).map(([id, f]) => [id, new Nav(f.data.blocks, TYPES[id].plan, f.spec.home)])); this.nav = this.navs.signature; this.walker = new Walker(this.nav, { reduced }); this.ray = new THREE.Raycaster(); this.#pickers(); this.#ring();
    engine.onUpdate((dt) => this.update(dt));
  }

  /* ---- state ---- */
  set(patch) { let diff = false; for (const k of Object.keys(patch)) if (this.state[k] !== patch[k]) diff = true; if (!diff) return; this.state = { ...this.state, ...patch }; this.subs.forEach((f) => f()); }
  subscribe = (f) => { this.subs.add(f); return () => this.subs.delete(f); };
  snapshot = () => this.state;
  onFrame(f) { this.frames.add(f); return () => this.frames.delete(f); }

  /** scroll position in blocks */
  scroll(u, jump = false) { this.target = clamp(u, 0, BLOCKS.length); if (jump) this.u = this.target; }

  /* ---- choosing a floor ---- */
  #pickers() {
    this.pickers = new THREE.Group(); const L = outline({ arc: 8, step: 2 }), shapes = PATTERNS.map((P) => { const g = new Geo(), E = offsetPath(L, (s) => terraceDepth(P, s, L)); g.extrude(E.map((q) => [q.x, q.z]), -0.55, 3.05, { bottom: true }); const b = g.build(); b.computeBoundingSphere(); return b; }), mat = new THREE.MeshBasicMaterial();
    for (const k of FLOORS) { const m = new THREE.Mesh(shapes[patternOf(k)], mat); m.position.y = floorY(k); m.userData.floor = k; m.updateMatrixWorld(true); this.pickers.add(m); }
    const g = new Geo(), ring = outline({ half: 9.5, front: 9.2, back: -12.6, rf: 4.6, rb: 3.4, arc: 8, step: 2 }); g.extrude(crownEdge().filter((_, i) => i % 2 === 0).map((q) => [q.x, q.z]), -0.55, 1.2, { bottom: true }).extrude(ring.map((q) => [q.x, q.z]), 1.2, 5.6); const m = new THREE.Mesh(g.build(), mat); m.geometry.computeBoundingSphere(); m.position.y = floorY(LEVELS.crown); m.userData.floor = LEVELS.crown; m.updateMatrixWorld(true); this.pickers.add(m);
  }
  floorAt(ndc) { this.ray.setFromCamera(ndc, this.cam); const h = this.ray.intersectObjects(this.pickers.children, false)[0]; return h ? h.object.userData.floor : null; }
  hover(floor) { this.set({ hover: floor }); }

  /* ---- into a flat ---- */
  /** open a storey and use the plan of the residence on it */
  #open(floor) { this.apt.open(floor); this.home = homeOf(floor); this.nav = this.walker.nav = this.navs[this.home.id]; this.nav.setFloor(floor); }
  enter(floor, room = 'living') {
    if (this.state.mode === 'walk') { this.changeFloor(floor); return; } if (this.state.mode !== 'story') return;
    this.#open(floor); const c = this.cam, y = floorY(floor), d = c.getWorldDirection(new V3()), end = roomPose(this.home.rooms, 'living'), p0 = c.position, yaw0 = Math.atan2(d.x, d.z), full = yaw0 < 0 ? yaw0 + 2 * Math.PI : yaw0;
    const K = [ // share of the flight, position, yaw, pitch, lens, picture shift
      [0, [p0.x, p0.y, p0.z], full, Math.asin(d.y), c.fov, this.engine.shift.x],
      ...this.home.plan.flight.map(([t, [x, h, z], yaw, pitch, fov]) => [t, [x, y + h, z], yaw, pitch, fov, 0]),
      [1, [end.x, y + 1.56, end.z], end.yaw, end.pitch, this.fovInside(), 0]];
    this.flight = { t: 0, T: this.reduced ? 0.9 : 8.2, y, room, kind: 'in', pos: new Curve(K, (k) => k[1]), rot: new Curve(K, (k) => [k[2], k[3]]), rest: new Curve(K, (k) => [k[4], k[5]]) };
    if (this.reduced) { this.fade = this.fadeTo = 1; }
    this.set({ mode: 'flight', floor, hover: null, room: 'living', picking: false, hour: Math.round(this.evening) });
  }
  /** speeds up the flight */
  hurry() { if (this.flight) this.flight.fast = true; }

  /** back to the tower, in front of the floor one has left */
  leave() {
    if (this.state.mode !== 'walk') return; this.walker.stop();
    this.#dip(() => {
      const y = floorY(this.state.floor), { out } = this.home.plan, h = storyView(HOLD), s = this.shiftFor(h.shift), dir = h.look.clone().sub(h.pos).normalize(), T = [[0, [out[0], y + out[1], out[2]], Math.PI, -0.03, 42, 0], [1, [h.pos.x, h.pos.y, h.pos.z], Math.PI, Math.asin(dir.y), this.fovOutside(h.fov), s]];
      this.flight = { t: 0, T: this.reduced ? 0.01 : 3.4, y, kind: 'out', pos: new Curve(T, (k) => k[1]), rot: new Curve(T, (k) => [k[2], k[3]]), rest: new Curve(T, (k) => [k[4], k[5]]), hour: this.evening }; this.u = this.target = HOLD; this.apt.setDoor(0);
      this.set({ mode: 'flight', room: null, picking: false });
    });
  }

  changeFloor(floor) { if (this.state.mode !== 'walk' || floor === this.state.floor || this.dipping) return; this.walker.stop(); this.#dip(() => {
    const was = this.home, w = this.walker; this.#open(floor); if (was === this.home) this.nav.settle(w.p); else { const r = roomPose(this.home.rooms, this.state.room || 'living'); w.place(r.x, r.z, r.yaw, r.pitch); this.nav.settle(w.p); } // another residence: the same kind of room
    this.set({ floor });
  }); }
  #dip(fn) { this.dipping = fn; this.fadeTo = 1; }

  goRoom(id) { if (this.state.mode !== 'walk') return; const r = roomPose(this.home.rooms, id); this.ringOn = false; if (this.walker.go({ x: r.x, z: r.z }, { yaw: r.yaw, pitch: r.pitch })) this.set({ aim: id }); }
  setHour(i) { this.set({ hour: i }); }

  fovInside() { const a = this.cam.aspect; return a >= 1.5 ? 60 : a >= 1 ? 64 : 76; }
  fovOutside(f) { const a = this.cam.aspect; return a >= 1.35 ? f : Math.min(62, 2 * Math.atan(Math.tan(f * Math.PI / 360) * Math.min(1.7, 1.35 / a * 0.78 + 0.22)) * 180 / Math.PI); }
  shiftFor(s) { const w = this.engine.css?.[0] || 1440; return w < 900 ? 0 : s * clamp((w - 900) / 400, 0.35, 1); }

  /* ---- pointer ---- */
  #ndc(e) { return new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); }
  pointerDown(e) { this.mouse = e.pointerType !== 'touch'; if (this.state.mode !== 'walk' || e.button > 0) return false; this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; this.walker.held = true; return true; }
  pointerMove(e) {
    const n = this.#ndc(e); this.pointer.copy(n); this.mouse = e.pointerType !== 'touch';
    if (this.drag && e.pointerId === this.drag.id) { const d = this.drag, dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true; if (d.moved) this.walker.look(dx, dy, this.cam.fov * Math.PI / 180 / innerHeight * (this.mouse ? 1.15 : 1.35)); return; }
    this.overUi = !!e.target.closest?.('[data-ui]');
    if (this.state.mode === 'story' && this.state.picking && this.mouse && !this.overUi) {
      // on the way to the card the floor stays lit, although the path crosses its neighbours; whoever stops on one of them means it
      const f = this.floorAt(n), x = e.clientX, y = e.clientY, p = this.last || { x, y }; clearTimeout(this.settle);
      if (f === this.state.hover || this.state.hover === null || !this.holdHover?.(x, y, p, f !== null)) this.set({ hover: f });
      else if (f !== null) this.settle = setTimeout(() => { if (this.state.picking && !this.overUi) this.set({ hover: this.floorAt(this.pointer) ?? this.state.hover }); }, 180);
    }
    this.last = { x: e.clientX, y: e.clientY };
  }
  pointerUp(e) {
    const d = this.drag; if (d && e.pointerId === d.id) { this.drag = null; this.walker.held = false; if (!d.moved) this.walkTo(this.#ndc(e)); return; }
    if (e.target.closest?.('[data-ui]')) return;
    if (this.state.mode === 'flight') { this.hurry(); return; }
  }
  click(e) {
    if (e.target.closest?.('[data-ui]') || this.state.mode !== 'story' || !this.state.picking) return; const f = this.floorAt(this.#ndc(e));
    if (f === null) { if (!this.mouse) this.set({ hover: null }); return; } if (this.mouse || this.state.hover === f) this.enter(f); else this.set({ hover: f });
  }
  key(e, down) {
    if (this.state.mode === 'flight' && down) { if (e.code === 'Escape' || e.code === 'Space') this.hurry(); return; } if (this.state.mode !== 'walk') return;
    if (/^(Key[WASDQE]|Arrow|Shift)/.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) { if (e.target.closest?.('input, textarea')) return; if (down) this.walker.keys.add(e.code); else this.walker.keys.delete(e.code); if (/^Arrow/.test(e.code)) e.preventDefault(); }
  }
  blur() { this.walker.keys.clear(); this.drag = null; this.walker.held = false; }

  /** the point on the floor under the pointer, or the place in front of the wall one points at */
  #aim(n) {
    this.ray.setFromCamera(n, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction, y = floorY(this.state.floor), k = Math.hypot(d.x, d.z) || 1; let l = d.y < -0.03 ? (y - o.y) / d.y * k : 5; l = Math.min(l, 11);
    const x = o.x + d.x / k * l, z = o.z + d.z / k * l, s = this.nav.sight(o.x, o.z, x, z); return this.nav.nearest(o.x + (x - o.x) * s, o.z + (z - o.z) * s, 2.2);
  }
  walkTo(n) { const q = this.#aim(n); if (q && Math.hypot(q.x - this.walker.p.x, q.z - this.walker.p.z) > 0.25) { this.walker.go(q); this.set({ aim: null }); } }

  /** marker on the floor where a click would lead */
  #ring() {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.ring = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uA: { value: 0 } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vP; uniform float uA, uTime; void main(){ float r = length(vP), w = fwidth(r) * 1.2, a = smoothstep(w, 0., abs(r - .82) - .018) * .95 + smoothstep(w, 0., r - .10) * .9 + smoothstep(.82, .2, r) * .10; vec3 c = vec3(1., .86, .66) * .62; gl_FragColor = vec4(c / (1. + .62), a * uA); }' }));
    this.ring.scale.set(0.46, 1, 0.46); this.ring.visible = false; this.ring.renderOrder = 30; this.engine.scene.add(this.ring);
  }

  /* ---- every frame ---- */
  update(dt) {
    if (this.frozen) return; const { engine, cam, state } = this; this.time += dt; const reduce = this.reduced;
    this.fade += clamp(this.fadeTo - this.fade, -dt * 2.4, dt * 3.2); if (this.fade >= 1 && this.dipping) { const f = this.dipping; this.dipping = null; f(); this.fadeTo = 0; } if (this.fade >= 1 && this.fadeTo === 1 && !this.dipping && this.flight?.kind !== 'in') this.fadeTo = 0;
    engine.post.grade.uFade.value = ss(0, 1, this.fade);
    if (this.state.mode === 'story') this.#story(dt); else if (this.state.mode === 'flight') this.#fly(dt); else this.#walk(dt);
    // the highlighted floor
    const glow = U.uFloorGlow.value, on = this.state.mode === 'story' ? this.state.hover : this.state.mode === 'flight' && this.flight?.kind === 'in' && this.flight.t < this.flight.T * 0.3 ? this.state.floor : this.flight?.kind === 'out' && this.flight.t < this.flight.T * 0.75 ? this.state.floor : null; const e = 1 - Math.exp(-dt * (reduce ? 60 : 9)); for (let k = 0; k < glow.length; k++) glow[k] += ((k === on ? 1 : 0) - glow[k]) * e; U.uPick.value += ((this.state.mode === 'story' && on !== null ? 1 : 0) - U.uPick.value) * e;
    { const m = this.state.mode, goal = m === 'walk' ? (this.state.room === 'terrace' ? 0.3 : 1) : m === 'flight' ? this.near || 0 : 0; this.indoor += (goal - this.indoor) * (1 - Math.exp(-dt * 3)); const t = clamp(this.evening, 0, 2), k = this.indoor; const n = Math.max(0, t - 1), d = Math.min(1, t); engine.post.grade.uWB.value.setRGB(1 - k * (0.03 + 0.055 * d + 0.025 * n), 1 - k * 0.018 * n, 1 + k * (0.05 + 0.13 * d + 0.19 * n)); } // indoors the eye takes warm light for white
    this.world.clouds.amount = this.state.mode === 'story' ? 1 - ss(0.22, 1.02, this.u) : 0;
    engine.setEvening(this.evening); cam.updateMatrixWorld(); engine.aim(); this.frames.forEach((f) => f(this, dt)); // labels are placed with this frame's camera
    if (state !== this.state && this.state.mode !== 'walk') this.ring.visible = false;
  }

  #orient(yaw, pitch) { const c = this.cam, k = Math.cos(pitch); c.up.set(0, 1, 0); c.lookAt(c.position.x + Math.sin(yaw) * k, c.position.y + Math.sin(pitch), c.position.z + Math.cos(yaw) * k); }

  #story(dt) {
    const { cam, engine } = this; this.u += (this.target - this.u) * (1 - Math.exp(-dt * (this.reduced ? 30 : 4.6))); if (Math.abs(this.target - this.u) < 1e-5) this.u = this.target;
    const v = storyView(this.u, this.view), hold = this.u > HOLD_RANGE[0] - 0.05 && this.u < HOLD_RANGE[1] + 0.02, calm = this.reduced ? 0 : 1; // the view answers the pointer a little and never stands quite still
    this.sway.x += ((this.mouse ? this.pointer.x : 0) - this.sway.x) * (1 - Math.exp(-dt * 2.6)); this.sway.y += ((this.mouse ? this.pointer.y : 0) - this.sway.y) * (1 - Math.exp(-dt * 2.6));
    const d = v.pos.distanceTo(v.look), side = new V3().subVectors(v.look, v.pos).cross(cam.up.set(0, 1, 0)).normalize(), t = this.time, k = calm * d * (hold ? 0.010 : 0.022);
    cam.position.copy(v.pos).addScaledVector(side, k * this.sway.x + calm * d * 0.004 * Math.sin(t * 0.23)); cam.position.y += k * 0.6 * this.sway.y + calm * d * 0.0025 * Math.sin(t * 0.31 + 1);
    cam.fov = this.fovOutside(v.fov); engine.shift.set(this.shiftFor(v.shift), 0); cam.lookAt(v.look); this.evening += (v.evening - this.evening) * (1 - Math.exp(-dt * (this.reduced ? 30 : 2.4))); engine.exposureBias = 1;
    const block = Math.min(BLOCKS.length - 1, Math.floor(this.u + 1e-4)), picking = this.u > HOLD_RANGE[0] + 0.02 && this.u < HOLD_RANGE[1] - 0.02; this.set({ block, picking, ...(picking ? {} : { hover: null }) });
    if (this.apt.floor !== null && !hold) this.apt.open(null);
  }

  #place(q, p) { q.pos.at(p, this.tmp ||= []); const { cam } = this; cam.position.set(this.tmp[0], this.tmp[1], this.tmp[2]); const r = q.rot.at(p), z = q.rest.at(p); cam.fov = z[0]; this.engine.shift.set(z[1], 0); this.#orient(r[0], r[1]); }

  #fly(dt) {
    const f = this.flight, { engine, cam } = this; f.t = Math.min(f.T, f.t + dt * (f.fast ? 3.2 : 1)); const p = f.t / f.T; this.#place(f, p);
    if (f.kind === 'in') {
      this.apt.setDoor(ss(0.34, 0.58, p)); this.evening += (HOURS[this.state.hour].t - this.evening) * (1 - Math.exp(-dt * 2));
      if (this.reduced && p > 0.5) this.fadeTo = 0;
    }
    const inside = this.#exposure(); engine.exposureBias = inside;
    if (p >= 1) {
      this.flight = null;
      if (f.kind === 'in') { const e = roomPose(this.home.rooms, 'living'); this.walker.place(e.x, e.z, e.yaw, e.pitch); this.walker.eye = 1.56; this.fadeTo = 0; this.set({ mode: 'walk', room: 'living' }); if (f.room !== 'living') this.goRoom(f.room); }
      else { this.set({ mode: 'story', floor: null }); }
    }
  }

  /** the eye adapts on the way in */
  #exposure() { const y = this.apt.group.position.y, p = this.cam.position, q = { x: p.x, z: p.z }; const front = this.apt.plan.front, near = ss(front + 7.5, front - 1, p.z) * (this.apt.floor === null ? 0 : 1); this.near = near; return lerp(1, this.apt.exposureAt(q, this.evening), near * (Math.abs(p.y - y - 1.6) < 3 ? 1 : 0)); }

  #walk(dt) {
    const { walker: w, engine, cam } = this, y = floorY(this.state.floor); w.step(dt); const q = w.pose(this.pose ||= {}); cam.position.set(q.x, y + q.y, q.z); cam.up.set(0, 1, 0); cam.lookAt(q.x + q.dx, y + q.y + q.dy, q.z + q.dz);
    cam.fov += (this.fovInside() - cam.fov) * (1 - Math.exp(-dt * 5)); engine.shift.set(0, 0); this.evening += (HOURS[this.state.hour].t - this.evening) * (1 - Math.exp(-dt * 1.7)); if (Math.abs(HOURS[this.state.hour].t - this.evening) < 0.004) this.evening = HOURS[this.state.hour].t;
    const e = this.apt.exposureAt(w.p, this.evening); engine.exposureBias += (e - engine.exposureBias) * (1 - Math.exp(-dt * 2.4)); const room = this.home.plan.room(w.p.x, w.p.z), seen = this.state.visited.includes(room) ? this.state.visited : [...this.state.visited, room]; this.set({ room, visited: seen, gliding: !!w.glide, aim: w.glide ? this.state.aim : null });
    // where a click would lead
    let show = false; if (this.mouse && !w.glide && !this.drag && !this.overUi && !w.keys.size && this.fade < 0.1) { const a = this.#aim(this.pointer); if (a && Math.hypot(a.x - w.p.x, a.z - w.p.z) > 0.45) { show = true; this.ring.position.set(a.x, y + 0.021, a.z); } }
    if (w.glide) { const P = w.glide.path, end = P[P.length - 1]; show = !w.glide.gaze; if (show) this.ring.position.set(end.x, y + 0.021, end.z); }
    const m = this.ring.material.uniforms.uA; m.value += ((show ? 1 : 0) - m.value) * (1 - Math.exp(-dt * 14)); this.ring.visible = m.value > 0.02;
  }

  /** screen position of a point in the world, in css pixels */
  project(x, y, z, out = {}) { const v = (this.pv ||= new V3()).set(x, y, z).project(this.cam), w = this.engine.css; out.x = (v.x + 1) / 2 * w[0]; out.y = (1 - v.y) / 2 * w[1]; out.front = v.x > -1.4 && v.x < 1.4 && new V3(x, y, z).sub(this.cam.position).dot(this.cam.getWorldDirection(new V3())) > 0; return out; }
}
export { wrap, HOMES };
