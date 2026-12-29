// What lives on the Moon: little green men who hop about with ray guns, their saucers, and the Mother Ship.
import { approach, clamp, turnToward } from './math.js';
import { courseX } from './slope.js';
import { aimDive, ahead, dist3, dive, keep } from './skybeasts.js';
import { landHeight, pushOut } from './world.js';
import { GREEN, MOON, MOTHER as M } from './tuning.js';

const TAU = Math.PI * 2;
const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const floorAt = (sim, e) => landHeight(sim.level, e.x, e.z);

// ── Little green men ──────────────────────────────────────────────────────
/** They never walk: they hop, high and slow, round about him, and stop to shoot. */
export function updateGreen(sim, e, dt) {
  const p = sim.player, L = sim.level, d = e.def, dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 1;
  if (p.riding && !sim.active && e.z > p.z + 16) return void (e.hp = 0); // left behind
  const floor = floorAt(sim, e);
  e.yaw = turnToward(e.yaw, Math.atan2(dx, dz), 6 * dt);
  e.vy = (e.vy ?? 0) - MOON.gravity * dt;
  e.x += ((e.vx ?? 0) + e.kx) * dt;
  e.z += ((e.vz ?? 0) + e.kz) * dt;
  e.y += e.vy * dt;
  const half = sim.active ? 1e9 : L.halfWidth + 3, mid = courseX(L, e.z);
  e.x = clamp(e.x, mid - half, mid + half);
  const a = sim.active && sim.encounter.arena;
  if (a) {
    const ax = e.x - a.x, az = e.z - a.z, r = Math.hypot(ax, az), max = a.r + 6;
    if (r > max) [e.x, e.z] = [a.x + (ax / r) * max, a.z + (az / r) * max];
  }
  pushOut(L, e, e.r);
  const down = e.y <= floor;
  if (down) {
    if (e.vy < -2) e.squash = 1;
    e.y = floor;
    e.vy = 0;
    e.vx = e.vz = 0;
  }
  e.squash = (e.squash ?? 0) * Math.exp(-9 * dt);
  e.speed = down ? 0 : Math.hypot(e.vx, e.vz);
  e.air = !down;
  if (e.stun > 0) {
    e.stun -= dt;
    return void enter(e, 'hop');
  }
  e.gunT = (e.gunT ?? d.gun * (0.3 + sim.rng())) - dt;
  if (e.state === 'windup') {
    if (e.t < d.windup) return;
    sim.shoot(e);
    e.fired = (e.fired ?? 0) + 1;
    e.gunT = d.gun * (0.7 + 0.6 * sim.rng());
    return void enter(e, 'hop');
  }
  if (!down) return;
  if (e.gunT <= 0 && dist < 34 && dist > 2.5) {
    enter(e, 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
    return;
  }
  if (e.t < GREEN.rest) return;
  // The next hop: towards the ring he likes to keep, or round it.
  enter(e, 'hop');
  const out = clamp((dist - GREEN.ring) / 4, -1, 1), s = e.side * (1 - Math.abs(out)), j = 0.7 + sim.rng() * 0.6;
  const hx = (dx / dist) * out + (dz / dist) * s + (sim.rng() - 0.5) * 0.5, hz = (dz / dist) * out - (dx / dist) * s + (sim.rng() - 0.5) * 0.5;
  if (sim.rng() < 0.25) e.side *= -1;
  Object.assign(e, { vx: hx * GREEN.stride, vz: hz * GREEN.stride, vy: GREEN.hop * j });
}

// ── Saucers ───────────────────────────────────────────────────────────────
export function updateUfo(sim, e, dt) {
  const p = sim.player, d = e.def, floor = floorAt(sim, e);
  e.stun = Math.max(0, e.stun - dt);
  if (!sim.active && e.z > p.z + 25 && e.state !== 'dive') return void (e.hp = 0);
  if (e.state === 'dive') {
    const over = dive(sim, e, d.diveTime, dt);
    e.y = Math.max(e.y, floor + 1.3);
    if (!over) return;
    enter(e, 'circle');
    e.wait = 1.4 + sim.rng() * 1.6;
    e.vx = e.vz = undefined;
    return;
  }
  // Riding along he has them out in front; in the crater they go round him.
  let gx, gz;
  if (sim.active) {
    e.round = (e.round ?? Math.atan2(e.x - p.x, e.z - p.z)) + e.side * 0.75 * dt;
    [gx, gz] = [p.x + Math.sin(e.round) * d.lead * 0.8, p.z + Math.cos(e.round) * d.lead * 0.8];
  } else {
    const [fx, fz] = ahead(p), gap = e.side * (e.gap + 1);
    [gx, gz] = [p.x + fx * d.lead - fz * gap, p.z + fz * d.lead + fx * gap];
  }
  keep(e, p, gx, floor + d.up + Math.sin(sim.time * 1.7 + e.id) * 0.8, gz, e.stun > 0 ? 3 : d.speed, dt);
  e.yaw = turnToward(e.yaw, Math.atan2(p.x - e.x, p.z - e.z), 5 * dt);
  e.pitch *= Math.exp(-6 * dt);
  if (e.stun > 0) return void enter(e, 'circle');
  if (e.state === 'windup') {
    if (e.t < d.windup) return;
    e.attacks++;
    // Two volleys, and then a swoop.
    if (e.attacks % 3 === 0) {
      aimDive(e, p, d.diveTime);
      enter(e, 'dive');
      sim.emit('dart', { id: e.id, x: e.x, y: e.y, z: e.z, sky: true });
    } else {
      e.shots = 0;
      enter(e, 'volley');
    }
    return;
  }
  if (e.state === 'volley') {
    if (e.t < d.shotGap) return;
    e.t = 0;
    sim.shoot(e);
    if (++e.shots < d.shots) return;
    enter(e, 'circle');
    e.wait = 1.8 + sim.rng() * 1.6;
    return;
  }
  const busy = sim.enemies.filter((o) => o !== e && ['windup', 'volley', 'dive'].includes(o.state) && o.type === 'ufo').length;
  if (e.t > e.wait && busy < 2 && dist3(e, p) < 40) {
    enter(e, 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

// ── The Mother Ship ───────────────────────────────────────────────────────
const TURNS = ['beam', 'bombs', 'slam'];
/** She comes down out of the sky, circles, and takes turns: her beam hunts him, she drops bombs, she stamps. */
export function updateMother(sim, e, dt) {
  const p = sim.player, L = sim.level, a = sim.encounter?.arena ?? { x: e.x, z: e.z, r: 40 };
  const floor = floorAt(sim, e), angry = e.hp < e.maxHp * 0.5, pace = angry ? 0.72 : 1, was = { x: e.x, z: e.z };
  const glide = (x, z, y, speed, rate = 3) => {
    const k = 1 - Math.exp(-rate * dt), dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1, s = Math.min(speed, d * 2.5);
    e.vx = (e.vx ?? 0) + ((dx / d) * s - (e.vx ?? 0)) * k;
    e.vz = (e.vz ?? 0) + ((dz / d) * s - (e.vz ?? 0)) * k;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    e.y += clamp((y - e.y) * 2.4, -16, 9) * dt;
  };
  // The ring that runs out from where she stamped.
  if (e.wave !== undefined) {
    e.wave += M.wave * dt;
    if (!e.waveHit && Math.abs(Math.hypot(p.x - e.wx, p.z - e.wz) - e.wave) < 0.9 && p.y - landHeight(L, p.x, p.z) < M.waveHeight) {
      e.waveHit = true;
      sim.hurtPlayer(M.waveDamage, { x: e.wx, z: e.wz });
    }
    if (e.wave > M.waveReach) e.wave = undefined;
  }
  if (angry && !e.summoned) {
    e.summoned = true;
    sim.emit('enrage', { id: e.id, title: 'She called for help', text: 'Run them over!' });
    for (let i = 0; i < 4; i++) {
      const g = sim.spawn({ type: 'green', x: e.x + (i - 1.5) * 3, z: e.z });
      Object.assign(g, { y: e.y - 2, vy: 1, vx: (i - 1.5) * 1.5, vz: 1 });
    }
  }
  const st = e.state;
  if (st === 'arrive' || st === 'circle' && e.fresh === undefined) {
    if (e.fresh === undefined) {
      e.fresh = true;
      e.y = floor + 70;
      enter(e, 'arrive');
      sim.emit('motherComes', { x: e.x, z: e.z });
    }
    const k = clamp(e.t / M.arrive, 0, 1);
    e.y = floor + M.alt + 59 * (1 - k) ** 2.4;
    if (k >= 1) enter(e, 'circle');
  } else if (st === 'circle') {
    e.round = (e.round ?? 0) + 0.55 * dt;
    glide(a.x + Math.sin(e.round) * M.orbit, a.z + Math.cos(e.round) * M.orbit, floor + M.alt, e.def.speed + 3);
    if (e.t > M.rest * pace) {
      e.next = TURNS[e.attacks++ % TURNS.length];
      enter(e, 'windup');
      sim.emit('windup', { id: e.id, kind: e.type, move: e.next });
    }
  } else if (st === 'windup') {
    glide(e.next === 'bombs' ? e.x : p.x, e.next === 'bombs' ? e.z : p.z, floor + (e.next === 'slam' ? M.alt + 2 : M.alt), e.next === 'slam' ? 12 : 9);
    if (e.t > (e.next === 'slam' ? M.warn : 0.9) * pace) {
      Object.assign(e, { grip: 0, dropped: 0, sy: e.y });
      enter(e, e.next);
      if (e.state === 'beam') sim.emit('beamOn', { id: e.id, x: e.x, z: e.z });
    }
  } else if (st === 'beam') {
    // It comes after him, quicker than she looks but not as quick as the buggy. Caught in it, up he goes.
    glide(p.x, p.z, floor + M.alt - 1.5, M.chase / pace ** 0.3, 2.2);
    const inside = Math.hypot(p.x - e.x, p.z - e.z) < M.beamR && !(p.invuln > 0);
    e.grip = clamp(e.grip + (inside ? dt : -dt * 1.5), 0, M.hold);
    if (e.grip >= M.hold) {
      sim.hurtPlayer(M.beamDamage, { x: e.x, z: e.z });
      Object.assign(p, { vy: M.throw, grounded: false, airT: 0, airLeft: 3, trick: null, spin: 0, flip: 0, done: [], jumpX: p.x, jumpZ: p.z });
      p.invuln = Math.max(p.invuln, 1.2);
      sim.emit('abduct', { x: p.x, y: p.y, z: p.z });
      enter(e, 'circle');
    } else if (e.t > M.beam) enter(e, 'circle');
  } else if (st === 'bombs') {
    glide(a.x + Math.sin(e.round ?? 0) * 8, a.z + Math.cos(e.round ?? 0) * 8, floor + M.alt + 1, 7);
    if (e.t > e.dropped * M.bombGap) {
      // Some at him, some where he's going, some anywhere.
      const T = 1.5, lead = e.dropped % 3, r = sim.rng() * 7, q = sim.rng() * TAU;
      const x = p.x + p.vx * T * (lead === 1 ? 0.9 : 0.3) + (lead === 2 ? Math.sin(q) * r : 0), z = p.z + p.vz * T * (lead === 1 ? 0.9 : 0.3) + (lead === 2 ? Math.cos(q) * r : 0);
      const y = e.y - 1.5, to = landHeight(L, x, z);
      sim.bolts.push({ id: sim.nextId++, plasma: true, x: e.x, y, z: e.z, vx: (x - e.x) / T, vy: (to - y) / T + (MOON.gravity * T) / 2, vz: (z - e.z) / T, g: MOON.gravity, t: 0, damage: M.bombDamage, wide: 1.5 });
      sim.emit('mark', { x, y: to, z, r: 2.2, time: T });
      sim.emit('plop', { x: e.x, y, z: e.z });
      if (++e.dropped >= M.bombs + (angry ? 3 : 0)) enter(e, 'circle');
    }
  } else if (st === 'slam') {
    const k = clamp(e.t / M.slam, 0, 1);
    e.y = e.sy + (floor + 2.4 - e.sy) * k * k;
    if (k >= 1) {
      Object.assign(e, { wave: 3.5, wx: e.x, wz: e.z, waveHit: false, vx: 0, vz: 0 });
      sim.emit('motherSlam', { x: e.x, y: floor, z: e.z });
      if (Math.hypot(p.x - e.x, p.z - e.z) < e.r && p.y < e.y + 2) sim.hurtPlayer(e.def.damage, e);
      enter(e, 'tired');
    }
  } else if (st === 'tired') {
    e.y = approach(e.y, floor + 2.4 + Math.sin(sim.time * 9) * 0.05, 3 * dt);
    if (e.t > M.tired * pace) {
      enter(e, 'circle');
      e.round = Math.atan2(e.x - a.x, e.z - a.z);
    }
  }
  e.speed = Math.hypot(e.x - was.x, e.z - was.z) / dt;
  e.yaw += dt * 0.25;
  e.pitch = 0;
}
