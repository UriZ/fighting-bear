// The light sword. Hold fire and he swings it, back and forth, cutting everything in a wide arc in front of him.
// Each swing bites a moment after it starts; bolts caught by the blade are knocked out of the air.
import { WEAPONS } from './tuning.js';
import { targetable } from './enemies.js';
import { wrapAngle } from './math.js';

export function updateSword(sim, dt, held) {
  const p = sim.player, w = WEAPONS.sword;
  if (p.swing > 0) {
    p.swing += dt / w.swing;
    if (!p.struck && p.swing * w.swing >= w.strike) {
      p.struck = true;
      strike(sim, p);
    }
    if (p.swing >= 1) p.swing = 0;
  }
  if (held && !(p.swing > 0)) {
    Object.assign(p, { swing: 1e-6, struck: false, swingDir: -(p.swingDir || 1) });
    sim.emit('swing', { dir: p.swingDir });
  }
}

/** Is `x`, `z` inside the sweep of the blade? */
const inArc = (p, x, z, r) => {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  return d < WEAPONS.sword.reach + r && (d < r + 0.6 || Math.abs(wrapAngle(Math.atan2(dx, dz) - p.yaw)) < WEAPONS.sword.arc / 2);
};

function strike(sim, p) {
  const w = WEAPONS.sword;
  let hits = 0;
  for (const e of sim.enemies) {
    if (!targetable(e) || !inArc(p, e.x, e.z, e.r)) continue;
    if (Math.abs(e.y + e.def.center - (p.y + 1.3)) > 2.5 + e.r) continue; // out of reach overhead
    const d = Math.hypot(e.x - p.x, e.z - p.z) || 1;
    sim.damage(e, e.def.boss ? w.bossDamage : w.damage, { kx: ((e.x - p.x) / d) * w.knock, kz: ((e.z - p.z) / d) * w.knock });
    sim.emit('slice', { id: e.id, x: e.x, y: e.y + e.def.center, z: e.z });
    hits++;
  }
  for (const b of sim.bolts) {
    if (b.dead || !inArc(p, b.x, b.z, 0.8)) continue;
    b.dead = true;
    sim.emit('deflect', { x: b.x, y: b.y, z: b.z });
  }
  for (const o of [...sim.level.obstacles]) if (o.kind !== 'berg' && inArc(p, o.x, o.z, o.r)) sim.damageBlock(o, w.damage);
  p.hits = hits;
}
