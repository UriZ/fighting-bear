import { approach, clamp, lerp, turnToward, wrapAngle } from './math.js';
import { courseX, laneHalf, seaHeight } from './sea.js';
import { CHASE, WHALE } from './tuning.js';

const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const yawTo = (e, p) => Math.atan2(p.x - e.x, p.z - e.z);

/** Distance from a point to an animal: long ones are a line along their backs, not a dot. */
export function bodyDist(e, x, z) {
  const h = e.def.half ?? 0;
  const sx = Math.sin(e.yaw), cz = Math.cos(e.yaw);
  const k = clamp((x - e.x) * sx + (z - e.z) * cz, -h, h);
  return Math.hypot(x - e.x - sx * k, z - e.z - cz * k);
}

// ── Sharks and raider orcas chasing the jet ski ───────────────────────────
/** They race alongside, then leap right across his bow or open fire. */
export function updateChaser(sim, e, dt) {
  const p = sim.player, d = e.def, L = sim.level;
  if (e.z > p.z + 18) return void (e.hp = 0); // left behind
  const px = e.x, pz = e.z;
  const sea = seaHeight(L, e.x, e.z);
  e.stun = Math.max(0, e.stun - dt);
  if (e.state === 'leap') {
    const t = Math.min(1, e.t / CHASE.leapTime);
    e.x = lerp(e.sx, e.ex, t);
    e.z = lerp(e.sz, e.ez, t);
    e.y = sea - 0.9 + 4 * CHASE.peak * t * (1 - t);
    e.pitch = 0.75 * (1 - 2 * t);
    if (!e.hit && Math.hypot(p.x - e.x, p.z - e.z) < e.r + 0.7 && Math.abs(e.y - p.y - 1) < 1.8) {
      e.hit = true;
      if (sim.hurtPlayer(d.damage, e)) p.vz *= 0.75;
    }
    if (t >= 1) {
      sim.emit('splash', { x: e.x, z: e.z, size: 1 });
      enter(e, 'circle');
      e.side *= -1;
      e.wait = 1.4 + sim.rng() * 1.6;
    }
    return;
  }
  // Hold a place beside and a little ahead of him.
  const lead = e.lead * (e.state === 'circle' ? 1 : 0.6), gap = e.gap + 2;
  const gx = clamp(p.x + e.side * gap, courseX(L, e.z) - laneHalf(L, e.z), courseX(L, e.z) + laneHalf(L, e.z));
  const pace = e.stun > 0 ? p.vz * 0.6 : p.vz + clamp((p.z - lead - e.z) * 1.4, -CHASE.sprint, CHASE.sprint);
  e.vz = approach(e.vz ?? p.vz, pace, 45 * dt);
  e.x += (clamp((gx - e.x) * 2.2, -11, 11) + e.kx) * dt;
  e.z += (e.vz + e.kz) * dt;
  for (const b of L.obstacles)
    if (b.kind === 'berg' && Math.hypot(b.x - e.x, b.z - e.z) < b.r + e.r) e.x += Math.sign(e.x - b.x || 1) * 16 * dt;
  e.y = approach(e.y, sea - 0.45, 7 * dt);
  e.pitch *= Math.exp(-8 * dt);
  const vx = (e.x - px) / dt, vz = (e.z - pz) / dt;
  e.speed = Math.hypot(vx, vz);
  e.yaw = turnToward(e.yaw, e.state === 'aim' ? yawTo(e, p) : Math.atan2(vx, vz), 6 * dt);
  if (e.stun > 0) return void enter(e, 'circle');

  if (e.state === 'windup') {
    if (e.t < CHASE.windup) return;
    // Aimed at where he will be if he doesn't turn, jump, brake or dash.
    const T = CHASE.leapTime, tx = p.x + p.vx * T * 0.5, tz = p.z + p.vz * T * 0.5;
    Object.assign(e, { sx: e.x, sz: e.z, ex: 2 * tx - e.x, ez: 2 * tz - e.z, hit: false });
    e.yaw = Math.atan2(e.ex - e.x, e.ez - e.z);
    enter(e, 'leap');
    sim.emit('splash', { x: e.x, z: e.z, size: 1 });
  } else if (e.state === 'aim') {
    if (e.shots >= d.shots) {
      enter(e, 'circle');
      e.wait = 1.6 + sim.rng() * 1.6;
    } else if (e.t > d.aim + e.shots * d.shotGap) {
      e.shots++;
      sim.shoot(e);
    }
  } else if (e.t > e.wait && Math.hypot(e.x - p.x, e.z - p.z) < 16 && !sim.enemies.some((o) => o !== e && !(o.frozen > 0) && ['windup', 'leap', 'aim'].includes(o.state))) {
    const shoot = d.shots && e.attacks++ % 2 === 0;
    e.shots = 0;
    enter(e, shoot ? 'aim' : 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

// ── Leviathan ─────────────────────────────────────────────────────────────
const CYCLE = ['spout', 'dive', 'windup', 'dive'];
function cruise(e, tx, tz, speed, turn, dt) {
  e.yaw = turnToward(e.yaw, Math.atan2(tx - e.x, tz - e.z), turn * dt);
  e.x += Math.sin(e.yaw) * speed * dt;
  e.z += Math.cos(e.yaw) * speed * dt;
  e.speed = speed;
}
/** Ice in the way of something that size doesn't last. */
function smash(sim, e, reach) {
  for (const o of [...sim.level.obstacles]) if (bodyDist(e, o.x, o.z) < o.r + reach) sim.damageBlock(o, 1e4);
}

export function updateWhale(sim, e, dt) {
  const p = sim.player, d = e.def;
  const a = sim.encounter?.arena ?? { x: e.x, z: e.z, r: 44 };
  const sea = seaHeight(sim.level, e.x, e.z);
  const angry = e.hp < e.maxHp * 0.5;
  const pace = angry ? 0.75 : 1;
  if (angry && !e.summoned) {
    e.summoned = true;
    sim.emit('enrage', { id: e.id, title: 'He called for help', text: 'Two orcas are coming' });
    for (const s of [-1, 1]) sim.spawn({ type: 'raider', x: a.x + s * (a.r - 8), z: a.z - 6 });
  }
  // The ring of water running out from where he fell. A jump clears it, or ducking under it.
  if (e.wave) {
    e.wave += WHALE.waveSpeed * dt;
    const D = Math.hypot(p.x - e.wx, p.z - e.wz);
    if (!e.waveHit && Math.abs(D - e.wave) < 1.1 && p.y - seaHeight(sim.level, p.x, p.z) < 0.8 && !p.under) {
      e.waveHit = true;
      sim.hurtPlayer(WHALE.waveDamage, { x: e.wx, z: e.wz });
    }
    if (e.wave > WHALE.waveReach) e.wave = 0;
  }

  switch (e.state) {
    case 'circle': {
      const b = Math.atan2(e.x - a.x, e.z - a.z) + e.side * 0.5;
      cruise(e, a.x + Math.sin(b) * WHALE.orbit, a.z + Math.cos(b) * WHALE.orbit, d.speed, 1.1, dt);
      e.y = approach(e.y, sea - 0.9, 5 * dt);
      e.pitch *= Math.exp(-4 * dt);
      if (e.t < WHALE.rest * pace) break;
      const next = CYCLE[e.attacks++ % CYCLE.length];
      e.hit = false;
      e.shots = 0;
      enter(e, next);
      if (next === 'dive') sim.emit('splash', { x: e.x, z: e.z, size: 2.4 });
      else sim.emit('windup', { id: e.id, kind: 'whale' });
      break;
    }
    case 'spout':
      // A deep breath, then ice rains down round the bear.
      e.yaw = turnToward(e.yaw, yawTo(e, p), 0.8 * dt);
      e.speed = 0;
      e.y = approach(e.y, sea - 0.3, 3 * dt);
      if (e.t > WHALE.inhale + e.shots * 0.2) {
        if (!e.shots) sim.emit('spout', { id: e.id, x: e.x + Math.sin(e.yaw) * d.half * 0.8, y: e.y + 3, z: e.z + Math.cos(e.yaw) * d.half * 0.8 });
        if (e.shots >= (angry ? 8 : 5)) {
          enter(e, 'circle');
          break;
        }
        const near = e.shots % 2 ? 6 : 1.5, r = sim.rng() * 6.28;
        sim.dropIce(p.x + p.vx * WHALE.bombTime * 0.8 + Math.sin(r) * near, p.z + p.vz * WHALE.bombTime * 0.8 + Math.cos(r) * near);
        e.shots++;
      }
      break;
    case 'dive':
      cruise(e, e.x + Math.sin(e.yaw) * 9, e.z + Math.cos(e.yaw) * 9, 5, 1, dt);
      e.y = approach(e.y, -10, 7 * dt);
      e.pitch = approach(e.pitch, -0.8, 1.6 * dt);
      if (e.t > 1.1) enter(e, 'mark');
      break;
    case 'mark': {
      // His shadow follows the bear, then settles. That is the moment to get away.
      e.speed = 0;
      e.y = -10;
      const T = WHALE.stalk * pace;
      if (!e.fixed) {
        let mx = p.x + p.vx * 0.5 - a.x, mz = p.z + p.vz * 0.5 - a.z;
        const m = Math.hypot(mx, mz), max = a.r - 9;
        if (m > max) [mx, mz] = [(mx * max) / m, (mz * max) / m];
        e.x = a.x + mx;
        e.z = a.z + mz;
        if (e.t > T) {
          e.fixed = true;
          sim.emit('mark', { x: e.x, y: sea, z: e.z, r: WHALE.burstRadius, time: WHALE.warn * pace });
        }
      } else if (e.t > T + WHALE.warn * pace) {
        // Out he comes, falling towards the middle of the arena.
        e.yaw = Math.atan2(a.x - e.x + 0.01, a.z - e.z);
        Object.assign(e, { fixed: false, sx: e.x, sz: e.z, ex: e.x + Math.sin(e.yaw) * 11, ez: e.z + Math.cos(e.yaw) * 11, hit: false });
        enter(e, 'leap');
        sim.emit('splash', { x: e.x, z: e.z, size: 4 });
        sim.emit('breach', { id: e.id, x: e.x, z: e.z });
        smash(sim, e, 1);
      }
      break;
    }
    case 'leap': {
      const t = Math.min(1, e.t / WHALE.leapTime);
      e.x = lerp(e.sx, e.ex, t);
      e.z = lerp(e.sz, e.ez, t);
      e.y = lerp(-9, -0.4, t) + 4 * 13 * t * (1 - t);
      e.pitch = t < 0.55 ? 1.35 - t * 1.1 : lerp(0.745, -0.12, (t - 0.55) / 0.45);
      e.speed = 0;
      if (!e.hit && t < 0.4 && Math.hypot(p.x - e.sx, p.z - e.sz) < WHALE.burstRadius - 0.8) {
        e.hit = true;
        sim.hurtPlayer(WHALE.burstDamage, { x: e.sx, z: e.sz });
      }
      if (t < 1) break;
      sim.emit('slam', { x: e.x, y: sea, z: e.z, r: 8, sea: true });
      if (bodyDist(e, p.x, p.z) < d.r + 1.6) sim.hurtPlayer(WHALE.burstDamage, e);
      smash(sim, e, 2);
      Object.assign(e, { wave: 3, waveHit: false, wx: e.x, wz: e.z });
      enter(e, 'tired');
      break;
    }
    case 'tired':
      e.speed = 0;
      e.pitch *= Math.exp(-4 * dt);
      e.y = approach(e.y, sea - 0.5, 4 * dt);
      if (e.t > WHALE.tired * pace) enter(e, 'circle');
      break;
    case 'windup':
      e.yaw = turnToward(e.yaw, yawTo(e, p), 2.6 * dt);
      e.y = approach(e.y, sea - 0.5, 3 * dt);
      e.speed = 0;
      if (e.t > d.windup) {
        enter(e, 'ram');
        sim.emit('dart', { id: e.id, x: e.x, y: sea, z: e.z, big: true });
      }
      break;
    case 'ram':
      cruise(e, p.x, p.z, d.ram, 0.65, dt);
      e.y = sea - 0.5;
      smash(sim, e, 1.2);
      if (!e.hit && bodyDist(e, p.x, p.z) < d.r + p.radius && p.y < e.y + 3) {
        e.hit = true;
        sim.hurtPlayer(d.damage, e);
      }
      if (e.t > d.ramTime || Math.hypot(e.x - a.x, e.z - a.z) > a.r + 2) enter(e, 'circle');
      break;
  }
  e.yaw = wrapAngle(e.yaw);
}
