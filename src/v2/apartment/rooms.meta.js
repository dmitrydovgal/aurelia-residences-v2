/** the rooms a visitor can choose: where to stand, where to look, floor area */
export const ROOMS = {
  living: { name: 'Living room', area: 58.4, eye: [-5.75, 1.56, 0.95], look: [-4.55, 1.28, 9.0], spot: [-5.7, 2.0] },
  dining: { name: 'Dining room', area: 34.9, eye: [-0.30, 1.56, 5.35], look: [3.15, 1.12, 10.2], spot: [0.2, 5.8] },
  kitchen: { name: 'Kitchen', area: 26.8, eye: [0.05, 1.56, 4.75], look: [2.75, 1.10, 0.4], spot: [0.2, 4.6] },
  bedroom: { name: 'Bedroom', area: 36.5, eye: [5.50, 1.56, 9.25], look: [8.35, 1.0, 4.6], spot: [5.5, 8.4] },
  bath: { name: 'Bathroom', area: 23.4, eye: [5.35, 1.56, 4.0], look: [8.3, 1.02, 0.9], spot: [5.7, 3.4] },
  terrace: { name: 'Terrace', area: 41.6, eye: [0.35, 1.62, 13.05], look: [-6.6, 1.05, 12.15], spot: [-2.6, 12.6] },
};
