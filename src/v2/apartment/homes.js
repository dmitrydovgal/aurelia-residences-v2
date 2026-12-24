import { ROOMS } from './rooms.meta.js';
import { DIV, PART, BATH_Z, SLIDER } from './plan.meta.js';
import { outline, offsetPath, PATTERNS, patternOf, terraceDepth, crownEdge, HALF, FRONT, RF, PENT, POOL, LEVELS } from '../world/plan.js';

/*
 * The three residences of the tower: who lives on which storey, the rooms, and the plan that navigation, flight and the little map share.
 * Storey coordinates; no three.js and no materials in here, the interface loads it before the engine.
 */
const arc = (cx, cz, r, a0, a1, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });

/* ---- floors 5 to 20: the river half of the storey ---- */
const river = {
  edge: (k) => { const L = outline(); return offsetPath(L, (s) => terraceDepth(PATTERNS[patternOf(k)], s, L)).map((q) => [q.x, q.z]); }, edgeId: patternOf,
  front: FRONT, door: [SLIDER.living[0] + 1.84, SLIDER.living[1] - 0.03], grid: { x0: -14, z0: -0.4, nx: 281, nz: 162 },
  /** distance to the glass line, positive inside (the back half of the storey does not belong to the flat) */
  glass(x, z) { const ax = Math.abs(x); return z > FRONT - RF && ax > HALF - RF ? RF - Math.hypot(ax - (HALF - RF), z - (FRONT - RF)) : Math.min(HALF - ax, FRONT - z); },
  inner: (x, z) => z - 0.02, outer: (x, z) => (z < 0.6 ? z - 0.6 : 1e9), far: (x, z, g) => g < -3.4 || (g < 0 && z < 0),
  room(x, z) { if (this.glass(x, z) < 0.02 || z > FRONT - 0.1) return 'terrace'; if (x > (PART.x0 + PART.x1) / 2) return z < BATH_Z + 0.07 ? 'bath' : 'bedroom'; if (x < (DIV.x0 + DIV.x1) / 2) return 'living'; return z < 5.0 ? 'kitchen' : 'dining'; },
  /** full-height walls */
  solid(x, z) {
    if (z < 0 && Math.abs(x) < 10) return true; if (x > DIV.x0 && x < DIV.x1 && z > DIV.z0 && z < DIV.z1) return true;
    if (x > PART.x0 && x < PART.x1 && z < FRONT && z > 0 && !(z > 5.70 && z < 6.75)) return true; return z > BATH_Z && z < BATH_Z + 0.15 && x > PART.x1 && x < HALF && !(x > 5.20 && x < 6.10);
  },
  // the way in: share of the flight, [x, height above the floor, z], yaw, pitch, lens
  flight: [[0.32, [-2.5, 3.4, 42], Math.PI, -0.055, 36], [0.47, [-2.8, 2.05, 21.5], Math.PI, -0.040, 43], [0.565, [-2.8, 1.74, 14.9], Math.PI - 0.02, -0.035, 50], [0.635, [-2.9, 1.62, 11.4], Math.PI - 0.22, -0.045, 55], [0.80, [-4.75, 1.57, 6.5], 1.85, -0.060, 60]], out: [-2.8, 2.3, 27],
  map: {
    view: [-14.2, -15.4, 28.4, 15.9], clip: -0.2, flat: [[-10, 0], ...arc(-6.4, 7.9, 3.6, 180, 90), ...arc(6.4, 7.9, 3.6, 90, 0), [10, 0]], back: 'M-10 0H10',
    areas: { living: [-9.9, DIV.x0, 0.05, 11.4], kitchen: [DIV.x1, PART.x0, 0.05, 5.0], dining: [DIV.x1, PART.x0, 5.0, 11.4], bedroom: [PART.x1, 9.9, BATH_Z + 0.15, 11.4], bath: [PART.x1, 9.9, 0.05, BATH_Z] }, round: ['living', 'bedroom'],
    label: { living: [-6.0, 6.2], kitchen: [1.7, 1.5], dining: [1.7, 8.0], bedroom: [7.2, 7.6], bath: [7.3, 2.2], terrace: [-0.6, 12.85] },
    walls: [[DIV.x0, DIV.z0, DIV.x1, DIV.z1], [PART.x0, 0, PART.x1, 5.7], [PART.x0, 6.75, PART.x1, 11.4], [PART.x1, BATH_Z, 5.2, BATH_Z + 0.16], [6.1, BATH_Z, 10, BATH_Z + 0.16]],
  },
};

/* ---- floor 21: the whole pavilion, the terrace runs around three sides ---- */
export const P21 = { wall: [-2.2, -2.0], door: [2.2, 3.25], bath: [1.5, 1.7], bathDoor: [-4.45, -3.45], core: [-2.4, -2.2], fire: { x0: -1.78, x1: -1.22, z0: 0.3, z1: 4.1 }, slider: [-2.7, 0.9] };
const crown = {
  edge: () => crownEdge().map((q) => [q.x, q.z]), edgeId: () => 'crown',
  front: PENT.front, door: [P21.slider[0] + 1.84, P21.slider[1] - 0.03], grid: { x0: -13, z0: -10.8, nx: 261, nz: 256 },
  glass(x, z) {
    const ax = Math.abs(x), { half: h, front: f, back: b, rf, rb } = PENT; if (ax > h - rf && z > f - rf) return rf - Math.hypot(ax - (h - rf), z - (f - rf)); if (ax > h - rb && z < b + rb) return rb - Math.hypot(ax - (h - rb), z - (b + rb)); return Math.min(h - ax, f - z, z - b);
  },
  inner: () => 1e9, outer: (x, z) => (z < -0.8 ? z + 2.2 : 1e9), far: (x, z, g) => g < -8 || (g < 0 && z < -2.4),
  room(x, z) { if (this.glass(x, z) < 0.02) return 'terrace'; if (z < -2.1) return x > 1.6 ? 'bedroom' : 'bath'; if (x > -1.5) return 'living'; return z < 2.5 ? 'kitchen' : 'dining'; },
  solid(x, z) {
    const q = P21, i = (v, [a, b]) => v > a && v < b; if (Math.abs(x) > PENT.half) return false; if (i(z, q.wall) && !i(x, q.door)) return true;
    if (z < q.wall[0] && ((i(x, q.bath) && !i(z, q.bathDoor)) || (x < q.core[1]))) return true; return x > q.fire.x0 && x < q.fire.x1 && z > q.fire.z0 && z < q.fire.z1;
  },
  flight: [[0.30, [2.6, 5.2, 44], Math.PI, -0.085, 36], [0.46, [0.9, 3.6, 24], Math.PI, -0.075, 43], [0.57, [0.1, 2.35, 14.6], Math.PI, -0.060, 50], [0.68, [0, 1.70, 8.0], Math.PI - 0.10, -0.045, 55], [0.82, [0.35, 1.58, 3.2], Math.PI - 0.62, -0.050, 60]], out: [0, 3.2, 27],
  map: {
    view: [-13.6, -15.0, 27.2, 26.2], clip: -99, flat: [[-7.7, -8.6], ...arc(-4.7, 4.0, 3.0, 180, 90), ...arc(4.7, 4.0, 3.0, 90, 0), ...arc(5.7, -8.6, 2.0, 0, -90), ...arc(-5.7, -8.6, 2.0, -90, -180)],
    areas: { living: [-1.22, 7.6, -2.0, 6.9], kitchen: [-7.6, -1.78, -2.0, 2.5], dining: [-7.6, -1.78, 2.5, 6.9], bedroom: [1.7, 7.6, -10.5, -2.2], bath: [-2.2, 1.5, -10.5, -2.2] }, round: ['living', 'bedroom', 'dining'],
    label: { living: [3.2, 0.4], kitchen: [-4.7, 1.7], dining: [-4.7, 6.1], bedroom: [4.6, -9.3], bath: [-0.35, -5.6], terrace: [0, 8.1] }, water: [[POOL.x0, POOL.z0, POOL.x1, POOL.z1]], core: [-7.7, -10.6, -2.4, -2.2],
    walls: [[-7.7, -2.2, 2.2, -2.0], [3.25, -2.2, 7.7, -2.0], [1.5, -10.6, 1.7, -4.45], [1.5, -3.45, 1.7, -2.2], [-2.4, -10.6, -2.2, -2.2], [P21.fire.x0, P21.fire.z0, P21.fire.x1, P21.fire.z1]],
  },
};
export const PLANS = { river, crown };

const PENTHOUSE = {
  living: { name: 'Lounge', area: 78.6, eye: [0.35, 1.58, -0.95], look: [3.9, 1.12, 4.6] },
  dining: { name: 'Dining room', area: 28.4, eye: [-2.35, 1.56, 2.75], look: [-5.3, 1.12, 5.4] },
  kitchen: { name: 'Kitchen', area: 25.7, eye: [-2.55, 1.56, 2.35], look: [-5.6, 1.10, -1.2] },
  bedroom: { name: 'Main bedroom', area: 49.2, eye: [3.05, 1.56, -3.75], look: [5.4, 1.0, -8.8] },
  bath: { name: 'Bathroom', area: 30.6, eye: [0.75, 1.56, -3.6], look: [-0.75, 1.0, -8.6] },
  terrace: { name: 'Pool terrace', area: 214, eye: [7.35, 1.66, 9.95], look: [-3.5, 0.55, 11.2] },
};

export const TYPES = {
  classic: { id: 'classic', name: 'Classic', range: '5–10', line: 'Pale ash, white plaster and an easy, open plan.', plan: river, rooms: ROOMS },
  signature: { id: 'signature', name: 'Signature', range: '11–20', line: 'Honed stone, walnut and hidden light.', plan: river, rooms: ROOMS },
  penthouse: { id: 'penthouse', name: 'Penthouse', range: '21', line: 'One residence under the stone ring, with a pool of its own.', plan: crown, rooms: PENTHOUSE },
};
export const typeOf = (k) => (k === LEVELS.crown ? 'penthouse' : k <= 10 ? 'classic' : 'signature');
export const homeOf = (k) => TYPES[typeOf(k)] || TYPES.signature;
