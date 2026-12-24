import * as THREE from 'three';
import { U } from '../engine/uniforms.js';
import { MATS } from '../apartment/materials.js';
import { pack } from '../apartment/light.js';
import { FLATS } from '../apartment/flats.js';
import { floorY } from '../world/plan.js';
import { Tracer } from './tracer.js';

/* DEV only: `await __v2.bake({ id, spp })` traces the light of one residence and stores it in public/v2-data */

/** small lat-long picture of what the building sees at a key moment (sky, city, river) */
function panorama(engine, cube, w = 256, h = 128) {
  const r = engine.renderer, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c: { value: cube } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv; uniform samplerCube c; void main(){ vec3 s = vec3(0.); for (int i = 0; i < 64; i++) { vec2 o = (vec2(float(i % 8), float(i / 8)) + .5) / 8. - .5; vec2 u = vUv + o / vec2(${w}., ${h}.); float a = u.x * 6.2831853, t = u.y * 3.14159265; s += min(textureLod(c, vec3(sin(a) * sin(t), cos(t), cos(a) * sin(t)), 0.).rgb, vec3(12.)); } gl_FragColor = vec4(s / 64., 1.); }` }));
  const old = r.getRenderTarget(); r.setRenderTarget(rt); r.render(q, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); r.setRenderTarget(old); const px = new Float32Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose(); q.geometry.dispose(); q.material.dispose(); return { data: px, w, h };
}
const mean = (p) => { const s = [0, 0, 0]; let k = 0; for (let y = 0; y < p.h; y++) { const t = (y + 0.5) / p.h * Math.PI; for (let x = 0; x < p.w; x++) { const a = (x + 0.5) / p.w * Math.PI * 2, z = Math.cos(a) * Math.sin(t); if (z <= 0) continue; const w = Math.sin(t) * z, i = (y * p.w + x) * 4; for (let c = 0; c < 3; c++) s[c] += p.data[i + c] * w; k += w; } } return s.map((v) => v / k); };

export function soup({ tower, podium, crown }, flat) {
  const P = [], M = [], mats = [], ids = {}; const mat = (name, a, thin = 0) => (ids[name] ??= (mats.push([...a, thin]), mats.length - 1));
  const add = (geo, id, dy = 0) => { const p = geo.attributes.position.array, ix = geo.index.array; for (let i = 0; i < ix.length; i++) { const o = ix[i] * 3; P.push(p[o], p[o + 1] + dy, p[o + 2]); } for (let i = 0; i < ix.length / 3; i++) M.push(id); };
  for (const p of flat.data.parts) { const b = MATS[p.mat].bake; if (!b.skip) add(p.geo, mat(p.mat, b.a, p.mat === 'sheer' ? 0.5 + 0.30 : b.thin ? 0.3 : 0)); }
  const st = mat('stone-out', [0.58, 0.53, 0.46]), dark = mat('void', [0.03, 0.03, 0.03]), box = (x0, y0, z0, x1, y1, z1, id = dark) => add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), id);
  if (flat.spec.host === 'crown') {
    const c = crown.meshes, d = -floorY(21); for (const n of ['stone', 'ring', 'under', 'roof', 'paver', 'soffit']) add(c[n].geometry, st, d); add(podium.meshes.stone.geometry, st, d); add(c.rail.geometry, mat('rail-out', [0.2, 0.17, 0.14]), d); add(c.coreFrame.geometry, dark, d); add(c.tile.geometry, mat('pool', [0.10, 0.22, 0.24]), d);
    for (const b of flat.spec.solids) if (b[1] > 1 || b[4] < 0 || b[3] < -2) box(...b); return { P: new Float32Array(P), M: new Uint32Array(M), mats };
  }
  for (const n of ['stone', 'soffit', 'paver']) { add(tower.meshes[n][0].geometry, st); add(tower.meshes[n][1].geometry, st, 3.6); } add(tower.meshes.rail[0].geometry, mat('rail-out', [0.2, 0.17, 0.14]));
  box(-9.98, -0.6, -0.4, 9.98, 3.7, -0.2); box(-9.95, 3.12, -0.3, 9.95, 3.2, 11.4); box(-9.95, -0.3, -0.3, 9.95, -0.04, 11.4);
  return { P: new Float32Array(P), M: new Uint32Array(M), mats };
}

function samplePoints(data) {
  const S = data.size, vertex = data.parts.filter((p) => !p.lightmap), nv = vertex.reduce((a, p) => a + p.geo.attributes.position.count, 0), texels = data.rects.reduce((a, r) => a + r.w * r.h, 0), Q = new Float32Array((nv + texels) * 8), at = new Uint32Array(texels); let k = 0;
  for (const p of vertex) { const a = p.geo.attributes.position.array, n = p.geo.attributes.normal.array, b = MATS[p.mat].bake; for (let i = 0; i < a.length / 3; i++, k++) Q.set([a[i * 3], a[i * 3 + 1], a[i * 3 + 2], b.thin ? 1 : 0, n[i * 4] / 32767, n[i * 4 + 1] / 32767, n[i * 4 + 2] / 32767, b.skip ? 0 : 1], k * 8); }
  let t = 0; for (const r of data.rects) { const lu = r.u.length(), lv = r.v.length(), e = 0.006; for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++, k++, t++) { const s = Math.min(1 - e / lu, Math.max(e / lu, i / (r.w - 1))), v = Math.min(1 - e / lv, Math.max(e / lv, j / (r.h - 1))); Q.set([r.p.x + r.u.x * s + r.v.x * v, r.p.y + r.u.y * s + r.v.y * v, r.p.z + r.u.z * s + r.v.z * v, 0, r.n.x, r.n.y, r.n.z, 1], k * 8); at[t] = (r.y + j) * S + r.x + i; } }
  return { Q, nv, texels, at };
}
const enc = (v) => Math.max(0, Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / 4) * 255)));

const Y = (a, o) => a[o] * 0.3 + a[o + 1] * 0.6 + a[o + 2] * 0.1;

/** vertices: edge-aware smoothing along the surface, guided by how uncertain each value is. Points buried in a neighbouring object take the light of the open ones around them */
function smoothVertices(parts, sets, vars, buried, passes = 5) {
  let o = 0;
  for (const part of parts) {
    const g = part.geo, P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, n = P.length / 3, id = new Uint32Array(n), key = new Map(); let m = 0; const first = [];
    for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 4000)},${Math.round(P[i * 3 + 1] * 4000)},${Math.round(P[i * 3 + 2] * 4000)},${Math.round(N[i * 4] / 6000)},${Math.round(N[i * 4 + 1] / 6000)},${Math.round(N[i * 4 + 2] / 6000)}`; let j = key.get(k); if (j === undefined) { key.set(k, j = m++); first.push(i); } id[i] = j; }
    const nb = Array.from({ length: m }, () => new Set()); for (let t = 0; t < I.length; t += 3) { const a = id[I[t]], b = id[I[t + 1]], c = id[I[t + 2]]; if (a !== b) { nb[a].add(b); nb[b].add(a); } if (b !== c) { nb[b].add(c); nb[c].add(b); } if (a !== c) { nb[a].add(c); nb[c].add(a); } }
    const cnt = new Float32Array(m), open = new Uint8Array(m).fill(1); for (let i = 0; i < n; i++) cnt[id[i]]++; for (let i = 0; i < n; i++) if (buried[o + i] > 0.55) open[id[i]] = 0;
    const dot = (a, b) => { const i = first[a] * 4, j = first[b] * 4; return Math.max(0, (N[i] * N[j] + N[i + 1] * N[j + 1] + N[i + 2] * N[j + 2]) / 1.0737e9); };
    sets.forEach((v, si) => {
      let A = new Float32Array(m * 3), W = new Float32Array(m); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) A[id[i] * 3 + c] += v[(o + i) * 3 + c] / cnt[id[i]]; W[id[i]] += vars[si][o + i] / cnt[id[i]] ** 2; }
      const ok = open.slice(); for (let q = 0; q < 6; q++) { const add = []; for (let i = 0; i < m; i++) if (!ok[i]) { let w = 0; const a = [0, 0, 0]; for (const j of nb[i]) if (ok[j]) { const k = 0.02 + dot(i, j); w += k; for (let c = 0; c < 3; c++) a[c] += A[j * 3 + c] * k; } if (w) { A.set(a.map((x) => x / w), i * 3); add.push(i); } } add.forEach((i) => { ok[i] = 1; }); if (!add.length) break; }
      for (let q = 0; q < passes; q++) { const B = A.slice(), V = W.slice(); for (let i = 0; i < m; i++) { const l = Y(B, i * 3); let w = 1, a = B[i * 3], b = B[i * 3 + 1], c = B[i * 3 + 2], s2 = V[i]; for (const j of nb[i]) { const k = 0.7 * dot(i, j) ** 6 * Math.exp(-Math.abs(Y(B, j * 3) - l) / (2.5 * Math.sqrt(V[i] + V[j]) + 0.02 * l + 1e-4)); w += k; a += B[j * 3] * k; b += B[j * 3 + 1] * k; c += B[j * 3 + 2] * k; s2 += V[j] * k * k; } A[i * 3] = a / w; A[i * 3 + 1] = b / w; A[i * 3 + 2] = c / w; W[i] = s2 / (w * w); } }
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) v[(o + i) * 3 + c] = A[id[i] * 3 + c];
    });
    o += n;
  }
}
/** texels hidden behind furniture take the light of the visible ones next to them, otherwise their darkness leaks out along the edge */
function fillRects(img, bur, rects, S) {
  for (let q = 0; q < 3; q++) { const src = img.slice(), was = bur.slice(); for (const r of rects) for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const o = (r.y + y) * S + r.x + x; if (was[o] <= 0.55) continue; let w = 0; const a = [0, 0, 0]; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Q = y + j; if (X < 0 || Q < 0 || X >= r.w || Q >= r.h) continue; const p = (r.y + Q) * S + r.x + X; if (was[p] > 0.55) continue; w++; for (let c = 0; c < 3; c++) a[c] += src[p * 3 + c]; } if (w) { for (let c = 0; c < 3; c++) img[o * 3 + c] = a[c] / w; bur[o] = 0; } } }
}
/** à-trous wavelet filter per surface: wide where the light is even, stops at differences larger than the measured noise */
function smoothRects(img, vr, rects, S) {
  const H = [1 / 16, 1 / 4, 3 / 8, 1 / 4, 1 / 16];
  for (const r of rects) {
    const n = r.w * r.h; let A = new Float32Array(n * 3), V = new Float32Array(n); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const s = (r.y + y) * S + r.x + x, d = y * r.w + x; for (let c = 0; c < 3; c++) A[d * 3 + c] = img[s * 3 + c]; V[d] = vr[s]; }
    { const B = A.slice(); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const d = y * r.w + x, l = Y(B, d * 3); let m1 = 0, m2 = 0, s = 0, k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if ((!i && !j) || x + i < 0 || y + j < 0 || x + i >= r.w || y + j >= r.h) continue; const q = Y(B, ((y + j) * r.w + x + i) * 3); s += q; k++; if (q > m1) { m2 = m1; m1 = q; } else if (q > m2) m2 = q; } if (l > m1 && l > 1.6 * s / k) { const f = m2 / l; for (let c = 0; c < 3; c++) A[d * 3 + c] *= f; } } } // single sparks
    for (const step of [1, 2, 4, 8, 16]) {
      if (step * 2 >= Math.min(r.w, r.h) && step > 1) break; const B = A, W = V, F = new Float32Array(n); A = new Float32Array(n * 3); V = new Float32Array(n);
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { let s = 0, k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Q = y + j; if (X < 0 || Q < 0 || X >= r.w || Q >= r.h) continue; const w = (2 - Math.abs(i)) * (2 - Math.abs(j)); s += W[Q * r.w + X] * w; k += w; } F[y * r.w + x] = Math.sqrt(s / k); }
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const d = y * r.w + x, l = Y(B, d * 3), sg = 3.2 * F[d] + 0.006 * l + 1e-5; let w = 0, a = 0, b = 0, c = 0, v = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i * step, Q = y + j * step; if (X < 0 || Q < 0 || X >= r.w || Q >= r.h) continue; const p = Q * r.w + X, k = H[i + 2] * H[j + 2] * Math.exp(-Math.abs(Y(B, p * 3) - l) / sg); w += k; a += B[p * 3] * k; b += B[p * 3 + 1] * k; c += B[p * 3 + 2] * k; v += W[p] * k * k; } A[d * 3] = a / w; A[d * 3 + 1] = b / w; A[d * 3 + 2] = c / w; V[d] = v / (w * w); }
    }
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const s = (r.y + y) * S + r.x + x, d = y * r.w + x; for (let c = 0; c < 3; c++) img[s * 3 + c] = A[d * 3 + c]; }
  }
}

export async function bakeApartment(engine, world, { id = 'signature', spp = 256, bounces = 6, save = true, log = console.log } = {}) {
  const flat = world.apartment.flats[id], data = FLATS[id].build(), paused = engine.paused; engine.paused = true;
  const sky = [0, 1, 2].map((i) => panorama(engine, engine.reflections.cubes[i].texture)), m = sky.map(mean), day = m.map((a) => a.map((v, c) => +(v / m[0][c]).toFixed(4)));
  engine.sky.apply(0, 0); const s = U.uSunCol.value, sun = { dir: engine.sun, col: [s.r, s.g, s.b] };
  const tr = await Tracer.create(), sc = soup(world, flat), info = tr.scene(sc, sc.mats, data.lights, sky[0], sun), pts = samplePoints(data); log('bake', JSON.stringify(info), 'points', pts.Q.length / 8, 'sky', JSON.stringify(m), 'sun', JSON.stringify(sun.col));
  let next = 0; const { a, b, c: mo, ms } = await tr.run(pts.Q, { spp, bounces, onProgress: (f, t) => { if (f >= next) { log(`bake ${Math.round(f * 100)} % ${Math.round(t / 1000)} s`); next = f + 0.2; } } }); tr.dispose();
  const S = data.size, nv = pts.nv, total = pts.Q.length / 8, vari = [a, b].map((q, qi) => { const v = new Float32Array(total); for (let i = 0; i < total; i++) { const w = a[i * 4 + 3] || 1, m1 = Y(q, i * 4) / w; v[i] = Math.max(0, mo[i * 4 + qi] / w - m1 * m1) / w; } return v; });
  const buried = new Float32Array(nv), vert = [a, b].map((q) => { const v = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) { const w = a[i * 4 + 3] || 1; for (let c = 0; c < 3; c++) v[i * 3 + c] = q[i * 4 + c] / w; } return v; });
  for (let i = 0; i < nv; i++) buried[i] = mo[i * 4 + 2] / (a[i * 4 + 3] || 1); smoothVertices(data.parts.filter((p) => !p.lightmap), vert, vari, buried);
  const sets = [a, b].map((q, qi) => {
    const img = new Float32Array(S * S * 3), vr = new Float32Array(S * S), bur = new Float32Array(S * S); for (let t = 0; t < pts.texels; t++) { const o = (nv + t) * 4, d = pts.at[t], w = a[o + 3] || 1; img[d * 3] = q[o] / w; img[d * 3 + 1] = q[o + 1] / w; img[d * 3 + 2] = q[o + 2] / w; vr[d] = vari[qi][nv + t]; bur[d] = mo[o + 2] / w; } fillRects(img, bur, data.rects, S); smoothRects(img, vr, data.rects, S);
    const px = new Uint8ClampedArray(S * S * 4).fill(255); for (const r of data.rects) for (let y = -1; y <= r.h; y++) for (let x = -1; x <= r.w; x++) { const f = ((r.y + Math.min(r.h - 1, Math.max(0, y))) * S + r.x + Math.min(r.w - 1, Math.max(0, x))) * 3, o = ((r.y + y) * S + r.x + x) * 4, g = Math.random() - 0.5; for (let c = 0; c < 3; c++) px[o + c] = Math.round(Math.sqrt(Math.max(0, img[f + c]) / 4) * 255 + g); }
    const v = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) v[i * 4 + c] = enc(vert[qi][i * 3 + c]); return { px, v };
  });
  const bitmaps = [], files = []; for (const q of sets) { const cv = new OffscreenCanvas(S, S); cv.getContext('2d').putImageData(new ImageData(q.px, S, S), 0, 0); bitmaps.push(await createImageBitmap(cv, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); files.push(await cv.convertToBlob({ type: 'image/webp', quality: 1 })); }
  const meta = { hash: data.hash, stamp: Date.now().toString(36), spp, bounces, size: S, vertices: nv, day };
  if (save) { const put = async (name, body) => (await fetch(`/__v2/bake?name=${name}`, { method: 'POST', body })).text(); const gz = await new Response(new Blob([pack(sets[0].v, sets[1].v)]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); await put(`${id}-day.webp`, files[0]); await put(`${id}-lamps.webp`, files[1]); await put(`${id}.bin`, gz); await put(`${id}.json`, JSON.stringify(meta)); log('saved', files.map((f) => f.size), gz.size); }
  flat.setLight({ ...meta, mapA: bitmaps[0], mapB: bitmaps[1], vertexA: sets[0].v, vertexB: sets[1].v }); engine.paused = paused; return { ms, day, points: pts.Q.length / 8, ...info };
}
