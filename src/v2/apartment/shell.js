import { Vector3 } from 'three';
import { rng, lerp } from '../engine/geo.js';
import { BAYS } from '../world/plan.js';
import { windows } from '../world/windows.js';
import { drape, planPath } from './kit.js';
import { BATH_Z, DIV, PART, SLIDER } from './plan.meta.js';

/*
 * Walls, floors, ceilings, joinery and the inner side of the façade. Storey coordinates: y = 0 is the finished floor,
 * +z looks at the river. From inside, looking out, +x is on the left.
 */
export { BATH_Z, DIV, PART, SLIDER };
export const H = 3.06, LOW = 2.80;                       // ceiling in the trays, underside of the lowered frames
export const COLUMNS = [[-7.55, 9.05], [7.55, 9.05]];
const WARM = [1.0, 0.53, 0.19], SOFT = [1.0, 0.68, 0.38];
const CLEAR = [1.0, 0.77, 0.52];                       // working light
export const warm = (k, c = WARM) => c.map((v) => v * k), soft = (k) => warm(k, SOFT), clear = (k) => warm(k, CLEAR);

/** corner of the glass line, inset by i metres; side −1 left (living), +1 right (bedroom); from the side wall to the front */
export const corner = (side, i, n = 14) => Array.from({ length: n + 1 }, (_, k) => { const a = k / n * Math.PI / 2; return [side * (6.4 + Math.cos(a) * (3.6 - i)), 7.9 + Math.sin(a) * (3.6 - i)]; });

/** polygon with a fillet at every vertex: [x, z, r] */
export function fillet(pts, n = 8) {
  const out = [], m = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i - 1 + m) % m], b = pts[(i + 1) % m], r = p[2] || 0; if (!r) { out.push([p[0], p[1]]); return; }
    const u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v); u[0] /= lu; u[1] /= lu; v[0] /= lv; v[1] /= lv;
    const half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2, d = Math.min(r / Math.tan(half), lu * 0.499, lv * 0.499), P = [p[0] + u[0] * d, p[1] + u[1] * d], Q = [p[0] + v[0] * d, p[1] + v[1] * d];
    for (let k = 0; k <= n; k++) { const t = k / n, w = 1 / (1 + 0.0) , s = [(1 - t) ** 2, 2 * t * (1 - t) * Math.sin(half) * w, t * t], q = s[0] + s[1] + s[2]; out.push([(s[0] * P[0] + s[1] * p[0] + s[2] * Q[0]) / q, (s[0] * P[1] + s[1] * p[1] + s[2] * Q[1]) / q]); }
  });
  return out;
}

/** wall with door openings: [{ a, b, h }] measured along the wall */
export function wall(k, mat, x0, z0, x1, z1, y0, y1, holes = [], o = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), at = (s) => [lerp(x0, x1, s / L), lerp(z0, z1, s / L)]; let s = 0;
  const seg = (a, b, lo, hi) => { if (b - a > 0.004 && hi - lo > 0.004) k.upright(mat, ...at(a), ...at(b), lo, hi, { s0: a, ...o }); };
  for (const h of holes) { seg(s, h.a, y0, y1); seg(h.a, h.b, h.h, y1); s = h.b; } seg(s, L, y0, y1);
}

/** veneered panels with hairline gaps, standing `t` proud of the wall. dir: outward normal ('x','X','z','Z') */
export function panels(k, dir, at, from, to, cols, rows, { t = 0.022, gap = 0.004, mat = 'panel', seed = 1 } = {}) {
  const r = rng(seed), W = to - from; let a = from; const sum = cols.reduce((p, q) => p + q, 0), low = dir === dir.toLowerCase();
  for (const c of cols) {
    const b = a + W * c / sum;
    for (let j = 0; j + 1 < rows.length; j++) {
      const g = k.g(mat); g.color(1, 1, 1, r()); const p = [a + gap / 2, b - gap / 2, rows[j] + gap / 2, rows[j + 1] - gap / 2], d0 = low ? at - t : at, d1 = low ? at : at + t, o = { bevel: 0.0025, seg: 0.24, bseg: 1, skip: { x: 'X', X: 'x', z: 'Z', Z: 'z' }[dir] };
      const from = g.count, ax = dir === 'x' || dir === 'X' ? 2 : 0; if (ax) g.box(d0, p[2], p[0], d1, p[3], p[1], o); else g.box(p[0], p[2], d0, p[1], p[3], d1, o);
      for (let i = from; i < g.count; i++) { const P = g.p.a; g.t1.a[i * 2] = (P[i * 3 + ax] * 2 - p[0] - p[1]) / (p[1] - p[0]); g.t1.a[i * 2 + 1] = (P[i * 3 + 1] * 2 - p[2] - p[3]) / (p[3] - p[2]); } // −1 … 1 across the front, for the joint in the shader
    }
    a = b;
  }
  const b0 = rows[0], b1 = rows[rows.length - 1], o = { skip: 'xXyYzZ'.replace(dir, '') }, f = k.g('gap'); if (dir === 'x' || dir === 'X') f.box(at - (low ? 0.001 : 0), b0, from, at + (low ? 0 : 0.001), b1, to, o); else f.box(from, b0, at - (low ? 0.001 : 0), to, b1, at + (low ? 0 : 0.001), o); // dark felt behind them
}

/** light switch: bronze plate with rockers, on a wall that faces +z before turning */
export const rocker = (k, x, y, z, ry = 0, n = 1) => k.at(x, y, z, () => { const g = k.g('brass'), w = 0.041 * n; g.box(-w, -0.041, 0, w, 0.041, 0.006, { bevel: 0.0015, bseg: 1, skip: 'z' }); for (let i = 0; i < n; i++) { const c = (i - (n - 1) / 2) * 0.082; g.box(c - 0.029, -0.029, 0.006, c + 0.029, 0.029, 0.0092, { bevel: 0.0012, bseg: 1, skip: 'z' }); } }, ry);

export const gapLine = (k, x0, z0, x1, z1) => { const g = k.g('gap'), t = 0.004; g.box(Math.min(x0, x1) - (x0 === x1 ? t : 0), 0.001, Math.min(z0, z1) - (z0 === z1 ? t : 0), Math.max(x0, x1) + (x0 === x1 ? t : 0), 0.016, Math.max(z0, z1) + (z0 === z1 ? t : 0)); };

export function downlight(k, x, z, y = LOW, power = 26, { r = 0.034, dir = [0, -1, 0], tone = soft } = {}) {
  k.at(x, y, z, () => { k.g('black').lathe([{ r: 0.052, y: 0.0005 }, { r: 0.050, y: -0.004 }, { r: 0.040, y: -0.004 }, { r: 0.036, y: 0.0 }, { r: 0.034, y: 0.018 }], 18); const g = k.g('glow'); g.color(1, 1, 1, 1).disc(0.0335, -0.0012, 16, -1); });
  k.spotLight([x, y - 0.008, z], dir, r, tone(power));
}

/** lowered ceiling frame with a light trough: outline outside, opening inside, LED line lying on top of the frame and washing the ceiling above */
export function cove(k, outer, inner, mat, { y = LOW, top = H, lip = 0.075, set = 0.10, power = 34, only = null } = {}) {
  k.flat(mat, outer, y, { up: false, holes: [inner], cell: 0.045 });
  const P = planPath(inner), g = k.g(mat === 'band' ? 'walnut' : 'paint'); if (mat !== 'band') g.color(0.80, 0.765, 0.71);
  const fine = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.round(l / 0.16)); for (let j = 0; j < n; j++) { const t = j / n; fine.push({ x: lerp(p.x, q.x, t), z: lerp(p.z, q.z, t), nx: j ? -(q.z - p.z) / l : p.nx, nz: j ? (q.x - p.x) / l : p.nz, s: p.s + l * t }); } }); fine.total = P.total;
  // edge of the frame seen from the room, rounded over the top, then the trough behind it (normals point into the opening = −outward)
  const t = k.g('paint'); t.color(0.80, 0.765, 0.71); t.sweep(fine, [{ o: 0.30, y: top, n: [-1, 0] }, { o: 0.30, y: (top + y + lip) / 2, n: [-1, 0] }, { o: 0.30, y: y + lip - 0.012, n: [-1, 0] }], { closed: true }); t.sweep(fine, [{ o: 0.30, y: y + lip - 0.012, n: [0, 1] }, { o: 0.06, y: y + lip - 0.001, n: [0, 1] }], { closed: true });   // trough: white, it carries the glow
  if (mat !== 'band') g.color(0.80, 0.765, 0.71); g.sweep(fine, [{ o: 0.06, y: y + lip - 0.001, n: [0, 1] }, { o: 0.012, y: y + lip, n: [0, 1] }, { o: 0.004, y: y + lip - 0.004, n: [-0.7, 0.7] }, { o: 0, y: y + lip - 0.012, n: [-1, 0] }, { o: 0, y: y + 0.006, n: [-1, 0] }, { o: 0.005, y, n: [-0.7, -0.7] }], { closed: true });
  // lamp: short rectangles along the opening, facing the ceiling and slightly into the room
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q.x - p.x, q.z - p.z); if (l < 0.02 || (only && !only((p.x + q.x) / 2, (p.z + q.z) / 2))) return; const n = Math.max(1, Math.round(l / 1.3)), nx = -(q.z - p.z) / l, nz = (q.x - p.x) / l;
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, c = [lerp(p.x, q.x, t) + nx * set, y + lip + 0.012, lerp(p.z, q.z, t) + nz * set], u = [(p.x - q.x) / n / 2, 0, (p.z - q.z) / n / 2], v = [nx * 0.010, 0.006, nz * 0.010]; k.rectLight(c, u, v, warm(power)); } });   // faces the ceiling, tilted into the room
}

/** `simple`: the classic residences, plain plaster walls, one light trough instead of four */
export function buildShell(k, { simple = false } = {}) {
  const L = corner(-1, 0.03), R = corner(1, 0.03).reverse();

  /* ------------ floors ------------ */
  k.in('living', () => k.flat('floor', [[-9.97, 0], ...L, [4.5, 11.47], [4.5, 0]], 0));
  k.in('bedroom', () => { k.flat('oakfloor', [[4.5, 4.47], [4.5, 11.47], ...R, [9.97, 4.47]], 0); k.g('brass').box(4.488, 0, 5.7, 4.512, 0.003, 6.75, { skip: 'y' }); });
  k.in('bath', () => { k.flat('marblefloor', [[4.6, 0], [4.6, 4.47], [9.97, 4.47], [9.97, 0]], 0); k.g('brass').box(5.2, 0, 4.458, 6.1, 0.003, 4.482, { skip: 'y' }); });

  /* ------------ outer back wall ------------ */
  k.in('living', () => {
    wall(k, 'plaster', -9.97, 0, -0.97, 0, 0, LOW, [{ a: 6.92, b: 8.02, h: 2.46 }]);
    k.upright('plaster', -9.90, 0.32, -9.90, 0, 0, LOW); k.g('paint').color(0.72, 0.685, 0.632).box(-9.97, 0, 0.30, -9.90, LOW, 0.32);
    gapLine(k, -9.9, 0, -3.05, 0); gapLine(k, -1.95, 0, -0.97, 0);
    // entrance: walnut pivot door in a deep black frame
    const f = k.g('black'); f.box(-3.05, 0, -0.12, -3.02, 2.46, 0.006, { bevel: 0.002, bseg: 1 }).box(-1.98, 0, -0.12, -1.95, 2.46, 0.006, { bevel: 0.002, bseg: 1 }).box(-3.02, 2.43, -0.12, -1.98, 2.46, 0.006, { bevel: 0.002, bseg: 1 });
    f.box(-3.02, -0.01, -0.12, -1.98, 0.003, 0.004, { skip: 'y' }).box(-3.02, 0.003, -0.12, -1.98, 2.43, -0.10, { skip: 'zxXyY' }); // threshold and the dark of the hall
    k.g('walnut').color(1, 1, 1, 0.37).box(-3.015, 0.006, -0.075, -1.985, 2.427, -0.02, { bevel: 0.002, seg: 0.24, bseg: 1 });
    k.at(-2.11, 1.05, 0.03, () => k.g('brass').tube([[0, -0.55, 0], [0, 0.55, 0]], 0.0115, 12).tube([[0, -0.42, 0], [0, -0.42, -0.05]], 0.008, 8).tube([[0, 0.42, 0], [0, 0.42, -0.05]], 0.008, 8));
  });
  k.in('living', () => rocker(k, -1.80, 1.08, 0, 0, 2));
  k.in('kitchen', () => { wall(k, 'plaster', -0.97, 0, 4.4, 0, 0, LOW); gapLine(k, -0.97, 0, -0.30, 0); });

  /* ------------ wall between living and dining ------------ */
  if (simple) k.in('living', () => { const { x0, x1, z0, z1 } = DIV; k.upright('plaster', x0, z0, x0, z1, 0, LOW); k.upright('plaster', x1, z0, x0, z0, 0, LOW, { s0: 5 }); k.upright('plaster', x0, z1, x1, z1, 0, LOW, { s0: 7 }); gapLine(k, x0, z0, x0, z1); gapLine(k, x0, z1, x1, z1); k.block((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0); });
  else k.in('living', () => {
    const { x0, x1, z0, z1 } = DIV, slab = 5.05, n0 = 6.42, n1 = 7.36;
    k.upright('slab', x0 - 0.07, z0 - 0.03, x0 - 0.07, slab, 0.012, LOW, { cell: 0.03 });                                       // rough limestone, a hand proud of the panels
    k.upright('slab', x1 + 0.0, z0 - 0.03, x0 - 0.07, z0 - 0.03, 0.012, LOW, { s0: 5 }); k.upright('slab', x0 - 0.07, slab, x0, slab, 0.012, LOW, { s0: 7 });
    panels(k, 'x', x0, slab, n0, [1], [0.012, 0.56, 2.36, LOW], { seed: 3 });
    panels(k, 'x', x0, n0, n1, [1], [2.36, LOW], { seed: 4 }); panels(k, 'x', x0, n1, z1, [1], [0.012, 0.56, 2.36, LOW], { seed: 5 });
    panels(k, 'Z', z1, x0 - 0.022, x1 + 0.0, [1], [0.012, 0.56, 2.36, LOW], { seed: 6 });
    // niche: black-brown back, one shelf, a thin bar of light
    const b = k.g('walnut'), D = 0.36; b.color(0.30, 0.27, 0.25, 0.8); b.face(...quad(x0 + D, 0.0, n0, x0 + D, 2.36, n1, 'x'), { seg: 0.2 }); b.face(...quad(x0 + D, 0, n0, x0 - 0.02, 2.36, n0, 'Z'), { seg: 0.18 }); b.face(...quad(x0 - 0.02, 0, n1, x0 + D, 2.36, n1, 'z'), { seg: 0.18 });
    b.box(x0 - 0.018, 0.40, n0 + 0.002, x0 + D, 0.46, n1 - 0.002, { bevel: 0.002, seg: 0.14, bseg: 1 }); b.box(x0 - 0.018, 2.33, n0, x0 + D, 2.36, n1, { seg: 0.18 }); b.color(1, 1, 1, 0.2).box(x0 - 0.02, 0.012, n0 + 0.004, x0 - 0.0, 0.392, n1 - 0.004, { bevel: 0.002, seg: 0.16, bseg: 1 });
    k.g('glow').color(1, 1, 1, 0.9).box(x0 + 0.045, 0.47, n1 - 0.030, x0 + 0.057, 2.32, n1 - 0.018); k.g('black').box(x0 + 0.038, 0.46, n1 - 0.018, x0 + 0.064, 2.33, n1 - 0.002);
    k.rectLight([x0 + 0.051, 1.4, n1 - 0.034], [0, 0.90, 0], [0.012, 0, 0], soft(16));
    gapLine(k, x0 - 0.07, z0 - 0.03, x0 - 0.07, slab); gapLine(k, x0 - 0.022, slab, x0 - 0.022, z1); gapLine(k, x0, z1 + 0.022, x1, z1 + 0.022);
    k.block((x0 + x1) / 2 - 0.02, (z0 + z1) / 2, x1 - x0 + 0.12, z1 - z0);
  });
  k.in('dining', () => { k.upright('plaster', DIV.x1, DIV.z1, DIV.x1, DIV.z0, 0, LOW); gapLine(k, DIV.x1, DIV.z0, DIV.x1, DIV.z1); });

  /* ------------ partition to the bedroom, bathroom walls ------------ */
  const door = { z0: 5.70, z1: 6.75, h: 2.46 }, bd = { x0: 5.20, x1: 6.10, h: 2.40 };
  k.in('kitchen', () => { k.upright('plaster', PART.x0, 0, PART.x0, 5.0, 0, LOW); gapLine(k, PART.x0, 0.7, PART.x0, 5.0); });
  k.in('dining', () => { wall(k, 'plaster', PART.x0, 5.0, PART.x0, 11.42, 0, LOW, [{ a: door.z0 - 5, b: door.z1 - 5, h: door.h }]); gapLine(k, PART.x0, 6.79, PART.x0, 11.4); });
  k.in('bedroom', () => { wall(k, 'plaster', PART.x1, 11.42, PART.x1, 4.55, 0, LOW + 0.0, [{ a: 11.42 - door.z1, b: 11.42 - door.z0, h: door.h }]); gapLine(k, PART.x1, 6.79, PART.x1, 11.4);
    wall(k, 'plaster', PART.x1, 4.55, 9.97, 4.55, 0, LOW, [{ a: bd.x0 - PART.x1, b: bd.x1 - PART.x1, h: bd.h }]);
    // walnut portals
    rocker(k, PART.x0, 1.08, 5.50, -Math.PI / 2, 2); rocker(k, PART.x1, 1.08, 5.50, Math.PI / 2, 2); rocker(k, 5.04, 1.08, 4.55);
    const g = k.g('walnut'); g.color(1, 1, 1, 0.6); portalX(g, PART.x0 - 0.012, PART.x1 + 0.012, door.z0, door.z1, door.h); g.color(1, 1, 1, 0.15); portalZ(g, 4.388, 4.562, bd.x0, bd.x1, bd.h); });
  k.in('bath', () => {
    wall(k, 'marblewall', 9.97, BATH_Z, PART.x1, BATH_Z, 0, 2.72, [{ a: 9.97 - bd.x1, b: 9.97 - bd.x0, h: bd.h }]); k.upright('marblewall', PART.x1, BATH_Z, PART.x1, 0, 0, 2.72, { s0: 4 }); k.upright('marblewall', PART.x1, 0, 9.97, 0, 0, 2.72, { s0: 9 });
    k.upright('marblewall', 9.88, 0, 9.88, 2.46, 0, 2.72, { s0: 14 }); k.g('marble').box(9.88, 0, 2.46, 9.97, 2.72, 2.50, { seg: 0.3 });
  });
  k.block(4.5, 2.85, 0.24, 5.7); k.block(4.5, 9.1, 0.24, 4.7); k.block(4.9, 4.47, 0.6, 0.2); k.block(8.05, 4.47, 3.9, 0.2);

  /* ------------ ceilings ------------ */
  k.in('living', () => {
    const outer = [[-9.97, 0], ...corner(-1, 0.03), [-0.97, 11.47], [-0.97, 0]];
    const inner = fillet([[-9.05, 0.95, 0.45], [-9.05, 10.45, 2.9], [-2.15, 10.45, 0.62], [-2.15, 0.95, 0.45]], 9);
    cove(k, outer, inner, simple ? 'ceiling' : 'band', { power: simple ? 40 : 64 });
    k.flat('ceiling', fillet([[-9.45, 0.55], [-9.45, 10.85, 2.9], [-1.75, 10.85], [-1.75, 0.55]], 9), H, { up: false, cell: 0.05 });
    if (!simple) { // the free-standing walnut fin from the film: a second, shorter light line near the corner
    const fin = k.g('walnut'); fin.color(1, 1, 1, 0.9).box(-7.92, LOW + 0.02, 5.2, -7.78, LOW + 0.12, 8.6, { bevel: 0.004, seg: 0.3, bseg: 1, grain: 'z' });
    k.rectLight([-7.85, LOW + 0.135, 6.9], [0, 0, 1.6], [0.03, 0, 0], warm(24)); }
    for (const [x, z] of [[-3.0, 0.5], [-1.65, 1.5], [-1.65, 2.6], [-5.2, 0.5], [-7.4, 0.5]]) downlight(k, x, z, LOW, simple ? 52 : 30, simple ? { tone: clear } : {});
  });
  if (simple) k.in('dining', () => { k.flat('ceiling', [[-0.97, 5.0], [-0.97, 11.47], [4.4, 11.47], [4.4, 5.0]], LOW, { up: false, cell: 0.045 }); for (const [x, z] of [[0.2, 6.3], [3.3, 6.3], [0.2, 10.0], [3.3, 10.0], [1.75, 11.0]]) downlight(k, x, z, LOW, 120, { tone: clear }); });
  else k.in('dining', () => {
    const inner = fillet([[-0.25, 5.75, 0.35], [-0.25, 10.4, 0.35], [3.70, 10.4, 0.35], [3.70, 5.75, 0.35]], 7);
    cove(k, [[-0.97, 5.0], [-0.97, 11.47], [4.4, 11.47], [4.4, 5.0]], inner, 'ceiling', { power: 42 });
    k.flat('ceiling', [[-0.62, 5.38], [-0.62, 10.77], [4.07, 10.77], [4.07, 5.38]], H, { up: false, cell: 0.05 });
    for (const z of [6.2, 7.0, 7.8]) downlight(k, -0.62, z, LOW, 26); downlight(k, 4.05, 8.6, LOW, 22); downlight(k, 4.05, 10.2, LOW, 18);
  });
  k.in('kitchen', () => { k.flat('ceiling', [[-0.97, 0], [-0.97, 5.0], [4.4, 5.0], [4.4, 0]], LOW, { up: false, cell: 0.045 });
    if (simple) for (const x of [0.6, 1.85, 3.1]) downlight(k, x, 2.2, LOW, 90, { tone: clear });
    for (const x of [-0.2, 1.0, 2.6, 3.8]) downlight(k, x, 1.15, LOW, 96, { dir: [0, -0.86, -0.51], tone: clear }); downlight(k, -0.2, 4.2, LOW, 52, { tone: clear }); downlight(k, 3.8, 4.2, LOW, 52, { tone: clear }); downlight(k, 1.8, 4.35, LOW, 46, { tone: clear }); });
  if (simple) k.in('bedroom', () => { k.flat('ceiling', [[4.6, 4.55], [4.6, 11.47], ...R, [9.97, 4.55]], LOW, { up: false, cell: 0.045 }); for (const [x, z] of [[5.4, 5.6], [9.0, 7.4], [5.4, 8.6], [7.4, 10.4]]) downlight(k, x, z, LOW, 48, { tone: clear }); });
  else k.in('bedroom', () => {
    const inner = fillet([[5.30, 5.25, 0.35], [5.30, 10.55, 0.35], [8.95, 10.55, 2.4], [8.95, 5.25, 0.35]], 9);
    cove(k, [[4.6, 4.55], [4.6, 11.47], ...R, [9.97, 4.55]], inner, 'ceiling', { power: 38 });
    k.flat('ceiling', fillet([[4.93, 4.88], [4.93, 10.92], [9.32, 10.92, 2.4], [9.32, 4.88]], 9), H, { up: false, cell: 0.05 });
    downlight(k, 4.95, 7.7, LOW, 18); downlight(k, 4.95, 9.4, LOW, 18); downlight(k, 5.65, 4.9, LOW, 16);
  });
  k.in('bath', () => { k.flat('ceiling', [[4.6, 0], [4.6, 4.4], [9.97, 4.4], [9.97, 0]], 2.72, { up: false, cell: 0.05 }); for (const [x, z, p] of [[5.65, 3.4, 22], [7.2, 1.3, 26], [8.9, 1.2, 24], [8.9, 3.0, 26], [5.2, 0.8, 26]]) downlight(k, x, z, 2.72, p); });

  /* ------------ columns ------------ */
  COLUMNS.forEach(([x, z], i) => k.in(i ? 'bedroom' : 'living', () => { k.at(x, 0, z, () => k.g('concrete').lathe(Array.from({ length: 29 }, (_, j) => ({ r: 0.35 - (j % 14 === 0 && j && j < 28 ? 0.003 : 0), y: j * LOW / 28 })), 40)); if (simple) k.at(x, 0, z, () => k.g('gap').cylinder(0.362, LOW - 0.014, LOW, 40).cylinder(0.362, 0, 0.012, 40)); k.block(x, z, 0.62, 0.62); }));

  /* ------------ curtains ------------ */
  const y0 = 0.018, y1 = LOW - 0.004;
  const arc = (side, i, a0, a1, n = 12) => Array.from({ length: n + 1 }, (_, j) => { const a = lerp(a0, a1, j / n) * Math.PI / 180; return [side * (6.4 + Math.cos(a) * (3.6 - i)), 7.9 + Math.sin(a) * (3.6 - i)]; });
  k.in('living', () => { drape(k.g('sheer'), [[-0.98, 11.17], [-1.98, 11.17]], y0, y1, { seed: 2 }); drape(k.g('sheer'), arc(-1, 0.30, 24, 47), y0, y1, { seed: 3 }); drape(k.g('sheer'), [[-9.68, 0.42], [-9.68, 1.25]], y0, y1, { seed: 4 }); });
  k.in('dining', () => drape(k.g('sheer'), [[4.34, 11.17], [3.55, 11.17]], y0, y1, { seed: 5 }));
  k.in('bedroom', () => { drape(k.g('sheer'), [[4.70, 11.17], [5.75, 11.17]], y0, y1, { seed: 6 }); drape(k.g('sheer'), arc(1, 0.30, 4, 30), y0, y1, { seed: 7 }); drape(k.g('sheer'), [[9.68, 4.66], [9.68, 5.5]], y0, y1, { seed: 8 }); });

  facade(k);
}

/** vertical quad helper: opposite corners in plan and the side it faces */
export function quad(xa, ya, za, xb, yb, zb, face) {
  const p = (x, y, z) => new Vector3(x, y, z);
  if (face === 'x') return [p(xa, ya, Math.min(za, zb)), p(xa, ya, Math.max(za, zb)), p(xa, yb, Math.max(za, zb)), p(xa, yb, Math.min(za, zb))];
  if (face === 'X') return [p(xa, ya, Math.max(za, zb)), p(xa, ya, Math.min(za, zb)), p(xa, yb, Math.min(za, zb)), p(xa, yb, Math.max(za, zb))];
  if (face === 'Z') return [p(Math.min(xa, xb), ya, za), p(Math.max(xa, xb), ya, za), p(Math.max(xa, xb), yb, za), p(Math.min(xa, xb), yb, za)];
  return [p(Math.max(xa, xb), ya, za), p(Math.min(xa, xb), ya, za), p(Math.min(xa, xb), yb, za), p(Math.max(xa, xb), yb, za)];
}
export function portalX(g, x0, x1, z0, z1, h, t = 0.035) { const o = { bevel: 0.003, seg: 0.24, bseg: 1 }; g.box(x0, 0, z0 - t, x1, h + t, z0, o).box(x0, 0, z1, x1, h + t, z1 + t, o).box(x0, h, z0, x1, h + t, z1, { ...o, grain: 'z' }); }
export function portalZ(g, z0, z1, x0, x1, h, t = 0.035) { const o = { bevel: 0.003, seg: 0.24, bseg: 1 }; g.box(x0 - t, 0, z0, x0, h + t, z1, o).box(x1, 0, z0, x1 + t, h + t, z1, o).box(x0, h, z0, x1, h + t, z1, { ...o, grain: 'x' }); }

/* ---------------------------------------- façade of the opened storey ---------------------------------------- */
const front = (b) => b.kind !== 'none' && (b.side === 'fl' || b.side === 'fr' || b.side === 'front' || ((b.side === 'left' || b.side === 'right') && Math.min(...b.at) >= 0.29));
export const FRONT_BAYS = BAYS.filter(front).flatMap((b) => (b.kind !== 'slide' ? [b] : b.at[0] === -5.5 ? [{ ...b, at: [-5.5, -1.9], kind: 'fix' }] : b.at[0] === 0.8 ? [{ ...b, at: [0.8, 4.4], kind: 'fix' }] : []));
export const BACK_BAYS = BAYS.filter((b) => !front(b));

/** one glazed leaf of a sliding door, 5.5 cm deep, centred on z */
export function leaf(g, x0, x1, z, { y0 = 0.075, y1 = 2.968, w = 0.075, d = 0.052 } = {}) {
  const o = { bevel: 0.005, bseg: 1, seg: 0.5 }, a = z - d / 2, b = z + d / 2;
  g.box(x0, y0, a, x0 + w, y1, b, o).box(x1 - w, y0, a, x1, y1, b, o).box(x0 + w, y0, a, x1 - w, y0 + w, b, { ...o, skip: 'xX' }).box(x0 + w, y1 - w, a, x1 - w, y1, b, { ...o, skip: 'xX' }); return g;
}
function facade(k) {
  k.in('facade', () => {
    windows({ frame: k.g('frame'), panel: { setBake: () => ({ sweep() {} }) }, glass: null }, { bays: FRONT_BAYS, skipGlass: () => true }); // dark metal panels stay part of the tower
    k.g('gap').sweep(planPath([[-9.93, 0.3], ...corner(-1, 0.07), ...corner(1, 0.07).reverse(), [9.93, 0.3]], false), [{ o: 0, y: LOW, n: [1, 0] }, { o: 0, y: 3.1, n: [1, 0] }]);   // closes the void above the ceiling
    k.g('frame').sweep(planPath([[-9.93, 0.3], ...corner(-1, 0.07), ...corner(1, 0.07).reverse(), [9.93, 0.3]], false), [{ o: 0.055, y: 0.0005, n: [1, 0] }, { o: 0.055, y: 0.004, n: [0, 1] }, { o: -0.14, y: 0.004, n: [0, 1] }]);   // metal threshold between the floor and the glass
    const g = k.g('frame'); leaf(g, -5.47, -3.665, 11.465); leaf(g, 0.83, 2.635, 11.465); leaf(g, 2.565, 4.37, 11.525);
    g.box(-5.5, 0.0, 11.40, -1.9, 0.055, 11.575, { bevel: 0.004, bseg: 1, seg: 0.6 }).box(0.8, 0.0, 11.40, 4.4, 0.055, 11.575, { bevel: 0.004, bseg: 1, seg: 0.6 });
    handle(k.g('black'), 0.83 + 1.805 - 0.038, 11.43); handle(k.g('black'), -5.47 + 0.038, 11.43);
  });
  k.in('door', () => { leaf(k.g('frame'), -3.735, -1.93, 11.525); handle(k.g('frame'), -1.93 - 0.038, 11.49); });
}
export function handle(g, x, z) { g.box(x - 0.012, 0.95, z - 0.030, x + 0.012, 1.25, z - 0.018, { bevel: 0.004, bseg: 1 }).box(x - 0.007, 0.98, z - 0.02, x + 0.007, 1.0, z + 0.02).box(x - 0.007, 1.2, z - 0.02, x + 0.007, 1.22, z + 0.02); }
