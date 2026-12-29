// Level data only. The journey runs toward -Z; home is at the far end.
// Add a level by writing another file with this shape.
export const level1 = {
  id: 'strait',
  name: 'The Strait',
  intro: ['The way home', 'Follow the orange light'],
  start: { x: 0, z: 8 },
  maxZ: 16,
  halfWidth: 17,
  land: [
    { zMax: 70, zMin: -64 },
    { zMax: -182, zMin: -330 },
  ],
  floes: [
    { x: -1, z: -70, r: 4.6 },
    { x: 6, z: -77.5, r: 4.2 },
    { x: -3, z: -82, r: 4.8 },
    { x: 4, z: -89.5, r: 5 },
    { x: -6, z: -94, r: 4.2 },
    { x: 1, z: -100, r: 5.2 },
    { x: 9, z: -105, r: 4 },
    { x: -5, z: -108, r: 4.6 },
    { x: 2, z: -115, r: 5.4 },
    { x: -1, z: -125.5, r: 4.5 },
    { x: 0, z: -150, r: 13.5 },
    { x: 2, z: -168.5, r: 3.4 },
    { x: -1, z: -176.5, r: 3.8 },
  ],
  // Solid ice: blocks movement, beams and the orca's laser.
  obstacles: [
    { x: -9, z: -12, r: 1.8 },
    { x: 8, z: -24, r: 2.1 },
    { x: -6, z: -37, r: 1.7 },
    { x: 11, z: -44, r: 1.9 },
    { x: -6.5, z: -145, r: 1.5 },
    { x: 6.5, z: -154, r: 1.5 },
  ],
  // How each is found: see sim/finds.js.
  pickups: [{ weapon: 'mega', carrier: 'alpha' }, { gear: 'belt', ice: true, x: -10, z: -54 }, { weapon: 'freeze', ice: true, x: 9, z: -105.5 }, { weapon: 'grenade', carrier: 'raider', wave: 1 }, { weapon: 'icicle', sunk: true, x: 8, z: -132 }],
  encounters: [
    {
      id: 'wolves',
      title: 'Wolf Ridge',
      objective: 'Break the wolf pack',
      triggerZ: -14,
      backZ: 6,
      gateZ: -58,
      checkpoint: { x: 0, z: -4 },
      waves: [
        [
          { type: 'wolf', x: -8, z: -38 },
          { type: 'wolf', x: 2, z: -42 },
          { type: 'wolf', x: 10, z: -36 },
        ],
        [
          { type: 'wolf', x: -12, z: -46 },
          { type: 'wolf', x: 12, z: -48 },
          { type: 'alpha', x: 0, z: -52 },
        ],
      ],
    },
    {
      id: 'sharks',
      title: 'Broken Water',
      objective: 'Sink the hunters between the floes',
      triggerZ: -68,
      backZ: -58,
      gateZ: -121,
      checkpoint: { x: 0, z: -61 },
      waves: [
        [
          { type: 'shark', x: -14, z: -86 },
          { type: 'shark', x: 15, z: -92 },
        ],
        [
          { type: 'shark', x: -15, z: -104 },
          { type: 'raider', x: 16, z: -98 },
          { type: 'raider', x: 14, z: -112 },
        ],
      ],
    },
    {
      id: 'orca',
      title: 'The Black Orca',
      objective: 'Sink the orca',
      triggerZ: -142,
      backZ: -134,
      gateZ: -171,
      checkpoint: { x: -1, z: -125.5 },
      arena: { x: 0, z: -150, r: 13.5 },
      waves: [[{ type: 'orca', x: 12, z: -166 }]],
    },
  ],
  home: { x: 0, z: -212, r: 3.2 },
};
