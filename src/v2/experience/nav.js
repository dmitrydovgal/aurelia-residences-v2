/*
 * Where a visitor can stand. Everything in storey coordinates (x, z in metres). The free space is a distance field: walls,
 * furniture and the balustrade push the visitor away, so he slides along them instead of getting stuck.
 * The plan (apartment/homes.js) knows the walls, the glass line, the edge of the terrace and the door.
 */
export const BODY = 0.27;                                  // half the width of a person
const CELL = 0.1;

const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
function inPoly(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
function polyDist(P, x, z) { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; d = Math.min(d, segDist(x, z, a[0], a[1], b[0], b[1])); } return inPoly(P, x, z) ? -d : d; }

export class Nav {
  /** blocks: footprints of walls and furniture as four corners */
  constructor(blocks, plan, floor) {
    this.plan = plan; this.blocks = blocks.map((p) => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); return { p, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; }); this.grids = {}; this.setFloor(floor);
  }

  setFloor(k) { const id = this.plan.edgeId(k), g = this.grids[id] ||= { edge: this.plan.edge(k) }; g.cells ||= this.#cells(g.edge); this.edge = g.edge; this.cells = g.cells; }

  /** free distance around a point; negative inside something */
  free(x, z, edge = this.edge) {
    const { plan } = this, [d0, d1] = plan.door, w = z - plan.front, g = plan.glass(x, z); let d;
    if (w > -0.45 && w < 0.5 && x > d0 - 0.35 && x < d1 + 0.35) { d = Math.min(x - d0, d1 - x) - 0.03; if (w < -0.12) d = Math.max(d, g - 0.10); else if (w > 0.12) d = Math.max(d, -g - 0.10); } // through the open door
    else if (g > 0) d = Math.min(g - 0.10, plan.inner(x, z));
    else d = Math.min(-g - 0.10, plan.outer(x, z), polyDist(edge, x, z) * -1 - 0.33);
    for (const b of this.blocks) { if (x < b.x0 - d || x > b.x1 + d || z < b.z0 - d || z > b.z1 + d) continue; d = Math.min(d, polyDist(b.p, x, z)); }
    return d;
  }

  #cells(edge) { // the rooms are the same on every storey, only the terrace differs
    const { plan, base } = this, { x0, z0, nx, nz } = plan.grid, c = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * CELL, z = z0 + j * CELL, g = plan.glass(x, z), n = j * nx + i; c[n] = plan.far(x, z, g) ? -1 : g > 0.5 && base ? base[n] : this.free(x, z, edge); }
    this.base ||= c; return c;
  }

  /** push a point out of whatever it has walked into */
  settle(p, r = BODY) {
    for (let k = 0; k < 6; k++) {
      const d = this.free(p.x, p.z); if (d >= r) break; const e = 0.02, gx = this.free(p.x + e, p.z) - this.free(p.x - e, p.z), gz = this.free(p.x, p.z + e) - this.free(p.x, p.z - e), l = Math.hypot(gx, gz);
      if (l < 1e-6) return false; p.x += gx / l * (r - d + 0.001); p.z += gz / l * (r - d + 0.001);
    }
    return this.free(p.x, p.z) > r - 0.02;
  }

  /** nearest place to stand on around (x, z) */
  nearest(x, z, reach = 1.6, r = BODY + 0.03) {
    const { x0: X0, z0: Z0, nx: NX, nz: NZ } = this.plan.grid;
    let best = null, bd = 1e9; const n = Math.ceil(reach / CELL), ci = Math.round((x - X0) / CELL), cj = Math.round((z - Z0) / CELL);
    for (let j = Math.max(0, cj - n); j <= Math.min(NZ - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(NX - 1, ci + n); i++) { if (this.cells[j * NX + i] < r) continue; const d = Math.hypot(X0 + i * CELL - x, Z0 + j * CELL - z); if (d < bd) { bd = d; best = { x: X0 + i * CELL, z: Z0 + j * CELL }; } }
    return bd <= reach ? best : null;
  }

  /** first full-height wall between two points: share of the way, 1 when nothing is in between. Glass does not count */
  sight(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
    for (let i = 1; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (this.solid(x, z)) return Math.max(0, (i - 1) / n); }
    return 1;
  }
  solid(x, z) { return this.plan.solid(x, z); }

  /** shortest comfortable way: A* on the grid that keeps off the walls, then straightened */
  path(from, to, r = BODY + 0.01) {
    const { x0: X0, z0: Z0, nx: NX, nz: NZ } = this.plan.grid;
    const a = this.nearest(from.x, from.z, 1.2, r), b = this.nearest(to.x, to.z, 1.8, r); if (!a || !b) return null;
    const id = (p) => Math.round((p.z - Z0) / CELL) * NX + Math.round((p.x - X0) / CELL), S = id(a), T = id(b), C = this.cells, G = new Float32Array(NX * NZ).fill(1e9), P = new Int32Array(NX * NZ).fill(-1), shut = new Uint8Array(NX * NZ), heap = [], tx = T % NX, tz = (T / NX) | 0;
    const h = (n) => Math.hypot(n % NX - tx, ((n / NX) | 0) - tz), push = (n, f) => { heap.push([f, n]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top[1]; };
    G[S] = 0; push(S, h(S));
    while (heap.length) {
      const n = pop(); if (n === T) break; if (shut[n]) continue; shut[n] = 1; const x = n % NX, z = (n / NX) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const X = x + i, Z = z + j; if (X < 0 || Z < 0 || X >= NX || Z >= NZ) continue; const m = Z * NX + X; if (C[m] < r) continue; const g = G[n] + Math.hypot(i, j) * (1 + 0.9 * Math.max(0, 0.62 - C[m])); if (g < G[m]) { G[m] = g; P[m] = n; push(m, g + h(m)); } }
    }
    if (P[T] < 0 && S !== T) return null;
    let L = []; for (let n = T; n >= 0; n = P[n]) { L.push({ x: X0 + (n % NX) * CELL, z: Z0 + ((n / NX) | 0) * CELL }); if (n === S) break; } L.reverse(); L[0] = { x: from.x, z: from.z };
    const open = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.08); for (let i = 1; i < n; i++) if (this.free(p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n) < r - 0.005) return false; return true; };
    const out = [L[0]]; for (let i = 0; i < L.length - 1;) { let j = Math.min(L.length - 1, i + 60); while (j > i + 1 && !open(L[i], L[j])) j--; out.push(L[j]); i = j; }
    return soften(out);
  }
}

/** rounds the corners of a polyline and returns it evenly sampled, with running length */
export function soften(P, step = 0.05) {
  let L = P; for (let k = 0; k < 3; k++) { const Q = [L[0]]; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), c = Math.min(0.25, 0.45 / Math.max(l, 1e-6)); if (i) Q.push({ x: a.x + (b.x - a.x) * c, z: a.z + (b.z - a.z) * c }); if (i + 2 < L.length) Q.push({ x: b.x - (b.x - a.x) * c, z: b.z - (b.z - a.z) * c }); } Q.push(L[L.length - 1]); L = Q; }
  const out = [{ ...L[0], s: 0 }]; let s = 0, next = step;
  for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); while (next <= s + l && l > 0) { const t = (next - s) / l; out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, s: next }); next += step; } s += l; }
  const e = L[L.length - 1]; if (s - out[out.length - 1].s > 1e-4) out.push({ x: e.x, z: e.z, s }); out.total = s; return out;
}
