import { updateDeep } from './deepbeasts.js';
import { BATH, updateBath } from './bathbeasts.js';
import { LAKE, updateLakeBeast } from './lakebeasts.js';
import { updateChaser, updateWhale } from './seabeasts.js';
import { SKY, updateSky } from './skybeasts.js';
import { updateSabre, updateSeal } from './cavebeasts.js';
import { updateMammoth } from './firebeasts.js';
import { updateLobster } from './lobster.js';
import { updateGreen, updateMother, updateUfo } from './moonbeasts.js';
import { updateChief, updateMarmot, updateSquirrel } from './forestbeasts.js';
import { updatePenguin, updateRunner, updateWalrus } from './slopebeasts.js';
import { approach, clamp, turnToward, wrapAngle } from './math.js';
import { FLOE_TOP, isWater, pushOut, rayHit, surfaceAt } from './world.js';
import { DIVE, ENEMY, FROST, ICE, MAX_WOLF_ATTACKERS, SKIN_STATS } from './tuning.js';

/** Those that live under the ice, and have the run of all three dimensions. */
const DEEP = ['diver', 'eel', 'hunter', 'storm', ...BATH];
const SEALS = ['seal', 'hooded', 'bull'];
const LAND = ['wolf', 'alpha', 'penguin', 'walrus', 'king', ...SEALS, 'sabre', 'mammoth', 'lobster', 'marmot', 'squirrel', 'chief', 'green', ...LAKE];
const START = { winger: 'skate', checker: 'skate', goalie: 'skate', grinder: 'drive', green: 'hop', ufo: 'circle', mother: 'circle', marmot: 'burrow', squirrel: 'run', chief: 'circle', penguin: 'slide', walrus: 'idle', king: 'idle', sabre: 'circle', mammoth: 'circle', lobster: 'circle', gull: 'circle', eagle: 'circle', roc: 'circle', drake: 'circle', dragon: 'rise' };
const distTo = (e, p) => Math.hypot(p.x - e.x, p.z - e.z);
const yawTo = (e, p) => Math.atan2(p.x - e.x, p.z - e.z);
const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};

export function createEnemy(sim, spec) {
  const def = spec.skin && SKIN_STATS[spec.skin] ? { ...ENEMY[spec.type], ...SKIN_STATS[spec.skin] } : ENEMY[spec.type];
  const aquatic = !LAND.includes(spec.type) && !def.flies;
  return {
    // `skin` dresses it as something else (a martian fights like a wolf); `minions` is what a boss calls up.
    id: sim.nextId++, type: spec.type, skin: spec.skin, minions: spec.minions, def, aquatic,
    x: spec.x, z: spec.z, y: DEEP.includes(spec.type) ? DIVE.cruise : def.flies ? Math.max(sim.player.y + (sim.level.moon ? 14 : 4), 8) : aquatic ? -3 : surfaceAt(sim.level, spec.x, spec.z).height,
    yaw: 0, pitch: 0, hp: def.hp, maxHp: def.hp, r: def.r,
    state: START[spec.type] ?? (aquatic ? 'circle' : 'chase'), t: 0, kx: 0, kz: 0, stun: 0, hit: false, speed: 0,
    side: sim.rng() < 0.5 ? -1 : 1, wait: (SEALS.includes(spec.type) ? 0.3 : 1.2) + sim.rng() * (SEALS.includes(spec.type) ? 1 : 1.8), attacks: 0, summoned: false,
    frost: 0, frozen: 0, shock: 0, calls: 0, lead: 2 + sim.rng() * 5, gap: 3 + sim.rng() * 2.5,
  };
}

/** Deeply submerged animals can't be hit, nor those under the snow. */
export const targetable = (e) => e.hp > 0 && !e.hidden && (!e.aquatic || e.y > -1.5);
export const damageScale = (e) => (e.frozen > 0 ? FROST.brittle : 1) * (e.state === 'beached' || e.state === 'tired' || (e.state === 'leap' && !e.def.boss) ? 1.5 : 1);

const FLYING = ['leap', 'lunge', 'hop', 'dart', 'ram', 'slide', 'climb', 'perch', 'drop', 'rise', 'under', 'breach', 'fall'];
/** On the ice a charge can't be stopped half-way either: there's nothing to stop it with. */
const midway = (e) => FLYING.includes(e.state) || (LAKE.includes(e.type) && ['charge', 'sprawl'].includes(e.state));
/** Ice ray: frost builds up until he's frozen solid, but never in mid-leap. */
export function chill(sim, e, dt) {
  const { boss } = e.def;
  if (e.frozen > 0) return;
  e.frost = Math.min(1, e.frost + dt / (boss ? FROST.bossAfter : FROST.after));
  e.chilled = 0.2;
  if (e.frost < 1 || midway(e)) return;
  e.frozen = boss ? FROST.bossHold : FROST.hold;
  sim.emit('frozen', { id: e.id, x: e.x, y: e.y, z: e.z, r: e.r });
}

/** Moves that have to finish before a shock can hold him: nobody hangs in the air, and the orca doesn't stop out of sight. */
const BUSY = ['whirl', 'fuse', 'roar', 'dive', 'mark', 'slide', 'zap', 'storm'];
/** Where a helpless swimmer floats: just under the waves, or wherever he was if there is ice overhead. */
const adrift = (sim, e, depth) => (sim.level.kind === 'deep' ? e.y : depth);
const CALM = { winger: 'skate', checker: 'skate', goalie: 'skate', grinder: 'drive', seal: 'chase', hooded: 'chase', bull: 'chase', wolf: 'chase', alpha: 'chase', green: 'hop', walrus: 'recover', king: 'recover', penguin: 'slide' };
/** Shocked: he forgets what he was doing and sways on the spot. Swimmers float up. @returns true while he's held */
function dazed(sim, e, dt) {
  if (!(e.shock > 0)) return false;
  if ((midway(e) || BUSY.includes(e.state)) && !(e.type === 'penguin' && e.state === 'slide')) {
    e.hit = true; // a leap already begun passes harmlessly
    return false;
  }
  if (e.state !== 'beached') e.state = CALM[e.type] ?? 'circle';
  e.t = e.state === 'beached' ? e.t : 0;
  e.shock = Math.max(0, e.shock - dt);
  e.speed = 0;
  e.pitch *= Math.exp(-5 * dt);
  const { riding, z } = sim.player;
  if (riding && !e.def.boss && e.z > z + 16) e.hp = 0; // left behind
  if (e.def.flies) e.y = Math.max(e.y, 2, surfaceAt(sim.level, e.x, e.z).height + 2); // hanging on the wind, dazed
  else if (!e.aquatic) e.y = surfaceAt(sim.level, e.x, e.z).height;
  else if (e.state !== 'beached' && (sim.level.kind === 'deep' || isWater(sim.level, e.x, e.z))) e.y = approach(e.y, adrift(sim, e, -0.2), 5 * dt);
  return true;
}

export function updateEnemy(sim, e, dt) {
  if (e.frozen > 0) {
    // Time stands still for him; he picks up where he left off.
    e.frozen -= dt;
    e.speed = 0;
    if (e.aquatic && e.state !== 'beached') e.y = approach(e.y, adrift(sim, e, -0.25), 3 * dt);
    if (e.frozen <= 0) {
      e.frozen = e.frost = 0;
      sim.emit('thaw', { id: e.id, x: e.x, y: e.y + e.def.center, z: e.z });
    }
    return;
  }
  if (dazed(sim, e, dt)) return;
  e.chilled = Math.max(0, (e.chilled ?? 0) - dt);
  if (!e.chilled) e.frost = Math.max(0, e.frost - FROST.thaw * dt);
  dt *= 1 - 0.5 * e.frost; // slower as the frost bites
  e.t += dt;
  if (e.type === 'green') updateGreen(sim, e, dt);
  else if (e.type === 'ufo') updateUfo(sim, e, dt);
  else if (e.type === 'mother') updateMother(sim, e, dt);
  else if (SKY.includes(e.type)) updateSky(sim, e, dt);
  else if (BATH.includes(e.type)) updateBath(sim, e, dt);
  else if (LAKE.includes(e.type)) updateLakeBeast(sim, e, dt);
  else if (DEEP.includes(e.type)) updateDeep(sim, e, dt);
  else if (e.type === 'whale') updateWhale(sim, e, dt);
  else if (SEALS.includes(e.type)) updateSeal(sim, e, dt);
  else if (e.type === 'sabre') updateSabre(sim, e, dt);
  else if (e.type === 'mammoth') updateMammoth(sim, e, dt);
  else if (e.type === 'lobster') updateLobster(sim, e, dt);
  else if (e.type === 'marmot') updateMarmot(sim, e, dt);
  else if (e.type === 'squirrel') updateSquirrel(sim, e, dt);
  else if (e.type === 'chief') updateChief(sim, e, dt);
  else if (sim.level.kind === 'ocean' && sim.player.riding && !sim.active) updateChaser(sim, e, dt);
  else if (e.type === 'orca') updateOrca(sim, e, dt);
  else if (e.type === 'penguin') updatePenguin(sim, e, dt);
  else if (e.type === 'walrus' || e.type === 'king') updateWalrus(sim, e, dt);
  else if (e.aquatic) updateShark(sim, e, dt);
  else if (sim.level.kind === 'slope' && sim.player.riding) updateRunner(sim, e, dt);
  else updateWolf(sim, e, dt);
}

// ── Wolves ────────────────────────────────────────────────────────────────
function walk(sim, e, vx, vz, dt) {
  const limit = sim.level.halfWidth;
  const nx = clamp(e.x + vx * dt, -limit, limit);
  const nz = e.z + vz * dt;
  if (!isWater(sim.level, nx, e.z)) e.x = nx;
  if (!isWater(sim.level, e.x, nz)) e.z = nz;
  pushOut(sim.level, e, e.r);
  e.speed = Math.hypot(vx, vz);
}

function updateWolf(sim, e, dt) {
  const p = sim.player;
  const d = e.def;
  const dist = distTo(e, p);
  const toPlayer = yawTo(e, p);

  if (e.stun > 0) {
    e.stun -= dt;
    if (e.state !== 'chase') enter(e, 'chase');
    walk(sim, e, e.kx, e.kz, dt);
    e.speed = 0;
  } else if (e.state === 'chase') {
    e.yaw = turnToward(e.yaw, toPlayer, 7 * dt);
    const ring = 6.5;
    // Close in, then circle at the ring until an attack slot opens.
    const inward = clamp((dist - ring) / 3, -1, 1);
    let dx = Math.sin(toPlayer) * inward + Math.cos(toPlayer) * e.side * (1 - Math.abs(inward)) * 0.75;
    let dz = Math.cos(toPlayer) * inward - Math.sin(toPlayer) * e.side * (1 - Math.abs(inward)) * 0.75;
    for (const o of sim.enemies) {
      if (o === e || o.aquatic) continue;
      const ox = e.x - o.x;
      const oz = e.z - o.z;
      const od = Math.hypot(ox, oz);
      if (od > 0.01 && od < 2.6) {
        dx += (ox / od) * (2.6 - od) * 0.6;
        dz += (oz / od) * (2.6 - od) * 0.6;
      }
    }
    walk(sim, e, dx * d.speed + e.kx, dz * d.speed + e.kz, dt);
    // A martian with a ray gun takes pot shots at him while it waits its turn to leap.
    if (d.gun) {
      e.gunT = (e.gunT ?? d.gun * (0.4 + sim.rng())) - dt;
      if (e.gunT <= 0) {
        e.gunT = d.gun * (0.7 + 0.6 * sim.rng());
        if (dist > 3.5 && dist < 26) {
          sim.shoot(e);
          e.fired = (e.fired ?? 0) + 1;
        }
      }
    }
    const attackers = sim.enemies.filter((o) => !(o.frozen > 0) && (o.state === 'windup' || o.state === 'lunge')).length;
    if (e.t > e.wait && dist < 8.5 && attackers < (d.attackers ?? MAX_WOLF_ATTACKERS)) {
      enter(e, 'windup');
      sim.emit('windup', { id: e.id, kind: e.type });
    }
  } else if (e.state === 'windup') {
    e.yaw = turnToward(e.yaw, toPlayer, 8 * dt);
    walk(sim, e, -Math.sin(e.yaw) * 1.2 + e.kx, -Math.cos(e.yaw) * 1.2 + e.kz, dt);
    if (e.t > d.windup) {
      enter(e, 'lunge');
      e.hit = false;
      sim.emit('lunge', { id: e.id, x: e.x, z: e.z });
    }
  } else if (e.state === 'lunge') {
    walk(sim, e, Math.sin(e.yaw) * d.lunge, Math.cos(e.yaw) * d.lunge, dt);
    if (!e.hit && dist < e.r + p.radius + 0.35 && p.y - e.y < 1.3 && !p.under) {
      e.hit = true;
      sim.hurtPlayer(d.damage, e);
    }
    if (e.t > d.lungeTime) enter(e, 'recover');
  } else {
    e.speed = 0;
    walk(sim, e, e.kx, e.kz, dt);
    if (e.t > d.recover) {
      enter(e, 'chase');
      e.wait = 0.6 + sim.rng() * 1.6;
      e.side = sim.rng() < 0.5 ? -1 : 1;
    }
  }
  const ground = surfaceAt(sim.level, e.x, e.z).height;
  const hop = e.state === 'lunge' ? Math.sin(Math.min(1, e.t / d.lungeTime) * Math.PI) * 0.8 : 0;
  e.y = ground + hop;
}

// ── Shared swimming ───────────────────────────────────────────────────────
function swim(sim, e, tx, tz, speed, turn, dt) {
  e.yaw = turnToward(e.yaw, Math.atan2(tx - e.x, tz - e.z), turn * dt);
  const nx = e.x + Math.sin(e.yaw) * speed * dt;
  const nz = e.z + Math.cos(e.yaw) * speed * dt;
  // Swimming under floes is fine, swimming under the mainland is not.
  if (surfaceAt(sim.level, nx, nz).kind !== 'land') {
    e.x = nx;
    e.z = nz;
  } else e.yaw += 3 * dt;
  e.speed = speed;
}

/** True when the whole animal has open water above it, not just its centre. */
function openWater(sim, e, margin) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    if (!isWater(sim.level, e.x + Math.cos(a) * margin, e.z + Math.sin(a) * margin)) return false;
  }
  return isWater(sim.level, e.x, e.z);
}

// ── Sharks, and raider orcas (sharks with a turret) ────────────────────────────────────────────────────────────────
function updateShark(sim, e, dt) {
  const p = sim.player;
  const d = e.def;
  const dist = distTo(e, p);

  if (e.state === 'leap') {
    const t = Math.min(1, e.t / e.leapT);
    e.x = e.sx + (e.ex - e.sx) * t;
    e.z = e.sz + (e.ez - e.sz) * t;
    // Out of the water and over him; or, if he's diving, down through where he is.
    const peak = e.peak ?? d.peak;
    e.y = -1 + 4 * peak * t * (1 - t);
    e.pitch = Math.atan2(4 * peak * (1 - 2 * t), e.leapLen);
    if (!e.hit && dist < 1.75 && Math.abs(e.y - (p.y + 1.2)) < 2) {
      e.hit = true;
      sim.hurtPlayer(d.damage, e);
    }
    if (t >= 1) {
      sim.emit('splash', { x: e.x, z: e.z, size: 1 });
      enter(e, 'circle');
      e.wait = 1.6 + sim.rng() * 2;
    }
    return;
  }
  e.pitch *= Math.exp(-8 * dt);
  e.stun = Math.max(0, e.stun - dt);
  const open = openWater(sim, e, 1.3);

  if (e.state === 'windup') {
    e.yaw = turnToward(e.yaw, yawTo(e, p), 6 * dt);
    e.speed = 1;
    e.y = approach(e.y, -0.5, 4 * dt);
    if (e.stun > 0) {
      enter(e, 'circle');
      e.wait = 1.5;
    } else if (e.t > d.windup && !startLeap(sim, e)) {
      enter(e, 'circle');
      e.wait = 0.8;
    }
    return;
  }

  if (e.state === 'aim') {
    e.yaw = turnToward(e.yaw, yawTo(e, p), 5 * dt);
    e.speed = 1;
    e.y = approach(e.y, 0.1, 3 * dt);
    if (e.stun > 0 || e.shots >= d.shots) {
      enter(e, 'circle');
      e.wait = 1 + sim.rng() * 1.5;
    } else if (e.t > d.aim + e.shots * d.shotGap) {
      e.shots++;
      sim.shoot(e);
    }
    return;
  }

  // Circle, tightening until it is in range.
  const a = Math.atan2(e.x - p.x, e.z - p.z) + e.side * 0.6;
  const ring = d.shots ? 12 : 9;
  swim(sim, e, p.x + Math.sin(a) * ring, p.z + Math.cos(a) * ring, e.stun > 0 ? 2 : d.speed, 2.6, dt);
  e.y = approach(e.y, open ? -0.55 : -2.3, 3.2 * dt);
  // No cheap shots from behind the camera.
  if (e.t <= e.wait || e.stun > 0 || !open || e.z > p.z + 4.5) return;
  if (d.shots && dist < 24 && e.attacks++ % 3 !== 2) {
    enter(e, 'aim');
    e.shots = 0;
    sim.emit('windup', { id: e.id, kind: e.type });
  } else if (dist > 4.5 && dist < 15) {
    enter(e, 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

function startLeap(sim, e) {
  const p = sim.player;
  const tx = p.x + p.vx * 0.22;
  const tz = p.z + p.vz * 0.22;
  const dist = Math.max(0.1, Math.hypot(tx - e.x, tz - e.z));
  const dx = (tx - e.x) / dist;
  const dz = (tz - e.z) / dist;
  for (let len = dist + 4; len < 28; len += 1) {
    const x = e.x + dx * len;
    const z = e.z + dz * len;
    if (!isWater(sim.level, x, z) || !isWater(sim.level, x + dx * 1.5, z + dz * 1.5)) continue;
    Object.assign(e, { sx: e.x, sz: e.z, ex: x, ez: z, leapLen: len, leapT: len / e.def.leapSpeed, hit: false, peak: p.under ? Math.min(-0.5, p.y + 2.2) : e.def.peak });
    e.yaw = Math.atan2(dx, dz);
    enter(e, 'leap');
    sim.emit('splash', { x: e.x, z: e.z, size: 1 });
    return true;
  }
  return false;
}

// ── Orca boss ─────────────────────────────────────────────────────────────
function updateOrca(sim, e, dt) {
  const p = sim.player;
  const d = e.def;
  const arena = sim.encounter.arena;
  const enraged = e.hp < e.maxHp * 0.5;
  const pace = enraged ? 0.78 : 1;

  if (enraged && !e.summoned) {
    e.summoned = true;
    sim.emit('enrage', { id: e.id });
    for (const s of [-1, 1]) sim.spawn({ type: 'raider', x: arena.x + s * 20, z: arena.z + 6 });
  }

  switch (e.state) {
    case 'circle': {
      // Patrol the far side of the arena so the fight stays in front of the camera.
      const behind = e.z > arena.z + 4;
      if (behind) e.side = e.x > arena.x ? 1 : -1;
      const a = Math.atan2(e.x - arena.x, e.z - arena.z) + e.side * 0.45;
      swim(sim, e, arena.x + Math.sin(a) * d.orbit, arena.z + Math.cos(a) * d.orbit, d.speed, 2, dt);
      const open = openWater(sim, e, 3);
      e.y = approach(e.y, open ? -0.6 : -3.6, 3.5 * dt);
      e.pitch *= Math.exp(-5 * dt);
      if (e.t > 2.3 * pace && open && !behind) {
        const laser = e.attacks++ % 2 === 0;
        enter(e, laser ? 'laserCharge' : 'dive');
        if (laser) sim.emit('charge', { id: e.id, time: d.laserCharge });
        else sim.emit('splash', { x: e.x, z: e.z, size: 1.5 });
      }
      break;
    }
    case 'laserCharge':
      e.yaw = turnToward(e.yaw, yawTo(e, p), 4 * dt);
      e.y = approach(e.y, 0.2, 2 * dt);
      e.speed = 0;
      if (e.t > d.laserCharge) {
        enter(e, 'laser');
        e.sweep = e.side;
        e.side *= -1;
        e.baseYaw = yawTo(e, p);
        sim.emit('laser', { id: e.id });
      }
      break;
    case 'laser': {
      const k = e.t / d.laserTime;
      e.yaw = e.baseYaw + e.sweep * d.laserSweep * (1 - 2 * k);
      const dx = Math.sin(e.yaw);
      const dz = Math.cos(e.yaw);
      const hit = rayHit(sim.level, e.x, e.z, dx, dz, 46);
      e.laserLen = hit.dist;
      if (hit.block) sim.damageBlock(hit.block, ICE.laserDps * dt);
      const along = (p.x - e.x) * dx + (p.z - e.z) * dz;
      const perp = Math.abs((p.x - e.x) * dz - (p.z - e.z) * dx);
      const clearance = p.y - FLOE_TOP; // the beam skims the ice, so a jump clears it
      if (along > 0 && along < e.laserLen && perp < d.laserWidth && clearance < 0.95 && !p.under) sim.hurtPlayer(d.laserDamage, e);
      if (e.t > d.laserTime) enter(e, 'circle');
      break;
    }
    case 'dive':
      e.y = approach(e.y, -5, 6 * dt);
      e.pitch = approach(e.pitch, -0.5, 1.5 * dt);
      if (e.t > 0.9) {
        // Mark the slam where the bear is, but always on the ice.
        let mx = p.x - arena.x;
        let mz = p.z - arena.z;
        const md = Math.hypot(mx, mz);
        const max = arena.r - 4;
        if (md > max) {
          mx *= max / md;
          mz *= max / md;
        }
        e.ex = arena.x + mx;
        e.ez = arena.z + mz;
        enter(e, 'mark');
        sim.emit('mark', { x: e.ex, z: e.ez, r: d.slamRadius, time: d.slamWarn * pace + d.leapTime });
      }
      break;
    case 'mark':
      if (e.t > d.slamWarn * pace) {
        const a = Math.atan2(e.x - arena.x, e.z - arena.z);
        e.x = e.sx = arena.x + Math.sin(a) * 18;
        e.z = e.sz = arena.z + Math.cos(a) * 18;
        e.yaw = yawTo(e, { x: e.ex, z: e.ez });
        enter(e, 'leap');
        sim.emit('splash', { x: e.x, z: e.z, size: 2.6 });
      }
      break;
    case 'leap': {
      const t = Math.min(1, e.t / d.leapTime);
      e.x = e.sx + (e.ex - e.sx) * t;
      e.z = e.sz + (e.ez - e.sz) * t;
      e.y = -2 + 3.5 * t + 4 * 6 * t * (1 - t);
      e.pitch = 0.95 * (1 - 1.8 * t);
      if (t >= 1) {
        sim.emit('slam', { x: e.x, z: e.z, r: d.slamRadius });
        if (distTo(e, p) < d.slamRadius && p.y - FLOE_TOP < 1.4 && !p.under) sim.hurtPlayer(d.slamDamage, e);
        sim.crackAt(e.x, e.z, 2);
        for (const o of [...sim.level.obstacles]) if (Math.hypot(o.x - e.x, o.z - e.z) < o.r + 2.4) sim.damageBlock(o, 1e4);
        enter(e, 'beached');
      }
      break;
    }
    case 'beached':
      e.pitch = approach(e.pitch, 0, 4 * dt);
      e.y = 1.5;
      e.speed = 0;
      if (e.t > d.beached) {
        const a = e.yaw;
        e.sx = e.x;
        e.sz = e.z;
        let len = 6;
        const wet = (l) => isWater(sim.level, e.x + Math.sin(a) * l, e.z + Math.cos(a) * l);
        while (len < 40 && !(wet(len) && wet(len + 4))) len++; // past any hole, to open sea
        sim.openHole(e.x, e.z, ICE.slamHole);
        e.ex = e.x + Math.sin(a) * (len + 4);
        e.ez = e.z + Math.cos(a) * (len + 4);
        enter(e, 'slide');
      }
      break;
    case 'slide': {
      const t = Math.min(1, e.t / 0.9);
      e.x = e.sx + (e.ex - e.sx) * t;
      e.z = e.sz + (e.ez - e.sz) * t;
      e.y = 1.5 + 4 * 1.2 * t * (1 - t) - 3.2 * t * t;
      e.pitch = -0.5 * t;
      if (t >= 1) {
        sim.emit('splash', { x: e.x, z: e.z, size: 2.6 });
        enter(e, 'circle');
      }
      break;
    }
  }
  e.yaw = wrapAngle(e.yaw);
}
