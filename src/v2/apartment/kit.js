import * as THREE from 'three';
import { Geo, clamp } from '../engine/geo.js';

const V3 = THREE.Vector3;

/** shelf packer for the lightmap: rectangles in texels, tallest first, with a gutter against bleeding */
class Atlas {
  constructor(size) { this.size = size; this.rects = []; this.y = 1; }
  add(w, h, g, from) { const r = { w, h, g, from, to: 0 }; this.rects.push(r); return r; }
  pack() {
    const shelves = [], S = this.size;
    for (const r of [...this.rects].sort((a, b) => b.h - a.h || b.w - a.w)) {
      const W = r.w + 3, H = r.h + 3; let s = shelves.find((q) => q.h >= H && q.x + W <= S);
      if (!s) { s = { x: 1, y: this.y, h: H }; this.y += H; shelves.push(s); if (this.y > S) throw new Error(`lightmap atlas is full (${this.y})`); }
      r.x = s.x; r.y = s.y; s.x += W;
      for (let i = r.from; i < r.to; i++) { const q = r.g.t1.a; q[i * 2] = (r.x + 0.5 + q[i * 2] * (r.w - 1)) / S; q[i * 2 + 1] = (r.y + 0.5 + q[i * 2 + 1] * (r.h - 1)) / S; }
      delete r.g;
    }
  }
}

/**
 * Everything the apartment is made of goes through one Kit: meshes sorted by room and material, the lightmap layout,
 * the lamps (for the light bake), and the footprints a visitor cannot walk through. It needs no GPU, so the bake page runs the very same code.
 */
export class Kit {
  constructor(size = 1024) { this.size = size; this.bags = new Map(); this.atlas = new Atlas(size); this.lights = []; this.blocks = []; this.room = 'living'; this.m = new THREE.Matrix4(); this.stack = []; this.mapped = new Set(); this.swap = null; }

  in(room, fn) { const old = this.room; this.room = room; fn(this); this.room = old; return this; }
  at(x, y, z, fn, ry = 0, s = 1) {
    this.stack.push(this.m); const q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ry), k = typeof s === 'number' ? new V3(s, s, s) : new V3(...s);
    this.m = this.m.clone().multiply(new THREE.Matrix4().compose(new V3(x, y, z), q, k)); fn(this); this.m = this.stack.pop();
    for (const g of this.bags.values()) { g.m = this.m; g.flip = this.m.determinant() < 0; } // builders picked up earlier stand in the outer frame again
    return this;
  }

  /** mesh builder of a material in the current room, already standing in the current transform */
  g(mat, room = this.room) {
    if (this.swap) mat = this.swap(mat, room); // the same furniture in other materials
    const key = `${room}|${mat}`; let g = this.bags.get(key);
    if (!g) { g = new Geo({ uv1: true }); g.key = key; g.room = room; g.mat = mat; this.bags.set(key, g); }
    g.m = this.m.clone(); g.flip = this.m.determinant() < 0; g.color(1); return g;
  }

  /* ---- large flat surfaces with their own piece of the lightmap ---- */
  /** quad A B C D (counter-clockwise from the front, D above A) */
  wall(mat, A, B, C, D, { cell = 0.034, uv = null, seg = 0 } = {}) {
    const [a, b, c, d] = [A, B, C, D].map((q) => (q.isVector3 ? q : new V3(...q)));
    const w = Math.max(2, Math.ceil(a.distanceTo(b) / cell)), h = Math.max(2, Math.ceil(a.distanceTo(d) / cell)), g = this.g(mat), r = this.atlas.add(w, h, g, g.count);
    this.mapped.add(g.key); g.face(a, b, c, d, { uv, uv1: [0, 0, 1, 1], seg }); r.to = g.count;
    const M = this.m, W = [a, b, c, d].map((q) => q.clone().applyMatrix4(M)), n = new V3().crossVectors(W[1].clone().sub(W[0]), W[3].clone().sub(W[0])).normalize();
    r.p = W[0]; r.u = W[1].clone().sub(W[0]); r.v = W[3].clone().sub(W[0]); r.n = n; return this;
  }
  /** vertical wall between two plan points, seen from the side on its left hand when walking from p to q … front = (−dz, dx) */
  upright(mat, x0, z0, x1, z1, y0, y1, o = {}) { const L = Math.hypot(x1 - x0, z1 - z0), s = o.s0 || 0; return this.wall(mat, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], { uv: [s, y0, s + L, y1], ...o }); }

  /** horizontal polygon with holes; planar lightmap over its bounding rectangle */
  flat(mat, pts, y, { up = true, holes = [], cell = 0.025 } = {}) {
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const g = this.g(mat), r = this.atlas.add(Math.ceil((x1 - x0) / cell), Math.ceil((z1 - z0) / cell), g, g.count); this.mapped.add(g.key);
    const to = (a) => a.map(([x, z]) => new THREE.Vector2(x, z)), P = to(pts), H = holes.map(to);
    if (THREE.ShapeUtils.isClockWise(P)) P.reverse(); H.forEach((h) => { if (!THREE.ShapeUtils.isClockWise(h)) h.reverse(); });
    const T = THREE.ShapeUtils.triangulateShape(P, H), all = [...P, ...H.flat()], b = g.count;
    for (const q of all) g.v(q.x, y, q.y, 0, up ? 1 : -1, 0, q.x, q.y, (q.x - x0) / (x1 - x0), (q.y - z0) / (z1 - z0)); r.to = g.count;
    for (const [i, j, k] of T) if (up) g.tri(b + i, b + k, b + j); else g.tri(b + i, b + j, b + k);
    r.p = new V3(x0, y, z0).applyMatrix4(this.m); r.u = new V3(x1 - x0, 0, 0).transformDirection(this.m).multiplyScalar(x1 - x0); r.v = new V3(0, 0, 1).transformDirection(this.m).multiplyScalar(z1 - z0); r.n = new V3(0, up ? 1 : -1, 0); return this;
  }

  /* ---- lamps: colour is radiance × area-free "power" in the units of the bake ---- */
  /** one-sided rectangle: centre, half edge vectors, facing u × v */
  rectLight(c, u, v, rgb) { const M = this.m, d = (a) => new V3(...a).applyMatrix4(new THREE.Matrix4().extractRotation(M)); this.lights.push({ type: 0, p: new V3(...c).applyMatrix4(M), u: d(u), v: d(v), rgb }); return this; }
  ballLight(c, r, rgb) { this.lights.push({ type: 1, p: new V3(...c).applyMatrix4(this.m), r, rgb }); return this; }
  /** downlight: small disc looking along dir, cone given by the cosines of its inner and outer angle */
  spotLight(c, dir, r, rgb, inner = 0.90, outer = 0.62) { this.lights.push({ type: 2, p: new V3(...c).applyMatrix4(this.m), dir: new V3(...dir).transformDirection(this.m), r, rgb, inner, outer }); return this; }

  /** footprint that blocks walking: centre and size in the current transform */
  /** soft dark patch where something stands on the paving (the paving itself is not part of the baked flat) */
  contact(w, d, a = 0.8) { const g = this.g('contact'), b = 0.16; g.color(1, 1, 1, a).setBake(w / 8, d / 8, b / 4); g.face(new THREE.Vector3(-w / 2 - b, 0.004, d / 2 + b), new THREE.Vector3(w / 2 + b, 0.004, d / 2 + b), new THREE.Vector3(w / 2 + b, 0.004, -d / 2 - b), new THREE.Vector3(-w / 2 - b, 0.004, -d / 2 - b), { uv: [-w / 2 - b, d / 2 + b, w / 2 + b, -d / 2 - b] }); }
  block(x, z, w, d) { const M = this.m, a = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => new V3(x + i * w / 2, 0, z + j * d / 2).applyMatrix4(M)); this.blocks.push(a.map((q) => [q.x, q.z])); return this; }

  finish() {
    this.atlas.pack(); const out = []; for (const g of this.bags.values()) { if (!g.count) continue; const geo = g.build(); out.push({ key: g.key, room: g.room, mat: g.mat, geo, lightmap: this.mapped.has(g.key) }); }
    let h = 0; for (const o of out) { const p = o.geo.attributes.position.array; h = (h * 31 + p.length) | 0; for (let i = 0; i < p.length; i += 97) h = (h * 33 + Math.round(p[i] * 512)) | 0; }
    return { parts: out, hash: (h >>> 0).toString(36), lights: this.lights, blocks: this.blocks, rects: this.atlas.rects, size: this.size, used: this.atlas.y / this.size };
  }
}

/* ---------------------------------------------------------- shapes ---------------------------------------------------------- */

/**
 * Upholstered block: a box with generous radii whose faces swell. `puff` in metres per side [x, y, z], `sag` lets the top sink where people sit.
 * Origin in the middle of the bottom.
 */
export function cushion(g, w, h, d, { r = 0.05, puff = [0.012, 0.02, 0.012], n = 12, noise = 0.004, seed = 1, uv = 1, pinch = 0 } = {}) {
  const H = [w / 2, h / 2, d / 2], R = Math.min(r, H[0] * 0.98, H[1] * 0.98, H[2] * 0.98), from = g.mark();
  const wob = (a, b, c) => Math.sin(a * 7.1 + seed * 2.3 + Math.sin(b * 5.3 + seed)) * Math.sin(c * 6.7 + seed * 1.7 + a * 2.1) * noise;
  const place = (ax, s, u, v) => { // u, v in −1 … 1 over the unrolled face
    const a = (ax + 1) % 3, b = (ax + 2) % 3, q = [0, 0, 0]; q[ax] = s * H[ax]; q[a] = u * H[a]; q[b] = v * H[b];
    const c = q.map((k, i) => clamp(k, -H[i] + R, H[i] - R)), dv = q.map((k, i) => k - c[i]), l = Math.hypot(...dv) || 1, p = c.map((k, i) => k + dv[i] / l * R);
    const e = [0, 1, 2].map((i) => 1 - Math.pow(Math.abs(p[i] / H[i]), 3.2)), P = p.slice();
    P[0] += Math.sign(p[0]) * puff[0] * e[1] * e[2] * Math.min(1, Math.abs(p[0] / H[0]) * 1.3); P[1] += Math.sign(p[1]) * puff[1] * e[0] * e[2] * Math.min(1, Math.abs(p[1] / H[1]) * 1.3); P[2] += Math.sign(p[2]) * puff[2] * e[0] * e[1] * Math.min(1, Math.abs(p[2] / H[2]) * 1.3);
    if (pinch) { const k = 1 + pinch * Math.pow(Math.abs(p[0] / H[0]) * Math.abs(p[ax === 2 || H[2] < H[1] ? 1 : 2] / H[ax === 2 || H[2] < H[1] ? 1 : 2]), 5); P[0] *= k; P[1] *= k; }
    const wv = wob(P[0] * 3, P[1] * 3, P[2] * 3); return [P[0] + wv, P[1] + H[1] + wv, P[2] + wv];
  };
  const T = (t) => { const c = clamp(t * 0.5 + 0.5), k = c < 0.5 ? 2 * c * c : 1 - 2 * (1 - c) * (1 - c); return (k * 0.55 + c * 0.45) * 2 - 1; }; // more rows near the edges
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const a = (ax + 1) % 3, b = (ax + 2) % 3, na = Math.max(4, Math.round(n * Math.min(1.6, Math.sqrt(H[a] / 0.3)))), nb = Math.max(4, Math.round(n * Math.min(1.6, Math.sqrt(H[b] / 0.3)))), base = g.count;
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) { const u = T(i / na * 2 - 1), v = T(j / nb * 2 - 1), p = place(ax, s, u, v); const t = ax === 1 ? [p[0], p[2]] : ax === 0 ? [p[2], p[1]] : [p[0], p[1]]; g.v(p[0], p[1], p[2], ax === 0 ? s : 0, ax === 1 ? s : 0, ax === 2 ? s : 0, t[0] * uv, t[1] * uv); }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const q = base + j * (na + 1) + i; if (s > 0) g.quad(q, q + 1, q + na + 2, q + na + 1); else g.quad(q, q + na + 1, q + na + 2, q + 1); }
  }
  return g.smooth(from, 1.4);
}

/** throw pillow: two bulging squares meeting in a thin seam with dog-ears; stands on its lower edge, leaning is up to the caller */
export function pillow(g, w, h, t = 0.15, { n = 14, seed = 1, noise = 0.006 } = {}) {
  const from = g.mark(), f = (u, v, s) => {
    const e = (1 - Math.pow(Math.abs(u), 2.4)) * (1 - Math.pow(Math.abs(v), 2.4)), k = 1 - 0.10 * (1 - Math.abs(u * v)) * Math.max(Math.abs(u), Math.abs(v)) ** 4;
    const wr = noise * Math.sin(u * 9 + seed * 3 + v * 4) * Math.sin(v * 8 - u * 3 + seed) * (1 - e * 0.4);
    return [u * w / 2 * k, h / 2 + v * h / 2 * k, s * (Math.pow(Math.max(0, e), 0.55) * t / 2 + 0.004) + wr];
  };
  for (const s of [1, -1]) g.patch(n, n, (a, b) => f(a * 2 - 1, b * 2 - 1, s), { uv: (a, b) => [a * w, b * h], flip: s < 0 });
  return g.smooth(from, 1.0);
}

const RIM = [0, 0.10, 0.32, 0.65, 1];
/** positions from a to b: `step` apart, crowded within `rim` of both ends */
export function stations(a, b, rim, step) {
  const A = a + rim, B = b - rim, n = Math.max(1, Math.round((B - A) / step)), out = RIM.map((t) => a + t * rim);
  for (let i = 1; i <= n; i++) out.push(A + (B - A) * i / n); for (let i = RIM.length - 2; i >= 0; i--) out.push(b - RIM[i] * rim); return out;
}
/** cloth of thickness t on top of another surface: skin(s, q, h) is the point h above it. The rims roll down to the surface, so the edge reads as fabric, not as paper */
export function cover(g, skin, S, Q, t, { flip = false } = {}) {
  const from = g.mark(), m = S.length - 1, n = Q.length - 1, lip = (x, L) => { const d = Math.min(x - L[0], L[L.length - 1] - x) / t; return d >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d) * (1 - d))); };
  g.patch(m, n, (u, v) => { const s = S[Math.round(u * m)], q = Q[Math.round(v * n)]; return skin(s, q, t * Math.min(lip(s, S), lip(q, Q)) + 0.001); }, { uv: (u, v) => [S[Math.round(u * m)], Q[Math.round(v * n)]], flip }); return g.smooth(from, 2);
}

/** rounded rectangle in plan as a closed list of [x, z] */
export function roundRect(x0, z0, x1, z1, r, n = 6) {
  const out = [], c = [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]];
  for (const [cx, cz, k] of c) for (let i = 0; i <= n; i++) { const a = (k + i / n) * Math.PI / 2; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return out;
}
/** path for Geo.sweep around closed plan points; outward normals */
export function planPath(pts, closed = true) {
  let P = pts.map(([x, z]) => ({ x, z })); const area = P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p.x * q.z - q.x * p.z; }, 0); if (closed && area > 0) P = P.reverse();
  P = P.filter((p, i) => { const q = P[(i - 1 + P.length) % P.length]; return (!closed && i === 0) || Math.hypot(p.x - q.x, p.z - q.z) > 1e-5; });
  let s = 0; const n = P.length; P.forEach((p, i) => { const a = closed ? P[(i - 1 + n) % n] : P[Math.max(0, i - 1)], b = closed ? P[(i + 1) % n] : P[Math.min(n - 1, i + 1)], x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1; p.nx = -z / l; p.nz = x / l; if (i) s += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z); p.s = s; });
  P.total = s + Math.hypot(P[0].x - P[n - 1].x, P[0].z - P[n - 1].z); return P;
}

/** a slab with any plan outline and softly rounded edges */
export function plate(g, pts, y0, y1, { r = 0.006, n = 2, seg = 0, turn = false } = {}) {
  const from = g.count, P = planPath(pts), prof = [], arc = (cy, a0, a1) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; prof.push({ o: -r + Math.cos(a) * r, y: cy + Math.sin(a) * r, n: [Math.cos(a), Math.sin(a)] }); } };
  arc(y0 + r, -Math.PI / 2, 0); arc(y1 - r, 0, Math.PI / 2); g.sweep(P, prof, { closed: true });
  const inner = P.map((p) => [p.x - p.nx * r, p.z - p.nz * r]);
  if (seg) meshed(g, inner, y1, seg, true); else g.poly(inner, y1); g.poly(inner, y0, { up: false });
  if (turn) for (let i = from; i < g.count; i++) { const a = g.t.a, u = a[i * 2]; a[i * 2] = a[i * 2 + 1]; a[i * 2 + 1] = u; }   // grain along x
  return g;
}
/** convex outline filled with rings towards its middle, so that baked light has somewhere to live */
export function meshed(g, pts, y, seg, up = true) {
  const n = pts.length, cx = pts.reduce((a, p) => a + p[0], 0) / n, cz = pts.reduce((a, p) => a + p[1], 0) / n, R = Math.max(...pts.map((p) => Math.hypot(p[0] - cx, p[1] - cz))), k = Math.max(1, Math.round(R / seg)), base = g.count;
  const m = Math.max(n, Math.round(2 * Math.PI * R / seg)), ring = []; { let T = 0; const L = pts.map((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); T += l; return l; }); let i = 0, acc = 0; for (let j = 0; j < m; j++) { const s = j / m * T; while (acc + L[i % n] < s) { acc += L[i % n]; i++; } const p = pts[i % n], q = pts[(i + 1) % n], t = L[i % n] ? (s - acc) / L[i % n] : 0; ring.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } if (m === n || n < 60) pts.forEach((p) => { let b = 0, bd = 1e9; ring.forEach((q, j) => { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < bd) { bd = d; b = j; } }); ring[b] = p; }); }
  const cw = THREE.ShapeUtils.isClockWise(ring.map(([x, z]) => new THREE.Vector2(x, z)));
  for (let j = 0; j <= k; j++) { const t = 1 - j / k; if (j === k) { g.v(cx, y, cz, 0, up ? 1 : -1, 0, cx, cz); break; } for (const p of ring) { const x = cx + (p[0] - cx) * t, z = cz + (p[1] - cz) * t; g.v(x, y, z, 0, up ? 1 : -1, 0, x, z); } }
  const t = (a, b, c) => ((up !== cw) ? g.tri(a, c, b) : g.tri(a, b, c));
  for (let j = 0; j < k; j++) for (let i = 0; i < m; i++) { const a = base + j * m + i, b = base + j * m + (i + 1) % m; if (j === k - 1) t(a, b, base + k * m); else { const c = a + m, d = b + m; t(a, b, d); t(a, d, c); } }
  return g;
}

/** hanging cloth along plan points: folds that open towards the hem */
export function drape(g, pts, y0, y1, { wave = 0.155, depth = 0.052, seed = 1, rows = 10, per = 8 } = {}) {
  let L = 0; const S = pts.map((p, i) => { if (i) L += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return L; }), at = (s) => { let i = 0; while (i + 2 < S.length && S[i + 1] < s) i++; const t = (s - S[i]) / (S[i + 1] - S[i] || 1), a = pts[i], b = pts[i + 1], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [a[0] + x * t, a[1] + z * t, -z / l, x / l]; };
  const waves = Math.max(2, Math.round(L / wave)), nu = waves * per, from = g.mark();
  const f = (u, v) => { const s = u * L, w = u * waves * Math.PI * 2, i = Math.floor(u * waves + 1e-6), rnd = Math.sin((i + 1) * 91.7 + seed * 7.3), amp = depth * (0.72 + 0.32 * rnd) * (0.62 + 0.38 * (1 - v)) ; const ph = w + 0.35 * Math.sin(v * 3.1 + rnd * 4) * (1 - v), c = Math.sin(ph), o = amp * Math.sign(c) * Math.pow(Math.abs(c), 0.78), [x, z, nx, nz] = at(clamp(s + 0.018 * Math.sin(ph * 2) * (1 - v * 0.4), 0, L)); return [x + nx * o, y0 + (y1 - y0) * v, z + nz * o]; };
  g.patch(nu, rows, (u, v) => f(u, v), { uv: (u, v) => [u * L * 1.9, y0 + (y1 - y0) * v] }); return g.smooth(from, 2.2);
}
