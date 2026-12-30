import { approach, clamp, smoothstep } from './math.js';
import { DIVE, SUB } from './tuning.js';

/** How far into the great hall he is, 0..1: some seas open out for the last fight. */
const inHall = (level, z) => (level.hall ? smoothstep(level.hall.from, level.hall.from - 12, z) * smoothstep(level.hall.to - 14, level.hall.to, z) : 0);
/** How far to each side he can swim at `z`, and how high the roof is there. */
export const seaHalf = (level, z) => level.halfWidth + ((level.hall?.half ?? 0) - level.halfWidth) * inHall(level, z);
export const roofAt = (level, z) => level.ceiling + ((level.hall?.roof ?? 0) - level.ceiling) * inHall(level, z);

/** The sea floor: gently rolling where he swims, rising into valley walls at the sides. */
export function seabedHeight(level, x, z) {
  let side = Math.max(0, Math.abs(x) - seaHalf(level, z) - 1);
  // The wreck lies in a hollow of its own.
  const w = level.wreck;
  if (w && side) side *= 1 - 0.9 * smoothstep(17, 8, Math.hypot(x - w.x, (z - w.z) * 0.75));
  const ripple = 0.35 * Math.sin(x * 0.23 + 1) * Math.cos(z * 0.16) + 0.16 * Math.sin(z * 0.41 + x * 0.27);
  const crags = Math.min(1, side / 6) * (1.5 * Math.sin(z * 0.19 + x * 0.1) + 0.9 * Math.sin(z * 0.43 - x * 0.31));
  return ripple + Math.min(roofAt(level, z) + 4, side ** 1.35 * 0.34) + crags * smoothstep(0, 4, side);
}

/** Lowest and highest his feet can go. */
export const diveRange = (level, x, z) => [seabedHeight(level, x, z) + DIVE.floor, roofAt(level, z) - DIVE.roof];

/** Up and down. Sideways is ordinary movement; left alone he drifts back to a comfortable depth. */
export function updateDepth(sim, dt, input) {
  const p = sim.player;
  const [lo, hi] = diveRange(sim.level, p.x, p.z);
  const rise = clamp(input.rise ?? 0, -1, 1);
  const want = rise ? rise * (sim.sub ? SUB : DIVE).rise : clamp((DIVE.cruise - p.y) * 0.7, -DIVE.drift, DIVE.drift);
  if (rise > 0 && !(p.rose > 0)) sim.emit('stroke');
  p.rose = rise;
  p.vy = approach(p.vy, want, DIVE.riseAccel * dt);
  p.y += p.vy * dt;
  if (p.y < lo || p.y > hi) {
    p.y = clamp(p.y, lo, hi);
    p.vy = 0;
  }
  if (sim.sub && p.dashT > 0) ram(sim);
}

/** Nose first into anything close ahead, once each per dash. */
function ram(sim) {
  const p = sim.player;
  const x = p.x + p.dashX * 2, z = p.z + p.dashZ * 2;
  for (const e of [...sim.enemies]) {
    if (e.rammed === p.dashes || Math.hypot(e.x - x, e.z - z) > e.r + SUB.reach || Math.abs(e.y + e.def.center - p.y - 1.1) > e.r + 1.6) continue;
    e.rammed = p.dashes;
    sim.damage(e, SUB.ram, { kx: p.dashX * SUB.knock, kz: p.dashZ * SUB.knock });
  }
}
