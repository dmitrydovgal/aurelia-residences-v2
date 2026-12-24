/* small helpers without three.js, so that the interface can use the building's dimensions before the engine is loaded */
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f(); f.pick = (a) => a[Math.floor(f() * a.length)]; f.int = (a, b) => Math.floor(f.range(a, b + 1)); f.chance = (p) => f() < p;
  f.norm = () => (f() + f() + f() + f() - 2) * 0.87;
  return f;
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
