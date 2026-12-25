import { approach, clamp, turnToward } from './math.js';
import { courseX, slopeHeight } from './slope.js';
import { RUNNER } from './tuning.js';

const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const dist = (e, p) => Math.hypot(p.x - e.x, p.z - e.z);

/** Keep to the course, stand on the snow, and tip with it. */
function settle(sim, e, dt, hop = 0) {
  const L = sim.level;
  const mid = courseX(L, e.z);
  e.x = clamp(e.x, mid - L.halfWidth, mid + L.halfWidth);
  e.y = slopeHeight(L, e.x, e.z) + hop;
  const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
  const rise = slopeHeight(L, e.x + s, e.z + c) - slopeHeight(L, e.x - s, e.z - c);
  e.pitch += (clamp(Math.atan2(-rise, 2), -0.8, 0.8) - e.pitch) * (1 - Math.exp(-10 * dt));
}
const reaches = (e, p, extra) => dist(e, p) < e.r + p.radius + extra && Math.abs(p.y - e.y) < 1.7;

/** Penguins toboggan alongside the bear, then jump at him or throw snowballs. */
export function updatePenguin(sim, e, dt) {
  const p = sim.player, d = e.def;
  if (p.riding && e.z > p.z + 16) return void (e.hp = 0); // left behind
  let hop = 0;
  const px = e.x, pz = e.z;
  if (e.stun > 0) {
    e.stun -= dt;
    if (e.state !== 'dizzy') enter(e, 'dizzy');
    e.vz = approach(e.vz ?? 0, p.riding ? p.vz * 0.6 : 0, 20 * dt);
    e.z += e.vz * dt;
    if (e.stun <= 0) enter(e, 'slide');
  } else if (e.state === 'hop') {
    const k = Math.min(1, e.t / d.hopTime);
    e.x += (p.x - e.x) * Math.min(1, 5 * dt);
    e.z += (p.riding ? p.vz * dt : 0) + (p.z - e.z) * Math.min(1, 5 * dt);
    hop = Math.sin(k * Math.PI) * 1.5;
    if (!e.hit && reaches(e, p, 0.2)) {
      e.hit = true;
      sim.hurtPlayer(d.damage, e);
    }
    if (k >= 1) {
      enter(e, 'slide');
      e.wait = 1.8 + sim.rng() * 2;
    }
  } else {
    // Hold a place beside and a little ahead of the rider; on foot, circle him.
    const a = sim.time * 0.8 * e.side + e.id;
    const gx = p.riding ? p.x + e.side * e.gap : p.x + Math.cos(a) * 7;
    const gz = p.riding ? p.z - e.lead : p.z + Math.sin(a) * 7;
    const vz = (p.riding ? p.vz : 0) + clamp((gz - e.z) * 1.3, -d.speed, d.speed);
    e.vz = approach(e.vz ?? p.vz, vz, 40 * dt);
    e.x += clamp((gx - e.x) * 2, -d.speed, d.speed) * dt + e.kx * dt;
    e.z += e.vz * dt + e.kz * dt;
    if (e.state === 'throw') {
      if (!e.hit && e.t > 0.45) {
        e.hit = true;
        sim.lob(e);
      }
      if (e.t > 0.9) {
        enter(e, 'slide');
        e.wait = 1.6 + sim.rng() * 2;
      }
    } else if (e.t > e.wait && dist(e, p) < 12) {
      const near = dist(e, p) < 7.5;
      const busy = sim.enemies.some((o) => o !== e && o.type === 'penguin' && !(o.frozen > 0) && (o.state === 'hop' || o.state === 'throw'));
      if (!busy) {
        e.hit = false;
        enter(e, near && sim.rng() < 0.65 ? 'hop' : 'throw');
        if (e.state === 'hop') sim.emit('lunge', { id: e.id, x: e.x, z: e.z });
      }
    }
  }
  const vx = (e.x - px) / dt, vz = (e.z - pz) / dt;
  e.speed = Math.hypot(vx, vz);
  const face = e.state === 'throw' || e.state === 'hop' ? Math.atan2(p.x - e.x, p.z - e.z) : e.speed > 1 ? Math.atan2(vx, vz) : e.yaw;
  e.yaw = turnToward(e.yaw, face, 9 * dt);
  settle(sim, e, dt, hop);
}

/** On all fours at full stretch, a wolf leaps the cracks: how high over the snow he is there. */
function bound(L, z) {
  for (const c of L.crevasses ?? []) {
    const k = (c.z + 4 - z) / (c.w + 8);
    if (k > 0 && k < 1) return Math.sin(k * Math.PI) * 2.4;
  }
  return 0;
}
/** Wolves racing down the mountain beside him: level with his shoulder, a crouch, then a leap right across him. */
export function updateRunner(sim, e, dt) {
  const p = sim.player, d = e.def, L = sim.level;
  if (e.z > p.z + 18) return void (e.hp = 0); // the snow has him
  const px = e.x, pz = e.z;
  let hop = bound(L, e.z);
  e.vz ??= p.vz;
  if (e.state === 'lunge') {
    const k = Math.min(1, e.t / RUNNER.leapTime);
    e.x = e.sx + (e.ex - e.sx) * k;
    e.z += e.vz * dt;
    hop = Math.max(hop, Math.sin(k * Math.PI) * 0.9);
    // A jump at the right moment takes him clean over the wolf.
    if (!e.hit && reaches(e, p, 0) && p.y - e.y < 0.6) {
      e.hit = true;
      if (sim.hurtPlayer(d.damage, e)) p.vz *= 0.85;
    }
    if (k >= 1) {
      enter(e, 'recover');
      e.side = Math.sign(e.x - p.x) || 1;
      e.wait = 1.4 + sim.rng() * 1.6;
      e.attacks++;
    }
  } else {
    e.stun = Math.max(0, e.stun - dt);
    // After a few leaps he is spent, and drops back.
    const spent = e.attacks >= RUNNER.leaps;
    const lead = spent ? -40 : e.state === 'windup' ? 0.6 : e.lead, gap = 3.2 + e.gap * 0.4;
    const pace = e.stun > 0 ? p.vz * 0.55 : p.vz + clamp((p.z - lead - e.z) * 1.6, -RUNNER.sprint, RUNNER.sprint);
    e.vz = approach(e.vz, pace, 45 * dt);
    const mid = courseX(L, e.z), half = L.halfWidth - 1;
    // No room on that side? Then on the other.
    if (Math.abs(p.x + e.side * gap - mid) > half) e.side *= -1;
    e.x += (clamp((p.x + e.side * gap - e.x) * 3, -12, 12) + e.kx) * dt;
    e.z += (e.vz + e.kz) * dt;
    for (const o of sim.enemies) {
      const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz);
      if (o === e || od > 2.6) continue;
      e.x += ((od > 0.01 ? ox / od : e.side) * (2.6 - od) * 4) * dt;
      e.z += ((od > 0.01 ? oz / od : 0) * (2.6 - od) * 4) * dt;
    }
    for (const o of L.obstacles) if (Math.hypot(o.x - e.x, o.z - e.z) < o.r + e.r + 1) e.x += Math.sign(e.x - o.x || 1) * 14 * dt;
    if (e.stun > 0) {
      if (e.state !== 'recover') enter(e, 'recover');
    } else if (e.state === 'windup') {
      if (e.t > d.windup) {
        // Where he will be if he rides straight on. He has the crouch and half the leap to jump or swerve.
        const tx = p.x + p.vx * RUNNER.leapTime * 0.5;
        Object.assign(e, { sx: e.x, ex: tx * 2 - e.x, hit: false, vz: p.vz + (p.z - e.z) / (RUNNER.leapTime * 0.5) });
        enter(e, 'lunge');
        sim.emit('lunge', { id: e.id, x: e.x, z: e.z });
      }
    } else {
      if (e.state !== 'chase' && e.t > 0.2) enter(e, 'chase');
      const others = sim.enemies.some((o) => o !== e && !(o.frozen > 0) && ['windup', 'lunge'].includes(o.state));
      const crack = (L.crevasses ?? []).some((c) => e.z - c.z > -c.w - 4 && e.z - c.z < 34);
      if (e.state === 'chase' && e.t > e.wait && !spent && !others && !crack && p.grounded && dist(e, p) < 9) {
        enter(e, 'windup');
        sim.emit('windup', { id: e.id, kind: e.type });
      }
    }
  }
  const vx = (e.x - px) / dt, vz = (e.z - pz) / dt;
  e.speed = Math.hypot(vx, vz);
  // Eyes on him when about to leap.
  e.yaw = turnToward(e.yaw, e.state === 'windup' ? Math.atan2(p.x - e.x, -5) : Math.atan2(vx, vz), 10 * dt);
  settle(sim, e, dt, hop);
}

/** Walruses block the run and charge. The king fights on the flat and adds a ground slam. */
export function updateWalrus(sim, e, dt) {
  const p = sim.player, d = e.def;
  const king = e.type === 'king';
  if (p.riding && e.z > p.z + 16) return void (e.hp = 0);
  const D = dist(e, p);
  const to = Math.atan2(p.x - e.x, p.z - e.z);
  if (e.stun > 0 && !king) {
    e.stun -= dt;
    if (e.state !== 'recover') enter(e, 'recover');
  }
  e.speed = 0;
  if (e.state === 'idle') {
    e.yaw = turnToward(e.yaw, to, 2.5 * dt);
    if (king ? e.t > e.wait : D < d.sight) {
      enter(e, king && D < 8 ? 'slam' : 'windup');
      e.hit = false;
      sim.emit('windup', { id: e.id, kind: e.type });
    }
  } else if (e.state === 'windup') {
    e.yaw = turnToward(e.yaw, to, 4 * dt);
    if (e.t > d.windup) enter(e, 'charge');
  } else if (e.state === 'charge') {
    // He leads the target a little, so swerving late works and swerving early doesn't.
    const T = clamp(D / 30, 0, 0.8);
    e.yaw = turnToward(e.yaw, Math.atan2(p.x + p.vx * T - e.x, p.z + p.vz * T - e.z), d.turn * dt);
    e.speed = d.speed;
    e.x += Math.sin(e.yaw) * d.speed * dt;
    e.z += Math.cos(e.yaw) * d.speed * dt;
    for (const o of [...sim.level.obstacles])
      if (Math.hypot(o.x - e.x, o.z - e.z) < o.r + e.r) {
        sim.damageBlock(o, 1e4, false);
        if (king) enter(e, 'recover');
      }
    if (!e.hit && reaches(e, p, 0.3)) {
      e.hit = true;
      if (sim.hurtPlayer(d.damage, e) && p.riding) p.vz *= 0.6;
    }
    if (e.state === 'charge' && e.t > d.chargeTime) enter(e, 'recover');
  } else if (e.state === 'slam') {
    if (!e.hit && e.t >= 0.6) {
      e.hit = true;
      sim.emit('slam', { x: e.x, y: e.y, z: e.z, r: d.slamRadius });
      if (D < d.slamRadius && p.y < e.y + 0.8) sim.hurtPlayer(d.slamDamage, e);
    }
    if (e.t > 1.1) enter(e, 'recover');
  } else if (e.t > d.recover && e.stun <= 0) {
    enter(e, 'idle');
    e.wait = 0.4 + sim.rng() * 0.8;
    if (king && e.calls < 2 && e.hp < e.maxHp * (e.calls ? 0.33 : 0.66)) {
      e.calls++;
      sim.emit('enrage', { title: 'Royal guard!', text: 'The king calls his penguins' });
      for (const s of [-1, 1]) sim.spawn({ type: 'penguin', x: e.x + s * 9, z: e.z });
    }
  }
  if (!king) {
    e.x += e.kx * dt * 0.3;
    e.z += e.kz * dt * 0.3;
  } else {
    const en = sim.encounter;
    if (en) e.z = clamp(e.z, en.gateZ + 4, en.backZ + 1);
  }
  settle(sim, e, dt);
}
