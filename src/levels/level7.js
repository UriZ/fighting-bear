// Fire and Ice: on foot across frozen plains with lava running under the ice, volcanoes smoking all round,
// and a woolly mammoth at the end of it.
export const level7 = {
  id: 'fire',
  name: 'Fire and Ice',
  loading: 'Lighting the volcanoes…',
  fire: true,
  intro: ['Fire and Ice', 'Mind the lava'],
  start: { x: 0, z: 8 },
  maxZ: 16,
  halfWidth: 17,
  land: [{ zMax: 70, zMin: -380 }],
  floes: [],
  /** Rivers of lava under the ice, for the look of it: each crosses the plain from `x0` to `x1` around `z`. */
  rivers: [
    { z: -28, x0: -40, x1: 40, tilt: 9, w: 3.2 },
    { z: -112, x0: -40, x1: 40, tilt: -12, w: 4 },
    { z: -178, x0: -40, x1: 40, tilt: 7, w: 3.6 },
    { z: -262, x0: -40, x1: 40, tilt: -6, w: 5 },
  ],
  /** Where the ice has melted through: open lava. Walk round. */
  lava: [
    { x: -9, z: -36, r: 2.6 }, { x: 8, z: -50, r: 2.3 },
    { x: -2, z: -86, r: 3.2 }, { x: 11, z: -101, r: 2.2 }, { x: -11, z: -118, r: 2.6 },
    { x: 5, z: -146, r: 2.8 }, { x: -7, z: -170, r: 2.4 }, { x: 9, z: -186, r: 2 },
    { x: -14, z: -236, r: 2.2 }, { x: 14, z: -258, r: 2.2 },
  ],
  obstacles: [
    { x: -8, z: -14, r: 1.7 }, { x: 9, z: -24, r: 1.9 }, { x: 2, z: -42, r: 1.6 },
    { x: -6, z: -96, r: 1.6 }, { x: 6, z: -124, r: 1.8 },
    { x: -9, z: -142, r: 1.7 }, { x: 0, z: -160, r: 1.6 },
    { x: -8, z: -248, r: 1.5 }, { x: 8, z: -244, r: 1.5 },
  ],
  // The sword waits in a block of ice just past the first fight: time to try it out.
  pickups: [
    { weapon: 'mega', carrier: 'alpha' },
    { weapon: 'sword', ice: true, x: 0, z: -66 },
    { gear: 'belt', ice: true, x: 12, z: -132 },
    { weapon: 'missile', ice: true, x: -10, z: -196 },
  ],
  encounters: [
    {
      id: 'ashwolves',
      title: 'Ash Wolves',
      objective: 'Break the wolf pack',
      triggerZ: -14,
      backZ: 6,
      gateZ: -60,
      checkpoint: { x: 0, z: -4 },
      waves: [
        [{ type: 'wolf', x: -8, z: -38 }, { type: 'wolf', x: 3, z: -44 }, { type: 'wolf', x: 11, z: -38 }],
        [{ type: 'wolf', x: -12, z: -48 }, { type: 'wolf', x: 12, z: -50 }, { type: 'alpha', x: 0, z: -54 }],
      ],
    },
    {
      id: 'fireridge',
      title: 'Fire Ridge',
      objective: 'Beat the pack on the ridge',
      triggerZ: -92,
      backZ: -76,
      gateZ: -156,
      checkpoint: { x: 0, z: -74 },
      waves: [
        [{ type: 'wolf', x: -10, z: -118 }, { type: 'wolf', x: 0, z: -124 }, { type: 'wolf', x: 10, z: -120 }, { type: 'wolf', x: 4, z: -132 }],
        [{ type: 'alpha', x: -8, z: -134 }, { type: 'alpha', x: 8, z: -136 }, { type: 'wolf', x: 0, z: -142 }, { type: 'wolf', x: -12, z: -128 }],
      ],
    },
    {
      id: 'mammoth',
      title: 'The Woolly Mammoth',
      objective: 'Beat the mammoth',
      triggerZ: -214,
      backZ: -206,
      gateZ: -290,
      checkpoint: { x: 0, z: -200 },
      arena: { x: 0, z: -250, r: 22 },
      waves: [[{ type: 'mammoth', x: 0, z: -274 }]],
    },
  ],
  home: { x: 0, z: -326, r: 3.2 },
};
