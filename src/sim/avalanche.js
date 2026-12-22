// The avalanche: a wall of snow coming down the mountain behind him, ice crashing down onto the course ahead,
// and the slope splitting open in cracks he has to jump. Only on a level with `avalanche` set.
import { clamp } from './math.js';
import { courseX } from './slope.js';
import { laneHalf } from './sea.js';
import { RIDE } from './tuning.js';

/**
 * `gap` is how far behind the wall settles while he rides well, `base` the speed it never drops below, so if he
 * brakes or crashes it catches him. Inside it (`reach`) he's knocked about: `damage` every `every` seconds.
 * Ice falls every `seracEvery` seconds, landing `seracTime` later where he'll be, `seracR` across.
 * Down in a crack costs `crackDamage`, and he's thrown out the far side.
 */
export const AVA = {
  gap: 24, base: 17.5, pull: 0.55, reach: 2.5, damage: 16, every: 0.7,
  seracEvery: 2.3, seracTime: 1.5, seracR: 2.6, seracDamage: 9, crackDamage: 18,
};

/** Wake the mountain: the wall starts up behind him. */
export function startAvalanche(sim, behind = AVA.gap + 16) {
  sim.avalanche = { z: sim.player.z + behind, v: AVA.base, on: true, hitT: 0, seracT: AVA.seracEvery, done: false };
  sim.seracs = [];
  sim.emit('rumble', { z: sim.avalanche.z });
}

/** The ice and cracks the view should draw. */
export const crackAt = (L, z) => (L.crevasses ?? []).find((c) => z <= c.z && z > c.z - c.w);

export function updateAvalanche(sim, dt) {
  const L = sim.level, p = sim.player, a = sim.avalanche;
  updateSeracs(sim, dt);
  if (!a?.on) return;
  const stop = L.avalanche.stop;
  if (p.riding) {
    // Settle `gap` behind him; never slower than `base`, so stopping is never safe.
    const d = a.z - p.z;
    a.v = Math.max(AVA.base, -p.vz + (d - AVA.gap) * AVA.pull);
  } else a.v = AVA.base;
  // It runs out on the flat at the bottom.
  if (a.z < stop + 60) a.v *= clamp((a.z - stop) / 60, 0.1, 1);
  a.z -= a.v * dt;
  if (a.z <= stop + 0.5 && !a.done) {
    a.done = true;
    a.on = false;
    sim.emit('settle', { z: a.z });
    return;
  }
  // Caught: tumbled forward in the snow.
  a.hitT = Math.max(0, a.hitT - dt);
  if (a.z - p.z < AVA.reach && a.hitT <= 0 && sim.phase === 'playing') {
    a.hitT = AVA.every;
    p.invuln = 0;
    sim.hurtPlayer(AVA.damage, { x: p.x, z: a.z + 5 });
    if (p.riding) p.vz = Math.min(p.vz, -RIDE.boostSpeed);
    sim.emit('buried', { x: p.x, z: p.z });
  }
  // Ice breaking off the walls ahead, aimed at where he'll be.
  if (p.riding && p.z > L.rideEnd + 80) {
    a.seracT -= dt;
    if (a.seracT <= 0) {
      a.seracT = AVA.seracEvery * (0.75 + sim.rng() * 0.5);
      const z = p.z + p.vz * AVA.seracTime;
      const mid = courseX(L, z), half = laneHalf(L, z) - AVA.seracR;
      const x = clamp(p.x + p.vx * AVA.seracTime * 0.5 + (sim.rng() - 0.5) * 7, mid - half, mid + half);
      const o = { id: sim.nextId++, x, z, t: 0, r: AVA.seracR, side: sim.rng() < 0.5 ? -1 : 1 };
      sim.seracs.push(o);
      sim.emit('serac', { id: o.id, x, z, r: o.r, time: AVA.seracTime });
    }
  }
}

function updateSeracs(sim, dt) {
  const p = sim.player;
  for (const o of sim.seracs ?? []) {
    o.t += dt;
    if (o.t < AVA.seracTime) continue;
    sim.emit('seracFall', { x: o.x, z: o.z, r: o.r });
    if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + p.radius && p.grounded) sim.hurtPlayer(AVA.seracDamage, o);
  }
  if (sim.seracs) sim.seracs = sim.seracs.filter((o) => o.t < AVA.seracTime);
}

/** On the board, over a crack and not in the air: down he goes, and is thrown out the far side. */
export function crackCheck(sim) {
  const p = sim.player, c = crackAt(sim.level, p.z);
  if (!c || !p.grounded || !p.riding) return;
  sim.hurtPlayer(AVA.crackDamage, { x: p.x, z: c.z + 2 });
  p.z = c.z - c.w - 1;
  p.vy = RIDE.pop;
  p.grounded = false;
  sim.emit('crevasse', { x: p.x, z: c.z - c.w / 2 });
}
