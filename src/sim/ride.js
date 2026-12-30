import { approach, clamp, smoothstep } from './math.js';
import { PIPE, SURF, SURF_ALONG, courseX, crestDist, faceSteep, overCrest, pipeAt } from './slope.js';
import { laneHalf, rideHeight, seaHeight } from './sea.js';
import { CARVE, JET, PLAYER, RIDE } from './tuning.js';
import { carveSnow, carves, letGo } from './carve.js';
import { turnToward } from './math.js';
import { FLY, takeoffTime } from './tuning.js';
import { updateFlight } from './fly.js';
import { armGuns } from './guns.js';
import { updateDuck } from './plunge.js';
import { updateJets, wearJets } from './jets.js';
import { boardMoon, updateMoon } from './moon.js';

const TAU = Math.PI * 2;

/**
 * Get on whatever this level has: the snowboard, the jet ski or the sea plane.
 * `fresh` is when he has just found it; back at a checkpoint the plane is already up.
 */

export function mount(sim, fresh = false) {
  const p = sim.player;
  Object.assign(p, { riding: true, grounded: true, swimming: false, vz: Math.min(p.vz, -9), airT: 0, airLeft: 0, spin: 0, flip: 0, trick: null, done: [], grab: 0, boost: 0, lean: 0, dunk: 0, under: false, edge: 0, load: 0, loadSide: 0, skid: 0, links: 0, linkT: 0 });
  if (sim.level.moon) boardMoon(sim, fresh);
  else if (sim.level.jets) wearJets(sim, fresh);
  else if (sim.level.sky) {
    Object.assign(p, { flying: true, takeoff: fresh ? 0 : takeoffTime(sim.level), loop: 0, roll: 0, pitch: 0, landing: false, catching: null, vx: 0, vy: 0, vz: fresh ? (sim.level.space ? 0 : -6) : -FLY.speed });
    if (!fresh) Object.assign(p, { grounded: false, y: FLY.cruise });
    armGuns(sim);
  }
  p.heading = Math.atan2(p.vx, p.vz); // the view needs it on the very first frame
  sim.emit('board', { x: p.x, z: p.z });
}

/** Seconds until he comes down, by looking along the arc. */
function airTime(sim, p) {
  for (let t = 0.1; t < 3; t += 0.1)
    if (p.y + p.vy * t - (PLAYER.gravity * t * t) / 2 < rideHeight(sim.level, p.x + p.vx * t, p.z + p.vz * t)) return t;
  return 3;
}

function takeOff(sim, p) {
  p.grounded = false;
  p.airT = 0;
  p.airLeft = airTime(sim, p);
  if (p.airLeft > 0.55) sim.emit('air', { time: p.airLeft });
}

const TURNS = ['', '', 'Double ', 'Triple ', 'Quad '];
/** Name and points for what he did in the air. */
export function scoreTrick({ spins = 0, backs = 0, fronts = 0, grab = false, air = 0 }) {
  const parts = [];
  let points = 0;
  if (backs) parts.push(`${TURNS[Math.min(backs, 4)]}backflip`);
  if (fronts) parts.push(`${TURNS[Math.min(fronts, 4)]}front flip`);
  if (spins) parts.push(`${spins * 360}`);
  if (grab) parts.push('paw grab');
  points += (backs + fronts) * 150 + spins * 100 + (grab ? 50 : 0);
  if (!parts.length) return air > 1.15 ? { name: 'Big air', points: 50 } : null;
  if (air > 1.6) points += 50;
  const name = parts.join(' + ');
  return { name: name[0].toUpperCase() + name.slice(1), points: points * parts.length };
}

function land(sim, p) {
  const tr = p.trick;
  const count = { spins: 0, backs: 0, fronts: 0, grab: p.grabbed, air: p.airT };
  for (const d of p.done) count[d]++;
  // Nearly round counts; barely started doesn't matter; halfway is a wobble.
  const part = tr ? tr.turn / TAU : 0;
  if (part > 0.68) count[tr.kind]++;
  const wobble = part > 0.3 && part <= 0.68;
  const trick = wobble ? null : scoreTrick(count);
  if (wobble) {
    p.vz *= 0.65;
    sim.emit('wobble');
  } else if (trick) {
    sim.score += trick.points;
    p.boost = RIDE.boostTime;
    p.hp = Math.min(PLAYER.hp, p.hp + RIDE.trickHeal);
    sim.emit('trick', trick);
  }
  if (p.airT > 0.35) sim.emit('land');
  Object.assign(p, { grounded: true, spin: 0, flip: 0, trick: null, done: [], grab: 0, grabbed: false, airT: 0, airLeft: 0 });
}

/** Out on the open water he goes wherever he's pointed. */
function steerFree(p, dt, mx, mz) {
  const len = Math.min(1, Math.hypot(mx, mz));
  if (p.grounded) {
    if (len > 0.15) p.heading = turnToward(p.heading, Math.atan2(mx, mz), JET.turn * dt);
    const want = p.boost > 0 ? JET.boost : len > 0.15 ? Math.max(JET.idle, JET.speed * len) : JET.idle;
    const k = Math.min(1, JET.accel * dt * 0.12);
    p.vx += (Math.sin(p.heading) * want - p.vx) * k;
    p.vz += (Math.cos(p.heading) * want - p.vz) * k;
  }
}

/** Bounce off a berg too big to smash. */
export function bounce(sim, b) {
  const p = sim.player;
  const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1, min = b.r + p.radius;
  p.x = b.x + (dx / d) * min;
  p.z = b.z + (dz / d) * min;
  // Always thrown to the side as well, so he never gets stuck against one.
  p.vx = (dx / d) * JET.bounce + (Math.abs(dx) < 1 ? JET.bounce * 0.6 : 0);
  p.vz = p.vz * 0.45 + (dz / d) * 4;
  sim.emit('bump', { x: b.x + (dx / d) * b.r, y: p.y + 0.8, z: b.z + (dz / d) * b.r });
  sim.hurtPlayer(JET.bump, b);
}

/** One step on the board or the jet ski. Gravity does the work; the player steers, brakes, jumps and shows off. */
export function updateRide(sim, dt, input) {
  if (sim.player.jets) return updateJets(sim, dt, input);
  if (sim.player.flying) return updateFlight(sim, dt, input);
  if (sim.level.moon) return updateMoon(sim, dt, input);
  const p = sim.player;
  const L = sim.level;
  const mx = clamp(input.moveX, -1, 1);
  // Knocked about by the wave, it carries him clear, whatever he does.
  if (p.shove && (p.shove.t -= dt) <= 0) p.shove = null;
  const mz = p.shove && p.grounded ? p.shove.dir : clamp(input.moveZ, -1, 1);
  const pipe = pipeAt(L, p.z);
  const mid = courseX(L, p.z);
  const drift = ((courseX(L, p.z - 0.5) - mid) / 0.5) * -p.vz; // sideways speed that follows the bend
  const u = p.x - mid;
  const arena = L.kind === 'ocean' && sim.active ? sim.encounter.arena : null;
  p.boost = Math.max(0, p.boost - dt);
  if (input.dash && p.dashCd <= 0) {
    p.dashCd = RIDE.dashCooldown;
    p.boost = Math.max(p.boost, RIDE.dashTime);
    p.invuln = Math.max(p.invuln, 0.35);
    sim.emit('dash');
  }
  const base = p.boost > 0 ? RIDE.boostSpeed : mz < -0.3 ? RIDE.tuck : mz > 0.3 ? RIDE.brake : RIDE.cruise;
  // On the wave: the steeper the water under him, the faster he drops down it, so left alone he rides where the drop
  // keeps pace with the wave rolling in. Up and he carves up the face, down and he drops down it: as far as the lip,
  // where he can't climb any higher, and nearly to the flat.
  const wave = L.surf && sim.avalanche?.on;
  const d = wave ? crestDist(L, p.x, p.z) : 0;
  const room = wave ? smoothstep(SURF.lip + 2.5, SURF.lip + 9, d) : 1;
  const carve = !wave ? 0 : mz < 0 ? mz * room : mz * smoothstep(54, 44, d);
  const top = wave
    ? (SURF.speed + RIDE.surfDrop * 2 * (faceSteep(d) - SURF.ride) + carve * RIDE.carve + (p.boost > 0 ? 6 * Math.sign(carve || 1) : 0)) * SURF_ALONG
    : base;
  p.carve = (p.carve ?? 0) + ((p.grounded ? carve : 0) - (p.carve ?? 0)) * (1 - Math.exp(-7 * dt));

  const snow = carves(L, pipe);
  if (!snow || !p.grounded) letGo(p, dt);
  if (arena) steerFree(p, dt, mx, mz);
  else if (snow && p.grounded) carveSnow(sim, dt, mx, mz, drift);
  else if (p.grounded) {
    const grip = pipe > 0.5 ? (Math.abs(mx) > 0.2 ? 3.4 : 0.35) : 5;
    p.vx += (drift + (mx > 0 ? mx * room : mx) * RIDE.steer - p.vx) * (1 - Math.exp(-grip * dt));
    if (wave) p.vz = approach(p.vz, -top, 34 * dt);
    else if (-p.vz < top) p.vz -= (p.boost > 0 ? 24 : RIDE.push) * dt;
    else p.vz = approach(p.vz, -top, (mz > 0.3 ? 16 : 6) * dt);
  }
  if (p.grounded) {
    if (input.jump && !p.dunk) {
      p.vy = Math.max(p.vy, 0) + RIDE.pop;
      p.y += 0.05;
      sim.emit('jump');
      takeOff(sim, p);
    }
  } else {
    p.airT += dt;
    p.airLeft -= dt;
    if (arena) {
      // He keeps the speed he left the water with.
    } else if (pipe > 0.5 && Math.abs(u) > PIPE.lip - 1.2) p.vx = approach(p.vx, drift - Math.sign(u) * 3.2, 34 * dt); // back over the pipe, not onto the deck
    else p.vx = approach(p.vx, drift + mx * RIDE.airSteer, 12 * dt);
    if (p.trick) {
      const tr = p.trick;
      tr.turn += RIDE.spinRate * dt;
      if (tr.turn >= TAU) {
        p.done.push(tr.kind);
        p.trick = null;
        p.spin = p.flip = 0;
      } else if (tr.kind === 'spins') p.spin = tr.turn * tr.dir;
      else p.flip = tr.turn * tr.dir;
    } else if (p.airT > 0.1 && p.airLeft > 0.5) {
      if (Math.abs(mz) > 0.5) p.trick = { kind: mz > 0 ? 'backs' : 'fronts', dir: mz > 0 ? -1 : 1, turn: 0 };
      else if (Math.abs(mx) > 0.5) p.trick = { kind: 'spins', dir: -Math.sign(mx), turn: 0 };
    }
    if (input.claw && p.airLeft > 0.3) {
      p.grab = 0.5;
      p.grabbed = true;
    }
    p.grab = Math.max(0, p.grab - dt);
  }

  p.vy -= PLAYER.gravity * dt;
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  p.y += p.vy * dt;
  const half = pipe > 0.5 ? PIPE.lip + 1 : laneHalf(L, p.z);
  const off = p.x - courseX(L, p.z);
  if (arena) {
    const ax = p.x - arena.x, az = p.z - arena.z, d = Math.hypot(ax, az), max = arena.r - 1;
    if (d > max) {
      p.x = arena.x + (ax / d) * max;
      p.z = arena.z + (az / d) * max;
      const out = (p.vx * ax + p.vz * az) / d;
      if (out > 0) {
        p.vx -= (ax / d) * out;
        p.vz -= (az / d) * out;
      }
    }
  } else if (Math.abs(off) > half) {
    p.x -= off - Math.sign(off) * half;
    p.vx = drift;
  }

  // Ice in the way: he goes straight through it, and it hurts.
  for (const b of [...L.obstacles]) {
    if (Math.abs(b.z - p.z) > b.r + 3 || Math.hypot(b.x - p.x, b.z - p.z) > b.r + p.radius || p.y > b.y + b.h) continue;
    if (L.kind === 'ocean' && b.kind === 'berg') {
      bounce(sim, b);
      continue;
    }
    if (p.under) continue; // right underneath it
    sim.damageBlock(b, 1e4, false);
    if (p.boost <= 0) {
      sim.hurtPlayer(RIDE.crashDamage, { x: p.x, z: p.z });
      p.vz *= 0.55;
    }
  }

  // Duck under the water, where there is any, and burst back out of it.
  const out = p.grounded || p.dunk ? updateDuck(sim, dt, input.rise ?? 0, L.kind === 'ocean' ? !L.space : !!wave) : 0;
  const water = L.kind === 'ocean' ? seaHeight(L, p.x, p.z) : rideHeight(L, p.x, p.z);
  if (out > 0) {
    p.vy = Math.max(p.vy, 0) * 0.4 + out;
    p.y = water + 0.05;
    takeOff(sim, p);
  }
  const ground = p.dunk > 0 ? water - p.dunk : rideHeight(L, p.x, p.z);
  const gap = p.y - ground;
  const lip = pipe > 0.5 && Math.abs(p.x - courseX(L, p.z)) > PIPE.lip - 0.25 && Math.abs(p.vx - drift) > 4;
  const crest = p.grounded && p.vy > 0 && overCrest(L, p.x, p.z - p.vz * dt, p.z);
  if (!p.grounded || !wave) p.groundY = null;
  if (p.dunk > 0) {
    p.y = ground;
    p.vy = 0;
  } else if (p.grounded && (gap > 0.35 || lip || crest)) {
    if (lip) {
      p.vy = Math.max(p.vy, RIDE.lipPop);
      p.y = Math.max(p.y, ground);
    }
    if (crest) p.y = Math.max(p.y, ground);
    // A boil on the wave bursts up under him and throws him high.
    if (crest && wave) p.vy = Math.max(p.vy, RIDE.pop);
    takeOff(sim, p);
  } else if (p.grounded || gap <= 0) {
    if (!p.grounded) land(sim, p);
    // Ease up the side of a ramp; but the wave just carries him up with it.
    p.y = gap < -1.2 && !wave ? p.y + 14 * dt : ground;
    if (wave && gap < 0) p.vy = Math.max(p.vy, 0);
    // Lose only the speed that points into the snow.
    const e = 0.25;
    const hx = clamp((rideHeight(L, p.x + e, p.z) - rideHeight(L, p.x - e, p.z)) / (2 * e), -1.6, 1.6);
    const hz = clamp((rideHeight(L, p.x, p.z) - rideHeight(L, p.x, p.z + 2 * e)) / (-2 * e), -1.2, 1.2);
    const n = 1 / Math.sqrt(1 + hx * hx + hz * hz);
    const into = (-hx * p.vx + p.vy - hz * p.vz) * n;
    // (On the wave the water moves under him: how fast he goes is the wave's business, see `top`, and it pulls him
    // down the face, not along it.)
    if (!wave) {
      p.vx += hx * n * into;
      p.vz += hz * n * into;
    } else p.vx -= hx * 6 * dt;
    p.vy -= n * into;
    // On the wave the water itself rises and falls under him: he goes up and down as fast as it does, which is
    // what throws him off the top of a boil.
    if (wave) {
      p.vy = p.groundY == null ? 0 : clamp((ground - p.groundY) / dt, -30, 30);
      p.groundY = ground;
    }
    p.tiltX = hx;
    p.tiltZ = hz;
  }
  if (!arena) {
    p.vz = Math.min(p.vz, -(snow ? CARVE.slowest : RIDE.slowest));
    // On the wave his board points up the face as he climbs, and down it as he drops.
    p.heading = Math.atan2(p.vx, p.vz) + (wave ? p.carve * 0.65 : 0);
  }
  // In the arena he leans into the turn; otherwise by how hard he's going sideways.
  const turn = arena ? clamp(Math.sin(p.heading - (p.lastHeading ?? p.heading)) / dt / -JET.turn, -1, 1) : clamp(snow && p.grounded ? p.edge * (0.72 + 0.28 * p.load) : (p.vx - drift) / RIDE.steer - (wave ? p.carve * 0.8 : 0), -1, 1);
  p.lastHeading = p.heading;
  p.lean += (turn - p.lean) * (1 - Math.exp(-9 * dt));
  if (!input.aiming && !input.fire && !input.blast) p.yaw = p.heading;
  if (p.z < L.rideEnd && p.grounded) {
    p.riding = false;
    sim.emit('dismount', { x: p.x, z: p.z });
  }
}
