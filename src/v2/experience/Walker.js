import { BODY } from './nav.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const smoother = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };

/**
 * A person in the flat: position on the floor plan, direction of the gaze. Moves by keys, by gliding along a path, never through
 * walls. yaw 0 looks at the river (+z), a positive turn goes to +x, which is on the left when looking at the river.
 */
export class Walker {
  constructor(nav, { reduced = false } = {}) { this.nav = nav; this.reduced = reduced; this.p = { x: 0, z: 0 }; this.yaw = 0; this.pitch = 0; this.eye = 1.58; this.v = { x: 0, z: 0 }; this.spin = { yaw: 0, pitch: 0 }; this.keys = new Set(); this.glide = null; this.bob = 0; this.moved = false; }

  place(x, z, yaw, pitch = 0) { this.p.x = x; this.p.z = z; this.yaw = yaw; this.pitch = pitch; this.v.x = this.v.z = this.spin.yaw = this.spin.pitch = 0; this.glide = null; }

  /** the world follows the pointer: angles for a drag of (dx, dy) pixels */
  look(dx, dy, perPixel) { if (this.glide) this.glide.free = true; const a = dx * perPixel, b = dy * perPixel; this.yaw += a; this.pitch = clamp(this.pitch + b, -1.15, 1.15); 
    // what is left of the movement after letting go follows its real speed, whatever the frame rate
    const now = performance.now(), t = clamp((now - (this.looked || 0)) / 1000, 0.008, 0.25), run = (old, d) => old * 0.4 + clamp(this.reduced ? 0 : d / t * 0.7, -2, 2) * 0.6; this.looked = now; this.spin.yaw = run(this.spin.yaw, a); this.spin.pitch = run(this.spin.pitch, b);
  }

  /** glide to a point; with `gaze` ({ yaw, pitch }) the visitor turns there on arrival */
  go(to, gaze = null, pace = 1) {
    const path = this.nav.path(this.p, to); if (!path) return false; if (path.total < 0.05 && !gaze) return false;
    const top = clamp(path.total / 3.4, 1.35, 3.3) * pace, T = Math.max(gaze ? Math.max(1.1, Math.abs(wrap(gaze.yaw - this.yaw)) * 0.85) : 0.5, path.total / top + 0.9);
    this.glide = { path, T: this.reduced ? 0.001 : T, t: 0, gaze, yaw0: this.yaw, pitch0: this.pitch, free: false, long: path.total > 2.6 }; this.v.x = this.v.z = 0; return true;
  }
  stop() { this.glide = null; }

  step(dt) {
    const g = this.glide, k = this.keys; let turn = 0, fx = 0, fz = 0;
    if (k.size) {
      const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0), s = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0); turn = (k.has('ArrowLeft') || k.has('KeyQ') ? 1 : 0) - (k.has('ArrowRight') || k.has('KeyE') ? 1 : 0);
      if (f || s) { this.glide = null; const l = Math.hypot(f, s), q = (k.has('ShiftLeft') ? 2.9 : 1.75) / l; fx = (Math.sin(this.yaw) * f - Math.cos(this.yaw) * s) * q; fz = (Math.cos(this.yaw) * f + Math.sin(this.yaw) * s) * q; }
    }
    this.moved = false;
    if (g && this.glide) {
      g.t += dt; const t = clamp(g.t / g.T, 0, 1), P = g.path, s = P.total * smoother(t), n = P.length, i = Math.min(n - 1, Math.floor(s / 0.05)), a = P[i], b = P[Math.min(n - 1, i + 1)], f = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0, x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f;
      this.moved = Math.hypot(x - this.p.x, z - this.p.z) > 1e-4; this.p.x = x; this.p.z = z;
      if (g.gaze && !g.free) { // look where one walks, then at what one came for
        const ahead = P[Math.min(n - 1, i + 26)], back = P[Math.max(0, i - 2)], dir = Math.atan2(ahead.x - back.x, ahead.z - back.z), out = g.long ? smoother(clamp((t - 0.52) / 0.48, 0, 1)) : smoother(t), into = g.long ? smoother(t / 0.34) : 0;
        const w0 = g.yaw0 + wrap(dir - g.yaw0) * into, w = w0 + wrap(g.gaze.yaw - w0) * out, rate = 1 - Math.exp(-dt * (t > 0.8 ? 9 : 4.2)); this.yaw += wrap(w - this.yaw) * (t >= 1 ? 1 : rate);
        this.pitch += ((g.long ? -0.04 : g.pitch0) * (1 - out) + g.gaze.pitch * out - this.pitch) * (t >= 1 ? 1 : rate);
      }
      if (t >= 1) { if (g.gaze && !g.free && Math.abs(wrap(g.gaze.yaw - this.yaw)) > 0.002) this.yaw += wrap(g.gaze.yaw - this.yaw) * 0.12; else { this.glide = null; g.done?.(); } }
    } else {
      const e = 1 - Math.exp(-dt * 9); this.v.x += (fx - this.v.x) * e; this.v.z += (fz - this.v.z) * e;
      if (Math.abs(this.v.x) + Math.abs(this.v.z) > 0.004) { const q = { x: this.p.x + this.v.x * dt, z: this.p.z + this.v.z * dt }; if (this.nav.settle(q)) { this.moved = Math.hypot(q.x - this.p.x, q.z - this.p.z) > 1e-4; this.p.x = q.x; this.p.z = q.z; } }
      const decay = Math.exp(-dt * 5); if (!this.held) { this.yaw += this.spin.yaw * dt; this.pitch = clamp(this.pitch + this.spin.pitch * dt, -1.15, 1.15); } this.spin.yaw *= decay; this.spin.pitch *= decay;
    }
    if (turn) this.yaw += turn * dt * 1.5;
    const sp = this.moved && !this.reduced ? 1 : 0; this.bobK = (this.bobK || 0) + (sp - (this.bobK || 0)) * (1 - Math.exp(-dt * 5)); this.bob += dt * 6.4;
  }

  /** camera pose in storey coordinates */
  pose(out) { const b = this.bobK || 0, c = Math.cos(this.pitch); out.x = this.p.x + Math.cos(this.yaw) * Math.sin(this.bob * 0.5) * 0.006 * b; out.y = this.eye + Math.sin(this.bob) * 0.009 * b; out.z = this.p.z - Math.sin(this.yaw) * Math.sin(this.bob * 0.5) * 0.006 * b; out.dx = Math.sin(this.yaw) * c; out.dy = Math.sin(this.pitch); out.dz = Math.cos(this.yaw) * c; return out; }
}
export { BODY };
