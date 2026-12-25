import { Vector3 } from 'three';
import { rng, lerp, clamp } from '../engine/geo.js';
import { cushion, pillow, plate, meshed, roundRect } from './kit.js';
import { soft, warm } from './shell.js';

/* Small objects: plants, books, vases, lamps, pictures. Each function builds around the current origin of the kit. */

const UP = new Vector3(0, 1, 0);

/** a leaf blade: `dir` along the midrib, wide part at `belly` (0 … 1) */
function surface(p, dir, L, W, { bend = 0.35, fold = 0.22, belly = 0.6, roll = 0, wavy = 0.03, seed = 0 } = {}) {
  const d = dir.clone().normalize(), side = new Vector3().crossVectors(d, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize().applyAxisAngle(d, roll); const n = new Vector3().crossVectors(side, d);
  const k = Math.log(0.5) / Math.log(belly), w = (t) => W * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0.0001, 0.9999), k)), 0.62);
  return (a, t) => { const s = a * 2 - 1, y = w(t), f = Math.abs(s) * y * fold + wavy * L * Math.sin(t * 13 + seed + s) * s * s * 0.5; const o = L * (t - bend * 0.18 * t * t), dr = -bend * L * 0.55 * t * t; return [p.x + d.x * o + side.x * s * y + n.x * f, p.y + d.y * o + side.y * s * y + n.y * f + dr, p.z + d.z * o + side.z * s * y + n.z * f]; };
}
export function blade(g, p, dir, L, W, o = {}) { g.patch(o.nu || 4, o.nv || 7, surface(p, dir, L, W, o), { uv: (a, t) => [a, t] }); }

/**
 * A leaf that respects what stands around it. `ok(x, y, z)` says whether a point is free; a leaf that would run into something grows steeper,
 * arches less and, if that is not enough, stays shorter, so it goes over the rim of its pot and not through it. Returns false if there is no room at all.
 */
export function leafing(g, root, dir, stalk, L, W, o, ok, stem = null) {
  const d = dir.clone(), base = new Vector3(), q = { ...o }; let l = L;
  for (let n = 0; n < 40; n++) {
    base.copy(d).normalize().multiplyScalar(stalk).add(root); const f = surface(base, d, l, W * l / L, q); let free = true;
    for (let i = 1; i <= 26 && free; i++) for (const a of [0, 0.5, 1]) { const [x, y, z] = f(a, i / 26); if (!ok(x, y, z)) { free = false; break; } }
    if (free) { if (stem) stem(base); blade(g, base, d, l, W * l / L, q); return true; }
    d.y += 0.10 + n * 0.012; q.bend = (q.bend ?? 0.35) * 0.94; if (n > 7) l *= 0.965;
  }
  return false;
}
/** for `ok`: another pot of radius r and height h stands at (dx, dz) */
export const beside = (dx, dz, r, h) => (x, y, z) => y > h + 0.02 || Math.hypot(x - dx, z - dz) > r + 0.02;
/** free space around a plant: its pot, planes to stay behind (`keep`: [nx, nz, distance]), the glass and curtains of the flat, a largest reach */
function space(k, clear, { keep = [], reach = 0, ok = null } = {}) {
  const e = k.m.elements, air = k.air, X = (x, z) => e[0] * x + e[8] * z + e[12], Z = (x, z) => e[2] * x + e[10] * z + e[14], g = air ? air(e[12], e[14]) : 0, lim = g > 0 ? Math.min(0.38, g - 0.12) : 0.08;
  return (x, y, z) => { if (clear && !clear(x, y, z)) return false; if (reach && x * x + z * z > reach * reach) return false; for (const [nx, nz, d] of keep) if (nx * x + nz * z > d) return false; if (air && (g > 0 ? air(X(x, z), Z(x, z)) < lim : air(X(x, z), Z(x, z)) > -lim)) return false; return !ok || ok(x, y, z); };
}
const green = (g, r, k = 1) => { const v = r.range(0.78, 1.2) * k, y = r.range(-0.01, 0.02); g.color((0.050 + y) * v, 0.105 * v, 0.022 * v); };

export function pot(k, r, h, mat = 'stoneware', shape = 0) {
  const g = k.g(mat), P = shape === 0 ? [[0.72, 0], [0.80, 0.02], [0.96, 0.35], [1, 0.66], [0.97, 0.96], [0.955, 1], [0.90, 1.0], [0.885, 0.985], [0.88, 0.86]] : shape === 1 ? [[0.90, 0], [0.94, 0.012], [0.99, 0.5], [1, 0.985], [0.99, 1], [0.93, 1], [0.92, 0.985], [0.92, 0.86]] : [[0.55, 0], [0.62, 0.02], [0.92, 0.28], [1, 0.55], [0.96, 0.80], [0.84, 0.97], [0.83, 1], [0.77, 1], [0.765, 0.985], [0.80, 0.86]];
  g.color(1).lathe(P.map(([a, b]) => ({ r: a * r, y: b * h })), 36); const s = P[P.length - 1]; k.at(0, s[1] * h, 0, () => { const q = k.g('soil'); meshed(q, Array.from({ length: 24 }, (_, i) => [Math.cos(i / 24 * 6.283) * s[0] * r, Math.sin(i / 24 * 6.283) * s[0] * r]), 0, 0.08); });
  // the wall of the pot as a solid ring: leaves stay inside it or pass above and outside
  const top = P.findIndex((q) => q[1] === 1), at = (Q, b) => { for (let i = 1; i < Q.length; i++) { const [r0, b0] = Q[i - 1], [r1, b1] = Q[i]; if (b <= Math.max(b0, b1) && b >= Math.min(b0, b1) && b0 !== b1) return lerp(r0, r1, (b - b0) / (b1 - b0)); } return Q[Q.length - 1][0]; }, out = P.slice(0, top + 1), inn = P.slice(top), m = Math.min(0.014, r * 0.07);
  const clear = (x, y, z) => { if (y > h + m) return true; const b = clamp(y / h, 0, 1), q = Math.hypot(x, z); return q > at(out, b) * r + m || q < Math.min(at(inn, Math.max(b, s[1])), ...inn.map((v) => (v[1] >= b ? v[0] : 9))) * r - m; };
  return { y: s[1] * h, clear };
}

/** fiddle-leaf fig: two or three stems, large leathery leaves in a spiral */
export function fig(k, { h = 1.75, seed = 1, stems = 3, r0 = 0.21, ph = 0.36, leaves = 17, spread = 0.30, size = 0.34, mat = 'stoneware', shape = 0, fine = 10, ...near } = {}) {
  const r = rng(seed), { y: y0, clear } = pot(k, r0, ph, mat, shape), ok = space(k, clear, near), w = k.g('bark'), g = k.g('leaf');
  for (let s = 0; s < stems; s++) {
    const a = s / stems * 6.283 + r(), H = (h - y0) * lerp(1, 0.66, s / stems) * r.range(0.95, 1.05), lean0 = spread * r.range(0.35, 1); let lean = lean0; const pt = (t) => new Vector3(Math.cos(a) * (0.03 + lean * t * t), y0 + H * 0.86 * t, Math.sin(a) * (0.03 + lean * t * t));
    for (let n = 0; n < 12; n++) { const q = pt(1), f = 1 + 0.10 / (Math.hypot(q.x, q.z) + 1e-6); if (ok(q.x * f, q.y, q.z * f)) break; lean *= 0.8; } // the stem itself leans away from a wall
    w.tube(Array.from({ length: 8 }, (_, i) => pt(i / 7)), (t) => 0.013 * (1 - t * 0.6), 7, { caps: false });
    for (let i = 0; i < leaves; i++) { const t = 0.30 + 0.72 * (i + 0.5) / leaves, p = pt(Math.min(1, t)), f = i * 2.39996 + a, up = lerp(0.15, 1.5, Math.pow(t, 2.2)) + r.norm() * 0.15, d = new Vector3(Math.cos(f), up, Math.sin(f)), L = size * r.range(0.72, 1.12) * lerp(1.05, 0.72, t); green(g, r, lerp(0.85, 1.25, t)); leafing(g, p, d, 0.045, L, L * 0.62, { belly: 0.62, bend: r.range(0.35, 0.8), fold: 0.26, roll: r.norm() * 0.5, seed: i, wavy: 0.05, nv: size > 0.2 ? fine : 4 }, ok, (q) => w.tube([p, q], 0.0035, 4, { caps: false })); }
  }
}
/** low rosette with many narrow leaves */
export function bush(k, { h = 0.62, seed = 1, r0 = 0.17, ph = 0.28, leaves = 46, mat = 'stoneware', shape = 2, W = 0.075, potted = true, spread = 1, ...near } = {}) {
  const r = rng(seed), { y: y0, clear } = potted ? pot(k, r0, ph, mat, shape) : { y: 0 }, ok = space(k, clear, near), g = k.g('leaf');
  for (let i = 0; i < leaves; i++) { const t = i / leaves, f = i * 2.39996, up = lerp(0.35, 2.6, t * t) + r.norm() * 0.15, d = new Vector3(Math.cos(f) * spread, up, Math.sin(f) * spread), L = (h - y0) * r.range(0.8, 1.15) * lerp(0.9, 1.0, t); green(g, r, lerp(0.8, 1.3, t)); leafing(g, new Vector3(Math.cos(f) * 0.03, y0 - 0.02, Math.sin(f) * 0.03), d, 0, L, W * r.range(0.8, 1.2), { belly: 0.42, bend: r.range(0.4, 1.0) * (1.1 - t), fold: 0.45, nu: 4, nv: 8, wavy: 0.01 }, ok); }
}
/** branches in a vase: thin twigs with small leaves; `back` is the distance to the wall behind (−z), the bunch is flattened towards it */
export function branches(k, { y = 0.2, h = 0.9, n = 7, seed = 1, leaves = 15, size = 0.075, tone = 1, spread = 0.42, back = 0 } = {}) {
  const r = rng(seed), w = k.g('bark'), g = k.g('leaf');
  for (let s = 0; s < n; s++) { const a = s / n * 6.283 + r() * 0.8, H = h * r.range(0.65, 1), sp = spread * r.range(0.4, 1), flat = (z) => (back && z < 0 ? z * Math.min(1, (back - size * 1.25) / spread) : z), pt = (t) => new Vector3(Math.cos(a + t * 0.4) * sp * Math.pow(t, 1.4), y + H * t - 0.10 * sp * t * t * t, flat(Math.sin(a + t * 0.4) * sp * Math.pow(t, 1.4))); w.tube(Array.from({ length: 7 }, (_, i) => pt(i / 6)), (t) => 0.0034 * (1 - t * 0.6), 5, { caps: false });
    for (let i = 0; i < leaves; i++) { const t = 0.32 + 0.68 * (i + 0.5) / leaves, p = pt(t), f = i * 2.4 + a, d = new Vector3(Math.cos(f), r.range(0.1, 0.9), Math.sin(f)); g.color(0.085 * tone * r.range(0.7, 1.2), 0.115 * tone * r.range(0.8, 1.15), 0.040 * tone); blade(g, p, d, size * r.range(0.7, 1.2), size * 0.52, { belly: 0.45, bend: 0.5, nu: 2, nv: 4, wavy: 0 }); } }
}

export function book(k, w, d, h, col, ry = 0) { k.at(0, 0, 0, () => { const c = k.g('cloth'); c.color(...col); c.box(-w / 2, 0, -d / 2, w / 2, 0.003, d / 2, { bevel: 0.0012, bseg: 1, seg: 0.12 }).box(-w / 2, h - 0.003, -d / 2, w / 2, h, d / 2, { bevel: 0.0012, bseg: 1, seg: 0.12 }).box(-w / 2, 0.003, -d / 2, -w / 2 + 0.004, h - 0.003, d / 2, { bevel: 0.001, bseg: 1 }); k.g('paper').box(-w / 2 + 0.004, 0.003, -d / 2 + 0.005, w / 2 - 0.005, h - 0.003, d / 2 - 0.005, { skip: 'yYx' }); }, ry); }
export const INKS = [[0.42, 0.37, 0.30], [0.055, 0.05, 0.047], [0.30, 0.15, 0.075], [0.62, 0.58, 0.52], [0.12, 0.135, 0.12], [0.20, 0.17, 0.14]];
export function bookStack(k, n, seed = 1, w = 0.27, d = 0.20) { const r = rng(seed); let y = 0; for (let i = 0; i < n; i++) { const h = r.range(0.018, 0.038), s = 1 - i * 0.06; k.at(r.norm() * 0.012, y, r.norm() * 0.012, () => book(k, w * s * r.range(0.93, 1), d * s * r.range(0.93, 1), h, INKS[(seed + i * 2) % INKS.length]), r.norm() * 0.16); y += h; } return y; }
/** a row of upright books */
export function bookRow(k, L, seed = 1) { const r = rng(seed); let x = 0; const g = k.g('cloth'), p = k.g('paper'); while (x < L) { const t = r.range(0.014, 0.040), h = r.range(0.19, 0.29), d = r.range(0.15, 0.21); g.color(...r.pick(INKS).map((v) => v * r.range(0.8, 1.15))).box(x, 0, -d / 2, x + t, h, d / 2, { bevel: 0.0015, bseg: 1, seg: 0.12 }); p.box(x + 0.002, h, -d / 2 + 0.004, x + t - 0.002, h + 0.0006, d / 2 - 0.004); x += t + 0.0008; } }

const VASES = {
  jar: [[0.50, 0], [0.56, 0.01], [0.84, 0.20], [1, 0.46], [0.93, 0.68], [0.66, 0.86], [0.42, 0.915], [0.40, 0.94], [0.46, 0.985], [0.48, 1], [0.44, 1], [0.38, 0.95], [0.36, 0.90]],
  tall: [[0.60, 0], [0.66, 0.008], [0.86, 0.22], [1, 0.48], [0.90, 0.72], [0.58, 0.92], [0.56, 0.97], [0.62, 1], [0.56, 1], [0.50, 0.95], [0.50, 0.90]],
  drop: [[0.62, 0], [0.72, 0.01], [0.98, 0.22], [0.94, 0.42], [0.60, 0.66], [0.30, 0.84], [0.25, 0.97], [0.30, 1], [0.24, 1], [0.20, 0.96], [0.20, 0.88]],
  bowl: [[0.36, 0], [0.40, 0.03], [0.44, 0.08], [0.78, 0.40], [0.98, 0.92], [1, 0.99], [0.98, 1], [0.955, 0.985], [0.74, 0.46], [0.40, 0.18], [0.0001, 0.13]],
  dish: [[0.60, 0], [0.64, 0.05], [0.96, 0.75], [1, 0.95], [0.98, 1], [0.94, 0.93], [0.62, 0.32], [0.0001, 0.27]],
};
export function vase(k, kind, r, h, mat = 'stoneware', col = [1, 1, 1], seg = 40) { const P = VASES[kind], out = []; P.forEach((p, i) => { if (i) { const q = P[i - 1], n = Math.max(1, Math.round(Math.hypot((p[0] - q[0]) * r, (p[1] - q[1]) * h) / 0.035)); for (let j = 1; j < n; j++) out.push([lerp(q[0], p[0], j / n), lerp(q[1], p[1], j / n)]); } out.push(p); }); k.g(mat).color(...col).lathe(out.map(([a, b]) => ({ r: a * r, y: b * h })), seg); }

/** table lamp: ceramic foot, linen drum */
export function tableLamp(k, { h = 0.56, r = 0.17, mat = 'stoneware', power = 15 } = {}) {
  vase(k, 'jar', r * 0.62, h * 0.48, mat); k.g('brass').cylinder(0.006, h * 0.45, h * 0.66, 10); shade(k, h * 0.56, h, r * 0.86, r, power);
}
function shade(k, y0, y1, r0, r1, power) { const g = k.g('shade'), n = 6; g.color(1); const base = g.count; g.lathe(Array.from({ length: n + 1 }, (_, i) => ({ r: lerp(r1, r0, i / n), y: lerp(y0, y1, i / n) })), 36); const H = y1 - y0; for (let i = base; i < g.count; i++) g.t.a[i * 2 + 1] = g.t.a[i * 2 + 1] / Math.hypot(H, r1 - r0); k.ballLight([0, (y0 + y1) / 2, 0], Math.min(r0, H / 2) * 0.96, soft(power)); }
export function floorLamp(k, { h = 1.52, r = 0.21, power = 13 } = {}) { const g = k.g('black'); g.lathe([{ r: 0.001, y: 0.022, hard: true }, { r: 0.135, y: 0.022 }, { r: 0.14, y: 0.016 }, { r: 0.14, y: 0 }].reverse(), 36); k.g('brass').cylinder(0.009, 0.02, h - 0.10, 12); shade(k, h - 0.27, h, r * 0.86, r, power); k.block(0, 0, 0.3, 0.3); }

/** framed picture on a wall; faces +z of the current transform */
export function art(k, id, w, h, { frame = 'black', t = 0.035, f = 0.018 } = {}) {
  const g = k.g(frame === 'oak' ? 'oak' : frame === 'walnut' ? 'walnut' : 'black'), o = { bevel: 0.002, bseg: 1, seg: 0.3 }; g.box(-w / 2 - f, -h / 2 - f, 0, -w / 2, h / 2 + f, t, o).box(w / 2, -h / 2 - f, 0, w / 2 + f, h / 2 + f, t, o).box(-w / 2, h / 2, 0, w / 2, h / 2 + f, t, { ...o, grain: 'x' }).box(-w / 2, -h / 2 - f, 0, w / 2, -h / 2, t, { ...o, grain: 'x' });
  k.g(`art${id}`).face(new Vector3(-w / 2, -h / 2, t - 0.010), new Vector3(w / 2, -h / 2, t - 0.010), new Vector3(w / 2, h / 2, t - 0.010), new Vector3(-w / 2, h / 2, t - 0.010), { uv: [0, 0, 1, 1], seg: 0.16 });
}

export function rug(k, mat, w, d, { r = 0.02, t = 0.014 } = {}) { const g = k.g(mat), pts = roundRect(-w / 2, -d / 2, w / 2, d / 2, r, 2); const nx = Math.round(w / 0.09), nz = Math.round(d / 0.09); g.color(1).patch(nx, nz, (u, v) => [(u - 0.5) * w, t + 0.0022 * Math.sin(u * w * 5.1 + v * 3) * Math.sin(v * d * 4.3), (0.5 - v) * d], { uv: (u, v, p) => [p[0], p[2]] }); plate(g, pts, 0, t - 0.0045, { r: 0.004, n: 2 }); }

export { cushion, pillow, plate, roundRect, warm, soft, shade };
