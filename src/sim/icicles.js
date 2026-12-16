import { clamp, wrapAngle } from './math.js';
import { rayHit, surfaceAt } from './world.js';
import { targetable } from './enemies.js';
import { WEAPONS } from './tuning.js';

/** The icicle gun: spikes that really fly, bend a little towards their target, and stick. Enough of them in one animal burst. */
export function fireIcicle(sim, dt, p) {
  const w = WEAPONS.icicle, dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
  const { hits } = sim.trace(dx, dz, w.range, w.width);
  p.shotT -= dt;
  if (p.shotT > 1e-6) return;
  p.shotT = w.gap;
  const e = hits[0]?.e, y = p.y + 1.5, d = Math.max(3, hits[0]?.along ?? 20);
  const side = (sim.nextId % 2 ? 1 : -1) * 0.12;
  // Nose against the ice, the barrel is already inside it: start further back so the spike still hits.
  const out = Math.min(1.6, Math.max(0, rayHit(sim.level, p.x, p.z, dx, dz, 1.6).dist - 0.05));
  sim.spikes.push({
    id: sim.nextId++, target: e?.id ?? 0, x: p.x + dx * out + dz * side, y, z: p.z + dz * out - dx * side,
    vx: dx * w.speed + (p.riding ? p.vx : 0), vy: e ? ((e.y + e.def.center - y) / d) * w.speed : 0, vz: dz * w.speed + (p.riding ? p.vz : 0), t: 0,
  });
  sim.emit('spike', { x: p.x + dx * 1.6, y, z: p.z + dz * 1.6 });
}

function strike(sim, e, s) {
  const w = WEAPONS.icicle, L = Math.hypot(s.vx, s.vz) || 1;
  e.spikes = (e.spikes ?? 0) + 1;
  e.spikeT = 0;
  sim.emit('spikeHit', { id: e.id, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz });
  sim.damage(e, w.damage, { kx: (s.vx / L) * 1.5, kz: (s.vz / L) * 1.5, beam: true });
  if (e.spikes < w.burst && e.hp > 0) return;
  // All of them go at once.
  e.spikes = 0;
  sim.emit('spikeBurst', { id: e.id, x: e.x, y: e.y + e.def.center, z: e.z });
  for (const o of [...sim.enemies]) if (targetable(o) && Math.hypot(o.x - e.x, o.z - e.z) < w.reach + o.r) sim.damage(o, w.burstDamage);
}

export function updateSpikes(sim, dt) {
  const w = WEAPONS.icicle;
  for (const s of sim.spikes) {
    s.t += dt;
    const goal = s.target && sim.enemies.find((e) => e.id === s.target && targetable(e));
    if (goal) {
      const v = Math.hypot(s.vx, s.vz), yaw = Math.atan2(s.vx, s.vz), dx = goal.x - s.x, dz = goal.z - s.z, d = Math.hypot(dx, dz);
      const turn = clamp(wrapAngle(Math.atan2(dx, dz) - yaw), -w.turn * dt, w.turn * dt);
      s.vx = Math.sin(yaw + turn) * v;
      s.vz = Math.cos(yaw + turn) * v;
      if (d > 1) s.vy = ((goal.y + goal.def.center - s.y) / d) * v;
    }
    const L = Math.hypot(s.vx, s.vz), step = L * dt;
    const { dist, block } = rayHit(sim.level, s.x, s.z, s.vx / L, s.vz / L, step);
    let best = null, at = dist;
    for (const e of sim.enemies) {
      if (!targetable(e) || Math.abs(s.y - e.y - e.def.center) > e.r + 1) continue;
      const h = e.def.half ?? 0;
      for (let k = -h; k <= h; k += 2) {
        const ex = e.x + Math.sin(e.yaw) * k - s.x, ez = e.z + Math.cos(e.yaw) * k - s.z;
        const along = clamp((ex * s.vx + ez * s.vz) / L, 0, at);
        if (Math.hypot(ex - (s.vx / L) * along, ez - (s.vz / L) * along) < e.r * 0.9 + 0.25) [best, at] = [e, along];
      }
    }
    s.x += (s.vx / L) * at;
    s.z += (s.vz / L) * at;
    s.y += s.vy * (at / L);
    if (best) {
      s.dead = true;
      strike(sim, best, s);
    } else if (block || s.y < surfaceAt(sim.level, s.x, s.z).height) {
      s.dead = true;
      sim.emit('spikeHit', { id: 0, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz });
      if (block) sim.damageBlock(block, w.damage * 1.5);
    } else if (s.t * w.speed > w.range) s.dead = true;
  }
  sim.spikes = sim.spikes.filter((s) => !s.dead);
  // Left alone, the spikes melt out again.
  for (const e of sim.enemies) if (e.spikes && (e.spikeT = (e.spikeT ?? 0) + dt) > 3) e.spikes = 0;
}
