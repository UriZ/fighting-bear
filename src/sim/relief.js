// The lie of the land on Mars: craters (a bowl with a raised rim, like the Moon's), long dunes, and the desert
// rolling away on either side. The sim walks on it and the view draws it, so both come from here.
import { createRng, smoothstep } from './math.js';

const cache = new WeakMap();
/** The level's own craters along the way, and more out in the desert either side, out of reach. */
function craters(level) {
  let list = cache.get(level.relief);
  if (list) return list;
  const { craters: near, from, to } = level.relief, rng = createRng(77);
  list = near.map(([x, z, r, d]) => ({ x, z, r, d }));
  // Small ones pocking the ground everywhere, as on the Moon.
  for (let z = from - 6; z > to; z -= 4 + rng() * 7) {
    const r = 1.2 + rng() ** 2 * 2.4;
    list.push({ x: (rng() - 0.5) * 2 * (level.halfWidth + 8), z, r, d: r * (0.18 + rng() * 0.08) });
  }
  for (let z = from; z > to - 120; z -= 12 + rng() * 16) {
    const s = rng() < 0.5 ? -1 : 1, r = 6 + rng() ** 2 * 22;
    list.push({ x: s * (level.halfWidth + 10 + r + rng() * 90), z: z - rng() * 10, r, d: r * (0.16 + rng() * 0.1) });
  }
  cache.set(level.relief, list);
  return list;
}

/** One crater's shape at `t` (distance over its radius): a bowl `d` deep, and a rim standing up round its edge. */
export function craterShape(t, d) {
  const bowl = t < 1 ? d * (t * t - 1) : 0;
  const rim = d * 0.38 * Math.exp(-(((t - 1) / 0.28) ** 2));
  return bowl + rim;
}

/**
 * How much Mars rises or falls at `x`, `z`, on top of the flat plain, and how much of a crater floor (`crater`) or
 * rim (`rim`) is there, for the view's colours: dark floors, pale rims. Flat at the landing site, at each gate and at the den, so the rocket,
 * the gates and the cubs stand level.
 */
export function marsRelief(level, x, z, out = { h: 0, crater: 0, rim: 0 }) {
  const R = level.relief;
  out.h = 0;
  out.crater = 0;
  out.rim = 0;
  out.lift = 0;
  if (!R || z > R.from) return out;
  // Past the landing site the plain rises a little, so even the deepest crater floor is well above the sea level
  // the sim keeps under every level.
  const up = smoothstep(R.from, R.from - 22, z);
  let calm = up * smoothstep(level.home.z - 4, level.home.z + 10, z);
  for (const e of level.encounters) calm *= smoothstep(2.5, 7, Math.abs(z - e.gateZ));
  // Long dunes running across the plain at a slant, and broad swells under them.
  const dunes = 0.6 * Math.sin((x * 0.45 + z) * 0.1 + Math.sin(z * 0.023) * 2.2) + 0.35 * Math.sin(x * 0.07 - z * 0.041) + 0.2 * Math.sin(x * 0.19 + z * 0.13);
  let h = dunes;
  for (const c of craters(level)) {
    const dz = z - c.z;
    if (Math.abs(dz) > c.r * 1.8) continue;
    const t = Math.hypot(x - c.x, dz) / c.r;
    if (t > 1.8) continue;
    h += craterShape(t, c.d);
    out.crater = Math.max(out.crater, t < 1 ? 1 - t * t : 0);
    out.rim = Math.max(out.rim, Math.exp(-(((t - 1) / 0.22) ** 2)));
  }
  out.lift = R.lift * up;
  out.h = out.lift + h * calm;
  out.crater *= calm;
  out.rim *= calm;
  return out;
}
