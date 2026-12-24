/* The parts of the story the interface needs before (and without) the 3D engine. */
export const BLOCKS = [
  { id: 'arrival', vh: 190 },
  { id: 'architecture', vh: 270 },
  { id: 'skyline', vh: 230 },
  { id: 'residences', vh: 230 },
  { id: 'evening', vh: 210 },
];
export const HOLD = 3.62;                                  // where the camera stands still in front of the tower
export const HOLD_RANGE = [3.36, 4.04];

/** how much of a chapter's text is visible at u: enters after the block has begun, leaves before it ends */
export const WINDOWS = {
  arrival: [-1, -0.5, 0.30, 0.52],
  architecture: [1.16, 1.34, 1.80, 1.95],
  skyline: [2.20, 2.38, 2.84, 3.00],
  residences: [3.28, 3.42, 3.98, 4.08],
  evening: [4.44, 4.74, 9, 10],
};
export const presence = (w, u) => { const s = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }; return s((u - w[0]) / (w[1] - w[0])) * (1 - s((u - w[2]) / (w[3] - w[2]))); };

/** details explained on the building itself: where, when, what */
export const NOTES = [
  { id: 'terraces', at: [11.2, 55.8, 10.6], show: [1.40, 1.52, 1.74, 1.84], side: 'l', label: 'FORM', title: 'Curved terraces', text: 'Every floor wraps its own planted terrace, so the tower reads as one soft, sculpted volume.' },
  { id: 'stone', at: [9.0, 58.8, 12.9], show: [1.76, 1.86, 2.02, 2.12], side: 'r', label: 'MATERIAL', title: 'Pale limestone', text: 'Honed by hand, warm to the touch, quietly changing colour from dawn to dusk.' },
  { id: 'crown', at: [3.4, 83.2, 9.2], show: [2.38, 2.50, 2.76, 2.88], side: 'r', label: 'PENTHOUSE', title: 'The crown', text: 'One residence under a ring of stone, with glass on every side.' },
  { id: 'pool', at: [-3.4, 77.1, 12.6], show: [2.56, 2.68, 2.88, 2.98], side: 'l', label: 'WATER', title: 'Eleven metres of horizon', text: 'The penthouse pool runs along the river side, open to the evening sun.' },
];

export const HOURS = [{ id: 'golden', name: 'Golden hour', t: 0 }, { id: 'dusk', name: 'Dusk', t: 1 }, { id: 'night', name: 'Night', t: 2 }];
