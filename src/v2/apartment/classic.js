import { PLANS } from './homes.js';
import { Vector3 } from 'three';
import { rng, lerp } from '../engine/geo.js';
import { Kit, cushion, pillow, plate, roundRect } from './kit.js';
import { buildShell, LOW, DIV, PART, clear, soft } from './shell.js';
import { fig, bush, branches, bookStack, bookRow, vase, tableLamp, floorLamp, art, rug } from './things.js';
import { sideboard, chair, tubChair, bed, headboard, nightstand, bathtub, basin, towel, tap, outdoorSeat, outdoorTable } from './furniture.js';
import { front } from './rooms.js';

/* Floors 5 to 10. The rooms of the signature residence with a lighter hand: pale ash, plaster, glazed tiles, fewer and simpler pieces. */
const PI = Math.PI, B = { bevel: 0.002, bseg: 1 };
const SWAP = { walnut: 'ash', oak: 'ash', panel: 'ashpanel', floor: 'ashfloor', oakfloor: 'ashfloor', marblefloor: 'porcelain', marblewall: 'glazed', marble: 'quartz', nero: 'ash', stone: 'ash', leather: 'clay', rugdark: 'rugmist', linendark: 'mist', brass: 'black' };

/** sofa on ash legs, two or three seats */
export function plainSofa(k, W = 2.5, { mat = 'mist', seats = 2 } = {}) {
  const D = 0.94, g = () => k.g(mat), arm = 0.17, w = (W - 2 * arm) / seats;
  for (const x of [-W / 2 + 0.13, W / 2 - 0.13]) for (const z of [-D / 2 + 0.12, D / 2 - 0.12]) k.g('walnut').tube([[x, 0, z], [x * 0.985, 0.155, z * 0.96]], (t) => lerp(0.013, 0.021, t), 12);
  k.at(0, 0.15, 0, () => cushion(g(), W, 0.15, D, { r: 0.028, puff: [0.003, 0.002, 0.003], n: 18, noise: 0.0015 }));
  for (const s of [-1, 1]) k.at(s * (W / 2 - arm / 2), 0.29, 0.0, () => cushion(g(), arm, 0.32, D, { r: 0.055, puff: [0.008, 0.010, 0.006], n: 14, noise: 0.002, seed: 4 + s }));
  k.at(0, 0.29, -D / 2 + 0.09, () => cushion(g(), W - 2 * arm + 0.02, 0.46, 0.18, { r: 0.06, puff: [0.003, 0.010, 0.006], n: 20, noise: 0.002 }));
  for (let i = 0; i < seats; i++) { const x = -W / 2 + arm + w * (i + 0.5); k.at(x, 0.285, 0.08, () => cushion(g(), w - 0.008, 0.17, D - 0.18, { r: 0.05, puff: [0.004, 0.024, 0.014], n: 18, noise: 0.005, seed: 3 + i })); k.at(x, 0.43, -D / 2 + 0.265, () => { const q = g(); q.at(0, 0, 0, () => cushion(q, w - 0.02, 0.43, 0.19, { r: 0.07, puff: [0.006, 0.016, 0.034], n: 16, noise: 0.008, seed: 13 + i }), 0, -0.18); }); }
  k.block(0, 0, W, D);
}
const pil = (k, mat, x, y, z, s, ry, rx, seed) => k.at(x, y, z, () => { const q = k.g(mat); q.at(0, 0, 0, () => pillow(q, s, s, 0.15, { seed }), ry, rx); });
/** round table on three turned legs */
function roundTable(k, R, h) { plate(k.g('walnut').color(1, 1, 1, R), Array.from({ length: 52 }, (_, i) => [Math.cos(i / 52 * 6.2832) * R, Math.sin(i / 52 * 6.2832) * R]), h - 0.026, h, { r: 0.007, seg: 0.09 }); for (let i = 0; i < 3; i++) { const a = i / 3 * 6.2832 + 0.5; k.g('walnut').tube([[Math.cos(a) * R * 0.78, 0, Math.sin(a) * R * 0.78], [Math.cos(a) * R * 0.56, h - 0.024, Math.sin(a) * R * 0.56]], (t) => lerp(0.012, 0.019, t), 12); } k.block(0, 0, R * 1.75, R * 1.75); }
/** spun metal dome on a cord */
function dome(k, x, y, z, R, power, mat = 'paint') {
  k.at(x, 0, z, () => { const g = k.g(mat); if (mat === 'paint') g.color(0.62, 0.60, 0.56); const P = [[1, 0], [0.985, 0.09], [0.90, 0.30], [0.70, 0.52], [0.42, 0.66], [0.16, 0.72], [0.12, 0.86], [0.0001, 0.88]], H = R; g.lathe(P.map(([a, b]) => ({ r: a * R, y: y + b * H })), 44); g.lathe(P.slice(0, 6).reverse().map(([a, b]) => ({ r: a * R - 0.003, y: y + b * H - 0.002 })), 44);
    k.g('glow').color(1, 1, 1, 0.8).lathe([{ r: 0.0001, y: y + 0.20 * H }, { r: 0.030, y: y + 0.22 * H }, { r: 0.044, y: y + 0.36 * H }, { r: 0.030, y: y + 0.52 * H }], 20); k.spotLight([0, y + 0.16 * H, 0], [0, -1, 0], 0.045, soft(power), 0.80, 0.30); k.g('black').tube([[0, y + 0.86 * H, 0], [0, LOW, 0]], 0.0022, 6, { caps: false }).cylinder(0.045, LOW - 0.02, LOW, 20); });
}
/** open shelves with books */
function shelves(k, W, H, D, rows, seed) {
  const g = k.g('walnut'), t = 0.024; for (const x of [-W / 2, 0, W / 2]) g.color(1, 1, 1, 0.3 + x * 0.1).box(x - t / 2, 0, -D / 2, x + t / 2, H, D / 2, { ...B, seg: 0.2 }); for (let i = 0; i <= rows; i++) { const y = 0.06 + (H - 0.06 - t) * i / rows; g.color(1, 1, 1, 0.1 + i * 0.13).box(-W / 2, y, -D / 2, W / 2, y + t, D / 2, { ...B, seg: 0.16, grain: 'x' }); }
  const r = rng(seed), step = (H - 0.06 - t) / rows; for (let i = 0; i < rows; i++) for (const s of [0, 1]) { const y = 0.06 + step * i + t, x = -W / 2 + s * W / 2 + 0.03, L = W / 2 - 0.06, q = r(); if (q < 0.55) k.at(x, y, -0.01, () => bookRow(k, L * r.range(0.45, 0.92), seed + i * 7 + s)); else if (q < 0.8) { k.at(x + L * 0.3, y, 0, () => bookStack(k, 3, seed + i + s, 0.25, 0.19)); k.at(x + L * 0.78, y, 0, () => vase(k, 'jar', 0.07, 0.15, 'stoneware', [0.9, 0.86, 0.8])); } else k.at(x + L * 0.5, y, 0, () => vase(k, i % 2 ? 'bowl' : 'drop', i % 2 ? 0.12 : 0.075, i % 2 ? 0.08 : 0.21, 'stoneware', [0.62, 0.58, 0.52])); }
  k.block(0, 0, W, D);
}

function living(k) {
  k.in('living', () => {
    k.at(-1.95, 0, 5.55, () => { plainSofa(k, 2.7, { seats: 3 }); pil(k, 'boucle', -0.92, 0.47, 0.02, 0.46, 0.20, -0.42, 2); pil(k, 'leather', 0.94, 0.47, 0.03, 0.42, -0.24, -0.40, 3); }, -PI / 2);
    k.at(-3.75, 0.001, 5.55, () => rug(k, 'rugdark', 2.7, 3.6));
    k.at(-3.45, 0.015, 5.30, () => { roundTable(k, 0.44, 0.36); k.at(0.05, 0.36, 0.04, () => bookStack(k, 2, 3, 0.28, 0.21), 0.3); k.at(-0.20, 0.36, -0.16, () => vase(k, 'dish', 0.085, 0.035)); }); k.at(-3.72, 0.015, 6.10, () => { roundTable(k, 0.30, 0.45); k.at(0, 0.45, 0, () => { vase(k, 'jar', 0.075, 0.15, 'stoneware', [0.95, 0.90, 0.84]); branches(k, { y: 0.12, h: 0.42, n: 5, seed: 41, leaves: 13, spread: 0.24 }); }); });
    k.at(-5.35, 0, 6.40, () => tubChair(k), PI / 2 + 0.22); k.at(-5.35, 0, 4.55, () => tubChair(k), PI / 2 - 0.22);
    k.at(-1.92, 0, 3.62, () => floorLamp(k, { h: 1.55, power: 16 }));
    // low cabinet, picture and books along the back wall
    k.at(-5.15, 0, 0.235, () => { sideboard(k, 2.2, 0.44, 0.58, { doors: 4 }); k.at(-0.78, 0.58, 0, () => tableLamp(k, { h: 0.50, r: 0.155, power: 12 })); k.at(0.12, 0.58, 0.02, () => bookStack(k, 3, 5, 0.28, 0.21)); k.at(0.76, 0.58, 0, () => { vase(k, 'drop', 0.085, 0.24, 'stoneware', [0.85, 0.80, 0.74]); branches(k, { y: 0.21, h: 0.55, n: 5, seed: 43, leaves: 14, spread: 0.3, back: 0.20 }); }); });
    k.at(-5.15, 1.58, 0.002, () => art(k, 6, 1.36, 0.96, { frame: 'oak' }));
    k.at(-8.05, 0, 0.19, () => shelves(k, 2.1, 2.05, 0.32, 5, 61));
    // desk with a view
    k.at(-9.30, 0, 3.35, () => { const L = 1.45, D = 0.66; plate(k.g('walnut').color(1, 1, 1, 0.7), roundRect(-L / 2, -D / 2, L / 2, D / 2, 0.02, 3), 0.715, 0.74, { r: 0.006, seg: 0.09, turn: true }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.g('walnut').tube([[x * (L / 2 - 0.06), 0, z * (D / 2 - 0.06)], [x * (L / 2 - 0.11), 0.715, z * (D / 2 - 0.11)]], (t) => lerp(0.012, 0.020, t), 12); k.at(-0.50, 0.74, -0.10, () => tableLamp(k, { h: 0.44, r: 0.13, power: 9 })); k.at(0.35, 0.74, -0.08, () => bookStack(k, 2, 9, 0.27, 0.20), 0.2); k.at(-0.02, 0.74, 0.06, () => { const g = k.g('black'); g.box(-0.16, 0, -0.11, 0.16, 0.012, 0.11, { bevel: 0.004 }); }); k.block(0, 0, L, D); }, PI / 2);
    k.at(-8.72, 0, 3.35, () => chair(k, { mat: 'boucle' }), -PI / 2);
    k.at(-6.62, 0, 9.30, () => fig(k, { h: 1.85, seed: 4, r0: 0.23, ph: 0.40, stems: 3, leaves: 17, size: 0.35 })); k.block(-6.62, 9.30, 0.5, 0.5); k.at(-9.32, 0, 6.6, () => bush(k, { h: 0.95, seed: 52, r0: 0.20, ph: 0.34, leaves: 46, W: 0.085, mat: 'concrete', shape: 1 })); k.block(-9.32, 6.6, 0.42, 0.42);
  });
}

function dining(k) {
  k.in('dining', () => {
    k.at(1.74, 0, 8.10, () => {
      const L = 2.2, D = 0.98; plate(k.g('walnut').color(1, 1, 1, 0.2), roundRect(-L / 2, -D / 2, L / 2, D / 2, 0.06, 5), 0.715, 0.745, { r: 0.010, n: 3, seg: 0.09, turn: true }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.g('walnut').tube([[x * (L / 2 - 0.11), 0, z * (D / 2 - 0.10)], [x * (L / 2 - 0.20), 0.715, z * (D / 2 - 0.17)]], (t) => lerp(0.017, 0.030, t), 14); k.block(0, 0, L, D);
      for (const x of [-0.56, 0.56]) { k.at(x, 0, -0.70, () => chair(k, { mat: 'mist' }), 0.03 * x); k.at(x, 0, 0.70, () => chair(k, { mat: 'mist' }), PI - 0.03 * x); } k.at(-1.38, 0, 0, () => chair(k, { mat: 'boucle' }), PI / 2); k.at(1.38, 0, 0, () => chair(k, { mat: 'boucle' }), -PI / 2);
      k.at(0.06, 0.745, 0, () => { vase(k, 'jar', 0.10, 0.20, 'stoneware', [0.95, 0.90, 0.82]); branches(k, { y: 0.17, h: 0.55, n: 7, seed: 48, leaves: 16, spread: 0.34 }); }); k.at(-0.46, 0.745, 0.04, () => vase(k, 'bowl', 0.13, 0.07, 'stoneware', [0.60, 0.55, 0.49]));
    });
    dome(k, 1.20, 1.62, 8.10, 0.21, 210); dome(k, 2.28, 1.62, 8.10, 0.21, 210);
    k.at(DIV.x1 + 0.225, 0, 7.0, () => { sideboard(k, 1.9, 0.42, 0.76, { doors: 3 }); k.at(-0.62, 0.76, 0, () => tableLamp(k, { h: 0.48, r: 0.15, power: 11 })); k.at(0.10, 0.76, 0, () => bookStack(k, 3, 7, 0.27, 0.20)); k.at(0.64, 0.76, 0, () => vase(k, 'tall', 0.075, 0.30, 'stoneware', [0.72, 0.67, 0.60])); }, PI / 2);
    k.at(DIV.x1 + 0.002, 1.62, 7.0, () => art(k, 7, 1.02, 1.36, { frame: 'oak' }), PI / 2);
    k.at(3.92, 0, 10.45, () => fig(k, { h: 1.70, seed: 21, r0: 0.21, ph: 0.38, stems: 3, leaves: 15, size: 0.33, mat: 'concrete', shape: 1 })); k.block(3.92, 10.45, 0.46, 0.46);
  });
}

function kitchen(k) {
  k.in('kitchen', () => {
    const D = 0.60, T = 2.36, L0 = 0.62, L1 = 4.38, f = (x0, x1, y0, y1, z, seed) => front(k, x0, x1, y0, y1, z, seed, { mat: 'lacquer' });
    // tall cupboards with fridge and oven on the left, one straight worktop with cupboards above
    k.g('gap').box(-0.60, 0.08, 0, L0, T, D).box(L0, 0.08, 0, L1, 0.86, D, { skip: 'Y' }).box(L0, 1.52, 0, L1, T, 0.34).box(-0.56, 0, 0.02, L1, 0.08, D - 0.05); k.g('lacquer').box(-0.622, 0, 0, -0.60, T + 0.02, D + 0.021, { ...B, seg: 0.24 }).box(-0.622, T, 0, L0, T + 0.02, D + 0.021, { ...B, seg: 0.24 }).box(L0, T, 0, L1, T + 0.02, 0.361, { ...B, seg: 0.24 }).box(L0 - 0.001, 0.90, 0.36, L0 + 0.001, T, D + 0.02, { ...B, seg: 0.24 });
    f(-0.60, 0.0, 0.085, 0.78, D, 1); f(-0.60, 0.0, 0.78, T, D, 2); f(0.0, L0, 0.085, 0.78, D, 3); f(0.0, L0, 1.40, T, D, 4); k.g('darkglass').box(0.004, 0.785, D - 0.01, L0 - 0.004, 1.395, D + 0.020, { ...B, seg: 0.2 });
    const st = k.g('steel'); st.tube([[0.07, 1.315, D + 0.058], [0.55, 1.315, D + 0.058]], 0.0075, 10).tube([[0.10, 1.315, D + 0.058], [0.10, 1.315, D + 0.018]], 0.005, 8).tube([[0.52, 1.315, D + 0.058], [0.52, 1.315, D + 0.018]], 0.005, 8); st.tube([[-0.05, 0.95, D + 0.05], [-0.05, 1.45, D + 0.05]], 0.007, 10).tube([[-0.05, 1.0, D + 0.05], [-0.05, 1.0, D + 0.018]], 0.005, 8).tube([[-0.05, 1.4, D + 0.05], [-0.05, 1.4, D + 0.018]], 0.005, 8);
    const n = 5, w = (L1 - L0) / n; for (let i = 0; i < n; i++) { const a = L0 + i * w, b = a + w; if (i === 1 || i === 3) for (const [y0, y1] of [[0.085, 0.36], [0.36, 0.635], [0.635, 0.838]]) f(a, b, y0, y1, D, 10 + i + y0 * 9); else f(a, b, 0.085, 0.838, D, 20 + i); f(a, b, 1.51, T, 0.34, 40 + i); }
    const sa = 2.86, sb = 3.42, sc = 0.12, sd = 0.50; { const o = { seg: 0.09, grain: 'x' }, q = k.g('quartz'), z = D + 0.022; q.box(L0, 0.860, 0, sa, 0.892, z, o).box(sb, 0.860, 0, L1, 0.892, z, o).box(sa, 0.860, 0, sb, 0.892, sc, { ...o, skip: 'xX' }).box(sa, 0.860, sd, sb, 0.892, z, { ...o, skip: 'xX' }); } k.upright('glazed', L0, 0.012, L1, 0.012, 0.892, 1.52, { s0: 1.1, cell: 0.03 });
    k.g('glow').color(1, 1, 1, 0.5).box(L0 + 0.04, 1.503, 0.29, L1 - 0.04, 1.509, 0.306); for (let i = 0; i < 5; i++) k.rectLight([L0 + w * (i + 0.5), 1.501, 0.298], [0.34, 0, 0], [0, 0, 0.012], clear(25));
    k.g('darkglass').box(1.40, 0.892, 0.08, 2.02, 0.898, 0.56, { bevel: 0.002, bseg: 1, seg: 0.12 });
    { const s = k.g('steel'), V = (x, y, z) => new Vector3(x, y, z), a = sa, b = sb, c = sc, d = sd, y0 = 0.68, y1 = 0.860; s.face(V(a, y0, d), V(b, y0, d), V(b, y0, c), V(a, y0, c), { seg: 0.1 }).face(V(a, y0, c), V(b, y0, c), V(b, y1, c), V(a, y1, c), { seg: 0.1 }).face(V(b, y0, d), V(a, y0, d), V(a, y1, d), V(b, y1, d), { seg: 0.1 }).face(V(a, y0, d), V(a, y0, c), V(a, y1, c), V(a, y1, d), { seg: 0.1 }).face(V(b, y0, c), V(b, y0, d), V(b, y1, d), V(b, y1, c), { seg: 0.1 }); k.at(3.14, 0.892, 0.07, () => tap(k, { h: 0.34, reach: 0.20 })); }
    k.at(0.90, 0.892, 0.10, () => { for (const [x, W, h, l] of [[0, 0.28, 0.38, -0.16], [0.12, 0.20, 0.28, -0.20]]) { const g = k.g('oak'); g.color(0.94 - x, 0.9 - x, 0.85 - x, x * 4).at(x, 0, 0.03 + x * 0.4, () => g.box(-W / 2, 0, -0.011, W / 2, h, 0.011, { bevel: 0.006, seg: 0.1 }), 0, l); } });
    k.at(2.36, 0.892, 0.18, () => { vase(k, 'jar', 0.072, 0.14, 'stoneware', [0.85, 0.80, 0.74]); const g = k.g('oak'); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.tube([[0.01 * Math.cos(a), 0.05, 0.01 * Math.sin(a)], [0.045 * Math.cos(a), 0.29, 0.045 * Math.sin(a)]], (t) => (t < 0.75 ? 0.005 : 0.005 + 0.012 * Math.sin((t - 0.75) * 4 * PI)), 8); } }); k.at(3.86, 0.892, 0.22, () => bush(k, { h: 0.34, seed: 63, r0: 0.075, ph: 0.12, leaves: 30, W: 0.035, keep: [[0, -1, 0.17]] })); k.at(4.14, 0.892, 0.20, () => vase(k, 'tall', 0.045, 0.24, 'ceramic', [0.62, 0.60, 0.55]));
    k.block(1.88, 0.31, 5.0, 0.64);
    // breakfast bar: cupboards on one side, an ash top that reaches over the knees on the other
    k.at(1.85, 0, 2.72, () => {
      const L = 2.1, W = 0.92, h = 0.92, t = 0.036; k.g('lacquer').box(-L / 2 + 0.03, 0.08, -W / 2 + 0.03, L / 2 - 0.03, h - t, 0.16, { ...B, seg: 0.16, skip: 'z' }); k.g('gap').box(-L / 2 + 0.05, 0, -W / 2 + 0.07, L / 2 - 0.05, 0.08, 0.14); plate(k.g('walnut').color(1, 1, 1, 0.35), roundRect(-L / 2, -W / 2, L / 2, W / 2, 0.012, 3), h - t, h, { r: 0.006, seg: 0.09, turn: true });
      for (let i = 0; i < 4; i++) { const u = (L - 0.06) / 4, a = -L / 2 + 0.03 + i * u; k.g('lacquer').color(1, 1, 1, i / 4).box(a + 0.0015, 0.085, -W / 2 + 0.010, a + u - 0.0015, h - t - 0.022, -W / 2 + 0.030, { ...B, seg: 0.16 }); } k.g('gap').box(-L / 2 + 0.03, 0.08, -W / 2 + 0.030, L / 2 - 0.03, h - t, -W / 2 + 0.031, { skip: 'ZxXyY' });
      for (const x of [-L / 2 + 0.05, L / 2 - 0.05]) k.g('walnut').color(1, 1, 1, 0.6).box(x - 0.022, 0, W / 2 - 0.10, x + 0.022, h - t, W / 2 - 0.056, { ...B, seg: 0.14 });
      k.at(0.46, h, -0.02, () => { vase(k, 'bowl', 0.165, 0.085, 'stoneware', [0.88, 0.84, 0.78]); const r = rng(3), g = k.g('paint'); for (let i = 0; i < 6; i++) { const a = i * 2.4, d = i < 5 ? 0.070 : 0.01; g.color(...(r.chance(0.5) ? [0.40, 0.42, 0.10] : [0.52, 0.42, 0.08])).at(Math.cos(a) * d, i < 5 ? 0.058 : 0.105, Math.sin(a) * d, () => g.lathe([[0.001, -0.034], [0.018, -0.031], [0.032, -0.014], [0.035, 0.002], [0.029, 0.020], [0.012, 0.032], [0.003, 0.034]].map(([p, q]) => ({ r: p, y: q })), 16)); } }); k.at(-0.52, h, 0.04, () => bookStack(k, 2, 2, 0.24, 0.18), 0.2); k.block(0, 0, L, W);
      dome(k, -0.52, 1.72, 0, 0.15, 120, 'black'); dome(k, 0.52, 1.72, 0, 0.15, 120, 'black');
    });
    k.at(4.398, 1.60, 2.70, () => art(k, 1, 1.24, 0.83, { frame: 'oak' }), -PI / 2);
    for (const x of [1.30, 2.40]) k.at(x, 0, 3.42, () => chair(k, { mat: 'mist', h: 0.665, back: 0.18, foot: true }), PI);
  });
}

function bedroom(k) {
  k.in('bedroom', () => {
    k.at(7.82, 0, 4.58, () => { headboard(k, 2.16, 1.02); k.at(0, 0, 0.085, () => bed(k)); for (const s of [-1, 1]) k.at(s * 1.36, 0, 0.02, () => { nightstand(k, 0.48, 0.38, 0.30, 0.18); k.at(s * 0.06, 0.494, 0.19, () => tableLamp(k, { h: 0.42, r: 0.125, power: 13 })); }); });
    k.at(7.82, 0.001, 6.35, () => rug(k, 'ruglight', 3.1, 2.5));
    // wardrobe beside the door
    k.at(4.60, 0, 8.72, () => { const W = 2.4, D = 0.58, H = 2.42; k.g('gap').box(-W / 2 + 0.004, 0.02, 0, W / 2 - 0.004, H - 0.004, D - 0.02); for (const x of [-W / 2, W / 2 - 0.02]) k.g('lacquer').box(x, 0, 0, x + 0.02, H, D, { ...B, seg: 0.2 }); k.g('lacquer').box(-W / 2, H, 0, W / 2, H + 0.02, D, { ...B, seg: 0.2 }); for (let i = 0; i < 4; i++) { const a = -W / 2 + 0.02 + i * (W - 0.04) / 4, b = a + (W - 0.04) / 4; front(k, a, b, 0.05, H - 0.004, D - 0.02, 80 + i, { mat: 'lacquer' }); const x = i % 2 ? a + 0.035 : b - 0.035; k.g('walnut').color(1, 1, 1, 0.4).box(x - 0.009, 0.98, D, x + 0.009, 1.24, D + 0.022, { bevel: 0.004, bseg: 1 }); } k.block(0, D / 2, W, D); }, PI / 2);
    k.at(9.15, 0, 9.05, () => tubChair(k, 'mist'), -PI * 0.72); k.at(8.30, 0, 10.05, () => { roundTable(k, 0.25, 0.46); k.at(0.02, 0.46, 0, () => bookStack(k, 2, 1, 0.22, 0.16)); });
    k.at(5.20, 0, 10.72, () => bush(k, { h: 1.05, seed: 37, r0: 0.21, ph: 0.36, leaves: 46, W: 0.088, mat: 'concrete', shape: 1, keep: [[-1, 0, 0.54]] })); k.block(5.20, 10.72, 0.44, 0.44);
  });
}

function bathroom(k) {
  k.in('bath', () => {
    k.at(7.30, 0, 0, () => {
      const L = 1.7, D = 0.48; k.g('gap').box(-L / 2 + 0.004, 0.505, 0, L / 2 - 0.004, 0.80, D - 0.02); for (let i = 0; i < 2; i++) front(k, -L / 2 + i * L / 2, -L / 2 + (i + 1) * L / 2, 0.50, 0.775, D - 0.02, 70 + i, { mat: 'walnut', grain: 'x' }); for (const x of [-L / 2, L / 2 - 0.018]) k.g('walnut').color(1, 1, 1, 0.2).box(x, 0.50, 0, x + 0.018, 0.80, D - 0.02, { ...B, seg: 0.16 }); k.g('quartz').box(-L / 2 - 0.01, 0.80, 0, L / 2 + 0.01, 0.830, D + 0.01, { bevel: 0.003, seg: 0.07, grain: 'x' });
      k.at(-0.12, 0.830, 0.24, () => basin(k)); k.at(-0.12, 1.10, 0.0, () => { const g = k.g('brass'); g.tube([[0, 0, 0.01], [0, 0, 0.17], [0, -0.012, 0.185], [0, -0.03, 0.188]], 0.0105, 12); g.at(0, 0, 0.012, () => g.cylinder(0.028, 0, 0.008, 24), 0, PI / 2); g.at(0.12, 0, 0.012, () => g.cylinder(0.022, 0, 0.034, 24), 0, PI / 2); });
      k.g('mirror').face(new Vector3(-L / 2, 1.24, 0.045), new Vector3(L / 2, 1.24, 0.045), new Vector3(L / 2, 2.14, 0.045), new Vector3(-L / 2, 2.14, 0.045), { uv: [0, 0, 1, 1] }); k.in('halo', () => k.g('black').box(-L / 2, 1.24, 0.012, L / 2, 2.14, 0.0445, { skip: 'zZ' }));
      k.g('steel').box(-L / 2 + 0.2, 2.185, 0, L / 2 - 0.2, 2.215, 0.07, { bevel: 0.004, bseg: 1 }); k.g('glow').color(1, 1, 1, 0.8).box(-L / 2 + 0.21, 2.180, 0.03, L / 2 - 0.21, 2.186, 0.062); for (const x of [-0.42, 0, 0.42]) k.rectLight([x, 2.178, 0.046], [0.20, 0, 0], [0, 0, 0.014], soft(62));
      k.at(0.46, 0.830, 0.22, () => { vase(k, 'tall', 0.042, 0.17, 'ceramic', [0.62, 0.60, 0.55]); k.at(0.11, 0, 0.03, () => vase(k, 'dish', 0.05, 0.028)); }); k.at(-0.66, 0.830, 0.22, () => { for (let i = 0; i < 3; i++) k.at(0, i * 0.045, 0, () => cushion(k.g('cotton'), 0.24, 0.048, 0.17, { r: 0.02, n: 6, puff: [0.002, 0.004, 0.002] })); }); k.block(0, D / 2, L, D);
    });
    k.at(8.93, 0, 2.86, () => bathtub(k, 1.70, 0.78, 0.57)); k.at(8.32, 0, 2.20, () => { const g = k.g('brass'); g.cylinder(0.045, 0, 0.012, 24, { bevel: 0.002 }).tube([[0, 0, 0], [0, 0.98, 0], [0.012, 1.008, 0], [0.04, 1.02, 0], [0.23, 1.02, 0], [0.245, 1.012, 0], [0.25, 0.99, 0]], 0.013, 14); });
    k.at(8.28, 0, 3.60, () => { k.at(0, 0, 0, () => roundTable(k, 0.19, 0.44)); k.at(0, 0.44, 0, () => cushion(k.g('cotton'), 0.24, 0.052, 0.17, { r: 0.022, n: 6, puff: [0.002, 0.004, 0.002] })); });
    const g = k.g('brass'); g.box(5.62, 0, 0.0, 5.632, 2.12, 0.012).box(5.62, 2.108, 0, 5.632, 2.12, 1.45).box(5.62, 0, 1.438, 5.632, 2.12, 1.45).box(5.62, 0, 0, 5.632, 0.008, 1.45); k.g('gap').box(4.72, 0.0005, 0.30, 5.52, 0.002, 0.36);
    k.at(5.05, 0, 0.012, () => { const b = k.g('brass'); b.tube([[0, 0.98, 0.05], [0, 2.18, 0.05], [0, 2.22, 0.07], [0, 2.235, 0.11], [0, 2.235, 0.38]], 0.011, 12); b.at(0, 2.205, 0.38, () => b.cylinder(0.11, 0, 0.012, 40, { bevel: 0.002 }).cylinder(0.02, 0.012, 0.04, 16)); b.at(0, 1.08, 0.0, () => b.box(-0.14, -0.022, 0.03, 0.14, 0.022, 0.075, { bevel: 0.008 })); }); k.block(5.1, 0.72, 1.06, 1.46);
    k.at(4.602, 0, 2.55, () => { const b = k.g('brass'); b.tube([[-0.36, 1.45, 0.075], [0.36, 1.45, 0.075]], 0.009, 10); for (const x of [-0.34, 0.34]) b.tube([[x, 1.45, 0], [x, 1.45, 0.075]], 0.008, 8); k.at(-0.14, 1.458, 0.075, () => towel(k, 0.36, 0.52, { seed: 2 })); k.at(0.20, 1.458, 0.075, () => towel(k, 0.26, 0.40, { mat: 'mist', seed: 5 })); }, PI / 2);
    k.at(9.42, 0, 0.55, () => bush(k, { h: 0.90, seed: 17, r0: 0.19, ph: 0.34, leaves: 40, mat: 'concrete', shape: 1, W: 0.095, keep: [[1, 0, 0.50], [0, -1, 0.48]] })); k.block(9.42, 0.55, 0.42, 0.42);
  });
}

function terrace(k) {
  k.in('terrace', () => k.at(0, 0.02, 0, () => {
    k.at(-5.95, 0, 12.22, () => outdoorSeat(k), 0.30); k.at(-4.45, 0, 12.26, () => outdoorSeat(k), -0.30); k.at(-5.20, 0, 12.52, () => { outdoorTable(k, 0.50, 0.50, 0.38); k.at(0.04, 0.38, 0.02, () => vase(k, 'jar', 0.07, 0.14, 'stoneware', [0.9, 0.85, 0.78])); });
    k.at(2.45, 0, 12.35, () => { outdoorTable(k, 0.95, 0.60, 0.70); }); k.at(1.62, 0, 12.35, () => chair(k, { mat: 'linen' }), PI / 2); k.at(3.28, 0, 12.35, () => chair(k, { mat: 'linen' }), -PI / 2); for (const x of [1.62, 3.28]) k.at(x, 0, 12.35, () => k.contact(0.46, 0.46, 0.5));
    const P = (x, z, r, f) => k.at(x, 0, z, () => { f(); k.contact(r * 2.3, r * 2.3, 0.7); k.block(0, 0, r * 2, r * 2); });
    P(-0.75, 11.98, 0.25, () => fig(k, { h: 1.80, seed: 71, r0: 0.25, ph: 0.46, stems: 3, leaves: 16, size: 0.33, mat: 'concrete', shape: 1 })); P(4.65, 11.98, 0.24, () => bush(k, { h: 1.10, seed: 73, r0: 0.24, ph: 0.42, leaves: 56, W: 0.082, mat: 'stoneware', shape: 0 })); P(-7.55, 11.86, 0.22, () => bush(k, { h: 1.0, seed: 74, r0: 0.22, ph: 0.40, leaves: 50, W: 0.080, mat: 'concrete', shape: 1 }));
  }));
}

export function buildClassic() {
  const k = new Kit(1024); k.air = PLANS.river.glass; k.swap = (m, room) => (room === 'terrace' ? m : m === 'brass' && (room === 'kitchen' || room === 'bath') ? 'steel' : SWAP[m] || m);
  buildShell(k, { simple: true }); living(k); dining(k); kitchen(k); bedroom(k); bathroom(k); terrace(k); return k.finish();
}
