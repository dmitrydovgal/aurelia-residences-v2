import * as THREE from 'three';
import { rng, lerp, clamp, smooth } from './math.js';

export { rng, lerp, clamp, smooth };

/*
 * A small mesh builder. Everything in the world is written through it: UVs are in metres, every edge that can catch light
 * gets a bevel, and each vertex carries
 *   color  tint rgb + a free parameter (wind weight, emission …)
 *   aBake  sky visibility · sun bounce · warm light · spare      (replaced by path-traced values when a bake exists)
 */
const V = THREE.Vector3;
const TAU = Math.PI * 2;

class Buf {
  constructor(T, n) { this.T = T; this.a = new T(n); this.n = 0; }
  need(k) { if (this.n + k > this.a.length) { const b = new this.T(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } }
  done() { return this.a.slice(0, this.n); }
}

export class Geo {
  constructor({ uv1 = false } = {}) {
    this.p = new Buf(Float32Array, 3072); this.nr = new Buf(Float32Array, 3072); this.t = new Buf(Float32Array, 2048);
    this.c = new Buf(Uint8Array, 4096); this.b = new Buf(Uint8Array, 4096); this.ix = new Buf(Uint32Array, 6144);
    this.t1 = uv1 ? new Buf(Float32Array, 2048) : null;
    this.count = 0; this.m = null; this.stack = []; this.tint = [255, 255, 255, 0]; this.bake = [255, 0, 0, 0]; this.flip = false;
  }

  /* ---- state ---- */
  push(m) { this.stack.push([this.m, this.flip]); this.m = this.m ? this.m.clone().multiply(m) : m.clone(); this.flip = this.m.determinant() < 0; return this; }
  pop() { [this.m, this.flip] = this.stack.pop(); return this; }
  /** run fn inside a transform: position, rotation about y (then x, z) and scale */
  at(x, y, z, fn, ry = 0, rx = 0, rz = 0, s = 1) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    const sc = typeof s === 'number' ? new V(s, s, s) : new V(...s);
    this.push(new THREE.Matrix4().compose(new V(x, y, z), q, sc)); fn(this); return this.pop();
  }
  color(r = 1, g = r, b = r, a = 0) { this.tint = [r, g, b, a].map((v) => Math.max(0, Math.min(255, Math.round(v * 255)))); return this; }
  setBake(v = 1, s = 0, w = 0, x = 0) { this.bake = [v, s, w, x].map((k) => Math.max(0, Math.min(255, Math.round(k * 255)))); return this; }

  /* ---- raw ---- */
  v(x, y, z, nx, ny, nz, u = 0, w = 0, u1 = 0, w1 = 0) {
    const { p, nr, t, c, b, m } = this;
    p.need(3); nr.need(3); t.need(2); c.need(4); b.need(4);
    if (m) {
      const e = m.elements, X = x, Y = y, Z = z;
      x = e[0] * X + e[4] * Y + e[8] * Z + e[12]; y = e[1] * X + e[5] * Y + e[9] * Z + e[13]; z = e[2] * X + e[6] * Y + e[10] * Z + e[14];
      // normals: assume rotation × axis scale, divide by the squared column lengths
      const sx = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], sy = e[4] * e[4] + e[5] * e[5] + e[6] * e[6], sz = e[8] * e[8] + e[9] * e[9] + e[10] * e[10];
      const a = nx / sx, d = ny / sy, f = nz / sz;
      nx = e[0] * a + e[4] * d + e[8] * f; ny = e[1] * a + e[5] * d + e[9] * f; nz = e[2] * a + e[6] * d + e[10] * f;
      const l = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
    }
    p.a[p.n] = x; p.a[p.n + 1] = y; p.a[p.n + 2] = z; p.n += 3;
    nr.a[nr.n] = nx; nr.a[nr.n + 1] = ny; nr.a[nr.n + 2] = nz; nr.n += 3;
    t.a[t.n] = u; t.a[t.n + 1] = w; t.n += 2;
    if (this.t1) { const q = this.t1; q.need(2); q.a[q.n] = u1; q.a[q.n + 1] = w1; q.n += 2; }
    c.a.set(this.tint, c.n); c.n += 4; b.a.set(this.bake, b.n); b.n += 4;
    return this.count++;
  }
  tri(a, b, c) { const i = this.ix; i.need(3); i.a[i.n] = a; if (this.flip) { i.a[i.n + 1] = c; i.a[i.n + 2] = b; } else { i.a[i.n + 1] = b; i.a[i.n + 2] = c; } i.n += 3; return this; }
  quad(a, b, c, d) { return this.tri(a, b, c).tri(a, c, d); }

  /** flat quad from four corners (counter-clockwise seen from the front), optionally split into cells no longer than `seg` */
  face(A, B, C, D, { seg = 0, uv = null, n = null, uv1 = null } = {}) {
    const ab = new V().subVectors(B, A), ad = new V().subVectors(D, A);
    const N = n || new V().crossVectors(ab, new V().subVectors(C, A)).normalize();
    const lu = ab.length(), lv = ad.length();
    const nu = seg ? Math.max(1, Math.ceil(lu / seg)) : 1, nv = seg ? Math.max(1, Math.ceil(lv / seg)) : 1;
    const base = this.count;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv;
      const x = (1 - t) * ((1 - s) * A.x + s * B.x) + t * ((1 - s) * D.x + s * C.x);
      const y = (1 - t) * ((1 - s) * A.y + s * B.y) + t * ((1 - s) * D.y + s * C.y);
      const z = (1 - t) * ((1 - s) * A.z + s * B.z) + t * ((1 - s) * D.z + s * C.z);
      const u = uv ? uv[0] + (uv[2] - uv[0]) * s : s * lu, w = uv ? uv[1] + (uv[3] - uv[1]) * t : t * lv;
      if (uv1) this.v(x, y, z, N.x, N.y, N.z, u, w, uv1[0] + (uv1[2] - uv1[0]) * s, uv1[1] + (uv1[3] - uv1[1]) * t);
      else this.v(x, y, z, N.x, N.y, N.z, u, w);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; this.quad(a, a + 1, a + nu + 2, a + nu + 1); }
    return this;
  }

  /**
   * Axis-aligned box between two corners. `skip` lists faces to leave out (x X y Y z Z: lower case = min side),
   * `bevel` rounds the edges, `seg` splits the faces, `grain` picks the axis the texture's v runs along.
   */
  box(x0, y0, z0, x1, y1, z1, { skip = '', bevel = 0, seg = 0, grain = 'y', uo = 0, vo = 0, bseg = 2 } = {}) {
    const lo = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], hi = [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)];
    const r = Math.min(bevel, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2) * 0.999;
    const faces = [['x', 0, -1], ['X', 0, 1], ['y', 1, -1], ['Y', 1, 1], ['z', 2, -1], ['Z', 2, 1]];
    const g = { x: 0, y: 1, z: 2 }[grain];
    // v axis follows the grain where the face contains it
    const axes = (ax) => { const o = [0, 1, 2].filter((k) => k !== ax); let [a, b] = o; if (a === g || (b !== g && ax === 1 && b === 0)) [a, b] = [b, a]; return [a, b]; };
    const uvOf = (ax, P) => { const [a, b] = axes(ax); return [P[a] + uo, P[b] + vo]; };
    for (const [name, ax, s] of faces) {
      if (skip.includes(name)) continue;
      const [a, b] = axes(ax);
      const la = hi[a] - lo[a] - 2 * r, lb = hi[b] - lo[b] - 2 * r;
      const na = seg ? Math.max(1, Math.ceil(la / seg)) : 1, nb = seg ? Math.max(1, Math.ceil(lb / seg)) : 1;
      const base = this.count, N = [0, 0, 0]; N[ax] = s;
      for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
        const P = [0, 0, 0]; P[ax] = s > 0 ? hi[ax] : lo[ax]; P[a] = lo[a] + r + la * i / na; P[b] = lo[b] + r + lb * j / nb;
        const [u, w] = uvOf(ax, P); this.v(P[0], P[1], P[2], N[0], N[1], N[2], u, w);
      }
      // orientation: right-handed when a × b points along +ax
      const right = ((a + 1) % 3 === b) === (s > 0);
      for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const q = base + j * (na + 1) + i; if (right) this.quad(q, q + 1, q + na + 2, q + na + 1); else this.quad(q, q + na + 1, q + na + 2, q + 1); }
    }
    if (r > 0) this.#roundEdges(lo, hi, r, bseg, uvOf, skip);
    return this;
  }

  #roundEdges(lo, hi, r, n, uvOf, skip) {
    const K = 'xyz', at = (ax, s) => (s > 0 ? hi[ax] - r : lo[ax] + r);
    const gone = (ax, s) => skip.includes(s > 0 ? K[ax].toUpperCase() : K[ax]);
    for (let ax = 0; ax < 3; ax++) { // edges running along ax
      const a = (ax + 1) % 3, b = (ax + 2) % 3;
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        if (gone(a, sa) || gone(b, sb)) continue;
        const base = this.count;
        for (let i = 0; i <= n; i++) {
          const f = i / n * Math.PI / 2, ca = Math.cos(f), cb = Math.sin(f);
          for (const e of [lo[ax] + r, hi[ax] - r]) {
            const P = [0, 0, 0], N = [0, 0, 0]; N[a] = ca * sa; N[b] = cb * sb;
            P[ax] = e; P[a] = at(a, sa) + N[a] * r; P[b] = at(b, sb) + N[b] * r;
            const [u, w] = uvOf(ca > cb ? a : b, P); this.v(P[0], P[1], P[2], N[0], N[1], N[2], u, w);
          }
        }
        const right = sa * sb < 0;
        for (let i = 0; i < n; i++) { const q = base + i * 2; if (right) this.quad(q, q + 1, q + 3, q + 2); else this.quad(q, q + 2, q + 3, q + 1); }
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { // corners: an octant of a sphere
      if (gone(0, sx) || gone(1, sy) || gone(2, sz)) continue;
      const base = this.count, c = [at(0, sx), at(1, sy), at(2, sz)];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const t = j / n * Math.PI / 2, f = i / n * Math.PI / 2;
        const N = [Math.cos(t) * Math.cos(f) * sx, Math.sin(t) * sy, Math.cos(t) * Math.sin(f) * sz], P = c.map((q, k) => q + N[k] * r);
        const [u, w] = uvOf(1, P); this.v(P[0], P[1], P[2], N[0], N[1], N[2], u, w);
      }
      const right = sx * sy * sz < 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; if (right) this.quad(q, q + 1, q + n + 2, q + n + 1); else this.quad(q, q + n + 1, q + n + 2, q + 1); }
    }
  }

  /**
   * Sweep a cross-section along a path in plan.
   * path    [{ x, z, nx, nz, s }]  s = running length; (nx, nz) points outwards
   * profile [{ o, y, n: [no, ny]?, v? }]  o = distance along the normal; runs so that the surface faces left of its direction
   * Profile points may carry explicit normals; otherwise each segment is flat and points are doubled.
   */
  sweep(path, profile, { closed = false, uvScale = 1, off = null, yOff = 0, yMap = null } = {}) {
    const segs = [];
    let len = 0;
    for (let i = 0; i + 1 < profile.length; i++) {
      const a = profile[i], b = profile[i + 1], l = Math.hypot(b.o - a.o, b.y - a.y);
      const n = [(b.y - a.y) / l, -(b.o - a.o) / l];
      segs.push([a, b, a.n || n, b.n || n, len, len + l]); len += l;
    }
    const N = path.length, rows = closed ? N + 1 : N;
    for (const [a, b, na, nb, va, vb] of segs) {
      if (a.gap) continue;
      const base = this.count;
      for (let i = 0; i < rows; i++) {
        const q = path[i % N], s = i === N ? q.s + (path.total ?? 0) : q.s, d = off ? off(i % N) : 0;
        for (const [k, n, v] of [[a, na, va], [b, nb, vb]]) {
          const o = k.o + (k.fix ? 0 : d);
          this.v(q.x + q.nx * o, (yMap ? yMap(q, k.y) : k.y) + yOff, q.z + q.nz * o, q.nx * n[0], n[1], q.nz * n[0], (s) * uvScale, v * uvScale);
        }
      }
      for (let i = 0; i + 1 < rows; i++) { const k = base + i * 2; this.quad(k, k + 2, k + 3, k + 1); }
    }
    return this;
  }

  /** surface of revolution about y; profile [{ r, y }] from bottom to top, smooth unless a point has `hard` */
  lathe(profile, seg = 32, { uvScale = 1, arc = TAU, cap = false } = {}) {
    let len = 0; const pts = profile.map((q, i) => { if (i) len += Math.hypot(q.r - profile[i - 1].r, q.y - profile[i - 1].y); return { ...q, l: len }; });
    const nrm = (i, j) => { const a = pts[i], b = pts[j], l = Math.hypot(b.r - a.r, b.y - a.y) || 1; return [(b.y - a.y) / l, -(b.r - a.r) / l]; };
    const R = Math.max(...pts.map((q) => q.r));
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], n = nrm(i, i + 1);
      const avg = (m) => { const l = Math.hypot(m[0] + n[0], m[1] + n[1]) || 1; return [(m[0] + n[0]) / l, (m[1] + n[1]) / l]; };
      const na = i > 0 && !a.hard ? avg(nrm(i - 1, i)) : n, nb = i + 2 < pts.length && !b.hard ? avg(nrm(i + 1, i + 2)) : n;
      const base = this.count;
      for (let k = 0; k <= seg; k++) {
        const f = k / seg * arc, c = Math.cos(f), s = Math.sin(f);
        this.v(c * a.r, a.y, s * a.r, c * na[0], na[1], s * na[0], f * R * uvScale, a.l * uvScale);
        this.v(c * b.r, b.y, s * b.r, c * nb[0], nb[1], s * nb[0], f * R * uvScale, b.l * uvScale);
      }
      for (let k = 0; k < seg; k++) { const q = base + k * 2; this.quad(q, q + 1, q + 3, q + 2); }
    }
    if (cap) { const t = pts[pts.length - 1]; this.disc(t.r, t.y, seg); }
    return this;
  }
  disc(r, y, seg = 32, up = 1) {
    const c = this.v(0, y, 0, 0, up, 0, 0, 0), base = this.count;
    for (let k = 0; k <= seg; k++) { const f = k / seg * TAU; this.v(Math.cos(f) * r, y, Math.sin(f) * r, 0, up, 0, Math.cos(f) * r, Math.sin(f) * r); }
    for (let k = 0; k < seg; k++) if (up > 0) this.tri(c, base + k + 1, base + k); else this.tri(c, base + k, base + k + 1);
    return this;
  }
  cylinder(r, y0, y1, seg = 24, { bevel = 0, caps = true, r1 = r } = {}) {
    if (bevel) return this.lathe([...(caps ? [{ r: 0.0001, y: y0 }] : []), { r: r - bevel, y: y0, hard: true }, { r, y: y0 + bevel }, { r: r1, y: y1 - bevel }, { r: r1 - bevel, y: y1, hard: true }, ...(caps ? [{ r: 0.0001, y: y1 }] : [])], seg);
    this.lathe([{ r, y: y0 }, { r: r1, y: y1 }], seg);
    if (caps) { this.disc(r1, y1, seg, 1); this.disc(r, y0, seg, -1); }
    return this;
  }

  /** round tube along 3D points; radius may be a function of 0…1 */
  tube(points, radius, seg = 8, { closed = false, caps = true, flat = 1, uvScale = 1 } = {}) {
    const P = points.map((q) => (q.isVector3 ? q : new V(...q))), n = P.length, R = typeof radius === 'function' ? radius : () => radius;
    const T = P.map((q, i) => new V().subVectors(P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], P[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]).normalize());
    let up = Math.abs(T[0].y) > 0.9 ? new V(1, 0, 0) : new V(0, 1, 0), s = 0;
    const rows = closed ? n + 1 : n, base = this.count;
    for (let i = 0; i < rows; i++) {
      const k = i % n, t = T[k]; if (i) s += P[k].distanceTo(P[(i - 1) % n]);
      const B = new V().crossVectors(t, up).normalize(), A = new V().crossVectors(B, t).normalize(); up = A;
      const r = R(i / (rows - 1));
      for (let j = 0; j <= seg; j++) {
        const f = j / seg * TAU, c = Math.cos(f), d = Math.sin(f) * flat;
        const nx = B.x * c + A.x * d, ny = B.y * c + A.y * d, nz = B.z * c + A.z * d;
        this.v(P[k].x + nx * r, P[k].y + ny * r, P[k].z + nz * r, nx, ny, nz, f * r * uvScale, s * uvScale);
      }
    }
    for (let i = 0; i + 1 < rows; i++) for (let j = 0; j < seg; j++) { const q = base + i * (seg + 1) + j; this.quad(q, q + seg + 1, q + seg + 2, q + 1); }
    if (caps && !closed) for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
      const t = T[i], c = this.v(P[i].x, P[i].y, P[i].z, t.x * sg, t.y * sg, t.z * sg), b0 = this.count, row = base + i * (seg + 1);
      for (let j = 0; j <= seg; j++) { const o = (row + j) * 3; this.#copyPos(o, t.x * sg, t.y * sg, t.z * sg); }
      for (let j = 0; j < seg; j++) if (sg > 0) this.tri(c, b0 + j + 1, b0 + j); else this.tri(c, b0 + j, b0 + j + 1);
    }
    return this;
  }
  #copyPos(o, nx, ny, nz) { // re-adds an existing (already transformed) vertex with another normal
    const a = this.p.a, x = a[o], y = a[o + 1], z = a[o + 2], m = this.m; this.m = null;
    if (m) { const n = new V(nx, ny, nz).transformDirection(m); nx = n.x; ny = n.y; nz = n.z; }
    const i = this.v(x, y, z, nx, ny, nz); this.m = m; return i;
  }

  /** horizontal polygon (array of [x, z]) with holes, facing up or down */
  poly(pts, y, { up = true, holes = [], uvScale = 1 } = {}) {
    const to = (a) => a.map(([x, z]) => new THREE.Vector2(x, z));
    const A = to(pts), H = holes.map(to);
    if (THREE.ShapeUtils.isClockWise(A)) A.reverse();
    H.forEach((h) => { if (!THREE.ShapeUtils.isClockWise(h)) h.reverse(); });
    const tris = THREE.ShapeUtils.triangulateShape(A, H), all = [...A, ...H.flat()], base = this.count;
    all.forEach((q) => this.v(q.x, y, q.y, 0, up ? 1 : -1, 0, q.x * uvScale, q.y * uvScale));
    for (const [a, b, c] of tris) if (up) this.tri(base + a, base + c, base + b); else this.tri(base + a, base + b, base + c);
    return this;
  }
  /** vertical walls around a polygon + optional top and bottom */
  extrude(pts, y0, y1, { top = true, bottom = false, holes = [], uvScale = 1, inward = false } = {}) {
    const walls = (a, out) => {
      let s = 0; const cw = THREE.ShapeUtils.isClockWise(a.map(([x, z]) => new THREE.Vector2(x, z)));
      for (let i = 0; i < a.length; i++) {
        let p = a[i], q = a[(i + 1) % a.length]; if (cw !== out) [p, q] = [q, p];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) continue;
        this.face(new V(p[0], y0, p[1]), new V(q[0], y0, q[1]), new V(q[0], y1, q[1]), new V(p[0], y1, p[1]), { uv: [s, y0, s + l, y1].map((k) => k * uvScale) }); s += l;
      }
    };
    walls(pts, !inward); holes.forEach((h) => walls(h, inward));
    if (top) this.poly(pts, y1, { holes, uvScale }); if (bottom) this.poly(pts, y0, { holes, up: false, uvScale });
    return this;
  }

  /** parametric patch: fn(u, v) → [x, y, z]; normals from the mesh itself */
  patch(nu, nv, fn, { uv = null, wrapU = false, wrapV = false, flip = false } = {}) {
    const base = this.count, P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const id = (i, j) => (wrapV ? (j + nv) % nv : Math.max(0, Math.min(nv, j))) * (nu + 1) + (wrapU ? (i + nu) % nu : Math.max(0, Math.min(nu, i)));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = P[id(i - 1, j)], b = P[id(i + 1, j)], c = P[id(i, j - 1)], d = P[id(i, j + 1)], p = P[j * (nu + 1) + i];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1);
      nx /= l; ny /= l; nz /= l;
      const t = uv ? uv(i / nu, j / nv, p) : [i / nu, j / nv];
      this.v(p[0], p[1], p[2], nx, ny, nz, t[0], t[1]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i; if (flip) this.quad(q, q + nu + 1, q + nu + 2, q + 1); else this.quad(q, q + 1, q + nu + 2, q + nu + 1); }
    return this;
  }

  /** append another builder or BufferGeometry */
  add(g, matrix) {
    const geo = g instanceof Geo ? g.build() : g;
    if (matrix) this.push(matrix);
    const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv, c = geo.attributes.color, k = geo.attributes.aBake, base = this.count, tint = this.tint, bake = this.bake;
    for (let i = 0; i < p.count; i++) {
      if (c) this.tint = [c.array[i * 4], c.array[i * 4 + 1], c.array[i * 4 + 2], c.array[i * 4 + 3]];
      if (k) this.bake = [k.array[i * 4], k.array[i * 4 + 1], k.array[i * 4 + 2], k.array[i * 4 + 3]];
      this.v(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    this.tint = tint; this.bake = bake;
    if (geo.index) for (let i = 0; i < geo.index.count; i += 3) this.tri(base + geo.index.getX(i), base + geo.index.getX(i + 1), base + geo.index.getX(i + 2));
    else for (let i = 0; i < p.count; i += 3) this.tri(base + i, base + i + 1, base + i + 2);
    if (matrix) this.pop();
    return this;
  }

  /** recompute smooth normals for vertices added since `from` = { v, i } (welds by position) */
  smooth(from, angle = 1.2) {
    const P = this.p.a, N = this.nr.a, I = this.ix.a, map = new Map(), cos = Math.cos(angle);
    const key = (i) => `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`;
    const fn = [];
    for (let k = from.i; k < this.ix.n; k += 3) {
      const [a, b, c] = [I[k] * 3, I[k + 1] * 3, I[k + 2] * 3];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; fn.push(n);
      for (const v of [I[k], I[k + 1], I[k + 2]]) { const q = key(v); if (!map.has(q)) map.set(q, []); map.get(q).push([v, n]); }
    }
    for (const list of map.values()) for (const [v, n0] of list) {
      const l0 = Math.hypot(...n0) || 1; let x = 0, y = 0, z = 0;
      for (const [, n] of list) { const l = Math.hypot(...n) || 1; if ((n[0] * n0[0] + n[1] * n0[1] + n[2] * n0[2]) / (l * l0) > cos) { x += n[0]; y += n[1]; z += n[2]; } }
      const l = Math.hypot(x, y, z) || 1; N[v * 3] = x / l; N[v * 3 + 1] = y / l; N[v * 3 + 2] = z / l;
    }
    return this;
  }
  mark() { return { v: this.count, i: this.ix.n }; }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.done(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(packNormals(this.nr), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.t.done(), 2));
    if (this.t1) g.setAttribute('uv1', new THREE.BufferAttribute(this.t1.done(), 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.done(), 4, true));
    g.setAttribute('aBake', new THREE.BufferAttribute(this.b.done(), 4, true));
    const idx = this.ix.done();
    g.setIndex(new THREE.BufferAttribute(this.count < 65536 ? new Uint16Array(idx) : idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

function packNormals(buf) {
  const n = buf.n / 3, a = new Int16Array(n * 4), s = buf.a;
  for (let i = 0; i < n; i++) { a[i * 4] = Math.round(s[i * 3] * 32767); a[i * 4 + 1] = Math.round(s[i * 3 + 1] * 32767); a[i * 4 + 2] = Math.round(s[i * 3 + 2] * 32767); }
  return a;
}

/** small deterministic generator, so the city and every plant are the same on each visit */
