import { approach, clamp, lerp, turnToward } from './math.js';
import { caveHalf } from './cave.js';
import { HANG, SABRE } from './tuning.js';
import { halfAt, pushOut, surfaceAt } from './world.js';

const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const distTo = (e, p) => Math.hypot(p.x - e.x, p.z - e.z);
const yawTo = (e, p) => Math.atan2(p.x - e.x, p.z - e.z);
const floor = (sim, e) => surfaceAt(sim.level, e.x, e.z).height;

/** @returns 'wall' or a block if he ran into something */
function move(sim, e, vx, vz, dt) {
  const L = sim.level;
  e.x += vx * dt;
  e.z += vz * dt;
  let hit = null;
  const half = halfAt(L, e.z) - e.r * 0.5;
  if (Math.abs(e.x) > half) {
    e.x = Math.sign(e.x) * half;
    hit = 'wall';
  }
  // Nobody leaves the hall they were met in.
  const enc = sim.encounter;
  if (sim.active && (e.z < enc.gateZ + 2 || e.z > enc.backZ + 4)) {
    e.z = clamp(e.z, enc.gateZ + 2, enc.backZ + 4);
    hit ??= 'gate';
  }
  hit = L.obstacles.find((o) => Math.hypot(o.x - e.x, o.z - e.z) < o.r + e.r) ?? hit;
  pushOut(L, e, e.r);
  e.speed = Math.hypot(vx, vz);
  return hit;
}

// ── Seals ─────────────────────────────────────────────────────────────────
const MAX_ATTACKERS = 3;
const busy = (sim) => sim.enemies.filter((o) => !(o.frozen > 0) && ['windup', 'slide', 'spit', 'rear'].includes(o.state)).length;

/**
 * All three kinds. Leopard seals toboggan at him and bounce off the walls, hooded seals blow up their red
 * noses and spit ice, and the bull throws himself down so hard that the roof comes in.
 */
export function updateSeal(sim, e, dt) {
  const p = sim.player, d = e.def, dist = distTo(e, p), to = yawTo(e, p);
  const spitter = e.type === 'hooded';
  let hop = 0;
  if (e.stun > 0) {
    e.stun -= dt;
    if (e.state !== 'chase') enter(e, 'chase');
    move(sim, e, e.kx, e.kz, dt);
    e.speed = 0;
  } else if (e.state === 'chase') {
    e.yaw = turnToward(e.yaw, to, 4.5 * dt);
    const ring = spitter ? 11 : e.type === 'bull' ? 5 : 7.5;
    const inward = clamp((dist - ring) / 3, -1, 1), across = e.side * (1 - Math.abs(inward)) * 0.8;
    let dx = Math.sin(to) * inward + Math.cos(to) * across, dz = Math.cos(to) * inward - Math.sin(to) * across;
    for (const o of sim.enemies) {
      const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz), gap = e.r + o.r + 1;
      if (o !== e && od > 0.01 && od < gap) {
        dx += (ox / od) * (gap - od) * 0.6;
        dz += (oz / od) * (gap - od) * 0.6;
      }
    }
    if (move(sim, e, dx * d.speed + e.kx, dz * d.speed + e.kz, dt)) e.side *= e.t % 1 < dt * 1.5 ? -1 : 1;
    // Galumphing.
    hop = Math.abs(Math.sin(e.t * 7 + e.id)) * 0.18 * Math.min(1, e.speed / 3);
    if (e.t > e.wait && dist < (spitter ? 17 : 12) && busy(sim) < MAX_ATTACKERS) {
      e.shots = 0;
      enter(e, e.type === 'bull' && e.attacks++ % 2 === 0 ? 'rear' : 'windup');
      sim.emit('windup', { id: e.id, kind: e.type });
      if (e.state === 'rear') sim.emit('mark', { x: e.x, y: floor(sim, e), z: e.z, r: d.slamRadius, time: d.windup });
    }
  } else if (e.state === 'windup') {
    e.speed = 0;
    e.yaw = turnToward(e.yaw, to, (spitter ? 6 : 5) * dt);
    if (e.t > d.windup) {
      e.hit = false;
      enter(e, spitter ? 'spit' : 'slide');
      if (!spitter) sim.emit('lunge', { id: e.id, x: e.x, z: e.z });
    }
  } else if (e.state === 'spit') {
    e.yaw = turnToward(e.yaw, to, 4 * dt);
    if (e.t > e.shots * d.shotGap) {
      e.shots++;
      if (d.raygun) sim.shoot(e);
      else sim.lob(e);
    }
    if (e.shots >= d.shots) enter(e, 'recover');
  } else if (e.state === 'slide') {
    const v = d.slide * (1 - 0.45 * (e.t / d.slideTime));
    const hit = move(sim, e, Math.sin(e.yaw) * v, Math.cos(e.yaw) * v, dt);
    if (!e.hit && dist < e.r + p.radius + 0.3 && p.y - e.y < 1.2) {
      e.hit = true;
      sim.hurtPlayer(d.damage, e);
    }
    if (hit === 'wall') e.yaw = -e.yaw; // off the wall like a puck
    else if (hit === 'gate') e.yaw = Math.PI - e.yaw;
    else if (hit) {
      // Head first into solid ice. It hurts him more than the ice.
      sim.damageBlock(hit, e.type === 'bull' ? 1e4 : 45);
      sim.damage(e, 14);
      if (e.hp > 0) enter(e, 'recover');
    }
    if (e.state === 'slide' && e.t > d.slideTime) enter(e, 'recover');
  } else if (e.state === 'rear') {
    e.speed = 0;
    e.yaw = turnToward(e.yaw, to, 2 * dt);
    if (e.t > d.windup) {
      sim.emit('slam', { x: e.x, y: floor(sim, e), z: e.z, r: d.slamRadius });
      if (dist < d.slamRadius && p.y - floor(sim, p) < 0.7) sim.hurtPlayer(d.damage, e);
      for (let i = 0; i < 3; i++) sim.dropIce(p.x + (sim.rng() - 0.5) * 9, p.z + (sim.rng() - 0.5) * 9);
      enter(e, 'recover');
    }
  } else {
    move(sim, e, e.kx, e.kz, dt);
    e.speed = 0;
    if (e.t > d.recover) {
      enter(e, 'chase');
      e.wait = 0.5 + sim.rng() * 1.2;
      e.side = sim.rng() < 0.5 ? -1 : 1;
    }
  }
  e.y = floor(sim, e) + hop;
}

// ── The sabre-tooth ───────────────────────────────────────────────────────
const CYCLE = ['windup', 'climb', 'windup', 'roar'];
const FURY = ['ghost', 'climb', 'windup', 'roar', 'windup'];

function land(sim, e, radius, damage) {
  const p = sim.player;
  sim.emit('slam', { x: e.x, y: floor(sim, e), z: e.z, r: radius, paws: true });
  if (!e.hit && distTo(e, p) < radius && p.y - floor(sim, p) < 1) sim.hurtPlayer(damage, e);
  for (const o of [...sim.level.obstacles]) if (Math.hypot(o.x - e.x, o.z - e.z) < o.r + radius * 0.6) sim.damageBlock(o, 1e4);
}
/** Along an arc to `ex`, `ez`. @returns true when he arrives */
function arc(e, time, peak, y1) {
  const t = Math.min(1, e.t / time);
  e.x = lerp(e.sx, e.ex, t);
  e.z = lerp(e.sz, e.ez, t);
  e.y = lerp(e.sy, y1, t) + 4 * peak * t * (1 - t);
  e.pitch = (t < 0.5 ? 0.5 : -0.5) * Math.sin(t * Math.PI);
  return t >= 1;
}
const jumpTo = (e, x, z) => Object.assign(e, { sx: e.x, sy: e.y, sz: e.z, ex: x, ez: z, yaw: Math.atan2(x - e.x, z - e.z), hit: false });

export function updateSabre(sim, e, dt) {
  const p = sim.player, d = e.def, a = sim.encounter?.arena ?? { x: e.x, z: e.z, r: 19 };
  const dist = distTo(e, p), to = yawTo(e, p), angry = e.hp < e.maxHp * 0.5, pace = angry ? 0.78 : 1;
  if (angry && !e.summoned) {
    e.summoned = true;
    e.attacks = 0;
    sim.emit('enrage', { id: e.id, title: 'He fades into the snow', text: sim.shades ? 'Your infrared shades can see him' : 'Watch for his eyes' });
    for (const s of [-1, 1]) sim.spawn({ type: 'seal', x: a.x + s * 12, z: a.z - 10 });
  }
  if (e.state !== 'ghost' && e.state !== 'windup') e.ghost = Math.max(0, (e.ghost ?? 0) - dt * 4);

  switch (e.state) {
    case 'circle':
    case 'ghost': {
      // Stalking: low, sideways, never taking his eyes off him.
      const ring = e.state === 'ghost' ? 7 : SABRE.ring;
      const b = Math.atan2(e.x - p.x, e.z - p.z) + e.side * 0.55;
      const gx = p.x + Math.sin(b) * ring, gz = p.z + Math.cos(b) * ring;
      const go = Math.atan2(gx - e.x, gz - e.z), v = d.speed * (e.state === 'ghost' ? 1.15 : 0.75) * Math.min(1, e.t * 2);
      if (move(sim, e, Math.sin(go) * v, Math.cos(go) * v, dt) && e.t > 0.4 && !(e.turned > e.t - 0.6)) {
        e.side *= -1;
        e.turned = e.t;
      }
      e.yaw = turnToward(e.yaw, go, 7 * dt);
      e.y = approach(e.y, floor(sim, e), 12 * dt);
      e.pitch *= Math.exp(-8 * dt);
      if (e.state === 'ghost') {
        e.ghost = Math.min(1, (e.ghost ?? 0) + dt * 2);
        if (e.t > SABRE.ghost) {
          enter(e, 'windup');
          sim.emit('windup', { id: e.id, kind: 'sabre' });
        }
        break;
      }
      if (dist < SABRE.slashReach && e.t > 0.5) {
        enter(e, 'slash');
        e.hit = false;
        sim.emit('windup', { id: e.id, kind: 'sabre', quick: true });
      } else if (e.t > SABRE.rest * pace) {
        const list = angry ? FURY : CYCLE;
        const next = list[e.attacks++ % list.length];
        e.turned = -1;
        enter(e, next);
        if (next === 'climb') {
          // The nearest wall, ahead of the bear while there is room: a leap nobody could see coming is not fair.
          const s = Math.sign(e.x) || 1;
          jumpTo(e, s * (caveHalf(sim.level, e.z) + 0.6), clamp(Math.min(e.z, p.z - 5), a.z - 14, a.z + 12));
          sim.emit('lunge', { id: e.id, x: e.x, z: e.z });
        } else if (next === 'roar') sim.emit('sabreRoar', { id: e.id, x: e.x, y: e.y, z: e.z });
        else if (next === 'ghost') sim.emit('vanish', { id: e.id, x: e.x, y: e.y, z: e.z });
        else sim.emit('windup', { id: e.id, kind: 'sabre' });
      }
      break;
    }
    case 'slash':
      e.speed = 0;
      if (e.t < SABRE.slash * 0.7) e.yaw = turnToward(e.yaw, to, 9 * dt);
      if (!e.hit && e.t > SABRE.slash) {
        e.hit = true;
        sim.emit('swipe', { id: e.id, x: e.x, y: e.y, z: e.z, yaw: e.yaw });
        const off = Math.abs(Math.atan2(Math.sin(to - e.yaw), Math.cos(to - e.yaw)));
        if (dist < SABRE.slashReach + 0.3 && off < 1.2 && p.y - e.y < 1.6) sim.hurtPlayer(SABRE.slashDamage, e);
      }
      if (e.t > SABRE.slash + 0.5) enter(e, 'circle');
      break;
    case 'windup':
      e.speed = 0;
      e.y = floor(sim, e);
      e.yaw = turnToward(e.yaw, to, 9 * dt);
      if (e.t > d.windup * pace) {
        // At where the bear is heading, not where he is. Turning back, jumping or dashing beats it.
        const T = SABRE.leapTime, r = Math.min(a.r, 15);
        let x = p.x + p.vx * T * 0.6, z = p.z + p.vz * T * 0.6;
        const D = Math.hypot(x - e.x, z - e.z);
        if (D > r) [x, z] = [e.x + ((x - e.x) * r) / D, e.z + ((z - e.z) * r) / D];
        jumpTo(e, clamp(x, -caveHalf(sim.level, z) + 1, caveHalf(sim.level, z) - 1), z);
        enter(e, 'leap');
        sim.emit('lunge', { id: e.id, x: e.sx, z: e.sz });
      }
      break;
    case 'leap':
      e.speed = 14;
      if (arc(e, SABRE.leapTime, SABRE.peak, surfaceAt(sim.level, e.ex, e.ez).height)) {
        land(sim, e, SABRE.pounceRadius, d.damage);
        enter(e, 'recover');
      }
      break;
    case 'climb':
      e.speed = 10;
      if (arc(e, SABRE.climbTime, 1.5, SABRE.ledge)) {
        enter(e, 'perch');
        e.ex = p.x;
        e.ez = p.z;
        sim.emit('sabreRoar', { id: e.id, x: e.x, y: e.y, z: e.z, soft: true });
      }
      break;
    case 'perch': {
      e.speed = 0;
      e.pitch *= Math.exp(-8 * dt);
      const T = SABRE.perch * pace;
      // The mark follows the bear, then settles.
      if (!e.fixed) {
        e.yaw = turnToward(e.yaw, to, 8 * dt);
        e.ex = p.x;
        e.ez = p.z;
        if (e.t > T * 0.45) {
          e.fixed = true;
          sim.emit('mark', { x: e.ex, y: surfaceAt(sim.level, e.ex, e.ez).height, z: e.ez, r: SABRE.dropRadius, time: T * 0.55 + SABRE.dropTime });
        }
      } else if (e.t > T) {
        jumpTo(e, e.ex, e.ez);
        e.fixed = false;
        enter(e, 'drop');
        sim.emit('lunge', { id: e.id, x: e.sx, z: e.sz });
      }
      break;
    }
    case 'drop':
      e.speed = 14;
      if (arc(e, SABRE.dropTime, 2, surfaceAt(sim.level, e.ex, e.ez).height)) {
        land(sim, e, SABRE.dropRadius, SABRE.dropDamage);
        // His sabres are stuck fast in the ice. This is the moment.
        enter(e, 'tired');
        sim.emit('stuck', { id: e.id, x: e.x, y: e.y, z: e.z });
      }
      break;
    case 'roar':
      e.speed = 0;
      e.yaw = turnToward(e.yaw, to, 4 * dt);
      if (e.shots === undefined) e.shots = 0;
      if (e.t > 0.35 + e.shots * 0.16 && e.shots < SABRE.drops + (angry ? 3 : 0)) {
        const near = e.shots % 2 ? 5 : 1.2, r = sim.rng() * 6.28;
        sim.dropIce(p.x + p.vx * 0.8 + Math.sin(r) * near, p.z + p.vz * 0.8 + Math.cos(r) * near);
        e.shots++;
      }
      if (e.t > SABRE.roar + 0.9) {
        e.shots = 0;
        enter(e, 'circle');
      }
      break;
    case 'tired':
    case 'recover':
      e.speed = 0;
      e.y = approach(e.y, floor(sim, e), 12 * dt);
      e.pitch *= Math.exp(-10 * dt);
      if (e.t > (e.state === 'tired' ? SABRE.stuck : SABRE.recover) * pace) enter(e, 'circle');
      break;
  }
}

// ── Hanging icicles ───────────────────────────────────────────────────────
/** The bear's roar shakes them loose. */
export function shakeIcicles(sim, x, z) {
  for (const o of sim.level.icicles) if (!o.gone && !o.fall && Math.hypot(o.x - x, o.z - z) < HANG.shake) o.fall = 1e-6 + sim.rng() * 0.2;
}
export function updateIcicles(sim, dt) {
  for (const o of sim.level.icicles) {
    if (o.gone) {
      o.gone = Math.max(0, o.gone - dt);
      continue;
    }
    if (!o.fall) continue;
    o.fall += dt;
    if (o.fall < HANG.fall + 0.2) continue;
    o.fall = 0;
    o.gone = HANG.regrow;
    sim.emit('iceFall', { x: o.x, y: surfaceAt(sim.level, o.x, o.z).height, z: o.z });
    for (const e of [...sim.enemies]) if (Math.hypot(e.x - o.x, e.z - o.z) < HANG.radius + e.r && e.y < 4) sim.damage(e, e.def.boss ? HANG.bossDamage : HANG.damage);
  }
}
