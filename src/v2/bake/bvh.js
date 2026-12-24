/** binned SAH tree over a triangle soup; nodes are written as two vec4 per node: min + first/left, max + count */
export function buildBVH(P) { // P: Float32Array, 9 numbers per triangle
  const n = P.length / 9, B = new Float32Array(n * 6), C = new Float32Array(n * 3), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) { order[i] = i; for (let a = 0; a < 3; a++) { const x = P[i * 9 + a], y = P[i * 9 + 3 + a], z = P[i * 9 + 6 + a], lo = Math.min(x, y, z), hi = Math.max(x, y, z); B[i * 6 + a] = lo; B[i * 6 + 3 + a] = hi; C[i * 3 + a] = (lo + hi) / 2; } }
  const buf = new ArrayBuffer(n * 2 * 32), F = new Float32Array(buf), I = new Uint32Array(buf); let used = 1; const BINS = 16;
  const stack = [[0, 0, n]];
  const bc = new Uint32Array(BINS), bb = new Float32Array(BINS * 6), rArea = new Float32Array(BINS), rCount = new Uint32Array(BINS);
  while (stack.length) {
    const [id, from, count] = stack.pop(), o = id * 8; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], cl = [Infinity, Infinity, Infinity], ch = [-Infinity, -Infinity, -Infinity];
    for (let k = from; k < from + count; k++) { const i = order[k]; for (let a = 0; a < 3; a++) { const l = B[i * 6 + a], h = B[i * 6 + 3 + a], c = C[i * 3 + a]; if (l < lo[a]) lo[a] = l; if (h > hi[a]) hi[a] = h; if (c < cl[a]) cl[a] = c; if (c > ch[a]) ch[a] = c; } }
    F.set(lo, o); F.set(hi, o + 4); const area = (x, y, z) => x * y + y * z + z * x, whole = area(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    let best = count * whole, ba = -1, bs = 0;
    if (count > 2) for (let a = 0; a < 3; a++) {
      const w = ch[a] - cl[a]; if (w < 1e-7) continue; bc.fill(0); for (let b = 0; b < BINS; b++) { bb[b * 6] = bb[b * 6 + 1] = bb[b * 6 + 2] = Infinity; bb[b * 6 + 3] = bb[b * 6 + 4] = bb[b * 6 + 5] = -Infinity; }
      const s = BINS * 0.99999 / w; for (let k = from; k < from + count; k++) { const i = order[k], b = Math.floor((C[i * 3 + a] - cl[a]) * s), q = b * 6; bc[b]++; for (let e = 0; e < 3; e++) { if (B[i * 6 + e] < bb[q + e]) bb[q + e] = B[i * 6 + e]; if (B[i * 6 + 3 + e] > bb[q + 3 + e]) bb[q + 3 + e] = B[i * 6 + 3 + e]; } }
      let l0 = Infinity, l1 = Infinity, l2 = Infinity, h0 = -Infinity, h1 = -Infinity, h2 = -Infinity, c = 0;
      for (let b = BINS - 1; b > 0; b--) { const q = b * 6; if (bc[b]) { l0 = Math.min(l0, bb[q]); l1 = Math.min(l1, bb[q + 1]); l2 = Math.min(l2, bb[q + 2]); h0 = Math.max(h0, bb[q + 3]); h1 = Math.max(h1, bb[q + 4]); h2 = Math.max(h2, bb[q + 5]); c += bc[b]; } rCount[b] = c; rArea[b] = c ? area(h0 - l0, h1 - l1, h2 - l2) : 0; }
      l0 = l1 = l2 = Infinity; h0 = h1 = h2 = -Infinity; c = 0;
      for (let b = 0; b < BINS - 1; b++) { const q = b * 6; if (bc[b]) { l0 = Math.min(l0, bb[q]); l1 = Math.min(l1, bb[q + 1]); l2 = Math.min(l2, bb[q + 2]); h0 = Math.max(h0, bb[q + 3]); h1 = Math.max(h1, bb[q + 4]); h2 = Math.max(h2, bb[q + 5]); c += bc[b]; } if (!c || !rCount[b + 1]) continue; const cost = whole * 1.2 + c * area(h0 - l0, h1 - l1, h2 - l2) + rCount[b + 1] * rArea[b + 1]; if (cost < best) { best = cost; ba = a; bs = cl[a] + (b + 1) / s; } }
    }
    if (ba < 0 && count > 8) { ba = 0; for (let a = 1; a < 3; a++) if (ch[a] - cl[a] > ch[ba] - cl[ba]) ba = a; bs = (cl[ba] + ch[ba]) / 2; if (ch[ba] - cl[ba] < 1e-7) ba = -2; }
    if (ba < 0) { I[o + 3] = from; I[o + 7] = count; continue; }
    let i = from, j = from + count - 1; while (i <= j) { if (C[order[i] * 3 + ba] < bs) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; } }
    if (i === from || i === from + count) i = from + (count >> 1);
    const L = used; used += 2; I[o + 3] = L; I[o + 7] = 0; stack.push([L, from, i - from], [L + 1, i, from + count - i]);
  }
  return { nodes: new Float32Array(buf.slice(0, used * 32)), order };
}
