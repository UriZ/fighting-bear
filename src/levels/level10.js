// Big Wave: Hawaii. A wave as tall as a building rolling in to the beach, ridden down and across its face as a surfer rides
// one. It builds under him after the start, its crest slanting away to his right and closing in round him as he goes;
// the lip crashes down behind him all the way (slow down and it catches him), flings driftwood on to the face
// ahead; in places it shuts down on him from above or from below, and he has to drop or climb; and it runs out in the shallows before a beach where a giant lobster waits. The shape of the wave is in
// sim/slope.js.

/**
 * Where the wave shuts down on him, by where its crest has got to: `drop` and he must ride low, `climb` and he must
 * ride high (see SECTION in sim/slope.js). Between the boils; one at a time to learn on, then one straight after the other.
 */
const sections = [
  { z: -235, kind: 'drop', reach: 25 }, { z: -385, kind: 'climb', reach: 31 },
  { z: -565, kind: 'drop', reach: 28 }, { z: -665, kind: 'climb', reach: 28 },
  { z: -795, kind: 'drop', reach: 30 }, { z: -893, kind: 'climb', reach: 27 },
  { z: -1010, kind: 'drop', reach: 30 },
];
/** Boils on the face that throw him into the air: where the prizes hang. */
const boils = [-200, -360, -512, -762, -988];
export const level10 = {
  id: 'wave',
  name: 'Big Wave',
  loading: 'A giant swell is coming…',
  kind: 'slope',
  intro: ['Big Wave', 'Aloha! Ride the giant wave all the way to the beach'],
  start: { x: 0, z: 8 },
  maxZ: 14,
  halfWidth: 18,
  land: [],
  floes: [],
  // Sea level, then the beach.
  profile: [[60, 1.8], [-1170, 1.8], [-1190, 1.8], [-1215, 2.6], [-1240, 3], [-1600, 3]],
  surf: { from: -6, to: -1195, sections },
  bend: { size: 10, length: 90, from: -60, to: -1100 },
  board: { x: 0, z: -8 },
  rideEnd: -1222,
  avalanche: { stop: -1200 },
  pipes: [],
  ramps: boils.map((z, i) => ({ x: [-4, 4, 0, -5, 3][i], z, w: 8, len: 10, h: 2.6 })),
  // Driftwood carried along on the face.
  obstacles: [
    { x: 6, z: -130, r: 1.5 }, { x: -5, z: -250, r: 1.6 }, { x: 3, z: -300, r: 1.5 }, { x: -7, z: -430, r: 1.6 },
    { x: 7, z: -470, r: 1.5 }, { x: 0, z: -600, r: 1.7 }, { x: -6, z: -760, r: 1.6 }, { x: 6, z: -800, r: 1.5 },
    { x: -3, z: -940, r: 1.6 }, { x: 5, z: -1040, r: 1.6 },
  ],
  pickups: [
    { weapon: 'freeze', air: [boils[1], boils[2]], last: { x: -3, z: -1236 } },
    { gear: 'shades', air: [boils[3], boils[4]], last: { x: 3, z: -1236 } },
  ],
  // Where the wave is quiet when he starts off again (its crest is about 29 m behind him).
  checkpoints: [{ x: 0, z: -329 }, { x: 0, z: -484 }, { x: 0, z: -748 }, { x: 0, z: -976 }],
  spawns: [],
  encounters: [
    {
      id: 'lobster',
      title: 'The Giant Lobster',
      objective: 'Dodge his claw, then hit him while it is stuck',
      triggerZ: -1240,
      backZ: -1232,
      gateZ: -1298,
      checkpoint: { x: 0, z: -1234 },
      arena: { x: 0, z: -1265, r: 15 },
      waves: [[{ type: 'lobster', x: 0, z: -1284 }]],
    },
  ],
  home: { x: 0, z: -1330, r: 3.2 },
};
