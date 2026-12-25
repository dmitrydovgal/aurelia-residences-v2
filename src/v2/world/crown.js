import * as THREE from 'three';
import { Geo, rng, smooth } from '../engine/geo.js';
import { pbr } from '../engine/pbr.js';
import { SHADOW_LAYER } from '../engine/shadows.js';
import { stone, clearGlass, LINES } from './materials.js';
import { outline, crownEdge, floorY, LEVELS, PENT, POOL, BEDS, SUNBEDS, SUNBED_Z } from './plan.js';
import { ribbon, fasciaProfile, balustrade } from './tower.js';
import { podiumGlass } from './podium.js';
import { pavilion } from './windows.js';

const V3 = THREE.Vector3;
export const SKY_Y = floorY(LEVELS.crown);                           // finished level of the sky terrace
export { POOL };

/** level 21: terrace with a pool, the glass pavilion of the penthouse, and the stone ring that rises towards the sunset */
export function buildCrown(engine, tower, podium) {
  const { tex } = engine, lime = tex.get('limestone'), group = new THREE.Group(); group.name = 'crown';
  const B = Object.fromEntries(['stone', 'paver', 'soffit', 'frame', 'panel', 'glass', 'clear', 'rail', 'lamp', 'roof', 'plant', 'tile', 'metal', 'ring', 'under', 'coreFrame', 'coreGlass', 'beds', 'soil'].map((k) => [k, new Geo()]));
  const L = outline({ arc: 16 }), Y = SKY_Y, V = outline({ ...PENT, arc: 12, step: 0.9 });

  /* terrace slab */
  const E = crownEdge();
  B.stone.setBake(0.9, 0.12, 0.04).at(0, Y, 0, (g) => g.sweep(E, fasciaProfile({ top: 0.24, bottom: -1.0, curb: 0.24, lean: 0.05, r: 0.05 }), { closed: true }));
  const inner = L.map((q) => ({ x: q.x - q.nx * 0.3, z: q.z - q.nz * 0.3 }));
  ribbon(B.soffit, inner, Y - 0.5, E.map((q) => ({ x: q.x - q.nx * 0.09, z: q.z - q.nz * 0.09 })), Y - 1.0, false, { shadeA: [0.14, 0.16, 0.7], shadeB: [0.45, 0.6, 0.12], split: 5 });
  const rect = [[POOL.x0, POOL.z0], [POOL.x1, POOL.z0], [POOL.x1, POOL.z1], [POOL.x0, POOL.z1]];
  B.paver.setBake(0.80, 0.08, 0.28).poly(E.map((q) => [q.x - q.nx * 0.19, q.z - q.nz * 0.19]), Y + 0.02, { holes: [rect, V.map((q) => [q.x - q.nx * 0.04, q.z - q.nz * 0.04])] });

  /* pool: a tray inside the slab, stone coping; the depth one sees is worked out in the water below */
  const p = POOL, yb = Y - 0.42, c = (x, y, z) => new V3(x, y, z), cop = p.coping;
  B.tile.setBake(0.6, 0.1, 0.3).face(c(p.x0, yb, p.z1), c(p.x1, yb, p.z1), c(p.x1, yb, p.z0), c(p.x0, yb, p.z0));
  B.tile.face(c(p.x0, yb, p.z0), c(p.x1, yb, p.z0), c(p.x1, Y, p.z0), c(p.x0, Y, p.z0)).face(c(p.x1, yb, p.z1), c(p.x0, yb, p.z1), c(p.x0, Y, p.z1), c(p.x1, Y, p.z1));
  B.tile.face(c(p.x0, yb, p.z1), c(p.x0, yb, p.z0), c(p.x0, Y, p.z0), c(p.x0, Y, p.z1)).face(c(p.x1, yb, p.z0), c(p.x1, yb, p.z1), c(p.x1, Y, p.z1), c(p.x1, Y, p.z0));
  B.stone.setBake(0.85, 0.1, 0.25);
  for (const [x0, z0, x1, z1] of [[p.x0 - cop, p.z0 - cop, p.x1 + cop, p.z0], [p.x0 - cop, p.z1, p.x1 + cop, p.z1 + cop], [p.x0 - cop, p.z0, p.x0, p.z1], [p.x1, p.z0, p.x1 + cop, p.z1]]) B.stone.box(x0, Y + 0.0, z0, x1, Y + 0.045, z1, { bevel: 0.012, grain: 'x' });

  /* glass balustrade all round */
  B.clear.at(0, Y, 0, () => B.rail.at(0, Y, 0, () => balustrade([...E, E[0]].filter((q) => q.z > -11.2 || q.x > 0).map((q) => ({ ...q, x: q.x - q.nx * 0.05, z: q.z - q.nz * 0.05 })), { clear: B.clear, rail: B.rail }, { base: 0.1, top: 1.22 })));

  /* pavilion */
  { const at = (g) => { g.m = new THREE.Matrix4().makeTranslation(0, Y, 0); return g; }; pavilion({ frame: at(B.frame), glass: at(B.glass), coreFrame: at(B.coreFrame), coreGlass: at(B.coreGlass) }); for (const k of ['frame', 'glass', 'coreFrame', 'coreGlass']) B[k].m = new THREE.Matrix4(); }

  /* the ring: lower towards the city, rising towards the river and the evening sun */
  const R = outline({ half: 9.5, front: 9.2, back: -12.6, rf: 4.6, rb: 3.4, arc: 18, step: 0.7 });
  const RY = Y + 3.62, rise = (q) => 1.45 * smooth(-10.5, 9.5, q.x + q.z * 0.18);
  const prof = fasciaProfile({ top: 1.18, bottom: -0.16, curb: 0.42, lean: 0.07, r: 0.06 });
  B.ring.setBake(0.95, 0.10, 0.03).at(0, RY, 0, (g) => g.sweep(R, prof, { closed: true, yMap: (q, y) => (y > 0.6 ? y + rise(q) : y) }));
  ribbon(B.under, V.map((q) => ({ x: q.x - q.nx * 0.2, z: q.z - q.nz * 0.2 })), RY, R.map((q) => ({ x: q.x - q.nx * 0.09, z: q.z - q.nz * 0.09 })), RY - 0.16, false, { shadeA: [0.2, 0.3, 0.95], shadeB: [0.55, 0.5, 0.25], split: 4 });
  // (both curves are resampled to the same count)
  B.roof.setBake(0.75, 0.05, 0).poly(R.map((q) => [q.x - q.nx * 0.34, q.z - q.nz * 0.34]), RY + 0.62);
  B.ring.setBake(0.55, 0.05, 0).at(0, RY, 0, (g) => g.sweep(R.map((q) => ({ ...q, x: q.x - q.nx * 0.352, z: q.z - q.nz * 0.352, nx: q.nx, nz: q.nz })), [{ o: 0, y: 1.16, n: [-1, 0] }, { o: 0, y: 0.6, n: [-1, 0] }], { closed: true, yMap: (q, y) => (y > 0.8 ? y + rise(q) : y) }));

  /* plant on the roof: enclosures, ducts, a maintenance rail */
  const r = rng(5), top = RY + 0.62; B.plant.setBake(0.7, 0.05, 0);
  for (const [x, z, w, d, h] of [[-3.6, -5.6, 3.6, 2.6, 1.1], [1.6, -6.4, 2.6, 3.4, 1.5], [4.6, -3.2, 1.8, 1.8, 1.0], [-2.2, 0.6, 5.0, 1.6, 0.7], [3.6, 2.2, 1.3, 2.4, 0.8]]) {
    B.plant.box(x - w / 2, top + 0.12, z - d / 2, x + w / 2, top + 0.12 + h, z + d / 2, { bevel: 0.03 });
    for (let k = 0; k < Math.floor(w / 0.9); k++) B.metal.at(x - w / 2 + 0.45 + k * 0.9, top + 0.12 + h, z, (g) => g.lathe([{ r: 0.34, y: 0 }, { r: 0.34, y: 0.14 }, { r: 0.30, y: 0.16 }, { r: 0.05, y: 0.12 }], 18));
  }
  B.metal.setBake(0.7, 0, 0).tube([[-6, top + 0.35, -1.6], [-6, top + 0.35, -8.6], [5.6, top + 0.35, -8.9]], 0.09, 10);

  /* planters: long curved beds of stone beside the pavilion and in the back corners */
  const beds = [];
  const bed = (pts, h = 0.62) => { B.stone.setBake(0.7, 0.2, 0.35).extrude(pts, Y, Y + h, { top: false }); const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cz = pts.reduce((a, q) => a + q[1], 0) / pts.length, inn = pts.map(([x, z]) => { const dx = cx - x, dz = cz - z, l = Math.hypot(dx, dz); return [x + dx / l * 0.13, z + dz / l * 0.13]; }); B.stone.poly(pts, Y + h, { holes: [inn] }); B.stone.extrude(inn, Y + h - 0.12, Y + h, { top: false, inward: true }); B.soil.setBake(0.75, 0.05, 0.2).poly(inn, Y + h - 0.08); beds.push({ pts: inn, y: Y + h - 0.08 }); };
  for (const q of BEDS) bed(q);

  /* sunbeds along the pool */
  for (const [x, a] of SUNBEDS) sunbed(B, x, Y + 0.02, SUNBED_Z, a);

  /* lights: a line under the ring, dots along the pool */
  const V2 = V.map((q) => ({ ...q, x: q.x + q.nx * 0.55, z: q.z + q.nz * 0.55 })); let s = 0; V2.forEach((q, i) => { if (i) s += Math.hypot(q.x - V2[i - 1].x, q.z - V2[i - 1].z); q.s = s; }); V2.total = s;
  B.lamp.at(0, RY - 0.055, 0, (g) => g.sweep(V2, [{ o: -0.02, y: 0 }, { o: 0.02, y: -0.002 }], { closed: true }));

  const pool = { uPool: { value: null }, uPoolM: { value: new THREE.Matrix4() }, uPoolK: { value: 0 } }; // what stands around the water, mirrored while somebody is on this terrace (Apartment)
  // the basin is deeper than the slab is thick, so it is traced in the shader: the refracted ray meets the floor or a wall of a box, tiles, lane line and the net of light are drawn there
  const f = (v) => v.toFixed(3), BASIN = `
    vec3 under; { vec3 I = refract(-V, N, .752), P = vWp, inv = 1. / (abs(I) + 1e-5) * sign(I + 1e-7);
      vec3 far = (mix(vec3(${f(p.x0)}, ${f(Y - p.depth)}, ${f(p.z0)}), vec3(${f(p.x1)}, ${f(Y)}, ${f(p.z1)}), step(0., I)) - P) * inv; float t = min(far.x, min(far.y, far.z)); vec3 h = P + I * t; bool low = far.y <= t + 1e-5, side = far.x <= t + 1e-5;
      vec2 g = low ? h.xz : side ? h.zy : h.xy; float a = (length(P - cameraPosition) + t) * .0011; vec2 id = floor(g / .05); float fade = smoothstep(.030, .008, a);
      vec3 c = vec3(.085, .31, .335) * mix(1., .75 + .5 * hash12(id), fade); c = mix(c, vec3(.35), max(lineCov(gridDist(g.x, .05), .004, a), lineCov(gridDist(g.y, .05), .004, a)) * .45);
      if (low) c = mix(c, vec3(.012, .035, .060), smoothstep(a, -a, abs(h.z - ${f((p.z0 + p.z1) / 2)}) - .12) * smoothstep(-a, a, min(h.x - ${f(p.x0 + 0.9)}, ${f(p.x1 - 0.9)} - h.x)));
      vec2 cp = low ? h.xz : vec2(h.x + h.z, h.y * 1.4); float lod = max(0., log2(a * 60.)), ca = textureLod(uNoise, cp * .21 + uTime * .013, lod).r + textureLod(uNoise, cp.yx * .27 - uTime * .011, lod).g; ca = pow(1. - min(1., abs(ca - 1.) * 5.), 3.);
      float lp = exp(-abs(mod(h.x + 6.4, 2.85) - 1.42) * 1.1) * exp(-(${f(p.z1)} - h.z) * .55), d = (${f(Y)} - h.y) / ${f(p.depth)};
      vec3 lit = irr * mix(.80, .55, d) + uSunCol * sh * max(0., uSunDir.y) * (low ? .75 : .45) * (.7 + 1.1 * ca);
      under = c * lit * (1. + .5 * ca) + vec3(.022, .125, .155) * uWarm.r * (.45 + 2.2 * lp + .9 * ca) * (low ? 1. : .85);
      under *= exp(-t * vec3(.30, .055, .045)) * mix(.80, 1., smoothstep(0., .22, min(min(h.x - ${f(p.x0)}, ${f(p.x1)} - h.x) + (side ? 1. : 0.), min(h.z - ${f(p.z0)}, ${f(p.z1)} - h.z) + (low || side ? 0. : 1.)))); }`;
  const water = pbr({
    name: 'pool-water', color: [0.02, 0.05, 0.055], rough: 0.04, f0: 0.02, 
    uniforms: { uNoise: { value: engine.sky.noise }, ...pool }, pars: `${LINES} uniform sampler2D uNoise, uPool; uniform mat4 uPoolM; uniform float uPoolK; uniform samplerCube uReflA, uReflB;`,
    surface: `{ vec2 w = (texture(uNoise, vWp.xz * .16 + uTime * .008).rg + texture(uNoise, vWp.zx * .23 - uTime * .010).gr - 1.); N = normalize(vec3(w.x * .10, 1., w.y * .10)); }`,
    lit: `vec3 mr = mix(textureLod(uReflA, reflect(-V, N), 0.).rgb, textureLod(uReflB, reflect(-V, N), 0.).rgb, uEnvMix); if (uPoolK > 0.) { vec4 q = uPoolM * vec4(vWp, 1.); vec3 m = clamp(textureLod(uPool, q.xy / q.w + N.xz * .35, 0.).rgb, 0., .995); mr = mix(mr, m / (1. - max(m.r, max(m.g, m.b))) / uExposure, uPoolK); } ${BASIN} float fr = .02 + .98 * pow(1. - nv, 5.); col = mr * fr + under * (1. - fr) + vec3(.05, .16, .17) * (irr * .16 + uSunCol * .02 + uWarm * .07);`,
  });
  // the floor under the pointer lights up, like the storeys below
  const G = 'uniform float uFloorGlow[24];', shine = (k) => `emi += alb * vec3(1.9, 1.1, .5) * uFloorGlow[21] * (${k});`, edge = `{ float y = vWp.y - ${Y.toFixed(1)}; emi += vec3(1.9, 1.08, .46) * uFloorGlow[21] * (smoothstep(-.36, -.60, y) * step(y, .0) * 2.2 + .55 * smoothstep(-.9, .25, y) * step(y, .5)); }`;
  const mats = {
    ring: stone(lime, { joint: [2.4, 3.2], jointW: 0.014, rough: 0.60, name: 'crown-ring', pars: G, surface: shine('.5') }), under: stone(lime, { joint: [2.4, 1.2], jointW: 0.010, rough: 0.62, dirt: 0, name: 'crown-under', pars: G, surface: shine('1.4') }),
    coreFrame: tower.mats.frameStatic, coreGlass: null, beds: tower.mats.frameStatic,
    stone: stone(lime, { joint: [2.4, 3.2], jointW: 0.014, rough: 0.60, name: 'crown-stone', pars: G, surface: edge }), paver: podium.mats.paver, soffit: podium.mats.soffit, frame: tower.mats.frameStatic, panel: tower.mats.panelStatic, rail: tower.mats.railStatic, lamp: podium.mats.lamp,
    glass: podiumGlass(engine, 21), clear: clearGlass({ name: 'crown-clear', joints: 1.7, top: 1.22 }),
    soil: pbr({ name: 'soil', map: tex.get('soil'), rough: 0.9 }),
    roof: pbr({ name: 'roof', map: tex.get('roofing'), rough: 0.85 }), plant: pbr({ name: 'plant', color: [0.42, 0.42, 0.42], rough: 0.6, map: tex.get('brushed'), bump: 0.4 }),
    tile: pbr({ name: 'pool-tile', color: [0.085, 0.31, 0.335], rough: 0.25, uniforms: { uNoise: { value: engine.sky.noise } }, pars: `${LINES} uniform sampler2D uNoise;`, surface: '{ vec2 g = vUv, a = fwidth(g) + 1e-5; vec2 id = floor(g / .05); alb *= .75 + .5 * hash12(id); float j = max(lineCov(gridDist(g.x, .05), .004, a.x), lineCov(gridDist(g.y, .05), .004, a.y)); alb = mix(alb, vec3(.35), j * .45); vec2 cp = abs(vN.y) > .5 ? vWp.xz : vec2(vWp.x + vWp.z, vWp.y * 1.4); float ca = texture(uNoise, cp * .21 + uTime * .013).r + texture(uNoise, cp.yx * .27 - uTime * .011).g; ca = pow(1. - min(1., abs(ca - 1.) * 5.), 3.); float lp = exp(-abs(mod(vWp.x + 6.4, 2.85) - 1.42) * 1.1) * exp(-(12.7 - vWp.z) * .55); emi += vec3(.022, .125, .155) * uWarm.r * (.45 + 2.2 * lp + .9 * ca); alb *= 1. + .5 * ca; }' }),
    metal: pbr({ name: 'galvanised', color: [0.55, 0.55, 0.56], rough: 0.45, metal: 0.8 }), wood: null,
  };
  mats.coreGlass = mats.glass; const meshes = {};
  for (const k of Object.keys(B)) {
    if (!B[k].count) continue;
    const o = new THREE.Mesh(B[k].build(), mats[k]); o.name = `crown-${k}`; if (!/glass|clear/i.test(k)) o.layers.enable(SHADOW_LAYER); if (k === 'clear') o.renderOrder = 21; group.add(o); meshes[k] = o;
  }
  const g = new Geo().setBake(0.95, 0.05, 0.3).face(c(p.x0, Y - 0.05, p.z1), c(p.x1, Y - 0.05, p.z1), c(p.x1, Y - 0.05, p.z0), c(p.x0, Y - 0.05, p.z0));
  const w = new THREE.Mesh(g.build(), water); group.add(w); meshes.water = w;
  engine.scene.add(group);
  return { group, mats, meshes, beds, pool, edge: E, pavilion: V };
}

function sunbed(B, x, y, z, a) {
  const f = B.beds, s = B.stone;
  f.setBake(0.6, 0.1, 0.3).at(x, y, z, (g) => { g.box(-0.34, 0.20, -0.95, 0.34, 0.25, 0.95, { bevel: 0.012 }); for (const [i, k] of [[-0.3, -0.85], [0.3, -0.85], [-0.3, 0.85], [0.3, 0.85]]) g.box(i - 0.02, 0, k - 0.02, i + 0.02, 0.2, k + 0.02); }, a);
  s.setBake(0.8, 0.1, 0.3).at(x, y, z, (g) => { g.box(-0.33, 0.25, -0.40, 0.33, 0.35, 0.94, { bevel: 0.035, bseg: 3 }); g.at(0, 0.27, -0.40, (h) => h.box(-0.33, 0, -0.60, 0.33, 0.10, 0.02, { bevel: 0.035, bseg: 3 }), 0, 0.62); }, a);
}
