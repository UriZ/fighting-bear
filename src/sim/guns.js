// The sea plane's twin machine guns. They fire where the plane points, so you aim by flying.
import { WEAPONS } from './tuning.js';

/** Height of the gun line above the plane's keel. */
export const GUN_Y = 1.5;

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

/** Where the guns point: along the heading, tilted with the nose. */
export function gunLine(p) {
  return { dx: Math.sin(p.heading), dz: Math.cos(p.heading), slope: Math.tan(p.pitch ?? 0), y: p.y + GUN_Y };
}

/** What a burst meets: the nearest thing close enough to the line, in height as well as across. */
export function gunTarget(sim, p) {
  const w = WEAPONS.guns, g = gunLine(p);
  for (const { e, along } of sim.alongRay(g.dx, g.dz, w.range, w.width)) {
    const off = e.y + e.def.center - (g.y + Math.max(0, along) * g.slope);
    if (Math.abs(off) < e.r + w.tall + Math.max(0, along) * w.cone) return { e, along };
  }
  return null;
}

export function fireGuns(sim, dt, p) {
  const w = WEAPONS.guns, g = gunLine(p);
  const hit = gunTarget(sim, p);
  const reach = hit ? hit.along : w.range;
  p.beamEnd = hit
    ? { x: hit.e.x, y: hit.e.y + hit.e.def.center, z: hit.e.z, id: hit.e.id }
    : { x: p.x + g.dx * reach, y: g.y + reach * g.slope, z: p.z + g.dz * reach, id: 0 };
  p.shotT -= dt;
  if (p.shotT > 1e-6) return;
  p.shotT = w.gap;
  p.gunSide = -(p.gunSide || 1);
  const spray = (sim.rng() - 0.5) * 2 * w.spread * reach;
  const { x, y, z } = p.beamEnd;
  sim.emit('gunfire', { x: x + g.dz * spray, y: y + (sim.rng() - 0.5) * 0.4, z: z - g.dx * spray, id: hit?.e.id ?? 0, side: p.gunSide });
  if (hit) sim.damage(hit.e, w.damage, { kx: g.dx * w.knock, kz: g.dz * w.knock, beam: true });
}
