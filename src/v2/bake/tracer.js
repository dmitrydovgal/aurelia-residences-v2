import { buildBVH } from './bvh.js';

/*
 * DEV only. A diffuse path tracer on WebGPU. For every sample point (texel or vertex) it returns the average radiance arriving over the hemisphere,
 * for daylight (sky, plus sunlight after at least one bounce) and for the lamps. Direct sun is left to the shadow map of the site.
 */
const WGSL = /* wgsl */ `
struct Params { sun: vec4f, sunCol: vec4f, first: u32, count: u32, sample: u32, spp: u32, bounces: u32, lights: u32, skyW: u32, skyH: u32, glass: f32, a: f32, b: f32, c: f32 };
@group(0) @binding(0) var<storage, read> nodes: array<vec4f>;
@group(0) @binding(1) var<storage, read> tris: array<vec4f>;
@group(0) @binding(2) var<storage, read> mats: array<vec4f>;
@group(0) @binding(3) var<storage, read> lights: array<vec4f>;
@group(0) @binding(4) var<storage, read> points: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> accA: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> accB: array<vec4f>;
@group(0) @binding(7) var<storage, read> sky: array<vec4f>;
@group(0) @binding(8) var<uniform> P: Params;
@group(0) @binding(9) var<storage, read_write> accC: array<vec4f>;

var<private> rs: u32;
fn rnd() -> f32 { rs = rs * 747796405u + 2891336453u; let w = ((rs >> ((rs >> 28u) + 4u)) ^ rs) * 277803737u; return f32((w >> 22u) ^ w) * 2.3283064e-10; }
fn hashU(x: u32) -> u32 { var v = x; v = (v ^ 61u) ^ (v >> 16u); v = v * 9u; v = v ^ (v >> 4u); v = v * 0x27d4eb2du; return v ^ (v >> 15u); }

struct Hit { t: f32, tri: u32 };
fn slab(o: vec3f, inv: vec3f, lo: vec3f, hi: vec3f, far: f32) -> f32 { let a = (lo - o) * inv; let b = (hi - o) * inv; let mn = min(a, b); let mx = max(a, b); let n = max(max(mn.x, mn.y), max(mn.z, 0.)); let f = min(min(mx.x, mx.y), min(mx.z, far)); return select(1e30, n, n <= f); }

/** mode 0: nearest hit; mode 1: anything on the way (thin cloth lets part of the light through) */
fn trace(o: vec3f, d: vec3f, far: f32, any_: bool) -> Hit {
  var h = Hit(far, 0xffffffffu); let inv = 1. / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9)); var st: array<u32, 40>; var sp = 0u; var id = 0u;
  loop {
    let a = nodes[id * 2u]; let b = nodes[id * 2u + 1u]; let cnt = bitcast<u32>(b.w); let l = bitcast<u32>(a.w);
    if (cnt > 0u) {
      for (var i = l; i < l + cnt; i++) {
        let v = tris[i * 3u]; let e1 = tris[i * 3u + 1u].xyz; let e2 = tris[i * 3u + 2u].xyz; let p = cross(d, e2); let det = dot(e1, p); if (abs(det) < 1e-12) { continue; }
        let f = 1. / det; let s = o - v.xyz; let u = f * dot(s, p); if (u < 0. || u > 1.) { continue; } let q = cross(s, e1); let w = f * dot(d, q); if (w < 0. || u + w > 1.) { continue; } let t = f * dot(e2, q);
        if (t > 1e-5 && t < h.t) { let m = mats[u32(v.w)]; if (any_) { if (m.w > .5 && rnd() < m.w - .5) { continue; } return Hit(t, i); } h = Hit(t, i); }
      }
      if (sp == 0u) { break; } sp--; id = st[sp]; continue;
    }
    let ta = slab(o, inv, nodes[l * 2u].xyz, nodes[l * 2u + 1u].xyz, h.t); let tb = slab(o, inv, nodes[l * 2u + 2u].xyz, nodes[l * 2u + 3u].xyz, h.t);
    if (ta > 1e29 && tb > 1e29) { if (sp == 0u) { break; } sp--; id = st[sp]; continue; }
    if (ta <= tb) { id = l; if (tb < 1e29) { st[sp] = l + 1u; sp++; } } else { id = l + 1u; if (ta < 1e29) { st[sp] = l; sp++; } }
  }
  return h;
}

fn basis(n: vec3f) -> mat3x3f { let s = select(-1., 1., n.z >= 0.); let a = -1. / (s + n.z); let b = n.x * n.y * a; return mat3x3f(vec3f(1. + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n); }
fn cosine(n: vec3f, u: vec2f) -> vec3f { let r = sqrt(u.x); let f = 6.2831853 * u.y; return normalize(basis(n) * vec3f(r * cos(f), r * sin(f), sqrt(max(0., 1. - u.x)))); }

fn skyAt(d: vec3f) -> vec3f { let u = fract(atan2(d.x, d.z) / 6.2831853 + 1.) * f32(P.skyW); let v = clamp(acos(clamp(d.y, -1., 1.)) / 3.14159265 * f32(P.skyH), 0., f32(P.skyH) - 1.); return sky[u32(v) * P.skyW + min(u32(u), P.skyW - 1u)].rgb; }

/** light arriving directly from lamp i at a random point of it: xyz unshadowed value, also returns the point */
struct Lit { e: vec3f, p: vec3f };
fn lamp(i: u32, p: vec3f, n: vec3f, r: vec2f) -> Lit {
  let a = lights[i * 4u]; let b = lights[i * 4u + 1u]; let c = lights[i * 4u + 2u]; let e = lights[i * 4u + 3u]; var q = a.xyz; var k = 0.; let kind = u32(a.w);
  if (kind == 0u) { q += b.xyz * (r.x * 2. - 1.) + c.xyz * (r.y * 2. - 1.); let d = q - p; let l2 = max(dot(d, d), 4e-4); let w = d / sqrt(l2); let nl = normalize(cross(b.xyz, c.xyz)); k = max(dot(n, w), 0.) * max(-dot(nl, w), 0.) * 4. * length(b.xyz) * length(c.xyz) / (3.14159265 * l2); }
  else { let rad = b.w; if (kind == 1u) { let z = r.x * 2. - 1.; let f = r.y * 6.2831853; let s = sqrt(1. - z * z); q += rad * .9 * vec3f(s * cos(f), z, s * sin(f)); } else { let m = basis(b.xyz); let s = sqrt(r.x) * rad; q += m[0] * s * cos(r.y * 6.2831853) + m[1] * s * sin(r.y * 6.2831853); }
    let d = q - p; let l2 = max(dot(d, d), 4e-4); let w = d / sqrt(l2); k = max(dot(n, w), 0.) * rad * rad / l2; if (kind == 2u) { k *= smoothstep(c.w, c.x, -dot(b.xyz, w)); } }
  return Lit(e.rgb * k, q);
}
fn lamps(p: vec3f, n: vec3f) -> vec3f {
  var sum = 0.; var pick = vec3f(0.); var at = vec3f(0.); var w = 0.;
  for (var i = 0u; i < P.lights; i++) { let l = lamp(i, p, n, vec2f(rnd(), rnd())); let k = l.e.r * .3 + l.e.g * .6 + l.e.b * .1; if (k <= 0.) { continue; } sum += k; if (rnd() * sum < k) { pick = l.e; at = l.p; w = k; } }
  if (sum <= 0.) { return vec3f(0.); } let d = at - p; let L = length(d); let h = trace(p, d / L, L - .012, true); if (h.tri != 0xffffffffu) { return vec3f(0.); } return pick * (sum / w);
}
fn sunlight(p: vec3f, n: vec3f) -> vec3f { let nl = dot(n, P.sun.xyz); if (nl <= 0.) { return vec3f(0.); } let h = trace(p, P.sun.xyz, 1e4, true); if (h.tri != 0xffffffffu) { return vec3f(0.); } return P.sunCol.rgb * nl; }

@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; } let k = P.first + id.x; let q = points[k * 2u]; let m = points[k * 2u + 1u]; if (m.w < .5) { return; }
  var A = vec3f(0.); var B = vec3f(0.); var near = 0.; var sq = vec2f(0.); let Y = vec3f(.3, .6, .1); let thin = q.w > .5; let r0 = hashU(k * 2u + 1u); let rot = vec2f(f32(hashU(r0) >> 8u), f32(hashU(r0 + 77u) >> 8u)) / 16777216.;
  for (var s = 0u; s < P.spp; s++) {
    let A0 = A; let B0 = B;
    let i = P.sample + s; rs = hashU(k ^ hashU(i * 0x9E3779B9u + 13u)); var n = normalize(m.xyz); if (thin && (i & 1u) == 1u) { n = -n; } var p = q.xyz + n * .0025; var T = vec3f(1.);
    let j = f32(select(i, i >> 1u, thin)); var u = fract(rot + j * vec2f(.7548776662, .5698402910));
    for (var b = 0u; b < P.bounces; b++) {
      if (b == 0u) { B += lamps(p, n); } else { B += T * min(lamps(p, n), vec3f(5.)); A += T * sunlight(p, n); }
      let d = cosine(n, u); let h = trace(p, d, 1e5, false);
      if (h.tri == 0xffffffffu) { A += T * skyAt(d); break; }
      if (b == 0u && h.t < .014) { near += 1.; }
      let v = tris[h.tri * 3u]; let e1 = tris[h.tri * 3u + 1u].xyz; let e2 = tris[h.tri * 3u + 2u].xyz; let M = mats[u32(v.w)]; var g = normalize(cross(e1, e2)); if (dot(g, d) > 0.) { g = -g; }
      T *= M.rgb; var side = 1.; if (M.w > .25 && rnd() < .42) { side = -1.; }   // cloth and leaves pass light on
      p = p + d * h.t + g * side * .0018; n = g * side;
      let mx = max(T.r, max(T.g, T.b)); if (b > 1u) { let c = clamp(mx * 1.6, .05, 1.); if (rnd() > c) { break; } T /= c; }
      u = vec2f(rnd(), rnd());
    }
    let dA = dot(A - A0, Y); let dB = dot(B - B0, Y); sq += vec2f(dA * dA, dB * dB);
  }
  accC[k] += vec4f(sq, near, 0.);
  accA[k] += vec4f(A, f32(P.spp)); accB[k] += vec4f(B, f32(P.spp));
}`;

export class Tracer {
  static async create() {
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), dev = await ad.requestDevice({ requiredLimits: { maxStorageBuffersPerShaderStage: Math.min(10, ad.limits.maxStorageBuffersPerShaderStage), maxStorageBufferBindingSize: Math.min(1 << 29, ad.limits.maxStorageBufferBindingSize), maxBufferSize: Math.min(1 << 29, ad.limits.maxBufferSize) } });
    const mod = dev.createShaderModule({ code: WGSL }), info = await mod.getCompilationInfo(); const bad = info.messages.filter((m) => m.type === 'error'); if (bad.length) throw new Error(bad.map((m) => `${m.lineNum}: ${m.message}`).join('\n'));
    const t = new Tracer(); t.dev = dev; t.pipe = await dev.createComputePipelineAsync({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } }); dev.addEventListener('uncapturederror', (e) => console.error('WebGPU', e.error.message)); return t;
  }
  #buf(data, usage = GPUBufferUsage.STORAGE) { const b = this.dev.createBuffer({ size: Math.max(16, Math.ceil(data.byteLength / 16) * 16), usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC, mappedAtCreation: true }); new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)); b.unmap(); return b; }

  /** soup: { P: 9 floats per triangle, M: material index per triangle }, mats: [[r, g, b, flag]], flag 0.3 = translucent, 0.5 + x = translucent and lets x of the shadow rays through */
  scene({ P, M }, mats, lights, sky, sun) {
    const t0 = performance.now(), { nodes, order } = buildBVH(P), n = order.length, T = new Float32Array(n * 12);
    for (let i = 0; i < n; i++) { const s = order[i] * 9, o = i * 12; for (let a = 0; a < 3; a++) { T[o + a] = P[s + a]; T[o + 4 + a] = P[s + 3 + a] - P[s + a]; T[o + 8 + a] = P[s + 6 + a] - P[s + a]; } T[o + 3] = M[order[i]]; }
    const L = new Float32Array(Math.max(1, lights.length) * 16); lights.forEach((l, i) => { const o = i * 16; L.set([l.p.x, l.p.y, l.p.z, l.type], o); if (l.type === 0) { L.set([l.u.x, l.u.y, l.u.z, 0, l.v.x, l.v.y, l.v.z, 0], o + 4); } else { L.set(l.type === 2 ? [l.dir.x, l.dir.y, l.dir.z] : [0, 1, 0], o + 4); L[o + 7] = l.r; L[o + 8] = l.inner ?? 1; L[o + 11] = l.outer ?? 0; } L.set(l.rgb, o + 12); });
    this.s = { nodes: this.#buf(nodes), tris: this.#buf(T), mats: this.#buf(new Float32Array(mats.flat())), lights: this.#buf(L), sky: this.#buf(sky.data), skyW: sky.w, skyH: sky.h, count: lights.length, sun }; return { triangles: n, nodes: nodes.length / 8, ms: Math.round(performance.now() - t0) };
  }

  /** points: Float32Array of 8 per point (position, thin | normal, valid) → { a, b } Float32Array rgba (sum, samples) */
  async run(points, { spp = 256, bounces = 6, onProgress = () => {} } = {}) {
    const { dev, s } = this, n = points.length / 8, pts = this.#buf(points), zero = new Float32Array(n * 4), A = this.#buf(zero), B = this.#buf(zero), C = this.#buf(zero), U = dev.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const bind = dev.createBindGroup({ layout: this.pipe.getBindGroupLayout(0), entries: [s.nodes, s.tris, s.mats, s.lights, pts, A, B, s.sky, U, C].map((buffer, binding) => ({ binding, resource: { buffer } })) });
    const D = new ArrayBuffer(80), F = new Float32Array(D), I = new Uint32Array(D); F.set([s.sun.dir.x, s.sun.dir.y, s.sun.dir.z, 0, ...s.sun.col, 0]); I[12] = bounces; I[13] = s.count; I[14] = s.skyW; I[15] = s.skyH;
    let batch = 16384, per = 2, lost = null; dev.lost.then((i) => { lost = i; }); const t0 = performance.now();
    for (let i = 0; i < spp; i += per) {
      for (let f = 0; f < n;) {
        const c = Math.min(batch, n - f); I[8] = f; I[9] = c; I[10] = i; I[11] = per; dev.queue.writeBuffer(U, 0, D); const e = dev.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(this.pipe); p.setBindGroup(0, bind); p.dispatchWorkgroups(Math.ceil(c / 64)); p.end();
        if (lost) throw new Error(`GPU lost: ${lost.message}`); const t = performance.now(); dev.queue.submit([e.finish()]); await dev.queue.onSubmittedWorkDone(); const ms = performance.now() - t; f += c; if (c === batch) batch = Math.max(4096, Math.min(81920, Math.round(batch * Math.min(1.5, Math.max(0.3, 90 / Math.max(ms, 1))) / 64) * 64))   // short jobs: the driver resets a GPU that is busy for two seconds;
      }
      onProgress((i + per) / spp, performance.now() - t0);
    }
    const read = async (b) => { const r = dev.createBuffer({ size: n * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), e = dev.createCommandEncoder(); e.copyBufferToBuffer(b, 0, r, 0, n * 16); dev.queue.submit([e.finish()]); await r.mapAsync(GPUMapMode.READ); const a = new Float32Array(r.getMappedRange().slice(0)); r.destroy(); return a; };
    const out = { a: await read(A), b: await read(B), c: await read(C), ms: Math.round(performance.now() - t0) }; for (const b of [pts, A, B, C, U]) b.destroy(); return out;
  }
  dispose() { this.dev.destroy(); }
}
