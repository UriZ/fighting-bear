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
  rideEnd: ROUTE.land - 30,
  pipes: [],
  ramps: [],
  arches: [],
  obstacles: [
    // Red rocks to hide behind on Mars.
    { x: -7, z: -1560, r: 1.7 }, { x: 8, z: -1578, r: 1.8 }, { x: 0, z: -1600, r: 1.6 },
    { x: -9, z: -1660, r: 1.7 }, { x: 7, z: -1680, r: 1.6 }, { x: -2, z: -1700, r: 1.8 },
    { x: 9, z: -1760, r: 1.6 }, { x: -8, z: -1772, r: 1.6 },
  ],
  /** The asteroid belt: the tall ones to steer round, the low ones to climb over. Both sides are walled with rock. */
  belt: { from: ROUTE.belt[0], to: ROUTE.belt[1] },
  bergs: [
    rock(6, -720), rock(-7, -755, 13), rock(-7, -790), rock(8, -820, 12),
    rock(0, -860), rock(-6, -895, 14), rock(7, -930), rock(2, -960, 12), rock(-8, -990), rock(7, -1010, 13),
  ],
  pickups: [{ weapon: 'missile', carrier: 'eagle', after: -200, last: { x: 0, z: -1500 } }],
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
};
