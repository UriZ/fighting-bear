// The gang that took the bear: marmots that tunnel under the snow, squirrels that pelt you with pine cones from
// the treetops, and the Marmot King, who curls up and rolls. They go for any of the cubs, not only the one played.
import { approach, clamp, turnToward } from './math.js';
import { landHeight, pushOut } from './world.js';
import { hurtCub, prey, standing } from './team.js';
import { CHIEF, MARMOT, SQUIRREL } from './tuning.js';

const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const yawTo = (e, p) => Math.atan2(p.x - e.x, p.z - e.z);
const keep = (sim, e) => {
  const half = sim.level.halfWidth - 0.5, enc = sim.encounter;
  e.x = clamp(e.x, -half, half);
  if (enc) e.z = Math.max(e.z, enc.gateZ + 2);
};
function go(sim, e, yaw, speed, dt) {
  e.x += (Math.sin(yaw) * speed + e.kx) * dt;
  e.z += (Math.cos(yaw) * speed + e.kz) * dt;
  e.speed = speed;
  if (!e.hidden) pushOut(sim.level, e, e.r * 0.8);
  keep(sim, e);
}
/** Bite whichever cub is in reach. */
function bite(sim, e, reach, damage) {
  if (e.hit) return;
  for (const c of standing(sim))
    if (dist(c, e) < e.r + reach && Math.abs(c.y - e.y) < 1.2 && hurtCub(sim, c, damage, e)) {
      e.hit = true;
      return;
    }
}

/** Under the snow he can't be hit, only seen: a mound racing along. Then up he pops, teeth first. */
export function updateMarmot(sim, e, dt) {
  const d = e.def, p = prey(sim, e), floor = landHeight(sim.level, e.x, e.z);
  e.hidden = e.state === 'burrow';
  if (e.stun > 0) {
    e.stun -= dt;
    if (e.state !== 'puff') enter(e, 'puff');
    e.t = 0;
  }
  let up = 0;
  if (e.state === 'burrow') {
    up = -1.3;
    // Not straight at the cub: a little to one side, so they come from all round.
    const a = yawTo(e, p) + e.side * clamp(dist(e, p) / 14, 0, 0.9) * 0.6;
    e.yaw = turnToward(e.yaw, a, 5 * dt);
    go(sim, e, e.yaw, dist(e, p) > 2.6 ? d.speed : 1.5, dt);
    const others = sim.enemies.filter((o) => o !== e && o.type === 'marmot' && ['pop', 'lunge'].includes(o.state)).length;
    if (e.t > e.wait && dist(e, p) < 5 && others < MARMOT.attackers) {
      enter(e, 'pop');
      e.yaw = yawTo(e, p);
      sim.emit('pop', { id: e.id, x: e.x, y: floor, z: e.z });
    }
  } else if (e.state === 'pop') {
    up = -1.3 + 1.3 * Math.min(1, e.t / 0.18);
    e.speed = 0;
    e.yaw = turnToward(e.yaw, yawTo(e, p), 7 * dt);
    if (e.t > d.windup) {
      enter(e, 'lunge');
      e.hit = false;
      sim.emit('lunge', { id: e.id, x: e.x, z: e.z });
    }
  } else if (e.state === 'lunge') {
    up = Math.sin(Math.min(1, e.t / MARMOT.lungeTime) * Math.PI) * 0.8;
    go(sim, e, e.yaw, MARMOT.lunge, dt);
    bite(sim, e, 0.65, d.damage);
    if (e.t > MARMOT.lungeTime) enter(e, 'puff');
  } else if (e.state === 'puff') {
    e.speed = 0;
    go(sim, e, e.yaw, 0, dt);
    if (e.t > d.recover && e.stun <= 0) enter(e, 'dig');
  } else {
    up = -1.3 * Math.min(1, e.t / MARMOT.dig);
    e.speed = 0;
    if (e.t > MARMOT.dig) {
      enter(e, 'burrow');
      e.side = sim.rng() < 0.5 ? -1 : 1;
      e.wait = 0.7 + sim.rng() * 1.4;
    }
  }
  e.up = approach(e.up ?? up, up, 9 * dt);
  e.y = landHeight(sim.level, e.x, e.z) + (e.state === 'lunge' ? up : e.up);
}

/** The nearest free tree within a throw of the cub, though not nearer than `min` to him. */
function nextTree(sim, e, p, min) {
  const taken = new Set(sim.enemies.filter((o) => o !== e && o.type === 'squirrel').map((o) => o.tree));
  return sim.level.obstacles.filter((o) => o.look === 'pine' && !taken.has(o.id) && dist(o, p) > min && dist(o, p) < 26 && dist(o, e) < 28).sort((a, b) => dist(a, e) - dist(b, e))[0];
}
/** How far out the boughs of a tree `h` high reach, `y` above the ground. */
export const boughReach = (h, y) => (h * 0.215 + 0.3) * Math.max(0, 1 - y / h) ** 0.82;
const treeOf = (sim, e) => sim.level.obstacles.find((o) => o.id === e.tree);
/** Up a tree, cone after cone, then a flying leap. No tree to sit in, or roared out of it, and he's just a squirrel. */
export function updateSquirrel(sim, e, dt) {
  const d = e.def, p = prey(sim, e), floor = landHeight(sim.level, e.x, e.z);
  const tree = e.tree ? treeOf(sim, e) : null;
  const up = ['climb', 'perch', 'throw'].includes(e.state);
  if (up && (!tree || e.stun > 0)) {
    // The tree is gone from under him, or he has lost his grip.
    e.tree = null;
    e.vy = 1.5;
    enter(e, 'fall');
    sim.emit('squeak', { id: e.id, x: e.x, y: e.y, z: e.z });
  }
  if (e.state === 'chase') enter(e, 'run');
  if (!e.met) {
    // They were up there all along, waiting.
    e.met = true;
    const t = nextTree(sim, e, p, 0);
    if (t) {
      Object.assign(e, { tree: t.id, at: Math.atan2(p.x - t.x, p.z - t.z), perch: SQUIRREL.high, out: boughReach(t.h, SQUIRREL.high) * 0.9, y: floor + SQUIRREL.high, shots: 0, wait: 0.9 + sim.rng() * 0.8 });
      return void enter(e, 'perch');
    }
  }
  if (e.state === 'run') {
    if (e.stun > 0) {
      e.stun -= dt;
      e.speed = 0;
      e.y = floor;
      return;
    }
    if (!tree) {
      e.tree = nextTree(sim, e, p, 4.5)?.id ?? null;
    }
    const to = tree ?? p, near = dist(e, to);
    // A zigzag, never a straight line.
    e.yaw = turnToward(e.yaw, yawTo(e, to) + Math.sin(sim.time * 7 + e.id) * 0.5 * Math.min(1, near / 5), 11 * dt);
    if (tree && near < tree.r + e.r + 0.35) {
      enter(e, 'climb');
      e.perch = SQUIRREL.low + sim.rng() * (SQUIRREL.high - SQUIRREL.low);
      e.at = Math.atan2(e.x - tree.x, e.z - tree.z);
      e.out = tree.r + 0.3;
      e.speed = 0;
    } else {
      go(sim, e, e.yaw, d.speed, dt);
      if (!tree && near < 5 && e.t > 0.8) enter(e, 'windup');
    }
    e.y = floor;
  } else if (e.state === 'windup') {
    e.speed = 0;
    e.yaw = turnToward(e.yaw, yawTo(e, p), 10 * dt);
    e.y = floor;
    if (e.t > d.windup) leapAt(sim, e, p, 0.45);
  } else if (up && e.state !== 'fall') {
    // Round the trunk to where he can see the cub.
    e.at = turnToward(e.at, Math.atan2(p.x - tree.x, p.z - tree.z), 4 * dt);
    // Up the trunk, then out along a bough to where it's sunny and he has a clear throw.
    e.out = approach(e.out ?? tree.r + 0.3, e.state === 'climb' ? tree.r + 0.3 : boughReach(tree.h, e.perch) * 0.9, 3 * dt);
    e.x = tree.x + Math.sin(e.at) * e.out;
    e.z = tree.z + Math.cos(e.at) * e.out;
    e.yaw = turnToward(e.yaw, e.at, 9 * dt);
    const high = landHeight(sim.level, tree.x, tree.z) + e.perch;
    e.y = approach(e.y, high, SQUIRREL.climb * dt);
    e.speed = e.state === 'climb' ? 5 : 0;
    if (e.state === 'climb') {
      if (e.y >= high - 0.05) {
        enter(e, 'perch');
        e.shots = 0;
        e.wait = 0.5 + sim.rng() * 0.7;
      }
    } else if (e.state === 'perch') {
      if (e.shots >= SQUIRREL.cones) {
        if (e.t > 0.7) leapAt(sim, e, p, 0.8);
      } else if (e.t > e.wait && dist(e, p) < 24) {
        enter(e, 'throw');
        e.hit = false;
      }
    } else {
      if (!e.hit && e.t > SQUIRREL.aim) {
        e.hit = true;
        cone(sim, e, p);
      }
      if (e.t > SQUIRREL.aim + 0.3) {
        e.shots++;
        enter(e, 'perch');
        e.wait = SQUIRREL.gap * (0.8 + sim.rng() * 0.6);
      }
    }
  } else if (e.state === 'leap') {
    const k = Math.min(1, e.t / e.leapT);
    e.x = e.sx + (e.ex - e.sx) * k;
    e.z = e.sz + (e.ez - e.sz) * k;
    keep(sim, e);
    e.y = e.sy + (landHeight(sim.level, e.x, e.z) - e.sy) * k * k + Math.sin(k * Math.PI) * 1.1;
    e.speed = 8;
    if (k > 0.5) bite(sim, e, 0.6, d.damage);
    if (k >= 1) enter(e, 'recover');
  } else if (e.state === 'fall') {
    e.vy -= 20 * dt;
    e.y = Math.max(floor, e.y + e.vy * dt);
    e.speed = 0;
    if (e.y <= floor) {
      enter(e, 'recover');
      e.stun = Math.max(e.stun, SQUIRREL.dizzy);
      sim.emit('thud', { x: e.x, y: floor, z: e.z });
    }
  } else {
    e.speed = 0;
    e.stun = Math.max(0, e.stun - dt);
    e.y = floor;
    if (e.t > d.recover && e.stun <= 0) enter(e, 'run');
  }
}
function leapAt(sim, e, p, time) {
  e.tree = null;
  Object.assign(e, { sx: e.x, sz: e.z, sy: e.y, ex: p.x + p.vx * time * 0.5, ez: p.z + p.vz * time * 0.5, leapT: time, hit: false });
  e.yaw = Math.atan2(e.ex - e.sx, e.ez - e.sz);
  enter(e, 'leap');
  sim.emit('squeak', { id: e.id, x: e.x, y: e.y, z: e.z });
}
/** A pine cone, thrown where the cub will be. */
export function cone(sim, e, p) {
  const y = e.y + 0.6, T = clamp(dist(e, p) / 15, 0.45, 1.1), g = 9;
  sim.bolts.push({
    id: sim.nextId++, cone: true, x: e.x, y, z: e.z, g,
    vx: (p.x + p.vx * T * 0.6 - e.x) / T, vz: (p.z + p.vz * T * 0.6 - e.z) / T, vy: (p.y + 0.6 - y) / T + 0.5 * g * T, t: 0, damage: e.def.boltDamage,
  });
  sim.emit('throw', { x: e.x, y, z: e.z });
}

const CYCLE = ['curl', 'dive', 'curl', 'whistle'];
export function updateChief(sim, e, dt) {
  const d = e.def, p = prey(sim, e), L = sim.level, floor = landHeight(L, e.x, e.z);
  const angry = e.hp < e.maxHp * 0.5;
  e.hidden = e.state === 'under' || e.state === 'mark';
  let up = 0;
  if (angry && !e.summoned) {
    e.summoned = true;
    sim.emit('enrage', { id: e.id, title: 'He\'s furious!', text: 'Get him to roll into a tree' });
  }
  if (e.state === 'circle' || e.state === 'chase') {
    e.state = 'circle';
    // He waddles round, eyeing them.
    const a = yawTo(e, p);
    e.yaw = turnToward(e.yaw, a, 4 * dt);
    go(sim, e, a + (dist(e, p) < 8 ? e.side * 1.4 : 0), d.speed, dt);
    if (e.t > (angry ? 0.7 : 1.3)) {
      let next = CYCLE[e.attacks++ % CYCLE.length];
      if (next === 'whistle' && sim.enemies.length > 2) next = 'dive';
      enter(e, next);
      e.side = sim.rng() < 0.5 ? -1 : 1;
      sim.emit(next === 'dive' ? 'pop' : 'windup', { id: e.id, kind: 'chief', x: e.x, y: floor, z: e.z, big: true });
    }
  } else if (e.state === 'curl') {
    e.speed = 0;
    e.yaw = turnToward(e.yaw, yawTo(e, p), 5 * dt);
    if (e.t > d.windup * (angry ? 0.8 : 1)) {
      enter(e, 'roll');
      e.hit = false;
      e.rolls = (e.rolls ?? 0) + 1;
    }
  } else if (e.state === 'roll') {
    // He steers a little, so dodge late, and best with a tree behind you.
    e.yaw = turnToward(e.yaw, yawTo(e, p), CHIEF.steer * dt);
    e.x += Math.sin(e.yaw) * CHIEF.roll * dt;
    e.z += Math.cos(e.yaw) * CHIEF.roll * dt;
    e.speed = CHIEF.roll;
    bite(sim, e, 0.5, d.damage);
    const x = e.x, z = e.z, tree = L.obstacles.find((o) => o.look !== 'cage' && dist(o, e) < o.r + e.r * 0.8);
    keep(sim, e);
    if (tree) {
      sim.damageBlock(tree, 1e4, false, { x: e.x - Math.sin(e.yaw) * 3, z: e.z - Math.cos(e.yaw) * 3 });
      enter(e, 'tired');
      e.dizzy = CHIEF.dizzy;
      sim.emit('slam', { x: e.x, y: floor, z: e.z, r: 3 });
    } else if (x !== e.x || z !== e.z || e.t > CHIEF.rollTime) {
      enter(e, 'tired');
      e.dizzy = CHIEF.breath;
    }
    pushOut(L, e, e.r * 0.7);
  } else if (e.state === 'tired') {
    e.speed = 0;
    if (e.t > e.dizzy) enter(e, 'circle');
  } else if (e.state === 'dive') {
    up = -3.4 * Math.min(1, e.t / 0.5);
    e.speed = 0;
    if (e.t > 0.55) enter(e, 'under');
  } else if (e.state === 'under') {
    up = -3.4;
    e.yaw = yawTo(e, p);
    go(sim, e, e.yaw, dist(e, p) > 0.6 ? CHIEF.under : 0, dt);
    if (e.t > (angry ? 1.1 : 1.6)) {
      enter(e, 'mark');
      [e.sx, e.sz] = [e.x, e.z];
      sim.emit('mark', { x: e.x, y: floor, z: e.z, r: CHIEF.burstR, time: CHIEF.warn });
    }
  } else if (e.state === 'mark') {
    up = -3.4;
    e.speed = 0;
    if (e.t > CHIEF.warn) {
      enter(e, 'burst');
      sim.emit('slam', { x: e.x, y: floor, z: e.z, r: CHIEF.burstR });
      for (const c of standing(sim)) if (dist(c, e) < CHIEF.burstR && c.y < floor + 1.6) hurtCub(sim, c, CHIEF.burst, e);
    }
  } else if (e.state === 'burst') {
    up = Math.sin(Math.min(1, e.t / 0.55) * Math.PI) * 2.2;
    if (e.t > 0.55) {
      enter(e, 'tired');
      e.dizzy = CHIEF.breath;
    }
  } else {
    // Whistling up help.
    e.speed = 0;
    if (!e.hit && e.t > 0.6) {
      e.hit = true;
      sim.emit('whistle', { x: e.x, y: floor, z: e.z });
      for (const [type, s] of [['marmot', -1], [e.calls++ % 2 ? 'marmot' : 'squirrel', 1]]) sim.spawn({ type, x: clamp(e.x + s * 7, -L.halfWidth + 1, L.halfWidth - 1), z: e.z - 2 });
    }
    if (e.t > 1.1) {
      e.hit = false;
      enter(e, 'circle');
    }
  }
  e.y = landHeight(L, e.x, e.z) + up;
}
