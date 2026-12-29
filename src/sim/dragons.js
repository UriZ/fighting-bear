// The white dragons. Small ones, drakes, race along in front of him and spit frost over their shoulders. The big one,
// Old Winter, fights him in the open sky: a long breath of frost to slide away from, a volley of ice to weave through,
// and a charge, after which he hangs there out of breath.
import { approach, clamp, turnToward, wrapAngle } from './math.js';
import { DRAGON } from './tuning.js';
import { aimDive, ahead, body, dist3, dive, keep } from './skybeasts.js';

const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const yawTo = (e, p) => Math.atan2(p.x - e.x, p.z - e.z);

/** Where the frost comes out: his mouth, ahead of the middle of him and a little above. */
export function maw(e) {
  const k = e.r * (e.type === 'dragon' ? 2.1 : 1.4);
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
  keep(e, p, p.x + fx * lead - fz * side, clamp(p.y + d.up + Math.sin(w * 1.4) * 1.8, 4, 25), p.z + fz * lead + fx * side, e.stun > 0 ? 4 : d.speed, dt);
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
const CYCLE = ['inhale', 'windup', 'volley', 'windup'];
/** How far a point is from the line of his breath, or Infinity if it's not in front of him. */
export function offBreath(e, q) {
  const m = maw(e), c = Math.cos(e.beam.pitch), dx = Math.sin(e.beam.yaw) * c, dy = Math.sin(e.beam.pitch), dz = Math.cos(e.beam.yaw) * c;
  const x = q.x - m.x, y = q.y - m.y, z = q.z - m.z, along = x * dx + y * dy + z * dz;
  return along < 0 || along > DRAGON.breathReach ? Infinity : Math.hypot(x - dx * along, y - dy * along, z - dz * along);
}

export function updateDragon(sim, e, dt) {
  const p = sim.player, d = e.def, a = sim.encounter?.arena ?? { x: e.x, z: e.z, r: 44 };
  const angry = e.hp < e.maxHp * 0.5, pace = angry ? 0.78 : 1;
  if (angry && !e.summoned) {
    e.summoned = true;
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
      const next = CYCLE[e.attacks++ % CYCLE.length];
      e.shots = 0;
      enter(e, next);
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
  e.y = Math.max(e.y, 4);
  e.yaw = wrapAngle(e.yaw);
}
