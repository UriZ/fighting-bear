// The Moon: getting there, coming down, and driving about on it.
// Getting there he is in `p.voyage`, whose `phase` runs: launch → cruise (bang on the way) → swing → down → landed.
// On the ground he drives the buggy (`p.buggy`), or walks. Everything there falls at MOON.gravity.
import { approach, clamp, lerp, smoothstep, turnToward, wrapAngle } from './math.js';
import { courseX } from './slope.js';
import { bounce, scoreTrick } from './ride.js';
import { gravityAt, landHeight, onMoon } from './world.js';
import { rilleAt } from './moonland.js';
import { BUGGY, MOON, PLAYER, RIDE } from './tuning.js';
import { MOONWAY as WAY } from '../levels/level13.js';

const TAU = Math.PI * 2;
/** 3, 2, 1 on the pad: when, in seconds into the launch, and what is called out. */
export const COUNT = [[0, 3], [0.8, 2], [1.6, 1], [MOON.lift, 0]];
/** How far up the rocket is `t` seconds into the launch: slowly off the pad, then faster and faster. */
export const climb = (t) => 2.6 * Math.max(0, t - MOON.lift) ** 2.35;

/** Climb aboard whatever is there: the ship on the ice or out in space, the buggy on the Moon. */
export function boardMoon(sim, fresh) {
  const p = sim.player, L = sim.level;
  sim.pickups = sim.pickups.filter((o) => !o.board);
  Object.assign(p, { vx: 0, vy: 0, vz: 0, heading: Math.PI, yaw: Math.PI, voyage: null, buggy: false });
  if (onMoon(L, p.z) && p.z > WAY.down + 30) p.z = WAY.down;
  if (!onMoon(L, p.z)) {
    p.voyage = fresh
      ? { phase: 'launch', t: 0, spin: 0, tilt: 0, next: 0 }
      : { phase: 'cruise', t: 0, spin: 0, tilt: 0, next: (L.rings ?? []).filter((r) => r[2] >= p.z).length, blown: p.z <= WAY.bang, since: 9, leak: p.z };
    p.grounded = fresh;
    if (!fresh) Object.assign(p, { y: MOON.middle, x: 0, vz: -MOON.cruise });
  } else if (sim.cleared === 0 && p.z > WAY.land + 20) goDown(sim);
  else Object.assign(p, { buggy: true, grounded: true, vz: fresh ? 0 : -BUGGY.slow, y: landHeight(L, p.x, p.z), squash: 0 });
}

// ── The way there ─────────────────────────────────────────────────────────
function goDown(sim) {
  const p = sim.player, L = sim.level;
  p.voyage = { phase: 'down', t: 0, thrust: 0, tiltX: 0, tiltZ: 0, spin: 0, blown: true };
  Object.assign(p, { x: L.moon.land.x - 15, z: WAY.down, y: landHeight(L, 0, WAY.land) + MOON.height, vx: 3.5, vy: -1.5, vz: -2, grounded: false });
  sim.emit('goDown', {});
}

function updateVoyage(sim, dt, input) {
  const p = sim.player, L = sim.level, v = p.voyage, was = v.t;
  v.t += dt;
  p.heading = p.yaw = Math.PI;
  p.lean = 0;
  p.firing = false;
  const mx = clamp(input.moveX, -1, 1), mz = clamp(input.moveZ, -1, 1);

  if (v.phase === 'launch') {
    const pad = L.pads[0], ground = landHeight(L, pad.x, pad.z), k = 1 - Math.exp(-7 * dt);
    [p.x, p.z] = [lerp(p.x, pad.x, k), lerp(p.z, pad.z, k)];
    p.vx = p.vz = 0;
    p.vy = (climb(v.t) - climb(was)) / dt;
    p.y = ground + climb(v.t);
    p.grounded = v.t < MOON.lift;
    p.invuln = 1;
    for (const [at, n] of COUNT) if (was <= at && v.t > at) sim.emit('countdown', { n, x: p.x, y: p.y, z: p.z });
    if (was < MOON.staged && v.t >= MOON.staged) sim.emit('staging', { x: p.x, y: p.y, z: p.z });
    if (v.t < MOON.launch) return;
    Object.assign(v, { phase: 'cruise', t: 0, since: 0 });
    Object.assign(p, { x: 0, y: MOON.middle, z: WAY.out, vx: 0, vy: 0, vz: -MOON.cruise, grounded: false });
    sim.emit('space', {});
    return;
  }

  if (v.phase === 'cruise') {
    const up = clamp(-mz + (input.rise ?? 0), -1, 1);
    v.since = (v.since ?? 0) + dt;
    if (!v.blown && p.z < WAY.bang) {
      Object.assign(v, { blown: true, since: 0, spin: 1 });
      p.invuln = Math.max(p.invuln, MOON.stun);
      sim.emit('bang', { x: p.x, y: p.y, z: p.z });
    }
    // Knocked spinning, he has hardly any say in it at first; then he gets it back under control.
    const say = v.blown ? smoothstep(0.7, MOON.stun, v.since) : 1;
    v.spin = v.blown ? 1 - smoothstep(0.4, MOON.stun + 1, v.since) : 0;
    // The leak pushes the ship about, now this way and now that, and dies away as the tank empties.
    const a = p.z * 0.021 + 0.8, push = v.blown ? MOON.leak * smoothstep(0, 1, v.since) * smoothstep(WAY.far + 20, WAY.far + 130, p.z) : 0;
    v.leakX = Math.cos(a) * push;
    v.leakY = Math.sin(a * 1.3) * push * 0.7;
    const k = 1 - Math.exp(-MOON.grip * dt);
    p.vx += (mx * MOON.steer * say + v.leakX - p.vx) * k;
    p.vy += (up * MOON.steer * 0.85 * say + v.leakY - p.vy) * k;
    p.vz = approach(p.vz, -MOON.cruise, 10 * dt);
    p.x = clamp(p.x + p.vx * dt, -MOON.wide, MOON.wide);
    p.y = clamp(p.y + p.vy * dt, MOON.low, MOON.high);
    p.z += p.vz * dt;
    if (Math.abs(p.x) >= MOON.wide) p.vx = 0;
    if (p.y <= MOON.low || p.y >= MOON.high) p.vy = 0;
    v.thrustX = mx * say;
    v.thrustY = up * say;
    p.lean = clamp(p.vx / MOON.steer, -1, 1);
    const ring = L.rings[v.next];
    if (ring && p.z <= ring[2]) {
      const hit = Math.hypot(p.x - ring[0], p.y - ring[1]) < MOON.ring;
      if (hit) {
        sim.score += MOON.ringPoints;
        p.hp = Math.min(PLAYER.hp, p.hp + MOON.ringHeal);
      }
      sim.emit(hit ? 'guide' : 'guideMissed', { n: v.next, x: ring[0], y: ring[1], z: ring[2] });
      v.next++;
    }
    v.hit ??= [];
    L.debris.forEach(([x, y, z, r], i) => {
      if (v.hit.includes(i) || Math.abs(z - p.z) > r + 1.6 || Math.hypot(x - p.x, y - p.y) > r + 1.1) return;
      v.hit.push(i);
      p.vx += Math.sign(p.x - x || 1) * 5;
      p.vy += Math.sign(p.y - y || 1) * 3;
      sim.emit('clang', { x, y, z, n: i });
      sim.hurtPlayer(MOON.debris, { x, z });
    });
    if (p.z > WAY.far) return;
    Object.assign(v, { phase: 'swing', t: 0, undocked: false });
    sim.emit('swing', {});
    return;
  }

  if (v.phase === 'swing') {
    // Round behind the Moon in the dark, and then the lander lets go. Nothing for him to do but look.
    const k = 1 - Math.exp(-1.5 * dt);
    p.vx = -p.x * 1.2;
    p.vy = (MOON.middle - p.y) * 1.2;
    p.x += (0 - p.x) * k;
    p.y += (MOON.middle - p.y) * k;
    p.z = lerp(WAY.far, L.moon.from + 30, clamp(v.t / MOON.swing, 0, 1));
    p.vz = -(WAY.far - L.moon.from - 30) / MOON.swing;
    p.invuln = 1;
    v.spin = v.thrustX = v.thrustY = 0;
    if (!v.undocked && v.t >= MOON.undock) {
      v.undocked = true;
      sim.emit('undock', { x: p.x, y: p.y, z: p.z });
    }
    if (v.t >= MOON.swing) goDown(sim);
    return;
  }

  if (v.phase === 'down') {
    // The lander: its engine only pushes up, so he lets it sink and catches it. Little jets slide it about.
    const burn = (input.rise ?? 0) > 0 || input.jump ? 1 : 0, pad = L.moon.land;
    v.thrust += (burn - v.thrust) * (1 - Math.exp(-9 * dt));
    p.vy = clamp(p.vy + (v.thrust * MOON.burn - MOON.sink) * dt, -MOON.fall, 5);
    p.vx = approach(p.vx, mx * MOON.slide, (mx ? 7 : 4) * dt);
    p.vz = approach(p.vz, mz * MOON.slide, (mz ? 7 : 4) * dt);
    v.tiltX += (clamp(p.vx - 0, -7, 7) * 0.035 + mx * 0.14 - v.tiltX) * (1 - Math.exp(-4 * dt));
    v.tiltZ += (clamp(p.vz - 0, -7, 7) * 0.035 + mz * 0.14 - v.tiltZ) * (1 - Math.exp(-4 * dt));
    p.x = clamp(p.x + p.vx * dt, pad.x - 24, pad.x + 24);
    p.z = clamp(p.z + p.vz * dt, pad.z - 26, pad.z + 42);
    p.y = Math.min(p.y + p.vy * dt, landHeight(L, pad.x, pad.z) + MOON.height + 6);
    const ground = landHeight(L, p.x, p.z);
    v.up = p.y - ground;
    if (v.up > 0) return;
    const speed = Math.hypot(p.vx * 0.5, p.vy, p.vz * 0.5), off = Math.hypot(p.x - pad.x, p.z - pad.z);
    const grade = speed < MOON.soft ? 'perfect' : speed < MOON.bump ? 'soft' : 'hard';
    const points = { perfect: 300, soft: 150, hard: 0 }[grade] + (off < 5 ? 200 : 0);
    sim.score += points;
    // It hurts, but it never ends the trip: he has come too far for that.
    if (grade === 'hard') p.hp = Math.max(15, p.hp - MOON.hurt * clamp((speed - MOON.bump) / 5, 0.4, 1));
    Object.assign(p, { vx: 0, vy: 0, vz: 0, y: ground, grounded: true });
    Object.assign(v, { phase: 'landed', t: 0, thrust: 0, grade });
    sim.emit('touchdownMoon', { grade, points, bull: off < 5, x: p.x, y: ground, z: p.z });
    return;
  }

  // Landed: the dust settles, the hatch opens, and down the ladder he hops.
  p.invuln = 1;
  v.tiltX *= Math.exp(-6 * dt);
  v.tiltZ *= Math.exp(-6 * dt);
  if (v.t < MOON.out) return;
  parkLander(sim, { x: p.x, z: p.z });
  Object.assign(p, { riding: false, voyage: null, x: p.x + 3.6, z: p.z - 1.2, vy: 2.6, grounded: false });
  p.y = landHeight(L, p.x, p.z) + 1.4;
  sim.emit('dismount', { x: p.x, z: p.z });
}

/** The lander stays where it came down, and is solid. */
export function parkLander(sim, at = sim.lander) {
  if (!at) return;
  sim.lander = at;
  sim.level.obstacles.push({ id: 'lander', kind: 'lander', look: 'lander', x: at.x, z: at.z, r: 2.5, w: 5, d: 5, h: 7, y: landHeight(sim.level, at.x, at.z), hp: Infinity, maxHp: Infinity });
}
/** With the welcome party beaten, the buggy folds out of the side of the lander. */
export function unfoldBuggy(sim) {
  const at = sim.lander ?? WAY_LAND, z = Math.min(at.z - 6, -930), x = at.x + 5;
  sim.pickups.push({ id: 'board', board: true, ride: 'buggy', x, z });
  sim.emit('unfold', { x, z, y: landHeight(sim.level, x, z) });
}
const WAY_LAND = { x: 0, z: WAY.land };

// ── The buggy ─────────────────────────────────────────────────────────────
/** Seconds until he comes down, by looking along the arc. */
export function moonAirTime(sim, p) {
  const g = gravityAt(sim.level, p.z);
  for (let t = 0.1; t < 7; t += 0.1) if (p.y + p.vy * t - (g * t * t) / 2 < landHeight(sim.level, p.x + p.vx * t, p.z + p.vz * t)) return t;
  return 7;
}
function leave(sim, p) {
  Object.assign(p, { grounded: false, airT: 0, airLeft: moonAirTime(sim, p), jumpZ: p.z, jumpX: p.x });
  if (p.airLeft > 1) sim.emit('air', { time: p.airLeft });
}

/** Wheels down again: count up the tricks, and bounce on the springs. */
function touch(sim, p, ground) {
  const fall = -p.vy, tr = p.trick, count = { spins: 0, backs: 0, fronts: 0, grab: p.grabbed, air: p.airT / 2 };
  for (const d of p.done) count[d]++;
  const part = tr ? tr.turn / TAU : 0;
  if (part > 0.6) count[tr.kind]++;
  const wobble = part > 0.3 && part <= 0.6, far = Math.hypot(p.x - p.jumpX, p.z - p.jumpZ);
  const trick = wobble ? null : scoreTrick(count);
  if (wobble) {
    p.vx *= 0.6;
    p.vz *= 0.6;
    sim.emit('wobble');
  } else if (trick) {
    // Long jumps are worth telling him about.
    const long = far > 30 ? Math.round(far) : 0;
    sim.score += trick.points + long;
    p.boost = RIDE.boostTime;
    p.hp = Math.min(PLAYER.hp, p.hp + RIDE.trickHeal);
    sim.emit('trick', { name: long ? `${trick.name}, ${long} metres` : trick.name, points: trick.points + long });
  }
  if (p.airT > 0.3) sim.emit('land', { hard: clamp(fall / 9, 0, 1), buggy: true });
  Object.assign(p, { y: ground, spin: 0, flip: 0, trick: null, done: [], grab: 0, grabbed: false, squash: clamp(fall / 9, 0, 1) });
  // One soft bounce off a good drop, then she sticks.
  if (fall > 5 && !p.bounced) {
    p.bounced = true;
    p.vy = fall * BUGGY.bounce;
    Object.assign(p, { airT: 0, airLeft: 0.3 });
    return;
  }
  Object.assign(p, { grounded: true, bounced: false, vy: 0, airT: 0, airLeft: 0 });
}

function drive(sim, dt, input) {
  const p = sim.player, L = sim.level, g = gravityAt(L, p.z);
  const mx = clamp(input.moveX, -1, 1), mz = clamp(input.moveZ, -1, 1), arena = sim.active ? sim.encounter.arena : null;
  p.boost = Math.max(0, p.boost - dt);
  p.squash = (p.squash ?? 0) * Math.exp(-5 * dt);
  if (input.dash && p.dashCd <= 0) {
    p.dashCd = RIDE.dashCooldown;
    p.boost = Math.max(p.boost, RIDE.dashTime + 0.3);
    p.invuln = Math.max(p.invuln, 0.35);
    // Up in the air the rocket at the back carries him further.
    if (!p.grounded) {
      p.vx += Math.sin(p.heading) * 4;
      p.vz += Math.cos(p.heading) * 4;
      p.vy = Math.max(p.vy, 0) + 1.2;
      p.airLeft = moonAirTime(sim, p);
    }
    sim.emit('dash');
  }
  const mid = courseX(L, p.z), bend = (courseX(L, p.z - 1) - mid) * -1, was = p.heading;
  // Where he steers, and how fast he wants to go.
  // Nearly there: she slows down by herself, and keeps her wheels on the ground.
  const home = !sim.encounter && p.z < L.rideEnd + 16;
  let want, way;
  if (arena) {
    const len = Math.min(1, Math.hypot(mx, mz));
    way = len > 0.15 ? Math.atan2(mx, mz) : p.heading;
    want = p.boost > 0 ? BUGGY.boost : len > 0.15 ? BUGGY.cruise * len : 0;
  } else {
    way = Math.atan2(-bend, -1) - mx * BUGGY.swerve;
    want = p.boost > 0 ? BUGGY.boost : mz < -0.3 ? BUGGY.fast : mz > 0.3 ? BUGGY.slow : BUGGY.cruise;
    if (home) want = Math.min(want, BUGGY.slow);
  }
  if (p.grounded) {
    p.heading = turnToward(p.heading, way, BUGGY.turn * dt);
    const s = Math.sin(p.heading), c = Math.cos(p.heading), on = p.vx * s + p.vz * c, slip = p.vx * c - p.vz * s;
    const go = approach(on, want, (on > want ? BUGGY.brake : BUGGY.push * (p.boost > 0 ? 2.4 : 1)) * dt), side = slip * Math.exp(-BUGGY.grip * dt);
    p.vx = s * go + c * side;
    p.vz = c * go - s * side;
    p.slip = side;
    if (input.jump && !home) {
      p.vy = Math.max(p.vy, 0) + BUGGY.hop;
      p.y += 0.05;
      sim.emit('jump');
      leave(sim, p);
    }
  } else {
    p.airT += dt;
    p.airLeft -= dt;
    p.slip = 0;
    if (!arena) p.vx = approach(p.vx, -bend * p.vz * -1 + mx * BUGGY.float, 7 * dt);
    else {
      p.vx = approach(p.vx, p.vx + mx * 5, 5 * dt);
      p.vz = approach(p.vz, p.vz + mz * 5, 5 * dt);
    }
    if (p.trick) {
      const tr = p.trick;
      tr.turn += BUGGY.spin * dt;
      if (tr.turn >= TAU) {
        p.done.push(tr.kind);
        p.trick = null;
        p.spin = p.flip = 0;
      } else if (tr.kind === 'spins') p.spin = tr.turn * tr.dir;
      else p.flip = tr.turn * tr.dir;
    } else if (!arena && p.airT > 0.12 && p.airLeft > TAU / BUGGY.spin - 0.15) {
      if (Math.abs(mz) > 0.5) p.trick = { kind: mz > 0 ? 'backs' : 'fronts', dir: mz > 0 ? -1 : 1, turn: 0 };
      else if (Math.abs(mx) > 0.5) p.trick = { kind: 'spins', dir: -Math.sign(mx), turn: 0 };
    }
    if (input.claw && p.airLeft > 0.5) [p.grab, p.grabbed] = [0.7, true];
    p.grab = Math.max(0, p.grab - dt);
  }

  p.vy -= g * dt;
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  p.y += p.vy * dt;
  if (arena) {
    const ax = p.x - arena.x, az = p.z - arena.z, d = Math.hypot(ax, az), max = arena.r - 1.5;
    if (d > max) {
      [p.x, p.z] = [arena.x + (ax / d) * max, arena.z + (az / d) * max];
      const out = (p.vx * ax + p.vz * az) / d;
      if (out > 0) [p.vx, p.vz] = [p.vx - (ax / d) * out, p.vz - (az / d) * out];
    }
  } else {
    const off = p.x - courseX(L, p.z);
    if (Math.abs(off) > L.halfWidth) {
      p.x -= off - Math.sign(off) * L.halfWidth;
      if (p.vx * off > 0) p.vx *= 0.5;
    }
    // Never back the way he came.
    if (sim.encounter && sim.cleared > 0) p.z = Math.min(p.z, (L.encounters[sim.cleared - 1].gateZ ?? 0) + 34);
  }

  for (const b of [...L.obstacles]) {
    if (Math.abs(b.z - p.z) > b.r + 3 || Math.hypot(b.x - p.x, b.z - p.z) > b.r + 1.3 || p.y > b.y + b.h) continue;
    if (b.kind === 'lander') {
      bounce(sim, b);
      continue;
    }
    // Rocks weigh next to nothing here: he goes through them, but it knocks him about.
    sim.damageBlock(b, 1e4, false);
    if (p.boost > 0) continue;
    sim.hurtPlayer(BUGGY.crash, { x: p.x, z: p.z });
    [p.vx, p.vz] = [p.vx * 0.6, p.vz * 0.6];
  }
  // And he runs them down.
  for (const e of sim.enemies) {
    if (e.hp <= 0 || e.def.boss || e.def.flies || e.rammed > sim.time) continue;
    const ex = e.x - p.x, ez = e.z - p.z, d = Math.hypot(ex, ez) || 1, speed = Math.hypot(p.vx, p.vz);
    if (d > e.r + BUGGY.reach || Math.abs(e.y - p.y) > 2 || speed < 7) continue;
    e.rammed = sim.time + 0.7;
    sim.emit('ram', { id: e.id, x: e.x, y: e.y + 0.8, z: e.z });
    sim.damage(e, BUGGY.ram, { kx: (ex / d) * 14 + p.vx * 0.5, kz: (ez / d) * 14 + p.vz * 0.5 });
    p.invuln = Math.max(p.invuln, 0.25);
  }

  // The ground under the wheels, or not.
  const ground = landHeight(L, p.x, p.z), gap = p.y - ground, deep = rilleAt(L, p.x, p.z);
  if (deep > 2 && ground + deep - p.y > 3) {
    // Down in a rille: the rocket kicks in and lifts him out the far side.
    if (p.vy < BUGGY.jetOut * 0.5) {
      sim.hurtPlayer(BUGGY.fallHurt, { x: p.x, z: p.z + 1 });
      sim.emit('jetOut', { x: p.x, y: p.y, z: p.z });
      Object.assign(p, { vy: BUGGY.jetOut, vz: -14, grounded: false, trick: null, spin: 0, flip: 0, done: [], airT: 0, airLeft: 0, boost: 0.6, jumpX: p.x, jumpZ: p.z });
      p.y = Math.max(p.y, ground + 0.1);
    }
  } else if (p.grounded) {
    const rise = (ground - (p.floor ?? ground)) / dt, fell = p.vy; // as fast as the ground came up under him
    if (gap > BUGGY.stick || (gap > 0.02 && fell > 2.2)) leave(sim, p);
    else {
      p.y = ground;
      // (Off a ramp's lip the ground drops away at once, and what he had is what throws him.)
      p.vy = clamp(rise, -6, 10.5);
    }
  } else if (gap <= 0) touch(sim, p, ground);
  p.floor = ground;
  if (p.grounded || gap < 4) {
    const e = 0.9, x0 = p.x, z0 = p.z;
    p.tiltX = clamp((landHeight(L, x0 + e, z0) - landHeight(L, x0 - e, z0)) / (2 * e), -0.9, 0.9);
    p.tiltZ = clamp((landHeight(L, x0, z0 + e) - landHeight(L, x0, z0 - e)) / (2 * e), -0.9, 0.9);
  }
  p.lean += (clamp(-wrapAngle(p.heading - was) / dt / BUGGY.turn, -1, 1) - p.lean) * (1 - Math.exp(-8 * dt));
  if (!input.aiming && !input.fire && !input.blast) p.yaw = p.heading;
  // (However high he comes over the line, he never flies on into the dome.)
  if (p.z < L.rideEnd && !sim.encounter && (p.grounded || p.z < L.rideEnd - 5)) {
    Object.assign(p, { riding: false, buggy: false, vx: 0, vz: 0, vy: 0, spin: 0, flip: 0, trick: null });
    sim.emit('dismount', { x: p.x, z: p.z });
  }
}

/** One step on the way there, or in the buggy. */
export function updateMoon(sim, dt, input) {
  if (sim.player.voyage) return updateVoyage(sim, dt, input);
  drive(sim, dt, input);
}
