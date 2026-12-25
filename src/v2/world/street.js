import * as THREE from 'three';
import { Geo, rng, lerp } from '../engine/geo.js';
import { pbr } from '../engine/pbr.js';
import { SHADOW_LAYER } from '../engine/shadows.js';
import { LINES } from './materials.js';
import { GRID, PARK } from './cityplan.js';
import { buildCars } from './cars.js';

const V3 = THREE.Vector3;

/* The ground of the whole site in one shader: carriageways, kerbs, markings, pavements, courtyards, the promenade, lawns. Mirrors cityplan.GRID. */
const GROUND = /* glsl */ `
  vec2 P = vWp.xz; float X = abs(P.x), px = max(length(fwidth(P)) * .75, 1e-3), night = smoothstep(.15, .9, uNight);
  vec2 aoUv = (P - uAoFrame.xy) / uAoFrame.zw + .5; float inAo = all(lessThan(abs(aoUv - .5), vec2(.5))) ? 1. : 0.; vec2 AA = mix(vec2(.72, 12.), texture(uAo, aoUv).rg, inAo); sky = max(.04, AA.x * AA.x * .55 + AA.x * .45);
  float si = max(0., floor((X - 35.) / 88. + .5)), dx = X - (35. + 88. * si), sj = max(0., floor((-43. - P.y) / 150. + .5)), dz = P.y - (-43. - 150. * sj), dd = P.y - 34.;
  bool park = P.x > ${PARK.x0}. && P.x < ${PARK.x1}. && P.y > ${PARK.z0}. && P.y < ${PARK.z1}.; bool bank = P.y > 300.;
  float a1 = P.y < 34. ? abs(dx) - 4.75 : 1e3, a2 = abs(dz) - 4.75, a3 = abs(dd) - 8.; if (park) { a1 = a2 = 1e3; }
  float sd = min(min(a1, a2), a3); { float r = 3.4, m1 = min(a1, a2), m2 = max(a1, a2); vec2 q = vec2(a1, a2); if (min(q.x, q.y) > 0. && max(q.x, q.y) < r) sd = r - length(r - q); q = vec2(a1, a3); if (min(q.x, q.y) > 0. && max(q.x, q.y) < r) sd = r - length(r - q); }
  if (bank) sd = 1e3;
  float road = clamp(.5 - sd / px, 0., 1.), near_ = 1. - smoothstep(.25, 1.4, px);
  float walk = P.y > 41.5 ? 1e3 : min(min(abs(dx) - 8., abs(dz) - 8.), P.y > 0. ? 22. - P.y : 1e3); // < 0 on a pavement
  vec4 as = texture(uAsph, P * .25), sl = texture(uMap, P * .3333), slN = texture(uNrm, P * .3333);
  // --- off the road
  vec3 pave = sl.rgb * (.60 + .14 * vnoise(P * .21)); alb = pave; tn.xy = (slN.xy * 2. - 1.) * near_; rgh = .82;
  float inLot = smoothstep(-.1, .1, walk); bool own = X < 27. && P.y < 23. && P.y > -35.;
  if (P.y < 42. && !park && !bank) { float n = vnoise(P * .11) * .6 + vnoise(P * .37) * .4; vec3 yard = mix(texture(uGrass, P * .3333).rgb * 1.1, pave * .62, smoothstep(.38, .56, n)); alb = mix(alb, yard, own ? 0. : inLot); }
  if (own) { // forecourt: large pale slabs, lawns let into them
    vec2 g = P / vec2(1.5, .75); vec2 id = floor(g); float j = max(lineCov(gridDist(P.x, 1.5), .012, px), lineCov(gridDist(P.y, .75), .012, px)); alb = vec3(.30, .282, .255) * (.86 + .22 * hash12(id)) * (.9 + .2 * vnoise(P * .8)) * (1. - .45 * j); rgh = .7;
    float l = max(max(max(abs(abs(P.x + .2) - 8.6) - 3.4, abs(P.y - 19.9) - .95), 0.), min(max(abs(P.x + 21.5) - 3.6, abs(P.y + 9.) - 24.), max(abs(P.x - 6.) - 14., abs(P.y + 22.4) - 1.6)));
    float l1 = max(abs(abs(P.x + .2) - 8.6) - 3.4, abs(P.y - 19.9) - .95), l2 = max(abs(P.x + 21.5) - 3.6, abs(P.y + 9.) - 24.), l3 = max(abs(P.x - 6.) - 14., abs(P.y + 22.4) - 1.6); l = min(l1, min(l2, l3));
    float ga = clamp(.5 - l / px, 0., 1.); vec3 gr = texture(uGrass, P * .3333).rgb; alb = mix(alb, gr * 1.25, ga); rgh = mix(rgh, .95, ga); alb *= 1. - .5 * clamp(.5 - (abs(l + .05) - .05) / px, 0., 1.); }
  if (P.y > 41.5 && !bank) { // promenade
    float gs = max(abs(P.y - 46.6) - 2.6, 0.) ; float cut = abs(fract(P.x / 64. + .5) - .5) * 64.; float ga = clamp(.5 - max(abs(P.y - 46.7) - 2.5, 3.2 - cut) / px, 0., 1.);
    vec2 h = P / vec2(.42, .364); h.x += mod(floor(h.y), 2.) * .5; float k = hash12(floor(h)); vec3 hexa = vec3(.205, .20, .195) * (.86 + .26 * k * near_ + .13 * (1. - near_)); hexa *= .88 + .24 * vnoise(P * .33);
    alb = mix(hexa, texture(uGrass, P * .3333).rgb * 1.15, ga); rgh = .85; float cp = clamp(.5 - (abs(P.y - 57.65) - .36) / px, 0., 1.); alb = mix(alb, vec3(.42, .395, .36), cp); }
  if (park) { float pth = abs(sin(P.x * .011 + 1.9 * sin(P.y * .0063)) * 60. + (P.y - ${((PARK.z0 + PARK.z1) / 2).toFixed(1)}) * .12); alb = texture(uGrass, P * .3333).rgb * (.95 + .5 * vnoise(P * .02)); alb = mix(alb, vec3(.33, .30, .26), smoothstep(4., 2.6, pth) * .8); rgh = .95; }
  if (bank) { alb = mix(vec3(.055, .070, .032), vec3(.20, .185, .165), smoothstep(.42, .62, vnoise(P * .011) * .6 + vnoise(P * .043) * .4)); rgh = .95; }
  // --- the road itself
  { vec3 rd = as.rgb * (.90 + .30 * vnoise(P * .07)); float tyre = smoothstep(.55, .0, abs(abs(abs(dd) - 4.) - .95)) * step(abs(dd), 8.) + (a1 < 0. ? smoothstep(.5, 0., abs(abs(dx) - .95)) * .7 : 0.); rd *= 1. - .16 * tyre; rd = mix(rd, vec3(.075, .073, .071), smoothstep(.60, .70, vnoise(floor(P / vec2(3.1, 7.3)) * 7.7)) * .5);
    float wear = .55 + .45 * smoothstep(.25, .6, vnoise(P * 1.9) * .6 + vnoise(P * .6) * .4), m = 0., y = 0.;
    bool xz = a1 < 0. && P.y < 26., xx = a2 < 0.; bool ix = a1 < 3.2 && a2 < 3.2;
    if (a3 < 0.) { float onJ = step(abs(dx), 9.5); y = (lineCov(abs(dd - .16), .12, px) + lineCov(abs(dd + .16), .12, px)) * (1. - onJ); m = lineCov(abs(abs(dd) - 4.05), .12, px) * step(fract(P.x / 9.), .34) * (1. - onJ);
      m = max(m, clamp(.5 - (abs(abs(dx) - 6.5) - 1.35) / px, 0., 1.) * step(abs(dd), 7.7) * clamp((.26 - gridDist(P.y, .95)) / px + .5, 0., 1.)); m = max(m, lineCov(abs(abs(dx) - 9.4), .4, px) * step(0., dd * sign(dx) * -1.) * step(abs(dd), 7.8)); }
    else if (xz && !ix) { y = mod(si, 2.) < .5 ? (lineCov(abs(dx - .15), .11, px) + lineCov(abs(dx + .15), .11, px)) : 0.; m = mod(si, 2.) > .5 ? lineCov(abs(dx), .11, px) * step(fract(P.y / 8.), .36) : 0.; m = max(m, lineCov(abs(abs(dz) - 9.3), .40, px) * step(0., dx * sign(dz) * -1.)); if (P.y > 12.) m = max(m, max(clamp(.5 - (abs(P.y - 23.9) - 1.3) / px, 0., 1.) * clamp((.26 - gridDist(dx, .95)) / px + .5, 0., 1.) * step(abs(dx), 4.3), lineCov(abs(P.y - 21.7), .4, px) * step(0., dx))); if (P.y > 21.) y = 0.; }
    else if (xx && !ix) { y = mod(sj, 2.) > .5 ? (lineCov(abs(dz - .15), .11, px) + lineCov(abs(dz + .15), .11, px)) : 0.; m = max(mod(sj, 2.) < .5 ? lineCov(abs(dz), .11, px) * step(fract(P.x / 8.), .36) : 0., lineCov(abs(abs(dx) - 9.3), .40, px) * step(0., dz * sign(dx))); }
    if (ix && !(a3 < 0.)) { float c1 = step(abs(dx), 4.3) * clamp(.5 - (abs(abs(dz) - 6.5) - 1.3) / px, 0., 1.) * clamp((.26 - gridDist(dx, .95)) / px + .5, 0., 1.), c2 = step(abs(dz), 4.3) * clamp(.5 - (abs(abs(dx) - 6.5) - 1.3) / px, 0., 1.) * clamp((.26 - gridDist(dz, .95)) / px + .5, 0., 1.); m = max(m, max(c1, c2)); }
    rd = mix(rd, vec3(.56, .55, .53), clamp(m, 0., 1.) * wear * .92); rd = mix(rd, vec3(.52, .33, .055), clamp(y, 0., 1.) * wear * .9);
    rd *= 1. - .35 * smoothstep(-.55, -.02, sd); alb = mix(alb, rd, road); rgh = mix(rgh, .80 - .16 * smoothstep(.5, .8, vnoise(P * .09)), road); tn.xy *= 1. - road; }
  if (!bank && !park) { float k = clamp(.5 - (abs(sd - .10) - .10) / px, 0., 1.); alb = mix(alb, vec3(.36, .35, .33), k * .85); alb *= 1. - .30 * clamp(.5 - (abs(sd + .06) - .06) / px, 0., 1.); }
  // --- pools of lamp light
  { float l = 0.; vec2 q; q = vec2(X - 35. - 88. * si - (mod(floor(P.y / 27. + .5), 2.) < .5 ? 5.3 : -5.3), (fract(P.y / 27. + .5) - .5) * 27.); if (P.y < 22.) l += 1. / (1. + dot(q, q) * .040) * exp(-dot(q, q) * .010);
    q = vec2((fract(P.x / 27. + .5) - .5) * 27., dz - 5.3); if (P.y < 20.) l += 1. / (1. + dot(q, q) * .040) * exp(-dot(q, q) * .010); q = vec2((fract(P.x / 24. + .5) - .5) * 24., P.y - 25.1); l += 1.2 / (1. + dot(q, q) * .035) * exp(-dot(q, q) * .008); q = vec2((fract(P.x / 24.) - .5) * 24., P.y - 50.8); if (!bank) l += .8 / (1. + dot(q, q) * .06) * exp(-dot(q, q) * .012);
    if (bank || park) l *= .15; warm = 0.; emi += alb * vec3(1., .60, .27) * l * night * .95; if (own) emi += alb * vec3(1., .62, .30) * night * .30 * exp(-max(0., 14. - abs(P.y - 5.)) * 0.) * smoothstep(12., 0., max(abs(P.x) - 14.6, abs(P.y) - 15.6)); }
`;

export function buildGround(engine, houses) {
  const { tex } = engine, s = tex.get('slabs');
  const mat = pbr({ name: 'ground', map: s, rough: 0.8, bump: 0.6, pars: `${LINES} uniform sampler2D uAsph, uGrass, uAo; uniform vec4 uAoFrame;`, uniforms: { uAsph: { value: tex.get('asphalt').map }, uGrass: { value: tex.get('grass').map }, uAo: houses.ao, uAoFrame: houses.frame },
    surface: GROUND, lit: 'col += alb * (uSunCol * vec3(.24, .19, .14)) * (1. - sky) * .28;' });
  // the shader reads its own textures, so the standard lookup is bypassed by a neutral tile
  const g = new Geo(), W = 7000;
  const strip = (z0, z1, y, n) => g.face(new V3(-W, y, z1), new V3(W, y, z1), new V3(W, y, z0), new V3(-W, y, z0), { seg: n });
  strip(-7000, -1200, 0, 2000); strip(-1200, 58, 0, 640); strip(GRID.far, 7000, 0.4, 2000);
  const m = new THREE.Mesh(g.build(), mat); m.name = 'ground'; m.frustumCulled = false;
  return m;
}

/* ---- rooftops: bulkheads, cooling units, ducts, vents, water tanks ---- */
export function buildRoofProps(engine, buildings) {
  const r = rng(9), near = buildings.filter((b) => b.top && Math.hypot(b.x, b.z) < 640), boxes = [], vents = [], tanks = [];
  for (const b of near) {
    const w = b.w - 1.4, d = b.d - 1.4, y = b.h, put = (sx, sz) => [b.x + r.range(-0.5, 0.5) * Math.max(0, w - sx), b.z + r.range(-0.5, 0.5) * Math.max(0, d - sz)];
    if (w < 3 || d < 3) continue;
    const c = b.tint, shade = (k) => c.map((v) => Math.min(0.9, v * k + 0.04));
    { const s = [r.range(2.6, 3.8), r.range(2.6, 3.2), r.range(3.2, 5.0)], [x, z] = put(s[0], s[2]); boxes.push([x, y, z, s[0], s[1], s[2], ...(r.chance(0.5) ? shade(0.5) : [0.32, 0.305, 0.28])]); if (r.chance(0.5)) boxes.push([x + r.range(-0.4, 0.4), y + s[1], z, s[0] * 0.5, r.range(0.8, 1.4), s[2] * 0.4, 0.26, 0.26, 0.26]); }
    const area = w * d; for (let i = 0; i < Math.min(9, area / 75); i++) { const s = [r.range(0.9, 2.4), r.range(0.7, 1.4), r.range(0.9, 2.2)], [x, z] = put(s[0], s[2]), g = r.range(0.16, 0.42); boxes.push([x, y + 0.2, z, s[0], s[1], s[2], g, g, g * 1.02]); }
    if (area > 260 && r.chance(0.6)) { const s = [r.range(0.5, 0.8), 0.5, r.range(5, 11)], [x, z] = put(s[0], s[2]); boxes.push([x, y + 0.35, z, s[0], s[1], Math.min(s[2], d * 0.7), 0.36, 0.36, 0.37]); }
    for (let i = 0; i < Math.min(8, area / 60); i++) { const [x, z] = put(0.6, 0.6); vents.push([x, y, z, r.range(0.7, 1.5), r.range(0.5, 1.25)]); }
    if (b.tank) { const [x, z] = put(5, 5); tanks.push([x, y, z, r.range(0.85, 1.15), r() * 6.28]); }
  }
  const group = new THREE.Group(); group.name = 'roof-props'; const tex = engine.tex, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3(), C = new THREE.Color();
  const box = new Geo().setBake(0.72).box(-0.5, 0, -0.5, 0.5, 1, 0.5, { skip: 'y' }).build();
  const inst = (geo, mat, list, f) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => f(m, q, i)); m.layers.enable(SHADOW_LAYER); m.frustumCulled = false; group.add(m); return m; };
  const tintPars = { vpars: 'varying vec3 vIc;', vertex: 'vIc = instanceColor;', pars: 'varying vec3 vIc;' };
  const metal = pbr({ name: 'roof-box', rough: 0.7, ...tintPars, surface: 'alb = vIc * (.82 + .3 * vnoise(vWp.xz * 1.3 + vWp.y * 2.)); { float l = smoothstep(.35, .5, abs(fract(vWp.y * 5.) - .5)); if (abs(N.y) < .5) alb *= 1. - .22 * l * step(.5, hash12(floor(vWp.xz * .25))); }' });
  inst(box, metal, boxes, (m, q, i) => { m.setMatrixAt(i, M.compose(T.set(q[0], q[1], q[2]), Q.identity(), S.set(q[3], q[4], q[5]))); m.setColorAt(i, C.setRGB(q[6], q[7], q[8])); });
  const vent = new Geo().setBake(0.8).color(0.6, 0.6, 0.62); vent.lathe([{ r: 0.12, y: 0 }, { r: 0.12, y: 0.6 }, { r: 0.26, y: 0.66 }, { r: 0.26, y: 0.9 }, { r: 0.02, y: 1.05 }], 10);
  inst(vent.build(), pbr({ name: 'vent', rough: 0.45, metal: 0.7 }), vents, (m, q, i) => m.setMatrixAt(i, M.compose(T.set(q[0], q[1], q[2]), Q.identity(), S.setScalar(q[3]))));
  const t = new Geo().setBake(0.85); t.color(0.10, 0.095, 0.09); for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]]) t.box(x - 0.09, 0, z - 0.09, x + 0.09, 3.4, z + 0.09);
  for (const y of [1.6, 3.35]) t.box(-1.35, y, -1.28, 1.35, y + 0.14, -1.12).box(-1.35, y, 1.12, 1.35, y + 0.14, 1.28).box(-1.28, y, -1.35, -1.12, y + 0.14, 1.35).box(1.12, y, -1.35, 1.28, y + 0.14, 1.35);
  t.color(0.30, 0.205, 0.135).cylinder(1.72, 3.5, 7.1, 22, { r1: 1.66 }); t.color(0.085, 0.08, 0.075).lathe([{ r: 1.9, y: 7.05 }, { r: 0.05, y: 8.35 }], 22);
  t.color(0.07); for (let k = 0; k < 7; k++) t.lathe([{ r: 1.735, y: 3.7 + k * 0.52 }, { r: 1.735, y: 3.76 + k * 0.52 }], 22);
  if (tanks.length) inst(t.build(), pbr({ name: 'tank', rough: 0.85, surface: '{ float s = abs(vN.x) + abs(vN.z) > .01 ? atan(vN.z, vN.x) * 9. : 0.; alb *= .72 + .5 * hash11(floor(s) + 3.) * step(abs(N.y), .5) + .3 * step(.5, abs(N.y)); }' }), tanks, (m, q, i) => m.setMatrixAt(i, M.compose(T.set(q[0], q[1], q[2]), Q.setFromAxisAngle(new V3(0, 1, 0), q[4]), S.setScalar(q[3]))));
  return group;
}

/* ---- cars and street lamps ---- */
export function buildTraffic(engine) {
  const group = buildCars(engine); group.name = 'traffic'; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new V3(0, 1, 0), S = new V3(1, 1, 1), T = new V3();
  /* lamps: positions follow the pools painted by the ground shader */
  const lamps = []; for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) for (let k = 0; k > -22; k--) { const z = k * 27, even = ((k % 2) + 2) % 2 === 0, s = even ? 1 : -1; if (z < 20) lamps.push([sx * (35 + 88 * i + s * 5.3), z, sx * s > 0 ? Math.PI : 0, 1]); }
  for (let k = -17; k <= 17; k++) lamps.push([k * 24, 25.1, -Math.PI / 2, 1]); for (let k = -17; k <= 17; k++) lamps.push([k * 24 + 12, 50.8, 0, 0.55]);
  for (let j = 0; j < 3; j++) for (let k = -14; k <= 14; k++) lamps.push([k * 27, GRID.z0 - GRID.dz * j + 5.3, Math.PI / 2, 1]);
  const l = new Geo().setBake(0.8).color(0.045, 0.043, 0.04, 0); l.lathe([{ r: 0.16, y: 0 }, { r: 0.16, y: 0.5 }, { r: 0.085, y: 0.7 }, { r: 0.055, y: 7.4 }], 8); l.tube([[0, 7.3, 0], [0.15, 7.8, 0], [0.7, 8.15, 0], [1.75, 8.2, 0]], 0.045, 6); l.box(1.35, 8.12, -0.13, 2.05, 8.24, 0.13, { bevel: 0.03, bseg: 1 }); l.color(1, 0.9, 0.75, 1).box(1.42, 8.095, -0.10, 1.98, 8.12, 0.10);
  const lm = new THREE.InstancedMesh(l.build(), pbr({ name: 'lamps', rough: 0.5, surface: 'emi += step(.5, vTint.a) * vec3(1., .66, .34) * 15. * smoothstep(.3, .8, uNight);' }), lamps.length); lm.frustumCulled = false; lm.name = 'lamps';
  lamps.forEach((q, i) => { lm.setMatrixAt(i, M.compose(T.set(q[0], 0, q[1]), Q.setFromAxisAngle(UP, q[2]), S.setScalar(q[3]))); }); group.add(lm);
  return group;
}

/* ---- the river edge: stone wall, railing, benches ---- */
export function buildEmbankment(engine) {
  const { tex } = engine, g = new Geo(), rail = new Geo().setBake(0.8), zE = GRID.walk[1], yW = GRID.water;
  const mat = pbr({ name: 'quay', map: tex.get('concrete'), color: [0.80, 0.76, 0.70], rough: 0.85, pars: LINES, surface: `{ vec2 g = vec2(vUv.x + mod(floor(vUv.y / .55), 2.) * .8, vUv.y), a = fwidth(vUv) + 1e-4; float j = max(lineCov(gridDist(g.x, 1.6), .03, a.x), lineCov(gridDist(g.y, .55), .03, a.y)); alb *= (.75 + .4 * hash12(floor(g / vec2(1.6, .55)))) * (1. - .5 * j); float wet = smoothstep(${(yW + 1.5).toFixed(1)}, ${(yW + 0.3).toFixed(1)}, vWp.y + vnoise(vWp.xx * .7) * .5); alb *= mix(1., .32, wet); alb = mix(alb, vec3(.05, .06, .03), wet * .4); rgh = mix(rgh, .35, wet); }` });
  const W = 900; g.setBake(0.7, 0.1, 0.1); for (let x = -W; x < W; x += 60) g.face(new V3(x, yW - 1.5, zE), new V3(x + 60, yW - 1.5, zE), new V3(x + 60, 0.35, zE), new V3(x, 0.35, zE), { uv: [x, yW - 1.5, x + 60, 0.35] });
  g.box(-W, 0.0, zE - 0.62, W, 0.42, zE + 0.08, { bevel: 0.03, grain: 'x', seg: 60 });
  for (const s of [-1, 1]) g.face(new V3(s < 0 ? -7000 : W, yW - 1.5, zE), new V3(s < 0 ? -W : 7000, yW - 1.5, zE), new V3(s < 0 ? -W : 7000, 0.35, zE), new V3(s < 0 ? -7000 : W, 0.35, zE));
  for (const y of [0.62, 1.02, 1.42]) rail.box(-420, y, zE - 0.33, 420, y + (y > 1.4 ? 0.07 : 0.035), zE - 0.33 + (y > 1.4 ? 0.09 : 0.035), { seg: 60 });
  const post = new Geo().setBake(0.8).box(-0.035, 0.4, -0.035, 0.035, 1.46, 0.035); const pm = new THREE.InstancedMesh(post.build(), null, 421), M = new THREE.Matrix4(); for (let i = 0; i <= 420; i++) pm.setMatrixAt(i, M.makeTranslation(-420 + i * 2, 0, zE - 0.29));
  const iron = pbr({ name: 'iron', color: [0.045, 0.045, 0.045], rough: 0.55, metal: 0.2 }); pm.material = iron; pm.frustumCulled = false;
  const bench = new Geo().setBake(0.6).color(0.16, 0.10, 0.06); for (let k = 0; k < 4; k++) bench.box(-0.9, 0.44, -0.22 + k * 0.12, 0.9, 0.475, -0.13 + k * 0.12, { bevel: 0.006, bseg: 1 }); for (let k = 0; k < 3; k++) bench.box(-0.9, 0.56 + k * 0.13, 0.28 + k * 0.03, 0.9, 0.66 + k * 0.13, 0.305 + k * 0.03, { bevel: 0.006, bseg: 1 }); bench.color(0.05); for (const x of [-0.75, 0.75]) bench.box(x - 0.04, 0, -0.2, x + 0.04, 0.44, 0.3).box(x - 0.03, 0.44, 0.28, x + 0.03, 0.98, 0.36);
  const bm = new THREE.InstancedMesh(bench.build(), pbr({ name: 'bench', rough: 0.6 }), 36); for (let i = 0; i < 36; i++) bm.setMatrixAt(i, M.makeTranslation(-420 + i * 24 + 5, 0, 50.0)); bm.frustumCulled = false;
  const group = new THREE.Group(); group.name = 'embankment'; const q = new THREE.Mesh(g.build(), mat), rm = new THREE.Mesh(rail.build(), iron); q.frustumCulled = false; group.add(q, rm, pm, bm); for (const o of [rm, pm, bm]) o.layers.enable(SHADOW_LAYER);
  return group;
}
