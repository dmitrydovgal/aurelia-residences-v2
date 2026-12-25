import { PLANS } from './homes.js';
import { Vector3 } from 'three';
import { rng, lerp } from '../engine/geo.js';
import { Kit, cushion, pillow, plate, planPath, roundRect } from './kit.js';
import { buildShell, LOW, DIV, PART, BATH_Z, clear, soft, warm } from './shell.js';
import { fig, bush, beside, branches, book, bookStack, bookRow, vase, tableLamp, floorLamp, art, rug, INKS } from './things.js';
import { sofa, slingChair, coffeeTable, drumTable, sideboard, diningTable, chair, tubChair, ringPendant, bed, headboard, nightstand, bench, bathtub, basin, towel, tap, outdoorSeat, outdoorTable } from './furniture.js';

const PI = Math.PI, B = { bevel: 0.002, bseg: 1 };

export { ROOMS } from './rooms.meta.js';

function living(k) {
  k.in('living', () => {
    k.at(-2.02, 0, 5.12, () => sofa(k), -PI / 2);
    k.at(-3.55, 0.001, 5.0, () => { rug(k, 'rugdark', 3.35, 5.3); });
    k.at(-4.02, 0.015, 4.55, () => {
      coffeeTable(k, 2.6, 0.86);
      k.at(0.52, 0.372, 0.02, () => vase(k, 'jar', 0.165, 0.33, 'stoneware', [1.05, 1.0, 0.94]));
      k.at(-0.42, 0.372, 0.06, () => { const h = bookStack(k, 2, 3, 0.36, 0.27); k.at(0.02, h, 0.0, () => vase(k, 'dish', 0.075, 0.045, 'brass')); }, 0.12); k.at(-0.92, 0.372, -0.10, () => vase(k, 'bowl', 0.145, 0.085, 'nero'));
    }, PI / 2);
    // second group: leather chairs by the side windows
    k.at(-7.72, 0.001, 5.0, () => rug(k, 'ruglight', 2.95, 4.0));
    k.at(-8.35, 0.013, 6.05, () => slingChair(k), PI * 0.62); k.at(-8.35, 0.013, 3.95, () => slingChair(k), PI * 0.40);
    k.at(-8.20, 0.013, 5.0, () => { drumTable(k, 'marble'); k.at(0.02, 0.422, 0.02, () => vase(k, 'dish', 0.13, 0.05, 'brass')); k.at(-0.16, 0.422, -0.13, () => vase(k, 'drop', 0.05, 0.15, 'stoneware', [0.5, 0.46, 0.42])); });
    k.at(-9.35, 0, 2.55, () => floorLamp(k, { h: 1.55, power: 15 }));
    k.at(-6.62, 0, 9.30, () => fig(k, { h: 1.92, seed: 4, r0: 0.235, ph: 0.42, stems: 3, leaves: 18, size: 0.36 })); k.block(-6.62, 9.30, 0.5, 0.5); k.at(-6.05, 0, 8.86, () => bush(k, { h: 0.78, seed: 9, r0: 0.18, ph: 0.31, leaves: 48, W: 0.085 })); k.block(-6.05, 8.86, 0.4, 0.4);
    k.at(-9.35, 0, 8.0, () => fig(k, { h: 1.35, seed: 12, r0: 0.19, ph: 0.34, stems: 2, leaves: 13, size: 0.30, shape: 1, mat: 'concrete' })); k.block(-9.35, 8.0, 0.42, 0.42);
    // console and picture on the back wall
    k.at(-6.9, 0, 0.245, () => { sideboard(k, 3.0, 0.46, 0.66, { doors: 4 }); k.at(-1.18, 0.66, 0.0, () => tableLamp(k, { h: 0.58, power: 12 })); k.at(-0.55, 0.66, 0.02, () => bookStack(k, 3, 5, 0.30, 0.22)); k.at(0.98, 0.66, 0, () => { vase(k, 'tall', 0.105, 0.36, 'stoneware', [0.42, 0.38, 0.34]); branches(k, { y: 0.30, h: 0.82, n: 6, seed: 3, back: 0.20 }); }); k.at(0.52, 0.66, 0.03, () => vase(k, 'bowl', 0.12, 0.07, 'brass')); });
    k.at(-6.72, 1.62, 0.002, () => art(k, 0, 1.70, 1.15, { frame: 'oak' }));
    k.at(-3.62, 1.55, 0.002, () => art(k, 3, 0.62, 0.86));
    // niche in the wall
    k.at(DIV.x0 + 0.17, 0.46, 6.72, () => vase(k, 'tall', 0.075, 0.30, 'stoneware', [0.75, 0.70, 0.62])); k.at(DIV.x0 + 0.18, 0.46, 7.02, () => vase(k, 'bowl', 0.10, 0.07, 'brass'));
  });
}

function dining(k) {
  k.in('dining', () => {
    k.at(1.74, 0, 8.10, () => {
      diningTable(k, 2.95, 1.16); for (const x of [-0.94, 0, 0.94]) { k.at(x, 0, -0.76, () => chair(k), 0.02 * x); k.at(x, 0, 0.76, () => chair(k), PI - 0.03 * x); } k.at(-1.66, 0, 0, () => chair(k), PI / 2); k.at(1.66, 0, 0, () => chair(k), -PI / 2);
      k.at(0.10, 0.748, 0, () => { vase(k, 'drop', 0.115, 0.31, 'stoneware', [0.95, 0.90, 0.82]); branches(k, { y: 0.27, h: 0.62, n: 8, seed: 8, leaves: 16, spread: 0.36 }); }); k.at(-0.50, 0.748, 0.05, () => vase(k, 'dish', 0.17, 0.05, 'stoneware', [0.55, 0.50, 0.45]));
      for (const [x, h] of [[0.52, 0.22], [0.62, 0.16]]) k.at(x, 0.748, -0.05, () => { k.g('brass').lathe([{ r: 0.034, y: 0 }, { r: 0.034, y: 0.006 }, { r: 0.008, y: 0.014 }, { r: 0.007, y: h - 0.02 }, { r: 0.017, y: h - 0.006 }, { r: 0.017, y: h }, { r: 0.0001, y: h }], 24); k.g('paper').color(1.2).cylinder(0.010, h, h + 0.17, 12); });
    });
    ringPendant(k, 1.30, 1.92, 8.10, 0.44, 3.06, 11); ringPendant(k, 2.08, 2.16, 8.02, 0.31, 3.06, 11); ringPendant(k, 1.92, 1.74, 8.22, 0.20, 3.06, 11);
    k.at(DIV.x1 + 0.235, 0, 7.0, () => { sideboard(k, 2.5, 0.44, 0.76, { top: 'nero', doors: 4 }); k.at(-0.92, 0.76, 0, () => { vase(k, 'jar', 0.12, 0.23, 'stoneware', [0.40, 0.36, 0.32]); }); k.at(-0.60, 0.76, 0.02, () => vase(k, 'tall', 0.065, 0.34, 'stoneware', [0.9, 0.85, 0.78])); k.at(0.35, 0.76, 0, () => bookStack(k, 4, 7, 0.28, 0.21)); k.at(0.90, 0.76, 0, () => tableLamp(k, { h: 0.52, r: 0.155, power: 11 })); }, PI / 2);
    k.at(DIV.x1 + 0.002, 1.66, 6.95, () => art(k, 1, 1.55, 1.04, { frame: 'walnut' }), PI / 2);
    k.at(PART.x0 - 0.002, 1.60, 8.9, () => art(k, 2, 1.15, 1.55, { frame: 'black' }), -PI / 2);
    k.at(3.95, 0, 10.45, () => fig(k, { h: 1.75, seed: 21, r0: 0.21, ph: 0.38, stems: 3, leaves: 15, size: 0.33, mat: 'concrete', shape: 1 })); k.block(3.95, 10.45, 0.46, 0.46);
  });
}

export function front(k, x0, x1, y0, y1, z, seed, { mat = 'panel', t = 0.02, grain = 'y' } = {}) { const r = rng(seed); k.g(mat).color(1, 1, 1, r()).box(x0 + 0.0015, y0 + 0.0015, z, x1 - 0.0015, y1 - 0.0015, z + t, { bevel: 0.002, bseg: 1, seg: 0.16, grain }); }

function kitchen(k) {
  k.in('kitchen', () => {
    /* tall units and the working niche along the back wall */
    const D = 0.60, T = 2.70, body = (x0, x1, y0, y1, d = D) => k.g('gap').box(x0, y0, 0.0, x1, y1, d, { skip: 'z' });
    body(-0.60, 0.62, 0.08, T); body(3.16, 4.38, 0.08, T); body(0.62, 3.16, 0.08, 0.88); body(0.62, 3.16, 1.56, T, 0.36); k.g('gap').box(-0.56, 0, 0.02, 4.38, 0.08, D - 0.05);
    k.g('panel').color(1, 1, 1, 0.45).box(-0.622, 0.0, 0.0, -0.60, T, D + 0.021, { ...B, seg: 0.24 }); k.g('panel').color(1, 1, 1, 0.6).box(-0.622, T + 0.004, 0, 4.39, LOW - 0.004, D + 0.004, { ...B, seg: 0.24, grain: 'x' });
    front(k, -0.60, 0.0, 0.085, 2.10, D, 1); front(k, -0.60, 0.0, 2.10, T, D, 2); front(k, 0.0, 0.62, 0.085, 0.72, D, 3); front(k, 0.0, 0.62, 1.86, T, D, 4); front(k, 3.16, 3.77, 0.085, 2.10, D, 5); front(k, 3.77, 4.38, 0.085, 2.10, D, 6); front(k, 3.16, 3.77, 2.10, T, D, 7); front(k, 3.77, 4.38, 2.10, T, D, 8);
    for (const x of [3.735, 3.805]) k.g('brass').tube([[x, 0.95, D + 0.05], [x, 1.75, D + 0.05]], 0.008, 10).tube([[x, 1.02, D + 0.05], [x, 1.02, D + 0.018]], 0.006, 8).tube([[x, 1.68, D + 0.05], [x, 1.68, D + 0.018]], 0.006, 8); k.g('brass').tube([[-0.04, 0.95, D + 0.05], [-0.04, 1.75, D + 0.05]], 0.008, 10).tube([[-0.04, 1.02, D + 0.05], [-0.04, 1.02, D + 0.018]], 0.006, 8).tube([[-0.04, 1.68, D + 0.05], [-0.04, 1.68, D + 0.018]], 0.006, 8);
    for (const [y0, y1] of [[0.725, 1.315], [1.325, 1.855]]) { k.g('darkglass').box(0.004, y0, D - 0.01, 0.616, y1, D + 0.020, { ...B, seg: 0.2 }); k.g('steel').tube([[0.07, y1 - 0.075, D + 0.058], [0.55, y1 - 0.075, D + 0.058]], 0.0075, 10).tube([[0.10, y1 - 0.075, D + 0.058], [0.10, y1 - 0.075, D + 0.018]], 0.005, 8).tube([[0.52, y1 - 0.075, D + 0.058], [0.52, y1 - 0.075, D + 0.018]], 0.005, 8); k.g('glow').color(1, 1, 1, 0.12).box(0.26, y1 - 0.034, D + 0.0202, 0.36, y1 - 0.022, D + 0.0206); }
    for (let i = 0; i < 3; i++) { const a = 0.62 + i * 0.8467, b = a + 0.8467; front(k, a, b, 0.085, 0.36, D, 10 + i, { grain: 'x' }); front(k, a, b, 0.36, 0.635, D, 20 + i, { grain: 'x' }); front(k, a, b, 0.635, 0.858, D, 30 + i, { grain: 'x' }); front(k, a, b, 1.548, T, 0.36, 40 + i); }
    const m = k.g('marble'); m.box(0.62, 0.880, 0, 3.16, 0.912, D + 0.022, { bevel: 0.003, seg: 0.08, grain: 'x' }); k.upright('marblewall', 0.62, 0.012, 3.16, 0.012, 0.912, 1.56, { s0: 1.1, cell: 0.026 });
    k.g('panel').color(1, 1, 1, 0.3).box(0.6205, 0.912, 0.0, 0.632, 1.548, D + 0.018, { ...B, seg: 0.14 }).box(3.148, 0.912, 0.0, 3.1595, 1.548, D + 0.018, { ...B, seg: 0.14 }).box(0.6205, 1.548, 0.381, 0.632, T, D + 0.018, { ...B, seg: 0.14 }).box(3.148, 1.548, 0.381, 3.1595, T, D + 0.018, { ...B, seg: 0.14 });
    k.g('glow').color(1, 1, 1, 0.55).box(0.66, 1.540, 0.30, 3.12, 1.546, 0.318); for (let i = 0; i < 4; i++) k.rectLight([0.97 + i * 0.614, 1.538, 0.309], [0.30, 0, 0], [0, 0, 0.012], clear(30));
    k.g('darkglass').box(1.46, 0.912, 0.10, 2.32, 0.918, 0.56, { bevel: 0.002, bseg: 1, seg: 0.12 });
    // things on the counter
    k.at(0.80, 0.912, 0.10, () => { for (const [x, w, h, l, s] of [[0, 0.30, 0.40, -0.16, 0.2], [0.11, 0.22, 0.30, -0.20, 0.7]]) { const g = k.g(s < 0.5 ? 'oak' : 'walnut'); g.at(x, 0, 0.03 + x * 0.4, () => g.box(-w / 2, 0, -0.011, w / 2, h, 0.011, { bevel: 0.006, seg: 0.1 }), 0, l); } });
    k.at(2.62, 0.912, 0.20, () => { vase(k, 'jar', 0.075, 0.15, 'stoneware', [0.85, 0.80, 0.74]); const g = k.g('oak'); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.tube([[0.01 * Math.cos(a), 0.05, 0.01 * Math.sin(a)], [0.045 * Math.cos(a), 0.30 + 0.02 * (i % 3), 0.045 * Math.sin(a)]], (t) => (t < 0.75 ? 0.005 : 0.005 + 0.012 * Math.sin((t - 0.75) * 4 * PI)), 8); } }); k.at(2.86, 0.912, 0.20, () => vase(k, 'tall', 0.045, 0.24, 'ceramic', [0.35, 0.33, 0.28]));
    k.at(3.02, 0.912, 0.24, () => vase(k, 'tall', 0.038, 0.19, 'darkglass'));
    k.block(1.88, 0.31, 5.0, 0.64);

    /* island: marble folded over the ends, seats on the far side */
    k.at(1.85, 0, 2.72, () => {
      const L = 2.95, W = 1.12, h = 0.92, t = 0.04, m2 = k.g('marble'), o = { bevel: 0.003, seg: 0.085, grain: 'x', bseg: 1 }, sx0 = -0.98, sx1 = -0.28, sz0 = -0.42, sz1 = -0.02, V = (x, y, z) => new Vector3(x, y, z);
      { // one slab: the top in four coplanar fields around the sink, a rounded edge all round, polished sides in the cut-out
        const b = 0.003, F = (x0, z0, x1, z1) => m2.face(V(x0, h, z1), V(x1, h, z1), V(x1, h, z0), V(x0, h, z0), { seg: 0.07 }), from = m2.count; F(-L / 2 + b, -W / 2 + b, sx0, W / 2 - b); F(sx1, -W / 2 + b, L / 2 - b, W / 2 - b); F(sx0, -W / 2 + b, sx1, sz0); F(sx0, sz1, sx1, W / 2 - b); for (let i = from; i < m2.count; i++) { m2.t.a[i * 2] = m2.p.a[i * 3 + 2]; m2.t.a[i * 2 + 1] = m2.p.a[i * 3]; }
        const P = planPath(roundRect(-L / 2, -W / 2, L / 2, W / 2, 0.002, 1)); m2.sweep(P, [{ o: 0, y: h - t, n: [1, 0] }, { o: 0, y: h - b, n: [1, 0] }, { o: -b * 0.3, y: h - b * 0.3, n: [0.7, 0.7] }, { o: -b, y: h, n: [0, 1] }], { closed: true }); m2.face(V(-L / 2 + t, h - t, W / 2), V(-L / 2 + t, h - t, 0.2), V(L / 2 - t, h - t, 0.2), V(L / 2 - t, h - t, W / 2), { seg: 0.12 });
        m2.face(V(sx0, h - t, sz0), V(sx1, h - t, sz0), V(sx1, h, sz0), V(sx0, h, sz0), { seg: 0.1 }).face(V(sx1, h - t, sz1), V(sx0, h - t, sz1), V(sx0, h, sz1), V(sx1, h, sz1), { seg: 0.1 }).face(V(sx0, h - t, sz1), V(sx0, h - t, sz0), V(sx0, h, sz0), V(sx0, h, sz1), { seg: 0.1 }).face(V(sx1, h - t, sz0), V(sx1, h - t, sz1), V(sx1, h, sz1), V(sx1, h, sz0), { seg: 0.1 }); }
      m2.box(-L / 2, 0, -W / 2, -L / 2 + t, h - t, W / 2, { ...o, grain: 'y', skip: 'Y' }).box(L / 2 - t, 0, -W / 2, L / 2, h - t, W / 2, { ...o, grain: 'y', skip: 'Y' });
      const s = k.g('steel'), q = 0.21; const [a, b, c, d, y0, y1] = [sx0, sx1, sz0, sz1, h - t - q, h - t]; s.face(V(a, y0, d), V(b, y0, d), V(b, y0, c), V(a, y0, c), { seg: 0.1 }).face(V(a, y0, c), V(b, y0, c), V(b, y1, c), V(a, y1, c), { seg: 0.1 }).face(V(b, y0, d), V(a, y0, d), V(a, y1, d), V(b, y1, d), { seg: 0.1 }).face(V(a, y0, d), V(a, y0, c), V(a, y1, c), V(a, y1, d), { seg: 0.1 }).face(V(b, y0, c), V(b, y0, d), V(b, y1, d), V(b, y1, c), { seg: 0.1 });
      k.at((sx0 + sx1) / 2, y0 + 0.001, (sz0 + sz1) / 2, () => k.g('gap').cylinder(0.038, 0, 0.002, 20)); k.at((sx0 + sx1) / 2, h, sz1 + 0.055, () => tap(k, { h: 0.36, reach: 0.21 }), PI);
      k.g('gap').box(-L / 2 + t, 0, -W / 2 + 0.05, L / 2 - t, 0.08, 0.20).box(-L / 2 + t, 0.08, -W / 2 + 0.021, L / 2 - t, h - t - 0.022, 0.20, { skip: 'yY' }); k.g('panel').color(1, 1, 1, 0.66).box(-L / 2 + t, 0.004, 0.20, L / 2 - t, h - t, 0.222, { ...B, seg: 0.16, grain: 'x' });
      const n = 4, u = (L - 2 * t) / n; for (let i = 0; i < n; i++) { const x = -L / 2 + t + i * u; k.at(0, 0, 0, () => { const g = k.g('panel'), r = rng(60 + i); for (const [y0, y1] of [[0.085, 0.45], [0.45, 0.835]]) g.color(1, 1, 1, r()).box(x + 0.0015, y0 + 0.0015, -W / 2 + 0.001, x + u - 0.0015, y1 - 0.0015, -W / 2 + 0.021, { ...B, seg: 0.16, grain: 'x' }); }); }
      k.at(0.72, h, 0.12, () => { vase(k, 'tall', 0.10, 0.34, 'stoneware', [0.80, 0.75, 0.68]); branches(k, { y: 0.29, h: 0.85, n: 7, seed: 14, leaves: 17, spread: 0.44, size: 0.085 }); });
      k.at(0.18, h, -0.05, () => { vase(k, 'bowl', 0.185, 0.095, 'stoneware', [0.50, 0.46, 0.42]); const r = rng(3), g = k.g('paint'); for (let i = 0; i < 8; i++) { const a = i * 2.4, d = i < 5 ? 0.080 : 0.035, c = r.chance(0.5) ? [0.52, 0.20, 0.03] : [0.42, 0.30, 0.04]; g.color(...c).at(Math.cos(a) * d, (i < 5 ? 0.062 : 0.115) + 0.01 * r(), Math.sin(a) * d, () => g.lathe([[0.001, -0.036], [0.018, -0.033], [0.033, -0.016], [0.037, 0.002], [0.031, 0.021], [0.016, 0.033], [0.004, 0.030]].map(([a2, b]) => ({ r: a2, y: b })), 16)); } });
      k.at(1.15, h, -0.18, () => bookStack(k, 2, 2, 0.25, 0.19), 0.2); k.block(0, 0, L, W);
      { // a long brass bar over the island: light on the worktop and, from its upper side, on the ceiling
        const y = 1.985, a = 1.16; k.g('brass').box(-a, y, -0.021, a, y + 0.034, 0.021, { bevel: 0.003, bseg: 1, seg: 0.2 }); const w = k.g('black'); for (const x of [-0.86, 0.86]) w.tube([[x, y + 0.03, 0], [x, LOW, 0]], 0.0013, 5, { caps: false }).at(x, 0, 0, () => w.cylinder(0.03, LOW - 0.014, LOW, 20));
        k.g('glow').color(1, 1, 1, 0.8).box(-a + 0.012, y - 0.0012, -0.014, a - 0.012, y + 0.001, 0.014, { skip: 'Y' }); for (let i = 0; i < 4; i++) { const x = -a + (i + 0.5) * a / 2; k.rectLight([x, y - 0.003, 0], [a / 4, 0, 0], [0, 0, 0.014], clear(30)); k.rectLight([x, y + 0.037, 0], [-a / 4, 0, 0], [0, 0, 0.014], clear(21)); }
      }
    });
    for (const x of [0.92, 1.85, 2.78]) k.at(x, 0, 3.52, () => chair(k, { mat: 'leather', h: 0.665, back: 0.20, legs: 'black', foot: true }), PI);
  });
}

function bedroom(k) {
  k.in('bedroom', () => {
    k.at(7.82, 0, 4.58, () => {
      headboard(k, 3.62, 1.18); k.at(0, 0, 0.085, () => bed(k)); k.at(-1.36, 0, 0.09, () => nightstand(k)); k.at(1.36, 0, 0.09, () => nightstand(k));
      for (const s of [-1, 1]) k.at(s * 1.36, 0, 0.29, () => { k.g('black').tube([[0, 1.42, 0], [0, LOW, 0]], 0.0016, 5, { caps: false }).cylinder(0.035, LOW - 0.016, LOW, 20); k.g('brass').cylinder(0.034, 1.36, 1.42, 24, { bevel: 0.003 }); const g = k.g('glow'); g.color(1, 1, 1, 0.45).lathe([{ r: 0.0001, y: 1.085 }, { r: 0.022, y: 1.088 }, { r: 0.036, y: 1.105 }, { r: 0.040, y: 1.14 }, { r: 0.034, y: 1.36 }], 24); k.ballLight([0, 1.23, 0], 0.045, soft(82)); });
      k.at(-1.40, 0.554, 0.24, () => { bookStack(k, 2, 4, 0.19, 0.14); }); k.at(1.30, 0.554, 0.22, () => vase(k, 'drop', 0.048, 0.15, 'stoneware', [0.8, 0.75, 0.68])); k.at(1.47, 0.554, 0.30, () => vase(k, 'dish', 0.055, 0.02, 'brass'));
    });
    k.at(7.82, 0.001, 6.35, () => rug(k, 'ruglight', 3.5, 2.7)); k.at(7.82, 0.014, 7.20, () => bench(k));
    k.at(4.60 + 0.235, 0, 8.62, () => { sideboard(k, 2.0, 0.44, 0.78, { top: 'stone', doors: 3 }); k.at(-0.72, 0.78, 0, () => tableLamp(k, { h: 0.50, r: 0.15, power: 13 })); k.at(0.10, 0.78, 0.02, () => bookStack(k, 3, 8, 0.26, 0.20)); k.at(0.68, 0.78, 0, () => { vase(k, 'jar', 0.10, 0.20, 'stoneware', [0.72, 0.66, 0.58]); branches(k, { y: 0.17, h: 0.55, n: 5, seed: 30, leaves: 14, spread: 0.30, back: 0.20 }); }); }, PI / 2);
    k.at(4.602, 1.66, 8.62, () => art(k, 4, 1.42, 0.96, { frame: 'oak' }), PI / 2);
    k.at(6.35, 0, 9.62, () => tubChair(k), PI * 0.80); k.at(5.62, 0, 9.98, () => { const g = k.g('black'); g.cylinder(0.16, 0, 0.012, 32).cylinder(0.012, 0.012, 0.46, 12); plate(k.g('nero'), Array.from({ length: 40 }, (_, i) => [Math.cos(i / 40 * 6.2832) * 0.21, Math.sin(i / 40 * 6.2832) * 0.21]), 0.46, 0.476, { r: 0.004, seg: 0.07 }); k.at(0.02, 0.476, 0, () => bookStack(k, 1, 1, 0.22, 0.16)); k.block(0, 0, 0.36, 0.36); });
    k.at(9.05, 0, 9.55, () => fig(k, { h: 1.70, seed: 33, r0: 0.22, ph: 0.38, stems: 3, leaves: 15, size: 0.33, mat: 'concrete', shape: 1 })); k.block(9.05, 9.55, 0.46, 0.46);
  });
}

function bathroom(k) {
  k.in('bath', () => {
    /* vanity: floating walnut, marble top, two bowls, a mirror washed with light */
    k.at(7.30, 0, 0, () => {
      const L = 2.3, D = 0.50; k.g('gap').box(-L / 2 + 0.004, 0.505, 0, L / 2 - 0.004, 0.80, D - 0.02); for (let i = 0; i < 2; i++) front(k, -L / 2 + i * L / 2, -L / 2 + (i + 1) * L / 2, 0.50, 0.775, D - 0.02, 70 + i, { grain: 'x' }); k.g('panel').color(1, 1, 1, 0.2).box(-L / 2, 0.50, 0, -L / 2 + 0.018, 0.80, D - 0.02, { ...B, seg: 0.16 }).box(L / 2 - 0.018, 0.50, 0, L / 2, 0.80, D - 0.02, { ...B, seg: 0.16 }).box(-L / 2, 0.497, 0, L / 2, 0.505, D - 0.02, { seg: 0.2, grain: 'x' });
      k.g('marble').box(-L / 2 - 0.01, 0.80, 0, L / 2 + 0.01, 0.835, D + 0.01, { bevel: 0.003, seg: 0.07, grain: 'x' });
      for (const s of [-0.58, 0.58]) { k.at(s, 0.835, 0.25, () => basin(k)); k.at(s, 1.10, 0.0, () => { const g = k.g('brass'); g.tube([[0, 0, 0.01], [0, 0, 0.17], [0, -0.012, 0.185], [0, -0.03, 0.188]], 0.0105, 12); g.at(0, 0, 0.012, () => g.cylinder(0.028, 0, 0.008, 24), 0, PI / 2); g.at(0.12, 0, 0.012, () => g.cylinder(0.022, 0, 0.034, 24), 0, PI / 2); }); }
      k.g('mirror').face(new Vector3(-L / 2, 1.24, 0.045), new Vector3(L / 2, 1.24, 0.045), new Vector3(L / 2, 2.28, 0.045), new Vector3(-L / 2, 2.28, 0.045), { uv: [0, 0, 1, 1] }); k.in('halo', () => k.g('black').box(-L / 2, 1.24, 0.03, L / 2, 2.28, 0.0445, { skip: 'zZ' }));
      k.in('halo', () => k.g('glow').color(1, 1, 1, 0.6).box(-L / 2 + 0.03, 1.27, 0.018, L / 2 - 0.03, 2.25, 0.029, { skip: 'zZ' })); for (const [c, u, v] of [[[0, 2.262, 0.022], [L / 2 - 0.05, 0, 0], [0, 0, -0.010]], [[0, 1.258, 0.022], [L / 2 - 0.05, 0, 0], [0, 0, 0.010]]]) k.rectLight(c, u, v, soft(30)); k.rectLight([-L / 2 + 0.018, 1.76, 0.022], [0, 0.46, 0], [0, 0, 0.010], soft(30)); k.rectLight([L / 2 - 0.018, 1.76, 0.022], [0, 0.46, 0], [0, 0, -0.010], soft(30));
      k.at(0.02, 0.835, 0.20, () => { vase(k, 'tall', 0.042, 0.17, 'ceramic', [0.5, 0.46, 0.4]); k.at(0.12, 0, 0.03, () => vase(k, 'dish', 0.05, 0.028, 'brass')); k.at(-0.11, 0, 0.02, () => k.g('darkglass').cylinder(0.030, 0, 0.13, 20, { bevel: 0.004 })); }); k.at(-1.0, 0.835, 0.24, () => { for (let i = 0; i < 3; i++) k.at(0, i * 0.045, 0, () => cushion(k.g('cotton'), 0.26, 0.048, 0.17, { r: 0.02, n: 6, puff: [0.002, 0.004, 0.002] })); });
      k.block(0, D / 2, L, D);
    });
    /* tub under the side window */
    k.at(8.93, 0, 2.86, () => { bathtub(k, 1.78, 0.82, 0.58); });
    k.at(8.32, 0, 2.20, () => { const g = k.g('brass'); g.cylinder(0.045, 0, 0.012, 24, { bevel: 0.002 }).tube([[0, 0, 0], [0, 0.98, 0], [0.012, 1.008, 0], [0.04, 1.02, 0], [0.23, 1.02, 0], [0.245, 1.012, 0], [0.25, 0.99, 0]], 0.013, 14).tube([[0, 0.82, 0.02], [0, 0.82, 0.075]], 0.008, 10).tube([[-0.02, 0.92, 0], [-0.05, 0.98, 0], [-0.05, 1.10, 0]], 0.008, 10); });
    k.at(8.30, 0, 3.62, () => { const g = k.g('walnut'); g.color(1.1, 1, 0.92, 0.4); g.lathe([{ r: 0.13, y: 0 }, { r: 0.125, y: 0.16 }, { r: 0.13, y: 0.36 }, { r: 0.165, y: 0.43 }, { r: 0.165, y: 0.45, hard: true }, { r: 0.0001, y: 0.452 }], 36); k.at(0, 0.452, 0, () => { for (let i = 0; i < 2; i++) k.at(0, i * 0.05, 0, () => cushion(k.g('cotton'), 0.24, 0.052, 0.17, { r: 0.022, n: 6, puff: [0.002, 0.004, 0.002] })); }); k.block(0, 0, 0.3, 0.3); });
    /* shower behind clear glass */
    const g = k.g('brass'); g.box(5.62, 0, 0.0, 5.632, 2.12, 0.012).box(5.62, 2.108, 0, 5.632, 2.12, 1.45).box(5.62, 0, 1.438, 5.632, 2.12, 1.45).box(5.62, 0, 0, 5.632, 0.008, 1.45);
    k.g('gap').box(4.72, 0.0005, 0.30, 5.52, 0.002, 0.36); k.at(5.05, 0, 0.012, () => { const b = k.g('brass'); b.tube([[0, 0.98, 0.05], [0, 2.18, 0.05], [0, 2.22, 0.07], [0, 2.235, 0.11], [0, 2.235, 0.42]], 0.011, 12); b.at(0, 2.205, 0.42, () => b.cylinder(0.125, 0, 0.012, 40, { bevel: 0.002 }).cylinder(0.02, 0.012, 0.04, 16)); b.at(0, 1.08, 0.0, () => b.box(-0.14, -0.022, 0.03, 0.14, 0.022, 0.075, { bevel: 0.008 })); b.tube([[0.10, 1.10, 0.075], [0.10, 1.35, 0.10], [0.10, 1.62, 0.06]], 0.006, 8); b.at(0.10, 1.62, 0.05, () => b.cylinder(0.020, 0, 0.20, 16), 0, 0.5); });
    k.block(5.1, 0.72, 1.06, 1.46);
    /* towels on a brass rail, plant */
    k.at(4.602, 0, 2.55, () => { const b = k.g('brass'); for (const x of [-0.32, 0.32]) b.tube([[x, 0.55, 0.075], [x, 1.70, 0.075]], 0.010, 12); for (const y of [0.62, 0.88, 1.14, 1.40, 1.64]) b.tube([[-0.32, y, 0.075], [0.32, y, 0.075]], 0.008, 10); for (const [x, y] of [[-0.32, 0.70], [0.32, 0.70], [-0.32, 1.58], [0.32, 1.58]]) b.tube([[x, y, 0], [x, y, 0.075]], 0.007, 8); k.at(-0.02, 1.648, 0.075, () => towel(k, 0.46, 0.52, { seed: 2 })); k.at(0.04, 1.148, 0.075, () => towel(k, 0.42, 0.40, { mat: 'linen', seed: 5, tone: 0.9 })); }, PI / 2); k.block(4.7, 2.55, 0.2, 0.7);
    k.at(9.42, 0, 0.55, () => bush(k, { h: 0.95, seed: 17, r0: 0.19, ph: 0.34, leaves: 40, mat: 'concrete', shape: 1, W: 0.095, keep: [[1, 0, 0.50], [0, -1, 0.48]] })); k.block(9.42, 0.55, 0.42, 0.42);
  });
}

/** stands on the paving of the tower; every storey is at least this wide here */
export function terrace(k) {
  k.in('terrace', () => k.at(0, 0.02, 0, () => {
    k.at(-6.02, 0, 12.22, () => outdoorSeat(k), 0.34); k.at(-4.42, 0, 12.26, () => outdoorSeat(k), -0.30); k.at(-5.22, 0, 12.52, () => { outdoorTable(k, 0.50, 0.50, 0.38); k.at(0.06, 0.38, 0.02, () => vase(k, 'bowl', 0.11, 0.06, 'stoneware', [0.75, 0.70, 0.62])); });
    k.at(2.50, 0, 12.10, () => { outdoorSeat(k, 2.16); k.at(0.72, 0.44, 0.02, () => { const g = k.g('linendark'); g.at(0, 0, 0, () => pillow(g, 0.44, 0.44, 0.15, { seed: 61 }), 0.3, -0.5); }); }); k.at(2.50, 0, 13.02, () => { outdoorTable(k, 1.10, 0.52, 0.32); k.at(-0.22, 0.32, 0.02, () => bookStack(k, 2, 6, 0.26, 0.19)); k.at(0.24, 0.32, -0.03, () => { vase(k, 'jar', 0.075, 0.15, 'stoneware', [0.95, 0.9, 0.82]); }); });
    const P = (x, z, r, f) => { k.at(x, 0, z, () => { f(); k.contact(r * 2.3, r * 2.3, 0.7); k.block(0, 0, r * 2, r * 2); }); };
    P(-0.95, 11.98, 0.27, () => fig(k, { h: 1.95, seed: 71, r0: 0.27, ph: 0.50, stems: 4, leaves: 17, size: 0.33, mat: 'concrete', shape: 1 })); P(-0.30, 12.04, 0.22, () => bush(k, { h: 0.95, seed: 72, r0: 0.22, ph: 0.36, leaves: 54, W: 0.080, mat: 'concrete', shape: 1, ok: beside(-0.65, -0.06, 0.27, 0.50) }));
    P(4.65, 11.98, 0.26, () => bush(k, { h: 1.25, seed: 73, r0: 0.26, ph: 0.46, leaves: 60, W: 0.085, mat: 'stoneware', shape: 0 })); P(-7.55, 11.86, 0.25, () => fig(k, { h: 1.70, seed: 74, r0: 0.25, ph: 0.46, stems: 3, leaves: 16, size: 0.32, mat: 'stoneware', shape: 0 }));
  }));
}

/** the complete signature residence, without any GPU objects */
export function buildSignature() {
  const k = new Kit(1024); k.air = PLANS.river.glass; buildShell(k); living(k); dining(k); kitchen(k); bedroom(k); bathroom(k); terrace(k);
  return k.finish();
}
