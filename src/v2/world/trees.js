import * as THREE from 'three';
import { Geo, rng, lerp, clamp } from '../engine/geo.js';
import { pbr } from '../engine/pbr.js';
import { SHADOW_LAYER } from '../engine/shadows.js';
import { GRID, PARK } from './cityplan.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0);

/** 2 × 2 atlas of leafy twigs. kind: broad (street trees), small (hedges, locust), needle (pines), grass (tufts) */
export function leafAtlas(renderer, kind, seed = 3, S = 1024) {
  const r = rng(seed), mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true }); };
  const col = mk(), alp = mk(), h = S / 2; alp.fillStyle = '#000'; alp.fillRect(0, 0, S, S);
  const base = { broad: [84, 108, 42], small: [92, 116, 50], needle: [52, 80, 46], grass: [118, 132, 64] }[kind];
  col.fillStyle = `rgb(${base.map((v) => v * 0.8 | 0)})`; col.fillRect(0, 0, S, S);
  const leaf = (x, y, a, L, W, shade) => {
    const hue = r.range(-0.12, 0.14), c = [base[0] * (shade + hue), base[1] * shade, base[2] * (shade - hue * 0.6)].map((v) => Math.max(0, Math.min(255, v | 0)));
    for (const g of [col, alp]) {
      g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.25, -W, L * 0.75, -W * 0.8, L, 0); g.bezierCurveTo(L * 0.75, W * 0.8, L * 0.25, W, 0, 0);
      if (g === alp) { g.fillStyle = '#fff'; g.fill(); }
      else { const q = g.createLinearGradient(0, -W, 0, W); q.addColorStop(0, `rgb(${c.map((v) => Math.min(255, v * 1.22 | 0))})`); q.addColorStop(0.49, `rgb(${c})`); q.addColorStop(0.51, `rgb(${c.map((v) => v * 0.80 | 0)})`); q.addColorStop(1, `rgb(${c.map((v) => v * 0.92 | 0)})`); g.fillStyle = q; g.fill(); g.strokeStyle = `rgba(${c.map((v) => Math.min(255, v * 1.5 | 0))},.55)`; g.lineWidth = Math.max(1, W * 0.08); g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.94, 0); g.stroke(); }
      g.restore();
    }
  };
  const twig = (x0, y0, a, L, w) => { for (const g of [col, alp]) { g.strokeStyle = g === alp ? '#fff' : '#4a3a28'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); g.stroke(); } };
  for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 2; cx++) {
    const ox = cx * h, oy = cy * h, c = h / 2; for (const g of [col, alp]) { g.save(); g.beginPath(); g.rect(ox + 3, oy + 3, h - 6, h - 6); g.clip(); }
    if (kind === 'grass') { for (let i = 0; i < 90; i++) { const x = ox + c + r.norm() * h * 0.22, a = -Math.PI / 2 + r.norm() * 0.55; leaf(x, oy + h - 6, a, r.range(0.35, 0.92) * h, r.range(3, 7), r.range(0.6, 1.25)); } }
    else if (kind === 'needle') { for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + r.range(-1.25, 1.25), L = r.range(0.32, 0.46) * h; twig(ox + c, oy + h * 0.62, a, L, 5); for (let i = 0; i < 90; i++) { const t = r.range(0.1, 1.02), s = r.chance(0.5) ? 1 : -1; leaf(ox + c + Math.cos(a) * L * t, oy + h * 0.62 + Math.sin(a) * L * t, a + s * r.range(0.35, 0.95), r.range(26, 50), 2.6, r.range(0.55, 1.3)); } } }
    else {
      const big = kind === 'broad', n = big ? 5 : 8; const order = [];
      for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * (big ? 3.7 : 4.6) + r.norm() * 0.15, L = r.range(0.27, 0.40) * h, x0 = ox + c, y0 = oy + h * 0.56; twig(x0, y0, a, L, big ? 6 : 4); const m = big ? 8 : 13; for (let i = 0; i < m; i++) { const t = (i + 0.6) / m, s = i % 2 ? 1 : -1, x = x0 + Math.cos(a) * L * t, y = y0 + Math.sin(a) * L * t; order.push([x, y, a + s * r.range(0.5, 1.15), big ? r.range(62, 98) : r.range(30, 46), big ? r.range(20, 31) : r.range(9, 14)]); } }
      order.sort(() => r() - 0.5).forEach((q, i) => leaf(...q, lerp(0.55, 1.28, i / order.length) * r.range(0.9, 1.1)));
    }
    for (const g of [col, alp]) g.restore();
  }
  const a = col.getImageData(0, 0, S, S), b = alp.getImageData(0, 0, S, S); for (let i = 0; i < a.data.length; i += 4) a.data[i + 3] = b.data[i];
  // own mip chain: alpha is rescaled on every level so that distant crowns do not thin out
  const levels = [{ data: new Uint8Array(a.data.buffer), width: S, height: S }]; const cover = (d, k) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k > 127) n++; return n / (d.length / 4); };
  const target = cover(levels[0].data, 1);
  for (let s = S / 2; s >= 1; s /= 2) {
    const p = levels[levels.length - 1], d = new Uint8Array(s * s * 4), P = p.data, w = p.width;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = (y * 2 * w + x * 2) * 4, o = (y * s + x) * 4; let A = 0; const c = [0, 0, 0]; for (const j of [i, i + 4, i + w * 4, i + w * 4 + 4]) { const al = P[j + 3] + 6; A += P[j + 3]; c[0] += P[j] * al; c[1] += P[j + 1] * al; c[2] += P[j + 2] * al; } const wt = A + 24; d[o] = c[0] / wt; d[o + 1] = c[1] / wt; d[o + 2] = c[2] / wt; d[o + 3] = A / 4; }
    levels.push({ data: d, width: s, height: s });
  }
  levels.forEach((l, i) => { if (!i || l.width < 4) return; let lo = 0.5, hi = 4; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (cover(l.data, m) < target) lo = m; else hi = m; } const k = (lo + hi) / 2; l.scaled = l.data.slice(); for (let j = 3; j < l.data.length; j += 4) l.scaled[j] = Math.min(255, l.data[j] * k); });
  const t = new THREE.DataTexture(levels[0].data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.SRGBColorSpace; t.mipmaps = levels.map((l) => ({ data: l.scaled || l.data, width: l.width, height: l.height }));
  t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** two crossed-in quads per card would double the overdraw; one bent card reads as well */
export function card(g, c, n, up, s, cell, shade, wind) {
  const N = n.clone().normalize(), T = new V3().crossVectors(up, N).normalize(), B = new V3().crossVectors(N, T), u0 = (cell % 2) * 0.5, v0 = Math.floor(cell / 2) * 0.5, base = g.count;
  g.setBake(shade.v, shade.b, 0); g.tint[3] = Math.round(clamp(wind) * 255);
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(T, i * s).addScaledVector(B, j * s).addScaledVector(N, -0.18 * s * (i * i + j * j - 1)); g.v(p.x, p.y, p.z, shade.n.x, shade.n.y, shade.n.z, u0 + (i * 0.5 + 0.5) * 0.5, v0 + (0.5 - j * 0.5) * 0.5); }
  g.quad(base, base + 1, base + 2, base + 3);
}

/**
 * A broadleaf tree: bent trunk, limbs, and a crown made of foliage clouds sitting on the limb ends.
 * Shading normals come from the clouds, so the crown is lit as a volume.
 */
export function makeTree(seed, { h = 11, crown = 4.2, clear = 2.6, trunk = 0.19, blobs = 13, cards = 900, size = 0.62, flat = 0.82, droop = 0, detail = 1 } = {}) {
  const r = rng(seed), wood = new Geo(), leaf = new Geo(), cy = lerp(clear, h, 0.56), ry = (h - clear) * 0.5 * 1.02, C = new V3(0, cy, 0), list = [];
  const bend = (t) => new V3(Math.sin(t * 2.1 + seed) * 0.16 * t * trunk * 5, t * h * 0.80, Math.cos(t * 1.7 + seed * 2) * 0.14 * t * trunk * 5);
  wood.setBake(0.55).tube(Array.from({ length: detail > 0.5 ? 9 : 4 }, (_, i, a) => bend(i / (detail > 0.5 ? 8 : 3))), (t) => trunk * (1 - t * 0.86) * (1 + 0.55 * Math.exp(-t * 26)), detail > 0.5 ? 9 : 5, { caps: false });
  for (let i = 0; i < blobs; i++) {
    const a = i * 2.39996 + r() * 0.5, y = lerp(-0.72, 0.86, (i + 0.5) / blobs), k = Math.sqrt(Math.max(0, 1 - y * y)) * r.range(0.62, 0.86), R = crown * r.range(0.34, 0.50) * (0.82 + 0.25 * (1 - Math.abs(y)));
    const c = new V3(Math.cos(a) * k * crown, cy + y * ry * 0.80 - droop * k, Math.sin(a) * k * crown); list.push({ c, R });
    if (detail > 0.3) { const t0 = clamp((c.y - R * 0.8) / (h * 0.8) - 0.16, clear / h * 0.95, 0.92), p = bend(t0), m = p.clone().lerp(c, 0.5); m.y -= 0.22 * p.distanceTo(c) * 0.4; wood.tube([p, m, c.clone().lerp(m, 0.15)], (t) => trunk * 0.40 * (1 - t * 0.72), detail > 0.5 ? 6 : 4, { caps: false }); }
  }
  list.push({ c: new V3(0, cy + ry * 0.45, 0), R: crown * 0.5 });
  const tot = list.reduce((a, b) => a + b.R * b.R, 0);
  for (const b of list) {
    const n = Math.max(3, Math.round(cards * b.R * b.R / tot));
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + r() * 0.8, q = Math.sqrt(1 - y * y), d = new V3(Math.cos(a) * q, y, Math.sin(a) * q), rad = b.R * r.range(0.66, 1.06), p = b.c.clone().add(new V3(d.x * rad, d.y * rad * flat, d.z * rad));
      const out = p.clone().sub(C); out.y /= ry / crown; const rel = clamp(out.length() / crown), o = out.normalize(); if (p.y < clear * 0.85) continue;
      const nrm = d.clone().multiplyScalar(0.62).addScaledVector(o, 0.55).addScaledVector(UP, 0.18).normalize();
      const v = clamp(0.05 + 0.46 * Math.pow(rel, 2.6) + 0.34 * (o.y * 0.5 + 0.5) + 0.20 * d.y, 0.05, 1);
      const face = d.clone().multiplyScalar(0.75).add(new V3(r.norm(), r.norm() + 0.2, r.norm())); const up = new V3(r.norm() * 0.6, 1, r.norm() * 0.6);
      leaf.color(lerp(0.80, 1.12, r()), lerp(0.86, 1.08, r()), lerp(0.75, 1.05, r()));
      card(leaf, p, face, up, size * r.range(0.75, 1.2) * (detail > 0.5 ? 1 : 1), r.int(0, 3), { v, b: 0.12 * (1 - v), n: nrm }, 0.25 + 0.75 * rel);
    }
  }
  return { wood: wood.build(), leaf: leaf.build() };
}

export class Forest {
  constructor(engine) {
    this.engine = engine; this.group = new THREE.Group(); this.group.name = 'trees'; const R = engine.renderer;
    this.atlas = { broad: leafAtlas(R, 'broad', 3), small: leafAtlas(R, 'small', 5), needle: leafAtlas(R, 'needle', 7), grass: leafAtlas(R, 'grass', 9, 512) };
    this.bark = pbr({ name: 'bark', map: engine.tex.get('bark'), rough: 0.9, bump: 1.2 }); this.leafMats = {};
    this.white = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); this.white.needsUpdate = true;
  }
  leafMaterial(kind, tinted = true, wind = 0.05, extra = {}) {
    const key = `${kind}${tinted}${wind}`; if (this.leafMats[key]) return this.leafMats[key];
    const map = { map: this.atlas[kind], nrm: this.white, tile: 1 };
    const m = pbr({ name: `leaf-${kind}`, map, rough: 0.52, bump: 0, f0: 0.035, leaf: true, color: [0.62, 0.62, 0.58], defines: { ALPHA: '.42', WIND: `float(${wind})` }, ...(tinted ? { vpars: 'varying vec3 vIc;', vertex: 'vIc = instanceColor;', pars: 'varying vec3 vIc;', surface: 'alb *= vIc;' } : {}), ...extra });
    const d = new THREE.ShaderMaterial({ uniforms: { t: { value: this.atlas[kind] } }, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 p = vec4(position, 1.);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n gl_Position = projectionMatrix * modelViewMatrix * p; }', fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main(){ if (texture2D(t, vUv).a < .42) discard; gl_FragColor = vec4(1.); }' });
    m.userData.depth = d; return (this.leafMats[key] = m);
  }
  /** instances: [x, y, z, scale, rotation, r, g, b] */
  plant(tree, list, kind, { shadow = true, wind = 0.05 } = {}) {
    if (!list.length) return []; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3(), T = new V3(), C = new THREE.Color(), out = [];
    for (const part of ['leaf', 'wood']) {
      const g = tree[part]; if (!g || !g.index.count) continue; const m = new THREE.InstancedMesh(g, part === 'leaf' ? this.leafMaterial(kind, true, wind) : this.bark, list.length);
      list.forEach((q, i) => { m.setMatrixAt(i, M.compose(T.set(q[0], q[1], q[2]), Q.setFromAxisAngle(UP, q[4]), S.setScalar(q[3]))); if (part === 'leaf') m.setColorAt(i, C.setRGB(q[5], q[6], q[7])); });
      if (part === 'leaf') m.userData.depthMaterial = m.material.userData.depth; if (shadow) m.layers.enable(SHADOW_LAYER); m.computeBoundingSphere(); m.name = `${kind}-${part}`; this.group.add(m); out.push(m);
    }
    return out;
  }
}

/** street trees, courtyards, the promenade, the park and the far bank */
export function plantCity(engine, plan) {
  const f = new Forest(engine), r = rng(404), q = engine.quality.trees, spots = [];
  const tone = (k) => { // spring-to-autumn greens like in the film, a few yellow crowns
    const y = r(); const c = y < 0.10 ? [1.75, 1.35, 0.55] : y < 0.24 ? [1.28, 1.12, 0.80] : y < 0.6 ? [0.98, 1.0, 0.95] : [0.80, 0.90, 0.86]; const v = r.range(0.85, 1.12); return c.map((n) => n * v); };
  const add = (x, z, s, kind = 1, y = 0) => { const X = Math.abs(x); if (kind !== 3 && X < 15.4 && z < 16.4 && z > -17) return; spots.push([x, y, z, s, r() * 6.283, ...tone(), kind]); };
  plan.trees.forEach(([x, z, s, k]) => add(x, z, s, k, k === 3 ? 0.4 : 0));
  // pavements
  for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) for (let z = 14; z > -900; z -= r.range(9, 14)) { const j = Math.max(0, Math.round((GRID.z0 - z) / GRID.dz)), dz = Math.abs(z - (GRID.z0 - GRID.dz * j)); if (dz < 13 || !r.chance(0.72)) continue; const x = sx * (GRID.x0 + GRID.dx * i) + s * 6.3; if (x > PARK.x0 - 4 && x < PARK.x1 && z < PARK.z1) continue; if (i === 0 && s * sx < 0 && z > -16) continue; add(x, z, r.range(0.66, 1.05)); }
  for (let j = 0; j < 5; j++) for (const s of [-1, 1]) for (let x = -680; x < 680; x += r.range(10, 15)) { const X = Math.abs(x), i = Math.max(0, Math.round((X - 35) / 88)); if (Math.abs(X - (35 + 88 * i)) < 13 || !r.chance(0.6)) continue; add(x, GRID.z0 - GRID.dz * j + s * 6.3, r.range(0.62, 0.98)); }
  // promenade: groups with gaps, lower towards the tower so that the view stays open
  for (let x = -700; x < 700; x += r.range(4.5, 9)) { const cut = Math.abs(((x / 64 + 0.5) % 1 + 1) % 1 - 0.5) * 64; if (cut < 6 || !r.chance(0.82)) continue; const near = Math.abs(x) < 16; add(x, r.range(44.8, 48.6), near ? r.range(0.42, 0.55) : r.range(0.55, 0.86)); }
  // park, treated as a canopy
  for (let i = 0; i < 1500 * q; i++) { const x = r.range(PARK.x0 + 8, PARK.x1 - 8), z = r.range(PARK.z0 + 8, PARK.z1 - 8); if (Math.hypot((x - 720) / 170, (z + 1080) / 120) < 1) continue; add(x, z, r.range(1.0, 1.5)); }
  for (let i = 0; i < 620 * q; i++) { const x = r.range(-2600, 2600); add(x, GRID.far + r.range(8, 46), r.range(0.9, 1.5), 3, 0.4); }
  for (let i = 0; i < 420 * q; i++) { const x = r.range(-1900, -700), z = r.range(-20, 24); add(x, z, r.range(0.9, 1.4), 3); }
  const A = [makeTree(11, { cards: 900 * q, size: 0.62 }), makeTree(23, { h: 9.4, crown: 4.0, clear: 2.2, blobs: 11, cards: 780 * q, size: 0.60 }), makeTree(37, { h: 12.4, crown: 3.5, clear: 2.8, blobs: 14, cards: 820 * q, size: 0.58 })];
  const B = [makeTree(12, { cards: 230, size: 1.10, detail: 0.4 }), makeTree(25, { h: 9.4, crown: 4.0, clear: 2.2, blobs: 10, cards: 210, size: 1.08, detail: 0.4 }), makeTree(39, { h: 12.4, crown: 3.5, clear: 2.8, blobs: 12, cards: 220, size: 1.05, detail: 0.4 })];
  const D = [makeTree(13, { cards: 62, size: 2.0, blobs: 7, detail: 0.2 }), makeTree(29, { h: 10, crown: 4.4, cards: 60, blobs: 6, size: 2.0, detail: 0.2 })];
  const near = [[], [], []], mid = [[], [], []], far = [[], []];
  spots.forEach((s, i) => { const d = Math.hypot(s[0], s[2] - 10); if (d < 135 && s[8] !== 3) near[i % 3].push(s); else if (d < 430 && s[8] !== 3) mid[i % 3].push(s); else far[i % 2].push(s); });
  near.forEach((l, i) => f.plant(A[i], l, i === 1 ? 'small' : 'broad')); mid.forEach((l, i) => f.plant(B[i], l, 'broad')); far.forEach((l, i) => f.plant(D[i], l, 'broad', { shadow: true, wind: 0 }));
  f.counts = [near, mid, far].map((a) => a.reduce((n, l) => n + l.length, 0));
  return f;
}
