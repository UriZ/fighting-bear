import { createRng, smoothstep } from './math.js';
import { ICE, MOON, PLAYER } from './tuning.js';
import { furnish, glacierHalf, glacierHeight, onGlacier } from './glacier.js';
import { roofAt, seaHalf, seabedHeight } from './dive.js';
import { courseX, slopeHeight, snowHeight } from './slope.js';
import { laneHalf, seaHeight } from './sea.js';
import { caveFloor, caveHalf } from './cave.js';
import { marsRelief } from './relief.js';
import { moonHeight } from './moonland.js';
import { drifts, plantForest } from './forest.js';

export const FLOE_TOP = 0.55;
export const SWIM_Y = -1.05;

// The view meshes are built from these same functions, so what you see is what you stand on.
export function floeRadius(floe, angle) {
  const s = floe.x * 1.7 + floe.z * 0.9;
  return (
    floe.r *
    (1 + 0.07 * Math.sin(angle * 3 + s) + 0.05 * Math.sin(angle * 5 + s * 2.3) + 0.025 * Math.sin(angle * 9 + s))
  );
}

/** On the Moon's own ground, and not on the ice at the launch pad or on the way between. */
export const onMoon = (level, z) => !!level.moon && z < level.moon.from;
/** How hard things fall at `z`: gently, on the Moon. */
export const gravityAt = (level, z) => (onMoon(level, z) ? MOON.gravity : PLAYER.gravity);

export function landHeight(level, x, z) {
  if (onMoon(level, z)) return moonHeight(level, x, z);
  if (level.lake) return lakeHeight(level, x, z);
  if (level.kind === 'slope') return slopeHeight(level, x, z);
  if (level.kind === 'deep') return seabedHeight(level, x, z);
  if (level.kind === 'cave') return caveFloor(level, x, z);
  let best = -3;
  for (const land of level.land) {
    const wobble = Math.sin(x * 0.35 + land.zMin) * 1.3 + Math.sin(x * 0.9) * 0.5;
    const edge = Math.min(land.zMax - z, z - land.zMin) + wobble;
    if (edge <= 0) continue;
    const inland = smoothstep(0, 8, edge);
    const bumps = 0.25 * Math.sin(x * 0.21) * Math.cos(z * 0.17) + 0.12 * Math.sin(z * 0.43 + x * 0.3);
    const side = Math.max(0, Math.abs(x) - level.halfWidth - 1);
    const h = -3 + smoothstep(0, 1.4, edge) * 3.6 + bumps * inland + Math.min(Math.pow(side, 1.25) * 0.3, 5 + side * 0.06) * smoothstep(0, 34, edge);
    if (h > best) best = h;
  }
  // Level ground under a landing pad.
  for (const o of level.pads ?? []) best += (o.h - best) * (1 - smoothstep(o.r, o.r + 3, Math.hypot(x - o.x, z - o.z)));
  if (level.forest) return best + drifts(level, x, z);
  return level.relief ? best + marsRelief(level, x, z, RELIEF).h : best;
}
/** Flat as a mirror, with a snowy shore at one end and banks all along the sides that climb to the hills. */
export const LAKE_Y = 0.6;
function lakeHeight(level, x, z) {
  const open = level.run && z > level.shore, side = Math.abs(x) - (open ? glacierHalf(level, z) : level.halfWidth) - 0.9 - 1.1 * Math.sin(z * 0.11 + Math.sign(x)) ** 2;
  const up = Math.max(0, side), bank = up ? Math.min(1.5, up * 0.75) + up * 0.17 + 0.35 * Math.sin(x * 0.4) * Math.sin(z * 0.23) * Math.min(1, up / 3) : 0;
  // He comes down off the snow at one end; the far end is shut in as well.
  const on = level.run ? level.run.top : 0;
  const shore = smoothstep(on + level.shore, on + level.shore + 7, z) * (0.7 + 0.16 * Math.sin(x * 0.5) * Math.cos(z * 0.6));
  const far = Math.max(0, level.home.z - 9 - z);
  if (open) return LAKE_Y + glacierHeight(level, x, z) + Math.max(bank, shore, 0.03 * smoothstep(level.shore, level.shore + 2, z));
  return LAKE_Y + Math.max(bank, shore, Math.min(1.5, far * 0.6) + far * 0.14);
}
const RELIEF = { h: 0, crater: 0, rim: 0 };

/**
 * A fresh, breakable copy of a level: cover and canyon bergs get health, floes
 * get strain, and cracks and holes start empty. Deterministic, so the view can
 * build matching meshes from its own copy.
 */
export function buildWorld(level) {
  if (level.kind === 'slope') return buildSlope(level);
  if (level.kind === 'deep') return buildDeep(level);
  if (level.moon) return buildMoon(level);
  if (level.kind === 'ocean') return buildOcean(level);
  if (level.kind === 'cave') return buildCave(level);
  if (level.forest) return buildForest(level);
  if (level.lake) return buildLake(level);
  const rng = createRng(21);
  const blocks = level.obstacles.map((o) => ({ ...o, kind: 'cover', w: o.r * 1.9, d: o.r * 1.9, h: 2.7 + rng() * 1.2, hp: ICE.coverHp }));
  const arenas = level.encounters.filter((e) => e.arena).map((e) => e.arena);
  for (let z = 34; z > Math.min(-250, level.home.z - 40); z -= 10 + rng() * 5)
    for (const s of [-1, 1]) {
      const wide = arenas.some((a) => Math.abs(z - a.z) < 28);
      const w = 9 + rng() * 9;
      const r = w * 0.42;
      blocks.push({ kind: 'berg', x: s * ((wide ? 37 : 27) + rng() * 10), z, r, w, d: w * (0.7 + rng() * 0.5), h: 5 + rng() * 10, hp: Math.round(r * ICE.bergHpPerMetre) });
    }
  blocks.forEach((b, i) => Object.assign(b, { id: i + 1, maxHp: b.hp }));
  return {
    ...level, obstacles: blocks, cracks: [], holes: [],
    floes: level.floes.map((f, i) => ({ ...f, id: i, strain: 0, gone: 0 })),
    lava: (level.lava ?? []).map((o) => ({ ...o })),
  };
}

/** The same for a slope: pillars on the course, bergs up the banks, and positions made absolute. */
function buildSlope(level) {
  const rng = createRng(33);
  const place = (o) => ({ ...o, x: o.x + courseX(level, o.z) });
  const blocks = level.obstacles.map((o) => ({ ...place(o), kind: 'cover', w: o.r * 1.9, d: o.r * 1.9, h: 3 + rng() * 1.4, hp: ICE.coverHp }));
  // No banks on the big wave: open water either side.
  for (let z = 30; z > (level.surf ? 1e9 : level.home.z - 30); z -= 15 + rng() * 9)
    for (const s of [-1, 1]) {
      const w = 7 + rng() * 9;
      const r = w * 0.42;
      blocks.push({ kind: 'berg', x: courseX(level, z) + s * (15 + r + 2 + rng() * 8), z, r, w, d: w * (0.7 + rng() * 0.5), h: 5 + rng() * 11, hp: Math.round(r * ICE.bergHpPerMetre) });
    }
  blocks.forEach((b, i) => Object.assign(b, { id: i + 1, maxHp: b.hp, y: snowHeight(level, b.x, b.z) }));
  return {
    ...level, obstacles: blocks, cracks: [], holes: [], floes: [],
    spawns: level.spawns.map(place), checkpoints: level.checkpoints.map(place), board: place(level.board),
  };
}

/** Open sea: growlers to smash, great bergs to go round, and a wall of ice along both sides. */
function buildOcean(level) {
  const rng = createRng(57);
  const place = (o) => ({ ...o, x: o.x + courseX(level, o.z) });
  // A block can bring its own height and toughness (rocks and buildings on Mars); otherwise it's a block of ice.
  const blocks = level.obstacles.map((o) => ({ ...place(o), kind: 'cover', w: o.r * 1.9, d: o.r * 1.9, h: o.h ?? 2.4 + rng() * 1.2, hp: o.hp ?? ICE.coverHp, y: -0.6 }));
  const berg = (o, h) => blocks.push({ ...o, kind: 'berg', w: o.r * 2.3, d: o.r * 2.3, h, hp: Math.round(o.r * ICE.bergHpPerMetre), y: -1 });
  for (const o of level.bergs) berg(place(o), o.h ?? 5 + rng() * 5);
  // Over the clouds: great towers standing well apart, with sky between them.
  if (level.jets)
    for (let z = -44; z > level.rideEnd + 30; z -= 19 + rng() * 17)
      for (const s of [-1, 1]) {
        const r = 4.5 + rng() * 5.5, at = z - (s > 0 ? 9 : 0);
        berg({ x: courseX(level, at) + s * (laneHalf(level, at) + r + 3 + rng() * 13), z: at, r }, 14 + rng() * 40);
      }
  for (let z = -16; !level.jets && z > level.rideEnd - 4; z -= 11 + rng() * 9)
    for (const s of [-1, 1]) {
      // In space the lane is walled only through the asteroid belt; everywhere else it's open sky.
      if (level.belt && (z > level.belt.from || z < level.belt.to)) continue;
      const r = 3.5 + rng() * 4;
      berg({ x: courseX(level, z) + s * (laneHalf(level, z) + r + 1.5 + rng() * 6), z, r }, 6 + rng() * 13);
    }
  blocks.forEach((b, i) => Object.assign(b, { id: i + 1, maxHp: b.hp }));
  return {
    ...level, clock: 0, obstacles: blocks, cracks: [], holes: [], lava: (level.lava ?? []).map((o) => ({ ...o })),
    floes: level.floes.map((f, i) => ({ ...f, id: i, strain: 0, gone: 0 })),
    spawns: level.spawns.map(place), checkpoints: level.checkpoints.map(place),
    halos: (level.halos ?? []).map((o, i) => ({ ...place(o), id: i + 1 })),
  };
}

/** The Moon: boulders on its own ground, with everything on the way measured from the middle of it. */
function buildMoon(level) {
  const place = (o) => ({ ...o, x: o.x + courseX(level, o.z) });
  const blocks = level.obstacles.map(place).map((o, i) => ({ ...o, id: i + 1, kind: 'cover', w: o.r * 1.9, d: o.r * 1.9, maxHp: o.hp, y: landHeight(level, o.x, o.z) - 0.3 }));
  return { ...level, clock: 0, obstacles: blocks, cracks: [], holes: [], floes: [], lava: [], spawns: level.spawns.map(place), checkpoints: level.checkpoints.map(place) };
}

/** A forest: every tree he can reach can be felled, and at the far end stands the cage. */
let planted = null;
export const forestOf = (level) => (planted?.id === level.id ? planted : (planted = { id: level.id, ...plantForest(level) }));
function buildForest(level) {
  const blocks = forestOf(level).inside.map((o, i) => ({ ...o, id: i + 1, kind: 'cover', look: 'pine', w: o.r * 2, d: o.r * 2, y: landHeight(level, o.x, o.z), hp: ICE.pineHp, maxHp: ICE.pineHp }));
  const { x, z } = level.home;
  blocks.push({ x, z, r: 2.3, id: blocks.length + 1, kind: 'cover', look: 'cage', w: 4.6, d: 4.6, h: 3.6, y: landHeight(level, x, z), hp: ICE.cageHp, maxHp: ICE.cageHp });
  return { ...level, obstacles: blocks, cracks: [], holes: [], floes: [], lava: [] };
}

/** The lake: huts, snowmen and blocks of ice to break, and the posts of the goals, which don't. */
function buildLake(level) {
  const TALL = { hut: 3.1, snowman: 2.4 };
  const blocks = level.obstacles.map((o) => ({ ...o, w: o.r * 1.9, d: o.r * 1.9, h: TALL[o.look] ?? 2.8, hp: o.look === 'snowman' ? 60 : ICE.coverHp }));
  for (const g of level.goals) for (const s of [-1, 1]) blocks.push({ x: g.x + s * (g.w + 0.12), z: g.z, r: 0.14, w: 0.3, d: 0.3, h: 2, look: 'post', hp: Infinity });
  const { rings, stars, blocks: ice } = level.run ? furnish(level) : { rings: [], stars: [], blocks: [] };
  for (const o of ice) blocks.push({ ...o, w: o.r * 1.9, d: o.r * 1.9, h: 2.6, hp: ICE.coverHp });
  return { ...level, rings, stars, obstacles: blocks.map((o, i) => ({ ...o, id: i + 1, kind: 'cover', maxHp: o.hp, y: onGlacier(level, o.z) ? landHeight(level, o.x, o.z) : LAKE_Y })), cracks: [], holes: [], floes: [], lava: [] };
}

/** Under water: pillars only, each reaching from the seabed into the ice above. */
function buildDeep(level) {
  const rng = createRng(45);
  const blocks = level.obstacles.map((o, i) => ({ ...o, id: i + 1, kind: 'cover', w: o.r * 2, d: o.r * 2, y: seabedHeight(level, o.x, o.z) - 0.4, h: roofAt(level, o.z) + 1.5, hp: o.look === 'pipe' ? Infinity : ICE.pillarHp, maxHp: o.look === 'pipe' ? Infinity : ICE.pillarHp, lean: rng() }));
  return { ...level, obstacles: blocks, cracks: [], holes: [], floes: [] };
}

/** A cave: stalagmites to hide behind, and icicles overhead that a roar brings down. */
function buildCave(level) {
  const rng = createRng(71);
  const blocks = level.obstacles.map((o, i) => ({ ...o, id: i + 1, kind: 'cover', w: o.r * 2, d: o.r * 2, y: caveFloor(level, o.x, o.z) - 0.4, h: 3.4 + rng() * 2.2, hp: ICE.coverHp, maxHp: ICE.coverHp }));
  const icicles = [];
  for (const h of level.halls)
    for (let i = 0; i < 70; i++) {
      const z = h.z + (rng() * 2 - 1) * h.len * 0.75, x = (rng() * 2 - 1) * (caveHalf(level, z) - 2.5);
      if (icicles.some((o) => Math.hypot(o.x - x, o.z - z) < 5)) continue;
      icicles.push({ id: icicles.length + 1, x, z, size: 0.8 + rng() * 0.7, fall: 0, gone: 0 });
    }
  return { ...level, obstacles: blocks, icicles, cracks: [], holes: [], floes: [] };
}

/** How far to each side he can walk at `z`. */
export const halfAt = (level, z) => (level.kind === 'cave' ? caveHalf(level, z) : level.hall ? seaHalf(level, z) : level.run && z > level.shore ? glacierHalf(level, z) : level.halfWidth);

export const inHole = (level, x, z) => !!level.holes && level.holes.some((h) => Math.hypot(x - h.x, z - h.z) < h.r);
export const floeAt = (level, x, z) =>
  level.floes.find((f) => !f.gone && Math.hypot(x - f.x, z - f.z) < floeRadius(f, Math.atan2(z - f.z, x - f.x)));

export function surfaceAt(level, x, z) {
  if (inHole(level, x, z)) return { kind: 'water', height: SWIM_Y };
  for (const f of level.floes) {
    if (f.gone) continue;
    const dx = x - f.x;
    const dz = z - f.z;
    const d = Math.hypot(dx, dz);
    if (d < f.r * 1.15 && d < floeRadius(f, Math.atan2(dz, dx))) return { kind: 'floe', height: FLOE_TOP };
  }
  const h = landHeight(level, x, z);
  if (['slope', 'deep', 'cave'].includes(level.kind) || onMoon(level, z) || onGlacier(level, z)) return { kind: 'land', height: h };
  return h > 0.05 ? { kind: 'land', height: h } : { kind: 'water', height: SWIM_Y + seaHeight(level, x, z) };
}

export const isWater = (level, x, z) => surfaceAt(level, x, z).kind === 'water';

/** Pushes a circle out of solid ice. Mutates and returns `body`. */
export function pushOut(level, body, radius) {
  for (const o of level.obstacles) {
    const dx = body.x - o.x;
    const dz = body.z - o.z;
    const min = o.r + radius;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    const k = d > 1e-5 ? min / d : 0;
    body.x = k ? o.x + dx * k : o.x + min;
    body.z = k ? o.z + dz * k : o.z;
  }
  return body;
}

/** First solid ice along a unit ray: `{ dist, block }`, with `dist` capped at `max`. */
/** The first block along a flat ray. Fired from `y` up in the air, it passes over anything lower. */
export function rayHit(level, x, z, dx, dz, max, y = -Infinity) {
  let best = max;
  let block = null;
  for (const o of level.obstacles) {
    const ox = o.x - x;
    const oz = o.z - z;
    const along = ox * dx + oz * dz;
    if (along <= 0 || y > (o.y ?? 0) + o.h) continue;
    const perp2 = ox * ox + oz * oz - along * along;
    if (perp2 >= o.r * o.r) continue;
    const hit = along - Math.sqrt(o.r * o.r - perp2);
    if (hit > 0 && hit < best) {
      best = hit;
      block = o;
    }
  }
  return { dist: best, block };
}
export const rayBlock = (...args) => rayHit(...args).dist;
