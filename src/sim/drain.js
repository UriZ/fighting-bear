// Down the drain: a quiet bath, a plug that pops, a ride down a twisting pipe, and out through a plughole in the roof of
// another sea. While it lasts he is in `p.voyage`, whose `phase` runs tub → pipe → drop.
import { approach, clamp, createRng, smoothstep, wrapAngle } from './math.js';
import { DIVE, DRAIN, PLAYER } from './tuning.js';

/** The middle of the pipe, `s` metres down it, and which way it runs there. It lies behind the start, clear of the sea. */
export function pipeMid(s, out = {}) {
  out.x = 7 * Math.sin(s * 0.045) + 3 * Math.sin(s * 0.019 + 1) - 2.5;
  out.y = 110 - s * 0.42 + 4 * Math.sin(s * 0.052 + 0.6);
  out.z = 340 - s * 0.88;
  return out;
}
/** Where on the wall he is: `a` 0 is the bottom, and grows towards his right. `off` metres in from the wall. */
export function onWall(s, a, off = 0.55, out = {}) {
  const m = pipeMid(s, out), r = DRAIN.bore - off;
  m.x += Math.sin(a) * r;
  m.y -= Math.cos(a) * r;
  return m;
}

/** Pearls of soap in rows that wind round the wall, and lumps of lime to miss. The same every time: `{ s, a, lime }`. */
export const COURSE = (() => {
  const rng = createRng(77), out = [];
  let a = 0;
  for (let s = 22, row = 0; s < DRAIN.pipe - 20; s += 19, row++) {
    const turn = (rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.2);
    for (let i = 0; i < 5; i++) out.push({ s: s + i * 2.4, a: (a += turn) });
    // Lime across from the pearls, or right after them.
    if (row) out.push({ s: s + 15.5, a: a + (row % 2 ? 0 : 1.7), lime: true });
  }
  return out;
})();

export function goDownTheDrain(sim) {
  const p = sim.player, { x, z } = sim.level.bath;
  Object.assign(p, { voyage: { phase: 'tub', t: 0, spin: 0, s: 0, a: 0, va: 0, got: [], pearls: 0 }, x, z, y: 0, vx: 0, vy: 0, vz: 0, yaw: 0, invuln: 1 });
}

export function updateDrain(sim, dt, input) {
  const p = sim.player, v = p.voyage, was = v.t, L = sim.level;
  v.t += dt;
  p.firing = false;
  p.invuln = Math.max(p.invuln, 0.2);
  const at = (t) => was < t && v.t >= t;

  if (v.phase === 'tub') {
    // Those who have seen it pull the plug themselves.
    if (input.jump && v.t > DRAIN.skip && v.t < DRAIN.plug) v.t = Math.max(v.t, DRAIN.plug - 1e-6);
    if (at(DRAIN.gurgle)) sim.emit('gurgle', {});
    if (was < DRAIN.plug && v.t >= DRAIN.plug - 1e-6 && !v.popped) {
      v.popped = true;
      sim.emit('plug', {});
    }
    // Round and round, faster and faster, and down.
    v.pull = smoothstep(DRAIN.plug, DRAIN.gone, v.t);
    v.spin += (v.pull * 13 + (v.popped ? 1.2 : 0)) * dt;
    p.yaw = v.spin;
    if (v.t < DRAIN.gone) return;
    Object.assign(v, { phase: 'pipe', t: 0, s: 2 });
    sim.emit('pipe', {});
  }

  if (v.phase === 'pipe') {
    // Water carries him; he slides round the wall, and gravity brings him back to the bottom.
    const mx = clamp(input.moveX, -1, 1);
    v.va = approach(v.va, mx * DRAIN.swing - Math.sin(v.a) * 0.9, DRAIN.grip * dt);
    v.a = wrapAngle(v.a + v.va * dt);
    const before = v.s;
    v.s += DRAIN.speed * (0.75 + 0.35 * Math.min(1, v.t / 2)) * dt;
    const old = { x: p.x, y: p.y, z: p.z };
    onWall(v.s, v.a, 0.55, p);
    Object.assign(p, { vx: (p.x - old.x) / dt, vy: (p.y - old.y) / dt, vz: (p.z - old.z) / dt, yaw: Math.PI });
    COURSE.forEach((o, i) => {
      if (o.s <= before || o.s > v.s || Math.abs(wrapAngle(o.a - v.a)) > DRAIN.reach) return;
      v.got.push(i);
      if (o.lime) {
        p.hp = Math.max(20, p.hp - DRAIN.bump);
        v.va = Math.sign(wrapAngle(v.a - o.a) || 1) * 4;
        sim.emit('lime', { x: p.x, y: p.y, z: p.z, n: i });
      } else {
        v.pearls++;
        sim.score += DRAIN.points;
        p.hp = Math.min(PLAYER.hp, p.hp + DRAIN.heal);
        sim.emit('pearl', { x: p.x, y: p.y, z: p.z, n: i, count: v.pearls });
      }
    });
    if (v.s < DRAIN.pipe) return;
    Object.assign(v, { phase: 'drop', t: 0 });
    Object.assign(p, { x: L.start.x, z: L.start.z, y: L.ceiling - 1.6, vx: 0, vy: -DRAIN.plunge, vz: 0, yaw: Math.PI, invuln: 1.5 });
    sim.emit('splashIn', { x: p.x, y: p.y, z: p.z, pearls: v.pearls, all: COURSE.filter((o) => !o.lime).length });
    return;
  }

  // Shot out of the plughole in a cloud of bubbles, and there he hangs.
  p.vy = approach(p.vy, 0, (DRAIN.plunge / DRAIN.drop) * dt);
  p.y = Math.max(DIVE.cruise, p.y + p.vy * dt);
  if (v.t < DRAIN.drop) return;
  p.voyage = null;
  p.vy = 0;
  sim.emit('dived', {});
}
