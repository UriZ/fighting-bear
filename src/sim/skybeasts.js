// What lives in the sky over the sea: gulls and eagles that fly alongside the plane and then dive at him,
// flying fish that leap only when he comes down low, and the Thunder Eagle.
import { approach, clamp, lerp, turnToward, wrapAngle } from './math.js';
import { seaHeight } from './sea.js';
import { GUST } from './tuning.js';
import { updateDragon, updateDrake } from './dragons.js';

export const SKY = ['gull', 'eagle', 'flyfish', 'roc', 'drake', 'dragon'];
/** Where he can be hit: the middle of him, sitting in the plane or flying by himself. */
export const body = (p) => ({ x: p.x, y: p.y + (p.jets ? 1.35 : 2.1), z: p.z });
export const dist3 = (e, q) => Math.hypot(e.x - q.x, e.y - q.y, e.z - q.z);
const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
/** Which way the plane is going, flat; or which way he's facing, when he can fly sideways. */
export function ahead(p) {
  if (p.jets) return [Math.sin(p.heading), Math.cos(p.heading)];
  const s = Math.hypot(p.vx, p.vz);
  return s > 1 ? [p.vx / s, p.vz / s] : [Math.sin(p.heading ?? Math.PI), Math.cos(p.heading ?? Math.PI)];
}

/** In a fight in the jet suit they stay where he can see them: well inside the arena, not in the storm wall behind it. */
export function fence(sim, x, z) {
  const a = sim.player.jets && sim.active && sim.encounter?.arena;
  if (!a) return [x, z];
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), max = a.r - 11;
  return d > max ? [a.x + (dx / d) * max, a.z + (dz / d) * max] : [x, z];
}
/** And if keeping up with him has carried one out there, back it comes. */
export function pen(sim, e, dt) {
  const [x, z] = fence(sim, e.x, e.z), k = 1 - Math.exp(-7 * dt);
  e.x += (x - e.x) * k;
  e.z += (z - e.z) * k;
}
/** Keep pace with him while closing on a spot that moves with him. */
export function keep(e, p, gx, gy, gz, sprint, dt) {
  const k = 1 - Math.exp(-6 * dt);
  // A rocket punch takes them by surprise: wings out, they all but stop, and he is on them.
  const startled = p.punch > 0;
  e.vx = lerp(e.vx ?? p.vx, startled ? p.vx * 0.2 : p.vx + clamp((gx - e.x) * 1.5, -sprint, sprint), k);
  e.vz = lerp(e.vz ?? p.vz, startled ? p.vz * 0.2 : p.vz + clamp((gz - e.z) * 1.5, -sprint, sprint), k);
  e.x += (e.vx + e.kx) * dt;
  e.z += (e.vz + e.kz) * dt;
  e.y += clamp((gy - e.y) * 2, -9, 9) * dt;
  e.speed = Math.hypot(e.vx, e.vz);
}
/** A straight line through where he will be halfway along it. */
export function aimDive(e, p, T) {
  const q = body(p);
  const tx = q.x + p.vx * T * 0.5, ty = q.y + (p.vy ?? 0) * T * 0.25, tz = q.z + p.vz * T * 0.5;
  Object.assign(e, { sx: e.x, sy: e.y, sz: e.z, ex: 2 * tx - e.x, ey: Math.max(2 * ty - e.y, ty - 3, 0.8), ez: 2 * tz - e.z, hit: false });
}
/** Fly the dive. @returns true when it's over */
export function dive(sim, e, T, dt) {
  const p = sim.player, t = Math.min(1, e.t / T);
  const px = e.x, pz = e.z;
  e.x = lerp(e.sx, e.ex, t);
  e.y = lerp(e.sy, e.ey, t);
  e.z = lerp(e.sz, e.ez, t);
  e.speed = Math.hypot(e.x - px, e.z - pz) / Math.max(dt, 1e-6);
  e.yaw = Math.atan2(e.ex - e.sx, e.ez - e.sz);
  e.pitch = -Math.atan2(e.sy - e.ey, Math.hypot(e.ex - e.sx, e.ez - e.sz));
  if (!e.hit && dist3(e, body(p)) < e.r + 1.3) {
    e.hit = true;
    sim.hurtPlayer(e.def.damage, e);
  }
  return t >= 1;
}

export function updateSky(sim, e, dt) {
  if (e.type === 'roc') return updateRoc(sim, e, dt);
  if (e.type === 'drake') return updateDrake(sim, e, dt);
  if (e.type === 'dragon') return updateDragon(sim, e, dt);
  if (e.type === 'flyfish') return updateFlyfish(sim, e, dt);
  updateBird(sim, e, dt);
}

// ── Gulls and eagles ──────────────────────────────────────────────────────
function updateBird(sim, e, dt) {
  const p = sim.player, d = e.def;
  e.stun = Math.max(0, e.stun - dt);
  if (!sim.active && e.z > p.z + 25 && e.state !== 'dive') return void (e.hp = 0); // left behind
  if (e.state === 'dive') {
    if (dive(sim, e, d.diveTime, dt)) {
      enter(e, 'circle');
      e.wait = 1.6 + sim.rng() * 2;
      e.vx = e.vz = undefined;
    }
    return;
  }
  const [fx, fz] = ahead(p);
  const lead = d.lead * (0.8 + e.lead * 0.08), gap = e.gap * (e.type === 'eagle' ? 1.6 : 1.2);
  const alt = Math.min(p.y + d.up + e.side * 0.8, 24);
  const windup = e.state === 'windup';
  // Hold a place ahead and to one side; a winding-up bird hangs back, wings up.
  const [gx, gz] = fence(sim, p.x + fx * lead * (windup ? 0.9 : 1) - fz * e.side * gap, p.z + fz * lead + fx * e.side * gap);
  keep(e, p, gx, alt + (windup ? 1 : 0), gz, e.stun > 0 ? 4 : d.speed, dt);
  pen(sim, e, dt);
  e.yaw = turnToward(e.yaw, windup ? Math.atan2(p.x - e.x, p.z - e.z) : Math.atan2(e.vx, e.vz), 6 * dt);
  e.pitch *= Math.exp(-6 * dt);
  if (e.stun > 0) return void enter(e, 'circle');
  if (windup) {
    if (e.t < d.windup) return;
    aimDive(e, p, d.diveTime);
    enter(e, 'dive');
    sim.emit('dart', { id: e.id, x: e.x, y: e.y, z: e.z, sky: true });
    return;
  }
  const busy = sim.enemies.filter((o) => o !== e && (o.state === 'windup' || o.state === 'dive') && !(o.frozen > 0)).length;
  if (e.t > e.wait && busy < 2 && dist3(e, p) < 30 && !p.landing) {
    enter(e, 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

// ── Flying fish ───────────────────────────────────────────────────────────
/** They swim ahead under the waves and leap across his path, but only when he's low enough to reach. */
function updateFlyfish(sim, e, dt) {
  const p = sim.player, d = e.def, L = sim.level;
  if (!sim.active && e.z > p.z + 20 && e.state !== 'leap') return void (e.hp = 0);
  if (e.state === 'leap') {
    const t = Math.min(1, e.t / d.leapTime), px = e.x, pz = e.z;
    e.x = lerp(e.sx, e.ex, t);
    e.z = lerp(e.sz, e.ez, t);
    e.y = lerp(e.sy, seaHeight(L, e.x, e.z) - 0.3, t) + 4 * e.peak * t * (1 - t);
    e.speed = Math.hypot(e.x - px, e.z - pz) / Math.max(dt, 1e-6);
    e.pitch = 0.9 * (1 - 2 * t);
    if (!e.hit && dist3(e, body(p)) < e.r + 1.2) {
      e.hit = true;
      sim.hurtPlayer(d.damage, e);
    }
    if (t >= 1) {
      sim.emit('splash', { x: e.x, z: e.z, size: 0.5 });
      enter(e, 'circle');
      e.wait = 0.5 + sim.rng() * 1.2;
      e.vx = e.vz = undefined;
    }
    return;
  }
  const [fx, fz] = ahead(p);
  const done = e.attacks >= d.leaps;
  const lead = done ? -30 : d.lead + e.lead, side = e.side * (2 + e.gap);
  const sea = seaHeight(L, e.x, e.z);
  keep(e, p, p.x + fx * lead - fz * side, sea - 1.6, p.z + fz * lead + fx * side, done ? 2 : 16, dt);
  e.y = approach(e.y, sea - 1.6, 4 * dt);
  e.yaw = turnToward(e.yaw, Math.atan2(e.vx, e.vz), 6 * dt);
  e.pitch *= Math.exp(-6 * dt);
  const low = p.y + 2.1 - seaHeight(L, p.x, p.z);
  // Up they come, when he's low enough to catch and in front of them.
  if (done || e.t < e.wait || low > 6.5 || p.landing || e.stun > 0 || dist3(e, p) > 30 || (e.x - p.x) * fx + (e.z - p.z) * fz < 6) return;
  e.attacks++;
  const T = d.leapTime;
  aimDive(e, p, T);
  // Not every fish is a good shot.
  const miss = (sim.rng() * 2 - 1) * d.miss;
  e.ex += -fz * miss;
  e.ez += fx * miss;
  e.peak = Math.max(1.5, low + 0.4 - (e.y - sea) * 0.5);
  e.sy = e.y;
  enter(e, 'leap');
  sim.emit('splash', { x: e.x, z: e.z, size: 0.5 });
  sim.emit('leap', { id: e.id, kind: e.type });
}

// ── The Thunder Eagle ─────────────────────────────────────────────────────
const CYCLE = ['feathers', 'windup', 'gust', 'windup'];
export function updateRoc(sim, e, dt) {
  const p = sim.player, d = e.def;
  const a = sim.encounter?.arena ?? { x: e.x, z: e.z, r: 48 };
  const angry = e.hp < e.maxHp * 0.5, pace = angry ? 0.75 : 1;
  if (angry && !e.summoned) {
    e.summoned = true;
    sim.emit('enrage', { id: e.id, title: 'He called the gulls', text: 'Here they come' });
    for (let i = 0; i < 4; i++) {
      const g = sim.spawn({ type: 'gull', x: e.x + (i - 1.5) * 4, z: e.z });
      g.y = e.y;
    }
  }
  // The ring of wind from his wings.
  if (e.wave) {
    e.wave += GUST.speed * dt;
    const D = Math.hypot(p.x - e.wx, p.z - e.wz);
    if (!e.waveHit && Math.abs(D - e.wave) < 1.5 && Math.abs(p.y + 2.1 - e.wy) < GUST.height) {
      e.waveHit = true;
      sim.hurtPlayer(GUST.damage, { x: e.wx, z: e.wz });
    }
    if (e.wave > GUST.reach) e.wave = 0;
  }
  const hover = (y, rate = 3) => {
    e.y = approach(e.y, y, rate * dt);
    e.speed = 0;
  };
  switch (e.state) {
    case 'circle': {
      const b = Math.atan2(e.x - a.x, e.z - a.z) + e.side * 0.5;
      const tx = a.x + Math.sin(b) * d.orbit, tz = a.z + Math.cos(b) * d.orbit;
      e.yaw = turnToward(e.yaw, Math.atan2(tx - e.x, tz - e.z), 1.4 * dt);
      e.x += Math.sin(e.yaw) * d.speed * dt;
      e.z += Math.cos(e.yaw) * d.speed * dt;
      e.speed = d.speed;
      e.y = approach(e.y, d.alt + Math.sin(sim.time * 0.8) * 2, 3 * dt);
      e.pitch *= Math.exp(-4 * dt);
      if (e.t < d.rest * pace) break;
      const next = CYCLE[e.attacks++ % CYCLE.length];
      e.shots = 0;
      enter(e, next);
      sim.emit(next === 'feathers' ? 'charge' : 'windup', { id: e.id, kind: 'roc', time: d.aim });
      break;
    }
    case 'feathers':
      // A spray of steel feathers.
      e.yaw = turnToward(e.yaw, Math.atan2(p.x - e.x, p.z - e.z), 3 * dt);
      hover(Math.max(p.y + 3, 6));
      if (e.shots >= (angry ? 8 : d.shots)) enter(e, 'circle');
      else if (e.t > d.aim + e.shots * d.shotGap) {
        e.shots++;
        sim.shoot(e);
      }
      break;
    case 'windup':
      // Up he goes, wings back, and picks his line.
      e.yaw = turnToward(e.yaw, Math.atan2(p.x - e.x, p.z - e.z), 3 * dt);
      hover(Math.min(p.y + 9, 26), 6);
      e.pitch = approach(e.pitch, 0.5, 2 * dt);
      if (e.t > d.windup * pace) {
        aimDive(e, p, d.diveTime);
        enter(e, 'dive');
        sim.emit('dart', { id: e.id, x: e.x, y: e.y, z: e.z, sky: true, big: true });
      }
      break;
    case 'dive':
      if (dive(sim, e, d.diveTime, dt)) enter(e, 'tired');
      break;
    case 'tired':
      // Out of breath after a miss: the moment to hit him hard.
      hover(Math.max(5, p.y), 2);
      e.pitch = approach(e.pitch, 0, 3 * dt);
      if (e.t > d.tired * pace) enter(e, 'circle');
      break;
    case 'gust':
      e.yaw = turnToward(e.yaw, Math.atan2(p.x - e.x, p.z - e.z), 2 * dt);
      hover(Math.max(5, Math.min(p.y + 1, 18)));
      if (e.t > GUST.warn * pace) {
        Object.assign(e, { wave: e.r, waveHit: false, wx: e.x, wy: e.y, wz: e.z });
        sim.emit('gust', { id: e.id, x: e.x, y: e.y, z: e.z });
        enter(e, 'circle');
      }
      break;
  }
  // Never out of the arena, never into the sea.
  const ax = e.x - a.x, az = e.z - a.z, m = Math.hypot(ax, az);
  if (m > a.r + 6) [e.x, e.z] = [a.x + (ax / m) * (a.r + 6), a.z + (az / m) * (a.r + 6)];
  e.y = Math.max(e.y, seaHeight(sim.level, e.x, e.z) + 2);
  e.yaw = wrapAngle(e.yaw);
}
