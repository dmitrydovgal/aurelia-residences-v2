import { rng, lerp } from '../engine/math.js';
import { BAYS, bayPath, PATTERNS, PENT, PENT_BAYS, terraceDepth } from './plan.js';

/* The glazing of a storey. No materials in here: the flat is assembled from it inside a worker. */
const ROOM = { living: 0, dining: 1, bedroom: 2, bath: 3, backL: 4, backM: 5, backR: 6 };

/** all bays of one storey: frames, sashes, sliding leaves, panels and panes */
export function windows(bags, { height = 3.10, depth = () => [1, 1], bays = BAYS, seed = 1, skipGlass = () => false, skipFrames = () => false, plan } = {}) {
  const r = rng(seed), F = bags.frame, H = height, sill = 0.10, head = H - 0.14;
  F.setBake(0.34, 0.08, 0.30);
  const bar = (q, w, out, inn, y0, y1, bevel = 0.006) => F.at(q.x, 0, q.z, () => F.box(-w / 2, y0, -inn, w / 2, y1, out, { bevel, skip: 'yY', bseg: 1 }), Math.atan2(q.nx, q.nz));
  bays.forEach((b, i) => {
    if (b.kind === 'none') return;
    const path = bayPath(b, 6, plan), a = path[0], z = path[path.length - 1]; let s = 0;
    path.forEach((q, k) => { if (k) s += Math.hypot(q.x - path[k - 1].x, q.z - path[k - 1].z); q.s = s; }); path.total = s;
    const W = s, room = roomOf(path[path.length >> 1]);
    if (!skipFrames(b, i)) {
      bar(a, 0.066, 0.075, 0.085, 0, H);
      const next = bays[(i + 1) % bays.length]; if (next.kind === 'none') bar(z, 0.066, 0.075, 0.085, 0, H);
      const rail = (y0, y1, o0, o1) => F.sweep(path, [{ o: o0, y: y0 }, { o: o1, y: y0 }, { o: o1, y: y1 }, { o: o0, y: y1 }]);
      rail(0, sill, -0.085, 0.070); rail(head, H, -0.085, 0.070);
    }
    if (b.kind === 'panel') { bags.panel.setBake(0.40, 0.08, 0.12).sweep(path, [{ o: 0.012, y: sill, n: [1, 0] }, { o: 0.012, y: head, n: [1, 0] }]); return; }
    const inset = (from, to, y0, y1, w, d0, d1) => { // sash: a rectangular frame inside the bay (straight bays only)
      const L = Math.hypot(z.x - a.x, z.z - a.z), tx = (z.x - a.x) / L, tz = (z.z - a.z) / L, ry = Math.atan2(a.nx, a.nz);
      const cx = a.x + tx * (from + to) / 2, cz = a.z + tz * (from + to) / 2, hw = (to - from) / 2;
      F.at(cx, 0, cz, () => {
        F.box(-hw, y0, d0, -hw + w, y1, d1, { bevel: 0.005, bseg: 1 }); F.box(hw - w, y0, d0, hw, y1, d1, { bevel: 0.005, bseg: 1 });
        F.box(-hw + w, y0, d0, hw - w, y0 + w, d1, { bevel: 0.005, bseg: 1, skip: 'xX' }); F.box(-hw + w, y1 - w, d0, hw - w, y1, d1, { bevel: 0.005, bseg: 1, skip: 'xX' });
      }, ry);
    };
    if (!skipFrames(b, i)) {
      if (b.kind === 'case') { F.sweep(path, [{ o: -0.05, y: 0.74 }, { o: 0.055, y: 0.74 }, { o: 0.055, y: 0.80 }, { o: -0.05, y: 0.80 }]); inset(0.045, W - 0.045, 0.805, head - 0.01, 0.052, -0.045, 0.040); }
      if (b.kind === 'slide') inset(0.03, W - 0.03, sill - 0.02, head + 0.01, 0.075, -0.045, 0.030);
    }
    if (skipGlass(b, i)) return;
    const [d0, d1] = depth(a), [e0, e1] = depth(z), g = bags.glass, rx = r(), ry = r();
    const base = g.count;
    path.forEach((q) => { const t = q.s / W; for (const y of [sill, head]) { g.color(rx, ry, room / 8, Math.min(1, W / 4)); g.setBake(lerp(d0, e0, t) / 4, lerp(d1, e1, t) / 4, 0.4, 1); g.v(q.x, y, q.z, q.nx, 0, q.nz, q.s, y); } });
    for (let k = 0; k + 1 < path.length; k++) { const q = base + k * 2; g.quad(q, q + 2, q + 3, q + 1); }
  });
}
function roomOf(q) {
  if (q.z > 0) return q.x < -1.15 ? ROOM.living : q.x < 4.55 ? ROOM.dining : q.z > 4.5 ? ROOM.bedroom : ROOM.bath;
  return q.x < -2.2 ? ROOM.backL : q.x < 3.6 ? ROOM.backM : ROOM.backR;
}

/** depth of the terrace in front of a point of the glass line, for this storey and for the one above */
export function depthLookup(L, p) {
  return (q) => { let b = 0, bd = 1e9; L.forEach((k, i) => { const d = (k.x - q.x) ** 2 + (k.z - q.z) ** 2; if (d < bd) { bd = d; b = i; } }); const s = L[b].s; return [terraceDepth(PATTERNS[p], s, L), terraceDepth(PATTERNS[(p + 1) % 4], s, L)]; };
}

/** glazing of the pavilion on the roof: `frame` and `glass` for the flat, `coreFrame` and `coreGlass` for the part around the lift */
export function pavilion(bags) {
  const r = rng(21), H = PENT.height;
  for (const core of [false, true]) {
    const bays = PENT_BAYS.filter((b) => !!b.core === core), g = bags[core ? 'coreGlass' : 'glass']; windows({ frame: bags[core ? 'coreFrame' : 'frame'] }, { height: H, bays, plan: PENT, skipGlass: () => true });
    for (const b of bays) { const P = bayPath(b, 6, PENT), k = g.count, rx = r(), ry = r(); let s = 0; g.setBake(0.25, (H - 0.1) / 8, 0, 1); P.forEach((q, i) => { if (i) s += Math.hypot(q.x - P[i - 1].x, q.z - P[i - 1].z); for (const y of [0.10, H - 0.14]) { g.color(rx, ry, 1, 0.3); g.v(q.x, y, q.z, q.nx, 0, q.nz, s, y); } }); for (let i = 0; i + 1 < P.length; i++) { const q = k + i * 2; g.quad(q, q + 2, q + 3, q + 1); } }
  }
}
