import * as THREE from 'three';
import { Geo, rng, smooth, lerp } from '../engine/geo.js';
import { pbr } from '../engine/pbr.js';
import { SHADOW_LAYER } from '../engine/shadows.js';
import { stone, facadeGlass, clearGlass, LINES } from './materials.js';
import { windows, depthLookup } from './windows.js';
import { outline, offsetPath, terraceDepth, PATTERNS, patternOf, FLOORS, floorY, BAYS, bayPath, LEVELS, HALF, BACK } from './plan.js';

/*
 * The residential shaft: sixteen floors, four alternating terrace plans. Each plan is modelled once and instanced four times.
 * Heights are relative to the finished floor of the storey.
 */
const V3 = THREE.Vector3;
export const EDGE = { top: 0.18, bottom: -0.62, curb: 0.16, soffit: -0.50 };

/** n points evenly along a closed curve, starting where the direction from the middle matches the first point of `ref` */
export function resample(path, n) {
  const T = path.total ?? path.reduce((a, q, i) => a + Math.hypot(q.x - path[(i + 1) % path.length].x, q.z - path[(i + 1) % path.length].z), 0);
  let i = 0, acc = 0; const out = [];
  for (let k = 0; k < n; k++) {
    const s = k / n * T;
    for (;;) { const a = path[i % path.length], b = path[(i + 1) % path.length], l = Math.hypot(b.x - a.x, b.z - a.z); if (acc + l >= s || i > path.length * 2) { const t = l ? (s - acc) / l : 0; out.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) }); break; } acc += l; i++; }
  }
  return out;
}

/** ribbon between two curves with the same number of points; planar UVs in metres */
export function ribbon(g, A, ya, B, yb, up, { closed = true, shadeA = null, shadeB = null, split = 1 } = {}) {
  if (A.length !== B.length) { const k = Math.max(A.length, B.length); A = resample(A, k); B = resample(B, k); }
  const n = A.length, rows = closed ? n + 1 : n, base = g.count;
  for (let i = 0; i < rows; i++) for (let k = 0; k <= split; k++) {
    const t = k / split, a = A[i % n], b = B[i % n], x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t), y = lerp(ya, yb, t);
    const dx = b.x - a.x, dz = b.z - a.z, w = Math.hypot(dx, dz) || 1, sl = (yb - ya) / w, l = Math.hypot(1, sl) * (up ? 1 : -1);
    if (shadeA) g.setBake(...shadeA.map((v, j) => lerp(v, shadeB[j], t)));
    g.v(x, y, z, -sl * dx / w / l, 1 / l, -sl * dz / w / l, x, z);
  }
  const m = split + 1;
  for (let i = 0; i + 1 < rows; i++) for (let k = 0; k < split; k++) { const q = base + i * m + k; if (up) g.quad(q, q + 1, q + m + 1, q + m); else g.quad(q, q + m, q + m + 1, q + 1); }
}

/** the limestone edge of a terrace: soffit nose, tall face, rounded top, inner side of the curb */
export function fasciaProfile({ top = EDGE.top, bottom = EDGE.bottom, curb = EDGE.curb, lean = 0.03, r = 0.035 } = {}) {
  const P = []; const arc = (cx, cy, a0, a1, rr, n = 4) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; P.push({ o: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr, n: [Math.cos(a), Math.sin(a)] }); } };
  P.push({ o: -0.10, y: bottom, n: [0, -1] });
  arc(-r - 0.012, bottom + r, -Math.PI / 2, 0, r);                 // nose
  P.push({ o: -0.012, y: bottom + 0.10, n: [1, 0] });
  P.push({ o: 0, y: bottom + 0.112, n: [0.8, -0.6] });              // shadow line under the face
  P.push({ o: lean, y: top - r, n: [1, -0.04] });
  arc(lean - r, top - r, 0, Math.PI / 2, r);
  P.push({ o: lean - curb + 0.012, y: top, n: [0, 1] });
  P.push({ o: lean - curb, y: top - 0.012, n: [-1, 0.2] });
  P.push({ o: lean - curb, y: 0.02, n: [-1, 0] });
  return P;
}

export function edgePath(L, pattern) { return offsetPath(L, (s) => terraceDepth(pattern, s, L)); }

function slabs(L, p, bags) {
  const P = PATTERNS[p], E = edgePath(L, P), n = L.length;
  const inner = L.map((q) => ({ x: q.x - q.nx * 0.30, z: q.z - q.nz * 0.30 }));
  const soffitEdge = E.map((q) => ({ x: q.x - q.nx * 0.095, z: q.z - q.nz * 0.095 })), floorEdge = E.map((q) => ({ x: q.x - q.nx * 0.128, z: q.z - q.nz * 0.128 }));
  bags.stone.setBake(0.80, 0.10, 0.10).sweep(E, fasciaProfile(), { closed: true });
  ribbon(bags.soffit, inner, EDGE.soffit, soffitEdge, EDGE.bottom, false, { shadeA: [0.14, 0.16, 0.7], shadeB: [0.42, 0.62, 0.16], split: 5 });
  ribbon(bags.paver, L.map((q) => ({ x: q.x - q.nx * 0.03, z: q.z - q.nz * 0.03 })), 0.02, floorEdge, 0.02, true, { shadeA: [0.22, 0.05, 0.75], shadeB: [0.55, 0.06, 0.10], split: 5 });
  // balustrade wherever somebody could stand
  let run = [];
  const flush = () => { if (run.length > 3) balustrade(run, bags); run = []; };
  // start the walk where the edge is narrow, so that no run is cut in two
  let k0 = 0; for (let i = 0; i < n; i++) if (E[i].d < E[k0].d) k0 = i;
  for (let i = 0; i <= n; i++) { const q = E[(k0 + i) % n]; if (q.d > 0.86) run.push(q); else flush(); }
  flush();
  return E;
}

export function balustrade(run, bags, { base = 0.05, top = 1.12, inset = 0.066 } = {}) {
  let s = 0; const R = run.map((q, i) => { if (i) s += Math.hypot(q.x - run[i - 1].x, q.z - run[i - 1].z); return { x: q.x - q.nx * inset, z: q.z - q.nz * inset, nx: q.nx, nz: q.nz, s }; });
  bags.clear.setBake(0.8, 0, 0.1).sweep(R, [{ o: 0, y: base, n: [1, 0] }, { o: 0, y: top, n: [1, 0] }]);
  { const g = bags.clear, k = g.count - R.length * 2; for (let i = 0; i < R.length; i++) { g.t.a[(k + i * 2) * 2 + 1] = base; g.t.a[(k + i * 2 + 1) * 2 + 1] = top; } }
  // slim flat handrail with rounded edges
  const w = 0.024, h0 = top - 0.004, h1 = top + 0.018, r = 0.006;
  const rail = []; const c = [[w - r, h0 + r, -Math.PI / 2, 0], [w - r, h1 - r, 0, Math.PI / 2], [-w + r, h1 - r, Math.PI / 2, Math.PI], [-w + r, h0 + r, Math.PI, Math.PI * 1.5]];
  for (const [cx, cy, a0, a1] of c) for (let i = 0; i <= 2; i++) { const a = a0 + (a1 - a0) * i / 2; rail.push({ o: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, n: [Math.cos(a), Math.sin(a)] }); }
  rail.push(rail[0]);
  bags.rail.setBake(0.8, 0.1, 0.1).sweep(R, rail);
}

export const BAGS = ['stone', 'soffit', 'paver', 'frame', 'panel', 'glass', 'clear', 'rail'];

export function towerMaterials(tex, sky, rooms) {
  const lime = tex.get('limestone');
  const glowPars = 'uniform float uFloorGlow[24];';
  // a light line in the shadow gap at the foot of the edge: comes on with the lamps and flares on the floor under the pointer
  const edgeLight = `{ int f = int(vInst.x + .5); float g = uFloorGlow[f], y = vWp.y - (19.4 + (vInst.x - 5.) * 3.6); float k = smoothstep(-.36, -.60, y) * step(y, .0);
      emi += vec3(1.9, 1.08, .46) * g * (k * 2.2 + .62 * smoothstep(-.75, .25, y)); }`;
  const soffitLight = `{ int f = int(vInst.x - .5); float g = f >= 0 ? uFloorGlow[f] : 0.; emi += alb * vec3(1.9, 1.1, .5) * g * (1.6 + 1.8 * vBake.z); }`;
  const floorLight = `{ float g = uFloorGlow[int(vInst.x + .5)]; emi += alb * vec3(1.9, 1.1, .5) * g * (.25 + vBake.z * 1.5); }`;
  return {
    stone: stone(lime, { inst: true, joint: [2.4, 60], jointW: 0.014, rough: 0.60, pars: glowPars, surface: edgeLight, name: 'fascia' }),
    soffit: stone(lime, { inst: true, joint: [2.4, 1.2], jointW: 0.010, rough: 0.62, dirt: 0, pars: glowPars, surface: soffitLight, name: 'soffit' }),
    paver: stone(tex.get('floorstone'), { inst: true, joint: [1.2, 0.6], jointW: 0.008, rough: 0.52, dirt: 0, pars: glowPars, surface: floorLight, name: 'paver' }),
    frame: pbr({ name: 'frame', color: [0.030, 0.0255, 0.0215], rough: 0.42, metal: 0.55, f0: 0.05, defines: { INST: 1 }, surface: 'alb *= .9 + .2 * hash12(floor(vWp.xz * 3.));' }),
    panel: pbr({ name: 'panel', color: [0.034, 0.033, 0.034], rough: 0.34, metal: 0.45, map: tex.get('brushed'), bump: 0.6, defines: { INST: 1 } }),
    glass: facadeGlass({ rooms, noise: sky.noise }),
    clear: clearGlass({ inst: true }),
    rail: pbr({ name: 'rail', color: [0.20, 0.175, 0.145], rough: 0.32, metal: 1, defines: { INST: 1 } }),
    // the same three metals for parts that are not instanced
    frameStatic: pbr({ name: 'frame-static', color: [0.030, 0.0255, 0.0215], rough: 0.42, metal: 0.55, f0: 0.05, surface: 'alb *= .9 + .2 * hash12(floor(vWp.xz * 3.));' }),
    panelStatic: pbr({ name: 'panel-static', color: [0.034, 0.033, 0.034], rough: 0.34, metal: 0.45, map: tex.get('brushed'), bump: 0.6 }),
    railStatic: pbr({ name: 'rail-static', color: [0.20, 0.175, 0.145], rough: 0.32, metal: 1 }),
  };
}

export function buildTower(engine, rooms) {
  const L = outline(), group = new THREE.Group(); group.name = 'tower';
  const mats = towerMaterials(engine.tex, engine.sky, rooms);
  const edges = [], meshes = {};
  for (let p = 0; p < 4; p++) {
    const bags = Object.fromEntries(BAGS.map((k) => [k, new Geo()]));
    edges[p] = slabs(L, p, bags);
    windows(bags, { depth: depthLookup(L, p), seed: 11 + p });
    const floors = FLOORS.filter((k) => patternOf(k) === p);
    for (const name of BAGS) {
      const geo = bags[name].build();
      geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(floors.flatMap((k) => [k, (k * 0.618) % 1, 0, 0])), 4));
      const m = new THREE.InstancedMesh(geo, mats[name], floors.length);
      floors.forEach((k, i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, floorY(k), 0)));
      m.computeBoundingSphere(); m.name = `${name}-${p}`; m.userData.floors = floors;
      if (name !== 'glass' && name !== 'clear') m.layers.enable(SHADOW_LAYER);
      if (name === 'clear') m.renderOrder = 20;
      group.add(m); (meshes[name] ||= []).push(m);
    }
  }
  engine.scene.add(group);
  return { group, mats, meshes, edges, outline: L };
}
