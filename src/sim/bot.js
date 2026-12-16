import { NO_INPUT } from './sim.js';
import { targetable } from './enemies.js';

/** Plays the game imperfectly. Used to prove the level can be finished, and for ?autoplay. */
export function botInput(sim) {
  const p = sim.player;
  const input = { ...NO_INPUT };
  const enc = sim.encounter;
  const near = sim.enemies
    .filter(targetable)
    .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.z - p.z) }))
    .sort((a, b) => a.d - b.d);

  let gx = 0;
  let gz = sim.level.home.z;
  if (sim.active) {
    const c = enc.arena ?? { x: 0, z: enc.id === 'sharks' ? -89.5 : -30 };
    const a = sim.time * 0.7;
    gx = c.x + Math.sin(a) * 5;
    gz = c.z + Math.cos(a) * 5;
  } else if (enc) gz = enc.triggerZ - 3;
  const gd = Math.hypot(gx - p.x, gz - p.z);
  if (gd > 0.5) {
    input.moveX = (gx - p.x) / gd;
    input.moveZ = (gz - p.z) / gd;
  }
  for (const o of sim.level.obstacles) {
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    if (Math.hypot(dx, dz) < o.r + 1.6) input.moveX += dx >= 0 ? 1.4 : -1.4;
  }
  input.aimX = gx;
  input.aimZ = gz;

  const target = near[0];
  if (target) {
    input.aimX = target.e.x;
    input.aimZ = target.e.z;
    input.fire = p.heat < 0.93;
    input.blast = true;
    input.claw = target.d < 4;
    input.roar = near.filter((n) => n.d < 8).length >= 2;
  }
  for (const e of sim.enemies) {
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    if ((e.state === 'lunge' || (e.state === 'leap' && e.type === 'shark')) && d < 4) input.dash = true;
    if (e.state === 'laser' && sim.time % 0.9 < 0.1) input.jump = true;
    if (e.type === 'orca' && (e.state === 'mark' || e.state === 'leap')) {
      const ox = p.x - e.ex;
      const oz = p.z - e.ez;
      const od = Math.hypot(ox, oz) || 1;
      if (od < 7) {
        input.moveX = ox / od || 1;
        input.moveZ = oz / od;
        input.dash = true;
      }
    }
  }
  if (p.swimming && sim.time % 1 < 0.05) input.jump = true;
  return input;
}
