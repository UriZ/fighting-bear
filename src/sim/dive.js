import { approach, clamp, smoothstep } from './math.js';
import { DIVE } from './tuning.js';

/** The sea floor: gently rolling where he swims, rising into valley walls at the sides. */
export function seabedHeight(level, x, z) {
  const side = Math.max(0, Math.abs(x) - level.halfWidth - 1);
  const ripple = 0.35 * Math.sin(x * 0.23 + 1) * Math.cos(z * 0.16) + 0.16 * Math.sin(z * 0.41 + x * 0.27);
  const crags = Math.min(1, side / 6) * (1.5 * Math.sin(z * 0.19 + x * 0.1) + 0.9 * Math.sin(z * 0.43 - x * 0.31));
  return ripple + Math.min(level.ceiling + 4, side ** 1.35 * 0.34) + crags * smoothstep(0, 4, side);
}

/** Lowest and highest his feet can go. */
export const diveRange = (level, x, z) => [seabedHeight(level, x, z) + DIVE.floor, level.ceiling - DIVE.roof];

/** Up and down. Sideways is ordinary movement; left alone he drifts back to a comfortable depth. */
export function updateDepth(sim, dt, input) {
  const p = sim.player;
  const [lo, hi] = diveRange(sim.level, p.x, p.z);
  const rise = clamp(input.rise ?? 0, -1, 1);
  const want = rise ? rise * DIVE.rise : clamp((DIVE.cruise - p.y) * 0.7, -DIVE.drift, DIVE.drift);
  if (rise > 0 && !(p.rose > 0)) sim.emit('stroke');
  p.rose = rise;
  p.vy = approach(p.vy, want, DIVE.riseAccel * dt);
  p.y += p.vy * dt;
  if (p.y < lo || p.y > hi) {
    p.y = clamp(p.y, lo, hi);
    p.vy = 0;
  }
}
