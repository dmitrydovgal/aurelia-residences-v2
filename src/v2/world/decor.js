import * as THREE from 'three';
import { rng } from '../engine/geo.js';
import { pbr } from '../engine/pbr.js';
import { SHADOW_LAYER } from '../engine/shadows.js';
import { Kit } from '../apartment/kit.js';
import { MATS } from '../apartment/materials.js';
import { fig, bush, leafing } from '../apartment/things.js';
import { outdoorSeat, outdoorTable } from '../apartment/furniture.js';
import { outline, FLOORS, floorY, PATTERNS, patternOf, terraceDepth } from './plan.js';
import { SKY_Y } from './crown.js';

/* What people put on their terraces: planters, plants, chairs. Seen from outside only; the opened storey brings its own set. */

const V3 = THREE.Vector3, UP = new V3(0, 1, 0);

/** one recipe → geometry per material, lit like the façade around it */
function recipe(fn, bake) {
  const k = new Kit(8); k.in('d', () => fn(k)); const out = {};
  for (const g of k.bags.values()) { if (!g.count || g.mat === 'contact') continue; const geo = g.build(), b = geo.attributes.aBake.array; for (let i = 0; i < b.length; i += 4) b.set(bake, i); geo.deleteAttribute('uv1'); out[g.mat] = geo; }
  return out;
}

export class Decor {
  constructor(engine, crown) {
    this.engine = engine; this.group = new THREE.Group(); this.group.name = 'decor'; this.mats = {}; this.items = [];
    const T = [90, 82, 60, 0], S = [200, 40, 40, 0];
    // in the stone beds every plant may stand next to the rim: beyond `r` its leaves stay above the stone
    const over = (r) => (x, y, z) => y > 0.145 || x * x + z * z < r * r;
    const kinds = {
      tall: recipe((k) => fig(k, { h: 2.0, seed: 5, r0: 0.27, ph: 0.48, stems: 3, leaves: 11, size: 0.36, spread: 0.2, reach: 0.42, mat: 'concrete', shape: 1 }), T),
      round: recipe((k) => bush(k, { h: 1.15, seed: 6, r0: 0.25, ph: 0.42, leaves: 38, W: 0.09, reach: 0.42, mat: 'stoneware', shape: 0 }), T),
      box: recipe((k) => { const g = k.g('concrete'); g.box(-0.85, 0, -0.21, 0.85, 0.44, 0.21, { bevel: 0.012 }); k.g('soil').box(-0.80, 0.40, -0.17, 0.80, 0.445, 0.17); for (let i = 0; i < 4; i++) k.at(-0.6 + i * 0.4, 0.42, 0, () => bush(k, { potted: false, h: 0.62 + 0.14 * (i % 2), seed: 20 + i, leaves: 22, W: 0.07, spread: 1.1, ok: (x, y, z) => { const X = Math.abs(x - 0.6 + i * 0.4), q = Math.abs(z); return q < 0.36 && (y > 0.036 || (X < 0.79 && q < 0.155) || q > 0.225 || X > 0.865); } })); }, T),
      seats: recipe((k) => { k.at(-0.72, 0, 0, () => outdoorSeat(k), 0.28); k.at(0.72, 0, 0, () => outdoorSeat(k), -0.28); k.at(0, 0, 0.30, () => outdoorTable(k, 0.46, 0.46, 0.36)); }, T),
      sofa: recipe((k) => { outdoorSeat(k, 2.1); k.at(0, 0, 0.86, () => outdoorTable(k, 0.95, 0.46, 0.32)); }, T),
      shrub: recipe((k) => bush(k, { potted: false, h: 0.85, seed: 8, leaves: 34, W: 0.08, spread: 1.15, ok: over(0.24) }), S),
      grass: recipe((k) => { const r = rng(9), g = k.g('leaf'); for (let i = 0; i < 46; i++) { const a = i * 2.4, d = new V3(Math.cos(a) * 0.55, 2.2 + r(), Math.sin(a) * 0.55); g.color(0.13 * r.range(0.8, 1.2), 0.145, 0.045); leafing(g, new V3(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), d, 0, r.range(0.5, 0.85), 0.012, { belly: 0.3, bend: 0.9, nu: 1, nv: 5, fold: 0, wavy: 0 }, over(0.11)); } }, S),
      multi: recipe((k) => fig(k, { h: 2.5, seed: 15, r0: 0.02, ph: 0.02, stems: 5, leaves: 12, size: 0.30, spread: 0.7, mat: 'soil', ok: over(0.24) }), S),
    };
    const list = Object.fromEntries(Object.keys(kinds).map((k) => [k, []])), r = rng(77), L = outline({ arc: 16 }), m = L.marks, at = (s) => { let i = 0; while (i + 1 < L.length && L[i + 1].s <= s) i++; const a = L[i], b = L[(i + 1) % L.length], t = Math.min(1, (s - a.s) / Math.max(1e-6, (b.s || L.total) - a.s)); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: a.nx + (b.nx - a.nx) * t, nz: a.nz + (b.nz - a.nz) * t }; };
    for (const floor of FLOORS) {
      const P = PATTERNS[patternOf(floor)], y = floorY(floor) + 0.02, put = (kind, s, off, turn = 0) => { const q = at(s), d = terraceDepth(P, s, L); if (d < off + 0.55) return; if (kind === 'tall' || kind === 'round' || kind === 'box') off += 0.10; list[kind].push({ floor, m: [q.x + q.nx * off, y, q.z + q.nz * off, Math.atan2(q.nx, q.nz) + turn, r.range(0.9, 1.08)] }); };
      const F = m.front, W = m.fr - m.front;
      if (r.chance(0.75)) put(r.pick(['tall', 'round']), m.fl + 0.9, 0.45, r() * 6); if (r.chance(0.5)) put('seats', m.fl + 2.85, 0.75); if (r.chance(0.6)) put(r.pick(['tall', 'round', 'box']), F - 0.7, 0.45);
      if (r.chance(0.55)) put('box', F + W * 0.40, 0.42); else if (r.chance(0.7)) { put('tall', F + W * 0.40, 0.46, r() * 6); put('round', F + W * 0.45, 0.5, r() * 6); }
      if (r.chance(0.6)) put('sofa', F + W * 0.68, 0.70); if (r.chance(0.7)) put(r.pick(['tall', 'round']), F + W * 0.93, 0.45, r() * 6);
      if (r.chance(0.6)) put('seats', m.fr + 2.6, 0.75); if (r.chance(0.7)) put(r.pick(['tall', 'round', 'box']), m.fr + 4.9, 0.45); if (r.chance(0.5)) put('round', m.right + 1.2, 0.45, r() * 6); if (r.chance(0.5)) put('box', m.fl - 1.6, 0.42);
    }
    for (const b of crown.beds) { // dense planting in the stone beds of the sky terrace
      const xs = b.pts.map((p) => p[0]), zs = b.pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), inside = (x, z) => { let c = false; for (let i = 0, j = b.pts.length - 1; i < b.pts.length; j = i++) { const [xi, zi] = b.pts[i], [xj, zj] = b.pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }, rim = (x, z) => Math.min(...b.pts.map(([ax, az], i) => { const [bx, bz] = b.pts[(i + 1) % b.pts.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); }));
      const n = Math.round((x1 - x0) * (z1 - z0) * 10); for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + r()) / n, z = r.range(z0, z1); if (!inside(x, z)) continue; const d = rim(x, z), kind = d < 0.15 ? null : d < 0.30 ? 'grass' : i % 7 === 0 ? 'multi' : i % 3 === 0 ? 'grass' : 'shrub'; if (kind) list[kind].push({ floor: -1, m: [x, b.y - 0.02, z, r() * 6.28, r.range(0.75, 1.2)] }); }
    }
    this.sky = SKY_Y;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    for (const [kind, geos] of Object.entries(kinds)) { const l = list[kind]; if (!l.length) continue;
      for (const [mat, geo] of Object.entries(geos)) { const o = new THREE.InstancedMesh(geo, this.#material(mat), l.length); l.forEach((q, i) => o.setMatrixAt(i, M.compose(new V3(q.m[0], q.m[1], q.m[2]), Q.setFromAxisAngle(UP, q.m[3]), new V3().setScalar(q.m[4])))); o.name = `decor-${kind}-${mat}`; o.layers.enable(SHADOW_LAYER); o.userData.floors = l.map((q) => q.floor); o.userData.full = o.instanceMatrix.array.slice(); o.computeBoundingSphere(); this.group.add(o); this.items.push(o); } }
    engine.scene.add(this.group);
  }

  #material(name) {
    if (this.mats[name]) return this.mats[name]; const { thin, sheen, mirror, outside, art, ...o } = MATS[name].o((n) => this.engine.tex.get(n)); // eslint-disable-line no-unused-vars
    return (this.mats[name] = pbr({ ...o, name: `decor-${name}`, leaf: !!thin, twoSided: false, defines: { ...(sheen ? { SHEEN: sheen.toFixed(2) } : {}), ...(thin ? { WIND: 'float(.004)' } : {}) } }));
  }

  /** hide or show what stands on one storey */
  show(floor, on) {
    for (const o of this.items) { const a = o.instanceMatrix.array, f = o.userData.full; let hit = false; o.userData.floors.forEach((k, i) => { if (k !== floor) return; hit = true; if (on) a.set(f.subarray(i * 16, i * 16 + 16), i * 16); else a.fill(0, i * 16, i * 16 + 16); }); if (hit) o.instanceMatrix.needsUpdate = true; }
  }
}
