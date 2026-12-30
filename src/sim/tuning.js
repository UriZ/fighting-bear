// Every gameplay number lives here.
export const PLAYER = {
  hp: 100, radius: 0.8, speed: 8, swimSpeed: 4.8, accel: 55, gravity: 22, jump: 9,
  dashSpeed: 20, dashTime: 0.28, dashCooldown: 1.1, hurtInvuln: 0.7,
};
export const BEAM = { dps: 50, range: 38, heat: 0.28, cool: 0.5, resumeAt: 0.3, width: 0.45, assist: 0.035 };
export const BLAST = { damage: 95, range: 42, cooldown: 0.75, width: 1.2, knock: 13 };
/** What the fire button shoots. The laser's own numbers are in BEAM. */
export const WEAPONS = {
  laser: { name: 'Laser', heat: BEAM.heat },
  /** What the cubs throw: see TEAM. */
  snow: { name: 'Snowballs', short: 'Switch', heat: 0 },
  /** Every `slug.every`th round is a mega one: `damage` on top for whoever it hits, and `splash` metres of `near` damage round it. */
  mega: { name: 'Mega blaster', heat: 0.3, damage: 8, gap: 4 / 60, range: 40, width: 0.75, spread: 0.035, knock: 0.7, slug: { every: 10, damage: 26, near: 18, splash: 2.8, knock: 7, block: 40 } },
  freeze: { name: 'Freeze blaster', heat: 0.22, dps: 18, range: 26, width: 1.1, pierce: 3 },
  missile: { name: 'Heat seekers', short: 'Missiles', heat: 0 },
  /** `burst` spikes in one animal shatter together, hurting everyone within `reach`. */
  /** The sea plane's turret machine gun: it swings round to where he aims. */
  guns: { name: 'Machine gun', short: 'Gun', heat: 0.12, damage: 9, gap: 1 / 13, range: 50, width: 1.1, tall: 1.2, up: 0.75, down: 0.4, spread: 0.015, knock: 0.3 },
  /** A blade of light: no heat, no range, a wide cut in front of him that knocks back bolts. */
  sword: { name: 'Light sword', short: 'Sword', heat: 0, damage: 64, swing: 0.32, strike: 0.11, reach: 4.2, arc: 2.4, knock: 9, bossDamage: 48 },
  /** Its numbers are in GRENADE. */
  grenade: { name: 'Grenade launcher', short: 'Grenades', heat: 0 },
  /** Its numbers are in STICK. */
  stick: { name: 'Hockey stick', short: 'Stick', heat: 0 },
  icicle: { name: 'Icicle gun', short: 'Icicles', heat: 0.24, damage: 17, gap: 0.125, speed: 50, range: 44, width: 0.9, burst: 5, burstDamage: 42, reach: 3, turn: 5 },
};
/**
 * The grenade launcher. A round takes `least` to `most` seconds to arrive, about `speed` m/s along the ground, and goes
 * off within `touch` of an enemy, against ice, or `fuse` seconds after its first bounce. Those within `splash` metres are
 * hurt too: `splashDamage` at the middle, `edge` at the rim. `steps`: when, as fractions of the `reload`, he opens the
 * barrel, thumbs in a round, and flips the whole thing round his paw to shut it.
 */
export const GRENADE = {
  reload: 1.2, range: 34, near: 5, width: 0.9, speed: 27, least: 0.22, most: 1.3, gravity: 20, life: 4,
  touch: 0.45, tickle: 0.9, fuse: 0.55, bounce: 0.45, roll: 0.55,
  damage: 130, splash: 5.5, splashDamage: 95, edge: 30, knock: 15, breaks: 1.8, blockDamage: 170,
  steps: { open: 0.17, load: 0.44, flip: 0.58, shut: 0.93 },
};
/**
 * Holding fire runs the light sword through a combo, one move after another, like a movie sword fight:
 * two flat sweeps, a chop from overhead, a rising cut, a twirl that spins the blade in front of him,
 * a lunging stab, a somersault that slams down where he lands, and a double spin to finish. In among
 * them are four with the sword in one paw: a slash at the full length of his arm, the blade whirled
 * overhead, a fencer's double stab, and a turn with the sword held right out.
 * `time` scales the sword's swing; `hits` are when it bites, as fractions of the move (`land`: when he
 * lands instead); `arc` (radians) and `reach` replace the sword's own; `power` scales damage and knock;
 * `lunge` carries him forward (m/s), `leap` throws him up (m/s) and forward, `turns` spins his body.
 */
export const SWORD_MOVES = [
  { name: 'sweep', time: 1, hits: [0.34], arc: 2.4, reach: 4.2, power: 1 },
  { name: 'sweep', time: 1, hits: [0.34], arc: 2.4, reach: 4.2, power: 1 },
  { name: 'slash', time: 1.15, hits: [0.36], arc: 2.8, reach: 5.2, power: 1.1 },
  { name: 'chop', time: 1.15, hits: [0.44], arc: 1.2, reach: 5, power: 1.4 },
  { name: 'wheel', time: 1.8, hits: [0.3, 0.52, 0.74], arc: 2.6, reach: 4.6, power: 0.55 },
  { name: 'rise', time: 1, hits: [0.34], arc: 2, reach: 4.2, power: 1 },
  { name: 'twirl', time: 1.8, hits: [0.3, 0.55, 0.8], arc: 2.2, reach: 3.8, power: 0.55 },
  { name: 'fence', time: 1.4, hits: [0.28, 0.62], arc: 0.7, reach: 6.2, power: 0.9, lunge: 7 },
  { name: 'reel', time: 1.4, hits: [0.45], arc: 7, reach: 5.2, power: 1.2 },
  { name: 'thrust', time: 0.9, hits: [0.4], arc: 0.7, reach: 6.2, power: 1.5, lunge: 9 },
  { name: 'leap', time: 2.9, land: true, arc: 7, reach: 4.4, power: 1.7, leap: 10, lunge: 7 },
  { name: 'spin', time: 2, hits: [0.35, 0.75], arc: 7, reach: 4.6, power: 1.1, turns: 2 },
];
/** Let go of fire this long and the next swing starts the combo again. */
export const SWORD_RESET = 0.45;
/**
 * Heat-seeking missiles, four to a salvo. `cone` is how far off his aim an enemy can be locked, in radians.
 * They leave slowly and take their time on purpose: watching them fly is the fun.
 */
export const MISSILE = {
  salvo: 4, gap: 0.12, reload: 1.7, range: 48, cone: 0.6, rideCone: 1.35, lockTime: 0.35, lockStep: 0.14, blind: 34,
  launchSpeed: 9, speed: 27, accel: 24, boost: 0.2, turn: 3.2, tighten: 5, close: 28, climb: 4.5, rideClimb: 1.5, life: 5, seek: 26, fuse: 0.35,
  damage: 68, splash: 2.2, splashDamage: 22, knock: 8,
};
/** Seconds of ice ray to freeze, seconds it holds, and how much harder frozen enemies are hit. */
export const FROST = { after: 0.6, hold: 3.6, bossAfter: 2.2, bossHold: 1.8, thaw: 0.4, brittle: 1.6 };
/** Under water. `cruise` is the depth he drifts back to; `floor` and `roof` keep his body clear of the seabed and the ice. */
export const DIVE = { speed: 7.2, accel: 26, rise: 6.2, riseAccel: 26, drift: 1.6, cruise: 4.2, floor: 0.2, roof: 2.8, dashSpeed: 18 };
/** Diving from the surface: how deep the sea is, how fast he floats up or swims up, how fast throws him out, and how low
 * he is under a floe. `shelf` is how far the floor drops below the ice he walks on; `butt`, seconds to break up through it. */
export const PLUNGE = { depth: 8.5, float: 2.4, up: 8, leapAt: 6, roof: -4.3, shelf: 5.6, butt: 0.3 };
/** Ducking a jet ski, plane or surfboard under: metres down, speeds, the longest he can hold it, and the wait before the next. */
export const DUCK = { depth: 3.6, sink: 8, rise: 9.5, accel: 42, longest: 2.2, cooldown: 1 };
/** The mini sub tows him: faster every way, and a dash rams whatever is in front. */
export const SUB = { speed: 11.5, accel: 34, rise: 8.5, dashSpeed: 25, ram: 46, knock: 10, reach: 1.9 };
/** The Storm Eel's wave: seconds of warning, then it spreads at `speed`, hurting within `height` above or below him. */
export const STORM = { warn: 1.3, speed: 15, radius: 22, height: 2.1, damage: 18 };
/**
 * Down the drain. In the tub: when it gurgles, when the plug pops, when he is gone. Then `speed` m/s down a pipe `pipe`
 * metres long and `bore` wide inside, sliding round its wall at up to `swing` rad/s, past pearls of soap (worth `points`
 * and `heal`) and lumps of lime (`bump`). Out of the plughole he drops at `plunge` m/s for `drop` s.
 */
export const DRAIN = {
  gurgle: 1.9, plug: 2.7, gone: 5.4, skip: 0.8,
  speed: 25, pipe: 205, bore: 2.6, swing: 3.4, grip: 7, reach: 0.62, points: 25, heal: 2, bump: 6,
  drop: 1.15, plunge: 9,
};
/** A bath bomb going off: metres, what it does to him, to the others, and to the duck. */
export const FIZZ = { reach: 3.7, damage: 13, others: 95, boss: 170 };
/** The rubber duck: how he squeaks, bounces off the walls, spits bath bombs, and pulls the plug. */
export const DUCK_BOSS = {
  rest: 1.5, squeeze: 0.85, wave: 14, waveReach: 24, waveHeight: 2, waveDamage: 15, bounces: 3, bounceTime: 4.6, tired: 2.6,
  spit: 0.5, spitGap: 0.32, bombs: 3, spin: 1.1, whirl: 4, pull: 5.6, core: 3.4, dizzy: 3.6,
};
/**
 * On skates, see skate.js. m/s and rad/s: `push` to `speed`, `turn` at full speed and `turnSlow` standing nearly still; turning
 * back more than `hockey` radians is a stop at `brake`. The jets do `turbo` for `turboTime`. Jumping faster than
 * `doubleAt` is worth two turns, and each press more before `windBy` of the way through is another. A pirouette is `pir` s,
 * `pirTurns` times round, with `cuts`. `grace` counts to 100: then he's golden for `gold` seconds.
 */
export const SKATE = {
  speed: 13, push: 17, coast: 1.7, ease: 9, turn: 3.1, turnSlow: 6.5, hockey: 2.05, brake: 30, lean: 0.8, slickGrip: 0.22,
  turbo: 25, turboPush: 90, turboTurn: 2.4, turboTime: 0.5, turboCd: 1.25, goldCd: 0.4, off: 9,
  check: 62, checkAt: 17, checkKnock: 17, lace: 2.6,
  jump: 8.4, gravity: 15.5, doubleAt: 15, windBy: 0.55, landReach: 3, landDamage: 20, airDamage: 34,
  pir: 0.95, pirCd: 1.15, pirTurns: 4, pirReach: 3.1, pirDamage: 21, pirSpeed: 6, cuts: 3,
  grace: 100, graceHold: 4, graceEbb: 9, gold: 9, goldHeal: 30,
};
/**
 * The open ice above the lake, see glacier.js: he skates at `speed` and burns up to `turbo`, for `burn` s, and has it all back
 * in `refill`. The slope pulls at him with `pull`; over a crest faster than `leave` he may fly, and lit jets carry `lift` of him.
 */
export const GLIDE = { speed: 24, push: 20, ease: 5, coast: 0.6, turn: 1.9, turbo: 43, turboPush: 34, turboTurn: 1.45, airTurn: 0.9, burn: 3.6, refill: 2.6, pull: 13, leave: 17, gravity: 20, lift: 0.15, ring: 4.2, kick: 7, star: 2.6, smash: 17, big: 1.15 };
/** The hockey stick: `wind` s to draw right back, `hold` before it goes by itself. Pucks go `slow` to `fast` m/s and bounce. */
export const STICK = { wind: 0.62, hold: 0.22, cooldown: 0.24, follow: 0.42, slow: 24, fast: 46, damage: 112, again: 1.15, knock: 8, bounces: 6, life: 3.5, seek: 17, block: 70 };
/** The walrus in goal: how much of him is `cover`ed (radians either side), how soon he `sees` a puck, how fast he gets across. */
export const GOALIE = { cover: 1.15, pads: 0.1, out: 2.4, sees: 0.24, dash: 6.5, temper: 8.5, sulk: 2.3 };
/** The Ice Grinder. */
export const GRINDER = {
  rest: 1.9, charge: 22, steer: 1.1, stuck: 3.1, aim: 0.8, blows: 15, blowGap: 0.085, fan: 0.75, blowSpeed: 19, blowDamage: 7,
  rear: 1.05, wave: 13, waveReach: 30, waveHeight: 0.5, waveDamage: 15, spinUp: 1, spin: 2.4, puckSpeed: 17, puckDamage: 8, slick: 6,
};
/** Snowboarding: speeds in m/s. */
export const RIDE = {
  cruise: 19, tuck: 24, brake: 11, slowest: 7, boostSpeed: 31, push: 7, steer: 13, airSteer: 7,
  pop: 8, lipPop: 11, surfDrop: 6, carve: 13, spinRate: 9.5, boostTime: 1.3, dashTime: 0.7, dashCooldown: 2.4, trickHeal: 6, crashDamage: 8, assist: 0.5,
};
/**
 * Carving on snow, see carve.js. Angles are off straight downhill: `angle` riding, `angleFast` tucked, `angleSlash` braking.
 * `bite` how fast the edge goes in and `grip` how fast he comes round on it. A turn held for `loadTime` is worth `spring` m/s
 * coming out, up to `top` (`scrub` is what a hard edge rubs off when he's going faster than he should); let go before `least` of that and it's worth nothing. The next turn counts as linked for `linkTime` s.
 */
export const CARVE = {
  tuck: 27, tuckPush: 5, stop: 2.5, brake: 27, coast: 4.5, scrub: 9, across: 0.45, slowest: 2.5, top: 28,
  angle: 0.8, angleFast: 0.42, angleSlash: 1.15, bite: 9, grip: 5, gripFast: 3.4, gripBrake: 3,
  loadTime: 0.75, least: 0.45, spring: 6, linkTime: 1.6, points: 10,
};
/** Steering freely on the jet ski, round the whale. `bump` is what a big iceberg does to him. */
export const JET = { speed: 17, idle: 6, accel: 30, boost: 27, turn: 4.2, bump: 6, bounce: 13 };
/**
 * Flying the sea plane. Heights are above the sea: `low` is skimming the waves, `top` as high as she goes.
 * `turn` is how fast he banks round in the open sky, `takeoff` how long the run along the water lasts.
 */
export const FLY = {
  speed: 14, boost: 21, steer: 9, turn: 1.4, climb: 6, low: 1.1, cruise: 7, top: 22, takeoff: 2.2, launch: 9.5,
  loop: 1.6, loopR: 4, loopPoints: 200, roll: 0.9, rollPoints: 50, rollSide: 5, approach: 60, edge: 10,
};
/**
 * Landing on Mars the SpaceX way: the rocket flies in and slows over the tower as it climbs to `high` and flips
 * upright (`flyIn` s), drops tail first and burns to a stop (`drop` s) with its tail `hang` m above the ground, the
 * tower's arms close on it (`grab` s), and he climbs down after `hold` s. Heights are above the ground at the tower.
 */
export const CATCH = { flyIn: 4.2, drop: 3.8, grab: 0.7, hold: 1.6, high: 30, hang: 6.5 };
/** How long getting into the air takes: a run along the water, or for a rocket the countdown and the climb. */
export const takeoffTime = (L) => (L.space ? FLY.launch : FLY.takeoff);
/**
 * The jet suit. `speed` m/s along the course, `boost` through a ring, `punchSpeed` fist first; `grip` how quickly he
 * answers the stick. In a fight he slides round at `strafe`, `range` metres from the dragon (`rangeSmall` from drakes).
 * `clamps` are when each piece closes on him, `catch` when the jets light, `suit` when he leaves the ground.
 */
export const JETS = {
  speed: 17, boost: 26, steer: 13, climb: 10.5, grip: 4.2, low: 1.4, dip: -0.4, top: 24, cruise: 11,
  strafe: 13.5, face: 2.6, range: 17, rangeSmall: 14,
  punchTime: 0.85, punchCd: 1.9, punchSpeed: 34, punchDamage: 95, punchReach: 1.9, punchSeek: 26,
  roll: 0.8, rollSide: 15, rollPoints: 50, halo: 3.7, haloBoost: 0.7, haloHeal: 3, smashPoints: 75, bump: 9,
  knock: 1.15, relight: 0.62, knockBack: 15, knockSide: 6.5, drop: 17, graze: 6, // flying into something: see `crash` in jets.js
  clamps: [0.35, 0.6, 0.85, 1.1], catch: 1.5, suit: 2.4, lift: 1.7, approach: 58, land: 3.6,
};
/**
 * Old Winter. His frost: how long he breathes in, how long out, how fast it comes round after him, and how wide it is.
 * `rise` is his entrance and `fall` his end; `under` the cloud he hunts at `seek` m/s, stops, and `stir` s later comes up.
 */
export const DRAGON = { inhale: 1.25, breath: 2.3, sweep: 0.5, breathReach: 60, breathWide: 1.7, breathDamage: 13, aim: 1, volleyGap: 0.75,
  rise: 2.9, roar: 1.7, push: 13, under: 2.5, seek: 9.5, stir: 0.8, breach: 1, breachDamage: 20, fall: 3,
};
/** The Thunder Eagle's wing beat: a ring of wind he can climb over or dive under. */
export const GUST = { warn: 1.5, speed: 10, reach: 40, height: 2.4, damage: 14 };
/**
 * The way to the Moon. Things fall at `gravity` up there (22 on Earth), and he jumps at `jump` m/s.
 * `launch` is the countdown and climb; `cruise` how fast the ship flies on and `steer` how fast it slides about;
 * after the bang the leak pushes it at `leak`, swinging round. Rings are `ring` m across the middle.
 * Coming down: `sink` is the pull on the lander, `burn` its engine, `slide` its little side jets.
 * `soft` and `bump` m/s: slower than the first is a perfect landing, faster than the second hurts.
 */
export const MOON = {
  gravity: 6.2, jump: 7,
  launch: 11, lift: 2.4, staged: 7.4, cruise: 21, steer: 10, grip: 1.9, wide: 13, low: 3, high: 19, middle: 11,
  stun: 2.2, leak: 5.2, ring: 3.6, ringHeal: 6, ringPoints: 50, miss: 5, debris: 9,
  swing: 8, undock: 3.4, sink: 3.1, burn: 8.2, slide: 7, fall: 10, soft: 2.6, bump: 5, hurt: 18, height: 40, out: 2.8,
};
/** The moon buggy: m/s, how it turns (`turn` rad/s), how hard its tyres hold (`grip`), and the spring it jumps on. */
export const BUGGY = {
  cruise: 19, fast: 26, slow: 8, boost: 33, push: 13, brake: 20, swerve: 0.72, turn: 3.4, grip: 4.2, float: 7, spin: 6.2,
  hop: 7.2, bounce: 0.2, stick: 0.3, ram: 150, reach: 1.7, crash: 7, fallHurt: 8, jetOut: 10.5,
};
/** What lives there: how high the little green men hop, and what the mother ship does. */
export const GREEN = { hop: 4.6, stride: 3.6, ring: 9, rest: 0.35 };
export const MOTHER = {
  arrive: 3.4, rest: 2.3, alt: 11, orbit: 19, beam: 5.2, chase: 13, beamR: 3.4, hold: 0.85, beamDamage: 16, throw: 8.5,
  bombs: 7, bombGap: 0.28, bombDamage: 9, warn: 1.25, slam: 0.45, wave: 15, waveReach: 46, waveDamage: 15, waveHeight: 0.7, tired: 3.6,
};
/** Sharks and orcas racing the jet ski: how they leap across his bow. */
export const CHASE = { windup: 0.6, leapTime: 0.95, peak: 2.7, sprint: 13 };
/** Leviathan. `stalk` is how long his shadow follows the bear, `warn` how long it stays put before he bursts out. */
export const WHALE = {
  orbit: 25, rest: 2.6, inhale: 0.9, bombTime: 1.5, bombRadius: 2.7, bombDamage: 11,
  stalk: 1.4, warn: 1.15, burstRadius: 5.5, burstDamage: 24, leapTime: 1.9, tired: 3.4,
  waveSpeed: 14, waveReach: 30, waveDamage: 12,
};
/** Lava under the ice. Open pools burn whoever steps in; cracks the mammoth stamps open cool off after `crack`. */
/** A martian fuel tank going up: what it does to anything within `reach` metres (him only close up, and less). */
export const TANK = { reach: 5.5, damage: 170, hurt: 10 };
export const LAVA = { burn: 7, shove: 7, enemyDps: 45, crack: 6, crackR: 1.7 };
/**
 * The woolly mammoth. He walks round at `ring`, then charges (`scrape` to get going, `charge` m/s for up to `rush`
 * seconds), rears and stamps a shock wave across the ice (jump it), or swings his tusks at close quarters.
 */
export const MAMMOTH = {
  ring: 11, rest: 1.7, scrape: 1.15, charge: 15, rush: 5, chargeDamage: 24, stuck: 2.8,
  rear: 1.15, wave: 10, waveReach: 22, waveDamage: 15, waveHeight: 0.5, cracks: 3, recover: 0.9,
  tusk: 0.6, tuskReach: 5.6, tuskDamage: 16,
};
/**
 * The giant lobster. He circles at `ring`. A claw takes `raise` to come down, the last `warn` of it on a marked spot
 * no further off than `arm`, then is `stuck`. He opens his pincers for `open`, then rushes at `rush` for up to
 * `rushTime`, catching whoever is within `pincer` of his shell. He coils for `coil`, and his flip sends out the ring of water.
 */
export const LOBSTER = {
  ring: 11, rest: 1.5, raise: 1.25, warn: 0.7, arm: 9, close: 9, smashRadius: 3, stuck: 2.6,
  open: 0.95, rush: 17, rushTime: 0.95, pincer: 3, snapDamage: 20, recover: 0.8,
  coil: 0.95, jet: 16, wave: 11, waveReach: 26, waveDamage: 14, waveHeight: 0.5,
};
/** The sabre-tooth. `ring` is how far out he stalks; he jumps to a ledge on the wall, waits for `perch`, then drops on the mark. */
export const SABRE = {
  ring: 10, rest: 1.15, leapTime: 0.62, peak: 3.2, pounceRadius: 2.7, recover: 0.7,
  climbTime: 0.75, ledge: 6.5, perch: 1.15, dropTime: 0.6, dropRadius: 4.2, dropDamage: 26, stuck: 2.6,
  roar: 1, drops: 6, slash: 0.42, slashReach: 4.4, slashDamage: 14, ghost: 2.6,
};
/** Hanging icicles: his roar shakes loose all those within `shake`; `regrow` seconds later they're back. */
export const HANG = { shake: 17, fall: 0.45, radius: 2.5, damage: 75, bossDamage: 45, regrow: 14 };
/** `windup` is press to impact, matched by the swing in view/bear.js. `lunge` is a speed, held for `lungeTime`. */
export const CLAW = { damage: 48, reach: 4.1, arc: 1.35, cooldown: 0.6, knock: 14, windup: 0.13, lunge: 5.5, lungeTime: 0.18 };
export const ROAR = { radius: 10, stun: 2.2, cooldown: 10, damage: 8 };
/** The shock belt. `windup` is press to wave, matched by his paw in view/bear.js; `speed` is how fast the wave spreads. */
export const BELT = { windup: 0.2, cooldown: 11, radius: 21, speed: 36, stun: 4.5, bossStun: 2.4, damage: 12 };
export const FISH = { heal: 9, life: 14 };

/** Things to find. A case is the block of ice round one; `airOut` and `airUp` place one past the lip of a ramp. */
export const FIND = { caseR: 1.25, caseHp: 110, airOut: 6, airUp: 3.6, shake: 11, fall: 0.6, hint: 13 };

export const ICE = {
  coverHp: 130, pineHp: 110, cageHp: 260, pillarHp: 260, bergHpPerMetre: 30, boltDamage: 14, laserDps: 55,
  /** Landings on one spot before it gives way, and how close counts as "one spot". */
  spotLandings: 3, spotRadius: 1.9, holeRadius: 1.9,
  /** Small floes break up entirely after this many landings anywhere on them. */
  floeLandings: 4, smallFloe: 7,
  crackLife: 22, refreeze: 16, slamHole: 2.7,
};

export const ENEMY = {
  wolf: { hp: 62, r: 0.75, speed: 7.2, damage: 11, windup: 0.5, lunge: 15, lungeTime: 0.46, recover: 0.85, center: 0.9, scale: 1.25, fish: 1 },
  alpha: { hp: 240, r: 1.05, speed: 7.8, damage: 17, windup: 0.42, lunge: 17, lungeTime: 0.5, recover: 0.7, center: 1.25, scale: 1.75, fish: 2 },
  shark: { hp: 95, r: 1.25, speed: 8.5, damage: 16, windup: 0.75, leapSpeed: 15, peak: 3.7, center: 0, fish: 2 },
  raider: {
    hp: 160, r: 1.35, speed: 8, damage: 18, windup: 0.8, leapSpeed: 14, peak: 4, center: 0.2, fish: 2,
    aim: 0.85, shots: 3, shotGap: 0.22, boltDamage: 8, boltSpeed: 19,
  },
  orca: {
    boss: true, hp: 2300, r: 2.3, speed: 10, center: 0.4, fish: 0, orbit: 19.5,
    slamDamage: 26, slamRadius: 5, slamWarn: 1.25, leapTime: 0.95, beached: 2.3,
    laserDamage: 15, laserCharge: 1.1, laserTime: 1.9, laserSweep: 0.6, laserWidth: 0.95,
  },
  penguin: { hp: 40, r: 0.6, speed: 11, damage: 8, hopTime: 0.6, boltDamage: 6, center: 0.6, scale: 1, fish: 1 },
  walrus: { hp: 190, r: 1.35, speed: 10, turn: 1.5, damage: 18, sight: 42, windup: 0.8, chargeTime: 2.2, recover: 1.4, center: 0.9, scale: 1, fish: 2 },
  king: {
    boss: true, hp: 2000, r: 2.2, speed: 14, turn: 1.6, damage: 22, sight: 99, windup: 0.8, chargeTime: 1.5, recover: 1.5,
    slamDamage: 24, slamRadius: 7.5, center: 1.5, scale: 1.8, fish: 0,
  },
  whale: { boss: true, hp: 2900, r: 2.5, half: 6.2, speed: 9, damage: 22, windup: 1.2, ram: 23, ramTime: 1.9, center: 0.9, scale: 1, fish: 0 },
  // Under the ice.
  seal: { hp: 105, r: 0.85, speed: 7, damage: 12, windup: 0.55, slide: 19, slideTime: 1.05, recover: 0.8, center: 0.6, scale: 1, fish: 1 },
  hooded: { hp: 125, r: 0.95, speed: 5, damage: 10, windup: 0.85, shots: 3, shotGap: 0.24, boltDamage: 8, recover: 0.9, center: 0.9, scale: 1, fish: 1 },
  bull: { hp: 620, r: 1.7, speed: 3.6, damage: 18, windup: 0.9, slide: 14, slideTime: 1.1, recover: 1.5, slamRadius: 5, center: 1.2, scale: 1, fish: 3 },
  mammoth: { boss: true, hp: 4400, r: 2.7, speed: 4.5, damage: 24, windup: 1.15, center: 3.4, scale: 1, fish: 0 },
  lobster: { boss: true, hp: 4800, r: 3.3, speed: 6, damage: 24, windup: 1.25, center: 2.5, scale: 1, fish: 0 },
  sabre: { boss: true, hp: 3600, r: 1.45, speed: 9.5, damage: 20, windup: 0.62, center: 1.2, scale: 1, fish: 0 },
  diver: { hp: 44, r: 0.6, speed: 9, turn: 3.4, damage: 9, windup: 0.5, dart: 19, dartTime: 0.85, center: 0.4, scale: 1, fish: 1 },
  eel: { hp: 120, r: 0.8, speed: 6, turn: 2.6, damage: 13, charge: 1.25, fix: 0.5, zapTime: 0.3, reach: 17, width: 0.75, nose: 1.4, center: 0, scale: 1, fish: 1 },
  hunter: {
    hp: 230, r: 1.4, speed: 8.5, turn: 2.2, damage: 18, windup: 0.8, ram: 18, ramTime: 1.1, center: 0.2, fish: 2,
    aim: 0.85, shots: 3, shotGap: 0.22, boltDamage: 8, boltSpeed: 19,
  },
  // In the pine forest: small, quick, and plenty of them.
  marmot: { hp: 64, r: 0.6, speed: 7, damage: 9, windup: 0.55, recover: 1.7, center: 0.55, scale: 1, fish: 1 },
  squirrel: { hp: 52, r: 0.5, speed: 9.5, damage: 7, boltDamage: 6, windup: 0.45, recover: 0.9, center: 0.5, scale: 1, fish: 1 },
  chief: { boss: true, hp: 2700, r: 1.5, speed: 3.6, damage: 16, windup: 0.95, center: 1.4, scale: 1, fish: 0 },
  // In the sky. Birds keep pace with the plane, then dive at him.
  gull: { hp: 38, r: 0.7, speed: 11, damage: 7, windup: 0.9, diveTime: 1.3, lead: 12, up: 1, center: 0, fish: 0, flies: true },
  eagle: { hp: 180, r: 1.2, speed: 11, damage: 15, windup: 1.3, diveTime: 1.6, lead: 16, up: 6, center: 0, fish: 1, flies: true },
  flyfish: { hp: 22, r: 0.55, damage: 6, leapTime: 1.4, lead: 14, center: 0, fish: 1, leaps: 1, miss: 4.5 },
  drake: {
    hp: 300, r: 1.4, speed: 12, damage: 13, windup: 1.05, diveTime: 1.5, lead: 14, up: 2, center: 0, fish: 1, flies: true,
    shots: 4, shotGap: 0.16, boltDamage: 7, boltSpeed: 15,
  },
  dragon: {
    boss: true, hp: 8200, r: 3.1, speed: 13, damage: 22, center: 0, fish: 0, flies: true, orbit: 22, alt: 13,
    windup: 1.35, diveTime: 1.7, tired: 3, rest: 2.3, boltDamage: 8, boltSpeed: 17,
  },
  roc: {
    boss: true, hp: 3300, r: 3.2, speed: 10, damage: 22, center: 0, fish: 0, flies: true, orbit: 22, alt: 11,
    windup: 1.5, diveTime: 1.9, tired: 3, rest: 3, aim: 1, shots: 5, shotGap: 0.3, boltDamage: 7, boltSpeed: 17,
  },
  // On the Moon.
  green: { hp: 58, r: 0.6, speed: 6, damage: 7, windup: 0.6, gun: 2.3, boltDamage: 6, boltSpeed: 17, center: 0.8, scale: 1, fish: 1, ray: true },
  ufo: { hp: 160, r: 1.35, speed: 13, damage: 11, windup: 0.8, diveTime: 1.5, shots: 3, shotGap: 0.18, boltDamage: 6, boltSpeed: 24, lead: 17, up: 5.5, center: 0, fish: 1, flies: true, ray: true },
  mother: { boss: true, hp: 7400, r: 4.6, speed: 9, damage: 20, center: 0, scale: 1, fish: 0, flies: true, ray: true },
  // Down the drain. `bubble`, `spine` and `harpoon` are what they shoot; the view draws each its own way.
  shrimp: { hp: 48, r: 0.6, speed: 9.5, turn: 4, damage: 8, windup: 0.42, dart: 17, dartTime: 0.36, flicks: 3, aim: 0.55, boltDamage: 7, boltSpeed: 15, shoots: 'bubble', center: 0, scale: 1, fish: 1 },
  puffer: { hp: 135, r: 0.85, speed: 5.5, turn: 2.6, damage: 12, swell: 0.95, spines: 14, boltDamage: 8, boltSpeed: 13, shoots: 'spine', tired: 1.7, center: 0, scale: 1, fish: 1 },
  tindiver: { hp: 190, r: 0.8, speed: 4.6, turn: 2.8, damage: 12, aim: 0.95, fix: 0.3, boltDamage: 13, boltSpeed: 30, shoots: 'harpoon', winds: 3, tired: 2.5, center: 0.9, scale: 1, fish: 1 },
  fizzer: { hp: 26, r: 0.65, speed: 3.9, turn: 5, damage: 15, near: 2.6, fuse: 0.75, center: 0, scale: 1, fish: 0 },
  // On the lake. `accel` is how well their skates hold.
  winger: { hp: 76, r: 0.6, speed: 9.5, accel: 20, damage: 8, windup: 0.62, fix: 0.16, boltDamage: 8, boltSpeed: 23, shoots: 'puck', center: 0.7, scale: 1.25, fish: 1 },
  checker: { hp: 210, r: 0.95, speed: 9, accel: 18, damage: 15, windup: 0.6, lunge: 20, steer: 1, chargeTime: 1.6, tired: 1.9, center: 1.1, scale: 1.5, fish: 1 },
  goalie: { hp: 1050, r: 1.55, speed: 6, damage: 17, windup: 0.6, lunge: 17, lungeTime: 0.55, tired: 2.3, boltDamage: 8, boltSpeed: 22, shoots: 'puck', center: 1.3, scale: 1.35, fish: 3 },
  grinder: { boss: true, hp: 5200, r: 2.5, speed: 9.5, damage: 23, windup: 1.05, center: 1.9, scale: 1, fish: 0 },
  duckling: { hp: 60, r: 0.65, speed: 8, turn: 3.4, damage: 9, windup: 0.5, dart: 17, dartTime: 0.9, center: 0.3, scale: 1, fish: 1 },
  duck: { boss: true, hp: 4600, r: 2.7, speed: 8, turn: 2.4, damage: 21, windup: 1, ram: 21, boltDamage: 9, center: 1.4, scale: 1, fish: 0 },
  storm: {
    boss: true, hp: 2200, r: 1.7, speed: 8, turn: 2.6, damage: 20, windup: 0.9, ram: 20, ramTime: 1.2,
    charge: 1.4, fix: 0.55, zapTime: 0.4, reach: 34, width: 0.9, nose: 3, center: 0, scale: 2.7, fish: 0,
  },
};
/**
 * Martians fight like the animals they borrow their moves from, only meaner: tougher, quicker to strike,
 * harder hitting. What's here replaces those numbers in `ENEMY` for a martian in that skin.
 */
export const SKIN_STATS = {
  // `attackers`: how many may go for him at once (wolves take turns, two at a time; martians gang up).
  // `gun`: about how many seconds between ray-gun shots while it circles him, waiting its turn to leap.
  martian: { hp: 150, speed: 8.6, damage: 13, windup: 0.36, lunge: 17, recover: 0.55, attackers: 3, gun: 1.8, boltSpeed: 30, boltDamage: 6 },
  // `raygun`: its shots are ray-gun bolts, straight and fast, not snowballs lobbed at him.
  zapper: { hp: 260, speed: 5.8, windup: 0.7, shots: 4, shotGap: 0.2, boltDamage: 9, recover: 0.7, raygun: true, boltSpeed: 32 },
  brute: { hp: 560, speed: 8.4, damage: 21, windup: 0.36, lunge: 19, recover: 0.55, attackers: 3, gun: 2.4, boltSpeed: 30, boltDamage: 10 },
  // A big clanking robot, on the Moon.
  robot: { hp: 480, speed: 5.2, damage: 18, windup: 0.6, lunge: 14, recover: 1, attackers: 2, gun: 2.2, boltSpeed: 26, boltDamage: 9 },
  tripod: { hp: 5400, speed: 5, damage: 27, windup: 1 },
};
export const MAX_WOLF_ATTACKERS = 2;
export const MAX_DEEP_ATTACKERS = 2;

/** Wolves running down the mountain beside the board. */
export const RUNNER = { leapTime: 0.6, sprint: 12, leaps: 3 };

/** How a marmot pops up, how a squirrel fights from a tree, and what their king does. */
export const MARMOT = { attackers: 2, lunge: 10.5, lungeTime: 0.42, dig: 0.4 };
export const SQUIRREL = { low: 2.6, high: 3.9, climb: 6, cones: 3, aim: 0.4, gap: 0.9, dizzy: 1.8 };
export const CHIEF = { roll: 14.5, rollTime: 2.2, steer: 0.9, dizzy: 3.4, breath: 1.3, under: 7.5, warn: 0.85, burst: 18, burstR: 3.3 };
/**
 * The three cubs. Each throws in its own way and has one big thing it can do: the sister a whole fan of snowballs,
 * the brother a boulder that grows as it rolls, the baby a belly slide nothing can stop. `nap` is how long one who
 * was knocked flat sits out; `mate...` is how much less the two who come along do, and are hurt, by themselves.
 */
export const TEAM = {
  radius: 0.45, gravity: 15, cooldown: 5, nap: 8, wake: 60, rest: 6, mateHurt: 0.6, mateDamage: 0.6, mateGap: 2.6,
  cubs: [
    { name: 'Sister', speed: 8.2, tall: 1.35, special: 'Snowball storm!', ball: { damage: 14, gap: 0.24, speed: 27, size: 0.15 } },
    { name: 'Brother', speed: 7.5, tall: 1.1, special: 'Snow boulder!', ball: { damage: 30, gap: 0.52, speed: 23, size: 0.25 } },
    { name: 'Baby', speed: 9.4, tall: 0.8, special: 'Belly slide!', ball: { damage: 9, gap: 0.17, speed: 25, size: 0.11 } },
  ],
  flurry: 26, boulder: { speed: 15, size: 1.5, time: 1.7, damage: 85 }, slide: { speed: 19, time: 0.55, damage: 70 },
  timber: { time: 0.95, damage: 70 },
};
