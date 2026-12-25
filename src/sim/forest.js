// Where every pine in the forest stands: those he can walk among (and fell), and the deep wood on both sides.
// The view builds its trees from the same list.
import { createRng, smoothstep } from './math.js';

/** The way through winds from side to side; no tree stands on it. */
export const pathX = (z) => 6 * Math.sin(z * 0.045) + 2.5 * Math.sin(z * 0.11 + 1);

/** Soft drifts and hollows. Nothing steep: the snow has been falling for days. */
export function drifts(level, x, z) {
  const flat = level.home ? smoothstep(4, 12, Math.hypot(x - level.home.x, z - level.home.z)) : 1;
  return 0.7 + flat * (0.34 * Math.sin(x * 0.19 + z * 0.07) * Math.cos(z * 0.13) + 0.2 * Math.sin(x * 0.41 - z * 0.23 + 2) + 0.35 * smoothstep(3, 14, Math.abs(x - pathX(z))));
}

/** `{ inside, wood }`: trees to walk among, and the rest. Each has its place, height `h`, trunk radius `r` and a `seed`. */
export function plantForest(level) {
  const rng = createRng(1234), inside = [], wood = [], all = [];
  const open = [...level.encounters.map((e) => ({ x: e.arena?.x ?? 0, z: e.arena?.z ?? (e.triggerZ + e.gateZ) / 2, r: e.arena?.r ?? 0 })), { ...level.home, r: 11 }];
  const top = level.maxZ + 45, end = level.home.z - 75;
  const near = (x, z, d) => all.some((o) => Math.abs(o.z - z) < d && Math.hypot(o.x - x, o.z - z) < d);
  const tree = (x, z, d) => {
    if (near(x, z, d)) return null;
    const h = 8 + rng() ** 1.4 * 9;
    const o = { x, z, h, r: 0.15 + h * 0.017, seed: rng() };
    all.push(o);
    return o;
  };
  for (let i = 0; i < 1500; i++) {
    const z = level.start.z - 3 - rng() * (level.start.z - level.home.z + 2), x = (rng() * 2 - 1) * (level.halfWidth - 0.6);
    if (inside.length > 74 || Math.abs(x - pathX(z)) < 2.9 || open.some((a) => Math.hypot(x - a.x, z - a.z) < a.r - 1)) continue;
    if (level.encounters.some((e) => Math.abs(z - e.gateZ) < 3 || Math.hypot(x - e.checkpoint.x, z - e.checkpoint.z) < 3)) continue;
    const o = tree(x, z, 4.4);
    if (o) inside.push(o);
  }
  for (let i = 0; i < 9000; i++) {
    const z = top - rng() * (top - end), side = rng() < 0.5 ? -1 : 1, past = z > level.maxZ + 6 || z < level.home.z - 14;
    const x = past ? (rng() * 2 - 1) * 72 : side * (level.halfWidth + 1.8 + rng() ** 1.25 * 54);
    const o = tree(x, z, 2.7 + smoothstep(20, 60, Math.abs(x)) * 1.6);
    if (o) wood.push(o);
  }
  return { inside, wood };
}
