// Rocket Paws: a jet on every paw, over a sea of cloud at dusk, through towers of rock and ice to Old Winter, the white
// dragon. As on every flight, `x` is measured from the middle of the lane; `y` is height above the clouds.
const gulls = (at, n, x = 0) => Array.from({ length: n }, (_, i) => ({ at, type: 'gull', x: x + (i - (n - 1) / 2) * 3, z: at - 26 - i * 2 }));
const eagle = (at, x) => ({ at, type: 'eagle', x, z: at - 30 });
const drake = (at, x) => ({ at, type: 'drake', x, z: at - 34 });
/** Rings of ice light in a row, along a line that climbs, dives and swings. */
const halos = (from, n, path) => Array.from({ length: n }, (_, i) => ({ z: from - i * 17, ...path(n > 1 ? i / (n - 1) : 0) }));

export const level12 = {
  id: 'jets',
  name: 'Rocket Paws',
  loading: 'Warming up the jets…',
  kind: 'ocean',
  sky: true,
  jets: true,
  clouds: true,
  intro: ['Rocket Paws', 'A jet for every paw. Go and put them on'],
  start: { x: 0, z: 6 },
  maxZ: 14,
  halfWidth: 17,
  land: [{ zMin: -21, zMax: 70 }, { zMin: -1270, zMax: -1124 }],
  floes: [],
  bend: { size: 14, length: 105, from: -90, to: -900 },
  board: { x: 0, z: -11, ride: 'jets' },
  rideEnd: -1137,
  pads: [{ x: 0, z: -11, r: 2.6, h: 0.65 }, { x: 0, z: -1137, r: 3.1, h: 0.65 }],
  pipes: [],
  ramps: [],
  arches: [{ z: -300 }, { z: -432 }, { z: -700 }, { z: -820 }, { z: -868 }],
  halos: [
    ...halos(-74, 5, (k) => ({ x: 0, y: 11 + Math.sin(k * 3.1) * 3 })),
    ...halos(-196, 6, (k) => ({ x: Math.sin(k * 5) * 8, y: 9 + k * 8 })),
    ...halos(-352, 5, (k) => ({ x: Math.cos(k * 4) * 6, y: 17 - k * 13 })),
    ...halos(-640, 5, (k) => ({ x: (k - 0.5) * 16, y: 6 + Math.sin(k * 3.1) * 9 })),
    ...halos(-764, 7, (k) => ({ x: Math.cos(k * 6.3) * 7, y: 12 + Math.sin(k * 6.3) * 6 })),
  ],
  /** Columns of ice, thin enough to go through fist first. */
  obstacles: [
    { x: -3, z: -262, r: 1.5, h: 15 }, { x: 4, z: -268, r: 1.7, h: 18 },
    { x: 0, z: -418, r: 1.8, h: 20 }, { x: -7, z: -424, r: 1.5, h: 16 }, { x: 7, z: -424, r: 1.6, h: 17 },
    { x: -5, z: -742, r: 1.7, h: 19 }, { x: 2, z: -748, r: 1.6, h: 15 }, { x: 9, z: -744, r: 1.7, h: 21 },
  ],
  /** Towers of rock. The tall ones he has to go round; over the short ones he can climb. */
  bergs: [
    { x: 9, z: -170, r: 3.6, h: 34 }, { x: -10, z: -232, r: 3.8, h: 38 }, { x: 10, z: -322, r: 3.8, h: 40 },
    { x: 0, z: -336, r: 3.4, h: 11 }, { x: -10, z: -392, r: 3.8, h: 36 }, { x: 10, z: -470, r: 4, h: 42 },
    { x: -9, z: -676, r: 3.8, h: 40 }, { x: 10, z: -722, r: 3.8, h: 36 }, { x: -11, z: -786, r: 3.6, h: 42 },
    { x: 11, z: -842, r: 3.6, h: 40 }, { x: -4, z: -905, r: 3.6, h: 12 },
  ],
  pickups: [
    { weapon: 'mega', carrier: 'eagle', after: -200, last: { x: 0, z: -500 } },
    { weapon: 'missile', carrier: 'drake', after: -640, last: { x: 0, z: -930 } },
  ],
  checkpoints: [{ x: 0, z: -150 }, { x: 0, z: -340 }, { x: 0, z: -630 }, { x: 0, z: -800 }],
  spawns: [
    ...gulls(-110, 3),
    ...gulls(-180, 4, 2),
    eagle(-236, -3),
    ...gulls(-300, 3, -3), eagle(-306, 5),
    drake(-366, 0),
    ...gulls(-410, 4), eagle(-436, -5),
    drake(-640, 4), ...gulls(-656, 3, -4),
    eagle(-700, 4), eagle(-706, -4),
    drake(-770, -5), drake(-776, 5),
    ...gulls(-830, 5),
    eagle(-856, 0),
  ],
  encounters: [
    {
      id: 'drakes', title: 'White dragons!', objective: 'Beat the drakes', mounted: true,
      triggerZ: -528, backZ: -520, gateZ: -604, checkpoint: { x: 0, z: -500 }, arena: { x: 0, z: -562, r: 36 },
      waves: [
        [{ type: 'drake', x: -7, z: -586 }, { type: 'drake', x: 7, z: -590 }],
        [{ type: 'drake', x: 0, z: -590 }, { type: 'eagle', x: -9, z: -588 }, { type: 'eagle', x: 9, z: -588 }, { type: 'gull', x: 3, z: -592 }],
      ],
    },
    {
      id: 'dragon', title: 'Old Winter', objective: 'Beat the white dragon', mounted: true,
      triggerZ: -952, backZ: -944, gateZ: -1052, checkpoint: { x: 0, z: -922 }, arena: { x: 0, z: -1000, r: 45 },
      waves: [[{ type: 'dragon', x: 0, z: -1036 }]],
    },
  ],
  home: { x: 0, z: -1158, r: 3.2 },
};
