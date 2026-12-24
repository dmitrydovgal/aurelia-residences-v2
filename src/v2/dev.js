import * as THREE from 'three';
import { U } from './engine/uniforms.js';

/** DEV only: `__v2.shot({ name, pos, look, … })` renders a still and stores it in node_modules/.v2-shots */
export function installDevTools(engine, world, exp = null) {
  const shot = async (o) => {
    const t0 = performance.now(), blob = await engine.still(o), ms = performance.now() - t0;
    const res = await fetch(`/__v2/shot?name=${o.name || 'still'}.jpg`, { method: 'POST', body: blob });
    const i = engine.renderer.info;
    return { file: await res.text(), ms: Math.round(ms), calls: i.render.calls, tris: i.render.triangles, programs: i.programs?.length, kb: Math.round(blob.size / 1024) };
  };
  /** GPU time of a view in ms: several frames followed by a blocking read */
  const bench = async (o, n = 12) => {
    const c = engine.camera, w = o.w || 1920, h = o.h || 1080; const keep = [c.position.clone(), c.quaternion.clone(), c.fov, c.aspect, engine.evening, engine.size.clone()];
    if (o.pos) { c.position.set(...o.pos); c.lookAt(...o.look); } c.fov = o.fov || 36; c.aspect = w / h; c.updateProjectionMatrix(); if (o.evening !== undefined) engine.evening = o.evening;
    engine.post.setSize(w, h); engine.size.set(w, h);
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), px = new Uint8Array(4), r = engine.renderer;
    const run = (k) => { for (let i = 0; i < k; i++) { engine.time += 1 / 60; for (const f of engine.updates) f(1 / 60, engine); engine.renderer.info.reset(); engine.draw(rt); } r.readRenderTargetPixels(rt, 0, 0, 1, 1, px); };
    run(2); const t = performance.now(); run(n); const ms = (performance.now() - t) / n;
    rt.dispose(); [c.fov, c.aspect, engine.evening] = [keep[2], keep[3], keep[4]]; c.position.copy(keep[0]); c.quaternion.copy(keep[1]); c.updateProjectionMatrix(); engine.post.setSize(keep[5].x, keep[5].y); engine.size.copy(keep[5]);
    return { ms: +ms.toFixed(2), calls: r.info.render.calls, tris: r.info.render.triangles };
  };
  /** `rooms('a', { living: 0, bath: 2 })`: stills of rooms from where a visitor starts, room → evening */
  const rooms = async (prefix, list, o = {}) => { const { homeOf } = await import('./apartment/homes.js'), ROOMS = homeOf(world.apartment.floor).rooms, y = world.apartment.group.position.y, out = []; for (const [k, t] of Object.entries(list)) { const [id, v] = k.split(':'), r = ROOMS[id], e = o.eye?.[k] || r.eye, l = o.look?.[k] || r.look; engine.evening = t; if (o.passes) world.apartment.captureRooms(o.passes); const q = await shot({ w: 1600, h: 900, fov: 60, evening: t, bias: world.apartment.exposureAt({ x: e[0], z: e[2] }, t), ...o, name: `${prefix}-${id}${v || ''}`, pos: [e[0], e[1] + y, e[2]], look: [l[0], l[1] + y, l[2]] }); out.push(`${id} ${q.ms}ms ${q.tris} ${q.calls}`); } engine.evening = 0; return out.join(' | '); };
  const bake = async (o) => (await import('./bake/apartment.js')).bakeApartment(engine, world, o);
  /** a series of views `{ a: [px, py, pz, lx, ly, lz, fov, evening] }` → `<prefix>-a.jpg` */
  const board = async (prefix, list, o = {}) => { const out = []; for (const [k, v] of Object.entries(list)) { const q = await shot({ w: 960, h: 540, near: 0.3, bias: 1, ...o, name: `${prefix}-${k}`, pos: v.slice(0, 3), look: v.slice(3, 6), fov: v[6], evening: v[7] }); out.push(`${k} ${q.ms}ms`); } return out.join(' | '); };
  /** plays `sec` seconds of the visit frame by frame, whatever the browser thinks of background tabs; every `each` seconds a picture is stored as `<name>-<n>.jpg` */
  const play = async (sec, { dt = 1 / 30, name = null, each = 0.5, w = 960, h = 540, go = null } = {}) => {
    const keep = engine.paused; engine.paused = true; let n = 0, next = 0, t = 0, cpu = 0, k = 0; const pics = [];
    while (t < sec - 1e-6) { const a = performance.now(); engine.frame(dt); cpu += performance.now() - a; k++; t += dt; go?.(t); if (name && t >= next) { next += each; const e = exp.frozen; exp.frozen = true; const blob = await engine.still({ w, h, fov: engine.camera.fov, near: engine.camera.near, evening: engine.evening }); exp.frozen = e; await fetch(`/__v2/shot?name=${name}-${n}.jpg`, { method: 'POST', body: blob }); pics.push(`${n}:${t.toFixed(2)}`); n++; } if (k % 12 === 0) await new Promise((r) => setTimeout(r)); }
    engine.paused = keep; return { cpu: +(cpu / k).toFixed(1), pics: pics.join(' ') };
  };
  window.__v2 = { exp, play, board, THREE, U, engine, world, shot, bench, bake, rooms };
}
