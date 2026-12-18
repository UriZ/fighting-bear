// Lava under the ice. Where it has melted through, it burns: the bear gets a scorch and a shove back out,
// anything else that wanders in takes a beating. The mammoth's stamping opens new cracks that cool again.
import { LAVA } from './tuning.js';
import { surfaceAt } from './world.js';

/** The pool (open or a fresh crack) that `x`, `z` stands in, if any. */
export function lavaAt(level, x, z, pad = 0) {
  return level.lava?.find((o) => Math.hypot(x - o.x, z - o.z) < o.r + pad) ?? null;
}

/**
 * The lava river running under the ice at `x`, `z`, if any. The centre line wanders exactly as the
 * ground shader draws it (`lavaGlow` in view/fireworld.js); `w` is how far either side glows.
 */
export function riverAt(level, x, z) {
  return level.rivers?.find((r) => {
    const tilt = r.tilt ?? 0, w = r.w ?? 3;
    const zc = r.z + (x / 40) * tilt + Math.sin(x * 0.13 + r.z) * 2.6 + Math.sin(x * 0.31 + r.z * 0.7) * 1.1;
    return Math.abs(z - zc) < w * 0.8;
  }) ?? null;
}

/** A crack in the ice with lava welling up in it, for `LAVA.crack` seconds. */
export function openCrack(sim, x, z, r = LAVA.crackR) {
  const o = { x, z, r, life: LAVA.crack, crack: true };
  sim.level.lava.push(o);
  sim.emit('fissure', { x, z, r });
  return o;
}

export function updateLava(sim, dt) {
  const L = sim.level;
  if (!L.lava?.length) return;
  L.lava = L.lava.filter((o) => !o.crack || (o.life -= dt) > 0);
  const p = sim.player;
  const pool = lavaAt(L, p.x, p.z, -0.35);
  // In the air he can jump clean over a crack. On his feet he's scorched, and shoved back out the shortest way.
  if (pool && p.y - surfaceAt(L, p.x, p.z).height < 0.5) {
    let dx = p.x - pool.x, dz = p.z - pool.z, d = Math.hypot(dx, dz);
    if (d < 0.05) [dx, dz, d] = [-Math.sin(p.yaw), -Math.cos(p.yaw), 1];
    p.x += (dx / d) * LAVA.shove * dt;
    p.z += (dz / d) * LAVA.shove * dt;
    if (sim.hurtPlayer(LAVA.burn, pool)) sim.emit('burn', { x: p.x, z: p.z });
  }
  for (const e of sim.enemies) {
    if (e.hp <= 0 || e.def.boss || e.aquatic || e.def.flies || !lavaAt(L, e.x, e.z, -0.2)) continue;
    // A steady burn, not a blow every frame: no hit sound or hit-stop, just the sparks of the burn below.
    sim.damage(e, LAVA.enemyDps * dt, { quiet: true });
    if (sim.rng() < dt * 6) sim.emit('burn', { x: e.x, z: e.z, enemy: true });
  }
}
