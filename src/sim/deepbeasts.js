// What lives under the ice: penguins that dart like torpedoes, electric eels, orcas, and the Storm Eel.
import { approach, clamp, turnToward } from './math.js';
import { diveRange, seaHalf } from './dive.js';
import { pushOut, rayHit } from './world.js';
import { MAX_DEEP_ATTACKERS, STORM } from './tuning.js';

export const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
export const CHEST = 1.1; // the middle of the bear, above his feet
export const flat = (e, p) => Math.hypot(p.x - e.x, p.z - e.z);
export const mid = (e) => e.y + e.def.center;
export const touches = (e, p, extra) => flat(e, p) < e.r + p.radius + extra && Math.abs(mid(e) - p.y - CHEST) < e.r + 1.1;

/** Stay in the valley, off the pillars, and between floor and roof. */
export function confine(sim, e) {
  const L = sim.level, enc = sim.encounter;
  if (enc) e.z = clamp(e.z, enc.gateZ + e.r + 1, enc.backZ + 6);
  const half = seaHalf(L, e.z);
  e.x = clamp(e.x, -half, half);
  pushOut(L, e, e.r);
  const [lo, hi] = diveRange(L, e.x, e.z);
  e.y = clamp(e.y, lo + e.r - e.def.center, hi + 1.6 - e.r - e.def.center);
}

/** Swim towards a point, nose first. */
export function swimTo(sim, e, x, y, z, speed, turn, dt) {
  e.yaw = turnToward(e.yaw, Math.atan2(x - e.x, z - e.z), turn * dt);
  e.x += (Math.sin(e.yaw) * speed + e.kx * 0.5) * dt;
  e.z += (Math.cos(e.yaw) * speed + e.kz * 0.5) * dt;
  const was = e.y;
  e.y = approach(e.y, y, speed * 0.45 * dt);
  tip(e, Math.atan2((e.y - was) / dt, Math.max(speed, 1)), dt);
  e.speed = speed;
  confine(sim, e);
}
export const tip = (e, pitch, dt) => (e.pitch += (pitch - e.pitch) * (1 - Math.exp(-7 * dt)));

export function circle(sim, e, ring, dt) {
  const p = sim.player;
  const a = Math.atan2(e.x - p.x, e.z - p.z) + e.side * 0.6;
  const y = p.y + CHEST - e.def.center + Math.sin(sim.time * 0.9 + e.id) * 1.4;
  swimTo(sim, e, p.x + Math.sin(a) * ring, y, p.z + Math.cos(a) * ring, e.stun > 0 ? 1.5 : e.def.speed, e.def.turn ?? 3, dt);
  // Turning back from a wall or a gate keeps him from grinding along it.
  if (Math.abs(e.x) > seaHalf(sim.level, e.z) - 0.1 && e.t > 1) e.side *= -1;
}

/** Straight at where the bear is now, in all three directions. */
export function launch(e, p, state) {
  const dx = p.x - e.x, dy = p.y + CHEST - mid(e), dz = p.z - e.z;
  const d = Math.hypot(dx, dy, dz) || 1;
  Object.assign(e, { dx: dx / d, dy: dy / d, dz: dz / d, hit: false });
  e.yaw = Math.atan2(dx, dz);
  enter(e, state);
}
export function rush(sim, e, speed, dt) {
  const p = sim.player;
  e.x += e.dx * speed * dt;
  e.y += e.dy * speed * dt;
  e.z += e.dz * speed * dt;
  tip(e, Math.asin(clamp(e.dy, -1, 1)), dt);
  e.speed = speed;
  confine(sim, e);
  if (e.hit || !touches(e, p, 0.15)) return;
  e.hit = true;
  sim.hurtPlayer(e.def.damage, e);
}
export const face = (sim, e, dt, rate = 6) => {
  const p = sim.player;
  e.yaw = turnToward(e.yaw, Math.atan2(p.x - e.x, p.z - e.z), rate * dt);
  e.y = approach(e.y, p.y + CHEST - e.def.center, 2.5 * dt);
  tip(e, Math.atan2(p.y + CHEST - mid(e), flat(e, p) || 1), dt);
  e.speed = 0.5;
  confine(sim, e);
};
const ATTACKS = ['windup', 'dart', 'ram', 'charge', 'zap', 'aim', 'swell'];
const crowded = (sim, e) => sim.enemies.filter((o) => o !== e && !(o.frozen > 0) && !(o.shock > 0) && ATTACKS.includes(o.state)).length >= MAX_DEEP_ATTACKERS;
/** Nobody attacks from behind the camera. */
export const ready = (sim, e) => e.t > e.wait && !(e.stun > 0) && e.z < sim.player.z + 4 && !crowded(sim, e);
export const rest = (sim, e, lo, hi) => {
  enter(e, 'circle');
  e.wait = lo + sim.rng() * (hi - lo);
  e.side = sim.rng() < 0.5 ? -1 : 1;
};

/** Breaks off whatever he was about to do when a roar catches him. */
export function startled(sim, e, dt) {
  if (!(e.stun > 0)) return;
  e.stun -= dt;
  if (['windup', 'charge', 'aim'].includes(e.state)) rest(sim, e, 1, 2);
}

// ── Penguins ──────────────────────────────────────────────────────────────
function updateDiver(sim, e, dt) {
  const p = sim.player, d = e.def;
  if (e.state === 'windup') {
    face(sim, e, dt, 9);
    if (e.t > d.windup) {
      launch(e, p, 'dart');
      sim.emit('dart', { id: e.id, x: e.x, y: mid(e), z: e.z });
    }
  } else if (e.state === 'dart') {
    rush(sim, e, d.dart, dt);
    if (e.t > d.dartTime) rest(sim, e, 0.8, 2.4);
  } else {
    circle(sim, e, 7.5, dt);
    if (ready(sim, e) && flat(e, p) < 13) {
      enter(e, 'windup');
      sim.emit('windup', { id: e.id, kind: e.type });
    }
  }
}

// ── Orcas ─────────────────────────────────────────────────────────────────
function updateHunter(sim, e, dt) {
  const p = sim.player, d = e.def;
  if (e.state === 'windup') {
    face(sim, e, dt, 5);
    if (e.t > d.windup) {
      launch(e, p, 'ram');
      sim.emit('dart', { id: e.id, x: e.x, y: mid(e), z: e.z, big: true });
    }
  } else if (e.state === 'ram') {
    rush(sim, e, d.ram, dt);
    for (const o of [...sim.level.obstacles]) if (o.kind === 'cover' && Math.hypot(o.x - e.x, o.z - e.z) < o.r + e.r + 0.3) sim.damageBlock(o, 1e4);
    if (e.t > d.ramTime) rest(sim, e, 1.4, 2.8);
  } else if (e.state === 'aim') {
    face(sim, e, dt, 5);
    if (e.shots >= d.shots) rest(sim, e, 1, 2.2);
    else if (e.t > d.aim + e.shots * d.shotGap) {
      e.shots++;
      sim.shoot(e);
    }
  } else {
    circle(sim, e, 12, dt);
    if (!ready(sim, e)) return;
    const shoots = e.attacks++ % 2 === 1;
    enter(e, shoots ? 'aim' : 'windup');
    e.shots = 0;
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

// ── Eels ──────────────────────────────────────────────────────────────────
/** Distance from the bear's middle to a line of lightning. */
function toBolt(p, b) {
  const x = b.x1 - b.x0, y = b.y1 - b.y0, z = b.z1 - b.z0;
  const qx = p.x - b.x0, qy = p.y + CHEST - b.y0, qz = p.z - b.z0;
  const k = clamp((qx * x + qy * y + qz * z) / (x * x + y * y + z * z || 1), 0, 1);
  return Math.hypot(qx - x * k, qy - y * k, qz - z * k);
}

/** Lightning from his head towards a point, cut short by any pillar. `off` swings it sideways. */
function aimBolt(sim, e, at, off = 0) {
  const a = Math.atan2(at.x - e.x, at.z - e.z) + off;
  const dx = Math.sin(a), dz = Math.cos(a);
  const reach = rayHit(sim.level, e.x, e.z, dx, dz, e.def.reach).dist;
  const rise = (at.y - mid(e)) / Math.max(2, Math.hypot(at.x - e.x, at.z - e.z));
  const nose = Math.min(e.def.nose, reach);
  return { x0: e.x + dx * nose, y0: mid(e) + rise * nose, z0: e.z + dz * nose, x1: e.x + dx * reach, y1: clamp(mid(e) + rise * reach, 0, sim.level.ceiling), z1: e.z + dz * reach };
}

/** Charging: he follows the bear, then commits to one line for `fix` seconds before letting go. */
function charge(sim, e, dt, fan) {
  const p = sim.player, d = e.def;
  if (!e.bolts) {
    face(sim, e, dt, 5);
    if (e.t < d.charge - d.fix) return;
    const at = { x: p.x, y: p.y + CHEST, z: p.z };
    e.bolts = fan.map((off) => aimBolt(sim, e, at, off));
  }
  e.speed = 0;
  if (e.t < d.charge) return;
  enter(e, 'zap');
  e.hit = false;
  sim.emit('zap', { id: e.id, bolts: e.bolts });
}
function zap(sim, e) {
  const p = sim.player;
  if (!e.hit && e.bolts?.some((b) => toBolt(p, b) < e.def.width + 0.5)) {
    e.hit = true;
    sim.hurtPlayer(e.def.damage, e);
  }
  return e.t > e.def.zapTime;
}

function updateEel(sim, e, dt) {
  const p = sim.player;
  if (e.state === 'charge') charge(sim, e, dt, [0]);
  else if (e.state === 'zap') {
    if (zap(sim, e)) rest(sim, e, 1.2, 2.6);
  } else {
    e.bolts = null;
    circle(sim, e, 8.5, dt);
    if (ready(sim, e) && flat(e, p) < e.def.reach - 2) {
      enter(e, 'charge');
      sim.emit('spark', { id: e.id, time: e.def.charge });
    }
  }
}

/**
 * The Storm Eel. Three moves in turn: a fan of lightning, a pass straight through
 * the bear, and a wave that spreads flat at his own depth, to be swum over or under.
 */
function updateStorm(sim, e, dt) {
  const p = sim.player, d = e.def, A = sim.encounter.arena;
  const angry = e.hp < e.maxHp * 0.5;
  if (angry && !e.summoned) {
    e.summoned = true;
    sim.emit('enrage', { id: e.id, title: 'The storm breaks!', text: 'He calls his young' });
    for (const s of [-1, 1]) sim.spawn({ type: 'eel', x: A.x + s * 11, z: A.z - 12 });
  }
  switch (e.state) {
    case 'charge': charge(sim, e, dt, angry ? [-0.62, -0.31, 0, 0.31, 0.62] : [-0.42, 0, 0.42]); break;
    case 'zap': if (zap(sim, e)) rest(sim, e, 1, 1.8); break;
    case 'windup':
      face(sim, e, dt, 5);
      if (e.t > d.windup) {
        launch(e, p, 'ram');
        sim.emit('dart', { id: e.id, x: e.x, y: mid(e), z: e.z, big: true });
      }
      break;
    case 'ram':
      rush(sim, e, d.ram, dt);
      if (e.t > d.ramTime) rest(sim, e, 1, 1.8);
      break;
    case 'gather':
      // To the middle first, at the bear's depth. The wave goes out from there.
      swimTo(sim, e, A.x, p.y + CHEST - d.center, A.z, d.speed * 1.5, 4, dt);
      if (Math.hypot(e.x - A.x, e.z - A.z) < 2.5 || e.t > 3) {
        enter(e, 'coil');
        sim.emit('spark', { id: e.id, time: STORM.warn, storm: true, x: e.x, y: mid(e), z: e.z });
      }
      break;
    case 'coil':
      e.speed = 0;
      e.yaw += 5 * dt;
      tip(e, 0, dt);
      if (e.t > STORM.warn) {
        enter(e, 'storm');
        e.wave = 0;
        e.hit = false;
        sim.emit('storm', { x: e.x, y: mid(e), z: e.z, r: STORM.radius, time: STORM.radius / STORM.speed });
      }
      break;
    case 'storm': {
      e.speed = 0;
      e.yaw += 3 * dt;
      const was = e.wave;
      e.wave += STORM.speed * dt;
      const D = flat(e, p);
      if (!e.hit && D < e.wave + 0.6 && D > was - 0.8 && Math.abs(p.y + CHEST - mid(e)) < STORM.height) {
        e.hit = true;
        sim.hurtPlayer(STORM.damage, e);
      }
      if (e.wave > STORM.radius) rest(sim, e, 1.4, 2);
      break;
    }
    default: {
      e.bolts = null;
      // Keep to the far side, where the camera can see him.
      const a = sim.time * 0.55 * e.side;
      swimTo(sim, e, A.x + Math.sin(a) * 10, p.y + Math.sin(sim.time) * 2, Math.min(A.z - 5 + Math.cos(a * 2) * 6, p.z - 7), d.speed, d.turn, dt);
      if (e.t < e.wait * (angry ? 0.7 : 1) || e.stun > 0) return;
      const move = e.attacks++ % 3;
      enter(e, ['charge', 'windup', 'gather'][move]);
      if (move === 0) sim.emit('spark', { id: e.id, time: d.charge });
      else if (move === 1) sim.emit('windup', { id: e.id, kind: e.type });
    }
  }
}

export function updateDeep(sim, e, dt) {
  startled(sim, e, dt);
  if (e.type === 'diver') updateDiver(sim, e, dt);
  else if (e.type === 'eel') updateEel(sim, e, dt);
  else if (e.type === 'hunter') updateHunter(sim, e, dt);
  else updateStorm(sim, e, dt);
}
