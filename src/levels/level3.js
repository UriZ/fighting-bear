// Under the Ice: a dive along a drowned valley. y runs from the seabed, near 0, up to the ice at `ceiling`.
export const level3 = {
  id: 'deep',
  name: 'Under the Ice',
  loading: 'Filling the tanks…',
  kind: 'deep',
  intro: ['Under the Ice', 'Swim for the orange light'],
  start: { x: 0, z: 8 },
  maxZ: 14,
  halfWidth: 15,
  ceiling: 13,
  wreck: { x: 22, z: -158 },
  land: [],
  floes: [],
  // Pillars of ice from the seabed to the roof. They stop swimmers, beams and lightning.
  obstacles: [
    { x: -8, z: -18, r: 1.7 }, { x: 9, z: -34, r: 2 }, { x: -7, z: -50, r: 1.6 },
    { x: 8, z: -92, r: 1.8 }, { x: -9, z: -104, r: 2 }, { x: 4, z: -120, r: 1.6 },
    { x: -6, z: -158, r: 1.9 }, { x: 9, z: -172, r: 1.8 }, { x: -9, z: -188, r: 1.7 },
    { x: -9, z: -228, r: 1.7 }, { x: 9, z: -244, r: 1.7 },
  ],
  pickups: [
    { weapon: 'mega', ice: true, x: 7, z: -12 },
    { weapon: 'freeze', carrier: 'diver', wave: 1 },
    { gear: 'sub', x: 0, z: -80 },
    { gear: 'belt', carrier: 'eel', wave: 1 },
    { gear: 'shades', ice: true, x: 10, z: -148 },
    { weapon: 'missile', carrier: 'hunter', wave: 1 },
  ],
  encounters: [
    {
      id: 'flock', title: 'Torpedo Penguins', objective: 'Stop the penguins',
      triggerZ: -20, backZ: -2, gateZ: -68, checkpoint: { x: 0, z: -8 },
      waves: [
        [{ type: 'diver', x: -8, z: -42 }, { type: 'diver', x: 1, z: -46 }, { type: 'diver', x: 8, z: -44 }],
        [{ type: 'diver', x: -11, z: -50 }, { type: 'diver', x: -4, z: -54 }, { type: 'diver', x: 4, z: -54 }, { type: 'diver', x: 11, z: -50 }],
      ],
    },
    {
      id: 'eels', title: 'Eel Garden', objective: 'Switch off the eels',
      triggerZ: -84, backZ: -72, gateZ: -138, checkpoint: { x: 0, z: -73 },
      waves: [
        [{ type: 'eel', x: -8, z: -112 }, { type: 'eel', x: 8, z: -114 }],
        [{ type: 'eel', x: -10, z: -124 }, { type: 'eel', x: 0, z: -128 }, { type: 'eel', x: 10, z: -124 }],
      ],
    },
    {
      id: 'pack', title: 'Wolves of the Sea', objective: 'Beat the orcas',
      triggerZ: -152, backZ: -141, gateZ: -206, checkpoint: { x: 0, z: -143 },
      waves: [
        [{ type: 'hunter', x: 5, z: -186 }, { type: 'diver', x: -8, z: -180 }],
        [{ type: 'hunter', x: -9, z: -194 }, { type: 'hunter', x: 9, z: -194 }],
      ],
    },
    {
      id: 'storm', title: 'The Storm Eel', objective: 'Beat the Storm Eel',
      triggerZ: -220, backZ: -211, gateZ: -266, checkpoint: { x: 0, z: -212 },
      arena: { x: 0, z: -238, r: 16 },
      waves: [[{ type: 'storm', x: 0, z: -258 }]],
    },
  ],
  home: { x: 0, z: -298, r: 4 },
};
