import { BACK_BAYS, FRONT_BAYS, SLIDER } from './shell.js';
import { bayPath, PENT, PENT_BAYS } from '../world/plan.js';
import { buildSignature } from './rooms.js';
import { buildClassic } from './classic.js';
import { buildPenthouse, PH } from './penthouse.js';

/*
 * What the renderer has to know about each residence beyond its geometry. Storey coordinates.
 *   probes   where the reflection of a room is captured and the box it is projected onto
 *   eye      x, z and how far the eye opens there at golden hour, dusk and night; blended on the way from one to the next
 *   mirror   plane of the bathroom mirror and the place from which it can be seen
 *   glass    room (0 living, 1 dining, 2 bedroom, 3 bath) behind a point of the glass line; soffit: height and reach of what the panes mirror from outside
 */
const PROBE_OF = { facade: 'living', door: 'living', fire: 'living', halo: 'bath' }, SKY = { min: [-400, -40, -400], max: [400, 400, 400] };
const at = (x0, x1, z) => [{ x: x0, z, nx: 0, nz: 1 }, { x: x1, z, nx: 0, nz: 1 }];

const river = {
  host: 'tower', sdf: 'river', probeOf: PROBE_OF,
  probes: {
    living: { at: [-5.4, 1.45, 5.4], min: [-9.95, 0, 0], max: [-1.45, 3.0, 11.46] }, dining: { at: [0.6, 1.62, 6.3], min: [-0.97, 0, 0], max: [4.4, 2.95, 11.46] }, kitchen: { at: [0.2, 1.50, 3.9], min: [-0.97, 0, 0.3], max: [4.4, 2.8, 11.46] },
    bedroom: { at: [6.6, 1.50, 8.2], min: [4.6, 0, 4.55], max: [9.95, 2.95, 11.46] }, bath: { at: [6.9, 1.50, 2.6], min: [4.6, 0, 0], max: [9.9, 2.72, 4.4] }, terrace: { at: [-1.6, 1.55, 12.9], ...SKY },
  },
  mirror: { axis: 'z', at: 0.045, seen: (p) => p.x > 4.6 && p.z < 4.45 }, inside: (p, h) => h > 0 && h < 3.1 && Math.abs(p.x) < 14 && p.z > 0 && p.z < 15.5, indoors: (p) => p.z < 11.5,
  glass: { room: 'vWp.x < -1.2 ? 0 : vWp.x < 4.5 ? 1 : 2', soffit: [2.96, 3.06, 2.4], shower: 2.108 }, shadow: { centre: [0.4, 2.1, 6.6], half: 12.6, up: 5.6 }, backBays: BACK_BAYS,
  panes(pane, body, leaf) {
    const wide = Object.values(SLIDER).map((q) => q[0]); for (const b of FRONT_BAYS) if (b.kind !== 'panel' && !(b.side === 'front' && wide.includes(b.at[0]))) pane(body, bayPath(b, 10), 0.10, 2.96, 0);
    pane(body, at(-5.40, -3.74, 11.465), 0.14, 2.90, 0); pane(body, at(0.90, 2.565, 11.465), 0.14, 2.90, 0); pane(body, at(2.635, 4.30, 11.525), 0.14, 2.90, 0); pane(leaf, at(-3.665, -2.0, 11.525), 0.14, 2.90, 0);
    pane(body, [{ x: 5.626, z: 0.012, nx: 1, nz: 0 }, { x: 5.626, z: 1.438, nx: 1, nz: 0 }], 0.01, 2.108, 1);
  },
  // solid slabs and walls as the sun sees them: the visible surfaces are thin and would let light through along the seams
  solids: [[-9.93, 3.09, -0.25, 9.93, 3.55, 11.43], [-0.97, 2.83, -0.25, 4.4, 3.09, 5.0], [4.6, 2.75, -0.25, 9.93, 3.09, 4.4], [9.905, 0, -0.25, 9.97, 3.09, 2.45], [-9.97, 0, -0.25, 9.97, 3.09, -0.02], [-9.97, -0.4, -0.2, 9.97, -0.03, 11.4]],
};

const crown = {
  host: 'crown', sdf: 'crown', probeOf: PROBE_OF,
  probes: {
    living: { at: [0.7, 1.55, 2.5], min: [-1.5, 0, -2.0], max: [7.67, 3.25, 6.97] }, dining: { at: [-4.6, 1.45, 3.2], min: [-7.67, 0, 0.3], max: [-1.78, 3.25, 6.97] }, kitchen: { at: [-5.1, 1.52, -0.65], min: [-7.67, 0, -1.36], max: [-1.78, 3.12, 6.97] },
    bedroom: { at: [5.0, 1.5, -5.4], min: [1.7, 0, -10.57], max: [7.67, 3.25, -2.2] }, bath: { at: [0.35, 1.5, -6.2], min: [-2.2, 0, -10.57], max: [1.5, 2.92, -2.2] }, terrace: { at: [0.3, 1.55, 8.4], ...SKY },
  },
  mirror: { axis: 'x', at: -2.155, seen: (p) => p.x > -2.2 && p.x < 1.75 && p.z < -2.1 && p.z > -10.6 }, inside: (p, h) => h > 0 && h < 3.5 && Math.abs(p.x) < 13.5 && p.z > -11 && p.z < 15.5, indoors: (p) => Math.abs(p.x) < PENT.half && p.z < PENT.front && p.z > PENT.back,
  glass: { room: 'vWp.z < -2.1 ? (vWp.x > 1.6 ? 2 : 3) : vWp.x < -1.5 ? 1 : 0', soffit: [3.46, 3.60, 2.1], shower: 2.30 }, shadow: { centre: [0, 2.6, 1.2], half: 15.5, up: 9 },
  panes(pane, body, leaf) {
    const y1 = PENT.height - 0.10; for (const b of PENT_BAYS) if (!b.core && b.kind !== 'slide') pane(body, bayPath(b, 14, PENT), 0.10, y1, 0);
    pane(body, at(-2.60, -0.935, 6.965), 0.14, y1 - 0.1, 0); pane(leaf, at(-0.865, 0.80, 7.025), 0.14, y1 - 0.1, 0); pane(body, [{ x: -0.70, z: -2.215, nx: 1, nz: 0 }, { x: -0.70, z: -3.94, nx: 1, nz: 0 }], 0.01, 2.292, 1);
  },
  solids: [[-7.6, PH + 0.03, -10.5, 7.6, 4.2, 6.9], [-7.6, 0, -10.5, -2.24, 3.6, -2.24], [-7.6, 0, -2.19, 2.18, 3.6, -2.01], [3.27, 0, -2.19, 7.6, 3.6, -2.01], [1.51, 0, -10.5, 1.69, 3.6, -4.47], [1.51, 0, -3.43, 1.69, 3.6, -2.2], [-7.6, -0.4, -10.5, 7.6, -0.03, 6.9]],
};

export const FLATS = {
  classic: { ...river, build: buildClassic, home: 8, eye: { living: [-5.4, 5.0, 1.35, 1.32, 1.05], dining: [1.7, 8.2, 1.40, 1.45, 1.2], kitchen: [1.6, 2.6, 1.80, 1.50, 1.2], bedroom: [7.2, 7.8, 1.00, 1.20, 0.95], bath: [7.3, 2.2, 1.02, 1.10, 0.90], terrace: [-1.0, 13.4, 0.92, 1.05, 1.0] } },
  signature: { ...river, build: buildSignature, home: 12, eye: { living: [-5.4, 5.0, 1.35, 1.25, 0.95], dining: [1.7, 8.2, 1.30, 1.15, 0.90], kitchen: [1.6, 2.6, 1.70, 1.15, 0.90], bedroom: [7.2, 7.8, 1.00, 1.20, 0.95], bath: [7.3, 2.2, 1.02, 1.10, 0.90], terrace: [-1.0, 13.4, 0.92, 1.05, 1.0] } },
  penthouse: { ...crown, build: buildPenthouse, home: 21, eye: { living: [2.6, 2.4, 1.25, 1.25, 1.0], dining: [-4.6, 4.8, 1.25, 1.2, 1.0], kitchen: [-4.6, 0, 1.5, 1.2, 1.0], bedroom: [4.8, -6.4, 1.3, 1.25, 1.0], bath: [-0.35, -6.4, 1.7, 1.8, 1.55], terrace: [0, 10.5, 0.92, 1.05, 1.0], west: [10, 1, 0.92, 1.05, 1.0], east: [-10, 1, 0.92, 1.05, 1.0] } },
};
