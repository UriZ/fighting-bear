import { roofAt } from './dive.js';
import { approach, clamp, wrapAngle } from './math.js';
import { rayHit, surfaceAt } from './world.js';
import { targetable } from './enemies.js';
import { MISSILE } from './tuning.js';

const M = MISSILE;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const middle = (e) => ({ x: e.x, y: e.y + e.def.center, z: e.z });
const alive = (sim, id) => sim.enemies.find((e) => e.id === id && e.hp > 0);
/** Submerged prey can't be picked, but a missile already on its way follows it down. */
const onTheRun = (sim, id) => (id ? alive(sim, id) : undefined);

/** How far off the sight an enemy is, or Infinity when it can't be locked. `slack` makes a held lock harder to shake. */
function offSight(sim, e, slack = 1) {
  const p = sim.player;
  if (!targetable(e) || flat(e, p) > M.range * slack) return Infinity;
  const off = Math.abs(wrapAngle(Math.atan2(e.x - p.x, e.z - p.z) - p.yaw));
  return off < (p.riding ? M.rideCone : M.cone) * slack ? off + flat(e, p) / M.range : Infinity;
}

/** Keep up to four enemies in the sight. Each takes a moment to lock, one after another. */
function updateLocks(sim, dt) {
  const held = sim.locks.filter((l) => {
    const e = alive(sim, l.id);
    return e && offSight(sim, e, 1.2) < Infinity;
  });
  const fresh = sim.enemies
    .filter((e) => !held.some((l) => l.id === e.id))
    .map((e) => ({ e, off: offSight(sim, e) }))
    .filter((o) => o.off < Infinity)
    .sort((a, b) => a.off - b.off)
    .slice(0, M.salvo - held.length);
  for (const { e } of fresh) {
    held.push({ id: e.id, t: 0, need: M.lockTime + held.filter((l) => !l.on).length * M.lockStep, on: false });
    sim.emit('locking', { id: e.id });
  }
  for (const l of held) {
    l.t += dt;
    if (l.on || l.t < l.need) continue;
    l.on = true;
    sim.emit('locked', { id: l.id });
  }
  sim.locks = held;
}

function launch(sim, n) {
  const p = sim.player;
  const on = sim.locks.filter((l) => l.on);
  const id = on.length ? on[n % on.length].id : 0;
  const side = n % 2 ? -1 : 1;
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  // Out of the shoulder, up and a little to the side, so the salvo fans out before it closes in.
  const out = side * (0.2 + (n >> 1) * 0.22), up = 0.75 - (n >> 1) * 0.2;
  const len = Math.hypot(1, out, up);
  let goal = null;
  if (!id) {
    // Nothing locked: straight to whatever he faces.
    const { dist } = rayHit(sim.level, p.x, p.z, fx, fz, M.blind);
    const x = p.x + fx * dist, z = p.z + fz * dist;
    goal = { x, y: surfaceAt(sim.level, x, z).height + 1, z };
  }
  const m = {
    id: sim.nextId++, target: id, goal, n, t: 0,
    x: p.x + fz * side * 0.62 + fx * 0.3, y: p.y + 2.45, z: p.z - fx * side * 0.62 + fz * 0.3,
    dx: (fx + fz * out) / len, dy: up / len, dz: (fz - fx * out) / len,
    speed: M.launchSpeed,
    // On the snowboard they keep his speed, and stay low enough to be seen.
    cx: p.riding ? p.vx : 0, cy: p.riding ? p.vy : 0, cz: p.riding ? p.vz : 0, climb: p.riding ? M.rideClimb : M.climb,
  };
  sim.missiles.push(m);
  sim.emit('launch', { id: m.id, n, target: id });
}

/** The trigger, the salvo and the reload. */
function updateLauncher(sim, dt, fire) {
  const p = sim.player;
  if (p.reload > 0 && (p.reload -= dt) <= 1e-6) {
    p.reload = 0;
    p.ammo = M.salvo;
    sim.emit('reloaded');
  }
  if (p.salvo) {
    // Once begun, all four go.
    if ((p.launchT -= dt) > 1e-6) return;
    launch(sim, M.salvo - p.ammo);
    p.launchT = M.gap;
    if (--p.ammo > 0) return;
    p.salvo = false;
    p.reload = M.reload;
    return;
  }
  if (sim.weapon !== 'missile') return;
  // A tap counts for a moment, so tapping just before the lock still fires on it.
  p.trigger = fire ? { left: 0.9, held: (p.trigger?.held ?? 0) + dt } : p.trigger && { ...p.trigger, left: p.trigger.left - dt, held: p.trigger.held + dt };
  if (!p.trigger || p.trigger.left <= 0) return void (p.trigger = null);
  if (p.ammo < M.salvo) return;
  const on = sim.locks.filter((l) => l.on).length;
  if (sim.locks.length && !(on === sim.locks.length || (on && p.trigger.held > 0.5))) return;
  p.salvo = true;
  p.launchT = 0;
  p.trigger = null;
}

function explode(sim, m, hit, block) {
  m.dead = true;
  if (hit) sim.damage(hit, M.damage, { kx: m.dx * M.knock, kz: m.dz * M.knock });
  if (block) sim.damageBlock(block, M.damage);
  for (const e of [...sim.enemies])
    if (e !== hit && targetable(e) && Math.hypot(e.x - m.x, e.y + e.def.center - m.y, e.z - m.z) < M.splash + e.r) sim.damage(e, M.splashDamage, { beam: true });
  sim.emit('boom', { x: m.x, y: m.y, z: m.z, hit: hit?.id ?? 0, wet: surfaceAt(sim.level, m.x, m.z).kind === 'water' });
}

function fly(sim, m, dt) {
  const L = sim.level;
  m.t += dt;
  let e = onTheRun(sim, m.target);
  if (!e && m.t > M.boost) {
    // The seeker looks for the next warm body.
    e = sim.enemies.filter(targetable).map((o) => ({ o, d: flat(o, m) })).filter((o) => o.d < M.seek).sort((a, b) => a.d - b.d)[0]?.o;
    if (e) m.target = e.id;
  }
  if (e) {
    const at = middle(e), was = m.seen === e.id && m.goal;
    if (was) m.gv = { x: (at.x - was.x) / dt, y: (at.y - was.y) / dt, z: (at.z - was.z) / dt };
    m.goal = at;
    m.seen = e.id;
  }
  m.goal ??= { x: m.x + m.dx * 30, y: 1, z: m.z + m.dz * 30 };
  const v = m.speed;
  let facing = 1;
  if (m.t > M.boost) {
    const far = flat(m.goal, m);
    // Cruise above the ice, then dive.
    const lift = clamp((far - 5) * 0.4, 0, m.climb);
    // Aim where the target will be, allowing for the speed the missile was carried off with.
    const T = Math.min(1, far / v), gv = (e && m.gv) || { x: 0, y: 0, z: 0 };
    const gx = m.goal.x + (gv.x - m.cx) * T - m.x, gy = m.goal.y + lift + (clamp(gv.y, -15, 15) - m.cy) * T - m.y, gz = m.goal.z + (gv.z - m.cz) * T - m.z;
    const g = Math.hypot(gx, gy, gz) || 1;
    // Turning ever harder means it can never circle its target for good.
    const turn = (M.turn + (m.t - M.boost) * M.tighten + M.close / Math.max(g, 1)) * dt;
    const angle = Math.acos(clamp((m.dx * gx + m.dy * gy + m.dz * gz) / g, -1, 1));
    facing = Math.cos(angle);
    const k = angle > 1e-4 ? Math.min(1, turn / angle) : 1;
    let nx = m.dx + (gx / g - m.dx) * k, ny = m.dy + (gy / g - m.dy) * k, nz = m.dz + (gz / g - m.dz) * k;
    const n = Math.hypot(nx, ny, nz);
    if (n > 1e-3) [m.dx, m.dy, m.dz] = [nx / n, ny / n, nz / n];
  }
  // Ease off in the turns, open up on the straight.
  m.speed = approach(m.speed, M.speed * clamp(0.5 + facing * 0.5, 0.4, 1), M.accel * (facing < 0.5 ? 2 : 1) * dt);
  m.x += (m.dx * v + m.cx) * dt;
  m.y += (m.dy * v + m.cy) * dt;
  m.z += (m.dz * v + m.cz) * dt;

  const hit = (e && near(m, e) && e) || sim.enemies.find((o) => targetable(o) && near(m, o));
  if (hit) return explode(sim, m, hit);
  const block = L.obstacles.find((b) => flat(b, m) < b.r && m.y < (b.y ?? 0) + b.h);
  if (block) return explode(sim, m, null, block);
  const s = surfaceAt(L, m.x, m.z);
  const wet = s.kind === 'water';
  if (wet && m.y < 0 && !m.wet) {
    m.wet = true;
    sim.emit('splash', { x: m.x, z: m.z, size: 0.5 });
  }
  if (m.y < (wet ? (e ? -4 : -0.2) : s.height) || m.t > M.life || m.y > (L.ceiling ? roofAt(L, m.z) : Infinity)) explode(sim, m);
}
const near = (m, e) => Math.hypot(m.x - e.x, m.y - e.y - e.def.center, m.z - e.z) < e.r + M.fuse;

export function updateMissiles(sim, dt, fire) {
  if (sim.weapon === 'missile') updateLocks(sim, dt);
  else sim.locks = [];
  updateLauncher(sim, dt, fire);
  for (const m of sim.missiles) fly(sim, m, dt);
  sim.missiles = sim.missiles.filter((m) => !m.dead);
}
