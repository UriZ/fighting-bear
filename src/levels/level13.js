// To the Moon: a tall rocket off the ice, a bang half way there, home-made steering the rest of the way, down in the
// lander by hand, and then across the Moon in a buggy, where everything falls slowly and every bump is a jump.
// On the way there `x` and `y` are where the ship is across the sky; on the Moon `x` is from the middle of the way.
const green = (at, n, x = 0, far = 40) => Array.from({ length: n }, (_, i) => ({ at, type: 'green', x: x + (i - (n - 1) / 2) * 3.4, z: at - far - (i % 2) * 5 }));
const ufo = (at, x) => ({ at, type: 'ufo', x, z: at - 34 });
const rock = (x, z, r) => ({ x, z, r, h: r * 1.5, look: 'boulder', hp: Math.round(40 + r * r * 40) });

/** Where things happen along the way, so the view and the sim agree. */
export const MOONWAY = { pad: -14, out: -60, bang: -205, far: -640, down: -902, land: -940 };

export const level13 = {
  id: 'moon',
  name: 'Bear on the Moon',
  loading: 'Fuelling the Moon rocket…',
  kind: 'ocean',
  intro: ['Bear on the Moon', 'Little green men took the cubs. Climb in the rocket'],
  start: { x: 0, z: 8 },
  maxZ: 14,
  halfWidth: 17,
  land: [{ zMin: -44, zMax: 70 }],
  pads: [{ x: 0, z: MOONWAY.pad, r: 7, h: 0.6 }],
  floes: [],
  lava: [],
  pipes: [],
  ramps: [],
  bend: { size: 13, length: 74, from: -1010, to: -1690 },
  board: { x: 0, z: MOONWAY.pad, ride: 'moonship' },
  rideEnd: -1888,

  /** The way there: rings to steer through [x, y, z], and what came off the ship when it blew [x, y, z, r]. */
  rings: [
    [0, 11, -100], [4, 13, -135], [-3, 9, -170],
    [0, 11, -285], [6, 14, -322], [-1, 15, -360], [-7, 10, -398], [-2, 6, -436], [6, 8, -474], [3, 13, -512], [-5, 12, -550], [0, 11, -590],
  ],
  debris: [
    [5, 9, -300, 1.3], [-6, 13, -312, 1.5], [0, 8, -341, 1.4], [8, 11, -352, 1.6], [-3, 11, -380, 1.3], [2, 14, -392, 1.6], [-8, 6, -416, 1.4], [3, 10, -424, 1.5],
    [2, 4, -455, 1.6], [-4, 11, -462, 1.4], [0, 12, -492, 1.5], [9, 10, -500, 1.5], [-1, 15, -530, 1.5], [1, 9, -538, 1.3], [-8, 8, -566, 1.5], [4, 14, -572, 1.4],
  ],

  moon: {
    from: -820, to: -2060, land: { x: 0, z: MOONWAY.land },
    craters: [
      [-15, -975, 6, 1], [14, -900, 7, 1.2], [6, -1030, 5, 1], [-9, -1042, 5.5, 1.1], [9, -1104, 7, 1.3], [-8, -1128, 6, 1.2], [1, -1158, 7.5, 1.4],
      [10, -1262, 6, 1.1], [-9, -1276, 5, 1],
      // The great bowl where the saucers wait.
      [0, -1350, 34, 3.4],
      [-6, -1424, 6, 1.2], [8, -1500, 7, 1.3], [-9, -1512, 6, 1.2], [0, -1630, 8, 1.4], [-10, -1652, 6, 1.1],
      [-20, -1790, 9, 1.2], [18, -1812, 8, 1.1], [-8, -1768, 5, 0.8], [12, -1772, 4, 0.7],
    ],
    /** Ramps, `h` high at the lip. */
    kicks: [
      { x: 0, z: -1062, w: 9, len: 11, h: 1.9 },
      { x: 0, z: -1192, w: 48, len: 15, h: 2.4 },
      { x: -7, z: -1444, w: 9, len: 11, h: 2.1 }, { x: 7, z: -1474, w: 9, len: 11, h: 2.1 },
      { x: 0, z: -1550, w: 48, len: 17, h: 3.1 },
      { x: 0, z: -1662, w: 12, len: 16, h: 4 },
    ],
    /** Cracks right across the Moon. There is a ramp before each. */
    rilles: [{ z: -1216, w: 17, deep: 11 }, { z: -1582, w: 26, deep: 14 }],
  },
  obstacles: [
    rock(-9, -1066, 1.5), rock(9, -1074, 1.3), rock(3, -1112, 1.1), rock(-4, -1124, 1.4), rock(8, -1140, 1.7), rock(-10, -1150, 1.5), rock(3, -1170, 1.2),
    rock(-6, -1250, 1.4), rock(6, -1256, 1.6), rock(0, -1274, 1.2), rock(12, -1284, 1.8),
    rock(-22, -1340, 1.7), rock(20, -1364, 1.9), rock(9, -1330, 1.2),
    rock(5, -1434, 1.4), rock(-5, -1476, 1.5), rock(0, -1498, 1.3), rock(-10, -1520, 1.6), rock(9, -1524, 1.4), rock(2, -1534, 1.1),
    rock(-7, -1622, 1.5), rock(7, -1636, 1.4), rock(-11, -1670, 1.6), rock(11, -1676, 1.8),
    rock(-24, -1800, 2), rock(22, -1782, 1.8), rock(14, -1822, 1.4), rock(-12, -1826, 1.6),
  ],
  spawns: [
    ...green(-1012, 2, 0, 34),
    ...green(-1062, 4, 0, 46),
    ufo(-1112, 5),
    ...green(-1190, 3, 0, 54),
    ufo(-1392, -4), ...green(-1396, 3, 2),
    ufo(-1470, 4), ufo(-1474, -5),
    ...green(-1552, 4, 0, 62),
    ufo(-1600, 0), ...green(-1640, 5, 0, 50),
  ],
  bergs: [],
  pickups: [{ weapon: 'grenade', carrier: 'alpha', after: -900, last: { x: 0, z: -1880 } }, { weapon: 'missile', carrier: 'ufo', after: -1100, last: { x: 0, z: -1880 } }],
  checkpoints: [{ x: 0, z: MOONWAY.out }, { x: 0, z: -255 }, { x: 0, z: -420 }, { x: 0, z: -885 }, { x: 0, z: -1005 }, { x: 0, z: -1236 }, { x: 0, z: -1392 }, { x: 0, z: -1602 }],
  encounters: [
    {
      id: 'contact', title: 'Little green men!', objective: 'Fight off the welcome party',
      triggerZ: -880, backZ: -912, gateZ: -996, checkpoint: { x: 3, z: -944 }, arena: { x: 0, z: -956, r: 16 },
      waves: [
        [{ type: 'green', x: -8, z: -978 }, { type: 'green', x: 0, z: -984 }, { type: 'green', x: 8, z: -978 }],
        [{ type: 'alpha', skin: 'robot', x: 0, z: -986 }, { type: 'green', x: -9, z: -980 }, { type: 'green', x: 9, z: -980 }],
      ],
    },
    {
      id: 'bowl', title: 'Flying saucers!', objective: 'Clear the crater', mounted: true,
      triggerZ: -1326, backZ: -1310, gateZ: -1388, checkpoint: { x: 0, z: -1300 }, arena: { x: 0, z: -1350, r: 33 },
      waves: [
        [{ type: 'ufo', x: -8, z: -1372 }, { type: 'ufo', x: 8, z: -1372 }, { type: 'green', x: 0, z: -1370 }, { type: 'green', x: 5, z: -1374 }],
        [{ type: 'alpha', skin: 'robot', x: -8, z: -1372 }, { type: 'alpha', skin: 'robot', x: 8, z: -1372 }, { type: 'ufo', x: 0, z: -1376 }, { type: 'green', x: 0, z: -1366 }],
      ],
    },
    {
      id: 'mother', title: 'The Mother Ship', objective: 'Bring down the Mother Ship', mounted: true,
      triggerZ: -1756, backZ: -1742, gateZ: -1850, checkpoint: { x: 0, z: -1728 }, arena: { x: 0, z: -1798, r: 44 },
      waves: [[{ type: 'mother', x: 0, z: -1822 }]],
    },
  ],
  home: { x: 0, z: -1916, r: 3.2 },
};
