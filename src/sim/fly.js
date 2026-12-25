// The sea plane. It flies itself forward; he steers, climbs and dives, loops the loop and rolls.
import { approach, clamp, turnToward, wrapAngle } from './math.js';
import { courseX, laneHalf, seaHeight } from './sea.js';
import { landHeight } from './world.js';
import { CATCH, FLY, PLAYER, RIDE, takeoffTime } from './tuning.js';
import { bounce } from './ride.js';
import { stowGuns } from './guns.js';
import { updateDuck } from './plunge.js';

const TAU = Math.PI * 2;
/** The rocket's launch: 3, 2, 1 on the pad, lift-off, and the climb to `height`. Times are seconds into the launch. */
export const LAUNCH = { count: [[0, 3], [0.8, 2], [1.6, 1], [2.4, 0]], lift: 2.4, height: FLY.top - 2 };
/** How far up the climb he is, 0 until lift-off, for `k` of the way through the launch. */
export const launchRise = (k) => {
  const x = Math.min(1, Math.max(0, (k * FLY.launch - LAUNCH.lift) / (FLY.launch - LAUNCH.lift)));
  return x * x * (3 - 2 * x);
};

const smoother = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
/** Where the catch is at, `t` seconds in: 'in', 'drop', 'grab', 'hold' or 'done', and how far through it (0-1). */
export function catchPhase(t) {
  let at = t;
  for (const [name, len] of [['in', CATCH.flyIn], ['drop', CATCH.drop], ['grab', CATCH.grab], ['hold', CATCH.hold]]) {
    if (at < len) return { name, k: at / len };
    at -= len;
  }
  return { name: 'done', k: 1 };
}

/**
 * Coming in to land on Mars: the controls are the rocket's now. It slows to a stop over the tower as it climbs and
 * flips upright, drops tail first with its engine burning to a stop between the tower's arms, which close on it,
 * and then he climbs down.
 */
function updateCatch(sim, dt) {
  const p = sim.player, L = sim.level, c = p.catching, C = L.catch;
  const ground = landHeight(L, C.x, C.z);
  c.t += dt;
  const ph = catchPhase(c.t), k = ph.k;
  const was = { x: p.x, y: p.y, z: p.z };
  if (ph.name === 'in') {
    // Slowing evenly to a stop right over the tower: it covers half what it would have at full speed.
    p.z = c.z0 + c.vz0 * CATCH.flyIn * (k - (k * k) / 2);
    p.x = c.x0 + (C.x - c.x0) * smoother(k);
    p.y = c.y0 + (ground + CATCH.high - c.y0) * smoother(k);
    c.upright = smoother((k - 0.45) / 0.55);
  } else if (ph.name === 'drop') {
    // A fall, then the burn that stops it dead with its tail just above where the arms will close.
    [p.x, p.z] = [C.x, C.z];
    p.y = ground + CATCH.high - (CATCH.high - CATCH.hang) * smoother(k);
    c.upright = 1;
    c.burn = k > 0.35 ? 1 : 0.3;
  } else {
    [p.x, p.z] = [C.x, C.z];
    // Caught: it drops onto the arms and bobs once.
    const dip = ph.name === 'grab' ? Math.sin(k * Math.PI) * 0.35 : 0;
    p.y = ground + CATCH.hang - dip;
    c.upright = 1;
    c.burn = ph.name === 'grab' ? 0.2 * (1 - k) : 0;
    if (ph.name === 'grab' && !c.caught && k > 0.4) {
      c.caught = true;
      sim.emit('caught', { x: C.x, y: p.y, z: C.z });
    }
  }
  p.vx = (p.x - was.x) / dt;
  p.vy = (p.y - was.y) / dt;
  p.vz = (p.z - was.z) / dt;
  p.heading = Math.PI;
  p.yaw = p.heading;
  p.pitch = 0;
  p.lean += -p.lean * (1 - Math.exp(-6 * dt));
  p.invuln = Math.max(p.invuln, 0.5);
  p.grounded = false;
  if (ph.name === 'done') {
    // Down the tower's ladder, and onto Mars beside it.
    sim.level.caughtRocket = { x: C.x, y: p.y, z: C.z };
    Object.assign(p, { riding: false, flying: false, landing: false, catching: null, vx: 0, vy: 0, vz: 0, grounded: true });
    p.x = C.x + C.tower - 1.6;
    p.z = C.z - 2.6;
    p.y = landHeight(L, p.x, p.z);
    stowGuns(sim);
    sim.emit('dismount', { x: p.x, z: p.z, caught: true });
  }
}

/** One step in the air, or on the water before take-off and after landing. */
export function updateFlight(sim, dt, input) {
  const p = sim.player, L = sim.level;
  if (p.catching) return updateCatch(sim, dt);
  // Over Mars, once he's close enough to the tower to slow to a stop over it, the rocket comes in to be caught.
  if (L.catch && p.takeoff >= takeoffTime(L) && !p.loop && !(p.roll > 0) && p.z < L.catch.z - (p.vz * CATCH.flyIn) / 2 && p.z > L.catch.z) {
    // Its speed in: just what brings it to a stop right over the tower.
    p.catching = { t: 0, x0: p.x, y0: p.y, z0: p.z, vz0: (-2 * (p.z - L.catch.z)) / CATCH.flyIn, upright: 0, burn: 0, caught: false };
    p.boost = 0;
    p.landing = true;
    sim.emit('catchStart', { x: L.catch.x, z: L.catch.z });
    return updateCatch(sim, dt);
  }
  const mx = clamp(input.moveX, -1, 1), up = clamp(-input.moveZ + (input.rise ?? 0), -1, 1);
  const arena = sim.active ? sim.encounter.arena : null;
  const was = p.heading, T = takeoffTime(L);
  p.boost = Math.max(0, p.boost - dt);
  const ready = p.takeoff >= T && !p.landing;

  // Shift: a barrel roll, quick enough to slip past whatever was coming.
  if (input.dash && p.dashCd <= 0 && ready) {
    p.dashCd = RIDE.dashCooldown;
    p.boost = Math.max(p.boost, RIDE.dashTime);
    p.invuln = Math.max(p.invuln, FLY.roll);
    p.roll = 1e-6;
    p.rollDir = mx > 0.2 ? 1 : mx < -0.2 ? -1 : -(p.rollDir ?? 1);
    sim.emit('dash');
  }
  if (p.roll > 0 && (p.roll += dt / FLY.roll) >= 1) {
    p.roll = 0;
    sim.score += FLY.rollPoints;
    sim.emit('trick', { name: 'Barrel roll', points: FLY.rollPoints });
  }
  // Space: round the loop.
  if (input.jump && !p.loop && ready) {
    p.loop = 1e-6;
    p.loopY = Math.min(p.y, FLY.top - 2 * FLY.loopR);
    sim.emit('jump');
  }

  // Heading and speed.
  let speed = p.boost > 0 ? FLY.boost : FLY.speed;
  if (p.takeoff < T) speed *= L.space ? launchRise(p.takeoff / T) ** 3 : 0.3 + 0.7 * (p.takeoff / T);
  if (p.landing) speed = Math.max(9, speed * clamp((p.z - L.rideEnd) / FLY.approach, 0.4, 1));
  if (arena) {
    // In the open sky he banks round; near the edge she turns herself back in.
    p.heading -= mx * FLY.turn * dt;
    const ax = p.x - arena.x, az = p.z - arena.z, d = Math.hypot(ax, az);
    if (d > arena.r - FLY.edge) p.heading = turnToward(p.heading, Math.atan2(-ax, -az), FLY.turn * 0.9 * dt * ((d - arena.r + FLY.edge) / FLY.edge));
    p.vx = approach(p.vx, Math.sin(p.heading) * speed, 40 * dt);
    p.vz = approach(p.vz, Math.cos(p.heading) * speed, 40 * dt);
  } else {
    const drift = ((courseX(L, p.z - 0.5) - courseX(L, p.z)) / 0.5) * -p.vz;
    p.vx += (drift + mx * FLY.steer * (ready ? 1 : 0.4) - p.vx) * (1 - Math.exp(-4 * dt));
    p.vz = approach(p.vz, -speed, 18 * dt);
    p.heading = Math.atan2(p.vx, p.vz);
  }
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  // A barrel roll swings him out to the side and back: a real dodge, not just a spin.
  if (p.roll > 0) {
    const side = p.rollDir * FLY.rollSide * Math.PI * Math.sin(p.roll * Math.PI) / FLY.roll / 2;
    p.x += -Math.cos(p.heading) * side * dt;
    p.z += Math.sin(p.heading) * side * dt;
  }
  if (arena) {
    const ax = p.x - arena.x, az = p.z - arena.z, d = Math.hypot(ax, az), max = arena.r - 1;
    if (d > max) [p.x, p.z] = [arena.x + (ax / d) * max, arena.z + (az / d) * max];
  } else {
    const off = p.x - courseX(L, p.z), half = laneHalf(L, p.z);
    if (Math.abs(off) > half) p.x -= off - Math.sign(off) * half;
  }

  // Height.
  // In space there's no sea, only the ground at either end to set down on.
  const floor = L.space ? Math.max(0, landHeight(L, p.x, p.z)) : seaHeight(L, p.x, p.z);
  if (p.takeoff < T && L.space) {
    // A rocket counts down on the pad, goes straight up, slowly at first, and only then tips over into flight.
    const before = p.takeoff;
    p.takeoff += dt;
    for (const [at, n] of LAUNCH.count) if (before <= at && p.takeoff > at) sim.emit('countdown', { n, x: p.x, z: p.z });
    const k = Math.min(1, p.takeoff / T), rise = launchRise(k);
    const y = floor + LAUNCH.height * rise ** 1.4;
    p.vy = (y - p.y) / dt;
    p.y = y;
    p.grounded = rise <= 0;
    if (p.takeoff >= T) {
      p.vy = 0;
      p.grounded = false;
      sim.emit('takeoff', { x: p.x, z: p.z });
    }
  } else if (p.takeoff < T) {
    p.takeoff += dt;
    p.y = floor;
    p.vy = 0;
    p.grounded = true;
    if (p.takeoff >= T) {
      p.grounded = false;
      p.vy = FLY.climb * 0.8;
      sim.emit('takeoff', { x: p.x, z: p.z });
    }
  } else if (p.landing) {
    // Down onto the water, gently, in time for the shore.
    const left = Math.max(0.2, (p.z - L.rideEnd) / Math.max(1, -p.vz));
    p.vy = approach(p.vy, clamp((floor - p.y) / left, -9, 0), 20 * dt);
    p.y = Math.max(floor, p.y + p.vy * dt);
    if (p.y - floor < 0.25 || p.z < L.rideEnd + 6) {
      if (!p.grounded) sim.emit('splashdown', { x: p.x, z: p.z });
      p.grounded = true;
      p.y = floor;
    }
  } else if (p.loop) {
    p.loop += dt / FLY.loop;
    const a = Math.min(1, p.loop) * TAU;
    const y = p.loopY + FLY.loopR * (1 - Math.cos(a));
    p.vy = (y - p.y) / dt;
    p.y = y;
    p.flip = -a;
    if (p.loop >= 1) {
      Object.assign(p, { loop: 0, flip: 0, vy: 0 });
      sim.score += FLY.loopPoints;
      p.hp = Math.min(PLAYER.hp, p.hp + RIDE.trickHeal);
      sim.emit('trick', { name: 'Loop the loop', points: FLY.loopPoints });
    }
  } else {
    p.vy = approach(p.vy, up * FLY.climb, 22 * dt);
    p.y += p.vy * dt;
    // Hold the nose down at the bottom and she touches the water on her floats.
    const low = floor + (up < -0.3 ? 0 : FLY.low);
    // Down on the water and still pushing down: she goes under like a duck, and bursts back out.
    if (!L.space && (p.dunk > 0 || (p.y - floor < 0.4 && (input.rise ?? 0) < 0))) {
      const out = updateDuck(sim, dt, input.rise ?? 0, true);
      p.y = floor - p.dunk;
      p.vy = p.dunk > 0 ? -p.dunkV : out;
    } else if (p.y < low) {
      p.y = approach(p.y, low, 12 * dt);
      p.vy = Math.max(p.vy, 0);
    }
    if (p.y > FLY.top) {
      p.y = FLY.top;
      p.vy = Math.min(p.vy, 0);
    }
  }
  p.skim = !p.grounded && p.y - floor < FLY.low + 0.7;
  const wet = !L.space && !p.grounded && p.y - floor < 0.12;
  if (wet && !p.wet) sim.emit('dip', { x: p.x, z: p.z, speed: Math.hypot(p.vx, p.vz) });
  p.wet = wet;
  if (!L.catch && !p.landing && !arena && p.z < L.rideEnd + FLY.approach && !p.loop) p.landing = true;

  // Pillars of ice taller than he is: he bounces off.
  for (const b of L.obstacles) {
    if (Math.abs(b.z - p.z) > b.r + 3 || Math.hypot(b.x - p.x, b.z - p.z) > b.r + p.radius || p.y > b.y + b.h) continue;
    if (b.kind !== 'berg') {
      sim.damageBlock(b, 1e4, false);
      continue;
    }
    bounce(sim, b);
    p.heading = Math.atan2(p.vx, p.vz);
  }

  const speedNow = Math.hypot(p.vx, p.vz) || 1;
  p.pitch = p.loop ? 0 : Math.atan2(p.vy, speedNow);
  const turn = arena ? clamp(wrapAngle(p.heading - was) / dt / -FLY.turn, -1, 1) : clamp((p.vx - ((courseX(L, p.z - 0.5) - courseX(L, p.z)) / 0.5) * -p.vz) / FLY.steer, -1, 1);
  p.lean += (turn - p.lean) * (1 - Math.exp(-6 * dt));
  if (!input.aiming && !input.fire && !input.blast) p.yaw = p.heading;
  if (p.landing && p.grounded && p.z < L.rideEnd) {
    Object.assign(p, { riding: false, flying: false, landing: false, vy: 0 });
    stowGuns(sim);
    sim.emit('dismount', { x: p.x, z: p.z });
  }
}
