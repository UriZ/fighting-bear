// The grenade launcher: one fat round at a time, lobbed in an arc. It goes off against whatever it hits, or bounces
// off the ground and goes off a moment later. Then he snaps the barrel open, thumbs in another and flips it shut.
import { roofAt } from './dive.js';
import { clamp } from './math.js';
import { targetable } from './enemies.js';
import { bedHeight } from './plunge.js';
import { bodyDist } from './seabeasts.js';
import { rayHit, surfaceAt } from './world.js';
import { GRENADE as G } from './tuning.js';

const middle = (e) => e.y + e.def.center;
/** Under water it swims straight ahead like a little torpedo instead of falling. */
const sunk = (sim) => sim.level.kind === 'deep' || !!sim.player.under;
/** The ground a round lands on. The sea has none: it goes off as it goes in. */
const floor = (sim, g, s) => (g.wet ? (sim.level.kind === 'deep' ? s.height : bedHeight(sim.level, g.x, g.z)) : s.height);

/** How each enemy is moving, measured, so that a round can be lobbed to where he will be. */
function watch(sim, dt) {
  for (const e of sim.enemies) {
    const w = e.seen;
    if (w) {
      const k = Math.min(1, dt * 10), v = (now, was) => clamp((now - was) / dt, -24, 24);
      e.going = { x: e.going.x + (v(e.x, w.x) - e.going.x) * k, y: e.going.y + (v(e.y, w.y) - e.going.y) * k, z: e.going.z + (v(e.z, w.z) - e.going.z) * k };
    } else e.going = { x: 0, y: 0, z: 0 };
    e.seen = { x: e.x, y: e.y, z: e.z };
  }
}

/** The throw that lands on (x, y, z) after `T` seconds, for a round falling at `g`. */
export const lobTo = (from, to, T, g) => ({ x: (to.x - from.x) / T, y: (to.y - from.y) / T + (g * T) / 2, z: (to.z - from.z) / T });

function fire(sim, input) {
  const p = sim.player, dx = Math.sin(p.yaw), dz = Math.cos(p.yaw), wet = sunk(sim), gravity = wet ? 0 : G.gravity;
  const { hits, ice } = sim.trace(dx, dz, G.range, G.width);
  // Nose against the ice, the barrel is already inside it: start further back so the round still hits.
  const out = Math.min(1.5, Math.max(0, rayHit(sim.level, p.x, p.z, dx, dz, 1.5).dist - 0.05));
  const from = { x: p.x + dx * out, y: p.y + 1.5, z: p.z + dz * out };
  const vx = p.riding ? p.vx : 0, vz = p.riding ? p.vz : 0, e = hits[0]?.e;
  let d, to;
  if (e) {
    // A whale is hit wherever along his back he was aiming.
    const long = !!e.def.half, at = long ? { x: p.x + dx * hits[0].along, z: p.z + dz * hits[0].along } : e;
    d = Math.hypot(at.x - from.x, at.z - from.z);
    const T = clamp(d / G.speed, G.least, G.most), go = e.going ?? { x: 0, y: 0, z: 0 };
    to = { x: at.x + (go.x - vx) * T, y: middle(e) + clamp(go.y, -8, 8) * T, z: at.z + (go.z - vz) * T };
  } else {
    const aim = Math.hypot((input.aimX ?? p.x) - p.x, (input.aimZ ?? p.z) - p.z);
    const reach = Math.min(ice.dist, p.riding ? G.range : clamp(aim, G.near, G.range));
    const x = p.x + dx * reach, z = p.z + dz * reach;
    // Into the ice at chest height; otherwise on to the ground where he points, or on ahead if there is none.
    const y = ice.block && reach >= ice.dist ? Math.min(from.y, (ice.block.y ?? 0) + ice.block.h * 0.6) : wet || p.jets || p.flying ? p.y + 1 : surfaceAt(sim.level, x, z).height;
    to = { x, y, z };
  }
  d = Math.hypot(to.x - from.x, to.z - from.z);
  const T = clamp(d / G.speed, G.least, G.most), v = lobTo(from, to, T, gravity);
  sim.grenades.push({ id: sim.nextId++, ...from, vx: v.x + vx, vy: v.y, vz: v.z + vz, t: 0, fuse: 0, bounces: 0, wet, g: gravity });
  p.loadT = G.reload;
  // How far up he holds the barrel, for the view.
  p.lob = Math.atan2(v.y, Math.hypot(v.x, v.z));
  sim.emit('thump', { ...from, dx, dz });
}

/** Near enough to set it off? */
const touches = (g, e, r) => bodyDist(e, g.x, g.z) < e.r + r && Math.abs(g.y - middle(e)) < Math.max(e.r, 0.9) + r;

function burst(sim, g, hit = null) {
  g.dead = true;
  if (hit) sim.damage(hit, G.damage, { kx: (g.vx / (Math.hypot(g.vx, g.vz) || 1)) * G.knock, kz: (g.vz / (Math.hypot(g.vx, g.vz) || 1)) * G.knock });
  // Everyone else close by is thrown back, less the further off they are.
  for (const e of [...sim.enemies]) {
    if (e === hit || !targetable(e)) continue;
    const d = Math.max(0, Math.hypot(bodyDist(e, g.x, g.z), Math.max(0, Math.abs(middle(e) - g.y) - 1)) - e.r);
    if (d > G.splash) continue;
    const k = 1 - d / G.splash, ex = e.x - g.x, ez = e.z - g.z, n = Math.hypot(ex, ez) || 1;
    sim.damage(e, G.edge + (G.splashDamage - G.edge) * k, { kx: (ex / n) * G.knock * (0.4 + 0.6 * k), kz: (ez / n) * G.knock * (0.4 + 0.6 * k) });
  }
  for (const o of [...sim.level.obstacles]) {
    const d = Math.hypot(o.x - g.x, o.z - g.z) - o.r;
    if (d < G.breaks && g.y < (o.y ?? 0) + o.h + 1) sim.damageBlock(o, d < 0.4 ? G.blockDamage : G.blockDamage * 0.5);
  }
  const s = surfaceAt(sim.level, g.x, g.z);
  sim.emit('grenade', { x: g.x, y: g.y, z: g.z, wet: s.kind === 'water', floor: floor(sim, g, s), hit: hit?.id ?? 0 });
}

function fly(sim, g, dt) {
  g.t += dt;
  g.vy -= g.g * dt;
  const step = Math.hypot(g.vx, g.vz) * dt;
  if (step > 1e-5) {
    const ux = (g.vx * dt) / step, uz = (g.vz * dt) / step, { block, dist } = rayHit(sim.level, g.x, g.z, ux, uz, step, g.y);
    if (block) {
      g.x += ux * dist;
      g.z += uz * dist;
      g.y += g.vy * dt * (dist / step);
      return burst(sim, g);
    }
  }
  g.x += g.vx * dt;
  g.y += g.vy * dt;
  g.z += g.vz * dt;
  const near = sim.enemies.find((e) => targetable(e) && touches(g, e, g.bounces ? G.tickle : G.touch));
  if (near) return burst(sim, g, near);
  if (g.fuse > 0 && (g.fuse -= dt) <= 0) return burst(sim, g);
  if (g.t > G.life || g.y > (sim.level.ceiling ? roofAt(sim.level, g.z) : Infinity)) return burst(sim, g);
  const s = surfaceAt(sim.level, g.x, g.z), low = floor(sim, g, s);
  if (!g.wet && s.kind === 'water') return g.y < s.height - 0.2 ? burst(sim, g) : undefined;
  if (g.y > low + 0.12 || g.vy > 0) return;
  g.y = low + 0.12;
  g.bounces++;
  if (!g.fuse) g.fuse = G.fuse;
  g.vx *= G.roll;
  g.vz *= G.roll;
  g.vy = Math.abs(g.vy) > 1.5 ? -g.vy * G.bounce : 0;
  if (g.bounces < 3) sim.emit('clink', { x: g.x, y: g.y, z: g.z, n: g.bounces });
}

/** What he does with his paws while it's empty: `[seconds left, event]`, heard and seen at just those moments. */
const STEPS = Object.entries(G.steps).map(([name, at]) => [G.reload * (1 - at), name]);

export function updateGrenades(sim, dt, input) {
  const p = sim.player, held = sim.weapon === 'grenade';
  if (held) watch(sim, dt);
  if (p.loadT > 0) {
    const was = p.loadT;
    p.loadT = Math.max(0, was - dt);
    if (p.loadT < 1e-6) p.loadT = 0;
    if (held) for (const [left, name] of STEPS) if (was > left && p.loadT <= left) sim.emit('gl', { step: name });
  }
  if (held && input.fire && !p.loadT) fire(sim, input);
  for (const g of sim.grenades) if (!g.dead) fly(sim, g, dt);
  sim.grenades = sim.grenades.filter((g) => !g.dead);
}
