// The jet suit: a jet on each arm and each leg. Three ways of flying. On the course he flies himself forward and is
// steered like a plane, only quicker. In a fight he hangs in the air facing whoever he is fighting, and slides round,
// over and under them. And at the end he comes down feet first.
import { approach, clamp, lerp, smoothstep, turnToward, wrapAngle } from './math.js';
import { courseX, laneHalf } from './sea.js';
import { landHeight } from './world.js';
import { JETS, PLAYER, RIDE } from './tuning.js';

const ease = (x) => smoothstep(0, 1, x);
/** The middle of him, above his feet. */
export const JET_MID = 1.35;

/** Put the suit on (`fresh`), or, back at a checkpoint, be up in the air in it already. */
export function wearJets(sim, fresh) {
  const p = sim.player;
  Object.assign(p, {
    flying: true, jets: true, grounded: fresh, takeoff: fresh ? 0 : JETS.suit + JETS.lift, landing: null, pitch: 0, roll: 0, loop: 0,
    punch: 0, punchCd: 0, struck: [], hover: fresh ? 1 : 0, knock: 0, sx: 0, sy: 0, burn: fresh ? 0 : 0.7, heading: Math.PI, yaw: Math.PI,
    vx: 0, vy: 0, vz: fresh ? 0 : -JETS.speed, streak: 0, focus: null, wet: false,
  });
  if (!fresh) p.y = JETS.cruise;
  // A sword is no use up here: his arms are busy.
  if (sim.weapon === 'sword') sim.weapon = sim.weapons.filter((w) => w !== 'sword').at(-1) ?? 'laser';
}

/** Pieces clamp on one at a time, the jets cough and catch, and up he goes. */
function suitUp(sim, dt) {
  const p = sim.player, was = p.takeoff, ground = Math.max(0, landHeight(sim.level, p.x, p.z));
  p.takeoff += dt;
  JETS.clamps.forEach((at, n) => was < at && p.takeoff >= at && sim.emit('clamp', { n, x: p.x, y: p.y, z: p.z }));
  if (was < JETS.catch && p.takeoff >= JETS.catch) sim.emit('jetsOn', { x: p.x, y: p.y, z: p.z });
  p.heading = p.yaw = turnToward(p.heading, Math.PI, 5 * dt);
  p.invuln = Math.max(p.invuln, 0.3);
  if (p.takeoff < JETS.suit) {
    p.vx = p.vy = p.vz = 0;
    // A step or two, to the middle of the pad.
    const pad = sim.level.pads?.[0], k = 1 - Math.exp(-7 * dt);
    if (pad) [p.x, p.z] = [p.x + (pad.x - p.x) * k, p.z + (pad.z - p.z) * k];
    p.y = ground;
    p.grounded = true;
    p.burn = p.takeoff < JETS.catch ? 0 : 0.35 + 0.65 * ease((p.takeoff - JETS.catch) / (JETS.suit - JETS.catch));
    return;
  }
  if (was < JETS.suit) {
    p.liftY = p.y;
    sim.emit('jetLift', { x: p.x, y: p.y, z: p.z });
  }
  // Straight up first, then leaning into it.
  const k = clamp((p.takeoff - JETS.suit) / JETS.lift, 0, 1), y = p.liftY + (JETS.cruise - p.liftY) * ease(k);
  p.grounded = false;
  p.vy = (y - p.y) / dt;
  p.y = y;
  p.vz = -JETS.speed * ease((k - 0.25) / 0.75);
  p.z += p.vz * dt;
  p.hover = 1 - ease((k - 0.3) / 0.7);
  p.burn = 1.3 - 0.5 * k;
  if (k >= 1) {
    p.vy = 0;
    sim.emit('takeoff', { x: p.x, z: p.z });
  }
}

/** The last stretch is flown for him: he swings upright, drops, and lands with a thump, paw to the ground. */
function touchDown(sim, dt) {
  const p = sim.player, L = sim.level, c = p.landing, T = JETS.land;
  c.t += dt;
  const k = Math.min(1, c.t / T), was = { x: p.x, y: p.y, z: p.z }, ground = Math.max(0, landHeight(L, 0, L.rideEnd));
  // Slows evenly to a stop; high until he's over the ledge.
  p.z = c.z + (L.rideEnd - c.z) * (2 * k - k * k);
  p.x = lerp(c.x, 0, ease(k * 1.2));
  p.y = lerp(lerp(c.y, ground + 9, ease(k / 0.6)), ground, k < 0.6 ? 0 : ((k - 0.6) / 0.4) ** 2);
  [p.vx, p.vy, p.vz] = [(p.x - was.x) / dt, (p.y - was.y) / dt, (p.z - was.z) / dt];
  p.hover = Math.max(p.hover, ease((k - 0.15) / 0.45));
  p.burn = k < 0.6 ? 0.8 : 1.25;
  p.heading = p.yaw = turnToward(p.heading, Math.PI, 4 * dt);
  p.invuln = Math.max(p.invuln, 0.5);
  [p.sx, p.sy, p.pitch] = [p.sx * Math.exp(-5 * dt), p.sy * Math.exp(-5 * dt), 0];
  if (k < 1) return;
  Object.assign(p, { riding: false, flying: false, jets: false, landing: null, grounded: true, vx: 0, vy: 0, vz: 0, y: ground, hover: 0, burn: 0, roll: 0, lean: 0 });
  sim.emit('touchdown', { x: p.x, y: p.y, z: p.z });
}

/** Whoever he's facing in a fight: the boss, or the middle of whoever is left. */
function focusOn(sim, arena, dt) {
  const p = sim.player, live = sim.enemies.filter((e) => e.hp > 0), boss = live.find((e) => e.def.boss);
  // Out of sight under the cloud: he keeps to the middle and watches the glow.
  const lost = boss?.hidden || boss?.state === 'under';
  const at = lost ? [{ x: arena.x, y: 7, z: arena.z }] : boss ? [boss] : live.filter((e) => e.type === 'drake').length ? live.filter((e) => e.type === 'drake') : live;
  const n = at.length || 1, mid = (k, other) => (at.length ? at.reduce((s, e) => s + e[k], 0) / n : other);
  const want = { x: mid('x', arena.x), y: mid('y', p.y), z: mid('z', arena.z - 4) };
  p.focus ??= { ...want };
  const k = 1 - Math.exp(-(boss ? 5 : 2.5) * dt);
  for (const a of ['x', 'y', 'z']) p.focus[a] += (want[a] - p.focus[a]) * k;
  return p.focus;
}

/**
 * Into something that won't give. Along the side of it he only scrapes; head on he is thrown back off it, the jets
 * cut out and he drops, tumbling, until they catch again.
 */
function crash(sim, b, dt) {
  const p = sim.player, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, min = b.r + p.radius, top = b.y + b.h - 0.4;
  if (p.vy < 0 && p.y - p.vy * dt >= top) {
    // Down on top of it: he bounces off his feet.
    p.y = top;
    p.vy = 7;
    sim.emit('scrape', { x: p.x, y: p.y, z: p.z });
    return;
  }
  p.x = b.x + nx * min;
  p.z = b.z + nz * min;
  const into = -(p.vx * nx + p.vz * nz), at = { x: b.x + nx * b.r, y: p.y + JET_MID, z: b.z + nz * b.r };
  if (into <= 0) return;
  if (into < JETS.graze || p.knock > 0) {
    p.vx += nx * (into + 2);
    p.vz += nz * (into + 2);
    if (!(p.knock > 0)) sim.emit('scrape', at);
    return;
  }
  sim.hurtPlayer(JETS.bump, b);
  // Off to the side of it as well, so that he comes round it and not into it again.
  const side = Math.abs(dx) > 0.4 ? Math.sign(dx) : Math.sign(courseX(sim.level, p.z) - b.x) || 1;
  p.vx = nx * JETS.knockBack * 0.5 + side * JETS.knockSide;
  p.vz = nz * JETS.knockBack;
  p.vy = 4.5;
  Object.assign(p, { knock: JETS.knock, knockDir: side, punch: 0, boost: 0, roll: 0 });
  p.invuln = Math.max(p.invuln, JETS.knock + 0.2);
  sim.emit('crash', { ...at, id: b.id, rock: b.kind === 'berg' });
}
/** Falling, with the jets out; then they catch, and hold him. */
function tumble(sim, dt) {
  const p = sim.player, was = p.knock, lit = JETS.knock * (1 - JETS.relight);
  p.knock = Math.max(0, was - dt);
  if (was > lit && p.knock <= lit) sim.emit('jetsOn', { x: p.x, y: p.y, z: p.z, again: true });
  if (p.knock > lit) p.vy -= JETS.drop * dt;
  else p.vy *= Math.exp(-7 * dt);
  const k = Math.exp(-(p.knock > lit ? 0.9 : 3.5) * dt);
  p.vx *= k;
  p.vz *= k;
}

/** Rocket punch: one fist out, every jet flat out. It bends a little towards whoever is in front of him. */
function punch(sim, dt) {
  const p = sim.player;
  p.punch = Math.max(0, p.punch - dt);
  const y = p.y + JET_MID, fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  let prey = null;
  for (const e of sim.enemies) {
    if (e.hp <= 0 || p.struck.includes(e.id)) continue;
    const dx = e.x - p.x, dy = e.y + e.def.center - y, dz = e.z - p.z, d = Math.hypot(dx, dy, dz);
    if (d < e.r + JETS.punchReach) {
      p.struck.push(e.id);
      sim.damage(e, JETS.punchDamage, { kx: fx * 22, kz: fz * 22 });
      sim.emit('punchHit', { id: e.id, x: p.x + dx * 0.6, y: y + dy * 0.6, z: p.z + dz * 0.6, big: !!e.def.boss });
      if (!e.def.boss) continue;
      // Off a big one he bounces, and is off again.
      p.punch = 0;
      p.vx = -fx * 16;
      p.vz = -fz * 16;
      p.invuln = Math.max(p.invuln, 0.7);
      return;
    }
    if (d < JETS.punchSeek && (dx * fx + dz * fz) / d > 0.55 && (!prey || d < prey.d)) prey = { d, dx, dy, dz };
  }
  if (!prey) return;
  const k = 1 - Math.exp(-11 * dt), s = Math.hypot(p.vx, p.vy, p.vz);
  p.vx = lerp(p.vx, (prey.dx / prey.d) * s, k);
  p.vy = lerp(p.vy, (prey.dy / prey.d) * s, k);
  p.vz = lerp(p.vz, (prey.dz / prey.d) * s, k);
}

/** Rings of ice light: one after another without missing, and each is worth more. */
function rings(sim, z0) {
  const p = sim.player;
  for (const h of sim.level.halos ?? []) {
    if (h.done || !(z0 > h.z && p.z <= h.z)) continue;
    h.done = true;
    if (Math.hypot(p.x - h.x, p.y + JET_MID - h.y) > JETS.halo) {
      p.streak = 0;
      continue;
    }
    h.hit = true;
    p.streak++;
    p.boost = Math.max(p.boost, JETS.haloBoost);
    p.hp = Math.min(PLAYER.hp, p.hp + JETS.haloHeal);
    const points = 25 * Math.min(p.streak, 8);
    sim.score += points;
    sim.emit('halo', { id: h.id, n: p.streak, points, x: h.x, y: h.y, z: h.z });
  }
}

export function updateJets(sim, dt, input) {
  const p = sim.player, L = sim.level;
  p.punchCd = Math.max(0, p.punchCd - dt);
  if (p.takeoff < JETS.suit + JETS.lift) return suitUp(sim, dt);
  if (p.landing) return touchDown(sim, dt);
  // Space is the punch here, so holding it isn't "up".
  const mx = clamp(input.moveX, -1, 1), up = clamp(-input.moveZ + Math.min(0, input.rise ?? 0), -1, 1);
  const arena = sim.active ? sim.encounter.arena : null;
  const z0 = p.z, was = p.heading;
  p.boost = Math.max(0, p.boost - dt);
  // How his limbs are asked to move: the view turns this into arms and legs.
  p.sx += (mx - p.sx) * (1 - Math.exp(-9 * dt));
  p.sy += (up - p.sy) * (1 - Math.exp(-9 * dt));
  p.hover += ((arena && p.punch <= 0 ? 1 : 0) - p.hover) * (1 - Math.exp(-3.2 * dt));

  if (p.knock > 0) tumble(sim, dt);
  const loose = p.knock > 0; // nothing answers the stick
  if (input.dash && p.dashCd <= 0 && !loose) {
    p.dashCd = RIDE.dashCooldown;
    p.invuln = Math.max(p.invuln, JETS.roll);
    p.roll = 1e-6;
    p.rollDir = mx > 0.2 ? 1 : mx < -0.2 ? -1 : -(p.rollDir ?? 1);
    sim.emit('dash');
  }
  if (p.roll > 0 && (p.roll += dt / JETS.roll) >= 1) {
    p.roll = 0;
    // Showing off is worth something on the way, not while a dragon is about.
    if (!arena) {
      sim.score += JETS.rollPoints;
      sim.emit('trick', { name: 'Corkscrew', points: JETS.rollPoints });
    }
  }
  if (input.jump && p.punchCd <= 0 && !loose) {
    p.punch = JETS.punchTime;
    p.punchCd = JETS.punchCd;
    p.struck = [];
    p.invuln = Math.max(p.invuln, JETS.punchTime + 0.15);
    if (arena) {
      // Straight at whoever he's facing.
      const f = p.focus ?? arena, dx = f.x - p.x, dy = (f.y ?? p.y) - p.y - JET_MID, dz = f.z - p.z, d = Math.hypot(dx, dy, dz) || 1;
      [p.vx, p.vy, p.vz] = [(dx / d) * JETS.punchSpeed, (dy / d) * JETS.punchSpeed, (dz / d) * JETS.punchSpeed];
    }
    sim.emit('punch', { x: p.x, y: p.y, z: p.z });
  }

  const side = p.roll > 0 ? p.rollDir * JETS.rollSide * Math.sin(p.roll * Math.PI) : 0;
  if (arena) {
    const f = focusOn(sim, arena, dt), dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz) || 1;
    const boss = sim.enemies.some((e) => e.def.boss);
    if (p.punch <= 0 && !loose) {
      if (d > 3) p.heading = turnToward(p.heading, Math.atan2(dx, dz), JETS.face * dt);
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading), range = clamp((d - (boss ? JETS.range : JETS.rangeSmall)) * 1.3, -JETS.strafe, JETS.strafe);
      const sideways = mx * JETS.strafe + side, k = 1 - Math.exp(-JETS.grip * dt);
      // Right is right on the screen, whichever way he's turned.
      p.vx += (fx * range - fz * sideways - p.vx) * k;
      p.vz += (fz * range + fx * sideways - p.vz) * k;
    }
  } else {
    p.focus = null;
  }
  if (!arena && !loose) {
    const drift = ((courseX(L, p.z - 0.5) - courseX(L, p.z)) / 0.5) * -p.vz;
    p.vx += (drift + mx * JETS.steer + side - p.vx) * (1 - Math.exp(-JETS.grip * dt));
    p.vz = approach(p.vz, -(p.punch > 0 ? JETS.punchSpeed : p.boost > 0 ? JETS.boost : JETS.speed), (p.punch > 0 ? 90 : 26) * dt);
    p.heading = Math.atan2(p.vx * 0.55, p.vz);
  }
  if (!loose && (p.punch <= 0 || !arena)) p.vy += (up * JETS.climb - p.vy) * (1 - Math.exp(-JETS.grip * dt));
  if (p.punch > 0) punch(sim, dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;

  // Down in the cloud tops the suit lifts him out again, unless he holds it there.
  const low = up < -0.3 ? JETS.dip : JETS.low;
  if (p.y < low) {
    p.y = approach(p.y, low, 9 * dt);
    p.y = Math.max(p.y, JETS.dip - 0.6);
    p.vy = Math.max(p.vy, -2);
  }
  if (p.y > JETS.top) [p.y, p.vy] = [JETS.top, Math.min(p.vy, 0)];
  const wet = p.y < JETS.low - 0.4;
  if (wet && !p.wet) sim.emit('cloudDip', { x: p.x, y: 0, z: p.z });
  p.wet = wet;

  if (arena) {
    const ax = p.x - arena.x, az = p.z - arena.z, d = Math.hypot(ax, az), max = arena.r - 1;
    if (d > max) [p.x, p.z] = [arena.x + (ax / d) * max, arena.z + (az / d) * max];
  } else {
    const off = p.x - courseX(L, p.z), half = laneHalf(L, p.z) - 1;
    if (Math.abs(off) > half) p.x -= off - Math.sign(off) * half;
    rings(sim, z0);
  }

  // The mountains don't give. Ice bursts if he comes fist first or out of a ring; otherwise it cracks, and he comes off worse.
  for (const b of [...L.obstacles]) {
    if (Math.abs(b.z - p.z) > b.r + 3 || Math.hypot(b.x - p.x, b.z - p.z) > b.r + p.radius || p.y + 0.4 > b.y + b.h) continue;
    if (b.kind === 'berg') {
      crash(sim, b, dt);
      continue;
    }
    const flying = p.punch > 0 || p.boost > 0;
    if (flying) {
      sim.damageBlock(b, 1e4, false);
      sim.score += JETS.smashPoints;
      sim.emit('trick', { name: 'Smash!', points: JETS.smashPoints });
    } else {
      const free = !(p.knock > 0);
      crash(sim, b, dt);
      // The second knock brings it down.
      if (free && p.knock > 0) sim.damageBlock(b, b.maxHp * 0.6, false);
    }
  }

  const hot = p.knock > JETS.knock * (1 - JETS.relight) ? 0 : loose ? 1.5 : p.punch > 0 ? 1.6 : p.boost > 0 ? 1.25 : 0.68 + 0.22 * Math.abs(p.sx) + 0.3 * Math.max(0, p.sy) - 0.2 * Math.max(0, -p.sy) + (p.roll > 0 ? 0.3 : 0);
  p.burn += (hot - p.burn) * (1 - Math.exp(-10 * dt));
  p.pitch = Math.atan2(p.vy, Math.max(8, Math.hypot(p.vx, p.vz)));
  p.lean += (p.sx - p.lean) * (1 - Math.exp(-6 * dt));
  p.turnV = wrapAngle(p.heading - was) / dt;
  if (!input.aiming && !input.fire && !input.blast) p.yaw = p.heading;
  if (!arena && !sim.encounter && p.z < L.rideEnd + JETS.approach && p.punch <= 0 && !loose) {
    p.landing = { t: 0, x: p.x, y: p.y, z: p.z };
    p.roll = p.boost = 0;
    sim.emit('landing', { x: p.x, z: p.z });
  }
}

/** On foot up here there's nothing below but cloud: he stops at the edge. */
export function keepOnLedge(sim, x, z, isWater) {
  const p = sim.player;
  if (!isWater(sim.level, p.x, p.z)) return;
  if (!isWater(sim.level, p.x, z)) p.z = z;
  else if (!isWater(sim.level, x, p.z)) p.x = x;
  else [p.x, p.z] = [x, z];
}
