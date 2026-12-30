import { onGlacier } from './glacier.js';
import { NO_INPUT } from './sim.js';
import { MOTHER, WEAPONS } from './tuning.js';
import { alongCrest, courseX, crestDist, crestZ, pipeAt, sectionAt } from './slope.js';
import { targetable } from './enemies.js';
import { wrapAngle } from './math.js';
import { seaHeight } from './sea.js';
import { offBreath } from './dragons.js';
import { pathX } from './forest.js';
import { landHeight } from './world.js';
import { COURSE } from './drain.js';

/** Plays the game imperfectly. Used to prove the level can be finished, and for ?autoplay. */
export function botInput(sim) {
  const p = sim.player;
  const input = { ...NO_INPUT };
  if (sim.weapons.length > 1) input.weapon = sim.weapons[Math.floor(sim.time / 6) % sim.weapons.length];
  const enc = sim.encounter;
  const near = sim.enemies
    .filter(targetable)
    .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.z - p.z) }))
    .sort((a, b) => a.d - b.d);
  // The sword when something is in reach; a gun for anything further off.
  if (sim.weapons.includes('sword')) {
    const guns = sim.weapons.filter((w) => w !== 'sword');
    const close = near[0] && near[0].d < WEAPONS.sword.reach + near[0].e.r - 0.3;
    input.weapon = close ? 'sword' : guns.length ? guns[Math.floor(sim.time / 6) % guns.length] : 'sword';
  }

  let gx = 0;
  let gz = sim.level.home.z;
  if (sim.active) {
    const c = enc.arena ?? { x: 0, z: p.diving || sim.level.kind === 'cave' ? (enc.triggerZ + enc.gateZ) / 2 + 8 : enc.id === 'sharks' ? -89.5 : -30 };
    const a = sim.time * 0.7;
    gx = c.x + Math.sin(a) * 5;
    gz = c.z + Math.cos(a) * 5;
  } else if (enc) gz = enc.triggerZ - 3;
  // Between fights, go and get whatever is in reach.
  const prize = sim.active || p.riding ? null : sim.pickups.filter((o) => !o.air && !o.sunk && (!enc || o.z > enc.gateZ + 1.7) && Math.abs(o.z - p.z) < 60).sort((a, b) => b.z - a.z)[0];
  if (prize) [gx, gz] = [prize.x, prize.z];
  if (sim.team) [gx, gz] = cubGoal(sim, enc, near);
  const gd = Math.hypot(gx - p.x, gz - p.z);
  if (gd > 0.5) {
    input.moveX = (gx - p.x) / gd;
    input.moveZ = (gz - p.z) / gd;
  }
  for (const o of sim.team ? [] : sim.level.obstacles) {
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    if (Math.hypot(dx, dz) < o.r + 1.6) input.moveX += dx >= 0 ? 1.4 : -1.4;
  }
  input.aimX = gx;
  input.aimZ = gz;
  if (prize?.ice && gd < 13) {
    input.fire = p.heat < 0.93;
    input.weapon = 'laser';
    if (gd < 3) input.claw = true;
    if (gd < 6) input.moveX = input.moveZ = 0;
  } else if (prize?.roof && gd < 4) input.roar = true;

  if (p.voyage) return sim.level.bath ? drainBot(p.voyage, input) : shipBot(sim, input);
  if (p.jets) jetBot(sim, input);
  else if (p.flying) flyBot(sim, input);
  else if (p.riding && sim.active) {
    // Round the whale, off the marks, and over his wave.
    const c = enc.arena, boss = sim.enemies.find((e) => e.def.boss) ?? c;
    const a = Math.atan2(p.x - c.x, p.z - c.z) + 0.6;
    let x = c.x + Math.sin(a) * 30 - p.x, z = c.z + Math.cos(a) * 30 - p.z;
    const n = Math.hypot(x, z) || 1;
    [x, z] = [x / n, z / n];
    const shy = [...sim.falling.map((o) => [o, 5]), ...sim.level.obstacles.map((o) => [o, o.r + 4]), ...(boss.state === 'mark' || boss.state === 'ram' ? [[boss, 12]] : [])];
    for (const [o, r] of shy) {
      const d = Math.hypot(p.x - o.x, p.z - o.z) || 1;
      if (d < r) [x, z] = [x + ((p.x - o.x) / d) * 1.5, z + ((p.z - o.z) / d) * 1.5];
    }
    [input.moveX, input.moveZ] = [x, z];
    if (boss.state === 'ram' || boss.state === 'mark') input.dash = true;
    if (boss.wave && Math.abs(Math.hypot(p.x - boss.wx, p.z - boss.wz) - boss.wave) < 4) input.jump = true;
    if (p.buggy) {
      // Round and round the crater, and away from her beam.
      const w = c.r * 0.62, b = Math.atan2(p.x - c.x, p.z - c.z) + 0.7;
      [input.moveX, input.moveZ] = [c.x + Math.sin(b) * w - p.x, c.z + Math.cos(b) * w - p.z].map((q) => q / w);
      if (boss.state === 'beam' && Math.hypot(p.x - boss.x, p.z - boss.z) < MOTHER.beamR + 3) input.dash = true;
    }
  } else if (p.riding) {
    const ahead = p.z - 14;
    let want = courseX(sim.level, ahead) + (pipeAt(sim.level, p.z) > 0.5 ? Math.sin(sim.time * 2.2) * 9 : 0);
    for (const o of sim.level.obstacles) if (o.kind === 'cover' && o.z < p.z && o.z > p.z - 26 && Math.abs(o.x - want) < o.r + 2) want += o.x > want ? -5 : 5;
    if (sim.level.kind === 'ocean')
      for (const o of sim.level.obstacles) if (o.kind === 'berg' && o.z < p.z && o.z > p.z - 34 && Math.abs(o.x - want) < o.r + 2.5 && Math.abs(o.x - courseX(sim.level, o.z)) < 12) want = o.x + (o.x > courseX(sim.level, o.z) ? -1 : 1) * (o.r + 3.5);
    input.moveX = Math.max(-1, Math.min(1, (want - p.x) / 3));
    input.moveZ = 0;
    if (p.buggy) buggyBot(sim, input, want);
    if (!p.grounded) [input.moveX, input.moveZ] = p.airLeft > (p.buggy ? 1.2 : 0.75) ? (sim.time % 2 < 1 ? [0, 1] : [1, 0]) : [0, 0];
    for (const e of sim.enemies) if (e.type === 'walrus' && Math.abs(e.z - p.z) < 9 && Math.abs(e.x - p.x) < 3) input.jump = true;
    // Out from under falling ice.
    for (const o of sim.seracs ?? []) if (Math.abs(o.x - want) < o.r + 2.5) input.moveX = o.x > p.x ? -1 : 1;
    if (sim.level.surf && p.grounded && sim.avalanche?.on) {
      // Down out from under the lip, up out of the white water, and otherwise in the middle of the face.
      const w = alongCrest(sim.level, p.x, p.z), now = sectionAt(sim.level, w), soon = sectionAt(sim.level, w, crestZ(sim.level) - 22);
      const low = Math.max(now.lip, soon.lip) + 7, high = Math.min(now.foot, soon.foot) - 5;
      const d = crestDist(sim.level, p.x, p.z), want = Math.min(high, Math.max(low, 21));
      input.moveZ = Math.max(-1, Math.min(1, (want - d) / 3));
    }
    input.aimX = p.x;
    input.aimZ = p.z - 20;
  }

  const target = near[0];
  if (target) {
    input.aimX = target.e.x;
    input.aimZ = target.e.z;
    input.fire = p.heat < 0.93;
    input.blast = true;
    input.claw = target.d < 4;
    input.belt = near.filter((n) => n.d < 15).length >= 2;
    input.roar = near.filter((n) => n.d < 8).length >= 2;
  }
  if (sim.team) {
    // Now one cub, now another; and open the cage.
    if (sim.time % 9 < 1 / 60) input.swap = 1;
    input.roar = sim.enemies.filter((e) => Math.hypot(e.x - p.x, e.z - p.z) < 9).length >= 2;
    const cage = !enc && sim.level.obstacles.find((o) => o.look === 'cage');
    if (cage && Math.hypot(cage.x - p.x, cage.z - p.z) < 9) Object.assign(input, { aimX: cage.x, aimZ: cage.z, fire: true, claw: true });
    for (const b of sim.bolts) if (Math.hypot(b.x - p.x, b.z - p.z) < 3 && sim.time % 1 < 0.4) input.dash = true;
  }
  for (const e of sim.enemies) {
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    if ((e.state === 'lunge' || (e.state === 'leap' && e.type === 'shark')) && d < 4) input.dash = true;
    if (e.state === 'slide' && d < 5) input.jump = true;
    if (e.state === 'laser' && sim.time % 0.9 < 0.1) input.jump = true;
    if ((e.type === 'orca' && (e.state === 'mark' || e.state === 'leap')) || (e.type === 'sabre' && ((e.state === 'perch' && e.fixed) || e.state === 'drop' || e.state === 'leap'))) {
      const ox = p.x - e.ex;
      const oz = p.z - e.ez;
      const od = Math.hypot(ox, oz) || 1;
      if (od < 7) {
        input.moveX = ox / od || 1;
        input.moveZ = oz / od;
        input.dash = true;
      }
    }
  }
  for (const e of sim.enemies) {
    if (e.type !== 'mammoth') continue;
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    // Off his line when he scrapes or charges; over his shock wave; back from his tusks.
    if (e.state === 'scrape' || (e.state === 'charge' && d < 9)) {
      const a = e.yaw + Math.PI / 2 * (((p.x - e.x) * Math.cos(e.yaw) - (p.z - e.z) * Math.sin(e.yaw)) >= 0 ? 1 : -1);
      [input.moveX, input.moveZ] = [Math.sin(a), Math.cos(a)];
      if (e.state === 'charge') input.dash = true;
    }
    if (e.wave !== undefined && Math.abs(Math.hypot(p.x - e.wx, p.z - e.wz) - e.wave) < 2.2) input.jump = true;
    if (e.state === 'tusk' && d < 7) [input.moveX, input.moveZ] = [(p.x - e.x) / d, (p.z - e.z) / d];
  }
  for (const e of sim.enemies) {
    if (e.type !== 'lobster') continue;
    const d = Math.hypot(e.x - p.x, e.z - p.z) || 1;
    // Off the mark, off his line when he rushes, and over the ring of water.
    if (e.state === 'raise' && e.fixed && Math.hypot(p.x - e.sx, p.z - e.sz) < 4) {
      const a = Math.atan2(p.x - e.x, p.z - e.z) + (Math.PI / 2) * (p.x > 0 ? -1 : 1) * Math.sign(p.z - e.z || 1);
      [input.moveX, input.moveZ] = [Math.sin(a), Math.cos(a)];
      input.dash = true;
    }
    if (e.state === 'open' || (e.state === 'snap' && d < 9)) {
      const a = e.yaw + (Math.PI / 2) * ((p.x - e.x) * Math.cos(e.yaw) - (p.z - e.z) * Math.sin(e.yaw) >= 0 ? 1 : -1);
      [input.moveX, input.moveZ] = [Math.sin(a), Math.cos(a)];
      if (e.state === 'snap') input.dash = true;
    }
    if (e.wave !== undefined && Math.abs(Math.hypot(p.x - e.wx, p.z - e.wz) - e.wave) < 2.2) input.jump = true;
  }
  if (sim.skates) {
    // The open ice: along the lane of rings and stars, jets lit wherever there's anything left in them.
    if (onGlacier(sim.level, p.z)) {
      const next = [...sim.level.rings, ...sim.level.stars].filter((o) => !o.got && o.z < p.z - 6).sort((a, b) => b.z - a.z)[0] ?? { x: 0, z: p.z - 30 };
      const d = Math.hypot(next.x - p.x, next.z - p.z);
      return { ...input, moveX: (next.x - p.x) / d, moveZ: (next.z - p.z) / d, fire: false, dash: false, jets: p.sk.burning ? p.sk.fuel > 0.05 : p.sk.fuel > 0.6, jump: false };
    }
    for (const e of sim.enemies) {
      const d = Math.hypot(e.x - p.x, e.z - p.z) || 1;
      // Off the line of whoever is charging; over the wave.
      if ((e.state === 'charge' || e.state === 'rev') && d < 16) {
        const a = e.yaw + (Math.PI / 2) * ((p.x - e.x) * Math.cos(e.yaw) - (p.z - e.z) * Math.sin(e.yaw) >= 0 ? 1 : -1);
        [input.moveX, input.moveZ] = [Math.sin(a), Math.cos(a)];
        if (e.state === 'charge' && d < 10) input.dash = true;
      }
      if (e.wave !== undefined && Math.abs(Math.hypot(p.x - e.wx, p.z - e.wz) - e.wave) < 3) input.jump = p.grounded;
    }
    for (const b of sim.bolts) if (b.kind === 'puck' && p.grounded && Math.hypot(b.x - p.x, b.z - p.z) < 4.5 && sim.time % 1 < 0.6) input.jump = true;
  }
  // Round the lava, never into it.
  for (const o of sim.level.lava ?? []) {
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1;
    if (d < o.r + 2.2) [input.moveX, input.moveZ] = [input.moveX + (dx / d) * 2, input.moveZ + (dz / d) * 2];
  }
  if (p.diving) {
    if (sim.enemies.some((e) => e.state === 'coil' || e.state === 'storm')) input.rise = 1;
    for (const e of sim.enemies)
      if (e.bolts && e.state === 'charge') {
        // Off the line, sideways.
        const a = Math.atan2(p.x - e.x, p.z - e.z);
        [input.moveX, input.moveZ] = [Math.cos(a), -Math.sin(a)];
        input.dash = true;
      }
  } else if (p.swimming && sim.time % 1 < 0.05) input.jump = true;
  return input;
}

/** The cubs: along the path, circling in a fight, and in front of a tree when the Marmot King rolls. */
function cubGoal(sim, enc, near) {
  const p = sim.player, chief = sim.enemies.find((e) => e.type === 'chief');
  if (!sim.active) {
    // Down the path, a few steps at a time.
    const end = enc ? enc.triggerZ - 3 : sim.level.home.z + 2.8;
    if (p.z - end < 9) return [enc ? pathX(end) : sim.level.home.x, end];
    return [pathX(p.z - 4), p.z - 4];
  }
  const c = enc.arena, a = sim.time * 0.8;
  if (chief?.state === 'roll' || chief?.state === 'mark') {
    const d = Math.hypot(p.x - chief.x, p.z - chief.z);
    const s = Math.sign((p.x - chief.x) * Math.cos(chief.yaw) - (p.z - chief.z) * Math.sin(chief.yaw)) || 1;
    if (d < 7) return chief.state === 'mark' ? [p.x * 2 - chief.x + 0.1, p.z * 2 - chief.z] : [p.x + Math.cos(chief.yaw) * s * 5, p.z - Math.sin(chief.yaw) * s * 5];
  }
  if (chief?.state === 'curl') {
    const t = sim.level.obstacles.filter((o) => o.look === 'pine' && Math.hypot(o.x - chief.x, o.z - chief.z) > 5).sort((q, r) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(r.x - p.x, r.z - p.z))[0];
    if (t) {
      const d = Math.hypot(t.x - chief.x, t.z - chief.z);
      return [t.x - ((t.x - chief.x) / d) * 2.2, t.z - ((t.z - chief.z) / d) * 2.2];
    }
  }
  if (near[0]?.d > 14) return [near[0].e.x, near[0].e.z];
  return [c.x + Math.sin(a) * 5, c.z + Math.cos(a) * 5];
}

/** To the Moon: from ring to ring, round what is in the way, and down on to the landing place at a sensible speed. */
function shipBot(sim, input) {
  const p = sim.player, L = sim.level, v = p.voyage;
  const steer = (want, at, speed) => Math.max(-1, Math.min(1, (want - at) / 2.5 - speed * 0.12));
  if (v.phase === 'down') {
    const { x, z } = L.moon.land, up = p.y - landHeight(L, p.x, p.z);
    input.moveX = steer(x, p.x, p.vx * 2);
    input.moveZ = steer(z, p.z, p.vz * 2);
    input.rise = p.vy < -Math.min(8, 1.4 + up * 0.22) ? 1 : 0;
    return input;
  }
  let [x, y] = L.rings[v.next] ?? [0, 11];
  for (const [dx, dy, dz, r] of L.debris) if (dz < p.z && dz > p.z - 16 && Math.hypot(dx - p.x, dy - p.y) < r + 2) [x, y] = [p.x + Math.sign(p.x - dx || 1) * 4, p.y + Math.sign(p.y - dy || 1) * 3];
  input.moveX = steer(x, p.x, p.vx);
  input.moveZ = -steer(y, p.y, p.vy);
  return input;
}

/** Down the pipe: from one pearl to the next. */
function drainBot(v, input) {
  const next = COURSE.find((o) => o.s > v.s && !o.lime);
  input.jump = false;
  input.moveX = next && v.phase === 'pipe' ? Math.max(-1, Math.min(1, wrapAngle(next.a - v.a) * 3 - v.va * 0.25)) : 0;
  return input;
}

/** In the buggy: flat out at a rille, round the rocks. */
function buggyBot(sim, input, want) {
  const p = sim.player;
  input.moveX = Math.max(-1, Math.min(1, (want - p.x) / 5));
  if (sim.level.moon.rilles.some((r) => p.z > r.z && p.z < r.z + 60)) [input.moveX, input.moveZ] = [Math.max(-1, Math.min(1, (courseX(sim.level, p.z - 14) - p.x) / 5)), -1];
}

/** The sea plane: cruise at a good height, round the tall spires, circle the Thunder Eagle and slip his dives and his wind. */
function flyBot(sim, input) {
  const p = sim.player, L = sim.level, enc = sim.encounter;
  const boss = sim.enemies.find((e) => e.def.boss);
  let alt = 9;
  if (sim.active) {
    const c = enc.arena, a = Math.atan2(p.x - c.x, p.z - c.z) + 0.5;
    const want = Math.atan2(c.x + Math.sin(a) * 28 - p.x, c.z + Math.cos(a) * 28 - p.z);
    input.moveX = Math.max(-1, Math.min(1, -wrapAngle(want - p.heading) * 2));
    if (boss && (boss.state === 'dive' || boss.state === 'windup') && Math.hypot(boss.x - p.x, boss.z - p.z) < 14) input.dash = true;
    if (boss?.wave) alt = boss.wy > 8 ? 3 : 16; // under or over the ring of wind
  } else {
    let want = courseX(L, p.z - 20);
    for (const o of L.obstacles)
      if (o.kind === 'berg' && o.z < p.z && o.z > p.z - 40 && o.y + o.h > alt - 1 && Math.abs(o.x - want) < o.r + 3) want = o.x + (o.x > courseX(L, o.z) ? -1 : 1) * (o.r + 4);
    input.moveX = Math.max(-1, Math.min(1, (want - p.x) / 3));
    // Show off now and then, when there's nothing about.
    if (!sim.enemies.length && sim.time % 9 < 1 / 60 && p.y > 6) input.jump = true;
  }
  const floor = seaHeight(L, p.x, p.z);
  input.moveZ = Math.max(-1, Math.min(1, (p.y - floor - alt) / 2.5));
  // Swing the gun on to whatever is nearest.
  const t = sim.enemies.filter(targetable).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  const far = !t || Math.hypot(t.x - p.x, t.z - p.z) > 45;
  input.aimX = far ? p.x + Math.sin(p.heading) * 20 : t.x;
  input.aimZ = far ? p.z + Math.cos(p.heading) * 20 : t.z;
  if (!far) input.aiming = true;
}

/** In the jet suit: through the rings, round the towers; in a fight, round the dragon and away from his breath. */
function jetBot(sim, input) {
  const p = sim.player, L = sim.level, boss = sim.enemies.find((e) => e.def.boss);
  let alt = 11, want = p.x;
  if (sim.active) {
    // Now one way round, now the other, going up and down.
    input.moveX = Math.sin(sim.time * 0.5) > 0 ? 1 : -1;
    alt = 11 + Math.sin(sim.time * 0.9) * 5;
    if (boss?.state === 'breath') input.moveX = wrapAngle(boss.beam.yaw - Math.atan2(p.x - boss.x, p.z - boss.z)) > 0 ? 1 : -1;
    if (boss?.beam && offBreath(boss, { x: p.x, y: p.y + 1.35, z: p.z }) < 2.6) input.dash = true;
    if (boss?.state === 'tired' || (!boss && sim.time % 4 < 1 / 60)) input.jump = true;
  } else {
    want = courseX(L, p.z - 22);
    const next = (L.halos ?? []).find((h) => !h.done && h.z < p.z && h.z > p.z - 45);
    if (next) [want, alt] = [next.x, next.y - 1.35];
    for (const o of L.obstacles)
      if (o.z < p.z && o.z > p.z - 34 && p.y < o.y + o.h + 1 && Math.abs(o.x - want) < o.r + 2.4 && Math.abs(o.x - courseX(L, o.z)) < 13) want = o.x + (o.x > courseX(L, o.z) ? -1 : 1) * (o.r + 3.2);
    input.moveX = Math.max(-1, Math.min(1, (want - p.x) / 3));
  }
  for (const e of sim.enemies) if (e.state === 'dive' && Math.hypot(e.x - p.x, e.z - p.z) < 6) input.dash = true;
  for (const b of sim.bolts) if (Math.hypot(b.x - p.x, b.z - p.z) < 4 && sim.time % 1.4 < 0.3) input.dash = true;
  input.moveZ = Math.max(-1, Math.min(1, (p.y - alt) / 2.5));
  const t = sim.enemies.filter(targetable).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  if (t && Math.hypot(t.x - p.x, t.z - p.z) < 45) Object.assign(input, { aimX: t.x, aimZ: t.z, aiming: true });
  else Object.assign(input, { aimX: p.x + Math.sin(p.heading) * 20, aimZ: p.z + Math.cos(p.heading) * 20 });
}
