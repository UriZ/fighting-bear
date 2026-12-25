// Avalanche!: the steepest run yet, with the whole mountain coming down behind him. Ice crashes onto the course,
// the snow splits open in cracks to jump (each has a kicker before it), white wolves race him down, and at the
// bottom, where the snow runs out, the rest of the pack waits. Every `x` is measured from the middle of the winding course.

/** A crack right after a kicker as wide as the course: `z` is where the kicker starts. */
const KICK = { len: 11, h: 3.3, w: 32 };
const jumps = [-170, -390, -610, -800, -985];
export const level9 = {
  id: 'avalanche',
  name: 'Avalanche!',
  loading: 'The mountain is rumbling…',
  kind: 'slope',
  intro: ['Avalanche!', 'The mountain is coming down. Ride for your life'],
  start: { x: 0, z: 8 },
  maxZ: 14,
  halfWidth: 13,
  land: [],
  floes: [],
  profile: [
    [60, 262], [-30, 258], [-120, 234], [-300, 194], [-480, 150], [-640, 116], [-820, 76], [-1000, 40],
    [-1150, 13], [-1215, 3.5], [-1250, 1.8], [-1600, 1.8],
  ],
  bend: { size: 12, length: 70, from: -40, to: -1150 },
  board: { x: 0, z: -8 },
  rideEnd: -1238,
  // The wall runs out just behind where he steps off the board.
  avalanche: { stop: -1234 },
  pipes: [],
  ramps: [
    ...jumps.map((z) => ({ x: 0, z, ...KICK })),
    { x: -5, z: -280, w: 6, len: 9, h: 2.1 },
    { x: 5, z: -505, w: 6, len: 9, h: 2.2 },
    { x: 0, z: -710, w: 8, len: 11, h: 2.8 },
    { x: -4, z: -900, w: 6, len: 10, h: 2.4 },
    { x: 4, z: -1080, w: 7, len: 10, h: 2.6 },
  ],
  // Just past each kicker's lip: jump it, or go down into it.
  crevasses: jumps.map((z) => ({ z: z - KICK.len - 1, w: 7 })),
  obstacles: [
    { x: 6, z: -120, r: 1.5 }, { x: -5, z: -240, r: 1.6 }, { x: 4, z: -330, r: 1.5 }, { x: -6, z: -450, r: 1.6 },
    { x: 0, z: -560, r: 1.7 }, { x: 6, z: -660, r: 1.5 }, { x: -5, z: -760, r: 1.6 }, { x: 5, z: -860, r: 1.5 },
    { x: -4, z: -940, r: 1.6 }, { x: 3, z: -1040, r: 1.6 }, { x: -6, z: -1120, r: 1.5 },
  ],
  // Up in the air over the cracks: jump high to grab them.
  pickups: [
    { weapon: 'freeze', air: [jumps[1], jumps[2]], last: { x: -3, z: -1244 } },
    { gear: 'shades', air: [jumps[3], jumps[4]], last: { x: 3, z: -1244 } },
  ],
  checkpoints: [{ x: 0, z: -220 }, { x: 0, z: -430 }, { x: 0, z: -650 }, { x: 0, z: -840 }, { x: 0, z: -1020 }, { x: 0, z: -1160 }],
  // White wolves come out of the snow at the sides and run him down, more of them the lower he gets.
  spawns: [
    { at: -70, type: 'wolf', skin: 'white', x: 9, z: -88 },
    { at: -205, type: 'wolf', skin: 'white', x: -9, z: -222 }, { at: -215, type: 'wolf', skin: 'white', x: 9, z: -234 },
    { at: -430, type: 'wolf', skin: 'white', x: 9, z: -448 }, { at: -440, type: 'wolf', skin: 'white', x: -9, z: -460 },
    { at: -640, type: 'wolf', skin: 'white', x: -9, z: -658 }, { at: -650, type: 'wolf', skin: 'white', x: 9, z: -670 }, { at: -690, type: 'wolf', skin: 'white', x: -9, z: -708 },
    { at: -835, type: 'wolf', skin: 'white', x: 9, z: -853 }, { at: -845, type: 'wolf', skin: 'white', x: -9, z: -865 },
    { at: -1015, type: 'wolf', skin: 'white', x: -9, z: -1033 }, { at: -1025, type: 'wolf', skin: 'white', x: 9, z: -1045 }, { at: -1050, type: 'wolf', skin: 'white', x: 9, z: -1068 },
  ],
  encounters: [
    {
      id: 'pack',
      title: 'The White Pack',
      objective: 'Beat the white wolves',
      triggerZ: -1266,
      backZ: -1258,
      gateZ: -1318,
      checkpoint: { x: 0, z: -1260 },
      arena: { x: 0, z: -1290, r: 15 },
      waves: [
        [{ type: 'wolf', skin: 'white', x: -6, z: -1300 }, { type: 'wolf', skin: 'white', x: 6, z: -1302 }, { type: 'wolf', skin: 'white', x: 0, z: -1308 }],
        [{ type: 'alpha', skin: 'white', x: 0, z: -1308 }, { type: 'wolf', skin: 'white', x: -7, z: -1300 }, { type: 'wolf', skin: 'white', x: 7, z: -1300 }],
      ],
    },
  ],
  home: { x: 0, z: -1345, r: 3.2 },
};
