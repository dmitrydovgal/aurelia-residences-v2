import * as THREE from 'three';
import { Geo, rng, lerp } from '../engine/geo.js';
import { pbr } from '../engine/pbr.js';
import { SHADOW_LAYER } from '../engine/shadows.js';
import { HASH, NOISE, WORLD_PARS, SHADOW_PARS, BRDF } from '../engine/glsl.js';
import { U, COMMON_DEFINES } from '../engine/uniforms.js';
import { stone, clearGlass } from './materials.js';
import { outline, LEVELS, offsetPath, floorY, HALF, BACK } from './plan.js';
import { ribbon, fasciaProfile, balustrade } from './tower.js';

const V3 = THREE.Vector3;
export const POD = { half: 14.5, front: 15.5, back: -16, rf: 3.4, rb: 1.2 };
export const TERRACE = LEVELS.podium;

/*
 * Everything of the tower that is not a repeated storey: the stone base with the entrance, the dark glass podium, the planted
 * terrace on top of it, the tall amenity floor, and the stone blade that runs up the back.
 */
export function buildPodium(engine, tower) {
  const { tex } = engine, lime = tex.get('limestone'), group = new THREE.Group(); group.name = 'podium';
  const B = Object.fromEntries(['stone', 'base', 'paver', 'soffit', 'frame', 'panel', 'glass', 'clear', 'rail', 'lamp', 'soil', 'canopy'].map((k) => [k, new Geo()]));
  const P = outline({ half: POD.half, front: POD.front, back: POD.back, rf: POD.rf, rb: POD.rb, arc: 12, step: 1.2 });

  /* ---- stone base, 0 … 6 m; on the right third of the front it climbs to the middle of the glass, like a folded sheet ---- */
  const door = { x0: -4.9, x1: -2.1, h: 3.5 };                                  // main entrance, river side
  const height = (q) => (q.x > 4.2 && q.z > 4 ? 8.3 : 6.0);
  B.base.setBake(0.6, 0.25, 0.25);
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, h = height(m);
    const s0 = a.s, s1 = i + 1 === P.length ? P.total : b.s, o = 0.12;
    const A = [a.x + a.nx * o, a.z + a.nz * o], C = [b.x + b.nx * o, b.z + b.nz * o];
    const wall = (y0, y1) => { const g = B.base, k = g.count; for (const [p, q, s] of [[A, a, s0], [C, b, s1]]) for (const y of [y0, lerp(y0, y1, 0.12), y1]) { g.setBake(lerp(0.34, 0.66, y / 6), 0.3, y < 0.8 ? 0.9 : 0.25); g.v(p[0], y, p[1], q.nx, 0, q.nz, s, y); } g.quad(k, k + 3, k + 4, k + 1).quad(k + 1, k + 4, k + 5, k + 2); };
    const inDoor = a.z > POD.front - 0.01 && b.z > POD.front - 0.01 && m.x > door.x0 && m.x < door.x1;
    if (inDoor) wall(door.h, h); else wall(0, h);
    // cap of the stone, back to the glass
    B.base.face(new V3(A[0], h, A[1]), new V3(C[0], h, C[1]), new V3(b.x - b.nx * 0.3, h, b.z - b.nz * 0.3), new V3(a.x - a.nx * 0.3, h, a.z - a.nz * 0.3));
    const n = P[(i + 2) % P.length], h2 = height({ x: (b.x + n.x) / 2, z: (b.z + n.z) / 2 });
    if (h2 !== h) { const lo = Math.min(h, h2), hi = Math.max(h, h2), e = [b.x - b.nx * 0.3, b.z - b.nz * 0.3]; const q = [new V3(C[0], lo, C[1]), new V3(e[0], lo, e[1]), new V3(e[0], hi, e[1]), new V3(C[0], hi, C[1])]; if (h2 > h) B.base.face(q[1], q[0], q[3], q[2]); else B.base.face(...q); }
  }

  /* ---- entrance: a deep bronze portal with double doors, and a dark canopy on the street side ---- */
  const zf = POD.front + 0.12;
  B.frame.setBake(0.4, 0.1, 0.8);
  B.frame.box(door.x0, 0, zf - 1.3, door.x0 + 0.14, door.h, zf + 0.10, { bevel: 0.01 }).box(door.x1 - 0.14, 0, zf - 1.3, door.x1, door.h, zf + 0.10, { bevel: 0.01 }).box(door.x0, door.h - 0.14, zf - 1.3, door.x1, door.h, zf + 0.10, { bevel: 0.01 });
  for (const x of [door.x0 + 0.14, -3.5, door.x1 - 0.14]) B.frame.box(x - 0.045, 0, zf - 1.24, x + 0.045, door.h - 0.14, zf - 1.14, { bevel: 0.006 });
  B.frame.box(door.x0 + 0.14, 2.62, zf - 1.24, door.x1 - 0.14, 2.70, zf - 1.14, { bevel: 0.006 });
  for (const x of [-3.58, -3.42]) B.rail.tube([[x, 0.75, zf - 1.10], [x, 1.95, zf - 1.10]], 0.016, 10);
  pane(B.glass, new V3(door.x0 + 0.14, 0.02, zf - 1.19), new V3(door.x1 - 0.14, 0.02, zf - 1.19), door.h - 0.18, 0.9);
  B.paver.setBake(0.4, 0.1, 0.8).face(new V3(door.x0, 0.03, zf + 0.2), new V3(door.x1, 0.03, zf + 0.2), new V3(door.x1, 0.03, zf - 1.3), new V3(door.x0, 0.03, zf - 1.3));
  // side entrance under a ribbed canopy (+x street)
  const cx = POD.half + 0.12;
  B.canopy.setBake(0.5, 0.1, 0.6).box(cx - 0.1, 4.30, -9.4, cx + 4.6, 4.62, -1.2, { bevel: 0.02 });
  for (let z = -9.1; z < -1.4; z += 0.42) B.canopy.box(cx, 4.62, z, cx + 4.5, 4.80, z + 0.09, { bevel: 0.01, skip: 'y' });
  B.lamp.box(cx + 0.4, 4.285, -8.9, cx + 4.3, 4.299, -8.78).box(cx + 0.4, 4.285, -1.9, cx + 4.3, 4.299, -1.78).box(cx + 0.4, 4.285, -5.4, cx + 4.3, 4.299, -5.28);
  for (const z of [-9.0, -1.6]) B.frame.at(cx + 4.3, 0, z, (g) => g.cylinder(0.08, 0, 4.3, 16));
  B.frame.at(cx - 0.02, 0, -5.3, (g) => { g.box(-0.2, 0, -2.1, 0.06, 3.6, -1.95, { bevel: 0.01 }).box(-0.2, 0, 1.95, 0.06, 3.6, 2.1, { bevel: 0.01 }).box(-0.2, 3.45, -2.1, 0.06, 3.6, 2.1, { bevel: 0.01 }).box(-0.12, 0, -0.05, 0.03, 3.5, 0.05).box(-0.12, 2.6, -2, 0.03, 2.68, 2); });
  pane(B.glass, new V3(cx + 0.01, 0.02, -3.35), new V3(cx + 0.01, 0.02, -7.25), 3.45, 1);
  // service and shop openings in the stone, slim and dark
  const slot = (x0, x1, y0, y1, nz) => { const z = nz > 0 ? zf : POD.back - 0.12, g = B.panel.setBake(0.35, 0.05, 0.2), d = 0.012 * nz; const a = new V3(x0, y0, z + d), b = new V3(x1, y0, z + d), c = new V3(x1, y1, z + d), e = new V3(x0, y1, z + d); if (nz > 0) g.face(a, b, c, e); else g.face(b, a, e, c); B.frame.at((x0 + x1) / 2, 0, z, (f) => { const w = (x1 - x0) / 2; f.box(-w - 0.06, y0, -0.05, -w, y1, 0.05 * 1, { bevel: 0.006 }).box(w, y0, -0.05, w + 0.06, y1, 0.05, { bevel: 0.006 }).box(-w - 0.06, y1, -0.05, w + 0.06, y1 + 0.06, 0.05, { bevel: 0.006 }); }); };
  slot(7.4, 8.5, 0, 2.7, 1); slot(-9, -7.6, 0, 2.8, -1); slot(3, 6.4, 0, 3.2, -1);

  /* ---- dark curtain wall, two storeys ---- */
  const G = outline({ half: POD.half - 0.12, front: POD.front - 0.12, back: POD.back + 0.12, rf: POD.rf - 0.1, rb: POD.rb - 0.1, arc: 12, step: 1.2 });
  curtainWall(B, G, 6.0, LEVELS.podium - 1.10, { module: 1.35, floors: [10.2], seed: 5 });

  /* ---- limestone edge and terrace on top of the podium ---- */
  const E = offsetPath(P, () => 0.42), top = LEVELS.podium;
  B.stone.setBake(0.9, 0.12, 0.05);
  B.stone.at(0, top, 0, (g) => g.sweep(E, fasciaProfile({ top: 0.52, bottom: -1.08, curb: 0.30, lean: 0.05, r: 0.05 }), { closed: true }));
  const inner = P.map((q) => ({ x: q.x - q.nx * 0.3, z: q.z - q.nz * 0.3 })), under = E.map((q) => ({ x: q.x - q.nx * 0.09, z: q.z - q.nz * 0.09 }));
  ribbon(B.soffit, inner, top - 1.0, under, top - 1.08, false, { shadeA: [0.3, 0.2, 0.4], shadeB: [0.6, 0.4, 0.1] });
  const A9 = outline({ half: 9.0, front: 10.2, back: -11.4, rf: 3.2, rb: 2.2, arc: 12, step: 1.0 });
  B.paver.setBake(0.62, 0.12, 0.25).poly(E.map((q) => [q.x - q.nx * 0.25, q.z - q.nz * 0.25]), top + 0.02, { holes: [A9.map((q) => [q.x - q.nx * 0.2, q.z - q.nz * 0.2])] });
  const RP = E.filter((q) => q.z > -13); const bag2 = { clear: B.clear, rail: B.rail };
  B.clear.at(0, top + 0.40, 0, () => { B.rail.at(0, top + 0.40, 0, () => balustrade([...E.slice(0), E[0]].map((q) => ({ ...q, x: q.x - q.nx * 0.08, z: q.z - q.nz * 0.08 })), bag2, { base: 0.02, top: 0.72 })); });

  /* ---- tall amenity floor set back above the podium ---- */
  curtainWall(B, A9, top, floorY(5) - 0.50, { module: 1.5, floors: [], seed: 9, amenity: true });
  // its ceiling: the underside of the first residential floor is part of that floor; close the gap behind it
  B.soffit.setBake(0.2, 0.3, 0.8).poly(A9.map((q) => [q.x + q.nx * 1.2, q.z + q.nz * 1.2]), floorY(5) - 0.505, { up: false, holes: [A9.map((q) => [q.x - q.nx * 0.2, q.z - q.nz * 0.2])] });

  /* ---- the blade ---- */
  const x0 = -HALF - 1.75, x1 = -HALF + 0.15, z0 = BACK - 1.15, z1 = -3.0, yTop = 84.4;
  B.stone.setBake(0.85, 0.05, 0.02).box(x0, 0, z0, x0 + 0.62, yTop, z1, { bevel: 0.04, seg: 6 });
  B.stone.box(x0 + 0.62, LEVELS.podium, z0, x1 + 2.6, yTop, z0 + 0.62, { bevel: 0.04, seg: 6, skip: 'x' });

  /* ---- lamps washing the stone ---- */
  for (const x of [-11.5, -9.2, -6.4, 0.4, 3.0, 5.6, 9.6, 11.6]) B.lamp.at(x, 0.02, zf + 0.42, (g) => g.disc(0.07, 0.035, 14));

  const wash = `{ float y = vWp.y; if (vWp.z > ${(POD.front - 0.2).toFixed(1)} && y < 6.) { float w = 0.; float xs[8]; xs[0] = -11.5; xs[1] = -9.2; xs[2] = -6.4; xs[3] = .4; xs[4] = 3.; xs[5] = 5.6; xs[6] = 9.6; xs[7] = 11.6;
      for (int i = 0; i < 8; i++) { float dx = vWp.x - xs[i], dy = y + .15; float c = dy / length(vec3(dx, dy, .42)); w += pow(max(0., c), 14.) / (dy * dy * .5 + .35); }
      emi += alb * uWarm * w * 1.5; } }`;
  const mats = {
    stone: stone(lime, { joint: [2.4, 3.2], jointW: 0.014, rough: 0.60, name: 'podium-stone' }),
    base: stone(lime, { joint: [1.8, 0.9], jointW: 0.010, rough: 0.58, surface: wash, name: 'base-stone' }),
    paver: stone(tex.get('floorstone'), { joint: [1.2, 1.2], jointW: 0.008, rough: 0.55, dirt: 0.4, name: 'podium-paver' }),
    soffit: stone(lime, { joint: [2.4, 1.2], jointW: 0.010, rough: 0.62, dirt: 0, name: 'podium-soffit' }),
    frame: tower.mats.frameStatic, panel: tower.mats.panelStatic,
    canopy: pbr({ name: 'canopy', color: [0.024, 0.022, 0.021], rough: 0.36, metal: 0.5 }),
    glass: podiumGlass(engine), clear: clearGlass({ name: 'podium-clear', joints: 1.8, top: 0.72 }), rail: tower.mats.railStatic,
    lamp: pbr({ name: 'lamp', color: [0.8, 0.7, 0.55], rough: 0.4, pars: '', surface: 'emi += uWarm * 9.;' }),
    soil: pbr({ name: 'soil', map: tex.get('soil'), rough: 0.9 }),
  };
  const meshes = {};
  for (const k of Object.keys(B)) {
    if (!B[k].count) continue;
    const m = new THREE.Mesh(B[k].build(), mats[k]); m.name = `podium-${k}`; m.matrixAutoUpdate = false;
    if (k !== 'glass' && k !== 'clear') m.layers.enable(SHADOW_LAYER);
    if (k === 'clear') m.renderOrder = 20;
    group.add(m); meshes[k] = m;
  }
  engine.scene.add(group);
  return { group, mats, meshes, edge: E, amenity: A9 };
}

function pane(g, a, b, h, seed) {
  const n = new V3(-(b.z - a.z), 0, b.x - a.x).normalize(), W = a.distanceTo(b), k = g.count;
  g.color(seed % 1, (seed * 7.3) % 1, 0.5, Math.min(1, W / 6)).setBake(0.5, 0, 0, 1);
  g.v(a.x, a.y, a.z, n.x, n.y, n.z, 0, 0); g.v(b.x, b.y, b.z, n.x, n.y, n.z, W, 0); g.v(b.x, b.y + h, b.z, n.x, n.y, n.z, W, h); g.v(a.x, a.y + h, a.z, n.x, n.y, n.z, 0, h);
  g.quad(k, k + 1, k + 2, k + 3);
}

/** unitised curtain wall around a closed path: mullions, transoms, dark floor bands */
export function curtainWall(B, path, y0, y1, { module = 1.35, floors = [], seed = 1, amenity = false, transom = 3.15 } = {}) {
  const r = rng(seed), T = path.total, N = Math.round(T / module), at = (s) => { s = ((s % T) + T) % T; let i = 0; while (i + 1 < path.length && path[i + 1].s <= s) i++; const a = path[i], b = path[(i + 1) % path.length], sb = i + 1 === path.length ? T : b.s, t = (s - a.s) / (sb - a.s || 1); const nx = lerp(a.nx, b.nx, t), nz = lerp(a.nz, b.nz, t), l = Math.hypot(nx, nz); return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), nx: nx / l, nz: nz / l }; };
  const F = B.frame.setBake(0.5, 0.15, 0.25), levels = [y0, ...floors, y1];
  const loop = Array.from({ length: N * 2 }, (_, i) => ({ ...at(i / 2 / N * T), s: i / 2 / N * T })); loop.total = T;
  const band = (ya, yb, o) => F.sweep(loop, [{ o: -0.05, y: ya }, { o, y: ya }, { o, y: yb }, { o: -0.05, y: yb }], { closed: true });
  band(y0, y0 + 0.14, 0.09); band(y1 - 0.16, y1, 0.09);
  for (const f of floors) band(f - 0.34, f + 0.10, 0.075);
  if (!amenity) for (let i = 0; i + 1 < levels.length; i++) band(levels[i] + (i ? 0.10 : 0.14) + 0.62, levels[i] + (i ? 0.10 : 0.14) + 0.68, 0.06);
  else if (transom) band(y0 + transom, y0 + transom + 0.06, 0.06);
  for (let i = 0; i < N; i++) {
    const a = at(i / N * T), m = at((i + 0.5) / N * T), b = at((i + 1) / N * T);
    F.at(a.x, 0, a.z, (g) => g.box(-0.028, y0, -0.06, 0.028, y1, 0.13, { bevel: 0.006, bseg: 1, skip: 'yY' }), Math.atan2(a.nx, a.nz));
    for (let k = 0; k + 1 < levels.length; k++) {
      const lo = levels[k] + 0.1, hi = levels[k + 1] - 0.1, g = B.glass, base = g.count, rx = r(), ry = r();
      const W = T / N; g.setBake(k / 4, amenity ? (y1 - y0 - 0.15) / 8 : 0, 0, 1);
      [a, m, b].forEach((q, j) => { for (const y of [lo, hi]) { g.color(rx, ry, amenity ? 1 : 0, W / 6); g.v(q.x, y, q.z, q.nx, 0, q.nz, j * W / 2, y - levels[k]); } });
      g.quad(base, base + 2, base + 3, base + 1).quad(base + 2, base + 4, base + 5, base + 3);
    }
  }
}

/* The podium's rooms are deep public spaces; their picture is painted in the shader: ceiling with a grid of lamps, back wall in stone and timber, people-sized furniture as silhouettes. */
export function podiumGlass(engine, floor = null) {
  return new THREE.ShaderMaterial({
    name: 'podium-glass', defines: { ...COMMON_DEFINES }, uniforms: { ...U, uNoise: { value: engine.sky.noise } },
    vertexShader: `attribute vec4 aBake; attribute vec4 color; varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying vec4 vBake; flat varying vec4 vTint;
      void main(){ vUv = uv; vBake = aBake; vTint = color; vec4 wp = modelMatrix * vec4(position, 1.); vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `${HASH}${NOISE}${WORLD_PARS}${SHADOW_PARS}${BRDF}
      uniform samplerCube uReflA, uReflB; uniform sampler2D uNoise; uniform vec3 uBounce, uWarm; uniform float uFloorGlow[24], uPick;
      varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying vec4 vBake; flat varying vec4 vTint;
      void main(){
        float glow = ${floor === null ? '0.' : `uFloorGlow[${floor}]`}; vec3 V = normalize(cameraPosition - vWp), N = normalize(vN), Tn = normalize(cross(vec3(0., 1., 0.), N)), D = -V; bool amen = vTint.z > .9; float H = vBake.y > .1 ? vBake.y * 8. : 3.75;
        float din = max(.04, dot(D, -N)), dx = dot(D, Tn), along = dot(vWp, Tn), y = vUv.y, night = smoothstep(.2, .9, uNight);
        float bay = floor((along + dx * 0.) / 5.4), depth = 5.5 + 3. * hash12(vec2(bay, 3. + vBake.x * 9.));
        float tb = depth / din, tc = D.y > 0. ? (H - y) / D.y : -y / min(D.y, -1e-4), t = min(tb, tc); float yy = y + D.y * t, u = along + dx * t, d = din * t;
        vec3 warm = vec3(1.6, .93, .43); float lit = mix(.30, 1.15, night) * (.75 + .5 * hash12(vec2(bay, 11.))) * ${floor === null ? '1.' : '(1. - .55 * uPick * (1. - glow)) + glow * 1.9'};
        vec3 room;
        if (tc < tb) { if (D.y > 0.) { vec2 g = vec2(u, d); vec2 f = abs(fract(g / vec2(1.8, 1.6)) - .5) * vec2(1.8, 1.6); float dl = smoothstep(.10, .07, length(f)); float cove = exp(-abs(d - depth + .4) * 3.); room = vec3(.42, .36, .30) * warm * (.38 + cove) + warm * dl * 5.; }
          else { vec2 g = vec2(u, d); float k = hash12(floor(g / vec2(1.7, 1.5)) + bay); room = mix(vec3(.30, .26, .21), vec3(.16, .11, .075), step(.72, k)) * warm * .62; } }
        else { float p = fract(u / 1.35), sl = smoothstep(.02, .0, min(p, 1. - p) * 1.35 - .01), k = hash12(vec2(floor(u / 1.35), bay)); vec3 w = mix(vec3(.24, .135, .07), vec3(.52, .46, .38), step(.60, hash12(vec2(bay, 23.)))); w *= .85 + .3 * k; room = w * (1. - sl * .5) * warm * (.55 + .9 * smoothstep(.55 * H, H, yy)); }
        // furniture and plants as soft blocks standing at 1.4 … 4 m
        for (int i = 0; i < 3; i++) { float dd = 1.4 + float(i) * 1.25, s = dd / din; if (s < t) { float uu = along + dx * s, vv = y + D.y * s, c = floor(uu / 1.6), h = hash12(vec2(c, float(i) + bay * 3.)); float top = h > .45 ? .46 + .5 * fract(h * 17.) : 0.; if (h > .90) top = 1.75; float wx = abs(fract(uu / 1.6) - .5) * 1.6; if (vv > 0. && vv < top && wx < .32 + .42 * fract(h * 7.)) { room = mix(vec3(.34, .29, .23), vec3(.12, .075, .045), step(.5, fract(h * 29.))) * warm * (.35 + .4 * smoothstep(0., top, vv)); t = s; } } }
        room *= lit; room += envAt(N, ENV_MAX_LOD) * vec3(.13, .12, .11) * exp(-d * .35);
        room *= vec3(.66, .72, .70) * .75;
        vec2 tilt = (vTint.xy - .5) * .010, wav = (textureLod(uNoise, vUv * .11 + vTint.x * 7., 2.).rg - .5) * .016; vec3 n = normalize(N + Tn * (tilt.x + wav.x) + vec3(0., 1., 0.) * (tilt.y + wav.y));
        float nv = max(dot(n, V), 1e-3), F = clamp((.05 + .95 * pow(1. - nv, 5.)) * 1.7 + .02, 0., 1.) * (1. - .45 * glow); vec3 R = reflect(-V, n);
        vec3 refl = mix(textureLod(uReflA, R, 0.).rgb, textureLod(uReflB, R, 0.).rgb, uEnvMix);
        // at street level the neighbours cover the horizon
        float occ = smoothstep(.30, .02, R.y) * smoothstep(40., 4., vWp.y); refl = mix(refl, envAt(normalize(vec3(R.x, .02, R.z)), 3.) * .20 + envAt(vec3(0., -1., 0.), 4.) * .5, occ * .75);
        vec3 spec = vec3(0.), dust = envAt(N, ENV_MAX_LOD) * .006; if (dot(N, uSunDir) > 0.) { float sh = sunShadow(vWp, N); vec3 Hh = normalize(uSunDir + V); spec = uSunCol * sh * D_GGX(.004, max(dot(n, Hh), 0.)) * .1 * F; dust += vec3(.55, .5, .44) * uSunCol * max(0., dot(N, uSunDir)) * sh * .02; }
        gl_FragColor = finalize(room * (1. - F) + refl * F + spec + dust + vec3(1.9, 1.08, .46) * glow * .38, vWp, 1.);
      }`,
  });
}
