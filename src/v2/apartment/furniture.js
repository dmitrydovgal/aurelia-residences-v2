import { Vector3 } from 'three';
import { rng, lerp, clamp } from '../engine/geo.js';
import { cushion, pillow, plate, roundRect, planPath, meshed, stations, cover } from './kit.js';
import { vase } from './things.js';
import { soft } from './shell.js';

/* Furniture. Local frame: x to the right, +z is the front (where a sitting person looks), origin on the floor. */
const B = { bevel: 0.003, bseg: 1 };

/** low modular sofa with a chaise on the +x side; 4.58 m wide */
export function sofa(k) {
  const g = () => k.g('linen'), arm = 0.22, seat = 1.08, ch = 1.12, W = arm + seat * 3 + ch, D = 0.98, CD = 1.92, x0 = -W / 2, xc = W / 2 - ch;
  k.g('gap').box(x0 + 0.07, 0, -D / 2 + 0.06, W / 2 - 0.07, 0.06, D / 2 - 0.07).box(xc + 0.07, 0, D / 2 - 0.07, W / 2 - 0.07, 0.06, CD - D / 2 - 0.07);
  const base = (x, z, w, d, h, r = 0.022) => k.at(x, 0.055, z, () => cushion(g(), w, h, d, { r, puff: [0.003, 0.002, 0.003], n: 14, noise: 0.0015 }));
  base((x0 + xc) / 2, 0, xc - x0 - 0.004, D, 0.205); base(xc + ch / 2, (CD - D) / 2, ch - 0.004, CD, 0.205);
  k.at(x0 + arm / 2, 0.262, 0, () => cushion(g(), arm, 0.29, D - 0.004, { r: 0.040, puff: [0.006, 0.008, 0.004], n: 14, noise: 0.002 }));            // arm
  k.at((x0 + W / 2) / 2, 0.262, -D / 2 + 0.085, () => cushion(g(), W - 0.006, 0.36, 0.165, { r: 0.040, puff: [0.003, 0.006, 0.004], n: 22, noise: 0.002 })); // back frame
  k.at(W / 2 - 0.10, 0.262, -0.02, () => cushion(g(), 0.19, 0.24, D - 0.10, { r: 0.040, puff: [0.006, 0.008, 0.004], n: 14, noise: 0.002, seed: 5 }));
  for (let i = 0; i < 3; i++) {
    const x = x0 + arm + seat * (i + 0.5);
    k.at(x, 0.255, 0.085, () => cushion(g(), seat - 0.008, 0.192, D - 0.175, { r: 0.050, puff: [0.004, 0.026, 0.014], n: 18, noise: 0.006, seed: 3 + i }));
    k.at(x, 0.418, -D / 2 + 0.285, () => { const q = g(); q.at(0, 0, 0, () => cushion(q, seat - 0.022, 0.445, 0.215, { r: 0.072, puff: [0.006, 0.016, 0.034], n: 16, noise: 0.008, seed: 11 + i }), 0, -0.17); });
  }
  k.at(xc + (ch - 0.19) / 2, 0.255, 0.085 + (CD - D) / 2, () => cushion(g(), ch - 0.20, 0.192, CD - 0.175, { r: 0.050, puff: [0.004, 0.026, 0.014], n: 20, noise: 0.006, seed: 8 }));
  k.at(xc + (ch - 0.19) / 2, 0.418, -D / 2 + 0.285, () => { const q = g(); q.at(0, 0, 0, () => cushion(q, ch - 0.215, 0.445, 0.215, { r: 0.072, puff: [0.006, 0.016, 0.034], n: 16, noise: 0.008, seed: 21 }), 0, -0.17); });
  // loose pillows
  const pil = (mat, x, z, y, s, ry, rx, seed) => k.at(x, y, z, () => { const q = k.g(mat); q.at(0, 0, 0, () => pillow(q, s, s, 0.16, { seed }), ry, rx); });
  pil('boucle', xc + 0.32, 0.045, 0.466, 0.48, 0.14, -0.40, 2); pil('linendark', xc + 0.70, 0.030, 0.466, 0.42, -0.20, -0.36, 3); pil('boucle', x0 + arm + 0.29, 0.050, 0.466, 0.46, 0.30, -0.42, 4);
  // throw folded in two over the end of the chaise: follows the swell of the cushion, rolls over its edge and hangs down
  { const w = ch - 0.20, d = CD - 0.175, xm = xc + (ch - 0.19) / 2, zm = 0.085 + (CD - D) / 2, R = 0.05, zf = zm + d / 2 - R, flat = 0.52, arc = R * Math.PI / 2, E = (p) => 1 - Math.pow(Math.min(1, Math.abs(p)), 3.2);
    const skin = (lift, dx) => (s0, q, h0) => { const s = s0, h = h0 + lift + 0.005, x = q + dx + 0.010 * Math.sin(s * 7 + 1), ex = E((x - xm) / (w / 2)), top = (z) => 0.447 + 0.026 * ex * E((z - zm) / (d / 2)), y1 = top(zf) - R, far = Math.max(0, s - flat - arc), a = clamp((s - flat) / R, 0, Math.PI / 2);
      if (s <= flat) { const z = zf - flat + s; return [x, top(z) + h, z]; }
      return [x + 0.006 * Math.sin(q * 26) * Math.min(1, far * 8), y1 + (R + h) * Math.cos(a) - far, zf + (R + h) * Math.sin(a) + Math.max(0.008, 0.014 * ex) * Math.min(1, far * 14) + 0.004 * Math.sin(q * 31 + 2) * Math.min(1, far * 8)]; };
    const q = k.g('ruglight'); q.color(0.92, 0.90, 0.86); const end = flat + arc + 0.20;
    cover(q, skin(0, xm - 0.04), stations(0, end, 0.012, 0.035), stations(-0.27, 0.27, 0.012, 0.045), 0.012, { flip: false });
    cover(q, skin(0.011, xm - 0.04), stations(0.012, end - 0.016, 0.012, 0.035), stations(-0.262, 0.250, 0.012, 0.045), 0.012, { flip: false }); }
  k.block(0, 0, W, D); k.block(xc + ch / 2, (CD - D) / 2, ch, CD);
}

/** Spanish-type chair: solid wood frame with broad arms, one piece of saddle leather for seat and back */
export function slingChair(k) {
  const w = k.g('walnut'); w.color(1.12, 1.02, 0.95, 0.33); const X = 0.335, o = { bevel: 0.006, bseg: 1, seg: 0.16 };
  const bar = (a, b, sx, sy) => { const p = new Vector3(...a), q = new Vector3(...b), d = q.clone().sub(p), L = d.length(), g = w; const yaw = Math.atan2(d.x, d.z), pitch = -Math.asin(d.y / L); g.at(...a, () => g.box(-sx / 2, -sy / 2, 0, sx / 2, sy / 2, L, { ...o, grain: 'z' }), yaw, pitch); };
  for (const s of [-1, 1]) {
    bar([s * X, 0, 0.30], [s * X, 0.565, 0.285], 0.042, 0.036); bar([s * X, 0, -0.335], [s * X, 0.525, -0.30], 0.042, 0.036);
    bar([s * X, 0.175, 0.297], [s * X, 0.150, -0.325], 0.026, 0.040);                                          // side stretcher
    k.at(s * (X + 0.012), 0.555, -0.02, () => { const g = k.g('walnut'); g.color(1.12, 1.02, 0.95, 0.7); g.at(0, 0, 0, () => plate(g, roundRect(-0.052, -0.355, 0.052, 0.36, 0.030, 4), 0, 0.024, { r: 0.008, seg: 0.12 }), 0, 0.058); });
  }
  bar([-X, 0.335, 0.300], [X, 0.335, 0.300], 0.030, 0.042); bar([-X, 0.300, -0.285], [X, 0.300, -0.285], 0.030, 0.042); bar([-X, 0.16, 0.0], [X, 0.16, 0.0], 0.024, 0.034); bar([-0.29, 0.800, -0.520], [0.29, 0.800, -0.520], 0.026, 0.040);
  for (const s of [-1, 1]) bar([s * 0.272, 0.285, -0.272], [s * 0.272, 0.815, -0.525], 0.028, 0.032);
  // leather: profile through front rail, seat hollow, back
  const P = [[0.335, 0.345], [0.330, 0.372], [0.295, 0.380], [0.18, 0.350], [0.02, 0.318], [-0.14, 0.312], [-0.235, 0.345], [-0.305, 0.440], [-0.385, 0.600], [-0.465, 0.755], [-0.512, 0.835], [-0.545, 0.838], [-0.552, 0.800]], at = (v) => { const f = v * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), t = f - i, c = (j) => P[Math.max(0, Math.min(P.length - 1, j))], h = (a) => { const [p0, p1, p2, p3] = [c(i - 1)[a], c(i)[a], c(i + 1)[a], c(i + 2)[a]]; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); }; return [h(0), h(1)]; };
  const l = k.g('leather'), hide = (off, flip) => { const from = l.mark(); l.patch(18, 34, (u, v) => { const [z, y] = at(v), s = u * 2 - 1, sag = 0.018 * (1 - s * s) * Math.sin(Math.PI * Math.min(1, v * 1.05)); return [s * 0.288, y - sag * (v < 0.55 ? 1 : 0.3) + (v < 0.5 ? -off : 0), z - sag * (v >= 0.5 ? 1 : 0) - (v >= 0.5 ? off : 0)]; }, { uv: (u, v) => [u * 0.576, v * 1.45], flip }); l.smooth(from, 1.6); };
  hide(0, false); hide(0.0045, true);
  k.block(0, -0.08, 0.76, 0.86);
}

/** long low table of solid walnut on two slab legs */
export function coffeeTable(k, L = 2.6, D = 0.86) {
  const w = k.g('walnut'); w.color(1, 1, 1, 0.12); plate(w, roundRect(-L / 2, -D / 2, L / 2, D / 2, 0.010, 2), 0.315, 0.372, { r: 0.006, seg: 0.09, turn: true });
  for (const s of [-1, 1]) { w.color(1, 1, 1, 0.5 + s * 0.2).box(s * (L / 2 - 0.42) - 0.035, 0, -D / 2 + 0.09, s * (L / 2 - 0.42) + 0.035, 0.315, D / 2 - 0.09, { ...B, seg: 0.12, grain: 'z' }); }
  w.color(1, 1, 1, 0.8).box(-L / 2 + 0.46, 0.07, -0.05, L / 2 - 0.46, 0.13, 0.05, { ...B, seg: 0.18, grain: 'x' }); k.block(0, 0, L, D);
}
/** cluster of three brass drums under a round top */
export function drumTable(k, top = 'marble') { const g = k.g('brass'); for (const [x, z, r] of [[-0.10, -0.06, 0.135], [0.115, -0.045, 0.115], [0.0, 0.12, 0.10]]) k.at(x, 0, z, () => k.g('brass').lathe([{ r: r - 0.004, y: 0 }, ...Array.from({ length: 9 }, (_, i) => ({ r, y: 0.004 + i * 0.049 })), { r: r - 0.004, y: 0.400 }], 40)); plate(k.g(top), Array.from({ length: 56 }, (_, i) => [Math.cos(i / 56 * 6.2832) * 0.34, Math.sin(i / 56 * 6.2832) * 0.34]), 0.400, 0.422, { r: 0.006, seg: 0.07 }); k.block(0, 0, 0.6, 0.6); return g; }

/** cabinet with reeded fronts on a recessed plinth */
export function sideboard(k, L, D, Ht, { top = 'stone', doors = 4, legs = 0.14 } = {}) {
  const w = k.g('walnut'), n = Math.round(L / 0.026); w.color(0.92, 0.88, 0.84, 0.4).box(-L / 2, legs, -D / 2, L / 2, Ht - 0.022, D / 2 - 0.02, { ...B, seg: 0.16 });
  const from = w.mark(); w.color(1, 1, 1, 0.65).patch(n * 4, 6, (u, v) => { const x = (u - 0.5) * (L - 0.01), f = Math.abs(Math.sin(u * n * Math.PI)); return [x, lerp(legs + 0.012, Ht - 0.034, v), D / 2 - 0.02 + 0.013 * Math.pow(f, 0.7)]; }, { uv: (u, v) => [u * L, v * Ht] }); w.smooth(from, 1.2);
  for (let i = 1; i < doors; i++) k.g('gap').box(-L / 2 + L * i / doors - 0.0016, legs + 0.012, D / 2 - 0.018, -L / 2 + L * i / doors + 0.0016, Ht - 0.034, D / 2 - 0.0045);
  plate(k.g(top), roundRect(-L / 2 - 0.008, -D / 2, L / 2 + 0.008, D / 2 + 0.006, 0.004, 1), Ht - 0.022, Ht, { r: 0.004, seg: 0.08, turn: true });
  k.g('black').box(-L / 2 + 0.10, 0, -D / 2 + 0.05, L / 2 - 0.10, legs, D / 2 - 0.09); k.block(0, 0, L, D);
}

/** oval table on two reeded drums */
export function diningTable(k, L = 2.9, D = 1.14) {
  const n = 72, pts = Array.from({ length: n }, (_, i) => { const a = i / n * 6.28318, c = Math.cos(a), s = Math.sin(a), e = 2 / 3.1; return [Math.sign(c) * Math.pow(Math.abs(c), e) * L / 2, Math.sign(s) * Math.pow(Math.abs(s), e) * D / 2]; });
  plate(k.g('nero'), pts, 0.722, 0.748, { r: 0.010, n: 3, seg: 0.085 });
  for (const s of [-1, 1]) k.at(s * 0.72, 0, 0, () => { const w = k.g('walnut'); w.color(1, 1, 1, 0.5 + s * 0.3); const from = w.mark(), N = 34, R = 0.235; w.patch(N * 5, 8, (u, v) => { const a = u * 6.28318, r = R + 0.011 * Math.pow(Math.abs(Math.sin(u * N * Math.PI)), 0.7); return [Math.cos(a) * r, 0.012 + v * 0.71, Math.sin(a) * r]; }, { uv: (u, v) => [u * 1.5, v * 0.72], wrapU: true, flip: true }); w.smooth(from, 1.2); k.g('black').cylinder(0.225, 0, 0.012, 32); });
  k.block(0, 0, L * 0.94, D * 0.9);
}

/** upholstered chair with a wrapping back on four turned legs; h: seat height */
export function chair(k, { mat = 'boucle', h = 0.455, back = 0.33, legs = 'walnut', R = 0.265, foot = false } = {}) {
  const l = k.g(legs); if (legs === 'walnut') l.color(1.05, 1, 0.95, 0.44);
  for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) l.tube([[x * 0.215, 0, z * 0.205 - 0.01], [x * 0.185, h - 0.085, z * 0.175 - 0.01]], (t) => lerp(0.0105, 0.0175, t), 10);
  if (foot) { const b = k.g('brass'), y = 0.24, c = (x, z) => [x * 0.205, y, z * 0.195 - 0.01]; b.tube([c(-1, 1), c(1, 1)], 0.008, 8).tube([c(-1, -1), c(1, -1)], 0.008, 8).tube([c(-1, 1), c(-1, -1)], 0.008, 8).tube([c(1, 1), c(1, -1)], 0.008, 8); }
  const g = k.g(mat), from = g.mark(), rx = 0.262, rz = 0.250, sup = (a, e = 2 / 2.7) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), e), Math.sign(s) * Math.pow(Math.abs(s), e)]; };
  // seat: a rounded pebble
  const prof = [[0.02, -0.092], [0.80, -0.092], [0.95, -0.078], [1.0, -0.045], [0.985, -0.014], [0.93, 0.004], [0.78, 0.014], [0.45, 0.018], [0.02, 0.016]];
  g.patch(40, prof.length * 2 - 2, (u, v) => { const f = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(f)), t = f - i, r = lerp(prof[i][0], prof[i + 1][0], t), y = lerp(prof[i][1], prof[i + 1][1], t), [c, s] = sup(u * 6.28318); return [c * r * rx, h + y, s * r * rz + 0.005]; }, { uv: (u, v, p) => (v > 0.45 ? [p[0], p[2]] : [u * 1.6, p[1]]), wrapU: true, flip: true });
  // back: a cushion bent around the seat
  const A0 = Math.PI * 1.03, A1 = Math.PI * 1.97, hb = back, y0 = h + 0.055;
  g.patch(34, 20, (u, v) => { const a = lerp(A0, A1, u), q = v * 6.28318, end = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u * 0.94 + 0.03))), 0.28), H = hb * (0.60 + 0.40 * Math.pow(Math.sin(Math.PI * u), 0.8)) * 0.5 * end, T = 0.036 * end, c = Math.cos(q), s = Math.sin(q), e = 2 / 3.2, yy = Math.sign(s) * Math.pow(Math.abs(s), e) * H, rr = Math.sign(c) * Math.pow(Math.abs(c), e) * T, lean = 0.055 * ((yy + H) / (2 * H + 1e-3)); const r = R + 0.020 + rr + lean; return [Math.cos(a) * r * 1.02, y0 + H + yy + (hb * 0.5 - H) * 0.55, Math.sin(a) * r + 0.005]; }, { uv: (u, v) => [u * 0.85, v * 0.7], wrapV: true, flip: true });
  g.smooth(from, 2.4); k.block(0, 0, 0.5, 0.52);
}

/** low round armchair, everything upholstered */
export function tubChair(k, mat = 'boucle') {
  const g = k.g(mat), from = g.mark(), A0 = Math.PI * 0.86, A1 = Math.PI * 2.14;
  g.patch(48, 24, (u, v) => { const a = lerp(A0, A1, u), q = v * 6.28318, mid = Math.pow(Math.sin(Math.PI * u), 0.6), end = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u * 0.96 + 0.02))), 0.22), H = lerp(0.215, 0.315, mid) * end, T = 0.082 * end, c = Math.cos(q), s = Math.sin(q), e = 2 / 3.4, r = 0.335 + Math.sign(c) * Math.pow(Math.abs(c), e) * T + 0.03 * ((Math.sign(s) * Math.pow(Math.abs(s), e) + 1) / 2) * mid; return [Math.cos(a) * r, 0.10 + H + Math.sign(s) * Math.pow(Math.abs(s), e) * H, Math.sin(a) * r]; }, { uv: (u, v) => [u * 1.6, v * 1.2], wrapV: true, flip: true }); g.smooth(from, 2.4);
  k.at(0, 0.10, 0.03, () => cushion(k.g(mat), 0.56, 0.18, 0.58, { r: 0.08, puff: [0.01, 0.01, 0.02], n: 12, seed: 3 })); k.at(0, 0.27, 0.045, () => cushion(k.g(mat), 0.535, 0.155, 0.555, { r: 0.070, puff: [0.014, 0.024, 0.02], n: 14, seed: 4 }));
  k.g('walnut').color(1, 1, 1, 0.3).cylinder(0.27, 0, 0.10, 36); k.block(0, 0, 0.8, 0.8);
}

/** ring pendant: brass outside, light inside, three thin cables */
export function ringPendant(k, x, y, z, R, ceil, power = 9) {
  k.at(x, 0, z, () => { const h = 0.034, t = 0.012, P = planPath(Array.from({ length: 72 }, (_, i) => [Math.cos(i / 72 * 6.28318) * R, Math.sin(i / 72 * 6.28318) * R]));
    k.g('brass').sweep(P, [{ o: -t, y: y - h, n: [0, -1] }, { o: 0, y: y - h, n: [0.2, -1] }, { o: 0.001, y: y - h + 0.001, n: [1, -0.2] }, { o: 0.001, y: y + h, n: [1, 0] }, { o: -t, y: y + h, n: [0, 1] }], { closed: true }); k.g('glow').color(1, 1, 1, 0.55).sweep(P, [{ o: -t, y: y + h, n: [-1, 0] }, { o: -t, y: y - h, n: [-1, 0] }], { closed: true });
    const n = 10; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.28318, c = Math.cos(a), s = Math.sin(a); k.rectLight([c * (R - t - 0.002), y, s * (R - t - 0.002)], [-s * R * Math.PI / n, 0, c * R * Math.PI / n], [0, h, 0], soft(power)); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28318 + 0.4; k.g('black').tube([[Math.cos(a) * (R - 0.004), y + h, Math.sin(a) * (R - 0.004)], [Math.cos(a) * 0.05, ceil, Math.sin(a) * 0.05]], 0.0014, 4, { caps: false }); } k.g('black').cylinder(0.065, ceil - 0.022, ceil, 24); });
}

export function bed(k, W = 1.92, L = 2.12) {
  const r = rng(5), { sin, cos, min, max } = Math, H = Math.PI / 2; k.g('gap').box(-W / 2 + 0.12, 0, 0.05, W / 2 - 0.12, 0.09, L - 0.14);
  k.at(0, 0.085, L / 2 + 0.01, () => cushion(k.g('linendark'), W + 0.03, 0.235, L, { r: 0.030, puff: [0.004, 0.002, 0.004], n: 16, noise: 0.002 }));
  k.at(0, 0.31, L / 2 + 0.01, () => cushion(k.g('cotton'), W - 0.02, 0.21, L - 0.04, { r: 0.05, puff: [0.004, 0.008, 0.004], n: 18, noise: 0.002 }));
  /* The duvet, described unrolled: (x, z) is a point of the cloth, h lifts off whatever lies on it. It rolls over the mattress on three sides,
     hangs in shallow waves, gathers into one soft fold at each corner, and its hem turns under. `tuck` sinks the edge near the pillows. */
  const Z0 = 0.60, hang = 0.33, hem = 0.07, R = 0.06, wave = (x, z) => 0.020 * sin(x * 4.1 + z * 2.2 + 1.3) * sin(z * 3.3 - x * 1.1) + 0.011 * sin(x * 9.3 - z * 5.7) + 0.007 * sin(x * 17 + z * 6);
  const cloth = (x, z, h = 0, tuck = 1) => {
    const sx = x < 0 ? -1 : 1, ax = Math.abs(x), cx = sx * min(ax, W / 2), cz = min(z, L), e = max(ax - W / 2, z - L) - hang, ox = clamp(ax - W / 2, 0, hang), oz = clamp(z - L, 0, hang), d = (ox ** 4 + oz ** 4) ** 0.25, p = Math.atan2(oz, ox), th = min(H, d / R), far = max(0, d - R * H);
    let out = R * sin(th) + 0.020 * (cos(p) ** 2 * sin(cz * 11 + sin(cz * 3) * 2) + sin(p) ** 2 * sin(cx * 10 + 1)) * min(1, far * 6) + 0.12 * far * sin(2 * p) ** 2, y = 0.575 + wave(cx, cz) * (1 - 0.8 * min(1, d / 0.07)) - R * (1 - cos(th)) - far - tuck * 0.03 * (1 - min(1, max(0, z - Z0) / 0.13)) ** 2;
    if (e > 0) { const a = min(1, e / hem) * Math.PI * 0.92; out -= 0.022 * (1 - cos(a)); y -= 0.022 * sin(a); }
    const o = out + h * sin(th); return [cx + sx * cos(p) * o, y + h * cos(th), cz + sin(p) * o];
  };
  const run = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + 1) / n), edge = [...run(0, R * H, 6), ...run(R * H, hang, 8), ...run(hang, hang + hem, 5)], half = [...run(0, W / 2, 23), ...edge.map((o) => W / 2 + o)];
  const X = [...half.slice().reverse().map((v) => -v), 0, ...half], Z = [Z0, Z0 + 0.02, Z0 + 0.05, Z0 + 0.09, Z0 + 0.13, ...run(Z0 + 0.13, L, 33), ...edge.map((o) => L + o)], q = k.g('cotton'), from = q.mark(), nx = X.length - 1, nz = Z.length - 1;
  q.patch(nx, nz, (u, v) => cloth(X[Math.round(u * nx)], Z[Math.round(v * nz)]), { uv: (u, v) => [X[Math.round(u * nx)], Z[Math.round(v * nz)]], flip: true }); q.smooth(from, 2);
  // turned-down edge: comes from under the duvet, rolls over its rim and lies flat on it
  { const t = 0.016, c = 0.024, roll = c * 2.95; cover(q, (x, s, h) => { if (s > roll) return cloth(x, Z0 + 0.012 + s - roll, h, 0); const a = s / c - 1.38; return cloth(x, Z0 + 0.012 - c * cos(a), h - t - 0.008 + c * sin(a), 0); }, stations(-W / 2 - 0.25, W / 2 + 0.25, t, 0.045), stations(0, roll + 0.25, t, 0.011), t, { flip: true }); }
  const pil = (mat, x, z, y, w, h, t, lean, seed, ry = 0) => k.at(x, y, z, () => { const g = k.g(mat); g.at(0, 0, 0, () => pillow(g, w, h, t, { seed, n: 16 }), ry, lean); });
  pil('cotton', -0.47, 0.20, 0.515, 0.78, 0.50, 0.21, -0.36, 1); pil('cotton', 0.47, 0.20, 0.515, 0.78, 0.50, 0.21, -0.36, 2); pil('linen', -0.45, 0.36, 0.515, 0.66, 0.46, 0.19, -0.46, 3, 0.05); pil('linen', 0.46, 0.36, 0.515, 0.66, 0.46, 0.19, -0.46, 4, -0.06); pil('linendark', 0.02, 0.51, 0.52, 0.60, 0.33, 0.15, -0.52, 6, 0.03);
  // wool throw across the foot
  { const w = k.g('ruglight'); w.color(0.80, 0.74, 0.66); cover(w, (x, z, h) => cloth(x, z + 0.02 * sin(x * 3), h + 0.003, 0), stations(-W / 2 - 0.29, W / 2 + 0.29, 0.016, 0.038), stations(L - 0.62, L - 0.13, 0.016, 0.036), 0.016, { flip: true }); }
  k.block(0, L / 2, W + 0.1, L + 0.1); return r;
}
/** headboard of vertical padded channels */
export function headboard(k, W, H, mat = 'linendark') { const g = k.g(mat), n = Math.round(W / 0.17), from = g.mark(); g.patch(n * 7, 14, (u, v) => { const f = Math.abs(Math.sin(u * n * Math.PI)), c = Math.min(1, Math.min(v, 1 - v) * 14), e = Math.min(1, Math.min(u, 1 - u) * n * 2); return [(u - 0.5) * W, 0.10 + v * (H - 0.10), 0.055 + 0.030 * Math.pow(f, 0.55) * Math.sqrt(c) - 0.05 * (1 - Math.sqrt(c)) * 0.7 - 0.02 * (1 - e)]; }, { uv: (u, v) => [u * W, v * H] }); g.smooth(from, 1.8); g.box(-W / 2, 0.10, 0, W / 2, H - 0.004, 0.045, { seg: 0.3 }); }

export function nightstand(k, w = 0.54, d = 0.40, y = 0.34, h = 0.20) { const g = k.g('walnut'); g.color(1, 1, 1, 0.55).box(-w / 2, y, 0, w / 2, y + h, d - 0.018, { ...B, seg: 0.1, grain: 'x' }); g.color(1, 1, 1, 0.75).box(-w / 2 + 0.003, y + 0.012, d - 0.016, w / 2 - 0.003, y + h - 0.022, d, { ...B, seg: 0.1, grain: 'x' }); plate(k.g('marble'), roundRect(-w / 2 - 0.004, 0, w / 2 + 0.004, d + 0.004, 0.003, 1), y + h, y + h + 0.014, { r: 0.003, seg: 0.07 }); k.block(0, d / 2, w, d); }

/** upholstered bench */
export function bench(k, L = 1.5, D = 0.44) { const l = k.g('walnut'); for (const s of [-1, 1]) l.color(1, 1, 1, 0.5).box(s * (L / 2 - 0.2) - 0.03, 0, -D / 2 + 0.05, s * (L / 2 - 0.2) + 0.03, 0.27, D / 2 - 0.05, { ...B, seg: 0.12 }); k.at(0, 0.265, 0, () => cushion(k.g('boucle'), L, 0.185, D, { r: 0.075, puff: [0.01, 0.014, 0.012], n: 20, seed: 2 })); k.block(0, 0, L, D); }

export function bathtub(k, L = 1.74, W = 0.80, H = 0.58) {
  const g = k.g('ceramic'), n = 72, from = g.mark(), se = (a, e = 2 / 2.35) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), e), Math.sign(s) * Math.pow(Math.abs(s), e)]; };
  const P = [[0.80, 0.0], [0.82, 0.012], [0.86, 0.12], [0.915, 0.32], [0.968, 0.50], [0.995, 0.565], [1.0, 0.578], [0.992, 0.588], [0.972, 0.590], [0.956, 0.582], [0.945, 0.562], [0.905, 0.42], [0.845, 0.26], [0.76, 0.17], [0.60, 0.135], [0.35, 0.125], [0.02, 0.122]];
  g.patch(n, (P.length - 1) * 2, (u, v) => { const f = v * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), t = f - i, r = lerp(P[i][0], P[i + 1][0], t), y = lerp(P[i][1], P[i + 1][1], t), [c, s] = se(u * 6.28318); return [c * r * W / 2, y * H / 0.59, s * r * L / 2]; }, { wrapU: true, flip: true }); g.smooth(from, 1.8);
  k.at(0, 0.122 * H / 0.59, 0, () => k.g('brass').cylinder(0.032, 0, 0.006, 20)); k.block(0, 0, W, L);
}
export function basin(k) { const g = k.g('ceramic'); g.lathe([{ r: 0.12, y: 0 }, { r: 0.15, y: 0.006 }, { r: 0.195, y: 0.06 }, { r: 0.212, y: 0.118 }, { r: 0.211, y: 0.124 }, { r: 0.204, y: 0.124 }, { r: 0.200, y: 0.116 }, { r: 0.182, y: 0.062 }, { r: 0.13, y: 0.026 }, { r: 0.03, y: 0.018 }, { r: 0.0001, y: 0.018 }], 44); k.g('brass').cylinder(0.022, 0.0175, 0.022, 18); }

export function towel(k, w, L, { mat = 'cotton', t = 0.022, seed = 1, tone = 1 } = {}) { const g = k.g(mat); g.color(tone); const from = g.mark(); g.patch(16, 30, (u, v) => { const s = (v - 0.5) * 2, a = Math.min(1, Math.abs(s) * L / 0.05), y = -Math.max(0, Math.abs(s) * L - 0.025), z = Math.sign(s) * t * Math.sin(a * Math.PI / 2) + 0.004 * Math.sin(u * 15 + seed + s * 3) * a; return [(u - 0.5) * w * (1 - 0.02 * a * Math.sin(v * 9)), y + (a < 1 ? 0.010 * Math.cos(a * Math.PI / 2) : 0), z]; }, { uv: (u, v) => [u * w, v * L * 2], flip: true }); g.smooth(from, 2.2); }

/** gooseneck tap */
export function tap(k, { h = 0.36, reach = 0.20, r = 0.0115, handle = true } = {}) { const g = k.g('brass'), P = [[0, 0, 0], [0, h - reach / 2, 0]]; for (let i = 1; i <= 12; i++) { const a = Math.PI - i / 12 * Math.PI; P.push([0, h - reach / 2 + Math.sin(a) * reach / 2, reach / 2 + Math.cos(a) * reach / 2]); } P.push([0, h - reach / 2 - 0.045, reach]); g.tube(P, r, 14); g.cylinder(0.024, 0, 0.012, 24, { bevel: 0.002 }); g.cylinder(0.017, 0.012, 0.075, 20); if (handle) g.tube([[0.017, 0.05, 0], [0.055, 0.058, 0]], 0.0055, 10); }

export { cushion, pillow, plate, roundRect, meshed, vase };

/** deep outdoor seat: teak frame, loose cushions; W 0.84 = armchair, 2.1 = sofa */
export function outdoorSeat(k, W = 0.84) {
  const D = 0.82, tk = () => { const g = k.g('walnut'); g.color(1.75, 1.95, 2.05, 0.4); return g; }, o = { bevel: 0.005, bseg: 1, seg: 0.16 }, x = W / 2 - 0.028, z = D / 2 - 0.028;
  for (const s of [-1, 1]) { const g = tk(); g.box(s * x - 0.026, 0, z - 0.026, s * x + 0.026, 0.56, z + 0.026, o).box(s * x - 0.026, 0, -z - 0.026, s * x + 0.026, 0.68, -z + 0.026, o).box(s * x - 0.020, 0.20, -z + 0.026, s * x + 0.020, 0.27, z - 0.026, { ...o, grain: 'z' }); k.at(s * x, 0.56, 0.02, () => plate(tk(), roundRect(-0.042, -D / 2 + 0.02, 0.042, D / 2 + 0.01, 0.014, 3), 0, 0.026, { r: 0.007, seg: 0.14 })); }
  { const g = tk(); g.box(-x + 0.026, 0.20, z - 0.020, x - 0.026, 0.27, z + 0.020, { ...o, grain: 'x' }).box(-x + 0.026, 0.20, -z - 0.020, x - 0.026, 0.27, -z + 0.020, { ...o, grain: 'x' }).box(-x + 0.026, 0.62, -z - 0.016, x - 0.026, 0.68, -z + 0.016, { ...o, grain: 'x' }); const n = Math.round(W / 0.15); for (let i = 1; i < n; i++) { const q = lerp(-x, x, i / n); g.box(q - 0.016, 0.27, -z - 0.010, q + 0.016, 0.62, -z + 0.010, { ...o, seg: 0.2 }); } for (let i = 0; i < 7; i++) g.box(-x + 0.02, 0.235, -z + 0.06 + i * 0.10, x - 0.02, 0.258, -z + 0.12 + i * 0.10, { ...o, grain: 'x' }); }
  const n = W > 1.4 ? 3 : 1, w = (W - 0.13) / n; for (let i = 0; i < n; i++) { const q = -W / 2 + 0.065 + w * (i + 0.5); k.at(q, 0.262, 0.045, () => cushion(k.g('linen'), w - 0.006, 0.165, D - 0.14, { r: 0.045, puff: [0.004, 0.022, 0.010], n: 14, noise: 0.005, seed: 41 + i })); k.at(q, 0.405, -D / 2 + 0.185, () => { const g = k.g('linen'); g.at(0, 0, 0, () => cushion(g, w - 0.02, 0.42, 0.18, { r: 0.065, puff: [0.005, 0.014, 0.030], n: 14, noise: 0.007, seed: 51 + i }), 0, -0.20); }); }
  k.contact(W + 0.10, D + 0.10); k.block(0, 0, W, D);
}
/** low outdoor table: thin stone top on two crossed teak blades */
export function outdoorTable(k, w = 0.9, d = 0.5, h = 0.34) {
  plate(k.g('stone'), roundRect(-w / 2, -d / 2, w / 2, d / 2, 0.05, 4), h - 0.03, h, { r: 0.006, seg: 0.1 }); const g = k.g('walnut'); g.color(1.75, 1.95, 2.05, 0.7); g.box(-w / 2 + 0.12, 0, -0.02, w / 2 - 0.12, h - 0.03, 0.02, { ...B, seg: 0.14, grain: 'x' }).box(-0.02, 0, -d / 2 + 0.07, 0.02, h - 0.031, d / 2 - 0.07, { ...B, seg: 0.14, grain: 'z' }); k.contact(w, d, 0.55); k.block(0, 0, w, d);
}
