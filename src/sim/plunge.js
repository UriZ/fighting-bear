// Diving wherever there is open water. On foot he swims down, along the sea floor and under the floes, and floats
// back up when he lets go; coming up fast throws him clear of the water. On the jet ski, the sea plane or the
// surfboard he ducks the whole thing under and bursts back out.
import { approach, clamp, smoothstep } from './math.js';
import { DIVE, DUCK, PLAYER, PLUNGE } from './tuning.js';
import { SWIM_Y, landHeight, surfaceAt } from './world.js';
import { seaHeight } from './sea.js';

/** Is there a sea here to dive into on foot? (Under the ice he is always diving; see dive.js.) */
export const hasSea = (L) => !L.space && !L.fire && !L.forest && !L.clouds && !['slope', 'deep', 'cave'].includes(L.kind);

/** The sea floor: it falls away from the shore, then rolls gently. */
export function bedHeight(L, x, z) {
  const h = landHeight(L, x, z);
  if (!hasSea(L)) return h;
  let out = 99;
  for (const l of L.land) out = Math.min(out, Math.max(z - l.zMax, l.zMin - z));
  if (out <= 0) return h;
  const k = smoothstep(0, 16, out);
  return h - PLUNGE.depth * k + k * (0.7 * Math.sin(x * 0.16 + 1) * Math.cos(z * 0.13) + 0.3 * Math.sin(z * 0.37 + x * 0.24));
}

/** Lowest and highest his feet can go, and whether there is ice overhead. */
export function plungeRange(L, x, z) {
  const roofed = surfaceAt(L, x, z).kind === 'floe';
  return { lo: bedHeight(L, x, z) + DIVE.floor, hi: roofed ? PLUNGE.roof : SWIM_Y + seaHeight(L, x, z), roofed };
}

/** Swimming under the surface. Returns false when he's not diving, and the ordinary rules apply. */
export function updatePlunge(sim, dt, input) {
  const p = sim.player, L = sim.level, rise = Math.sign(input.rise ?? 0);
  if (!p.under && !(rise < 0 && p.swimming && hasSea(L))) return false;
  const { lo, hi, roofed } = plungeRange(L, p.x, p.z);
  if (!p.under) {
    if (roofed || hi - lo < 1.5) return false;
    Object.assign(p, { under: true, vy: -3 });
    sim.emit('plunge', { x: p.x, z: p.z });
  }
  if (lo >= hi) {
    // Run out of water: up the beach.
    p.under = false;
    p.vy = 0;
    return false;
  }
  if (rise > 0 && !(p.rose > 0)) sim.emit('stroke');
  p.rose = rise;
  p.vy = approach(p.vy, rise ? rise * (rise > 0 ? PLUNGE.up : DIVE.rise) : PLUNGE.float, DIVE.riseAccel * dt);
  p.y = Math.max(lo, p.y + p.vy * dt);
  p.swimming = true;
  p.grounded = false;
  if (p.y <= lo) p.vy = Math.max(0, p.vy);
  if (p.y < hi) return true;
  if (roofed) {
    p.y = approach(p.y, hi, 10 * dt);
    p.vy = Math.min(0, p.vy);
    return true;
  }
  // Back at the top: a hard kick throws him out of the water.
  const leap = p.vy > PLUNGE.leapAt;
  Object.assign(p, { under: false, y: hi, vy: leap ? PLAYER.jump : 0, swimming: !leap });
  sim.emit('breach', { x: p.x, z: p.z, leap });
  return true;
}

/**
 * Ducking whatever he's riding under the water. `p.dunk` is how deep it is; the ride's own height is measured
 * from that. Returns the speed he comes out at on the step he does, otherwise 0.
 */
export function updateDuck(sim, dt, rise, wet) {
  const p = sim.player;
  const down = wet && rise < 0 && (p.duckT ?? 0) < DUCK.longest && (p.dunk > 0 || p.duckCd <= 0 || p.duckCd === undefined);
  p.duckCd = Math.max(0, (p.duckCd ?? 0) - dt);
  if (!p.dunk) {
    if (!down) return 0;
    Object.assign(p, { dunk: 1e-3, dunkV: 2, duckT: 0 });
    sim.emit('plunge', { x: p.x, z: p.z });
  }
  p.duckT += dt;
  p.dunkV = approach(p.dunkV, down ? clamp((DUCK.depth - p.dunk) * 5, -1, DUCK.sink) : -DUCK.rise, DUCK.accel * dt);
  p.dunk += p.dunkV * dt;
  p.under = p.dunk > 0.9;
  if (p.dunk > 0) return 0;
  const out = -p.dunkV;
  Object.assign(p, { dunk: 0, dunkV: 0, duckT: 0, under: false, duckCd: DUCK.cooldown });
  sim.emit('breach', { x: p.x, z: p.z, leap: true });
  return out;
}
