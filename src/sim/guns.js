// The sea plane's machine gun, on a turret in front of the cockpit. It swings round to wherever he aims,
// all but straight back, and tips up or down to meet what it's pointed at.
import { WEAPONS } from './tuning.js';
import { clamp, wrapAngle } from './math.js';

/** Height of the gun above the plane's keel. */
export const GUN_Y = 2.6;
/** How far round the turret turns either way from the nose. */
export const TURRET_ARC = 2.6;

/** In the cockpit the guns come first; what he carried before stays in the list. */
export function armGuns(sim) {
  if (!sim.weapons.includes('guns')) {
    sim.before = sim.weapon;
    sim.weapons.unshift('guns');
  }
  if (sim.weapon !== 'guns') sim.equip('guns');
}

/** Out of the plane: the guns stay with it. */
export function stowGuns(sim) {
  const i = sim.weapons.indexOf('guns');
  if (i < 0) return;
  sim.weapons.splice(i, 1);
  if (sim.weapon === 'guns') sim.equip(sim.weapons.includes(sim.before) ? sim.before : sim.weapons.at(-1));
}

/** Which way the turret points: where he aims, short of straight behind. */
export function turretYaw(p) {
  return p.heading + clamp(wrapAngle(p.yaw - p.heading), -TURRET_ARC, TURRET_ARC);
}
/** The gun's line across the water, and its height. */
export function gunLine(p) {
  const a = turretYaw(p);
  return { dx: Math.sin(a), dz: Math.cos(a), y: p.y + GUN_Y };
}

/** What a burst meets: the nearest thing close enough to the line, in height as well as across. */
export function gunTarget(sim, p) {
  const w = WEAPONS.guns, g = gunLine(p);
  for (const { e, along } of sim.alongRay(g.dx, g.dz, w.range, w.width)) {
    // The gun tips up a long way, down not so far.
    const off = e.y + e.def.center - g.y, slack = e.r + w.tall, d = Math.max(0, along);
    if (off < slack + d * w.up && off > -slack - d * w.down) return { e, along };
  }
  return null;
}

export function fireGuns(sim, dt, p) {
  const w = WEAPONS.guns, g = gunLine(p);
  const hit = gunTarget(sim, p);
  const reach = hit ? hit.along : w.range;
  p.beamEnd = hit
    ? { x: hit.e.x, y: hit.e.y + hit.e.def.center, z: hit.e.z, id: hit.e.id }
    : { x: p.x + g.dx * reach, y: g.y - reach * 0.04, z: p.z + g.dz * reach, id: 0 };
  p.shotT -= dt;
  if (p.shotT > 1e-6) return;
  p.shotT = w.gap;
  const spray = (sim.rng() - 0.5) * 2 * w.spread * reach;
  const { x, y, z } = p.beamEnd;
  sim.emit('gunfire', { x: x + g.dz * spray, y: y + (sim.rng() - 0.5) * 0.4, z: z - g.dx * spray, id: hit?.e.id ?? 0 });
  if (hit) sim.damage(hit.e, w.damage, { kx: g.dx * w.knock, kz: g.dz * w.knock, beam: true });
}
