// The lie of the land on the Moon: long swells, craters of every size with raised rims, the hills either side, ramps
// left lying about by whoever was here before, and the rilles, great cracks right across the way that he has to jump.
// The sim drives on it and the view draws it, so both come from here.
import { clamp, createRng, smoothstep } from './math.js';
import { courseX } from './slope.js';
import { craterShape } from './relief.js';

/** How far above nought the plain lies, so that the floor of the deepest crater is still well above it. */
export const LIFT = 4;
const CELL = 12, cache = new WeakMap();

/** Every crater, sorted into strips across the way, so that finding the ones near a spot is quick. */
function strips(level) {
  const M = level.moon;
  let map = cache.get(M);
  if (map) return map;
  map = new Map();
  const add = (c) => {
    for (let i = Math.floor((c.z - c.r * 1.8) / CELL); i <= Math.floor((c.z + c.r * 1.8) / CELL); i++) (map.get(i) ?? map.set(i, []).get(i)).push(c);
  };
  for (const [x, z, r, d] of M.craters) add({ x: x + courseX(level, z), z, r, d });
  const rng = createRng(131);
  // Small ones everywhere, and great ones out in the hills.
  for (let z = M.from; z > M.to; z -= 2.5 + rng() * 4.5) {
    const r = 0.9 + rng() ** 2.4 * 3.2;
    add({ x: courseX(level, z) + (rng() - 0.5) * 2 * (level.halfWidth + 16), z, r, d: r * (0.13 + rng() * 0.07) });
  }
  for (let z = M.from; z > M.to; z -= 9 + rng() * 14) {
    const s = rng() < 0.5 ? -1 : 1, r = 5 + rng() ** 2 * 20;
    add({ x: courseX(level, z) + s * (level.halfWidth + 7 + r + rng() * 80), z, r, d: r * (0.16 + rng() * 0.08) });
  }
  cache.set(M, map);
  return map;
}

/** How deep a rille has cut the ground away at `z`, 0 on either side of it. */
export function rilleAt(level, x, z) {
  let deep = 0;
  for (const r of level.moon.rilles) {
    // Its edges wander a little.
    const at = z - r.z + Math.sin(x * 0.31 + r.z) * 0.5 + Math.sin(x * 0.12) * 0.5, d = r.w / 2 - Math.abs(at);
    if (d > 0) deep = Math.max(deep, r.deep * smoothstep(0, 1.6, d));
  }
  return deep;
}

/** The height of a ramp at `x`, `z`: up in a curve, so that it throws him, and then nothing. */
export function kickLift(level, x, z) {
  for (const k of level.moon.kicks) {
    const t = (k.z - z) / k.len;
    if (t <= 0 || t > 1 || Math.abs(x - courseX(level, k.z) - k.x) > k.w / 2) continue;
    return k.h * (0.3 * t + 0.7 * t * t);
  }
  return 0;
}

/**
 * Height of the Moon's ground. `out` also gets how much of a crater floor (`crater`) or rim (`rim`) is there, for
 * the view's colours. `bare` leaves out the ramps.
 */
export function moonHeight(level, x, z, out = null, bare = false) {
  const M = level.moon, off = x - courseX(level, z), side = Math.max(0, Math.abs(off) - level.halfWidth);
  // Flat where the lander comes down, at the gates, and at the very end.
  let calm = smoothstep(9, 20, Math.hypot(x - M.land.x, z - M.land.z)) * smoothstep(level.home.z - 4, level.home.z + 12, z);
  for (const e of level.encounters) calm *= smoothstep(2.5, 8, Math.abs(z - e.gateZ));
  // Run-ups and landings are kept clean, or the ramps would throw him any old way.
  for (const k of M.kicks) if (z < k.z + 9 && z > k.z - k.len - 3) calm *= 1 - 0.85 * smoothstep(k.w / 2 + 4, k.w / 2, Math.abs(off - k.x));
  let h = 1.0 * Math.sin(z * 0.083 + x * 0.03) * smoothstep(-0.2, 0.7, Math.sin(z * 0.017 + 1)) + 0.5 * Math.sin(x * 0.11 - z * 0.047) + 0.22 * Math.sin(x * 0.23 + z * 0.19);
  let crater = 0, rim = 0;
  for (const c of strips(level).get(Math.floor(z / CELL)) ?? []) {
    const t = Math.hypot(x - c.x, z - c.z) / c.r;
    if (t > 1.8) continue;
    h += craterShape(t, c.d);
    if (t < 1) crater = Math.max(crater, 1 - t * t);
    rim = Math.max(rim, Math.exp(-(((t - 1) / 0.22) ** 2)));
  }
  h = LIFT + h * calm + Math.min(side ** 1.35 * 0.13, 14) - rilleAt(level, x, z);
  if (out) Object.assign(out, { crater: crater * calm, rim: rim * calm });
  return bare ? h : h + kickLift(level, x, z);
}

/** The slope of the ground: how fast it rises along x and along z. */
export function moonSlope(level, x, z, e = 0.5) {
  const f = (a, b) => moonHeight(level, a, b);
  return [clamp((f(x + e, z) - f(x - e, z)) / (2 * e), -1.5, 1.5), clamp((f(x, z + e) - f(x, z - e)) / (2 * e), -1.5, 1.5)];
}
