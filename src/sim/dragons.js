// The white dragons. Small ones, drakes, race along in front of him and spit frost over their shoulders. The big one,
// Old Winter, comes up out of the clouds and fights him in the open sky: a long breath of frost to slide away from, a
// volley of ice to weave through, and a charge, after which he hangs there out of breath. Once he is angry he also goes
// down under the cloud, a glow that hunts about below, and bursts up through it.
import { approach, clamp, lerp, smoothstep, turnToward, wrapAngle } from './math.js';
import { DRAGON } from './tuning.js';
import { aimDive, ahead, body, dist3, dive, fence, keep, pen } from './skybeasts.js';

const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const yawTo = (e, p) => Math.atan2(p.x - e.x, p.z - e.z);

/** Where the frost comes out: his mouth, ahead of the middle of him and a little above. */
export function maw(e) {
  const k = e.r * (e.type === 'dragon' ? 2.4 : 1.7);
  return { x: e.x + Math.sin(e.yaw) * k, y: e.y + e.r * 0.35, z: e.z + Math.cos(e.yaw) * k };
}
/** One ball of frost, `off` radians to the side of him and `rise` above. It moves with the air they both fly through. */
function spit(sim, e, off = 0, rise = 0) {
  const p = sim.player, m = maw(e), q = body(p), d = Math.hypot(q.x - m.x, q.z - m.z) || 1, a = Math.atan2(q.x - m.x, q.z - m.z) + off, s = e.def.boltSpeed;
  const drag = p.hover > 0.5 ? 0 : 1;
  sim.bolts.push({
    id: sim.nextId++, frost: true, x: m.x, y: m.y, z: m.z, t: 0, damage: e.def.boltDamage, from: e.id,
    vx: Math.sin(a) * s + p.vx * drag, vy: ((q.y - m.y) / d) * s + rise * s, vz: Math.cos(a) * s + p.vz * drag,
  });
  sim.emit('frost', { x: m.x, y: m.y, z: m.z, id: e.id });
}

// ── Drakes ────────────────────────────────────────────────────────────────
export function updateDrake(sim, e, dt) {
  const p = sim.player, d = e.def;
  e.stun = Math.max(0, e.stun - dt);
  if (!sim.active && e.z > p.z + 22 && e.state !== 'dive') return void (e.hp = 0); // left behind
  if (e.state === 'dive') {
    if (dive(sim, e, d.diveTime, dt)) {
      enter(e, 'circle');
      e.wait = 1.2 + sim.rng() * 1.4;
      e.vx = e.vz = undefined;
    }
    return;
  }
  const [fx, fz] = ahead(p), acting = e.state === 'windup' || e.state === 'breath';
  // Weaving from side to side, up and down, like something swimming.
  const w = sim.time * 0.9 + e.id * 2.1, side = e.side * e.gap * 1.5 + Math.sin(w) * 3 * (acting ? 0.3 : 1);
  const lead = d.lead + e.lead * 0.6;
  const [gx, gz] = fence(sim, p.x + fx * lead - fz * side, p.z + fz * lead + fx * side);
  keep(e, p, gx, clamp(p.y + d.up + Math.sin(w * 1.4) * 1.8, 4, 25), gz, e.stun > 0 ? 4 : d.speed, dt);
  pen(sim, e, dt);
  e.yaw = turnToward(e.yaw, acting || sim.active ? yawTo(e, p) : Math.atan2(e.vx, e.vz), (acting ? 7 : 4) * dt);
  e.pitch = approach(e.pitch, acting ? -Math.atan2(body(p).y - e.y, lead) * 0.6 : 0, 2 * dt);
  if (e.stun > 0) return void enter(e, 'circle');
  if (e.state === 'windup') {
    if (e.t < d.windup) return;
    // Every third time he comes himself.
    if (++e.attacks % 3 === 0) {
      aimDive(e, p, d.diveTime);
      enter(e, 'dive');
      sim.emit('dart', { id: e.id, x: e.x, y: e.y, z: e.z, sky: true });
    } else {
      e.shots = 0;
      enter(e, 'breath');
    }
    return;
  }
  if (e.state === 'breath') {
    // A fan of frost swept across him: one of them is on target, the rest are where he might run to.
    if (e.shots < d.shots && e.t > e.shots * d.shotGap) spit(sim, e, (e.shots++ - (d.shots - 1) / 2) * 0.17 * e.side);
    if (e.t > d.shots * d.shotGap + 0.3) {
      enter(e, 'circle');
      e.wait = 1.7 + sim.rng() * 1.8;
      e.side *= sim.rng() < 0.4 ? -1 : 1;
    }
    return;
  }
  const busy = sim.enemies.filter((o) => o !== e && ['windup', 'dive', 'breath'].includes(o.state) && !(o.frozen > 0)).length;
  if (e.t > e.wait && busy < 2 && dist3(e, p) < 32 && !p.landing) {
    enter(e, 'windup');
    sim.emit('windup', { id: e.id, kind: 'drake' });
  }
}

// ── Old Winter ────────────────────────────────────────────────────────────
const CALM = ['inhale', 'volley', 'windup'], FURY = ['under', 'volley', 'windup', 'inhale', 'windup'];
/** Down in the cloud nothing can reach him. */
const DEEP = -9, HIDDEN = -2.5;
/** How far a point is from the line of his breath, or Infinity if it's not in front of him. */
export function offBreath(e, q) {
  const m = maw(e), c = Math.cos(e.beam.pitch), dx = Math.sin(e.beam.yaw) * c, dy = Math.sin(e.beam.pitch), dz = Math.cos(e.beam.yaw) * c;
  const x = q.x - m.x, y = q.y - m.y, z = q.z - m.z, along = x * dx + y * dy + z * dz;
  return along < 0 || along > DRAGON.breathReach ? Infinity : Math.hypot(x - dx * along, y - dy * along, z - dz * along);
}

/** Beaten, but not gone at once: he hangs there with the light breaking out of him, and then he goes. */
export function lastStand(sim, e) {
  Object.assign(e, { hp: 1, state: 'fall', t: 0, done: true, beam: null, frozen: 0, frost: 0, shock: 0, stun: 0, hidden: false, speed: 0, y0: e.y });
  sim.bolts = sim.bolts.filter((b) => !b.frost);
  sim.emit('fall', { id: e.id, x: e.x, y: e.y, z: e.z, time: DRAGON.fall });
  for (const o of [...sim.enemies]) if (o !== e && o.hp > 0) sim.damage(o, o.hp * 9);
}
/** A roar that shoves him back through the air. */
function roar(sim, e) {
  const p = sim.player, d = Math.hypot(p.x - e.x, p.z - e.z) || 1;
  if (d < 40) {
    p.vx += ((p.x - e.x) / d) * DRAGON.push;
    p.vz += ((p.z - e.z) / d) * DRAGON.push;
  }
  sim.emit('roar2', { id: e.id, ...maw(e), angry: !!e.summoned });
}

export function updateDragon(sim, e, dt) {
  const p = sim.player, d = e.def, a = sim.encounter?.arena ?? { x: e.x, z: e.z, r: 44 };
  const angry = e.hp < e.maxHp * 0.5, pace = angry ? 0.78 : 1;
  if (e.state === 'fall') {
    const q = sim.player;
    q.invuln = Math.max(q.invuln, 0.5);
    e.yaw = turnToward(e.yaw, yawTo(e, p), 0.8 * dt);
    e.pitch = approach(e.pitch, 0, dt);
    e.y = approach(e.y, clamp(e.y0 + 2, 9, 17), 3.2 * dt);
    if (e.t < DRAGON.fall) return;
    e.state = 'circle';
    return sim.damage(e, 1e6);
  }
  if (e.state === 'rise') {
    // Up through the cloud ahead of him, higher and higher, until he fills the sky; and then he says so.
    if (!e.risen) {
      const d = Math.hypot(a.x - p.x, a.z - p.z) || 1, far = Math.min(d + 6, 30);
      Object.assign(e, { risen: 1, x: p.x + ((a.x - p.x) / d) * far, z: p.z + ((a.z - p.z) / d) * far, y: DEEP, hidden: true });
      e.yaw = yawTo(e, p);
    }
    const k = clamp((e.t - 0.7) / 1.15, 0, 1), was = e.y;
    e.y = lerp(DEEP, 15, 1 - (1 - k) ** 2.2);
    e.pitch = 1.25 * (1 - smoothstep(0.35, 1, k)) * smoothstep(0, 0.1, k);
    e.hidden = e.y < HIDDEN;
    if (was < 0 && e.y >= 0) sim.emit('burst', { id: e.id, x: e.x, y: 0, z: e.z, big: true });
    e.yaw = turnToward(e.yaw, yawTo(e, p), 2 * dt);
    if (e.risen === 1 && e.t > 1.6) {
      e.risen = 2;
      roar(sim, e);
    }
    if (e.t > DRAGON.rise) enter(e, 'circle');
    return;
  }
  if (angry && !e.summoned && !['dive', 'under', 'breach'].includes(e.state)) {
    e.summoned = true;
    e.attacks = 0;
    enter(e, 'roar');
    roar(sim, e);
    sim.emit('enrage', { id: e.id, title: 'Old Winter is angry', text: 'And here come his drakes' });
    for (const s of [-1, 1]) {
      const k = sim.spawn({ type: 'drake', x: e.x + s * 6, z: e.z });
      k.y = e.y;
    }
  }
  const face = (rate) => (e.yaw = turnToward(e.yaw, yawTo(e, p), rate * dt));
  const hold = (y, rate = 4) => {
    e.y = approach(e.y, y, rate * dt);
    e.speed = approach(e.speed, 0, 14 * dt);
    e.x += Math.sin(e.yaw) * e.speed * dt * 0.5;
    e.z += Math.cos(e.yaw) * e.speed * dt * 0.5;
  };
  e.beam = e.state === 'breath' ? e.beam : null;
  switch (e.state) {
    case 'circle': {
      // Round the fight in a long, rolling loop.
      const b = Math.atan2(e.x - a.x, e.z - a.z) + e.side * 0.55, tx = a.x + Math.sin(b) * d.orbit, tz = a.z + Math.cos(b) * d.orbit;
      e.yaw = turnToward(e.yaw, Math.atan2(tx - e.x, tz - e.z), 1.5 * dt);
      e.speed = approach(e.speed, d.speed, 12 * dt);
      e.x += Math.sin(e.yaw) * e.speed * dt;
      e.z += Math.cos(e.yaw) * e.speed * dt;
      const y = d.alt + Math.sin(sim.time * 0.7) * 4;
      e.pitch = approach(e.pitch, -Math.cos(sim.time * 0.7) * 0.22, dt);
      e.y = approach(e.y, y, 5 * dt);
      if (e.t < d.rest * pace) break;
      const cycle = angry ? FURY : CALM, next = cycle[e.attacks++ % cycle.length];
      e.shots = 0;
      enter(e, next);
      if (next === 'under') {
        e.fx = e.x + Math.sin(e.yaw) * 9;
        e.fz = e.z + Math.cos(e.yaw) * 9;
        e.y0 = e.y;
        sim.emit('under', { id: e.id, x: e.x, y: e.y, z: e.z });
        break;
      }
      sim.emit(next === 'windup' ? 'windup' : 'inhale', { id: e.id, kind: 'dragon', x: e.x, y: e.y, z: e.z, time: (next === 'inhale' ? DRAGON.inhale : DRAGON.aim) * pace });
      break;
    }
    case 'inhale':
      face(3.5);
      hold(clamp(p.y + 2, 6, 20));
      e.pitch = approach(e.pitch, 0, 2 * dt);
      if (e.t < DRAGON.inhale * pace) break;
      // It starts to one side of him and comes round after him.
      e.beam = { yaw: yawTo(e, p) + e.side * 0.6, pitch: 0 };
      enter(e, 'breath');
      sim.emit('breath', { id: e.id, x: e.x, y: e.y, z: e.z, time: DRAGON.breath });
      break;
    case 'breath': {
      const m = maw(e), q = body(p), want = Math.atan2(q.y - m.y, Math.hypot(q.x - m.x, q.z - m.z));
      hold(e.y);
      e.beam.yaw = turnToward(e.beam.yaw, Math.atan2(q.x - m.x, q.z - m.z), DRAGON.sweep / pace * dt);
      e.beam.pitch = approach(e.beam.pitch, want, DRAGON.sweep * 0.7 * dt);
      e.yaw = turnToward(e.yaw, e.beam.yaw, 5 * dt);
      if (offBreath(e, q) < DRAGON.breathWide) sim.hurtPlayer(DRAGON.breathDamage, m);
      if (e.t > DRAGON.breath) enter(e, 'circle');
      break;
    }
    case 'volley':
      face(4);
      hold(clamp(p.y + 4, 7, 21));
      if (e.shots >= (angry ? 4 : 3)) {
        if (e.t > DRAGON.aim * pace + e.shots * DRAGON.volleyGap) enter(e, 'circle');
      } else if (e.t > DRAGON.aim * pace + e.shots * DRAGON.volleyGap) {
        // A wall of ice with a gap in it, first to one side of him and then to the other.
        const shift = (e.shots++ % 2 ? 0.5 : -0.5) * 0.24;
        for (let i = -2; i <= 2; i++) spit(sim, e, i * 0.24 + shift, i % 2 ? 0.06 : -0.03);
      }
      break;
    case 'windup':
      // Head drawn back, wings up. Then he comes.
      face(3);
      hold(clamp(p.y + 5, 7, 23), 7);
      e.pitch = approach(e.pitch, 0.35, 1.5 * dt);
      if (e.t < d.windup * pace) break;
      aimDive(e, p, d.diveTime);
      enter(e, 'dive');
      sim.emit('dart', { id: e.id, x: e.x, y: e.y, z: e.z, sky: true, dragon: true });
      break;
    case 'dive':
      if (!dive(sim, e, d.diveTime, dt)) break;
      enter(e, 'tired');
      sim.emit('tired', { id: e.id, x: e.x, y: e.y, z: e.z });
      break;
    case 'roar':
      face(4);
      hold(clamp(p.y + 3, 8, 19), 6);
      e.pitch = approach(e.pitch, 0, 2 * dt);
      if (e.t > DRAGON.roar) enter(e, 'circle');
      break;
    case 'under': {
      const was = e.y, k = clamp(e.t / 0.9, 0, 1);
      if (k < 1) {
        // Over and down, head first.
        e.x += Math.sin(e.yaw) * 13 * dt * (1 - k);
        e.z += Math.cos(e.yaw) * 13 * dt * (1 - k);
        e.y = lerp(e.y0, DEEP, k * k);
        e.pitch = approach(e.pitch, -1.2, 3.5 * dt);
        if (was >= 0 && e.y < 0) sim.emit('burst', { id: e.id, x: e.x, y: 0, z: e.z });
      } else if (e.t < DRAGON.under) {
        const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), go = Math.min(d, DRAGON.seek * dt);
        if (d > 0.01) [e.x, e.z] = [e.x + (dx / d) * go, e.z + (dz / d) * go];
        e.yaw = yawTo(e, p);
      } else if (!e.set) {
        e.set = true;
        sim.emit('stir', { id: e.id, x: e.x, y: 0, z: e.z, time: DRAGON.stir });
      }
      e.speed = 0;
      e.hidden = e.y < HIDDEN;
      if (e.t < DRAGON.under + DRAGON.stir) break;
      Object.assign(e, { hit: false, set: false });
      enter(e, 'breach');
      break;
    }
    case 'breach': {
      const was = e.y, k = clamp(e.t / DRAGON.breach, 0, 1);
      e.y = lerp(DEEP, 21, 1 - (1 - k) ** 1.6);
      e.pitch = k < 0.6 ? 1.4 : approach(e.pitch, 0, 4 * dt);
      e.hidden = e.y < HIDDEN;
      if (was < 0 && e.y >= 0) sim.emit('burst', { id: e.id, x: e.x, y: 0, z: e.z, big: true });
      if (!e.hit && dist3(e, body(p)) < e.r + 1.3) {
        e.hit = true;
        sim.hurtPlayer(DRAGON.breachDamage, e);
      }
      if (k >= 1 && e.t > DRAGON.breach + 0.4) enter(e, 'circle');
      break;
    }
    case 'tired':
      face(1.2);
      e.speed = 0;
      e.y = approach(e.y, clamp(p.y, 6, 18), 2.5 * dt);
      e.pitch = approach(e.pitch, 0, 2 * dt);
      if (e.t > d.tired * pace) enter(e, 'circle');
      break;
  }
  const ax = e.x - a.x, az = e.z - a.z, m = Math.hypot(ax, az), max = a.r + 4;
  if (m > max) [e.x, e.z] = [a.x + (ax / m) * max, a.z + (az / m) * max];
  if (e.state !== 'under' && e.state !== 'breach') e.y = Math.max(e.y, 4);
  e.yaw = wrapAngle(e.yaw);
}
