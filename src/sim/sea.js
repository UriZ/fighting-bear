import { lerp, smoothstep } from './math.js';
import { courseX, rampLift, slopeHeight } from './slope.js';

/** The swell: `[height, along x, along z, speed, phase]`. The water's shader is built from this same list. */
export const WAVES = [
  [0.85, 0.03, 0.11, 0.9, 0],
  [0.4, -0.08, 0.19, 1.3, 1],
  [0.22, 0.31, 0.13, 1.7, 2.4],
];
/** How rough the sea is at `z`, 0 to 1: calm by both shores, lower where the whale lives. */
export function roughness(level, z) {
  const s = level.swell;
  return smoothstep(s.from, s.from - 70, z) * smoothstep(s.to, s.to + 60, z) * lerp(1, s.arena, smoothstep(s.calm + 50, s.calm, z));
}
/** Height of the water surface. `level.clock` carries the sim's time. */
export function seaHeight(level, x, z) {
  if (!level.swell) return 0;
  const k = roughness(level, z);
  if (k <= 0) return 0;
  let h = 0;
  for (const [a, kx, kz, w, ph] of WAVES) h += a * Math.sin(kx * x + kz * z + w * (level.clock ?? 0) + ph);
  return h * k;
}

/** Half the width of open water at `z`: a lane between the icebergs, opening out round the whale. */
export function laneHalf(level, z) {
  const a = level.kind === 'ocean' && level.encounters.at(-1).arena;
  return a ? lerp(level.halfWidth, a.r, smoothstep(a.r + 55, a.r, Math.abs(z - a.z))) : level.halfWidth;
}
/** What the board or the jet ski runs on. */
export const rideHeight = (level, x, z) => (level.kind === 'ocean' ? seaHeight(level, x, z) + rampLift(level, x, z) : slopeHeight(level, x, z));
export { courseX };
