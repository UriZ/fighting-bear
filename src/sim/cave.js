import { lerp, smoothstep } from './math.js';

/** Half the width of the floor at `z`: passages that open out into halls. */
export function caveHalf(level, z) {
  let w = level.halfWidth;
  for (const h of level.halls) w = lerp(w, h.half, smoothstep(h.len, h.len * 0.55, Math.abs(z - h.z)));
  return w;
}
/** How high the roof is over the middle. */
export function caveRoof(level, z) {
  let y = level.roof;
  for (const h of level.halls) y = lerp(y, h.roof, smoothstep(h.len, h.len * 0.55, Math.abs(z - h.z)));
  return y;
}
/** The floor: trodden snow over ice, banking up into the walls. */
export function caveFloor(level, x, z) {
  const over = Math.max(0, Math.abs(x) - caveHalf(level, z));
  return 0.6 + 0.14 * Math.sin(x * 0.23 + 1) * Math.cos(z * 0.19) + 0.07 * Math.sin(z * 0.47 + x * 0.31) + Math.min(5, over ** 1.4 * 0.5);
}
