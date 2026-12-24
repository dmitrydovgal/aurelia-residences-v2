import * as THREE from 'three';

/*
 * The scroll story: one uninterrupted camera path around the tower. `u` counts blocks (0 … BLOCKS.length), its fraction is the
 * progress inside a block. Every key fixes where the camera stands, what it looks at, the lens, the hour of the evening and how
 * far the picture is moved aside (NDC, wide screens only) to leave room for the text.
 */
export { BLOCKS, HOLD, HOLD_RANGE } from './meta.js';

const KEYS = [
  // u      position             target             lens  hour  shift
  [0.00, [252, 107, -380], [0, 93, 16], 31, 0.00, 0.00],
  [0.50, [190, 99, -262], [0, 80, 12], 31, 0.00, 0.00],
  [1.00, [132, 82, -118], [2, 54, 4], 32, 0.00, -0.06],
  [1.36, [106, 62, -4], [0, 51, 0], 33, 0.02, -0.30],
  [1.62, [70, 60, 50], [0, 54, 3], 34, 0.05, -0.34],
  [1.86, [27, 60, 41], [-1, 56.5, 8], 37, 0.10, -0.30],
  [2.06, [8, 63, 36], [-2, 61.5, 8], 38, 0.22, -0.10],
  [2.36, [-6, 82, 46], [-1, 74, 5], 37, 0.50, 0.16],
  [2.66, [20, 100, 47], [-1, 74.5, 2], 36, 0.80, 0.26],
  [2.94, [30, 97, 62], [0, 71, 0], 36, 0.95, 0.24],
  [3.18, [15, 69, 113], [0, 55, 0], 35, 1.00, 0.18],
  [3.36, [0, 51, 142], [0, 50.4, 0], 34, 1.00, 0.18],
  [4.04, [0, 51, 142], [0, 50.4, 0], 34, 1.00, 0.18],
  [4.40, [-22, 50, 160], [2, 47.5, 0], 34, 1.45, -0.10],
  [5.00, [-62, 49, 196], [4, 45.5, 0], 34, 2.00, -0.36],
];

/** monotone in time, smooth in space: cubic Hermite with finite-difference tangents over uneven keys */
export class Curve {
  constructor(keys, pick) { this.u = keys.map((k) => k[0]); this.v = keys.map((k) => [].concat(pick(k))); const { u, v } = this, n = u.length; this.m = v.map((p, i) => p.map((_, c) => { if (i === 0 || i === n - 1) return 0; const a = (v[i][c] - v[i - 1][c]) / (u[i] - u[i - 1]), b = (v[i + 1][c] - v[i][c]) / (u[i + 1] - u[i]); if (a * b <= 0) return 0; const h0 = u[i] - u[i - 1], h1 = u[i + 1] - u[i], w0 = 2 * h1 + h0, w1 = h1 + 2 * h0; return (w0 + w1) / (w0 / a + w1 / b); })); }
  at(x, out = []) {
    const { u, v, m } = this; let i = 0; while (i < u.length - 2 && x > u[i + 1]) i++; const h = u[i + 1] - u[i], t = Math.min(1, Math.max(0, (x - u[i]) / h)), t2 = t * t, t3 = t2 * t;
    for (let c = 0; c < v[0].length; c++) out[c] = v[i][c] * (2 * t3 - 3 * t2 + 1) + m[i][c] * h * (t3 - 2 * t2 + t) + v[i + 1][c] * (3 * t2 - 2 * t3) + m[i + 1][c] * h * (t3 - t2);
    return out;
  }
}

/** the way around the tower is described in cylinder coordinates, so that the camera orbits instead of cutting corners */
const cyl = ([x, y, z]) => [Math.atan2(x, z), Math.hypot(x, z), y];
const unwrap = (list) => { let last = null; return list.map((k) => { const p = cyl(k[1]); if (last !== null) { while (p[0] - last > Math.PI) p[0] -= 2 * Math.PI; while (p[0] - last < -Math.PI) p[0] += 2 * Math.PI; } last = p[0]; return [k[0], p]; }); };
const POS = new Curve(unwrap(KEYS), (k) => k[1]), LOOK = new Curve(KEYS, (k) => k[2]), REST = new Curve(KEYS, (k) => [k[3], k[4], k[5]]);

const a = [], b = [], c = [];
export function storyView(u, out = {}) {
  POS.at(u, a); LOOK.at(u, b); REST.at(u, c);
  out.pos = (out.pos || new THREE.Vector3()).set(Math.sin(a[0]) * a[1], a[2], Math.cos(a[0]) * a[1]); out.look = (out.look || new THREE.Vector3()).set(b[0], b[1], b[2]);
  [out.fov, out.evening, out.shift] = c; return out;
}
