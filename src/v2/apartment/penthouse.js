import { Vector3 } from 'three';
import { rng, lerp } from '../engine/geo.js';
import { PENT, PENT_BAYS, POOL, BEDS, SUNBEDS, SUNBED_Z } from '../world/plan.js';
import { windows } from '../world/windows.js';
import { Kit, cushion, pillow, plate, planPath, roundRect, drape } from './kit.js';
import { P21, PLANS } from './homes.js';
import { wall, panels, rocker, gapLine, cove, downlight, fillet, portalX, portalZ, quad, leaf, handle, clear, soft, warm } from './shell.js';
import { fig, bush, beside, branches, bookStack, vase, tableLamp, art, rug } from './things.js';
import { sideboard, diningTable, chair, tubChair, bed, nightstand, bench, bathtub, basin, towel, tap, outdoorSeat, outdoorTable } from './furniture.js';

/*
 * Floor 21: the whole pavilion under the stone ring. Polished marble, smoked oak, black stone, bronze; a fire that burns between the
 * lounge and the dining room; bedroom and bath face the city behind the building. y = 0 is the finished floor, +z looks at the pool and the river.
 */
const PI = Math.PI, B = { bevel: 0.002, bseg: 1 }, V = (x, y, z) => new Vector3(x, y, z);
export const PH = 3.42, PLOW = 3.12;                              // ceiling in the trays, underside of the lowered frames
const { half: HX, front: FZ, back: BZ, rf: RF, rb: RB } = PENT, X = HX - 0.03, F = P21.fire;
const SWAP = { walnut: 'smoke', panel: 'smoke', oak: 'smoke', linen: 'boucle', stone: 'nero' };

/** rounded corners of the glass line, inset by i: front from the side to the river, back from the side to the city */
const front = (s, i, n = 16) => Array.from({ length: n + 1 }, (_, k) => { const a = k / n * PI / 2; return [s * (HX - RF + Math.cos(a) * (RF - i)), FZ - RF + Math.sin(a) * (RF - i)]; });
const rear = (s, i, n = 12) => Array.from({ length: n + 1 }, (_, k) => { const a = k / n * PI / 2; return [s * (HX - RB + Math.cos(a) * (RB - i)), BZ + RB - Math.sin(a) * (RB - i)]; });
const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * PI * 2));
const round = (cx, cz, r, n = 48) => ring(n, (a) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r]);

/** fluted oak: half-round staves with a shadow between them. dir as in panels() */
function flutes(k, dir, at, from, to, y0, y1, { pitch = 0.062, mat = 'smoke', seed = 1 } = {}) {
  const g = k.g(mat), r = rng(seed), n = Math.max(1, Math.round((to - from) / pitch)), w = (to - from) / n, s = dir === dir.toLowerCase() ? -1 : 1, x = dir.toLowerCase() === 'x', rows = [y0, y0 + 0.12, lerp(y0, y1, 0.33), lerp(y0, y1, 0.66), y1 - 0.12, y1];
  for (let i = 0; i < n; i++) { g.color(1, 1, 1, r()); const c = from + (i + 0.5) * w, R = w * 0.44, b = g.count, m = 6; for (const y of rows) for (let j = 0; j <= m; j++) { const a = -PI / 2 + PI * j / m, q = Math.sin(a) * R, o = Math.cos(a) * R * 0.62 + 0.006, nq = Math.sin(a), no = Math.cos(a); if (x) g.v(at + s * o, y, c + q, s * no, 0, nq, c + q, y); else g.v(c + q, y, at + s * o, nq, 0, s * no, c + q, y); }
    const flip = x ? s > 0 : s < 0; for (let e = 0; e + 1 < rows.length; e++) for (let j = 0; j < m; j++) { const a = b + e * (m + 1) + j; if (flip) g.quad(a, a + m + 1, a + m + 2, a + 1); else g.quad(a, a + 1, a + m + 2, a + m + 1); } }
  const f = k.g('gap'), t = 0.004; if (x) f.box(at - (s < 0 ? t : 0), y0, from, at + (s < 0 ? 0 : t), y1, to, { skip: s < 0 ? 'XyYzZ' : 'xyYzZ' }); else f.box(from, y0, at - (s < 0 ? t : 0), to, y1, at + (s < 0 ? 0 : t), { skip: s < 0 ? 'ZyYxX' : 'zyYxX' });
}

function shell(k) {
  const [w0, w1] = P21.wall, [d0, d1] = P21.door, H = PLOW, dh = 2.62;
  /* ---- floors ---- */
  k.in('living', () => k.flat('hall', [[-X, w1 - 0.1], ...front(-1, 0.03), ...front(1, 0.03).reverse(), [X, w1 - 0.1]], 0, { cell: 0.034 }));
  k.in('bedroom', () => { k.flat('chevron', [[1.6, w1 - 0.1], [X, w1 - 0.1], ...rear(1, 0.03), [1.6, BZ + 0.03]], 0, { cell: 0.036 }); k.g('brass').box(d0, 0, w1 - 0.112, d1, 0.003, w1 - 0.088, { skip: 'y' }); });
  k.in('bath', () => { k.flat('marblefloor', [[-2.2, w0], [1.6, w0], [1.6, BZ + 0.03], [-2.2, BZ + 0.03]], 0, { cell: 0.036 }); k.g('brass').box(1.588, 0, P21.bathDoor[0], 1.612, 0.003, P21.bathDoor[1], { skip: 'y' }); });

  /* ---- long wall towards the river: kitchen, lift, fluted oak, door to the bedroom ---- */
  k.in('kitchen', () => { k.upright('plaster', -X, w1, -3.62, w1, 0, H); });
  k.in('living', () => {
    // private lift: black stone around bronze doors
    const a = -3.62, b = -2.38, c = -3.5, d = -2.5, h = 2.52, n = k.g('nero'), o = { bevel: 0.003, bseg: 1, seg: 0.12 }; n.box(a, 0, w1, c, H, w1 + 0.05, o).box(d, 0, w1, b, H, w1 + 0.05, o).box(c, h, w1, d, H, w1 + 0.05, { ...o, grain: 'x' });
    panels(k, 'Z', w1 - 0.045, c + 0.004, d - 0.004, [1, 1], [0.01, h - 0.004], { mat: 'champagne', t: 0.03, seed: 2, gap: 0.006 }); k.g('gap').box(a, 0, w1 - 0.07, b, H, w1 - 0.06); k.g('glow').color(1, 1, 1, 0.4).box(c + 0.42, h + 0.09, w1 + 0.0502, d - 0.42, h + 0.105, w1 + 0.0506); rocker(k, b + 0.16, 1.08, w1 + 0.045);
    flutes(k, 'Z', w1, b, d0 - 0.06, 0.012, H, { seed: 3 }); flutes(k, 'Z', w1, d1 + 0.06, X, 0.012, H, { seed: 4 }); flutes(k, 'Z', w1, d0 - 0.06, d1 + 0.06, dh + 0.05, H, { seed: 5 });
    const g = k.g('bronze'); g.color(1, 1, 1, 0.5); portalZ(g, w0 - 0.012, w1 + 0.05, d0, d1, dh); gapLine(k, -X, w1, -7.2, w1);
  });
  k.in('bedroom', () => { wall(k, 'plaster', X, w0, 1.7, w0, 0, H, [{ a: X - d1, b: X - d0, h: dh }], { cell: 0.045 }); wall(k, 'plaster', 1.7, w0, 1.7, BZ + 0.03, 0, H, [{ a: w0 - P21.bathDoor[1], b: w0 - P21.bathDoor[0], h: 2.42 }], { cell: 0.045 }); gapLine(k, 1.7, w0, 1.7, P21.bathDoor[1] + 0.04); const g = k.g('bronze'); g.color(1, 1, 1, 0.7); portalX(g, 1.488, 1.712, P21.bathDoor[0], P21.bathDoor[1], 2.42); });
  k.in('bath', () => { wall(k, 'marblewall', 1.5, BZ + 0.03, 1.5, w0, 0, H, [{ a: P21.bathDoor[0] - BZ - 0.03, b: P21.bathDoor[1] - BZ - 0.03, h: 2.42 }], { cell: 0.045 }); k.upright('marblewall', 1.5, w0, -2.2, w0, 0, H, { s0: 9, cell: 0.045 }); k.upright('nerowall', -2.2, w0, -2.2, BZ + 0.03, 0, H, { s0: 14, cell: 0.045 }); });

  /* ---- the fire between lounge and dining room ---- */
  k.in('fire', () => {
    const { x0, x1, z0, z1 } = F, a = 1.12, b = 3.28, y0 = 0.42, y1 = 0.98, g = k.g('nero'), o = { seg: 0.10, bevel: 0.004, bseg: 1 };
    g.box(x0, 0, z0, x1, y0, z1, { ...o, grain: 'z', skip: 'yY' }).box(x0, y1, z0, x1, H, z1, { ...o, skip: 'Yy' }).box(x0, y0, z0, x1, y1, a, { ...o, skip: 'yY' }).box(x0, y0, b, x1, y1, z1, { ...o, skip: 'yY' });
    g.face(V(x0, y0, z1), V(x1, y0, z1), V(x1, y0, z0), V(x0, y0, z0), { seg: 0.1 }).face(V(x0, y1, z0), V(x1, y1, z0), V(x1, y1, z1), V(x0, y1, z1), { seg: 0.1 });
    const br = k.g('bronze'); for (const x of [x0 - 0.004, x1 - 0.016]) br.box(x, y1 - 0.018, a, x + 0.02, y1, b, { seg: 0.2 }).box(x, y0, a, x + 0.02, y0 + 0.012, b, { seg: 0.2 });
    const m = (x0 + x1) / 2, bl = k.g('black'); bl.box(m - 0.13, y0, a + 0.10, m + 0.13, y0 + 0.035, b - 0.10, { bevel: 0.004, bseg: 1 }); const r = rng(8), s = k.g('gap'); for (let i = 0; i < 90; i++) s.at(m + r.range(-0.10, 0.10), y0 + 0.04, r.range(a + 0.14, b - 0.14), () => s.lathe([{ r: 0.0001, y: -0.018 }, { r: r.range(0.014, 0.026), y: 0 }, { r: 0.0001, y: r.range(0.012, 0.022) }], 6), r() * 6);
    const fl = k.g('fire'); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const z = lerp(a + 0.16, b - 0.16, j / 4), w = (b - a - 0.32) / 4 * 1.12, x = m + (i - 1) * 0.045; fl.color(1, 1, 1, (i * 4 + j) / 12); fl.face(V(x, y0 + 0.03, z + w), V(x, y0 + 0.03, z), V(x, y0 + 0.47, z), V(x, y0 + 0.47, z + w), { uv: [0, 0, 1, 1] }); }
    for (let i = 0; i < 6; i++) k.ballLight([m, y0 + 0.17, lerp(a + 0.25, b - 0.25, i / 5)], 0.05, warm(46));
    gapLine(k, x0, z0, x0, z1); gapLine(k, x1, z0, x1, z1); k.block(m, (z0 + z1) / 2, x1 - x0, z1 - z0);
  });
  k.block(-0.1, -2.1, 4.6, 0.2); k.block(5.5, -2.1, 4.4, 0.2); k.block(-5.0, -2.1, 5.2, 0.2); k.block(1.6, (BZ + P21.bathDoor[0]) / 2, 0.2, P21.bathDoor[0] - BZ); k.block(1.6, (P21.bathDoor[1] + w0) / 2, 0.2, w0 - P21.bathDoor[1]); k.block(-5.0, -6.4, 5.4, 8.4);

  /* ---- ceilings: an oval over the lounge, a long tray over the table ---- */
  const dark = -1.5;
  k.in('living', () => {
    const cx = 3.05, cz = 2.45, A = 3.75, C = 3.45, oval = (d) => ring(72, (a) => { const c = Math.cos(a), s = Math.sin(a), e = 2 / 2.6; return [cx + Math.sign(c) * Math.abs(c) ** e * (A + d), cz + Math.sign(s) * Math.abs(s) ** e * (C + d)]; });
    cove(k, [[dark, w1], [dark, FZ - 0.03], ...front(1, 0.03).reverse(), [X, w1]], oval(0), 'ceiling', { y: H, top: PH, power: 44 }); k.flat('ceiling', oval(0.36), PH, { up: false, cell: 0.055 });
    for (const [x, z] of [[-1.0, -1.1], [0.9, -1.2], [2.7, -1.35], [4.4, -1.55], [6.1, -1.55]]) downlight(k, x, z, H, 40); downlight(k, -0.75, 5.6, H, 30); downlight(k, 6.75, 5.0, H, 18);
  });
  k.in('dining', () => {
    const inner = fillet([[-6.9, 3.15, 0.5], [-6.9, 6.2, 1.9], [-2.35, 6.2, 0.4], [-2.35, 3.15, 0.4]], 9);
    cove(k, [[-X, 2.5], ...front(-1, 0.03), [dark, FZ - 0.03], [dark, 2.5]], inner, 'ceiling', { y: H, top: PH, power: 34 }); k.flat('ceiling', fillet([[-7.25, 2.8], [-7.25, 6.55, 2.2], [-2.0, 6.55], [-2.0, 2.8]], 9), PH, { up: false, cell: 0.055 });
  });
  k.in('kitchen', () => { k.flat('ceiling', [[-X, w1], [-X, 2.5], [dark, 2.5], [dark, w1]], H, { up: false, cell: 0.05 }); for (const x of [-6.8, -5.7, -4.6]) downlight(k, x, -0.95, H, 104, { dir: [0, -0.88, -0.47], tone: clear }); downlight(k, -3.0, -1.0, H, 44); downlight(k, -2.6, 1.5, H, 38); downlight(k, -7.0, 1.8, H, 40, { tone: clear }); });
  k.in('bedroom', () => {
    const inner = fillet([[2.45, -3.0, 0.4], [6.9, -3.0, 0.4], [6.9, -9.8, 1.4], [2.45, -9.8, 0.4]], 9); cove(k, [[1.7, w0], [X, w0], ...rear(1, 0.03), [1.7, BZ + 0.03]], inner, 'ceiling', { y: H, top: PH, power: 34 });
    k.flat('ceiling', fillet([[2.1, -2.65], [7.25, -2.65], [7.25, -10.15, 1.6], [2.1, -10.15]], 9), PH, { up: false, cell: 0.06 }); downlight(k, 2.05, -5.0, H, 18); downlight(k, 2.05, -9.6, H, 18); downlight(k, 4.4, -2.55, H, 24); downlight(k, 6.0, -2.55, H, 24);
  });
  k.in('bath', () => { k.flat('ceiling', [[-2.2, w0], [1.5, w0], [1.5, BZ + 0.03], [-2.2, BZ + 0.03]], 2.92, { up: false, cell: 0.05 }); for (const [x, z, p] of [[-1.45, -3.2, 105], [0.6, -3.9, 100], [-1.25, -5.6, 100], [-1.25, -7.3, 100], [0.5, -6.6, 110], [-1.2, -9.2, 95], [0.6, -9.2, 95]]) downlight(k, x, z, 2.92, p); });

  /* ---- curtains ---- */
  const y0 = 0.018, y1 = H - 0.004, arc = (pts, a, b) => pts.slice(Math.round(a * (pts.length - 1)), Math.round(b * (pts.length - 1)) + 1);
  k.in('living', () => { drape(k.g('sheer'), arc(front(1, 0.30, 24), 0.0, 0.42), y0, y1, { seed: 3 }); drape(k.g('sheer'), [[7.38, -1.75], [7.38, -0.7]], y0, y1, { seed: 4 }); drape(k.g('sheer'), [[2.05, 6.70], [1.15, 6.70]], y0, y1, { seed: 5 }); });
  k.in('dining', () => { drape(k.g('sheer'), arc(front(-1, 0.30, 24), 0.55, 1), y0, y1, { seed: 6 }); });
  k.in('bedroom', () => { drape(k.g('sheer'), arc(rear(1, 0.30, 24), 0.18, 0.86), y0, y1, { seed: 7 }); drape(k.g('sheer'), [[7.38, -2.5], [7.38, -3.4]], y0, y1, { seed: 8 }); drape(k.g('sheer'), [[2.7, -10.28], [1.85, -10.28]], y0, y1, { seed: 9 }); });
  k.in('bath', () => { drape(k.g('sheer'), [[1.42, -10.28], [0.85, -10.28]], y0, y1 - 0.2, { seed: 10 }); drape(k.g('sheer'), [[-1.55, -10.28], [-2.12, -10.28]], y0, y1 - 0.2, { seed: 11 }); });

  /* ---- the glass wall from inside ---- */
  k.in('facade', () => {
    const bays = PENT_BAYS.filter((b) => !b.core).flatMap((b) => (b.kind !== 'slide' ? [b] : b.at[0] === -2.7 ? [{ ...b, at: [-2.7, 0.9], kind: 'fix' }] : [])); windows({ frame: k.g('frame'), glass: null }, { height: PENT.height, bays, plan: PENT, skipGlass: () => true });
    const line = (i) => planPath([[-HX + i, -2.1], ...front(-1, i), ...front(1, i).reverse(), ...rear(1, i), [-2.3, BZ + i]], false); k.g('gap').sweep(line(0.07), [{ o: 0, y: H, n: [1, 0] }, { o: 0, y: PENT.height, n: [1, 0] }]); k.g('frame').sweep(line(0.07), [{ o: 0.055, y: 0.0005, n: [1, 0] }, { o: 0.055, y: 0.004, n: [0, 1] }, { o: -0.14, y: 0.004, n: [0, 1] }]);
    const g = k.g('frame'), top = PENT.height - 0.132; leaf(g, -2.67, -0.865, 6.965, { y1: top }); g.box(-2.7, 0, 6.90, 0.9, 0.055, 7.075, { bevel: 0.004, bseg: 1, seg: 0.6 }); handle(k.g('black'), -2.67 + 0.038, 6.93);
    // inner walls close against a mullion
    for (const [x, z, w, d] of [[-HX + 0.10, -2.1, 0.10, 0.2], [HX - 0.10, -2.1, 0.10, 0.2], [1.6, BZ + 0.10, 0.2, 0.10], [-2.3, BZ + 0.10, 0.2, 0.10]]) k.g('frame').box(x - w, 0, z - d / 2, x + w, H, z + d / 2, { seg: 0.6 });
  });
  k.in('door', () => { leaf(k.g('frame'), -0.935, 0.87, 7.025, { y1: PENT.height - 0.132 }); handle(k.g('frame'), 0.87 - 0.038, 6.99); });
}

/* ------------------------------------------------------------ pieces of this flat only ------------------------------------------------------------ */

/** sofa bent around a round table: centre of the curve at the origin, opening towards −x */
function curvedSofa(k, R = 2.62, half = 0.98, mat = 'boucle') {
  const D = 0.98, arcs = (r0, r1, y0, y1, a0, a1, { rad = 0.06, puff = 0.02, seed = 1, n = 40, m = mat } = {}) => { // a cushion bent along the curve
    const g = k.g(m), from = g.mark(), P = 28, w = (r1 - r0) / 2, h = (y1 - y0) / 2, rm = (r0 + r1) / 2, ym = (y0 + y1) / 2, e = 2 / 5.5, L = (a1 - a0) * rm, c = Math.min(rad, h * 0.9), S = []; // rings along the curve: closed cap, rounded edge, body, and back
    S.push([0, 0.001, c], [0, 0.5, c]); for (let i = 0; i <= 5; i++) { const q = i / 5 * PI / 2; S.push([c * (1 - Math.cos(q)), 1, c * (1 - Math.sin(q))]); } const body = S.length; for (let i = 1; i < n; i++) S.push([c + (L - 2 * c) * i / n, 1, 0]); for (let i = body - 1; i >= 0; i--) S.push([L - S[i][0], S[i][1], S[i][2]]);
    g.patch(S.length - 1, P, (u, v) => { const [d, k1, ins] = S[Math.round(u * (S.length - 1))], q = v * 2 * PI, cs = Math.cos(q), sn = Math.sin(q), W = (w - ins) * k1, H1 = (h - ins) * k1, x = Math.sign(cs) * Math.abs(cs) ** e * W, t = d / L * 2 - 1, y = Math.sign(sn) * Math.abs(sn) ** e * H1 + (sn > 0 ? puff * h * 2 * (1 - (x / w) ** 2) * (1 - t ** 8) * k1 * Math.abs(sn) ** e : 0), a = a0 + d / rm, r = rm + x + 0.004 * Math.sin(a * 31 + seed) * k1; return [Math.cos(a) * r, ym + y + 0.003 * Math.sin(a * 23 + x * 9 + seed) * k1, Math.sin(a) * r]; }, { uv: (u, v) => [S[Math.round(u * (S.length - 1))][0], v * (w + h) * 4], wrapV: true, flip: true }); g.smooth(from, 1.3); };
  k.at(0, 0, 0, () => { const g = k.g('walnut'), P = []; for (let i = 0; i <= 40; i++) { const a = lerp(-half + 0.13, half - 0.13, i / 40); P.push([Math.cos(a) * (R + 0.38), Math.sin(a) * (R + 0.38)]); } for (let i = 40; i >= 0; i--) { const a = lerp(-half + 0.13, half - 0.13, i / 40); P.push([Math.cos(a) * (R - 0.36), Math.sin(a) * (R - 0.36)]); } g.extrude(P, 0, 0.07); });
  arcs(R - D / 2, R + D / 2, 0.065, 0.30, -half, half, { puff: 0 }); const n = 3; for (let i = 0; i < n; i++) { const a = lerp(-half, half, i / n), b = lerp(-half, half, (i + 1) / n), g = 0.003; arcs(R - D / 2 - 0.01, R + D / 2 - 0.20, 0.275, 0.455, a + g, b - g, { puff: 0.10, seed: i + 2, n: 24 }); }
  arcs(R + D / 2 - 0.25, R + D / 2 + 0.02, 0.22, 0.79, -half, half, { puff: 0.03, seed: 9, n: 48 });
  const pil = (m, a, s, tilt, seed) => k.at(Math.cos(a) * (R + 0.10), 0.47, Math.sin(a) * (R + 0.10), () => { const q = k.g(m); q.at(0, 0, 0, () => pillow(q, s, s, 0.16, { seed }), -PI / 2 - a + tilt, -0.42); }); pil('velvet', -0.74, 0.48, 0.1, 2); pil('linendark', -0.55, 0.42, -0.15, 3); pil('velvet', 0.70, 0.46, -0.12, 4);
  for (let i = 0; i < 7; i++) { const a = lerp(-half + 0.1, half - 0.1, i / 6); k.at(Math.cos(a) * R, 0, Math.sin(a) * R, () => k.block(0, 0, D, 0.92), -a); }
}

/** low round table of stone on a fluted drum */
function drumStone(k, R, h, mat, base = 'bronze') { plate(k.g(mat), round(0, 0, R, 56), h - 0.03, h, { r: 0.008, seg: 0.08 }); const g = k.g(base), N = Math.round(R * 60), from = g.mark(), q = R * 0.62; g.patch(N * 4, 5, (u, v) => { const a = u * 2 * PI, r = q + 0.010 * Math.abs(Math.sin(u * N * PI)) ** 0.7; return [Math.cos(a) * r, v * (h - 0.03), Math.sin(a) * r]; }, { uv: (u, v) => [u * q * 6.28, v * h], wrapU: true, flip: true }); g.smooth(from, 1.2); k.block(0, 0, R * 1.8, R * 1.8); }

/** concert grand in black lacquer, lid up. The keyboard looks towards −z, the straight side is −x */
function piano(k) {
  const W = 1.50, L = 2.05, w = W / 2, lac = () => k.g('lacquerblack'), P = [[-w, 0], [w, 0], [w, 0.62]]; for (let i = 1; i <= 26; i++) { const t = i / 26, a = 1 / (1 + Math.exp(-(t - 0.46) * 9)); P.push([lerp(w, -0.12, a), lerp(0.62, L - 0.24, t)]); } for (let i = 0; i <= 12; i++) { const a = i / 12 * PI; P.push([-0.435 + Math.cos(a) * 0.315, L - 0.24 + Math.sin(a) * 0.24]); }
  const y0 = 0.62, y1 = 0.98, path = planPath(P), g = lac(); g.sweep(path, [{ o: -0.012, y: y0, n: [0, -1] }, { o: 0, y: y0 + 0.012, n: [1, 0] }, { o: 0, y: y1 - 0.008, n: [1, 0] }, { o: -0.008, y: y1, n: [0, 1] }, { o: -0.035, y: y1, n: [0, 1] }, { o: -0.036, y: y1 - 0.004, n: [-1, 0] }, { o: -0.036, y: y0 + 0.22, n: [-1, 0] }], { closed: true }); const inner = path.map((p) => [p.x - p.nx * 0.034, p.z - p.nz * 0.034]); g.poly(path.map((p) => [p.x, p.z]), y0 + 0.004, { up: false }); k.g('brass').poly(inner, y0 + 0.23);
  const s = k.g('steel'); for (let i = 0; i < 26; i++) { const x = lerp(-w + 0.08, w - 0.10, i / 25), end = Math.min(...[L - 0.20]) - Math.max(0, (x + 0.15)) * 1.28; s.tube([[x, y0 + 0.262, 0.34], [x - 0.02, y0 + 0.262, Math.max(0.62, end)]], 0.0016, 4, { caps: false }); }
  // key bed, keys, fall board, music desk
  g.box(-w, 0.60, -0.30, w, 0.655, 0.02, { bevel: 0.006 }).box(-w, 0.655, -0.30, -w + 0.075, 0.775, 0.06, { bevel: 0.008 }).box(w - 0.075, 0.655, -0.30, w, 0.775, 0.06, { bevel: 0.008 }).box(-w + 0.075, 0.70, -0.045, w - 0.075, 0.94, -0.020, { bevel: 0.004 });
  const wk = k.g('paint'), n = 52, u = (W - 0.16) / n; wk.color(0.86, 0.845, 0.80); for (let i = 0; i < n; i++) wk.box(-w + 0.08 + i * u + 0.0006, 0.675, -0.255, -w + 0.08 + (i + 1) * u - 0.0006, 0.694, -0.046, { bevel: 0.0012, bseg: 1 }); const bk = k.g('black'); for (let i = 0; i < n - 1; i++) if (![2, 6].includes((i + 5) % 7)) { const x = -w + 0.08 + (i + 1) * u; bk.box(x - 0.0055, 0.690, -0.165, x + 0.0055, 0.706, -0.046, { bevel: 0.002, bseg: 1 }); }
  g.at(0, y1 + 0.005, 0.26, () => g.box(-0.36, 0, -0.008, 0.36, 0.24, 0.008, { bevel: 0.004 }), 0, 0.30);
  // lid: the outline again, turned about the straight side
  g.at(-w, y1 + 0.012, 0, () => plate(g, P.filter((p) => p[1] >= 0).map(([x, z]) => [x + w, Math.max(0.30, z)]), 0, 0.018, { r: 0.004 }), 0, 0, 0.62); g.box(-w, y1, 0.0, w, y1 + 0.018, 0.30, { bevel: 0.004 }); bk.tube([[0.52, y1 - 0.02, 0.62], [0.36, y1 + 0.70, 0.62]], 0.008, 8);
  for (const [x, z] of [[-w + 0.14, 0.05], [w - 0.14, 0.05], [-0.42, L - 0.34]]) { g.at(x, 0, z, () => g.lathe([{ r: 0.03, y: 0.05 }, { r: 0.040, y: 0.10 }, { r: 0.052, y: 0.42 }, { r: 0.075, y: 0.60 }, { r: 0.075, y: 0.625 }], 20)); k.at(x, 0, z, () => k.g('brass').cylinder(0.026, 0, 0.05, 16)); }
  g.box(-0.05, 0.12, 0.26, -0.02, 0.62, 0.29).box(0.02, 0.12, 0.26, 0.05, 0.62, 0.29).box(-0.09, 0.08, 0.20, 0.09, 0.13, 0.31, { bevel: 0.004 }); for (const x of [-0.05, 0, 0.05]) k.g('brass').box(x - 0.012, 0.10, 0.10, x + 0.012, 0.112, 0.21, { bevel: 0.004, bseg: 1 });
  k.at(0, 0, -0.72, () => { for (const x of [-0.30, 0.30]) for (const z of [-0.13, 0.13]) lac().box(x - 0.018, 0, z - 0.018, x + 0.018, 0.43, z + 0.018, { bevel: 0.003 }); lac().box(-0.36, 0.40, -0.175, 0.36, 0.44, 0.175, { bevel: 0.004 }); k.at(0, 0.44, 0, () => cushion(k.g('leather'), 0.71, 0.07, 0.34, { r: 0.028, puff: [0.002, 0.008, 0.002], n: 12 })); k.block(0, 0, 0.72, 0.36); }); k.block(0, 0.55, W, 1.7); k.block(-0.4, 1.6, 0.7, 0.9);
}

/** bronze arc lamp */
function arcLamp(k, reach = 1.7, h = 2.15, power = 90) { const g = k.g('brass'); k.g('nero').cylinder(0.17, 0, 0.07, 40, { bevel: 0.006 }); const P = [[0, 0.07, 0], [0, 1.0, 0]]; for (let i = 1; i <= 18; i++) { const a = PI - i / 18 * PI * 0.80; P.push([reach * 0.55 + Math.cos(a) * reach * 0.55, 1.0 + Math.sin(a) * (h - 1.0), 0]); } g.tube(P, 0.011, 12); const e = P[P.length - 1]; k.at(e[0], e[1] - 0.10, 0, () => { k.g('bronze').lathe([{ r: 0.19, y: 0 }, { r: 0.185, y: 0.05 }, { r: 0.13, y: 0.13 }, { r: 0.03, y: 0.17 }, { r: 0.0001, y: 0.172 }], 40); k.g('glow').color(1, 1, 1, 0.7).disc(0.175, 0.03, 32, -1); k.spotLight([0, 0.022, 0], [0, -1, 0], 0.09, soft(power * 0.45), 0.85, 0.30); }); k.block(0, 0, 0.3, 0.3); }

/** a cloud of glass globes on fine cords */
function globes(k, list, ceil, power) { for (const [x, y, z, r] of list) k.at(x, 0, z, () => { const g = k.g('glow'); g.color(1, 1, 1, 0.34).lathe(Array.from({ length: 13 }, (_, i) => { const a = -PI / 2 + i / 12 * PI; return { r: Math.max(0.0001, Math.cos(a) * r), y: y + Math.sin(a) * r }; }), 28); k.g('brass').cylinder(r * 0.34, y + r * 0.93, y + r + 0.035, 20); k.g('black').tube([[0, y + r + 0.03, 0], [0, ceil, 0]], 0.0015, 5, { caps: false }); k.ballLight([0, y, 0], r, soft(power * (0.075 / r) ** 2)); }); }

/* ------------------------------------------------------------ rooms ------------------------------------------------------------ */

function lounge(k) {
  k.in('living', () => {
    const cx = 2.05, cz = 2.15; k.at(cx, 0.001, cz, () => { const g = k.g('rugnight'), from = g.mark(); g.patch(72, 20, (u, v) => { const a = u * 2 * PI, r = 1.98 * Math.max(0.001, v); return [Math.cos(a) * r, 0.015 * Math.min(1, (1 - v) * 60) + 0.0016 * Math.sin(r * 7 + a * 3), Math.sin(a) * r]; }, { uv: (u, v, p) => [p[0], p[2]], wrapU: true }); g.smooth(from, 1.5); });
    k.at(cx, 0.010, cz, () => curvedSofa(k));
    k.at(1.72, 0.016, 1.86, () => { drumStone(k, 0.56, 0.32, 'nero'); k.at(-0.14, 0.32, -0.12, () => { const h = bookStack(k, 2, 3, 0.36, 0.27); k.at(0.02, h, 0, () => vase(k, 'dish', 0.075, 0.045, 'brass')); }, 0.3); k.at(0.24, 0.32, 0.16, () => vase(k, 'bowl', 0.13, 0.075, 'stoneware', [0.30, 0.27, 0.24])); });
    k.at(2.50, 0.016, 2.66, () => { drumStone(k, 0.36, 0.43, 'marble'); k.at(0, 0.43, 0, () => { vase(k, 'drop', 0.085, 0.25, 'stoneware', [0.95, 0.90, 0.82]); branches(k, { y: 0.22, h: 0.62, n: 7, seed: 81, leaves: 16, spread: 0.36 }); }); });
    k.at(0.62, 0, 4.50, () => tubChair(k, 'velvet'), PI * 0.80); k.at(0.62, 0, -0.18, () => tubChair(k, 'velvet'), PI * 0.20);
    k.at(5.15, 0, -0.42, () => arcLamp(k), PI * 0.80);
    // long cabinet and the large painting
    k.at(5.55, 0, -1.70, () => { sideboard(k, 3.0, 0.46, 0.60, { top: 'nero', doors: 4 }); k.at(1.14, 0.60, 0, () => tableLamp(k, { h: 0.60, r: 0.18, power: 13 })); k.at(-0.30, 0.60, 0.02, () => bookStack(k, 3, 5, 0.32, 0.24)); k.at(-1.10, 0.60, 0, () => { vase(k, 'tall', 0.11, 0.40, 'stoneware', [0.36, 0.33, 0.30]); branches(k, { y: 0.34, h: 0.75, n: 6, seed: 83, leaves: 15, back: 0.20 }); }); k.at(0.35, 0.60, 0.03, () => vase(k, 'bowl', 0.14, 0.08, 'brass')); });
    k.at(5.55, 1.78, -1.955, () => art(k, 5, 2.30, 1.44, { frame: 'black', t: 0.05 })); k.rectLight([5.55, 2.72, -1.72], [1.0, 0, 0], [0, 0.008, -0.010], soft(26)); k.g('brass').box(4.55, 2.715, -1.735, 6.55, 2.735, -1.705, { bevel: 0.004, bseg: 1 }); for (const x of [4.9, 6.2]) k.g('brass').tube([[x, 2.725, -1.94], [x, 2.725, -1.73]], 0.006, 8);
    k.at(5.72, 0, 3.95, () => piano(k), 0.38);
    k.at(7.05, 0, 1.05, () => fig(k, { h: 2.45, seed: 91, r0: 0.27, ph: 0.50, stems: 4, leaves: 22, size: 0.38, mat: 'concrete', shape: 1 })); k.block(7.05, 1.05, 0.58, 0.58); k.at(6.52, 0, 0.62, () => bush(k, { h: 0.85, seed: 92, r0: 0.20, ph: 0.34, leaves: 48, W: 0.085, ok: beside(0.53, 0.43, 0.27, 0.50) })); k.block(6.52, 0.62, 0.42, 0.42);
    k.at(-1.0, 0, -1.72, () => { const g = k.g('nero'); plate(g, roundRect(-0.62, -0.17, 0.62, 0.17, 0.02, 3), 0.80, 0.83, { r: 0.006, seg: 0.09, turn: true }); for (const x of [-0.42, 0.42]) k.at(x, 0, 0, () => { const b = k.g('bronze'); b.cylinder(0.10, 0, 0.80, 36); }); k.at(-0.28, 0.83, 0, () => { vase(k, 'jar', 0.12, 0.23, 'stoneware', [0.9, 0.85, 0.78]); branches(k, { y: 0.20, h: 0.70, n: 6, seed: 87, leaves: 15, spread: 0.36, back: 0.15 }); }); k.at(0.30, 0.83, 0, () => bookStack(k, 2, 4, 0.27, 0.2)); k.block(0, 0, 1.24, 0.36); });
  });
}

function dining(k) {
  k.in('dining', () => {
    k.at(-4.62, 0, 4.66, () => {
      diningTable(k, 3.3, 1.20); for (const x of [-1.08, -0.36, 0.36, 1.08]) { k.at(x, 0, -0.80, () => chair(k, { mat: 'velvet' }), 0.03 * x); k.at(x, 0, 0.80, () => chair(k, { mat: 'velvet' }), PI - 0.03 * x); } k.at(-1.84, 0, 0, () => chair(k, { mat: 'velvet' }), PI / 2); k.at(1.84, 0, 0, () => chair(k, { mat: 'velvet' }), -PI / 2);
      k.at(0, 0.748, 0, () => { vase(k, 'bowl', 0.21, 0.11, 'nero'); branches(k, { y: 0.07, h: 0.40, n: 9, seed: 95, leaves: 14, spread: 0.42 }); }); for (const [x, h] of [[-0.72, 0.24], [-0.62, 0.17], [0.66, 0.24], [0.76, 0.17]]) k.at(x, 0.748, 0.02, () => { k.g('brass').lathe([{ r: 0.034, y: 0 }, { r: 0.034, y: 0.006 }, { r: 0.008, y: 0.014 }, { r: 0.007, y: h - 0.02 }, { r: 0.017, y: h - 0.006 }, { r: 0.017, y: h }, { r: 0.0001, y: h }], 24); k.g('paper').color(1.2).cylinder(0.010, h, h + 0.17, 12); });
    });
    const r = rng(12); globes(k, Array.from({ length: 11 }, (_, i) => [-4.62 + (i - 5) * 0.255 + r.range(-0.03, 0.03), 1.86 + 0.46 * r(), 4.66 + r.range(-0.17, 0.17), [0.055, 0.085, 0.068][i % 3]]), PH, 34); k.g('bronze').box(-6.05, PH - 0.022, 4.56, -3.19, PH, 4.76, { bevel: 0.004 });
  });
}

function kitchen(k) {
  k.in('kitchen', () => {
    /* wall of bronze and smoked oak with a lit niche of black stone */
    const z0 = P21.wall[1], D = 0.64, T = PLOW - 0.004, a = -7.2, b = -3.72, n0 = -6.05, n1 = -4.55, at = (fn) => k.at(0, 0, z0, fn);
    at(() => {
      k.g('gap').box(a + 0.004, 0, 0, n0, T, D - 0.024).box(n1, 0, 0, b - 0.004, T, D - 0.024).box(n0, 0, 0, n1, 0.86, D - 0.024).box(n0, 1.62, 0, n1, T, D - 0.024);
      panels(k, 'Z', D - 0.022, a, n0, [1, 1], [0.08, 2.36, T], { mat: 'bronze', seed: 11 }); panels(k, 'Z', D - 0.022, n1, b, [1.35], [0.08, 0.62], { mat: 'bronze', seed: 12 }); panels(k, 'Z', D - 0.022, n1, b, [1], [1.92, 2.36, T], { mat: 'bronze', seed: 13 }); panels(k, 'Z', D - 0.022, n0, n1, [1, 1, 1], [0.08, 0.47, 0.855], { mat: 'panel', seed: 14 }); panels(k, 'Z', D - 0.022, n0, n1, [1, 1], [1.625, 2.36, T], { mat: 'bronze', seed: 15 });
      k.g('bronze').box(a - 0.018, 0, 0, a, T, D, { seg: 0.3 }).box(b, 0, 0, b + 0.018, T, D, { seg: 0.3 });
      for (const [y0, y1] of [[0.625, 1.265], [1.275, 1.915]]) { k.g('darkglass').box(n1 + 0.004, y0, D - 0.03, b - 0.004, y1, D - 0.001, { ...B, seg: 0.2 }); k.g('brass').tube([[n1 + 0.10, y1 - 0.075, D + 0.036], [b - 0.10, y1 - 0.075, D + 0.036]], 0.0075, 10).tube([[n1 + 0.14, y1 - 0.075, D + 0.036], [n1 + 0.14, y1 - 0.075, D - 0.002]], 0.005, 8).tube([[b - 0.14, y1 - 0.075, D + 0.036], [b - 0.14, y1 - 0.075, D - 0.002]], 0.005, 8); }
      const m = (a + n0) / 2; for (const x of [m - 0.04, m + 0.04]) k.g('brass').box(x - 0.008, 0.9, D, x + 0.008, 1.9, D + 0.026, { bevel: 0.003, bseg: 1 });
      const nr = k.g('nero'), o = { bevel: 0.003, seg: 0.09, bseg: 1 }; nr.box(n0, 0.86, 0, n1, 0.90, D + 0.004, { ...o, grain: 'x' }).box(n0, 0.90, 0, n1, 1.62, 0.02, { ...o, grain: 'x' }).box(n0, 0.90, 0.02, n0 + 0.02, 1.62, D - 0.02, o).box(n1 - 0.02, 0.90, 0.02, n1, 1.62, D - 0.02, o).box(n0, 1.60, 0.02, n1, 1.62, D - 0.02, { ...o, grain: 'x' });
      k.g('glow').color(1, 1, 1, 0.6).box(n0 + 0.03, 1.592, 0.10, n1 - 0.03, 1.598, 0.118); for (let i = 0; i < 3; i++) k.rectLight([n0 + (i + 0.5) * 0.5, 1.588, 0.109], [0.23, 0, 0], [0, 0, 0.012], clear(34));
      k.at(-5.72, 0.90, 0.28, () => { const g = k.g('steel'); g.box(-0.16, 0, -0.17, 0.16, 0.36, 0.15, { bevel: 0.012 }); k.g('black').box(-0.13, 0.03, 0.15, 0.13, 0.05, 0.24, { bevel: 0.004 }).box(-0.05, 0.19, 0.15, 0.05, 0.24, 0.23, { bevel: 0.006 }); }); for (const [x, h] of [[-5.32, 0.31], [-5.21, 0.29], [-5.11, 0.32]]) k.at(x, 0.90, 0.22, () => k.g('darkglass').lathe([{ r: 0.034, y: 0 }, { r: 0.036, y: 0.01 }, { r: 0.036, y: h * 0.62 }, { r: 0.014, y: h * 0.78 }, { r: 0.013, y: h }, { r: 0.0001, y: h }], 20)); k.at(-4.80, 0.90, 0.25, () => vase(k, 'jar', 0.095, 0.18, 'stoneware', [0.85, 0.80, 0.74]));
      k.block((a + b) / 2, D / 2, b - a, D + 0.02);
    });
    /* island: one block of black stone, the bar side cut back over fluted oak */
    k.at(-5.35, 0, 0.55, () => {
      const L = 3.3, W = 1.20, h = 0.92, t = 0.06, g = k.g('nero'), o = { bevel: 0.004, seg: 0.09, bseg: 1 }, a0 = -1.05, a1 = -0.40, c0 = -0.44, c1 = -0.04;
      g.box(-L / 2, h - t, -W / 2, a0, h, W / 2, { ...o, grain: 'x', skip: 'X' }).box(a1, h - t, -W / 2, L / 2, h, W / 2, { ...o, grain: 'x', skip: 'x' }).box(a0, h - t, -W / 2, a1, h, c0, { ...o, grain: 'x', skip: 'xX', bevel: 0 }).box(a0, h - t, c1, a1, h, W / 2, { ...o, grain: 'x', skip: 'xX', bevel: 0 }).box(-L / 2, 0, -W / 2, -L / 2 + t, h - t, W / 2, { ...o, skip: 'Y' }).box(L / 2 - t, 0, -W / 2, L / 2, h - t, W / 2, { ...o, skip: 'Y' });
      const s = k.g('brass'), y0 = h - t - 0.20, y1 = h - t; s.face(V(a0, y0, c1), V(a1, y0, c1), V(a1, y0, c0), V(a0, y0, c0), { seg: 0.1 }).face(V(a0, y0, c0), V(a1, y0, c0), V(a1, y1, c0), V(a0, y1, c0), { seg: 0.1 }).face(V(a1, y0, c1), V(a0, y0, c1), V(a0, y1, c1), V(a1, y1, c1), { seg: 0.1 }).face(V(a0, y0, c1), V(a0, y0, c0), V(a0, y1, c0), V(a0, y1, c1), { seg: 0.1 }).face(V(a1, y0, c0), V(a1, y0, c1), V(a1, y1, c1), V(a1, y1, c0), { seg: 0.1 }); k.at((a0 + a1) / 2, h, c1 + 0.06, () => tap(k, { h: 0.38, reach: 0.22 }), PI);
      k.g('gap').box(-L / 2 + t, 0, -W / 2 + 0.05, L / 2 - t, 0.08, 0.20).box(-L / 2 + t, 0.08, -W / 2 + 0.024, L / 2 - t, h - t - 0.001, 0.215, { skip: 'yYZ' }); k.in('kitchen', () => { panels(k, 'z', -W / 2 + 0.024, -L / 2 + t, L / 2 - t, [1, 1, 1, 1], [0.085, 0.47, h - t - 0.004], { seed: 21 }); flutes(k, 'Z', 0.215, -L / 2 + t, L / 2 - t, 0.004, h - t, { seed: 22 }); });
      k.g('darkglass').box(0.30, h, -0.46, 1.16, h + 0.005, 0.02, { bevel: 0.002, bseg: 1, seg: 0.12 }); k.at(0.0, h, 0.22, () => { vase(k, 'tall', 0.10, 0.34, 'stoneware', [0.30, 0.27, 0.25]); branches(k, { y: 0.29, h: 0.85, n: 7, seed: 97, leaves: 17, spread: 0.44, size: 0.085 }); }); k.at(-1.35, h, 0.15, () => vase(k, 'bowl', 0.17, 0.09, 'stoneware', [0.78, 0.73, 0.66])); k.at(1.36, h, 0.22, () => bookStack(k, 2, 2, 0.25, 0.19), 0.2); k.block(0, 0, L, W);
      { const y = 2.02, a = 1.32; k.g('bronze').box(-a, y, -0.024, a, y + 0.05, 0.024, { bevel: 0.003, bseg: 1, seg: 0.2 }); for (const x of [-1.0, 1.0]) k.g('black').tube([[x, y + 0.05, 0], [x, PLOW, 0]], 0.0016, 5, { caps: false }).tube([[x, PLOW - 0.014, 0], [x, PLOW, 0]], 0.03, 20); k.g('glow').color(1, 1, 1, 0.8).box(-a + 0.012, y - 0.0012, -0.016, a - 0.012, y + 0.001, 0.016, { skip: 'Y' }); for (let i = 0; i < 4; i++) { const x = -a + (i + 0.5) * a / 2; k.rectLight([x, y - 0.003, 0], [a / 4, 0, 0], [0, 0, 0.014], clear(38)); k.rectLight([x, y + 0.053, 0], [-a / 4, 0, 0], [0, 0, 0.014], clear(24)); } }
    });
    for (const x of [-6.45, -5.72, -4.98, -4.25]) k.at(x, 0, 1.42, () => chair(k, { mat: 'leather', h: 0.665, back: 0.20, legs: 'black', foot: true }), PI);
  });
}

function bedroom(k) {
  k.in('bedroom', () => {
    const zc = -7.1;
    k.at(1.70, 0, zc, () => {
      { // wall of padded velvet panels behind the bed
        const W = 4.4, n = 7, H = 2.45, w = W / n; for (let i = 0; i < n; i++) k.at(-W / 2 + w * (i + 0.5), 0.10, 0.045, () => { const g = k.g('velvet'), from = g.mark(), e = 2 / 7; g.patch(12, 26, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1, p = ((1 - Math.abs(x) ** 7) * (1 - Math.abs(y) ** 22)); return [x * (w / 2 - 0.004), (y + 1) / 2 * H, -0.04 + 0.075 * Math.max(0, p) ** e]; }, { uv: (u, v) => [u * w, v * H] }); g.smooth(from, 1.4); }); const b = k.g('bronze'); b.box(-W / 2 - 0.02, 0.0, 0, -W / 2, H + 0.12, 0.09, { seg: 0.3 }).box(W / 2, 0, 0, W / 2 + 0.02, H + 0.12, 0.09, { seg: 0.3 }).box(-W / 2, H + 0.10, 0, W / 2, H + 0.12, 0.09, { seg: 0.3 }).box(-W / 2, 0, 0, W / 2, 0.10, 0.05, { seg: 0.3 });
        k.g('glow').color(1, 1, 1, 0.5).box(-W / 2 + 0.05, H + 0.123, 0.02, W / 2 - 0.05, H + 0.128, 0.04); for (let i = 0; i < 4; i++) k.rectLight([-W / 2 + (i + 0.5) * W / 4, H + 0.135, 0.035], [W / 8 - 0.02, 0, 0], [0, 0, -0.012], soft(26)); }
      k.at(0, 0, 0.115, () => bed(k)); for (const s of [-1, 1]) k.at(s * 1.42, 0, 0.09, () => { nightstand(k, 0.62, 0.42, 0.32, 0.22); });
      for (const s of [-1, 1]) globes(k, [[s * 1.42, 1.18, 0.34, 0.075]], PH, 88); k.at(-1.52, 0.554, 0.26, () => bookStack(k, 2, 4, 0.19, 0.14)); k.at(1.50, 0.554, 0.26, () => vase(k, 'drop', 0.05, 0.16, 'stoneware', [0.8, 0.75, 0.68]));
    }, PI / 2);
    k.at(3.55, 0.001, zc, () => rug(k, 'ruglight', 3.6, 3.7)); k.at(4.34, 0.014, zc, () => bench(k, 1.6), PI / 2);
    k.at(6.05, 0, -9.05, () => tubChair(k, 'boucle'), -PI * 0.32); k.at(6.55, 0, -7.65, () => tubChair(k, 'boucle'), -PI * 0.62); k.at(6.65, 0, -8.45, () => { drumStone(k, 0.26, 0.46, 'marble'); k.at(0, 0.46, 0, () => vase(k, 'jar', 0.07, 0.14, 'stoneware', [0.42, 0.38, 0.34])); });
    // dressing wall beside the door: glass doors, lit from within
    k.at(5.52, 0, P21.wall[0], () => {
      const W = 3.7, D = 0.60, H = 2.62, n = 5, w = W / n, o = { ...B, seg: 0.2 }; const g = k.g('walnut'); g.color(1, 1, 1, 0.5).box(-W / 2, 0, 0, W / 2, 0.08, D - 0.03, o).box(-W / 2, H - 0.05, 0, W / 2, H, D, o); for (let i = 0; i <= n; i++) { const x = -W / 2 + i * w; g.color(1, 1, 1, i / n).box(x - 0.014, 0.08, 0, x + 0.014, H - 0.05, D - 0.03, o); } g.color(0.8, 0.8, 0.8, 0.3).box(-W / 2, 0.08, 0.004, W / 2, H - 0.05, 0.016, { ...o, skip: 'zxXyY' });
      const r = rng(77), cols = [[0.52, 0.47, 0.40], [0.09, 0.09, 0.10], [0.30, 0.24, 0.18], [0.62, 0.58, 0.52], [0.13, 0.17, 0.15], [0.34, 0.33, 0.33]];
      for (let i = 0; i < n; i++) { const x0 = -W / 2 + i * w + 0.02, x1 = x0 + w - 0.04; g.color(1, 1, 1, 0.2 + i * 0.1).box(x0, 0.60, 0.016, x1, 0.625, D - 0.06, o).box(x0, 2.16, 0.016, x1, 2.18, D - 0.06, o); if (i % 2 === 0) for (const y of [0.24, 0.42]) g.box(x0, y, D - 0.10, x1, y + 0.165, D - 0.07, o); else k.at((x0 + x1) / 2, 0.08, 0.28, () => { for (const s of [-0.13, 0.13]) k.g(i === 1 ? 'leather' : 'linendark').at(s, 0, 0, () => cushion(k.g(i === 1 ? 'leather' : 'linendark'), 0.22, 0.17, 0.34, { r: 0.04, puff: [0.01, 0.01, 0.01], n: 8, seed: i })); });
        k.g('brass').tube([[x0, 2.05, 0.28], [x1, 2.05, 0.28]], 0.010, 10); const m = i === 2 ? 6 : 9; for (let j = 0; j < m; j++) { const x = lerp(x0 + 0.06, x1 - 0.06, (j + 0.5 * r()) / (m - 0.5)), L = r.range(0.72, 1.25), c = r.pick(cols); k.at(x, 2.0, 0.28, () => { const q = k.g('cotton'); q.color(c[0], c[1], c[2]); const from = q.mark(); q.patch(10, 8, (u, v) => { const a = u * 2 * PI, y = -v * L, sh = Math.min(1, v * 9); return [Math.cos(a) * 0.017 * (0.5 + 0.5 * sh) + 0.004 * Math.sin(v * 7 + j), y - (1 - sh) * 0.02 + (1 - sh) * 0.05 * (1 - Math.abs(Math.sin(a))), Math.sin(a) * (0.05 + 0.17 * sh ** 0.6) * (1 + 0.06 * v)]; }, { uv: (u, v) => [u * 0.8, v * L], wrapU: true, flip: false }); q.smooth(from, 2); }); }
        for (let j = 0; j < 2; j++) k.at(lerp(x0, x1, 0.28 + j * 0.46), 2.18, 0.28, () => { for (let e = 0; e < 2; e++) k.at(0, e * 0.055, 0, () => { const q = k.g('cotton'); q.color(...cols[(i + j * 2 + e) % 6]); cushion(q, 0.27, 0.055, 0.32, { r: 0.02, n: 6, puff: [0.002, 0.003, 0.002] }); }); });
        k.g('glow').color(1, 1, 1, 0.5).box(x0, H - 0.056, D - 0.09, x1, H - 0.050, D - 0.075); k.rectLight([(x0 + x1) / 2, H - 0.06, D - 0.083], [w / 2 - 0.04, 0, 0], [0, 0, 0.012], soft(46)); }
      const f = k.g('bronze'); for (let i = 0; i < n; i++) { const x0 = -W / 2 + i * w + 0.003, x1 = x0 + w - 0.006, z = D - 0.026, t = 0.022; f.box(x0, 0.085, z, x0 + t, H - 0.055, D, o).box(x1 - t, 0.085, z, x1, H - 0.055, D, o).box(x0 + t, 0.085, z, x1 - t, 0.085 + t, D, { ...o, skip: 'xX' }).box(x0 + t, H - 0.055 - t, z, x1 - t, H - 0.055, D, { ...o, skip: 'xX' }); } k.block(0, D / 2, W, D);
    }, PI);
    k.at(2.35, 0, -9.95, () => fig(k, { h: 1.9, seed: 99, r0: 0.22, ph: 0.40, stems: 3, leaves: 16, size: 0.33, mat: 'concrete', shape: 1 })); k.block(2.35, -9.95, 0.46, 0.46);
  });
}

function bathroom(k) {
  k.in('bath', () => {
    /* vanity on the core side: black stone top, two bowls, a mirror washed with light; faces +x */
    k.at(-2.2, 0, -6.45, () => {
      const L = 2.5, D = 0.52; k.g('gap').box(-L / 2 + 0.004, 0.485, 0, L / 2 - 0.004, 0.80, D - 0.022); panels(k, 'Z', D - 0.022, -L / 2, L / 2, [1, 1, 1], [0.48, 0.775], { seed: 31 }); k.g('walnut').color(1, 1, 1, 0.3).box(-L / 2, 0.478, 0, L / 2, 0.486, D - 0.022, { seg: 0.2, grain: 'x' }).box(-L / 2 - 0.016, 0.478, 0, -L / 2, 0.80, D, { ...B, seg: 0.16 }).box(L / 2, 0.478, 0, L / 2 + 0.016, 0.80, D, { ...B, seg: 0.16 });
      k.g('marble').box(-L / 2 - 0.016, 0.80, 0, L / 2 + 0.016, 0.85, D + 0.01, { bevel: 0.003, seg: 0.07, grain: 'x' }); for (const s of [-0.62, 0.62]) { k.at(s, 0.85, 0.26, () => basin(k)); k.at(s, 1.12, 0.0, () => { const g = k.g('brass'); g.tube([[0, 0, 0.01], [0, 0, 0.17], [0, -0.012, 0.185], [0, -0.03, 0.188]], 0.0105, 12); g.at(0, 0, 0.012, () => g.cylinder(0.028, 0, 0.008, 24), 0, PI / 2); g.at(0.12, 0, 0.012, () => g.cylinder(0.022, 0, 0.034, 24), 0, PI / 2); }); }
      k.g('mirror').face(V(-L / 2, 1.28, 0.045), V(L / 2, 1.28, 0.045), V(L / 2, 2.46, 0.045), V(-L / 2, 2.46, 0.045), { uv: [0, 0, 1, 1] }); k.in('halo', () => { k.g('black').box(-L / 2, 1.28, 0.03, L / 2, 2.46, 0.0445, { skip: 'zZ' }); k.g('glow').color(1, 1, 1, 0.6).box(-L / 2 + 0.03, 1.31, 0.018, L / 2 - 0.03, 2.43, 0.029, { skip: 'zZ' }); });
      for (const [c, u, v] of [[[0, 2.442, 0.022], [L / 2 - 0.05, 0, 0], [0, 0, -0.010]], [[0, 1.298, 0.022], [L / 2 - 0.05, 0, 0], [0, 0, 0.010]]]) k.rectLight(c, u, v, soft(80)); k.rectLight([-L / 2 + 0.018, 1.87, 0.022], [0, 0.54, 0], [0, 0, 0.010], soft(80)); k.rectLight([L / 2 - 0.018, 1.87, 0.022], [0, 0.54, 0], [0, 0, -0.010], soft(80));
      k.at(0.02, 0.85, 0.20, () => { vase(k, 'tall', 0.042, 0.17, 'ceramic', [0.5, 0.46, 0.4]); k.at(0.12, 0, 0.03, () => vase(k, 'dish', 0.05, 0.028, 'brass')); k.at(-0.11, 0, 0.02, () => k.g('darkglass').cylinder(0.030, 0, 0.13, 20, { bevel: 0.004 })); }); k.at(1.08, 0.85, 0.24, () => { for (let i = 0; i < 3; i++) k.at(0, i * 0.045, 0, () => cushion(k.g('cotton'), 0.24, 0.048, 0.17, { r: 0.02, n: 6, puff: [0.002, 0.004, 0.002] })); }); k.g('glow').color(1, 1, 1, 0.5).box(-L / 2 + 0.06, 0.470, 0.05, L / 2 - 0.06, 0.4775, 0.065); for (let i = 0; i < 3; i++) k.rectLight([(i - 1) * 0.8, 0.466, 0.06], [0.38, 0, 0], [0, 0, 0.012], soft(70)); k.block(0, D / 2, L + 0.04, D);
    }, PI / 2);
    /* the tub stands across the window, above the city */
    k.at(-0.35, 0.10, -9.25, () => bathtub(k, 1.84, 0.88, 0.60), PI / 2); { const g = k.g('marble'); g.box(-2.2, 0, BZ + 0.10, 1.5, 0.10, -8.42, { bevel: 0.004, seg: 0.10, grain: 'x' }); k.block(-0.35, -9.4, 3.7, 1.96); }
    k.at(-0.35, 0.10, -8.72, () => { const g = k.g('brass'); g.cylinder(0.045, 0, 0.012, 24, { bevel: 0.002 }).tube([[0, 0, 0], [0, 0.92, 0], [0, 0.95, -0.012], [0, 0.96, -0.04], [0, 0.96, -0.22], [0, 0.95, -0.238], [0, 0.93, -0.242]], 0.013, 14); }); k.at(1.02, 0.10, -8.85, () => { const g = k.g('walnut'); g.color(1.1, 1, 0.92, 0.4).lathe([{ r: 0.13, y: 0 }, { r: 0.125, y: 0.16 }, { r: 0.13, y: 0.36 }, { r: 0.165, y: 0.43 }, { r: 0.165, y: 0.45, hard: true }, { r: 0.0001, y: 0.452 }], 36); k.at(0, 0.452, 0, () => { for (let i = 0; i < 2; i++) k.at(0, i * 0.05, 0, () => cushion(k.g('cotton'), 0.24, 0.052, 0.17, { r: 0.022, n: 6, puff: [0.002, 0.004, 0.002] })); }); });
    k.at(-1.72, 0.10, -9.0, () => fig(k, { h: 1.7, seed: 103, r0: 0.21, ph: 0.38, stems: 3, leaves: 15, size: 0.32, mat: 'concrete', shape: 1 }));
    /* shower behind one sheet of glass */
    const zs = P21.wall[0], g = k.g('brass'); g.box(-0.706, 0, zs - 1.75, -0.694, 0.008, zs).box(-0.706, 2.292, zs - 1.75, -0.694, 2.30, zs).box(-0.706, 0, zs - 0.012, -0.694, 2.30, zs); k.g('gap').box(-2.05, 0.0005, zs - 0.30, -0.85, 0.002, zs - 0.24);
    k.at(-1.45, 0, zs - 0.004, () => { const b = k.g('brass'); b.at(0, 2.905, 0.72, () => { b.box(-0.24, 0, -0.24, 0.24, 0.012, 0.24, { bevel: 0.002 }); }); b.at(0, 1.08, 0.0, () => b.box(-0.16, -0.03, 0.0, 0.16, 0.03, 0.05, { bevel: 0.008 })); b.tube([[0.42, 1.10, 0.03], [0.42, 1.95, 0.03]], 0.009, 10); b.tube([[0.12, 1.10, 0.05], [0.30, 0.85, 0.09], [0.42, 1.20, 0.08], [0.42, 1.66, 0.06]], 0.006, 8); b.at(0.42, 1.66, 0.05, () => b.cylinder(0.020, 0, 0.20, 16), 0, 0.5); }, PI);
    k.block(-1.45, zs - 0.86, 1.52, 1.76);
    k.at(1.498, 0, -6.2, () => { const b = k.g('brass'); for (const x of [-0.32, 0.32]) b.tube([[x, 0.55, 0.075], [x, 1.80, 0.075]], 0.010, 12); for (const y of [0.62, 0.90, 1.18, 1.46, 1.74]) b.tube([[-0.32, y, 0.075], [0.32, y, 0.075]], 0.008, 10); for (const [x, y] of [[-0.32, 0.70], [0.32, 0.70], [-0.32, 1.68], [0.32, 1.68]]) b.tube([[x, y, 0], [x, y, 0.075]], 0.007, 8); k.at(-0.02, 1.748, 0.075, () => towel(k, 0.46, 0.52, { seed: 2 })); k.at(0.04, 1.188, 0.075, () => towel(k, 0.42, 0.40, { mat: 'linendark', seed: 5 })); }, -PI / 2); k.block(1.42, -6.2, 0.2, 0.7);
  });
}

/** on the paving of the sky terrace, between pavilion, pool and planters */
function terrace(k) {
  k.in('terrace', () => k.at(0, 0.02, 0, () => {
    // lounge on the west side, dining place opposite
    k.at(9.35, 0, 2.60, () => { outdoorSeat(k, 2.16); k.at(-0.70, 0.44, 0.02, () => { const g = k.g('velvet'); g.at(0, 0, 0, () => pillow(g, 0.44, 0.44, 0.15, { seed: 61 }), -0.3, -0.5); }); }, -PI / 2); k.at(8.55, 0, 0.72, () => outdoorSeat(k), -0.35); k.at(8.42, 0, 4.42, () => outdoorSeat(k), PI + 0.30);
    k.at(8.38, 0, 2.55, () => { outdoorTable(k, 0.62, 1.05, 0.32); k.at(0, 0.32, -0.2, () => bookStack(k, 2, 6, 0.26, 0.19)); k.at(0.05, 0.32, 0.25, () => vase(k, 'jar', 0.08, 0.16, 'stoneware', [0.95, 0.9, 0.82])); });
    k.at(-9.35, 0, 2.2, () => { const pts = roundRect(-0.48, -1.1, 0.48, 1.1, 0.06, 4), tk = k.g('walnut'); plate(k.g('stone'), pts, 0.715, 0.745, { r: 0.006, seg: 0.1 }); tk.color(1.75, 1.95, 2.05, 0.4); for (const z of [-0.7, 0.7]) tk.box(-0.32, 0, z - 0.03, 0.32, 0.715, z + 0.03, { ...B, seg: 0.16 }); for (const z of [-0.62, 0.02, 0.66]) { k.at(-0.72, 0, z, () => chair(k, { mat: 'linen', legs: 'black' }), PI / 2); k.at(0.72, 0, z, () => chair(k, { mat: 'linen', legs: 'black' }), -PI / 2); } k.at(0, 0.745, 0, () => { vase(k, 'bowl', 0.17, 0.09, 'stoneware', [0.72, 0.67, 0.6]); }); k.contact(1.5, 2.3, 0.5); k.block(0, 0, 0.98, 2.2); });
    // towels and trays by the pool
    for (const [i, [x, a]] of SUNBEDS.entries()) if (i % 2 === 0) k.at(x, 0.352, SUNBED_Z + 0.55, () => { for (let j = 0; j < 2; j++) k.at(0, j * 0.05, 0, () => cushion(k.g('cotton'), 0.42, 0.055, 0.26, { r: 0.022, n: 8, puff: [0.002, 0.004, 0.002] })); }, a);
    for (const x of [(SUNBEDS[0][0] + SUNBEDS[1][0]) / 2, (SUNBEDS[2][0] + SUNBEDS[3][0]) / 2]) k.at(x, 0, SUNBED_Z - 0.35, () => { outdoorTable(k, 0.34, 0.34, 0.36); k.at(0, 0.36, 0, () => vase(k, 'tall', 0.04, 0.16, 'stoneware', [0.9, 0.85, 0.78])); });
    const P = (x, z, r, f) => k.at(x, 0, z, () => { f(); k.contact(r * 2.3, r * 2.3, 0.7); k.block(0, 0, r * 2, r * 2); }); P(9.40, -0.55, 0.27, () => fig(k, { h: 1.95, seed: 171, r0: 0.27, ph: 0.50, stems: 4, leaves: 17, size: 0.33, mat: 'concrete', shape: 1 })); P(-9.45, 4.20, 0.27, () => fig(k, { h: 2.0, seed: 172, r0: 0.27, ph: 0.50, stems: 4, leaves: 17, size: 0.33, mat: 'concrete', shape: 1 })); P(5.95, 13.55, 0.24, () => bush(k, { h: 1.05, seed: 173, r0: 0.24, ph: 0.42, leaves: 54, W: 0.082, mat: 'concrete', shape: 1 })); P(-7.35, 13.35, 0.24, () => bush(k, { h: 1.05, seed: 174, r0: 0.24, ph: 0.42, leaves: 54, W: 0.082, mat: 'concrete', shape: 1 }));
    // what stands there already: water, planters, sunbeds
    const c = POOL.coping; k.block((POOL.x0 + POOL.x1) / 2, (POOL.z0 + POOL.z1) / 2, POOL.x1 - POOL.x0 + 2 * c, POOL.z1 - POOL.z0 + 2 * c); for (const [x] of SUNBEDS) k.block(x, SUNBED_Z - 0.03, 0.68, 1.96); for (const q of BEDS) k.blocks.push(q.map((p) => p.slice()));
  }));
}

export function buildPenthouse() {
  const k = new Kit(1024); k.air = PLANS.crown.glass; k.swap = (m, room) => (room === 'terrace' ? m : SWAP[m] || m);
  shell(k); lounge(k); dining(k); kitchen(k); bedroom(k); bathroom(k); terrace(k); return k.finish();
}
