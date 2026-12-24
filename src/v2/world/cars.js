import * as THREE from 'three';
import { Geo, rng, lerp, clamp } from '../engine/geo.js';
import { pbr } from '../engine/pbr.js';
import { SHADOW_LAYER } from '../engine/shadows.js';
import { LINES } from './materials.js';
import { GRID } from './cityplan.js';

/*
 * The cars. A body is lofted through some forty cross-sections: a sill that rises over the wheels as real arches, a shoulder, a belt line,
 * a cabin that leans inwards, a crowned roof. Windows, lamps, shut lines and the grille are drawn in the shader from the position on the body,
 * so they stay sharp at any size. x points forward, 1 unit = 1 m.
 */
const V3 = THREE.Vector3;

/** monotone curve through [x, y] points */
function curve(P) {
  const n = P.length, d = [], m = []; for (let i = 0; i + 1 < n; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => { let i = 0; while (i < n - 2 && x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = clamp((x - P[i][0]) / h), a = t * t, b = a * t; return P[i][1] * (2 * b - 3 * a + 1) + m[i] * h * (b - 2 * a + t) + P[i + 1][1] * (3 * a - 2 * b) + m[i + 1] * h * (b - a); };
}

/* top: silhouette, belt: lower edge of the windows; screen: windscreen from base to roof, back: rear window from roof to deck; pillar: middle pillar, end: last side window */
const TYPES = {
  saloon: { L: 2.38, W: 0.925, r: 0.335, axle: [-1.42, 1.44], sill: 0.21, lean: 0.27, screen: [1.20, 0.36], back: [-0.78, -1.66], pillar: 0.02, end: -1.30, head: 0.665, tail: 0.845, bar: 0,
    top: [[-2.38, 0.90], [-2.26, 1.01], [-1.98, 1.065], [-1.66, 1.085], [-1.20, 1.27], [-0.78, 1.40], [-0.20, 1.455], [0.36, 1.415], [0.78, 1.215], [1.20, 1.005], [1.62, 0.945], [2.10, 0.835], [2.30, 0.745], [2.38, 0.67]],
    belt: [[-2.38, 0.82], [-2.0, 0.965], [-1.5, 0.985], [0, 0.925], [1.20, 0.915], [1.7, 0.865], [2.15, 0.765], [2.38, 0.61]] },
  suv: { L: 2.34, W: 0.955, r: 0.37, axle: [-1.40, 1.44], sill: 0.29, lean: 0.22, screen: [1.16, 0.42], back: [-1.72, -2.16], pillar: -0.06, end: -1.72, head: 0.845, tail: 1.04, bar: 1,
    top: [[-2.34, 1.02], [-2.27, 1.12], [-2.14, 1.24], [-1.92, 1.50], [-1.72, 1.61], [-1.0, 1.685], [-0.2, 1.695], [0.42, 1.635], [0.80, 1.40], [1.16, 1.165], [1.60, 1.095], [2.08, 0.985], [2.27, 0.89], [2.34, 0.81]],
    belt: [[-2.34, 0.94], [-2.0, 1.12], [-1.4, 1.10], [0, 1.045], [1.16, 1.06], [1.66, 1.015], [2.12, 0.905], [2.34, 0.75]] },
  estate: { L: 2.20, W: 0.905, r: 0.325, axle: [-1.34, 1.36], sill: 0.21, lean: 0.24, screen: [1.14, 0.36], back: [-1.42, -2.02], pillar: -0.04, end: -1.50, head: 0.70, tail: 0.93, bar: 1,
    top: [[-2.20, 0.93], [-2.12, 1.03], [-2.02, 1.10], [-1.72, 1.30], [-1.42, 1.415], [-0.8, 1.475], [-0.1, 1.49], [0.36, 1.45], [0.76, 1.24], [1.14, 1.045], [1.54, 0.98], [1.94, 0.865], [2.12, 0.77], [2.20, 0.70]],
    belt: [[-2.20, 0.85], [-1.9, 1.00], [-1.4, 0.995], [0, 0.945], [1.14, 0.945], [1.6, 0.90], [2.0, 0.79], [2.20, 0.64]] },
};

function carGeometry(t) {
  const { L, W, r, axle, sill } = t, g = new Geo(), top = curve(t.top), belt = curve(t.belt), R = r + 0.055, ARCH = Math.sqrt(R * R - (r - sill) ** 2);
  // stations: dense at both ends, exact at the edges of the arches, few along the doors
  const xs = new Set(), put = (x) => xs.add(+x.toFixed(4)); for (const s of [-1, 1]) for (const e of [0, 0.006, 0.022, 0.055, 0.11, 0.19, 0.30]) put(s * (L - e));
  for (const a of axle) for (let i = 0; i <= 10; i++) put(a - Math.cos(i / 10 * Math.PI) * ARCH); for (const x of [t.screen[0], lerp(...t.screen, 0.5), t.screen[1], t.back[0], lerp(...t.back, 0.5), t.back[1], (t.back[0] + t.screen[1]) / 2, 0.75, 0.02, -0.7]) put(x);
  const X = [...xs].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 0.004), arch = (x) => { for (const a of axle) if (Math.abs(x - a) < ARCH - 1e-3) return r + Math.sqrt(R * R - (x - a) ** 2); return sill; };
  const plan = (x) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / L, 11)), 1 / 2.7) * (1 - 0.045 * (x / L) ** 2), cabin = (x) => clamp((top(x) - belt(x) - 0.10) / 0.16);
  // offset of the flank from its widest point: tucked in at the sill, a soft crease below the windows
  const flank = (y, b) => -0.075 * Math.pow(clamp((0.52 - y) / 0.32), 1.6) - 0.030 * Math.pow(clamp((y - 0.52) / (b - 0.52 + 1e-3)), 2) - 0.006 * Math.exp(-(((y - b + 0.13) / 0.022) ** 2));
  const lean = (x, y) => { const e = clamp((Math.abs(x) - L + 0.55) / 0.55), k = x > 0 ? 0.13 * clamp((y - 0.50) / 0.35) + 0.05 * clamp((0.42 - y) / 0.2) : 0.06 * clamp((y - 0.70) / 0.35) + 0.07 * clamp((0.45 - y) / 0.22); return x - Math.sign(x) * e * e * k; };
  const section = (x) => {
    const p = plan(x), w = W * p, y0 = arch(x), b = Math.max(belt(x), y0 + 0.06), T = Math.max(top(x), b + 0.012), low = [], up = [], c = cabin(x);
    for (const f of [0, 0.10, 0.26, 0.46, 0.66, 0.80, 0.87, 0.94, 1]) { const y = lerp(y0, b, f); low.push([y, w + flank(y, b) * Math.min(1, p * 1.6), 0]); }
    const wb = low[low.length - 1][1], wr = wb - lerp(0.05, t.lean, c) * p, crown = lerp(0.035, 0.055, c) * p, yc = T - crown, h = yc - b, q = Math.min(0.09, h * 0.42), k = lerp(0.03, 0.10, c) * p, dz = (wr - wb) / (h + 1e-4);
    const side = (y) => [y, wb + dz * (y - b)], roof = (z) => [T - crown * (z / Math.max(wr, 1e-3)) ** 2, z], A = side(yc - q), C = [yc, wr], B = roof(wr - k);
    for (const f of [0, 0.5, 1]) up.push([...side(lerp(b, yc - q, f)), 0]); for (const f of [0.3, 0.5, 0.7]) up.push([(1 - f) ** 2 * A[0] + 2 * f * (1 - f) * C[0] + f * f * B[0], (1 - f) ** 2 * A[1] + 2 * f * (1 - f) * C[1] + f * f * B[1], 0]); for (const f of [1, 0.66, 0.33, 0]) up.push([...roof((wr - k) * f), 0]);
    let s = 0; up.forEach((v, i) => { if (i) s += Math.hypot(v[0] - up[i - 1][0], v[1] - up[i - 1][1]); v[2] = s; }); const mid = up[4][2]; up.forEach((v) => { v[2] -= mid; }); return { low, up };
  };
  const S = X.map(section), from = g.mark(); g.setBake(0.8);
  // uv: along the car, signed distance from the edge between side and roof
  for (const [part, reg] of [['low', 0], ['up', 1]]) { g.color(reg, 0, 0, 1); for (const s of [1, -1]) { const n = S[0][part].length, base = g.count; S.forEach((q, i) => q[part].forEach(([y, z, d]) => g.v(lean(X[i], y), y, z * s, 0, 1, 0, X[i], d))); for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < n; j++) { const a = base + i * n + j; if (s > 0) g.quad(a, a + n, a + n + 1, a + 1); else g.quad(a, a + 1, a + n + 1, a + n); } } }
  g.smooth(from, 0.62);
  // dark underside with the wheel wells, lips of the arches
  g.color(0.012, 0.012, 0.012, 0).setBake(0.15).box(-L + 0.26, sill - 0.03, -W + 0.32, L - 0.26, r + R + 0.02, W - 0.32, { skip: 'Y' }); let k = -L + 0.40; for (const a of [...axle, null]) { const e = a === null ? L - 0.40 : a - ARCH; g.box(k, sill - 0.035, -W + 0.085, e, sill + 0.03, W - 0.085, { skip: 'Y' }); if (a !== null) k = a + ARCH; }
  // wheels: tyre with rounded shoulders, a dished rim whose spokes the shader draws
  for (const a of axle) for (const s of [-1, 1]) g.at(a, r, s * (W - 0.125), () => {
    g.color(0.020, 0.020, 0.021, 0).setBake(0.6).lathe([{ r: r * 0.72, y: -0.11 }, { r: r * 0.95, y: -0.108 }, { r, y: -0.08 }, { r, y: 0.075 }, { r: r * 0.955, y: 0.104 }, { r: r * 0.735, y: 0.108 }, { r: r * 0.72, y: 0.095 }], 20);
    g.color(1, 0, 0, 0.5); const c = g.v(0, 0.068, 0, 0, 1, 0, 0, 0), b0 = g.count, n = 20; for (const [q, y, m] of [[0.42, 0.075, 0.12], [0.985, 0.094, -0.10]]) for (let i = 0; i <= n; i++) { const f = i / n * 6.28319, C = Math.cos(f), D = Math.sin(f); g.v(C * r * 0.735 * q, y, D * r * 0.735 * q, -C * m, 1, -D * m, C * q, D * q); } for (let i = 0; i < n; i++) { g.tri(c, b0 + i + 1, b0 + i); g.quad(b0 + i, b0 + i + 1, b0 + n + 2 + i, b0 + n + 1 + i); }
  }, 0, s * Math.PI / 2);
  // mirrors
  for (const s of [-1, 1]) { const x = t.screen[0] - 0.36, y = belt(x) + 0.075; g.color(0, 0, 0, 0.75).setBake(0.9).box(x - 0.055, y - 0.055, s * (W + 0.015), x + 0.065, y + 0.06, s * (W + 0.17), { bevel: 0.04, bseg: 2 }); g.color(0.02, 0.02, 0.02, 0).box(x - 0.01, y - 0.055, s * (W - 0.06), x + 0.04, y - 0.025, s * (W + 0.04)); }
  return g.build();
}

const SURFACE = (t) => { const f = (v) => v.toFixed(3), { L, W, axle } = t; return `{
  float k = vTint.a; vec3 paint = vInst.rgb; float night = smoothstep(.2, .7, uNight), drive = vInst.w;
  if (k > .9) { vec3 q = vL; float x = vUv.x, e = vUv.y, az = abs(q.z), w = max(fwidth(q.y), fwidth(q.x)) + 1e-4, we = fwidth(e) + 1e-4, up = step(.5, vTint.r); alb = paint; rgh = .20; f0d = .05; float glass = 0., dark = 0., lampH = 0., lampT = 0., plate = 0., chrome = 0.;
    #define IN(v, a, b, s) (smoothstep(-(s), (s), (v) - (a)) * smoothstep(-(s), (s), (b) - (v)))
    if (up > .5) {
      float side = 1. - step(0., e), pil = .030; // cabin: side windows below the edge, screens above it
      glass = side * IN(x, ${f(t.end)} + (q.y - 1.) * .55, ${f(t.screen[0] - 0.28)} - (q.y - .95) * 1.30, w) * smoothstep(-we, we, -.048 - e) * smoothstep(-w, w, vBelt - .018);
      float post = IN(x, ${f(t.pillar - 0.04)}, ${f(t.pillar + 0.04)}, w) * glass; dark = post; glass -= post;
      float band = step(0., e) * smoothstep(-we, we, e - .045); glass += band * (IN(x, ${f(t.screen[1] + 0.02)}, ${f(t.screen[0] - 0.03)}, w * 2.) + IN(x, ${f(t.back[1] + 0.05)}, ${f(t.back[0] - 0.02)}, w * 2.));
    }
    else {
      float front = smoothstep(${f(L - 0.42)}, ${f(L - 0.36)}, x), rear = smoothstep(${f(L - 0.34)}, ${f(L - 0.28)}, -x);
      float hy = ${f(t.head)} + (az - .55) * .075, ty = ${f(t.tail)} + (az - .6) * .03;
      lampH = front * IN(q.y, hy - .050, hy + .042, w) * smoothstep(-w, w, az - .47); lampT = rear * IN(q.y, ty - .050, ty + .045, w) * smoothstep(-w, w, az - ${t.bar ? '-1.' : '.42'}) * ${t.bar ? 'mix(IN(q.y, ty - .016, ty + .016, w), 1., smoothstep(.44, .50, az))' : '1.'};
      float nose = smoothstep(${f(L - 0.30)}, ${f(L - 0.24)}, x), tailz = smoothstep(${f(L - 0.30)}, ${f(L - 0.24)}, -x);
      float grille = nose * IN(q.y, ${f(t.head - 0.24)}, ${f(t.head - 0.045)}, w) * smoothstep(-w, w, .43 - az + (q.y - ${f(t.head - 0.14)}) * .5); dark = max(dark, grille * (1. - .55 * lineCov(gridDist(q.y, .038), .012, w))); chrome = nose * IN(az, .43 + (q.y - ${f(t.head - 0.14)}) * .5, .448 + (q.y - ${f(t.head - 0.14)}) * .5, w) * IN(q.y, ${f(t.head - 0.25)}, ${f(t.head - 0.04)}, w) * .7;
      dark = max(dark, nose * IN(q.y, ${f(t.sill + 0.015)}, ${f(t.sill + 0.115)}, w) * smoothstep(-w, w, .70 - az)); dark = max(dark, tailz * smoothstep(-w, w, ${f(t.sill + 0.14)} - q.y));
      plate = tailz * IN(q.y, ${f(t.tail - 0.30)}, ${f(t.tail - 0.18)}, w) * smoothstep(-w, w, .26 - az) + nose * IN(q.y, ${f(t.sill + 0.12)}, ${f(t.sill + 0.22)}, w) * smoothstep(-w, w, .24 - az);
      dark = max(dark, smoothstep(-w, w, ${f(t.sill + 0.055)} - q.y));                                                      // sill
      for (int i = 0; i < 2; i++) { vec2 a = q.xy - vec2(i == 0 ? ${f(axle[0])} : ${f(axle[1])}, ${f(t.r)}); dark = max(dark, ${t.bar === 1 && t.sill > 0.25 ? `smoothstep(-w, w, ${f(t.r + 0.105)} - length(a))` : `smoothstep(-w, w, ${f(t.r + 0.066)} - length(a))`} * step(.5, az)); }
      float flank = step(.62, az); chrome = max(chrome, flank * (IN(x, ${f(t.pillar + 0.12)}, ${f(t.pillar + 0.30)}, w) + IN(x, ${f(t.pillar - 0.88)}, ${f(t.pillar - 0.70)}, w)) * lineCov(abs(q.y - vBelt - .085), .022, w) * .45);
    }
    // shut lines of doors, bonnet and boot
    { float s = step(e, 0.) * step(.5, az), a = 1e3; a = min(a, abs(x - ${f(t.screen[0] - 0.18)} + max(0., .9 - q.y) * .06)); a = min(a, abs(x - ${f(t.pillar)})); a = min(a, max(abs(x - ${f(t.end + 0.30)} + (q.y - .7) * .28), 0.)); float body = 1. - step(.5, up) ; float j = s * body * lineCov(a, .007, w) * step(${f(t.sill + 0.06)}, q.y); j = max(j, up * lineCov(abs(e - .012), .006, we) * step(${f(t.screen[0] + 0.04)}, x) * step(x, ${f(L - 0.20)})); alb *= 1. - .80 * j; ao *= 1. - .5 * j; }
    float met_ = step(.03, dot(paint, vec3(.33))) * step(dot(paint, vec3(.33)), .55) * .35; met = met_;
    alb = mix(alb, vec3(.014, .014, .015), dark); rgh = mix(rgh, .62, dark); met *= 1. - dark;
    alb = mix(alb, vec3(.40), chrome); met = mix(met, 1., chrome); rgh = mix(rgh, .16, chrome);
    alb = mix(alb, vec3(.55, .54, .50), plate); rgh = mix(rgh, .5, plate); met *= 1. - plate;
    glass = clamp(glass, 0., 1.); alb = mix(alb, vec3(.006, .007, .008), glass); rgh = mix(rgh, .05, glass); met *= 1. - glass; f0d = mix(f0d, .045, glass);
    if (lampH > 0.) { float c = smoothstep(.055, .03, length(vec2((az - .60) * .8, q.y - ${f(t.head)}))) + smoothstep(.055, .03, length(vec2((az - .74) * .8, q.y - ${f(t.head)} - .012))); alb = mix(alb, mix(vec3(.10, .105, .11), vec3(.75), clamp(c, 0., 1.)), lampH); rgh = mix(rgh, .07, lampH); met *= 1. - lampH; emi += lampH * (vec3(1.7, 1.55, 1.30) * night * drive * (1.2 + 7. * c) + vec3(1., .97, .9) * drive * .5 * lineCov(abs(q.y - ${f(t.head)} + .034 - (az - .55) * .075), .012, w)); }
    if (lampT > 0.) { alb = mix(alb, vec3(.20, .008, .006), lampT); rgh = mix(rgh, .10, lampT); met *= 1. - lampT; emi += lampT * vec3(1.5, .05, .025) * (.05 + night * (.10 + 1.6 * drive)); }
  }
  else if (k > .6) { alb = paint; rgh = .22; f0d = .05; }
  else if (k > .4) { float a = atan(vUv.y, vUv.x), l = length(vUv), w = fwidth(vUv.x) + fwidth(vUv.y) + 1e-4, sp = abs(fract(a / 6.28318 * 5. + .5) - .5) / 5. * 6.28318 * l, s = smoothstep(-w, w, .12 - sp + l * .015); // five spokes; they blur when the car is moving
    s = mix(s, .45, drive * .85); s = max(s, max(smoothstep(-w, w, .24 - l), smoothstep(-w, w, l - .86))); s *= 1. - .8 * smoothstep(.05, .0, abs(l - .13)) * .5; alb = mix(vec3(.012), vec3(.42, .42, .43), s); met = s * .9; rgh = mix(.8, .28, s); ao = mix(.5, 1., s); }
}`; };

const PAINT = [[0.70, 0.70, 0.69], [0.70, 0.70, 0.69], [0.40, 0.41, 0.42], [0.21, 0.215, 0.22], [0.085, 0.088, 0.092], [0.016, 0.016, 0.018], [0.016, 0.016, 0.018], [0.030, 0.050, 0.095], [0.17, 0.018, 0.016], [0.045, 0.070, 0.055], [0.28, 0.25, 0.21]], TAXI = [0.78, 0.44, 0.02];

export function buildCars(engine) {
  const r = rng(47), group = new THREE.Group(), kinds = Object.keys(TYPES), list = Object.fromEntries(kinds.map((k) => [k, { still: [], move: [] }])), kind = () => { const q = r(); return q < 0.44 ? 'saloon' : q < 0.78 ? 'suv' : 'estate'; };
  const park = (x, z, ry, p) => { if (r.chance(p)) list[kind()].still.push({ x: x + r.norm() * 0.04, z: z + r.norm() * 0.04, ry: ry + r.norm() * 0.012, paint: r.pick(PAINT) }); };
  const near = (v, a, d) => Math.abs(v - a - d * Math.max(0, Math.round((v - a) / d))); // distance to the closest crossing
  // parked: a car here and there along the kerbs, never a full row
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const cx = sx * (GRID.x0 + GRID.dx * i); for (const s of [-1, 1]) for (let z = 15; z > -430; z -= 7.4) if (near(-z, -GRID.z0, GRID.dz) > 13) park(cx + s * 3.85, z, s > 0 ? Math.PI / 2 : -Math.PI / 2, i < 1 ? 0.15 : 0.10); }
  for (let j = 0; j < 2; j++) for (const s of [-1, 1]) for (let x = -300; x < 300; x += 7.6) if (near(Math.abs(x), GRID.x0, GRID.dx) > 13) park(x, GRID.z0 - GRID.dz * j + s * 3.85, s > 0 ? 0 : Math.PI, 0.10);
  for (let x = -300; x < 300; x += 7.6) if (near(Math.abs(x), GRID.x0, GRID.dx) > 13) park(x, 27.05, 0, Math.abs(x) < 24 ? 0.27 : 0.14);
  // moving: everybody in a lane keeps the same speed, so nobody drives through anybody
  const lane = (axis, at, dir, speed, from, to, n) => { const step = (to - from) / n; for (let i = 0; i < n; i++) { const taxi = r.chance(0.22), k = taxi ? 'saloon' : kind(); list[k].move.push({ axis, at, dir, speed, from, to, p: from + step * (i + r.range(0.1, 0.75)), paint: taxi ? TAXI : r.pick(PAINT) }); } };
  lane('x', 36.1, 1, 11.5, -620, 620, 4); lane('x', 39.6, 1, 9.5, -620, 620, 3); lane('x', 31.9, -1, 11, -620, 620, 4);
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) for (const d of [-1, 1]) lane('z', sx * (GRID.x0 + GRID.dx * i) - d * 1.6, d, r.range(7, 9.5), -600, 21, i ? 1 : 2);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new V3(0, 1, 0), S = new V3(1, 1, 1), T = new V3(), put = (m, i, x, z, ry, y = 0.012) => m.setMatrixAt(i, M.compose(T.set(x, y, z), Q.setFromAxisAngle(UP, ry), S)), turn = (q) => (q.axis === 'x' ? (q.dir > 0 ? 0 : Math.PI) : q.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
  const all = [], sets = [];
  for (const k of kinds) {
    const { still, move } = list[k], n = still.length + move.length, t = TYPES[k], geo = carGeometry(t); geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([...still.flatMap((q) => [...q.paint, 0]), ...move.flatMap((q) => [...q.paint, 1])]), 4));
    { const p = geo.attributes.position, B = curve(t.belt), a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = p.getY(i) - B(clamp(p.getX(i), -t.L, t.L)); geo.setAttribute('aBelt', new THREE.BufferAttribute(a, 1)); } // height above the belt line
    const m = new THREE.InstancedMesh(geo, pbr({ name: `car-${k}`, rough: 0.55, defines: { INST: 1 }, vpars: 'attribute float aBelt; varying vec3 vL; varying float vBelt;', vertex: 'vL = position; vBelt = aBelt;', pars: `${LINES} varying vec3 vL; varying float vBelt;`, surface: SURFACE(t) }), n);
    m.name = `cars-${k}`; m.frustumCulled = false; m.layers.enable(SHADOW_LAYER); still.forEach((q, i) => put(m, i, q.x, q.z, q.ry)); group.add(m); sets.push({ m, move, first: still.length, shade: all.length + still.length }); all.push(...still, ...move);
  }
  /* the soft dark patch under every car, and the light its headlamps throw on the road */
  const flat = (x0, x1, w) => { const g = new Geo().setBake(0); g.face(new V3(x0, 0, w), new V3(x1, 0, w), new V3(x1, 0, -w), new V3(x0, 0, -w), { uv: [0, -1, 1, 1] }); return g.build(); };
  const shade = new THREE.InstancedMesh(flat(-2.75, 2.75, 1.32), pbr({ name: 'car-shade', transparent: true, depthWrite: false, polygonOffset: 3, rough: 1, surface: 'vec2 q = abs(vec2(vUv.x * 2. - 1., vUv.y)); alpha = .78 * smoothstep(1., .62, q.y) * smoothstep(1., .80, q.x);', lit: 'col = vec3(0.);' }), all.length); shade.frustumCulled = false; shade.renderOrder = 1; shade.name = 'car-shade';
  const moving = sets.flatMap((s) => s.move), beam = new THREE.InstancedMesh(flat(2.3, 17, 3.2), pbr({ name: 'car-beam', transparent: true, depthWrite: false, polygonOffset: 3, rough: 1, surface: 'float n = smoothstep(.35, .8, uNight); alpha = .34 * n * smoothstep(0., .12, vUv.x) * pow(1. - vUv.x, 1.6) * smoothstep(1., .15, abs(vUv.y) / (.35 + .65 * vUv.x));', lit: 'col = vec3(1.0, .90, .70) * .95;' }), Math.max(1, moving.length)); beam.frustumCulled = false; beam.renderOrder = 1; beam.name = 'car-beam';
  all.forEach((q, i) => put(shade, i, q.x || 0, q.z || 0, q.ry || 0, 0.02)); group.add(shade, beam);
  const drive = (dt) => {
    let b = 0; for (const { m, move, first, shade: s0 } of sets) { move.forEach((q, i) => { q.p += q.speed * q.dir * dt; if (q.p > q.to) q.p -= q.to - q.from; else if (q.p < q.from) q.p += q.to - q.from; const x = q.axis === 'x' ? q.p : q.at, z = q.axis === 'x' ? q.at : q.p, a = turn(q); put(m, first + i, x, z, a); put(shade, s0 + i, x, z, a, 0.02); put(beam, b++, x, z, a, 0.024); });
      if (move.length) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(first * 16, move.length * 16); m.instanceMatrix.needsUpdate = true; } }
    shade.instanceMatrix.needsUpdate = beam.instanceMatrix.needsUpdate = true; beam.visible = engine.evening > 0.6;
  };
  drive(0); engine.onUpdate((dt) => { if (group.visible) drive(dt); }); group.userData.count = { still: all.length - moving.length, moving: moving.length }; return group;
}
