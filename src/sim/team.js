// The three cubs, out to save their father. One is played (he or she is `sim.player`); the other two, `sim.mates`,
// come along and fight by themselves, and any of them can be switched to at any time. Knocked flat, a cub sits out
// for a while and one of the others takes over; only when all three are down is it over.
import { approach, clamp, turnToward } from './math.js';
import { landHeight, pushOut, rayHit } from './world.js';
import { targetable } from './enemies.js';
import { PLAYER, TEAM } from './tuning.js';

/** Big sister, brother and the baby: in the same order as the family in reunion.js. */
export const CREW = TEAM.cubs;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Everybody back on their feet, round the one being played. */
export function gather(sim) {
  const p = sim.player;
  p.radius = TEAM.radius;
  sim.balls = [];
  sim.falls = [];
  sim.heading = Math.PI;
  sim.mates = [0, 1, 2].filter((i) => i !== sim.cub).map((who, i) => {
    const x = p.x + (i ? -1.6 : 1.6), z = p.z + 1.8;
    return { who, x, z, y: landHeight(sim.level, x, z), vx: 0, vz: 0, vy: 0, yaw: Math.PI, hp: PLAYER.hp, down: 0, invuln: 1, blastCd: 0, cd: 0.6 + i * 0.4, side: i ? -1 : 1, grounded: true };
  });
}

/** Take over cub `who`. The two change places: whoever was being played carries on alone. */
export function switchTo(sim, who) {
  const p = sim.player, m = sim.mates.find((o) => o.who === who);
  if (!m || who === sim.cub) return false;
  if (m.down > 0) {
    sim.emit('nap', { who });
    return false;
  }
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'hp', 'blastCd', 'grounded', 'invuln']) [p[k], m[k]] = [m[k], p[k]];
  p.invuln = Math.max(p.invuln, 0.6);
  p.dashT = p.clawT = 0;
  m.who = sim.cub;
  m.cd = 0.5;
  sim.cub = who;
  sim.emit('switch', { who, x: p.x, y: p.y, z: p.z });
  return true;
}

/** The one being played is out cold: on to whoever is still up. False when nobody is. */
export function faint(sim) {
  const next = sim.mates.filter((m) => !(m.down > 0)).sort((a, b) => b.hp - a.hp)[0];
  if (!next) return false;
  const was = sim.cub;
  switchTo(sim, next.who);
  const m = sim.mates.find((o) => o.who === was);
  m.hp = 0;
  m.down = TEAM.nap;
  sim.player.invuln = 1.5;
  sim.emit('faint', { who: was, x: m.x, y: m.y, z: m.z });
  return true;
}

/** Hurt whichever cub it is. Returns whether it landed. */
export function hurtCub(sim, c, damage, from) {
  if (c === sim.player) return sim.hurtPlayer(damage, from);
  if (c.down > 0 || c.invuln > 0) return false;
  // Looking after themselves, they take less.
  c.hp = Math.max(0, c.hp - damage * TEAM.mateHurt);
  c.invuln = 0.8;
  const d = flat(c, from) || 1;
  c.vx += ((c.x - from.x) / d) * 7;
  c.vz += ((c.z - from.z) / d) * 7;
  sim.emit('ouch', { who: c.who, x: c.x, y: c.y, z: c.z });
  if (c.hp <= 0) {
    c.down = TEAM.nap;
    sim.emit('faint', { who: c.who, x: c.x, y: c.y, z: c.z });
  }
  return true;
}

/** Everyone an animal could go for. */
export const standing = (sim) => [sim.player, ...sim.mates.filter((m) => !(m.down > 0))];
/** Who it does go for: the nearest, though it would rather have the one being played. */
export const prey = (sim, e) => standing(sim).sort((a, b) => flat(a, e) - (a === sim.player ? 3 : 0) - flat(b, e) + (b === sim.player ? 3 : 0))[0];

/** Something to throw at, near the line he's facing along. */
function inSight(sim, c, yaw, range, arc) {
  let best = null, score = Infinity;
  for (const e of sim.enemies) {
    if (!targetable(e)) continue;
    const d = flat(e, c), off = Math.abs(Math.atan2(Math.sin(Math.atan2(e.x - c.x, e.z - c.z) - yaw), Math.cos(Math.atan2(e.x - c.x, e.z - c.z) - yaw)));
    if (d > range || off > arc + e.r / Math.max(d, 1)) continue;
    const s = d + off * 14;
    if (s < score) [best, score] = [e, s];
  }
  return best;
}

/** A snowball from `c`, lobbed to come down on `e`, or as far as it goes along `yaw`. */
export function toss(sim, c, who, yaw, e, { spread = 0, damage, size, speed } = {}) {
  const b = CREW[who].ball, s = speed ?? b.speed;
  const y = c.y + CREW[who].tall * 0.8;
  let d = 17, ty = landHeight(sim.level, c.x + Math.sin(yaw) * 17, c.z + Math.cos(yaw) * 17), a = yaw;
  if (e) {
    d = flat(e, c);
    ty = e.y + e.def.center;
    a = Math.atan2(e.x - c.x, e.z - c.z);
  }
  a += spread;
  const T = Math.max(0.12, d / s);
  sim.balls.push({
    id: sim.nextId++, who, x: c.x + Math.sin(a) * 0.5, y, z: c.z + Math.cos(a) * 0.5,
    vx: Math.sin(a) * s, vz: Math.cos(a) * s, vy: (ty - y) / T + 0.5 * TEAM.gravity * T,
    t: 0, r: size ?? b.size, damage: damage ?? b.damage,
  });
}

/** What the cub being played does with his paws: snowballs, and the big thing each can do. */
export function updateCubWeapons(sim, dt, input) {
  const p = sim.player, me = CREW[sim.cub];
  const pick = input.weapon ? { laser: 0, mega: 1, freeze: 2 }[input.weapon] : undefined;
  if (pick !== undefined) switchTo(sim, pick);
  else if (input.swap) {
    // On to the next who is up.
    const s = Math.sign(input.swap);
    for (const k of [1, 2]) if (switchTo(sim, (sim.cub + s * k + 6) % 3)) break;
  }
  p.beamEnd = null;
  p.firing = false;
  p.heat = 0;
  p.shotT = Math.max(0, p.shotT - dt);
  if (input.fire && p.shotT <= 0) {
    p.shotT = me.ball.gap;
    toss(sim, p, sim.cub, p.yaw, inSight(sim, p, p.yaw, 26, 0.3));
    sim.emit('toss', { who: sim.cub, x: p.x, y: p.y + me.tall, z: p.z });
  }
  if (input.blast && p.blastCd <= 0) {
    p.blastCd = TEAM.cooldown;
    sim.emit('special', { who: sim.cub, name: me.special, x: p.x, y: p.y, z: p.z });
    special(sim, p);
  }
  // The baby's belly slide: straight ahead, bowling over whatever is in the way.
  if (p.slide > 0) {
    p.slide -= dt;
    p.x += p.slideX * TEAM.slide.speed * dt;
    p.z += p.slideZ * TEAM.slide.speed * dt;
    p.invuln = Math.max(p.invuln, 0.12);
    for (const e of sim.enemies)
      if (targetable(e) && !p.slid.has(e.id) && flat(e, p) < e.r + 1.1 && e.y < p.y + 2) {
        p.slid.add(e.id);
        sim.damage(e, TEAM.slide.damage, { kx: p.slideX * 16, kz: p.slideZ * 16 });
        if (!e.def.boss) e.stun = 1.2;
      }
  }
}

function special(sim, p) {
  const who = sim.cub, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  if (who === 0) for (let i = -3; i <= 3; i++) toss(sim, p, 0, p.yaw, i ? null : inSight(sim, p, p.yaw, 26, 0.3), { spread: i * 0.13, damage: TEAM.flurry });
  else if (who === 1)
    sim.balls.push({ id: sim.nextId++, who: 1, roll: true, hit: new Set(), x: p.x + s, y: p.y + 0.5, z: p.z + c, vx: s * TEAM.boulder.speed, vy: 0, vz: c * TEAM.boulder.speed, t: 0, r: 0.5, damage: TEAM.boulder.damage });
  else Object.assign(p, { slide: TEAM.slide.time, slideX: s, slideZ: c, slid: new Set() });
}

export function updateBalls(sim, dt) {
  const L = sim.level;
  for (const b of sim.balls) {
    b.t += dt;
    const len = Math.hypot(b.vx, b.vz);
    const { block } = rayHit(L, b.x, b.z, b.vx / len, b.vz / len, len * dt + b.r * 0.5);
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    if (b.roll) {
      // Bigger and bigger as it rolls.
      b.r = Math.min(TEAM.boulder.size, 0.5 + b.t * 1.3);
      b.y = landHeight(L, b.x, b.z) + b.r * 0.85;
      for (const e of sim.enemies)
        if (targetable(e) && !b.hit.has(e.id) && flat(e, b) < e.r + b.r && e.y < b.y + b.r) {
          b.hit.add(e.id);
          sim.damage(e, b.damage, { kx: (b.vx / len) * 15, kz: (b.vz / len) * 15 });
          if (!e.def.boss) e.stun = 1;
        }
      if (block) {
        sim.damageBlock(block, block.look === 'cage' ? 60 : 1e4, false);
        b.dead = block.look !== 'pine';
      }
      if (b.t > TEAM.boulder.time) b.dead = true;
      if (b.dead) sim.emit('ballHit', { x: b.x, y: b.y, z: b.z, r: b.r, big: true });
      continue;
    }
    b.vy -= TEAM.gravity * dt;
    b.y += b.vy * dt;
    const e = sim.enemies.find((o) => targetable(o) && flat(o, b) < o.r + b.r + 0.12 && Math.abs(o.y + o.def.center - b.y) < o.r + b.r + 0.35);
    if (e) sim.damage(e, b.damage, { kx: (b.vx / len) * 4, kz: (b.vz / len) * 4 });
    else if (block && b.y < block.h) sim.damageBlock(block, b.damage, false);
    if (e || (block && b.y < block.h) || b.y < landHeight(L, b.x, b.z) || b.t > 3) {
      b.dead = true;
      sim.emit('ballHit', { x: b.x, y: b.y, z: b.z, r: b.r, on: e?.id });
    }
  }
  sim.balls = sim.balls.filter((b) => !b.dead);
}

/** Trees on their way down. Whoever is under one when it lands is sorry; the cubs know to jump clear. */
export function updateFalls(sim, dt) {
  for (const f of sim.falls) {
    f.t += dt;
    if (f.t < TEAM.timber.time || f.done) continue;
    f.done = true;
    sim.emit('timber', { x: f.x + f.dx * f.h * 0.5, z: f.z + f.dz * f.h * 0.5, h: f.h, dx: f.dx, dz: f.dz });
    for (const e of [...sim.enemies]) {
      const k = clamp((e.x - f.x) * f.dx + (e.z - f.z) * f.dz, 0, f.h * 0.85);
      if (!e.hidden && Math.hypot(e.x - f.x - f.dx * k, e.z - f.z - f.dz * k) < e.r + 1.2) sim.damage(e, TEAM.timber.damage);
    }
  }
  sim.falls = sim.falls.filter((f) => !f.done);
}
export function fell(sim, tree, from) {
  const d = flat(tree, from) || 1;
  const f = { x: tree.x, z: tree.z, h: tree.h, dx: (tree.x - from.x) / d, dz: (tree.z - from.z) / d, t: 0 };
  sim.falls.push(f);
  sim.emit('fell', { id: tree.id, x: tree.x, y: landHeight(sim.level, tree.x, tree.z), z: tree.z, h: tree.h, dx: f.dx, dz: f.dz });
}

/** The two who come along: at his heels on the way, spread out and throwing when there's trouble. */
export function updateMates(sim, dt) {
  const p = sim.player, L = sim.level;
  if (Math.hypot(p.vx, p.vz) > 1.5) sim.heading = turnToward(sim.heading, Math.atan2(p.vx, p.vz), 3 * dt);
  const s = Math.sin(sim.heading), c = Math.cos(sim.heading);
  const cage = sim.encounter ? null : L.obstacles.find((o) => o.look === 'cage');
  sim.mates.forEach((m, i) => {
    const me = CREW[m.who];
    m.invuln = Math.max(0, m.invuln - dt);
    m.blastCd = Math.max(0, m.blastCd - dt);
    if (m.down > 0) {
      m.down -= dt;
      m.vx = m.vz = 0;
      if (m.down <= 0) {
        m.down = 0;
        m.hp = TEAM.wake;
        m.invuln = 2;
        sim.emit('wake', { who: m.who, x: m.x, y: m.y, z: m.z });
      }
      m.y = approach(m.y, landHeight(L, m.x, m.z), 10 * dt);
      return;
    }
    if (!sim.active) m.hp = Math.min(PLAYER.hp, m.hp + TEAM.rest * dt);
    // Lost sight of: he comes running out of the trees behind.
    if (flat(m, p) > 30) Object.assign(m, { x: clamp(p.x - s * 8 + c * m.side, -L.halfWidth, L.halfWidth), z: p.z - c * 8, vx: 0, vz: 0 });
    const foe = sim.enemies.filter((e) => targetable(e) && flat(e, m) < 17).sort((a, b) => flat(a, m) - flat(b, m))[0];
    let gx, gz;
    if (foe) {
      // Round it at throwing distance, each to a side, and never far from the one being played.
      const a = Math.atan2(m.x - foe.x, m.z - foe.z) + m.side * 0.35, r = foe.r + (foe.def.boss ? 8.5 : 6.5);
      [gx, gz] = [foe.x + Math.sin(a) * r, foe.z + Math.cos(a) * r];
      const far = Math.hypot(gx - p.x, gz - p.z);
      if (far > 9) [gx, gz] = [p.x + ((gx - p.x) / far) * 9, p.z + ((gz - p.z) / far) * 9];
    } else if (cage && flat(cage, p) < 14) [gx, gz] = [cage.x + m.side * 3, cage.z + 2.6];
    else [gx, gz] = [p.x - s * 0.9 + c * m.side * 1.9, p.z - c * 0.9 - s * m.side * 1.9];
    let dx = gx - m.x, dz = gz - m.z;
    const d = Math.hypot(dx, dz);
    const speed = d < 0.7 ? 0 : Math.min(me.speed * 1.18, d * 2.6);
    [dx, dz] = d > 0.01 ? [(dx / d) * speed, (dz / d) * speed] : [0, 0];
    // Out of each other's way, round the trees, and off the spot where something is about to come down or up.
    for (const o of [p, ...sim.mates]) {
      const od = flat(o, m);
      if (o !== m && od < 1.5 && od > 0.01) [dx, dz] = [dx + ((m.x - o.x) / od) * (1.5 - od) * 6, dz + ((m.z - o.z) / od) * (1.5 - od) * 6];
    }
    for (const o of L.obstacles) {
      const ox = m.x - o.x, oz = m.z - o.z, od = Math.hypot(ox, oz);
      if (od > o.r + 1.4 || od < 0.01 || dx * ox + dz * oz >= 0) continue;
      const way = Math.sign(dx * oz - dz * ox) || 1;
      [dx, dz] = [dx + (oz / od) * way * 4, dz - (ox / od) * way * 4];
    }
    for (const e of sim.enemies) {
      const at = e.state === 'mark' || e.state === 'burst' ? { x: e.sx, z: e.sz, r: 4 } : e.state === 'roll' ? { x: e.x, z: e.z, r: 5 } : null;
      const ed = at ? flat(at, m) : 9;
      if (at && ed < at.r) [dx, dz] = [((m.x - at.x) / (ed || 1)) * me.speed, ((m.z - at.z) / (ed || 1)) * me.speed];
    }
    m.vx = approach(m.vx, dx, 45 * dt);
    m.vz = approach(m.vz, dz, 45 * dt);
    m.x += m.vx * dt;
    m.z += m.vz * dt;
    pushOut(L, m, TEAM.radius);
    m.x = clamp(m.x, -L.halfWidth, L.halfWidth);
    const enc = sim.encounter;
    if (enc) m.z = Math.max(m.z, enc.gateZ + 1.6);
    // Up and over when he jumps, a moment after him.
    const floor = landHeight(L, m.x, m.z);
    if (m.grounded && !foe && !p.grounded && p.vy > 2 && flat(m, p) < 6 && sim.rng() < dt * 7) [m.vy, m.grounded] = [PLAYER.jump * 0.85, false];
    if (m.grounded) m.y = floor;
    else {
      m.vy -= PLAYER.gravity * dt;
      m.y += m.vy * dt;
      if (m.y <= floor) [m.y, m.vy, m.grounded] = [floor, 0, true];
    }
    const aimAt = foe ?? (cage && flat(cage, m) < 6 ? cage : null);
    const v = Math.hypot(m.vx, m.vz);
    if (aimAt) m.yaw = turnToward(m.yaw, Math.atan2(aimAt.x - m.x, aimAt.z - m.z), 10 * dt);
    else if (v > 0.8) m.yaw = turnToward(m.yaw, Math.atan2(m.vx, m.vz), 9 * dt);
    m.cd -= dt;
    if (aimAt && m.cd <= 0) {
      m.cd = me.ball.gap * TEAM.mateGap * (0.8 + sim.rng() * 0.5);
      if (foe) toss(sim, m, m.who, m.yaw, foe, { damage: me.ball.damage * TEAM.mateDamage });
      else sim.damageBlock(cage, 14, false);
      sim.emit('toss', { who: m.who, x: m.x, y: m.y + me.tall, z: m.z, mate: true, swipe: !foe });
    }
  });
}
