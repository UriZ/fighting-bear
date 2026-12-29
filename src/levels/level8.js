// To Mars: a rocket off the ice, up through the sky, past the Moon and through the asteroid belt, down to the red
// planet, and on foot across it to where the martians are keeping the cubs. On the flight, every `x` is measured
// from the middle of the lane; the sim treats the flight like the sea plane's, with the sea hidden in space.
const drones = (at, n, x = 0) => Array.from({ length: n }, (_, i) => ({ at, type: 'gull', skin: 'drone', x: x + (i - (n - 1) / 2) * 3, z: at - 24 - i * 2 }));
const saucer = (at, x) => ({ at, type: 'eagle', skin: 'saucer', x, z: at - 26 });
const rock = (x, z, h = 30, r = 4) => ({ x, z, r, h });

/** Where things happen along the way, so the view and the sim agree. */
export const ROUTE = { launch: -16, earth: -320, moon: -620, belt: [-700, -1000], warp: [-1060, -1240], entry: [-1330, -1430], land: -1480 };

export const level8 = {
  id: 'mars',
  name: 'To Mars',
  loading: 'Fuelling the rocket…',
  kind: 'ocean',
  sky: true,
  space: true,
  intro: ['To Mars', 'The martians have the cubs. Find the rocket'],
  start: { x: 0, z: 8 },
  maxZ: 14,
  halfWidth: 16,
  // The ice at the launch pad, and the red plain on Mars.
  land: [{ zMin: -6, zMax: 70 }, { zMin: -1960, zMax: ROUTE.land }],
  floes: [],
  lava: [],
  bend: { size: 10, length: 110, from: -80, to: -1300 },
  board: { x: 0, z: ROUTE.launch, ride: 'plane' },
  /** The tower on Mars that catches the rocket in its arms: where the rocket hangs, and the tower `tower` m to its side. */
  catch: { x: 0, z: -1500, tower: 4.6 },
  rideEnd: ROUTE.land - 30,
  pipes: [],
  ramps: [],
  arches: [],
  obstacles: [
    // Red rocks to hide behind on Mars, big and small. Hit one enough and it cracks, crumbles and breaks.
    ...[
      [-7, -1560, 1.7], [8, -1578, 1.8], [0, -1600, 1.6], [13, -1548, 1.1], [-13, -1590, 2.4], [4, -1622, 0.9],
      [-9, -1660, 1.7], [7, -1680, 1.6], [-2, -1700, 1.8], [-14, -1688, 1.2], [12, -1738, 2.2],
      [9, -1760, 1.6], [-8, -1772, 1.6], [3, -1803, 1.0], [-13, -1822, 2.6], [13, -1850, 1.4], [-5, -1880, 1.2], [10, -1905, 1.7],
    ].map(([x, z, r]) => ({ x, z, r, h: 1.6 + r * 1.3, look: 'rock', hp: Math.round(60 + r * r * 40) })),
    // The martian base, where he can reach it: glass domes, radio masts and fuel tanks that go up when broken.
    { x: -13, z: -1640, r: 3, h: 3, look: 'dome', hp: 320 },
    { x: 14, z: -1668, r: 2.6, h: 2.6, look: 'dome', hp: 280 },
    { x: -13.5, z: -1728, r: 3.2, h: 3.2, look: 'dome', hp: 340 },
    { x: 11, z: -1650, r: 0.6, h: 11, look: 'mast', hp: 120 },
    { x: -11, z: -1708, r: 0.6, h: 13, look: 'mast', hp: 120 },
    { x: 13, z: -1772, r: 0.6, h: 10, look: 'mast', hp: 120 },
    { x: -9, z: -1652, r: 1.2, h: 2.6, look: 'tank', hp: 90 }, { x: -7.2, z: -1654, r: 1.2, h: 2.6, look: 'tank', hp: 90 },
    { x: 9, z: -1712, r: 1.3, h: 2.8, look: 'tank', hp: 90 },
    { x: -10, z: -1748, r: 1.2, h: 2.6, look: 'tank', hp: 90 },
  ],
  /** The asteroid belt: the tall ones to steer round, the low ones to climb over. Both sides are walled with rock. */
  belt: { from: ROUTE.belt[0], to: ROUTE.belt[1] },
  bergs: [
    rock(6, -720), rock(-7, -755, 13), rock(-7, -790), rock(8, -820, 12),
    rock(0, -860), rock(-6, -895, 14), rock(7, -930), rock(2, -960, 12), rock(-8, -990), rock(7, -1010, 13),
  ],
  pickups: [{ weapon: 'missile', carrier: 'eagle', after: -200, last: { x: 0, z: -1500 } }, { weapon: 'grenade', carrier: 'alpha' }],
  checkpoints: [{ x: 0, z: -200 }, { x: 0, z: -500 }, { x: 0, z: -700 }, { x: 0, z: -1050 }, { x: 0, z: -1300 }, { x: 0, z: -1530 }],
  spawns: [
    ...drones(-140, 3),
    saucer(-230, 4),
    ...drones(-300, 4, -3),
    saucer(-420, -5), ...drones(-424, 2, 5),
    ...drones(-520, 5),
    saucer(-600, 0), saucer(-606, 6),
    ...drones(-700, 3, -4),
    saucer(-820, 5),
    ...drones(-900, 4),
    saucer(-1020, -4), ...drones(-1024, 3, 4),
    ...drones(-1280, 5),
    saucer(-1300, 0),
  ],
  encounters: [
    {
      id: 'landing',
      title: 'Martians!',
      objective: 'Fight your way off the landing site',
      triggerZ: -1545,
      backZ: -1532,
      gateZ: -1625,
      checkpoint: { x: 0, z: -1535 },
      arena: { x: 0, z: -1580, r: 16 },
      waves: [
        [{ type: 'wolf', skin: 'martian', x: -8, z: -1598 }, { type: 'wolf', skin: 'martian', x: 8, z: -1602 }, { type: 'wolf', skin: 'martian', x: 0, z: -1610 }, { type: 'wolf', skin: 'martian', x: -12, z: -1606 }],
        [{ type: 'hooded', skin: 'zapper', x: -9, z: -1608 }, { type: 'hooded', skin: 'zapper', x: 9, z: -1608 }, { type: 'wolf', skin: 'martian', x: 0, z: -1600 }, { type: 'wolf', skin: 'martian', x: -4, z: -1612 }],
      ],
    },
    {
      id: 'base',
      title: 'The Martian base',
      objective: 'Get past the guards',
      triggerZ: -1660,
      backZ: -1648,
      gateZ: -1745,
      checkpoint: { x: 0, z: -1650 },
      arena: { x: 0, z: -1698, r: 16 },
      waves: [
        [{ type: 'hooded', skin: 'zapper', x: -8, z: -1720 }, { type: 'wolf', skin: 'martian', x: 7, z: -1712 }, { type: 'wolf', skin: 'martian', x: -3, z: -1716 }, { type: 'hooded', skin: 'zapper', x: 9, z: -1726 }],
        [{ type: 'alpha', skin: 'brute', x: 0, z: -1724 }, { type: 'wolf', skin: 'martian', x: -8, z: -1716 }, { type: 'wolf', skin: 'martian', x: 8, z: -1716 }, { type: 'hooded', skin: 'zapper', x: -10, z: -1728 }],
        // And a second brute, with his gang.
        [{ type: 'alpha', skin: 'brute', x: 6, z: -1726 }, { type: 'wolf', skin: 'martian', x: -6, z: -1714 }, { type: 'hooded', skin: 'zapper', x: 10, z: -1728 }],
      ],
    },
    {
      id: 'tripod',
      title: 'The Martian Tripod',
      objective: 'Bring down the Tripod',
      triggerZ: -1790,
      backZ: -1778,
      gateZ: -1890,
      checkpoint: { x: 0, z: -1780 },
      arena: { x: 0, z: -1835, r: 19 },
      waves: [[{ type: 'mammoth', skin: 'tripod', minions: 'martian', x: 0, z: -1868 }]],
    },
  ],
  home: { x: 0, z: -1925, r: 3.2 },
  /** Mars isn't flat: dunes, and craters like the Moon's [x, z, radius, depth], some right across the way. */
  relief: {
    from: -1538, to: -1960, lift: 2.6,
    craters: [
      [-6, -1572, 6, 1.2], [10, -1612, 5, 1], [-1, -1690, 8.5, 1.5], [-12, -1656, 3.5, 0.7], [9, -1752, 4.5, 0.9],
      [-7, -1810, 6.5, 1.2], [3, -1846, 10, 1.4], [12, -1880, 4, 0.8], [-10, -1902, 5, 0.9], [6, -1580, 3, 0.6],
    ],
  },
};
