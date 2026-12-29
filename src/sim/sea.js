import { lerp, smoothstep } from './math.js';
import { courseX, rampLift, slopeHeight } from './slope.js';

/** The swell: `[height, along x, along z, speed, phase]`. The water's shader is built from this same list. */
export const WAVES = [
  [1.35, 0.025, 0.085, 0.8, 0],
  [0.65, -0.08, 0.17, 1.2, 1],
  [0.3, 0.28, 0.13, 1.7, 2.4],
  [0.14, -0.33, 0.36, 2.3, 4.1],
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
  // (On the jet flight there are two fights in the open; everywhere else only the last.)
  const near = level.jets ? level.encounters.reduce((a, b) => (Math.abs(b.arena.z - z) < Math.abs(a.arena.z - z) ? b : a)) : level.encounters.at(-1);
  const a = level.kind === 'ocean' && near.arena;
  return a ? lerp(level.halfWidth, a.r, smoothstep(a.r + 55, a.r, Math.abs(z - a.z))) : level.halfWidth;
}
/** What the board or the jet ski runs on. */
export function rideHeight(level, x, z) {
  if (level.kind !== 'ocean') return slopeHeight(level, x, z);
  const h = seaHeight(level, x, z), lift = rampLift(level, x, z);
  if (lift <= 0) return h;
  // A ramp floats as one piece, on the water under its middle.
  const r = level.ramps.find((o) => z <= o.z && z >= o.z - o.len && Math.abs(x - courseX(level, o.z) - o.x) <= o.w / 2);
  return lerp(h, seaHeight(level, courseX(level, r.z) + r.x, r.z - r.len / 2), smoothstep(0, 0.35, (r.z - z) / r.len)) + lift;
}
export { courseX };
