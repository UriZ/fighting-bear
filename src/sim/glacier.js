// The way down to the lake: open ice in great smooth waves, more than a kilometre of it. He goes downhill faster than he
// can skate, the jets burn for as long as they're held, and over a crest at full speed the ice drops away from under him.
import { clamp, lerp, smoothstep } from './math.js';
import { GLIDE as G, SKATE as S } from './tuning.js';

const WAVE = (Math.PI * 2) / 105;
/** On the open ice, and not on the lake at the foot of it. */
export const onGlacier = (level, z) => !!level.run && z > level.run.foot;
/** Ice all the way down: from the shore of the lake upwards nothing can break through it. */
export const solidIce = (level, z) => !!level.run && z > level.shore - 1;
/** How far to each side it is ice. It opens out like a fan from the end of the lake. */
export const glacierHalf = (level, z) => lerp(level.halfWidth, level.run.half, smoothstep(level.shore, level.shore + 90, z));

/** How high the ice stands above the lake. Zero, and level, where they meet. */
export function glacierHeight(level, x, z) {
  const { top, foot, drop, brink } = level.run, t = clamp((z - foot) / (top - 30 - foot), 0, 1);
  const live = smoothstep(foot + 5, foot + 75, z) * smoothstep(top - 25, top - 100, z);
  const roll = (4.5 + 1.5 * Math.sin(z * 0.0137)) * Math.sin(z * WAVE + 0.35 * Math.sin(x * 0.04));
  const side = 0.8 * Math.sin(x * 0.075 + z * 0.021) + 0.0011 * Math.min(x * x, 2500);
  // The last hill before the lake is the biggest.
  const last = 6.5 * Math.exp(-(((z - brink) / 34) ** 2));
  return drop * t * t * (3 - 2 * t) + live * (6 + roll + side + last); // (raised, so that no dip goes below the lake)
}

/** Where the waves have their tops, from the first to the last. */
export function crests(level) {
  const out = [], h = (z) => glacierHeight(level, 0, z);
  for (let z = level.run.top - 60; z > level.run.foot + 60; z -= 1) if (h(z) > h(z + 1) && h(z) >= h(z - 1)) out.push(z);
  return out;
}

/** Rings to fly through, which fill the jets; stars to catch; blocks of ice to burst through. The same every time. */
export function furnish(level) {
  const rings = [], stars = [], blocks = [];
  crests(level).forEach((c, i) => {
    const lane = (n) => Math.sin(n * 1.9 + 0.6) * 15, x = i ? lane(i) : 0, next = lane(i + 1), at = (z) => glacierHeight(level, x, z);
    // One hangs just beyond the crest, where he comes flying off it.
    rings.push({ x, z: c - 20, y: at(c) + 2.6, turn: 0 });
    for (let k = 0; k < 5; k++) stars.push({ x: x * (0.6 + k * 0.1), z: c + 34 - k * 6, y: glacierHeight(level, x * (0.6 + k * 0.1), c + 34 - k * 6) + 1.3 });
    for (let k = 0; k < 4; k++) {
      // Down the far side they bend away towards the next one.
      const z = c - 58 - k * 6, u = x + (next - x) * (0.3 + k * 0.12);
      if (z > level.run.foot + 8) stars.push({ x: u, z, y: glacierHeight(level, u, z) + 1.3 });
    }
    for (const s of [-1, 1]) blocks.push({ x: x + s * (9 + (i % 3) * 3), z: c - 62 - (s > 0 ? 9 : 0), r: 1.3 + (i % 2) * 0.35 });
  });
  const up = (o, id) => ({ ...o, id: id + 1, y: o.y + 0.6, got: false });
  return { rings: rings.map(up), stars: stars.map(up), blocks: blocks.filter((o) => o.z > level.run.foot + 10) };
}

/** Held, the jets burn till they run dry; let go, they fill again. A press lights them. @returns whether they're burning */
export function burn(sim, k, input, dt) {
  const p = sim.player, held = !!(input.jets || input.dash);
  k.fuel ??= 1;
  // (Held on regardless, they light again by themselves once they're full.)
  if (!held || k.fuel >= 1) k.dry = false;
  const on = held && !k.dry && (k.fuel > 0 || sim.gold > 0);
  if (on && !k.burning) sim.emit('ignite', { x: p.x, y: p.y, z: p.z, gold: sim.gold > 0 });
  k.burning = on;
  if (!on) k.fuel = Math.min(1, k.fuel + dt / G.refill);
  else if (!(sim.gold > 0)) k.fuel = Math.max(0, k.fuel - dt / G.burn);
  if (on && k.fuel <= 0 && !(sim.gold > 0)) {
    k.dry = true;
    sim.emit('flameout', {});
  }
  return on;
}

/** On the ice he follows it, until it falls away faster than he does. @returns true if he has just left it */
export function follow(p, k, h, dt) {
  const climb = (h - p.y) / dt;
  k.climb ??= climb;
  if (k.v > G.leave && climb < k.climb - G.gravity * 1.2 * dt) {
    p.vy = k.climb - G.gravity * dt;
    p.y += p.vy * dt;
    p.grounded = false;
    return true;
  }
  k.climb = clamp(climb, -25, 25);
  p.y = h;
  return false;
}

/** What he goes through on the way: the rings, the stars, and the blocks of ice if he's fast enough. */
export function collect(sim, k, from, please) {
  const p = sim.player, L = sim.level, mid = p.y + 1.2;
  for (const r of L.rings) {
    if (r.got || from[1] < r.z || p.z >= r.z || Math.hypot(p.x - r.x, mid - r.y) > G.ring) continue;
    r.got = true;
    k.fuel = 1;
    k.dry = false;
    const v = Math.hypot(p.vx, p.vz) || 1, to = Math.min(G.turbo + 4, v + G.kick);
    p.vx *= to / v;
    p.vz *= to / v;
    sim.score += 100;
    sim.emit('jetRing', { id: r.id, x: r.x, y: r.y, z: r.z, n: L.rings.filter((o) => o.got).length, of: L.rings.length });
    please(sim, 10);
  }
  for (const o of L.stars) {
    if (o.got || o.z < p.z - 3 || o.z > from[1] + 1 || Math.hypot(p.x - o.x, (mid - o.y) * 0.8) > G.star) continue;
    o.got = true;
    sim.score += 25;
    sim.emit('starlet', { id: o.id, x: o.x, y: o.y, z: o.z, n: L.stars.filter((q) => q.got).length });
    please(sim, 3);
  }
  for (const o of [...L.obstacles]) {
    if (k.v < G.smash || o.hp <= 0 || !Number.isFinite(o.hp) || p.y > o.y + o.h || Math.hypot(o.x - p.x, o.z - p.z) > o.r + p.radius + 0.5) continue;
    p.vx *= 0.88;
    p.vz *= 0.88;
    sim.emit('burstIce', { x: o.x, y: o.y + 1, z: o.z });
    sim.damageBlock(o, 1e4);
  }
}

/** How his speed changes with the slope under him, along the way he's going: `rise` metres up for each one forward. */
export const downhill = (rise) => -G.pull * rise;
