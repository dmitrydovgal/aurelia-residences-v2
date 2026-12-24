import * as THREE from 'three';
import { U } from './uniforms.js';
import { Sky, sunDirection } from './sky.js';
import { Post } from './post.js';
import { SunShadows } from './shadows.js';
import { TexGen } from './texgen.js';
import { pickTier } from './quality.js';
import { Governor } from './governor.js';

/**
 * Owns the renderer, the light of the evening and the frame. World modules hang their objects into `scene` and may register
 *   onUpdate(dt, engine)   per frame, before drawing
 *   onPrepass(engine)      off-screen passes that need this frame's camera (reflections)
 */
export class Engine {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not available');
    this.canvas = canvas;
    this.quality = { ...pickTier(gl) };
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, alpha: false, depth: false, stencil: false, reversedDepthBuffer: true });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false;
    r.debug.checkShaderErrors = import.meta.env.DEV;
    THREE.ColorManagement.enabled = false;
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true;
    this.camera = new THREE.PerspectiveCamera(36, 1.6, 0.08, 14000); this.camera._reversedDepth = r.capabilities.reversedDepthBuffer === true; this.camera.updateProjectionMatrix(); // three would only find out during the first frame
    this.sky = new Sky(r);
    this.tex = new TexGen(r);
    this.shadows = new SunShadows(r, this.quality);
    this.post = new Post(r, { samples: this.quality.samples });
    this.scene.add(this.sky.mesh);
    this.sun = sunDirection();
    this.time = 0; this.evening = 0; this.exposureBias = 1; this.scale = 1; this.updates = []; this.prepasses = []; this.size = new THREE.Vector2(1, 1);
    this.governor = new Governor(this.quality.minScale); this.running = false; this.shift = new THREE.Vector2(); // moves the picture inside the frame (NDC), so that panels do not cover the tower
  }

  onUpdate(f) { this.updates.push(f); return f; }
  onPrepass(f) { this.prepasses.push(f); return f; }

  resize(w, h) {
    this.css = [w, h];
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr) * this.scale;
    const x = Math.max(2, Math.round(w * dpr)), y = Math.max(2, Math.round(h * dpr));
    if (x === this.size.x && y === this.size.y) return;
    this.size.set(x, y); this.renderer.setPixelRatio(1); this.renderer.setSize(x, y, false); this.post.setSize(x, y);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** t: 0 golden hour · 1 dusk · 2 night */
  setEvening(t) { this.evening = t; }

  applyLight() {
    const e = this.sky.apply(this.evening, this.time);
    U.uExposure.value = e.exposure * this.exposureBias;
    const s = U.uSunCol.value;
    U.uBounce.value.setRGB(s.r * 0.30, s.g * 0.255, s.b * 0.20);
    const n = Math.max(0, (e.night - 0.08) / 0.92);
    U.uWarm.value.setRGB(1.30, 0.74, 0.33).multiplyScalar(0.06 + 0.62 * n);
    this.light = e; this.reflections?.apply(e); this.apartment?.applyLight(this.evening);
  }

  draw(target = null) {
    const r = this.renderer;
    U.uTime.value = this.time;
    this.applyLight();
    this.camera.updateMatrixWorld(); this.aim();
    for (const f of this.prepasses) f(this);
    r.setRenderTarget(this.post.main); r.clear(true, true, false);
    r.render(this.scene, this.camera);
    this.post.finish(target, this.time);
    r.setRenderTarget(null);
  }

  /** projection with the picture moved by `shift` */
  aim() {
    const c = this.camera, s = this.shift; c.updateProjectionMatrix(); if (!s.x && !s.y) return; const e = c.projectionMatrix.elements; e[8] = -s.x; e[9] = -s.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }

  frame(dt) {
    this.time += dt;
    for (const f of this.updates) f(dt, this);
    this.renderer.info.reset();
    this.draw();
  }

  start() {
    if (this.running) return; this.running = true;
    let last = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      const ms = now - last; last = now;
      if (this.paused) return;
      this.frame(Math.min(0.05, ms / 1000));
      if (this.governor.push(ms)) { this.scale = this.governor.scale; this.resize(...this.css); }
    };
    this.raf = requestAnimationFrame(tick);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  /** environment cubes of the key moments; `scene` members listed in `extra` (city, river) are captured with the sky */
  bakeEnvironments(extra = []) { this.sky.bakeEnvironments(extra); }

  /** DEV: a finished picture of any size as a PNG blob */
  async still({ pos, look, fov = 36, evening, w = 1600, h = 900, near = 0.1, time, bias }) {
    const c = this.camera, keep = [c.position.clone(), c.quaternion.clone(), c.fov, c.aspect, c.near, this.evening, this.size.clone(), this.time, this.exposureBias];
    if (pos) c.position.set(...pos); if (look) c.lookAt(...look);
    c.fov = fov; c.aspect = w / h; c.near = near; c.updateProjectionMatrix();
    if (evening !== undefined) this.evening = evening; if (time !== undefined) this.time = time; if (bias) this.exposureBias = bias;
    this.post.setSize(w, h); this.size.set(w, h);
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false });
    for (const f of this.updates) f(0, this);
    this.renderer.info.reset();
    this.draw(rt);
    const px = new Uint8Array(w * h * 4); this.renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose();
    const cv = new OffscreenCanvas(w, h), g = cv.getContext('2d'), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    g.putImageData(img, 0, 0);
    [c.fov, c.aspect, c.near, this.evening] = [keep[2], keep[3], keep[4], keep[5]]; c.position.copy(keep[0]); c.quaternion.copy(keep[1]); c.updateProjectionMatrix();
    this.time = keep[7]; this.exposureBias = keep[8]; this.post.setSize(keep[6].x, keep[6].y); this.size.copy(keep[6]);
    return cv.convertToBlob({ type: 'image/jpeg', quality: 0.93 });
  }
}
