import { approach, clamp, turnToward } from './math.js';
import { courseX, slopeHeight } from './slope.js';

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
