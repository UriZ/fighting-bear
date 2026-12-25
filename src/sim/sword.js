// The light sword. Hold fire and he runs through a combo, like a movie sword fight: sweep, backhand,
// a chop from overhead, a rising cut, a twirl, a lunging stab, a somersault that slams down where he
// lands, and a double spin, with some one-handed moves in among them. Bolts caught by the blade are knocked out of the air. Let go for a moment
// and the combo starts again.
import { SWORD_MOVES, SWORD_RESET, WEAPONS } from './tuning.js';
import { targetable } from './enemies.js';
import { wrapAngle } from './math.js';
import { pushOut, surfaceAt } from './world.js';

/** The move he is in, or about to start. */
export const swordMove = (p) => SWORD_MOVES[p.combo ?? 0];

export function updateSword(sim, dt, held) {
  const p = sim.player, w = WEAPONS.sword;
  if (p.swing > 0) {
    const m = swordMove(p), was = p.swing;
    p.swing += dt / (w.swing * m.time);
    if (m.lunge) carry(sim, p, m, dt);
    if (m.land) {
      // The slam comes when he touches down, however long that takes.
      if (!p.struck && p.swing > 0.25 && (p.grounded || p.swimming || p.swing >= 1)) {
        p.struck = true;
        strike(sim, p, m);
        sim.emit('swordslam', { x: p.x, z: p.z, r: m.reach });
      }
    } else for (const h of m.hits) if (was < h && p.swing >= h) strike(sim, p, m);
    if (p.swing < 1) return;
    // Done: straight into the next move if fire is still held.
    p.swing = 0;
    p.swingGap = 0;
  } else p.swingGap = (p.swingGap ?? 99) + dt;
  if (!held) return;
  // Straight on from the last move, or back to the first after a pause.
  const next = p.combo === undefined || p.swingGap > SWORD_RESET ? 0 : (p.combo + 1) % SWORD_MOVES.length;
  Object.assign(p, { swing: 1e-6, struck: false, combo: next, swingDir: -(p.swingDir || 1) });
  const m = SWORD_MOVES[next];
  if (m.leap && p.grounded && !p.riding) {
    p.vy = m.leap;
    p.grounded = false;
  }
  sim.emit('swing', { dir: p.swingDir, move: m.name });
}

/** Carry him forward: a stab lunges for its first part, a somersault for as long as he is up. */
function carry(sim, p, m, dt) {
  if (p.riding || p.diving || p.under) return;
  if (m.leap ? p.grounded && p.swing > 0.1 : p.swing > 0.45) return;
  const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
  // A stab stops at whatever it runs into; a somersault goes right over.
  if (!m.leap) {
    for (const e of sim.enemies) if (targetable(e) && Math.hypot(e.x - p.x, e.z - p.z) < e.r + p.radius + 0.6 && (e.x - p.x) * dx + (e.z - p.z) * dz > 0) return;
    if (surfaceAt(sim.level, p.x + dx, p.z + dz).kind === 'water') return;
  }
  p.x += dx * m.lunge * dt;
  p.z += dz * m.lunge * dt;
  pushOut(sim.level, p, p.radius);
}

/** Is `x`, `z` inside the sweep of this move? */
const inArc = (p, m, x, z, r) => {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  return d < m.reach + r && (d < r + 0.6 || Math.abs(wrapAngle(Math.atan2(dx, dz) - p.yaw)) < m.arc / 2);
};

function strike(sim, p, m) {
  const w = WEAPONS.sword;
  let hits = 0;
  for (const e of sim.enemies) {
    if (!targetable(e) || !inArc(p, m, e.x, e.z, e.r)) continue;
    if (Math.abs(e.y + e.def.center - (p.y + 1.3)) > 2.5 + e.r) continue; // out of reach overhead
    const d = Math.hypot(e.x - p.x, e.z - p.z) || 1, knock = w.knock * m.power;
    sim.damage(e, (e.def.boss ? w.bossDamage : w.damage) * m.power, { kx: ((e.x - p.x) / d) * knock, kz: ((e.z - p.z) / d) * knock });
    sim.emit('slice', { id: e.id, x: e.x, y: e.y + e.def.center, z: e.z, move: m.name });
    hits++;
  }
  for (const b of sim.bolts) {
    if (b.dead || !inArc(p, m, b.x, b.z, 0.8)) continue;
    b.dead = true;
    sim.emit('deflect', { x: b.x, y: b.y, z: b.z });
  }
  for (const o of [...sim.level.obstacles]) if (o.kind !== 'berg' && inArc(p, m, o.x, o.z, o.r)) sim.damageBlock(o, w.damage * m.power);
  p.hits = hits;
}
