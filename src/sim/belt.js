import { targetable } from './enemies.js';
import { BELT } from './tuning.js';

/** The belt's button: his paw takes a moment to reach it, then a wave runs out and stuns everyone it passes. */
export function updateBelt(sim, dt, press) {
  const p = sim.player;
  p.beltCd = Math.max(0, p.beltCd - dt);
  if (press && sim.belt && p.beltCd <= 0) {
    p.beltCd = BELT.cooldown;
    p.beltT = BELT.windup;
    sim.emit('beltPress');
  }
  if (p.beltT > 0 && (p.beltT -= dt) < 1e-6) {
    p.beltT = 0;
    sim.pulse = { r: 0, hit: new Set() };
    sim.emit('pulse', { x: p.x, y: p.y, z: p.z });
  }
  const w = sim.pulse;
  if (!w) return;
  // It stays centred on him, so it works at full speed on the snowboard too.
  w.r += BELT.speed * dt;
  for (const e of [...sim.enemies]) {
    if (w.hit.has(e.id) || e.hp <= 0 || Math.hypot(e.x - p.x, e.z - p.z) > w.r + e.r) continue;
    w.hit.add(e.id);
    e.shock = e.def.boss ? BELT.bossStun : BELT.stun;
    sim.emit('shocked', { id: e.id, x: e.x, y: e.y + e.def.center, z: e.z });
    if (targetable(e)) sim.damage(e, BELT.damage, { beam: true });
  }
  for (const b of sim.bolts)
    if (!b.dead && Math.hypot(b.x - p.x, b.z - p.z) < w.r) {
      b.dead = true;
      sim.emit('boltHit', { x: b.x, y: b.y, z: b.z, snow: b.snow, ray: b.ray });
    }
  if (w.r >= BELT.radius) sim.pulse = null;
}
