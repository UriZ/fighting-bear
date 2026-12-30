// Bear on Ice: a frozen lake high in the mountains, a pair of skates with jets on them, and the roughest hockey team
// in the north. He laces up on the jetty at the top of the glacier, and from there on everything he does, he does at
// speed: down a kilometre of open ice with the jets lit, and out onto the lake. See sim/glacier.js and sim/skate.js.
export const level15 = {
  id: 'lake',
  name: 'Bear on Ice',
  loading: 'Sharpening the skates…',
  intro: ['Bear on Ice', 'Find the skates at the end of the jetty'],
  lake: true,
  start: { x: 0, z: 1409 },
  maxZ: 1414,
  halfWidth: 22,
  /** Where the snow stops and the ice begins. */
  shore: -8,
  /** Before the lake, open ice from `top` down to `foot`, falling `drop` metres: see sim/glacier.js. */
  run: { top: 1400, foot: 40, half: 40, drop: 74, brink: 200 },
  land: [{ zMax: 1500, zMin: -400 }],
  floes: [],
  obstacles: [
    { x: -11, z: -38, r: 1.7, look: 'hut' }, { x: 9, z: -46, r: 1.1, look: 'snowman' }, { x: 13, z: -60, r: 1.7, look: 'hut' },
    { x: -8, z: -106, r: 1.4 }, { x: 8, z: -112, r: 1.4 }, { x: 0, z: -124, r: 1.5 }, { x: -15, z: -128, r: 1.1, look: 'snowman' },
    { x: -13, z: -176, r: 1.4 }, { x: 13, z: -176, r: 1.4 },
    { x: -14, z: -250, r: 1.5 }, { x: 14, z: -250, r: 1.5 }, { x: -11, z: -276, r: 1.5 }, { x: 11, z: -276, r: 1.5 },
  ],
  /** Each a net, open towards +z, `w` metres from the middle to a post. */
  goals: [{ x: 0, z: -198, w: 3.6 }],
  pickups: [
    { gear: 'skates', x: 0, z: 1395 },
    { weapon: 'stick', x: 0, z: -19 },
    { weapon: 'missile', ice: true, x: -15, z: -84 },
    { gear: 'belt', carrier: 'checker', wave: 1 },
    { weapon: 'mega', ice: true, x: 14, z: -146 },
    { weapon: 'grenade', ice: true, x: -14, z: -218 },
  ],
  encounters: [
    {
      id: 'wingers', title: 'The Flying Flippers', objective: 'Out-skate them',
      triggerZ: -30, backZ: -12, gateZ: -76, checkpoint: { x: 0, z: -17 },
      arena: { x: 0, z: -50, r: 15 },
      waves: [
        [{ type: 'winger', x: -8, z: -56 }, { type: 'winger', x: 0, z: -62 }, { type: 'winger', x: 8, z: -56 }],
        [{ type: 'winger', x: -14, z: -66 }, { type: 'winger', x: -5, z: -70 }, { type: 'winger', x: 5, z: -70 }, { type: 'winger', x: 14, z: -66 }],
      ],
    },
    {
      id: 'checkers', title: 'The Body Checkers', objective: 'Let them hit the boards',
      triggerZ: -96, backZ: -79, gateZ: -140, checkpoint: { x: 0, z: -82 },
      arena: { x: 0, z: -114, r: 15 },
      waves: [
        [{ type: 'checker', x: -8, z: -122 }, { type: 'checker', x: 9, z: -124 }],
        [{ type: 'checker', x: 0, z: -132 }, { type: 'checker', x: 14, z: -130 }, { type: 'winger', x: -10, z: -118 }, { type: 'winger', x: 10, z: -118 }],
      ],
    },
    {
      id: 'goalie', title: 'The Great Wall-rus', objective: 'Score three goals, or catch him out of his net',
      triggerZ: -160, backZ: -143, gateZ: -206, checkpoint: { x: 0, z: -146 },
      arena: { x: 0, z: -174, r: 13 },
      waves: [[{ type: 'goalie', x: 0, z: -195 }, { type: 'winger', x: -12, z: -182 }, { type: 'winger', x: 12, z: -182 }]],
    },
    {
      id: 'grinder', title: 'The Ice Grinder', objective: 'Make him hit the wall',
      triggerZ: -228, backZ: -209, gateZ: -290, checkpoint: { x: 0, z: -212 },
      arena: { x: 0, z: -254, r: 17 },
      waves: [[{ type: 'grinder', x: 0, z: -278 }]],
    },
  ],
  home: { x: 0, z: -318, r: 4 },
};
