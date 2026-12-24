import { smooth, lerp } from '../engine/math.js';

/*
 * Dimensions shared by the façade, the apartment and the camera. Metres, y up; +z looks at the river, −z at the city.
 */
export const LEVELS = { base: 6.0, podium: 14.4, first: 19.4, step: 3.6, firstFloor: 5, lastFloor: 20, crown: 21 };
export const FLOORS = Array.from({ length: LEVELS.lastFloor - LEVELS.firstFloor + 1 }, (_, i) => LEVELS.firstFloor + i);
export const floorY = (k) => LEVELS.first + (k - LEVELS.firstFloor) * LEVELS.step;
/** every level somebody can live on: the storeys of the tower and the penthouse on top of them */
export const HOMES = [...FLOORS, LEVELS.crown];
export const CLEAR = 3.10;            // floor to soffit at the glass line

export const HALF = 10, FRONT = 11.5, BACK = -12, RF = 3.6, RB = 2.6;

/** glass line of the residential floors, sampled; runs left side → front-left corner → front → front-right corner → right side → back */
export function outline(o = {}) {
  const { half = HALF, front = FRONT, back = BACK, rf = RF, rb = RB, arc = 14, step = 0.8 } = o;
  const pts = []; let s = 0;
  const add = (x, z, nx, nz) => { const p = pts[pts.length - 1]; if (p) { const d = Math.hypot(x - p.x, z - p.z); if (d < 1e-5) { p.nx = nx; p.nz = nz; return; } s += d; } pts.push({ x, z, nx, nz, s }); };
  const line = (x0, z0, x1, z1, nx, nz) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i <= n; i++) add(lerp(x0, x1, i / n), lerp(z0, z1, i / n), nx, nz); };
  const bend = (cx, cz, r, a0) => { for (let i = 0; i <= arc; i++) { const a = a0 - (i / arc) * Math.PI / 2; add(cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)); } };
  const marks = {}; const mark = (k) => { marks[k] = s; };
  mark('left'); line(-half, back + rb, -half, front - rf, -1, 0);
  mark('fl'); bend(-half + rf, front - rf, rf, Math.PI);
  mark('front'); line(-half + rf, front, half - rf, front, 0, 1);
  mark('fr'); bend(half - rf, front - rf, rf, Math.PI / 2);
  mark('right'); line(half, front - rf, half, back + rb, 1, 0);
  mark('br'); bend(half - rb, back + rb, rb, 0);
  mark('back'); line(half - rb, back, -half + rb, back, 0, -1);
  mark('bl'); bend(-half + rb, back + rb, rb, -Math.PI / 2);
  const last = pts[pts.length - 1], f = pts[0];
  if (Math.hypot(last.x - f.x, last.z - f.z) < 1e-4) pts.pop();
  pts.total = s; pts.marks = marks;
  return pts;
}

/** terrace depths: front-left corner, front, front-right corner, left, right, back. Four plans alternate up the tower */
export const PATTERNS = [
  { fl: 3.0, front: 2.5, fr: 2.2, left: 1.25, right: 0.55, back: 0.55 },
  { fl: 2.1, front: 2.3, fr: 3.0, left: 0.55, right: 1.70, back: 1.45 },
  { fl: 3.3, front: 2.8, fr: 1.7, left: 1.70, right: 0.55, back: 0.55 },
  { fl: 1.6, front: 2.4, fr: 2.7, left: 0.55, right: 1.25, back: 1.45 },
];
export const patternOf = (k) => (k - LEVELS.firstFloor + 1) % 4;

/** depth of the terrace beyond the glass at running length s of outline() */
export function terraceDepth(P, s, L) {
  const m = L.marks, T = L.total, w = (a, b) => smooth(a, b, s);
  if (s < m.fl) return lerp(P.left, P.fl, w(m.fl - 6.2, m.fl - 1.6));
  if (s < m.front) return P.fl;
  if (s < m.fr) { const t = (s - m.front) / (m.fr - m.front); return lerp(P.fl, P.front, smooth(0, 0.42, t)) * (1 - smooth(0.58, 1, t)) + P.fr * smooth(0.58, 1, t) + 0.35 * Math.sin(Math.PI * t); }
  if (s < m.right) return P.fr;
  if (s < m.br) return lerp(P.fr, P.right, w(m.right + 1.4, m.right + 6.0));
  if (s < m.back) return lerp(P.right, P.back, w(m.br, m.back));
  if (s < m.bl) return P.back;
  return lerp(P.back, P.left, w(m.bl, T));
}

/** curve parallel to the glass line at a varying distance, with its own normals and running length */
export function offsetPath(L, depth) {
  const n = L.length, P = L.map((q) => { const d = depth(q.s); return { x: q.x + q.nx * d, z: q.z + q.nz * d, d, g: q }; });
  let s = 0;
  P.forEach((q, i) => {
    const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz);
    q.nx = -tz / l; q.nz = tx / l; if (i) s += Math.hypot(q.x - P[i - 1].x, q.z - P[i - 1].z); q.s = s;
  });
  P.total = s + Math.hypot(P[0].x - P[n - 1].x, P[0].z - P[n - 1].z);
  return P;
}

/*
 * Façade bays, clockwise from the back of the left side. x or z are positions along the straight sides, `a` = share of a corner arc.
 * kinds: fix, case(ment), slide, panel (dark metal), none (behind the stone blade)
 */
export const BAYS = [
  { side: 'left', at: [-9.4, -3.0], kind: 'none' },
  { side: 'left', at: [-3.0, -1.9], kind: 'fix' }, { side: 'left', at: [-1.9, -0.35], kind: 'fix' }, { side: 'left', at: [-0.35, 0.30], kind: 'panel' },
  { side: 'left', at: [0.30, 1.90], kind: 'fix' }, { side: 'left', at: [1.90, 2.75], kind: 'case' }, { side: 'left', at: [2.75, 4.55], kind: 'fix' }, { side: 'left', at: [4.55, 6.35], kind: 'fix' }, { side: 'left', at: [6.35, 7.9], kind: 'fix' },
  { side: 'fl', at: [0, 0.34], kind: 'fix' }, { side: 'fl', at: [0.34, 0.68], kind: 'fix' }, { side: 'fl', at: [0.68, 1], kind: 'fix' },
  { side: 'front', at: [-6.4, -5.5], kind: 'case' }, { side: 'front', at: [-5.5, -3.7], kind: 'slide' }, { side: 'front', at: [-3.7, -1.9], kind: 'slide' }, { side: 'front', at: [-1.9, -1.0], kind: 'case' },
  { side: 'front', at: [-1.0, 0.8], kind: 'fix' }, { side: 'front', at: [0.8, 2.6], kind: 'slide' }, { side: 'front', at: [2.6, 4.4], kind: 'slide' }, { side: 'front', at: [4.4, 4.72], kind: 'panel' }, { side: 'front', at: [4.72, 6.4], kind: 'fix' },
  { side: 'fr', at: [0, 0.34], kind: 'fix' }, { side: 'fr', at: [0.34, 0.68], kind: 'fix' }, { side: 'fr', at: [0.68, 1], kind: 'fix' },
  { side: 'right', at: [7.9, 6.3], kind: 'fix' }, { side: 'right', at: [6.3, 4.75], kind: 'case' }, { side: 'right', at: [4.75, 4.20], kind: 'panel' }, { side: 'right', at: [4.20, 2.5], kind: 'fix' }, { side: 'right', at: [2.5, 0.35], kind: 'panel' },
  { side: 'right', at: [0.35, -0.35], kind: 'panel' }, { side: 'right', at: [-0.35, -1.9], kind: 'fix' }, { side: 'right', at: [-1.9, -2.8], kind: 'case' }, { side: 'right', at: [-2.8, -4.2], kind: 'panel' }, { side: 'right', at: [-4.2, -5.7], kind: 'fix' }, { side: 'right', at: [-5.7, -6.6], kind: 'case' }, { side: 'right', at: [-6.6, -7.9], kind: 'panel' }, { side: 'right', at: [-7.9, -9.4], kind: 'fix' },
  { side: 'br', at: [0, 0.5], kind: 'fix' }, { side: 'br', at: [0.5, 1], kind: 'fix' },
  { side: 'back', at: [7.4, 5.9], kind: 'fix' }, { side: 'back', at: [5.9, 5.0], kind: 'case' }, { side: 'back', at: [5.0, 3.6], kind: 'panel' }, { side: 'back', at: [3.6, 2.0], kind: 'fix' }, { side: 'back', at: [2.0, 1.1], kind: 'case' }, { side: 'back', at: [1.1, -0.4], kind: 'panel' }, { side: 'back', at: [-0.4, -2.0], kind: 'fix' }, { side: 'back', at: [-2.0, -2.9], kind: 'case' }, { side: 'back', at: [-2.9, -4.3], kind: 'panel' }, { side: 'back', at: [-4.3, -5.9], kind: 'fix' }, { side: 'back', at: [-5.9, -7.4], kind: 'fix' },
  { side: 'bl', at: [0, 1], kind: 'none' },
];

/** points of a bay on the glass line: { x, z, nx, nz }, straight bays have two, arcs several */
export function bayPath(b, n = 6, { half = HALF, front = FRONT, back = BACK, rf = RF, rb = RB } = {}) {
  const k = { fl: [-half + rf, front - rf, rf, Math.PI], fr: [half - rf, front - rf, rf, Math.PI / 2], br: [half - rb, back + rb, rb, 0], bl: [-half + rb, back + rb, rb, -Math.PI / 2] }[b.side];
  if (k) return Array.from({ length: n + 1 }, (_, i) => { const a = k[3] - lerp(b.at[0], b.at[1], i / n) * Math.PI / 2; return { x: k[0] + Math.cos(a) * k[2], z: k[1] + Math.sin(a) * k[2], nx: Math.cos(a), nz: Math.sin(a) }; });
  const f = { left: (t) => ({ x: -half, z: t, nx: -1, nz: 0 }), right: (t) => ({ x: half, z: t, nx: 1, nz: 0 }), front: (t) => ({ x: t, z: front, nx: 0, nz: 1 }), back: (t) => ({ x: t, z: back, nx: 0, nz: -1 }) }[b.side];
  return [f(b.at[0]), f(b.at[1])];
}

/* ---------------------------------------- level 21: the penthouse under the stone ring, its terrace and its pool ---------------------------------------- */
export const PENT = { half: 7.7, front: 7.0, back: -10.6, rf: 3.0, rb: 2.0, height: 3.62 };
export const POOL = { x0: -6.4, x1: 5.0, z0: 10.2, z1: 12.7, depth: 1.25, coping: 0.32 };
export const SUNBEDS = [[-4.6, 0.02], [-3.2, 0.02], [1.75, -0.02], [3.15, -0.02]], SUNBED_Z = 8.95;
const bean = (cx, cz, a, b, rot, n = 22) => Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2, x = Math.cos(t) * a, z = Math.sin(t) * b + 0.25 * b * Math.cos(t) ** 2; return [cx + x * Math.cos(rot) - z * Math.sin(rot), cz + x * Math.sin(rot) + z * Math.cos(rot)]; });
export const BEDS = [bean(-9.2, 7.6, 2.6, 0.95, -1.05), bean(9.3, 7.4, 2.7, 0.95, 1.05), bean(-6.4, 8.55, 2.2, 0.62, 0.06), bean(6.6, 8.55, 1.9, 0.62, -0.06)];
/** outer edge of the sky terrace */
export function crownEdge() {
  const L = outline({ arc: 16 }), m = L.marks;
  return offsetPath(L, (s) => { const f = smooth(m.fl - 7, m.fl, s) * (1 - smooth(m.right, m.right + 7, s)); return 0.75 + 2.0 * f + 0.25 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s - m.front) / (m.fr - m.front)))); });
}
/** glazing of the pavilion; `core`: lift, stairs and plant, not part of the flat. Every inner wall ends at a mullion */
export const PENT_BAYS = [
  ...[[-8.6, -6.4], [-6.4, -4.25], [-4.25, -2.1]].map((at) => ({ side: 'left', at, kind: 'fix', core: true })),
  ...[[-2.1, -0.1], [-0.1, 1.95], [1.95, 4.0]].map((at) => ({ side: 'left', at, kind: 'fix' })),
  { side: 'fl', at: [0, 0.5], kind: 'fix' }, { side: 'fl', at: [0.5, 1], kind: 'fix' },
  { side: 'front', at: [-4.7, -2.7], kind: 'fix' }, { side: 'front', at: [-2.7, -0.9], kind: 'slide' }, { side: 'front', at: [-0.9, 0.9], kind: 'slide' }, { side: 'front', at: [0.9, 2.8], kind: 'fix' }, { side: 'front', at: [2.8, 4.7], kind: 'fix' },
  { side: 'fr', at: [0, 0.5], kind: 'fix' }, { side: 'fr', at: [0.5, 1], kind: 'fix' },
  ...[[4.0, 1.95], [1.95, -0.1], [-0.1, -2.1], [-2.1, -4.25], [-4.25, -6.4], [-6.4, -8.6]].map((at) => ({ side: 'right', at, kind: 'fix' })),
  { side: 'br', at: [0, 0.5], kind: 'fix' }, { side: 'br', at: [0.5, 1], kind: 'fix' },
  ...[[5.7, 3.65], [3.65, 1.6], [1.6, -0.35], [-0.35, -2.3]].map((at) => ({ side: 'back', at, kind: 'fix' })),
  ...[[-2.3, -4.0], [-4.0, -5.7]].map((at) => ({ side: 'back', at, kind: 'fix', core: true })),
  { side: 'bl', at: [0, 0.5], kind: 'fix', core: true }, { side: 'bl', at: [0.5, 1], kind: 'fix', core: true },
];
