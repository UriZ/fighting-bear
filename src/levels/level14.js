// Down the Drain: a bath out on the ice, a plug that pops, and a whole sea at the bottom of the pipe. Like level 3 it is
// a dive: y runs from the seabed, near 0, up to the ice at `ceiling`. `bath` is where the tub stands, far off behind the start.
export const level14 = {
  id: 'bath',
  name: 'Down the Drain',
  loading: 'Running the bath…',
  kind: 'deep',
  intro: ['Bath time', 'Nothing could possibly go wrong'],
  bath: { x: 0, z: 420 },
  start: { x: 0, z: 8 },
  maxZ: 14,
  halfWidth: 15,
  ceiling: 13,
  // The duck's own hall, where it all opens out: `half` to each side, `roof` overhead, between `from` and `to`.
  hall: { from: -204, to: -310, half: 29, roof: 20 },
  land: [],
  floes: [],
  // Towers of bath salt and old copper pipes, from the seabed to the roof. The salt breaks; the pipes don't.
  obstacles: [
    { x: 8, z: -20, r: 1.6 }, { x: -9, z: -32, r: 1.7, look: 'pipe' }, { x: 7, z: -48, r: 1.6 },
    { x: -8, z: -92, r: 1.7 }, { x: 9, z: -104, r: 1.6, look: 'pipe' }, { x: -4, z: -121, r: 1.7 },
    { x: 7, z: -160, r: 1.6, look: 'pipe' }, { x: -9, z: -174, r: 1.8 }, { x: 9, z: -190, r: 1.6 },
    { x: 18, z: -244, r: 1.7 }, { x: -19, z: -258, r: 1.7 }, { x: 17, z: -284, r: 1.7 },
  ],
  pickups: [
    { weapon: 'freeze', ice: true, x: -7, z: -13 },
    { weapon: 'mega', carrier: 'shrimp', wave: 1 },
    { gear: 'belt', carrier: 'puffer', wave: 1 },
    { weapon: 'grenade', ice: true, x: -9, z: -147 },
    { weapon: 'missile', carrier: 'tindiver', wave: 1 },
  ],
  encounters: [
    {
      id: 'shrimps', title: 'The Shrimp Gang', objective: 'Beat the shrimps',
      triggerZ: -20, backZ: -2, gateZ: -68, checkpoint: { x: 0, z: -8 },
      waves: [
        [{ type: 'shrimp', x: -7, z: -42 }, { type: 'shrimp', x: 1, z: -46 }, { type: 'shrimp', x: 8, z: -40 }],
        [{ type: 'shrimp', x: -10, z: -50 }, { type: 'shrimp', x: -4, z: -55 }, { type: 'shrimp', x: 3, z: -56 }, { type: 'shrimp', x: 10, z: -52 }, { type: 'fizzer', x: 0, z: -48 }],
      ],
    },
    {
      id: 'fizz', title: 'Bath Bombs!', objective: 'Pop them before they pop you',
      triggerZ: -84, backZ: -72, gateZ: -138, checkpoint: { x: 0, z: -73 },
      waves: [
        [{ type: 'puffer', x: -6, z: -112 }, { type: 'fizzer', x: 4, z: -108 }, { type: 'fizzer', x: 9, z: -114 }],
        [{ type: 'puffer', x: -9, z: -124 }, { type: 'puffer', x: 8, z: -122 }, { type: 'fizzer', x: -3, z: -116 }, { type: 'fizzer', x: 1, z: -120 }, { type: 'fizzer', x: 4, z: -116 }],
      ],
    },
    {
      id: 'toys', title: 'Wind-up Divers', objective: 'Hit them when they run down',
      triggerZ: -152, backZ: -141, gateZ: -206, checkpoint: { x: 0, z: -143 },
      waves: [
        [{ type: 'tindiver', x: 5, z: -182 }, { type: 'tindiver', x: -5, z: -178 }, { type: 'shrimp', x: 0, z: -186 }],
        [{ type: 'tindiver', x: -8, z: -194 }, { type: 'tindiver', x: 8, z: -196 }, { type: 'puffer', x: 0, z: -192 }, { type: 'fizzer', x: -3, z: -186 }, { type: 'fizzer', x: 4, z: -186 }],
      ],
    },
    {
      id: 'duck', title: 'Admiral Quack', objective: 'Beat the rubber duck',
      triggerZ: -230, backZ: -222, gateZ: -306, checkpoint: { x: 0, z: -223 },
      arena: { x: 0, z: -262, r: 29 },
      waves: [[{ type: 'duck', x: 0, z: -276 }]],
    },
  ],
  home: { x: 0, z: -338, r: 4 },
};
