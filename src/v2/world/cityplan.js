import { rng } from '../engine/geo.js';

/*
 * The neighbourhood as data. Streets run along z at |x| = 35 + 88 i, cross streets along x every 150 m from z = −43,
 * a drive and a promenade follow the river. The same numbers are used by the ground shader (city.js), keep them in step.
 */
export const GRID = { x0: 35, dx: 88, half: 8, z0: -43, dz: 150, road: 4.75, drive: [26, 42], walk: [42, 58], water: -3.4, far: 640 };
export const PARK = { x0: 395, x1: 1090, z0: -1540, z1: -660 };

const RED = [0.36, 0.135, 0.085], DARK = [0.215, 0.092, 0.066], TAN = [0.60, 0.46, 0.315], BROWN = [0.335, 0.205, 0.135], GREY = [0.36, 0.335, 0.31], PALE = [0.86, 0.80, 0.70], LIME = [0.80, 0.715, 0.60], WHITE = [0.90, 0.885, 0.85], INK = [0.10, 0.10, 0.105];
// type: 0 brick tenement · 1 pre-war stone and brick · 2 post-war slab · 3 glass · 4 loft with large windows
const STYLES = {
  row: { type: 0, tints: [RED, RED, DARK, BROWN, TAN, PALE, RED], floors: [4, 5], w: [7.2, 9.4], d: [19, 25], cornice: 0.95 },
  flats: { type: 1, tints: [TAN, LIME, PALE, BROWN, RED, WHITE], floors: [6, 8], w: [17, 29], d: [23, 28], cornice: 0.8 },
  slab: { type: 2, tints: [WHITE, PALE, GREY, TAN], floors: [7, 14], w: [20, 34], d: [18, 22], cornice: 0 },
  loft: { type: 4, tints: [BROWN, DARK, GREY, LIME], floors: [5, 8], w: [16, 26], d: [24, 29], cornice: 0.6 },
  glass: { type: 3, tints: [INK, [0.16, 0.19, 0.21], [0.24, 0.26, 0.27]], floors: [8, 16], w: [18, 26], d: [18, 24], cornice: 0 },
};
const FH = [3.05, 3.35, 2.95, 3.6, 3.75];

const vary = (c, r, k = 0.10) => { const f = 1 + r.norm() * k, w = r.norm() * 0.03; return [c[0] * f * (1 + w), c[1] * f, c[2] * f * (1 - w)]; };
const bits = (px, nx, pz, nz) => (px ? 1 : 0) + (nx ? 2 : 0) + (pz ? 4 : 0) + (nz ? 8 : 0); // blank sides

export function planCity() {
  const r = rng(77), out = [], trees = [], yards = [];
  const add = (x, z, w, d, h, type, tint, { blank = 0, cornice = 0, shop = 0, escape = 0, tank = 0, top = true } = {}) => { const b = { x, z, w, d, h, type, tint, seed: r(), blank, cornice, shop, escape, tank, top }; out.push(b); return b; };
  const height = (type, floors) => (type === 3 ? 4.6 : 4.3) + (floors - 1) * FH[type] + 0.5;

  const stack = (x, z, w, d, type, tint, floors, o = {}) => { // tall buildings step back towards the top
    const h1 = height(type, Math.round(floors * r.range(0.62, 0.8))), a = add(x, z, w, d, h1, type, tint, { ...o, tank: 0 });
    const s = r.range(0.72, 0.86), h2 = height(type, floors); const b = add(x + r.norm() * w * 0.04, z + r.norm() * d * 0.04, w * s, d * s, h2, type, tint, { ...o, shop: 0, tank: 1 });
    if (floors > 14 && r.chance(0.6)) add(b.x, b.z, w * s * 0.55, d * s * 0.55, h2 + r.range(4, 9), type, tint, { cornice: 0.4, tank: 1 });
    return a;
  };

  /* ---- the blocks beside the tower, placed by hand after the film ---- */
  const near = () => {
    add(-62, 5.2, 34, 31, height(1, 6), 1, [0.88, 0.815, 0.70], { cornice: 1, shop: 0, tank: 0, blank: 8 });                       // cream corner house
    add(-90, 6.5, 22, 28, height(0, 5), 0, RED, { cornice: 1, shop: 1, escape: 1, blank: 3 });
    const b = add(-108, 5.5, 14, 30, height(0, 5), 0, DARK, { cornice: 1, shop: 1, escape: 1, blank: 1 }); b.w = 13.5;
    add(-57, -22, 26, 22, height(0, 5), 0, DARK, { cornice: 0.8, blank: 5 }); add(-86, -21, 30, 22, height(4, 5), 4, BROWN, { cornice: 0.7, blank: 1 });
    add(62, 6.2, 27, 26, height(1, 6), 1, [0.80, 0.71, 0.59], { cornice: 0.9, shop: 1, blank: 1 });                                // two beige houses on the right
    add(92, 5.6, 29, 29, height(1, 6) + 1.2, 1, [0.74, 0.655, 0.535], { cornice: 0.7, blank: 3 });
    add(110.5, 8, 8.2, 24, height(0, 3), 0, BROWN, { cornice: 0.8, shop: 1, blank: 2 });
    add(60, -22.5, 24, 21, height(4, 6), 4, DARK, { cornice: 0.8, blank: 5, escape: 1 }); add(94, -22, 38, 22, height(2, 9), 2, [0.30, 0.245, 0.225], { blank: 6 });
    // tower's own block: a low house at the back, garden in between
    add(12, -29.0, 22, 9, height(0, 3), 0, [0.40, 0.30, 0.23], { cornice: 0.5, blank: 4 });
    for (const [x, z] of [[-22, -9], [-22.5, -17], [-21, -25], [-15, -30], [-9, -29], [-23, 1], [-5, -23]]) trees.push([x, z, r.range(0.8, 1.15), 1]);
    for (const [x, z] of [[-10.6, 20.4], [-0.6, 20.6], [8.6, 20.4]]) trees.push([x, z, 0.62, 2]);
  };
  near();

  const lots = (x0, x1, z0, z1, dist) => { // one block: two rows of houses back to back, yards between
    const W = x1 - x0, tall = dist > 420, far = dist > 900;
    const mode = r();
    if (mode < 0.075 && tall) { // a tower in a square
      stack((x0 + x1) / 2 + r.range(-8, 8), (z0 + z1) / 2 + r.range(-20, 20), r.range(24, 34), r.range(26, 36), r.chance(0.35) ? 3 : 2, vary(r.pick([PALE, GREY, TAN, INK]), r), r.int(18, 32));
      for (let i = 0; i < 9; i++) trees.push([r.range(x0 + 6, x1 - 6), r.chance(0.5) ? r.range(z0 + 5, z0 + 26) : r.range(z1 - 26, z1 - 5), r.range(0.7, 1.1), 1]);
      return;
    }
    for (const side of [-1, 1]) {
      let z = z0 + 0.5, style = null, left = 0, floors = 5, tint = RED;
      while (z < z1 - 6) {
        if (left <= 0) {
          const q = r(); const n = q < 0.44 ? 'row' : q < 0.74 ? 'flats' : q < 0.86 ? 'loft' : q < 0.955 ? 'slab' : 'glass';
          style = STYLES[n]; left = n === 'row' ? r.int(3, 7) : 1; floors = r.int(...style.floors); tint = r.pick(style.tints);
          if (dist < 260) floors = Math.min(floors, 9);
        }
        let w = r.range(...style.w); if (z + w > z1 - 7) w = z1 - 0.5 - z; left--;
        const d = Math.min(W * 0.46, r.range(...style.d)), x = side < 0 ? x0 + d / 2 : x1 - d / 2, zc = z + w / 2;
        const corner = z < z0 + 2 || z + w > z1 - 2; const f = floors + (style.type === 0 && r.chance(0.25) ? r.pick([-1, 1]) : 0);
        const first = z < z0 + 2, last = z + w > z1 - 2; const blank = bits(false, false, !last && r.chance(0.8), !first && r.chance(0.8));
        const o = { blank, cornice: r.chance(style.cornice) ? r.range(0.55, 1) : 0, shop: corner || r.chance(0.22) ? 1 : 0, escape: style.type === 0 || (style.type === 4 && r.chance(0.4)) ? (r.chance(0.6) ? 1 : 0) : 0, tank: f > 5 && r.chance(0.45) ? 1 : 0 };
        const t = vary(style.type === 0 && r.chance(0.35) ? r.pick(style.tints) : tint, r);
        if (tall && corner && r.chance(far ? 0.20 : 0.13)) stack(x, zc, d, Math.max(w, 18) > z1 - z ? w : w, r.pick([1, 1, 2, 4]), t, r.int(11, 19), o);
        else add(x, zc, d, w, height(style.type, f) + r.range(-0.3, 0.5), style.type, t, o);
        z += w;
      }
    }
    if (W > 60) { const n = dist < 700 ? 7 : 3; for (let i = 0; i < n; i++) trees.push([(x0 + x1) / 2 + r.range(-5, 5), r.range(z0 + 10, z1 - 10), r.range(0.6, 1.05), 1]); yards.push([x0, x1, z0, z1]); }
  };

  const cols = 17, rows = 17;
  for (let i = -cols; i <= cols; i++) for (let j = -1; j < rows; j++) {
    const xc = i === 0 ? 0 : Math.sign(i) * (GRID.x0 + GRID.dx * (Math.abs(i) - 0.5)), hw = i === 0 ? 27 : 36;
    const x0 = xc - hw, x1 = xc + hw, z1 = j < 0 ? 22 : GRID.z0 - GRID.half - GRID.dz * j, z0 = j < 0 ? GRID.z0 + GRID.half : z1 - (GRID.dz - 2 * GRID.half);
    if (j < 0 && Math.abs(i) <= 1) continue;
    if (x1 > PARK.x0 && x0 < PARK.x1 && z1 > PARK.z0 && z0 < PARK.z1) continue;
    if (Math.hypot(xc, (z0 + z1) / 2) > 1900) continue;
    lots(x0, x1, z0, z1, Math.hypot(xc, (z0 + z1) / 2));
  }

  /* ---- landmarks at middle distance ---- */
  const lm = (x, z, w, d, type, tint, floors, o = {}) => { const h = height(type, floors); for (let i = out.length - 1; i >= 0; i--) { const b = out[i]; if (Math.abs(b.x - x) < (b.w + w) / 2 + 1 && Math.abs(b.z - z) < (b.d + d) / 2 + 1) out.splice(i, 1); } return add(x, z, w, d, h, type, tint, o); };
  lm(-190, -96, 26, 30, 2, [0.90, 0.82, 0.70], 17, { tank: 1 }); lm(-190, -96, 9, 11, 2, [0.88, 0.80, 0.68], 20);
  lm(-262, 2, 27, 30, 1, [0.36, 0.215, 0.14], 9, { cornice: 1 }); lm(-262, 0, 20, 21, 1, [0.36, 0.215, 0.14], 13, { cornice: 1, tank: 1 });
  lm(-470, -120, 34, 30, 1, [0.84, 0.77, 0.66], 21, { cornice: 0.6, tank: 1 }); lm(-560, -240, 30, 30, 2, [0.62, 0.52, 0.42], 24, { tank: 1 });
  lm(255, -130, 26, 26, 1, [0.40, 0.19, 0.13], 12, { cornice: 1, tank: 1 }); lm(350, -88, 27, 40, 3, [0.12, 0.13, 0.14], 14);
  lm(440, -210, 30, 32, 1, [0.72, 0.62, 0.50], 20, { cornice: 0.8, tank: 1 }); lm(610, -110, 32, 26, 2, [0.44, 0.21, 0.15], 22, { tank: 1 });

  /* ---- skyline ---- */
  const cluster = (cx, cz, rx, rz, n, h0, h1) => { for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, q = Math.sqrt(r()), x = cx + Math.cos(a) * rx * q, z = cz + Math.sin(a) * rz * q, h = h0 + (h1 - h0) * Math.pow(r(), 2.4) * (1.15 - q * 0.6), w = r.range(26, 58), d = r.range(26, 52), type = r.pick([3, 3, 2, 1, 2]), t = vary(type === 3 ? r.pick([[0.20, 0.23, 0.26], [0.30, 0.32, 0.33], INK]) : r.pick([PALE, TAN, GREY, LIME, BROWN]), r); add(x, z, w, d, h, type, t); if (h > 150) { add(x, z, w * 0.72, d * 0.72, h * 1.16, type, t); if (r.chance(0.5)) add(x, z, w * 0.3, d * 0.3, h * 1.32, type, t); } } };
  cluster(-1900, -3000, 900, 620, 190, 60, 330); cluster(1500, -3300, 1300, 700, 150, 45, 230); cluster(-3300, -1500, 900, 700, 80, 40, 190);
  // the city goes on beyond the detailed blocks: coarse, hazy fabric
  for (let i = 0; i < 1500; i++) { const a = r.range(-Math.PI, 0), R = 1850 + 2900 * Math.sqrt(r()), x = Math.cos(a) * R, z = Math.sin(a) * R - 60; if (z > -80 && Math.abs(x) < 1500) continue; const t = r.pick([0, 1, 2, 4]); add(x, z, r.range(24, 74), r.range(24, 80), r.range(10, 34) + (r.chance(0.06) ? r.range(20, 70) : 0), t, vary(r.pick([RED, TAN, GREY, PALE, BROWN, DARK]), r)); }
  // far bank
  for (let i = 0; i < 1300; i++) { const x = r.range(-4200, 4200), z = GRID.far + 60 + Math.pow(r(), 1.5) * 2600, near_ = z < 1100; const h = r.range(6, 20) + (r.chance(0.045) ? r.range(20, 80) : 0); add(x, z, r.range(18, 62), r.range(18, 60), h, r.pick([0, 1, 2, 4]), vary(r.pick([RED, TAN, GREY, PALE, BROWN, WHITE]), r)); if (near_ && r.chance(0.35)) trees.push([x + r.range(-60, 60), z - r.range(10, 40), 1.1, 3]); }
  cluster(-900, 1500, 700, 380, 34, 30, 130); cluster(1400, 1700, 900, 420, 40, 30, 150);

  return { buildings: out, trees, yards };
}
