// The hockey team on the lake: penguins on the wing with sticks and pucks, wolves who body-check, a walrus in goal, and
// an ice machine the size of a house with a madman at the wheel. All of them on ice: they lean, they glide, they overshoot.
import { clamp, turnToward, wrapAngle } from './math.js';
import { GRINDER as G, GOALIE } from './tuning.js';
import { pushOut, surfaceAt } from './world.js';

export const LAKE = ['winger', 'checker', 'goalie', 'grinder'];
const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const dist = (e, p) => Math.hypot(p.x - e.x, p.z - e.z);
const yawTo = (e, p) => Math.atan2(p.x - e.x, p.z - e.z);

/** Push off towards (wx, wz) m/s; the ice only lets him change his mind so fast. @returns whether he met a wall */
function skate(sim, e, wx, wz, accel, dt) {
  const dx = wx - e.vx, dz = wz - e.vz, n = Math.hypot(dx, dz), k = n > accel * dt ? (accel * dt) / n : 1;
  e.vx += dx * k;
  e.vz += dz * k;
  const L = sim.level, enc = sim.encounter, x = e.x + (e.vx + e.kx) * dt, z = e.z + (e.vz + e.kz) * dt;
  e.x = clamp(x, -L.halfWidth + e.r - 0.6, L.halfWidth - e.r + 0.6);
  e.z = enc ? clamp(z, enc.gateZ + e.r + 0.9, enc.backZ + 6) : z;
  let hit = Math.abs(e.x - x) > 1e-6 || Math.abs(e.z - z) > 1e-6;
  const was = [e.x, e.z];
  pushOut(L, e, e.r);
  hit ||= Math.hypot(e.x - was[0], e.z - was[1]) > 1e-4;
  e.y = surfaceAt(L, e.x, e.z).height;
  if (surfaceAt(L, e.x, e.z).kind === 'water') e.y = 0.5; // they know how to jump a hole
  const old = e.speed;
  e.speed = Math.hypot(e.vx, e.vz);
  e.stride = (e.stride ?? 0) + dt * (0.8 + e.speed * 0.09);
  e.braking = old - e.speed > 14 * dt;
  return hit;
}
/** Look the way he's going, or at the bear; and lean into the bend. */
function look(e, to, rate, dt) {
  const was = e.yaw;
  e.yaw = turnToward(e.yaw, to, rate * dt);
  e.lean = (e.lean ?? 0) + (clamp((wrapAngle(e.yaw - was) / dt) * e.speed * 0.025, -0.6, 0.6) - (e.lean ?? 0)) * (1 - Math.exp(-7 * dt));
}
/** Round the bear at `ring` metres, each on his own side, and out of each other's way. */
function weave(sim, e, ring, dt) {
  const p = sim.player, a = Math.atan2(e.x - p.x, e.z - p.z) + e.side * 0.65, d = e.def;
  const r = ring + Math.sin(sim.time * 0.9 + e.id) * 2;
  let dx = p.x + Math.sin(a) * r - e.x, dz = p.z + Math.cos(a) * r - e.z;
  const n = Math.hypot(dx, dz) || 1;
  dx /= n;
  dz /= n;
  for (const o of sim.enemies) {
    const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz);
    if (o !== e && od > 0.01 && od < 4) (dx += (ox / od) * (4 - od) * 0.5), (dz += (oz / od) * (4 - od) * 0.5);
  }
  for (const o of sim.level.obstacles) {
    const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz);
    if (od < o.r + e.r + 2) (dx += (ox / od) * 1.2), (dz += (oz / od) * 1.2);
  }
  if (skate(sim, e, dx * d.speed, dz * d.speed, d.accel, dt) && e.t > 0.5) (e.side *= -1), (e.t = Math.min(e.t, e.wait));
  look(e, e.speed > 1.5 ? Math.atan2(e.vx, e.vz) : yawTo(e, p), 6, dt);
}
/** Knocked silly he slides on, spinning slowly. */
function reeling(sim, e, dt) {
  if (!(e.stun > 0)) return false;
  e.stun -= dt;
  if (e.state !== 'reel') enter(e, 'reel');
  skate(sim, e, 0, 0, 5, dt);
  e.yaw = wrapAngle(e.yaw + 5 * dt);
  if (e.stun <= 0) (enter(e, 'skate'), (e.wait = 0.5 + sim.rng()));
  return true;
}
const busy = (sim, e, states) => sim.enemies.filter((o) => o !== e && o.type === e.type && !(o.frozen > 0) && states.includes(o.state)).length;

/** A penguin on the wing: weaves, winds up, and slaps a puck along the ice. Hop over it, or spin it back at him. */
function updateWinger(sim, e, dt) {
  if (reeling(sim, e, dt)) return;
  const p = sim.player, d = e.def;
  if (e.state === 'windup') {
    skate(sim, e, e.vx * 0.9, e.vz * 0.9, 6, dt);
    if (e.t < d.windup - d.fix) look(e, yawTo(e, p), 10, dt);
    if (e.t < d.windup) return;
    const a = e.yaw, s = d.boltSpeed;
    sim.bolts.push({ id: sim.nextId++, kind: 'puck', x: e.x + Math.sin(a) * 0.9, y: e.y + 0.14, z: e.z + Math.cos(a) * 0.9, vx: Math.sin(a) * s, vy: 0, vz: Math.cos(a) * s, t: 0.6, damage: d.boltDamage, from: e.id });
    sim.emit('bolt', { x: e.x, y: e.y + 0.3, z: e.z, id: e.id, kind: 'puck' });
    enter(e, 'follow');
  } else if (e.state === 'follow') {
    skate(sim, e, e.vx, e.vz, 4, dt);
    if (e.t > 0.45) (enter(e, 'skate'), (e.wait = 1.1 + sim.rng() * 1.5), (e.side = sim.rng() < 0.5 ? -1 : 1));
  } else {
    weave(sim, e, 11, dt);
    if (e.t < e.wait || dist(e, p) > 22 || busy(sim, e, ['windup']) > 1) return;
    enter(e, 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

/** A wolf in shoulder pads: he lines the bear up from a long way off and comes in flat out. Missed, he can't stop. */
function updateChecker(sim, e, dt) {
  if (e.state !== 'charge' && e.state !== 'tired' && reeling(sim, e, dt)) return;
  const p = sim.player, d = e.def;
  if (e.state === 'windup') {
    skate(sim, e, 0, 0, 24, dt);
    look(e, yawTo(e, p), 9, dt);
    if (e.t < d.windup) return;
    enter(e, 'charge');
    e.hit = false;
    e.stun = 0;
    sim.emit('lunge', { id: e.id, x: e.x, z: e.z });
  } else if (e.state === 'charge') {
    if (!e.hit) look(e, yawTo(e, p), d.steer, dt);
    const wall = skate(sim, e, Math.sin(e.yaw) * d.lunge, Math.cos(e.yaw) * d.lunge, 60, dt);
    if (!e.hit && dist(e, p) < e.r + p.radius + 0.4 && p.y - e.y < 1.4 && !p.under) {
      e.hit = true;
      if (sim.hurtPlayer(d.damage, e)) {
        p.vx += Math.sin(e.yaw) * 9;
        p.vz += Math.cos(e.yaw) * 9;
        sim.emit('check', { id: e.id, x: (p.x + e.x) / 2, y: p.y + 1.1, z: (p.z + e.z) / 2, on: true });
      }
    }
    if (wall && e.t > 0.2) {
      // Into the boards. Stars.
      enter(e, 'tired');
      e.vx *= -0.25;
      e.vz *= -0.25;
      for (const o of [...sim.level.obstacles]) if (Math.hypot(o.x - e.x, o.z - e.z) < o.r + e.r + 0.4) sim.damageBlock(o, 120);
      sim.emit('boards', { x: e.x, y: e.y, z: e.z, v: d.lunge, id: e.id });
    } else if (e.t > d.chargeTime) (enter(e, 'skate'), (e.wait = 1 + sim.rng() * 1.4));
  } else if (e.state === 'tired') {
    skate(sim, e, 0, 0, 5, dt);
    if (e.t > d.tired) (enter(e, 'skate'), (e.wait = 1 + sim.rng()), (e.stun = 0));
  } else {
    weave(sim, e, 12, dt);
    if (e.t < e.wait || dist(e, p) > 24 || dist(e, p) < 5 || busy(sim, e, ['windup', 'charge'])) return;
    enter(e, 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

/** Is this one covered up against what comes from `from`? */
export const padded = (e, from) => e.type === 'goalie' && !['tired', 'sulk'].includes(e.state) && !(e.frozen > 0) && Math.abs(wrapAngle(Math.atan2(from.x - e.x, from.z - e.z) - e.yaw)) < GOALIE.cover;

/**
 * The goalkeeper. In his pads nothing from in front hurts him much; but he can only be in one place, and a puck in the net
 * hurts him a lot. Come close and he throws himself at the bear, and the net is empty till he has crawled back.
 */
function updateGoalie(sim, e, dt) {
  const p = sim.player, d = e.def, g = sim.level.goals.reduce((a, b) => (Math.abs(b.z - e.z) < Math.abs(a.z - e.z) ? b : a));
  const home = g.z + GOALIE.out;
  e.stun = 0;
  if (e.state === 'sprawl') {
    skate(sim, e, Math.sin(e.yaw) * d.lunge, Math.cos(e.yaw) * d.lunge, 70, dt);
    if (!e.hit && dist(e, p) < e.r + p.radius + 0.5 && p.y - e.y < 1.1) {
      e.hit = true;
      sim.hurtPlayer(d.damage, e);
    }
    if (e.t > d.lungeTime) enter(e, 'tired');
    return;
  }
  if (e.state === 'tired') {
    skate(sim, e, 0, 0, 16, dt);
    if (e.t > d.tired) enter(e, 'skate');
    return;
  }
  if (e.state === 'sulk') {
    // They scored. He hits the ice with his stick, and for a moment he sees nothing else.
    skate(sim, e, 0, 0, 20, dt);
    if (e.t > GOALIE.sulk) (enter(e, 'skate'), (e.wait = 1));
    return;
  }
  // Between the puck and the net, wherever it's headed; or else where the bear would shoot from.
  let tx = g.x + clamp((p.x - g.x) * 0.22, -g.w * 0.75, g.w * 0.75), pace = d.speed;
  for (const o of sim.pucks) {
    if (o.vz >= 0 || o.z < e.z) continue;
    const t = (home - o.z) / o.vz, at = o.x + o.vx * t;
    if (o.t < GOALIE.sees || t > 1.2 || Math.abs(at - g.x) > g.w + 1) continue;
    tx = clamp(at, g.x - g.w, g.x + g.w);
    pace = GOALIE.dash;
  }
  const back = Math.hypot(e.x - tx, e.z - home);
  skate(sim, e, clamp((tx - e.x) * 7, -pace, pace), clamp((home - e.z) * 4, -d.speed, d.speed), back > 4 ? 26 : 70, dt);
  look(e, yawTo(e, p), 7, dt);
  if (e.state === 'windup') {
    if (e.t < d.windup) return;
    if (e.lunges) {
      enter(e, 'sprawl');
      e.hit = false;
      sim.emit('lunge', { id: e.id, x: e.x, z: e.z });
      return;
    }
    // Three, one after another, across the ice.
    if (e.t < d.windup + (e.shot ?? 0) * 0.28) return;
    const a = yawTo(e, p) + ((e.shot ?? 0) - 1) * 0.17, s = d.boltSpeed;
    sim.bolts.push({ id: sim.nextId++, kind: 'puck', x: e.x + Math.sin(a) * 1.8, y: e.y + 0.14, z: e.z + Math.cos(a) * 1.8, vx: Math.sin(a) * s, vy: 0, vz: Math.cos(a) * s, t: 0.6, damage: d.boltDamage, from: e.id });
    sim.emit('bolt', { x: e.x, y: e.y + 0.3, z: e.z, id: e.id, kind: 'puck' });
    e.shot = (e.shot ?? 0) + 1;
    if (e.shot > 2) (enter(e, 'skate'), (e.wait = 1.6 + sim.rng()), (e.shot = 0));
    return;
  }
  if (e.t < e.wait || back > 3) return;
  e.lunges = dist(e, p) < GOALIE.temper && p.z > e.z;
  enter(e, 'windup');
  sim.emit('windup', { id: e.id, kind: e.type });
}

// ── The Ice Grinder ───────────────────────────────────────────────────────
const TURNS = ['rev', 'blow', 'rear'], ANGRY = ['rev', 'donut', 'rear', 'rev', 'blow'];

/**
 * An ice machine gone wrong. It drives rings round the bear and leaves the ice so wet that nothing holds on it; charges
 * till it hits something, and then it's stuck; blows snow in a fan; rears up and slams down, so that a wave runs out
 * through the ice; and, angry, spins on the spot, pucks flying off it.
 */
function updateGrinder(sim, e, dt) {
  const p = sim.player, d = e.def, A = sim.encounter?.arena ?? { x: 0, z: e.z, r: 17 }, angry = e.hp < e.maxHp * 0.5;
  e.stun = 0;
  if (angry && !e.summoned) {
    e.summoned = true;
    sim.emit('enrage', { id: e.id, title: 'He\'s blown a gasket!', text: 'And here comes the team' });
    for (const s of [-1, 1]) sim.spawn({ type: 'winger', x: A.x + s * 15, z: A.z - 20 });
  }
  if (e.wave !== undefined) {
    const was = e.wave, D = Math.hypot(p.x - e.wx, p.z - e.wz);
    e.wave += G.wave * dt;
    if (!e.waved && D < e.wave + 0.4 && D > was - 0.6 && p.y - surfaceAt(sim.level, p.x, p.z).height < G.waveHeight && !p.under) {
      e.waved = true;
      sim.hurtPlayer(G.waveDamage, { x: e.wx, z: e.wz });
    }
    if (e.wave > G.waveReach) e.wave = undefined;
  }
  const bump = (damage) => {
    if (dist(e, p) < e.r + p.radius + 0.35 && p.y - e.y < 2.2 && !p.under) sim.hurtPlayer(damage, e);
  };
  const wet = () => {
    // Water runs out behind him.
    const x = e.x - Math.sin(e.yaw) * 2.6, z = e.z - Math.cos(e.yaw) * 2.6, last = sim.slicks.at(-1);
    if (last && Math.hypot(last.x - x, last.z - z) < 1.3) return;
    sim.slicks.push({ id: sim.nextId++, x, z, r: 1.7, t: 0, yaw: e.yaw });
    sim.emit('slick', { x, z, yaw: e.yaw });
  };
  const next = () => {
    enter(e, 'drive');
    e.wait = G.rest * (angry ? 0.6 : 1) * (0.8 + sim.rng() * 0.4);
  };
  switch (e.state) {
    case 'rev':
      // Smoke, a roar, and the whole thing shaking.
      skate(sim, e, 0, 0, 30, dt);
      look(e, yawTo(e, p), 4.5, dt);
      if (e.t < d.windup * (angry ? 0.75 : 1)) return;
      enter(e, 'charge');
      sim.emit('grind', { id: e.id, x: e.x, y: e.y, z: e.z });
      break;
    case 'charge': {
      look(e, yawTo(e, p), e.t < 0.7 ? G.steer : 0.1, dt);
      const s = G.charge * (angry ? 1.12 : 1);
      for (const o of [...sim.level.obstacles]) if (Number.isFinite(o.hp) && Math.hypot(o.x - e.x, o.z - e.z) < o.r + e.r + 0.7) {
        sim.damageBlock(o, 1e4);
        crash(sim, e);
        return;
      }
      const wall = skate(sim, e, Math.sin(e.yaw) * s, Math.cos(e.yaw) * s, 45, dt);
      wet();
      bump(d.damage);
      if ((wall && e.t > 0.25) || e.t > 3.5) crash(sim, e);
      break;
    }
    case 'tired':
      skate(sim, e, 0, 0, 40, dt);
      if (e.t > (angry ? G.stuck * 0.85 : G.stuck)) next();
      break;
    case 'blow':
      skate(sim, e, 0, 0, 20, dt);
      e.shots ??= 0;
      if (e.t < G.aim) {
        look(e, yawTo(e, p), 5, dt);
        e.side = Math.sign(wrapAngle(yawTo(e, { x: p.x + p.vx, z: p.z + p.vz }) - e.yaw)) || 1;
        return;
      }
      // Across from one side to the other, starting ahead of him: turn back, or go under it in a rush.
      if (e.t > G.aim + e.shots * G.blowGap) {
        const a = e.yaw + e.side * G.fan * (1 - (2 * e.shots) / (G.blows - 1)), s = G.blowSpeed;
        sim.bolts.push({ id: sim.nextId++, snow: true, x: e.x + Math.sin(a) * 3, y: e.y + 2.6, z: e.z + Math.cos(a) * 3, vx: Math.sin(a) * s, vy: 2.2, vz: Math.cos(a) * s, g: 7, t: 0, damage: G.blowDamage });
        if (e.shots % 3 === 0) sim.emit('blow', { id: e.id, x: e.x + Math.sin(a) * 3, y: e.y + 2.6, z: e.z + Math.cos(a) * 3, yaw: a });
        e.shots++;
      }
      if (e.shots < G.blows) return;
      e.shots = 0;
      next();
      break;
    case 'rear':
      skate(sim, e, 0, 0, 30, dt);
      look(e, yawTo(e, p), 3, dt);
      if (e.t < G.rear) return;
      Object.assign(e, { wave: 0, waved: false, wx: e.x + Math.sin(e.yaw) * 1.5, wz: e.z + Math.cos(e.yaw) * 1.5 });
      sim.emit('iceSlam', { id: e.id, x: e.wx, y: e.y, z: e.wz, r: G.waveReach, time: G.waveReach / G.wave });
      if (angry && !e.again) return void ((e.again = true), (e.t = G.rear * 0.35));
      e.again = false;
      next();
      break;
    case 'donut': {
      skate(sim, e, clamp(A.x - e.x, -5, 5), clamp(A.z - 4 - e.z, -5, 5), 30, dt);
      const k = Math.min(1, e.t / G.spinUp);
      e.yaw = wrapAngle(e.yaw + (2 + 8 * k) * dt);
      wet();
      bump(16);
      e.shots ??= 0;
      if (k === 1 && e.t > G.spinUp + e.shots * 0.13) {
        const a = e.yaw, s = G.puckSpeed;
        sim.bolts.push({ id: sim.nextId++, kind: 'puck', x: e.x + Math.sin(a) * 3, y: e.y + 0.14, z: e.z + Math.cos(a) * 3, vx: Math.sin(a) * s, vy: 0, vz: Math.cos(a) * s, t: 0, damage: G.puckDamage, from: e.id });
        if (e.shots % 2 === 0) sim.emit('bolt', { x: e.x, y: e.y + 0.3, z: e.z, id: e.id, kind: 'puck' });
        e.shots++;
      }
      if (e.t < G.spinUp + G.spin) return;
      e.shots = 0;
      enter(e, 'tired');
      sim.emit('dizzy', { id: e.id, x: e.x, y: e.y + 2, z: e.z });
      break;
    }
    default: {
      // Round the far side of the arena, where the camera can see him.
      const a = sim.time * 0.55 * e.side, x = A.x + Math.sin(a) * 13, z = Math.min(A.z - 5 + Math.cos(a * 2) * 9, p.z - 7);
      const to = Math.atan2(x - e.x, z - e.z), far = Math.hypot(x - e.x, z - e.z), s = d.speed * Math.min(1, far / 4);
      look(e, to, 2.2, dt);
      if (skate(sim, e, Math.sin(e.yaw) * s, Math.cos(e.yaw) * s, 16, dt) && e.t > 0.6) e.side *= -1;
      wet();
      bump(12);
      if (e.t < e.wait) return;
      const turns = angry ? ANGRY : TURNS;
      enter(e, turns[e.attacks++ % turns.length]);
      e.shots = 0;
      sim.emit(e.state === 'rev' ? 'rev' : 'windup', { id: e.id, kind: e.type, x: e.x, y: e.y, z: e.z });
    }
  }
}
function crash(sim, e) {
  enter(e, 'tired');
  e.vx = -Math.sin(e.yaw) * 5;
  e.vz = -Math.cos(e.yaw) * 5;
  sim.emit('crunch', { id: e.id, x: e.x + Math.sin(e.yaw) * e.r, y: e.y, z: e.z + Math.cos(e.yaw) * e.r });
}

export const updateLakeBeast = (sim, e, dt) => {
  e.vx ??= 0;
  e.vz ??= 0;
  ({ winger: updateWinger, checker: updateChecker, goalie: updateGoalie, grinder: updateGrinder })[e.type](sim, e, dt);
};
