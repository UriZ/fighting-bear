// On skates. He has momentum: he carves round in curves instead of turning on the spot, throws himself sideways to stop,
// and coasts when he's let alone. The jets on his heels are the dash. Jumps turn into spins, a swipe of the claws into a
// pirouette, and a hockey stick sends pucks off the boards and from one enemy to the next.
import { approach, clamp, smoothstep, turnToward, wrapAngle } from './math.js';
import { burn, collect, downhill, follow, onGlacier } from './glacier.js';
import { GLIDE as G, PLAYER, SKATE as S, STICK } from './tuning.js';
import { SWIM_Y, halfAt, landHeight, pushOut, surfaceAt } from './world.js';
import { targetable } from './enemies.js';

const AXELS = [null, ['Axel', 50], ['Double Axel', 150], ['Triple Axel', 300], ['Quadruple Axel!', 600]];

export const newSkates = () => ({
  /** On the open ice: what's left in the jets, whether they're lit, and how fast the ground is taking him up or down. */
  fuel: 1, burning: false, dry: false, climb: undefined,
  heading: Math.PI, v: 0, lean: 0, stop: 0, glide: 0, stride: 0, slick: 0, lace: 0, fast: 0, met: [],
  /** In the air: how many turns he's going for, how far round he is, and since when he's been up. */
  turns: 0, turned: 0, air: 0,
  /** A pirouette: seconds left of it, how far round, and the cuts still to come. */
  pir: 0, spun: 0, cuts: 0,
});

/** Skates on, and ice (or air) under them. Swimming, he's an ordinary wet bear. */
export const skating = (sim) => !!sim.skates && !sim.player.swimming && !sim.player.under;

/** Elegance is rewarded: `sim.grace` fills up with every good move, and ebbs away if he stands about or is hit. */
function please(sim, points) {
  sim.graceT = S.graceHold;
  if (sim.gold > 0) return;
  sim.grace = Math.min(100, sim.grace + points);
  if (sim.grace < 100) return;
  sim.grace = 0;
  sim.gold = S.gold;
  sim.score += 1000;
  sim.player.hp = Math.min(PLAYER.hp, sim.player.hp + S.goldHeal);
  sim.emit('perfect', {});
}

/** @returns whether he was on skates, and this frame is dealt with */
export function updateSkates(sim, dt, input) {
  const p = sim.player, L = sim.level;
  sim.gold = Math.max(0, sim.gold - dt);
  sim.graceT = Math.max(0, sim.graceT - dt);
  if (!sim.graceT) sim.grace = Math.max(0, sim.grace - S.graceEbb * dt);
  if (!skating(sim)) return false;
  const k = (p.sk ??= newSkates());
  if (k.lace > 0) {
    // Sitting on the end of the jetty, pulling them on. Then the jets light.
    k.lace = Math.max(0, k.lace - dt);
    Object.assign(p, { vx: 0, vz: 0, yaw: Math.PI, invuln: 0.5 });
    if (k.lace > 0) return true;
    sim.emit('laced', {});
    Object.assign(p, { vz: -S.off, dashT: S.turboTime, dashX: 0, dashZ: -1 });
  }

  let mx = input.moveX, mz = input.moveZ;
  const len = Math.hypot(mx, mz);
  if (len > 1) (mx /= len), (mz /= len);
  const steering = len > 0.12;
  if (Math.hypot(input.aimX - p.x, input.aimZ - p.z) > 0.3) p.yaw = Math.atan2(input.aimX - p.x, input.aimZ - p.z);
  let v = Math.hypot(p.vx, p.vz), dir = v > 0.6 ? Math.atan2(p.vx, p.vz) : k.heading;
  const want = steering ? Math.atan2(mx, mz) : dir, off = wrapAngle(want - dir);
  k.slick = Math.max(0, k.slick - dt);
  for (const o of sim.slicks) if (p.grounded && Math.hypot(o.x - p.x, o.z - p.z) < o.r) k.slick = 0.25;
  const grip = k.slick ? S.slickGrip : 1;

  // ── Jets ──
  const open = onGlacier(L, p.z);
  if (open) {
    // Out here they burn for as long as he likes.
    if (burn(sim, k, input, dt)) (p.dashT = dt * 1.5), (v = Math.max(v, S.speed));
    p.dashCd = 0;
  } else if (k.burning) k.burning = false;
  if (!open && input.dash && p.dashCd <= 0) {
    dir = want;
    v = Math.max(v, S.turbo * 0.75);
    p.dashT = S.turboTime;
    p.dashCd = sim.gold > 0 ? S.goldCd : S.turboCd;
    p.dashes = (p.dashes ?? 0) + 1;
    p.invuln = Math.max(p.invuln, 0.22);
    k.met = [];
    sim.emit('turbo', { x: p.x, y: p.y, z: p.z, gold: sim.gold > 0 });
  }

  // ── Edges ──
  let turn = 0, stopping = false;
  if (p.dashT > 0) {
    p.dashT -= dt;
    const rate = open ? (p.grounded ? G.turboTurn : G.airTurn) : S.turboTurn * grip;
    if (!open || v < G.turbo) v = approach(v, open ? G.turbo : S.turbo, (open ? G.turboPush : S.turboPush) * dt);
    turn = clamp(off, -rate * dt, rate * dt);
  } else if (!p.grounded) {
    // In the air there's nothing to push against.
    turn = clamp(off, -1.2 * dt, 1.2 * dt);
  } else if (steering) {
    if (v > 3 && Math.abs(off) > S.hockey) {
      // Back the way he came: both blades sideways, and a sheet of ice flies up.
      stopping = true;
      v = approach(v, 0, S.brake * grip * dt);
      if (v < 3.3) (dir = want), (v = 2.2);
    } else {
      const rate = (v < 3 ? 11 : (open ? G.turn : S.turn) + (S.turnSlow - S.turn) * Math.max(0, 1 - v / S.speed)) * grip;
      turn = clamp(off, -rate * dt, rate * dt);
      const top = (open ? G.speed : S.speed) * (1 - 0.22 * Math.min(1, Math.abs(off)));
      v = v > top ? approach(v, top, (open ? G.ease : S.ease) * dt) : approach(v, top, (open ? G.push : S.push) * (0.4 + 0.6 * grip) * Math.min(1, len) * dt);
    }
  } else v = approach(v, 0, (open ? G.coast : S.coast) * dt);
  // Down a slope he gathers speed, and up the next one he spends it.
  if (open && p.grounded) v = Math.max(0, v + downhill((landHeight(L, p.x + Math.sin(dir) * 0.5, p.z + Math.cos(dir) * 0.5) - landHeight(L, p.x, p.z)) / 0.5) * dt);
  if (k.pir > 0) v = approach(v, Math.min(v, S.pirSpeed), 12 * dt);
  dir = wrapAngle(dir + turn);
  p.vx = Math.sin(dir) * v;
  p.vz = Math.cos(dir) * v;
  k.v = v;
  k.heading = v > 0.8 ? turnToward(k.heading, dir, 16 * dt) : turnToward(k.heading, p.yaw, 5 * dt);
  // He leans into it as hard as the bend asks.
  k.lean += (clamp((turn / dt) * v * 0.022, -S.lean, S.lean) - k.lean) * (1 - Math.exp(-9 * dt));
  k.stop = approach(k.stop, stopping ? 1 : 0, (stopping ? 9 : 4) * dt);
  if (stopping && !k.halting) sim.emit('hockeyStop', { x: p.x, y: p.y, z: p.z, v });
  k.halting = stopping;
  k.stride += dt * (steering && p.grounded && !stopping && p.dashT <= 0 ? 0.9 + v * 0.075 : 0);
  k.glide = !steering && p.grounded && v > 3.5 && !input.fire && k.pir <= 0 && p.dashT <= 0 ? k.glide + dt : 0;

  // ── Pirouette ──
  if (input.claw && p.clawCd <= 0 && p.grounded) {
    p.clawCd = S.pirCd;
    Object.assign(k, { pir: S.pir, spun: 0, cuts: S.cuts });
    sim.emit('pirouette', { x: p.x, y: p.y, z: p.z, time: S.pir });
  }
  if (k.pir > 0) pirouette(sim, k, dt);

  // ── Jumps ──
  if (input.jump) {
    if (p.grounded) {
      p.vy = S.jump;
      p.grounded = false;
      Object.assign(k, { turns: v > S.doubleAt ? 2 : v > 4 ? 1 : 0, turned: 0, air: 0, met: [], pir: 0 });
      sim.emit('jump', { spin: k.turns });
    } else if (open && !k.turns && k.air > 0.05) {
      // Flying off a crest, it's never too late to begin.
      Object.assign(k, { turns: 2, turned: 0, met: [], pir: 0 });
      sim.emit('tighter', { turns: 2 });
    } else if (k.turns && k.turns < 4 && k.air > 0.08 && (open || k.air < airTime() * S.windBy)) {
      // Again on the way up: he pulls his arms in and goes round once more.
      k.turns++;
      sim.emit('tighter', { turns: k.turns });
    }
  }

  const from = [p.x, p.z];
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  const at = [p.x, p.z];
  if (open) collect(sim, k, from, please);
  // Over a block of ice is as good as round it, out there.
  pushOut(open ? { obstacles: L.obstacles.filter((o) => p.y < o.y + o.h) } : L, p, p.radius);
  fence(sim);
  // Whatever he ran into takes the speed out of him, and bounces him off if he was really going.
  const nx = p.x - at[0], nz = p.z - at[1], n = Math.hypot(nx, nz);
  if (n > 1e-4) {
    const into = -(p.vx * nx + p.vz * nz) / n;
    if (into > 0) {
      const back = into > 6 ? 1.45 : 1;
      p.vx += (nx / n) * into * back;
      p.vz += (nz / n) * into * back;
      if (into > 6) {
        p.dashT = 0;
        sim.emit('boards', { x: p.x - (nx / n) * 0.8, y: p.y, z: p.z - (nz / n) * 0.8, v: into });
      }
    }
  }
  if (p.dashT > 0 || v > S.checkAt) bodyCheck(sim, k, v);

  // ── Up and down ──
  const ground = surfaceAt(L, p.x, p.z);
  if (!p.grounded) {
    k.air += dt;
    const g = open ? G.gravity * (k.burning ? 1 - G.lift : 1) : S.gravity;
    p.vy -= g * dt;
    p.y += p.vy * dt;
    if (k.turns) {
      // Whatever he has taken on, he's square again just before he lands.
      const left = Math.max(dt, (p.vy + Math.sqrt(Math.max(0, p.vy * p.vy + 2 * g * Math.max(0, p.y - ground.height)))) / g - 0.1);
      k.turned = Math.min(1, k.turned + ((1 - k.turned) * dt) / left);
      bladeCut(sim, k);
    }
    if (p.vy <= 0 && p.y <= ground.height + 0.02) land(sim, k, ground, from);
  } else if (ground.kind === 'water') p.grounded = false;
  else if (open) {
    if (follow(p, k, ground.height, dt)) (Object.assign(k, { turns: 0, turned: 0, air: 0, met: [] })), sim.emit('takeoff', { v });
  } else p.y = p.y < ground.height ? Math.min(ground.height, p.y + 8 * dt) : Math.max(ground.height, p.y - 6 * dt);
  return true;
}

export const airTime = () => (2 * S.jump) / S.gravity;

function land(sim, k, ground) {
  const p = sim.player;
  if (ground.kind === 'water') {
    if (p.y > SWIM_Y) return;
    Object.assign(p, { y: SWIM_Y, vy: 0, swimming: true });
    sim.emit('splash', { x: p.x, z: p.z, size: 0.8 });
    return;
  }
  const { turns, air } = k, open = onGlacier(sim.level, p.z);
  p.y = ground.height;
  p.vy = 0;
  p.grounded = true;
  k.climb = undefined;
  // (A skip off the top of a ripple is no landing.)
  if (!open || air > 0.25) sim.emit('touchdown', { x: p.x, y: p.y, z: p.z, turns, air });
  if (open && !turns && air > G.big) {
    sim.score += Math.round(air * 100);
    sim.emit('trick', { name: air > 2.2 ? 'Enormous air!' : 'Big air!', points: Math.round(air * 100) });
    please(sim, 12);
  }
  if (turns) {
    const [name, points] = AXELS[turns];
    sim.score += points;
    sim.emit('trick', { name, points });
    please(sim, 14 * turns);
    // The blades bite, and splinters fly.
    for (const e of [...sim.enemies]) {
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (d < S.landReach + e.r && targetable(e)) sim.damage(e, S.landDamage * turns, { kx: (dx / d) * 9, kz: (dz / d) * 9, from: p });
    }
  }
  Object.assign(k, { turns: 0, turned: 0, air: 0 });
  if (!open) sim.crackAt(p.x, p.z);
}

/** Stay on the lake: its banks, the gate ahead and the gate behind. */
function fence(sim) {
  const p = sim.player, L = sim.level, enc = sim.encounter, half = halfAt(L, p.z);
  p.x = clamp(p.x, -half, half);
  p.z = clamp(p.z, enc ? enc.gateZ + 1.6 : L.home.z - 3, sim.active ? enc.backZ : L.maxZ);
}

/** At speed he goes through them, not round them. */
function bodyCheck(sim, k, v) {
  const p = sim.player;
  for (const e of [...sim.enemies]) {
    const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
    if (k.met.includes(e.id) || !targetable(e) || d > e.r + p.radius + 0.55 || dx * p.vx + dz * p.vz < 0 || p.y - e.y > 1.8) continue;
    k.met.push(e.id);
    p.invuln = Math.max(p.invuln, 0.35);
    sim.emit('check', { id: e.id, x: (p.x + e.x) / 2, y: p.y + 1.1, z: (p.z + e.z) / 2, big: !!e.def.boss });
    sim.damage(e, S.check * (v / S.turbo), { kx: (dx / d) * S.checkKnock, kz: (dz / d) * S.checkKnock, from: p });
    if (!e.def.boss && e.hp > 0) e.stun = Math.max(e.stun, 0.7);
    please(sim, 9);
    if (e.def.boss) {
      p.vx = -(dx / d) * 9;
      p.vz = -(dz / d) * 9;
      p.dashT = 0;
    }
  }
}

function pirouette(sim, k, dt) {
  const p = sim.player;
  k.pir = Math.max(0, k.pir - dt);
  const t = 1 - k.pir / S.pir;
  // Slow, fast with the arms in, slow again; and out of it the way he went in.
  k.spun = smoothstep(0, 1, t) * S.pirTurns;
  const due = S.cuts - Math.floor(t * S.cuts + 1e-6);
  if (due < k.cuts) {
    k.cuts = due;
    let hits = 0;
    for (const e of [...sim.enemies]) {
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (d > S.pirReach + e.r || !targetable(e)) continue;
      hits++;
      sim.damage(e, S.pirDamage, { kx: (dx / d) * 6, kz: (dz / d) * 6, from: p });
    }
    for (const o of [...sim.level.obstacles]) if (Math.hypot(o.x - p.x, o.z - p.z) < S.pirReach + o.r) sim.damageBlock(o, S.pirDamage);
    sim.emit('bladeRing', { x: p.x, y: p.y, z: p.z, hits });
    if (hits) please(sim, 5);
  }
  // Pucks that come near go back where they came from.
  for (const b of sim.bolts) {
    if (b.dead || Math.hypot(b.x - p.x, b.z - p.z) > S.pirReach || Math.abs(b.y - p.y - 1) > 1.6) continue;
    b.dead = true;
    if (b.kind !== 'puck') continue;
    const e = sim.enemies.find((o) => o.id === b.from) ?? { x: b.x - b.vx, z: b.z - b.vz };
    hitPuck(sim, b.x, b.z, Math.atan2(e.x - b.x, e.z - b.z), 0.6);
    please(sim, 8);
  }
  sim.bolts = sim.bolts.filter((b) => !b.dead);
}

/** Whoever he spins past in the air. */
function bladeCut(sim, k) {
  const p = sim.player;
  for (const e of [...sim.enemies]) {
    const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
    if (k.met.includes(e.id) || !targetable(e) || d > e.r + 1.5 || p.y > e.y + e.def.center * 2 + 0.6) continue;
    k.met.push(e.id);
    sim.damage(e, S.airDamage, { kx: (dx / d) * 7, kz: (dz / d) * 7, from: p });
  }
}

// ── Stick and pucks ───────────────────────────────────────────────────────
/** Hold to draw it back, let go to shoot. Drawn right back it goes off by itself. */
export function updateStick(sim, dt, held) {
  const p = sim.player;
  p.stickCd = Math.max(0, (p.stickCd ?? 0) - dt);
  p.slap = Math.max(0, (p.slap ?? 0) - dt);
  p.wind ??= 0;
  if (sim.weapon !== 'stick') return void (p.wind = p.overWind = 0);
  if (held && p.stickCd <= 0) {
    if (!p.wind) sim.emit('windStick', {});
    p.wind = Math.min(1, p.wind + dt / STICK.wind);
    p.overWind = p.wind >= 1 ? (p.overWind ?? 0) + dt : 0;
    if (p.overWind < STICK.hold) return;
  }
  if (!p.wind) return;
  const power = Math.max(0.2, p.wind);
  Object.assign(p, { wind: 0, overWind: 0, stickCd: STICK.cooldown, slap: STICK.follow, slapPower: power });
  hitPuck(sim, p.x + Math.sin(p.yaw) * 1.1, p.z + Math.cos(p.yaw) * 1.1, p.yaw, power, true);
}
function hitPuck(sim, x, z, a, power, own = false) {
  const p = sim.player, s = STICK.slow + (STICK.fast - STICK.slow) * power;
  // A touch of help with the aim, but none past the goalkeeper: that's between the two of them.
  if (own) {
    const hit = sim.alongRay(Math.sin(a), Math.cos(a), 40, 0.6).find(({ e }) => e.type !== 'goalie');
    if (hit) a = Math.atan2(hit.e.x - x, hit.e.z - z);
  }
  const o = { id: sim.nextId++, x, z, y: surfaceAt(sim.level, x, z).height + 0.12, vx: Math.sin(a) * s, vz: Math.cos(a) * s, power, left: STICK.bounces, t: 0, last: 0 };
  sim.pucks.push(o);
  sim.emit('slapshot', { id: o.id, x, y: o.y, z, power, own, yaw: a, from: { x: p.x, z: p.z } });
}

export function updatePucks(sim, dt) {
  const L = sim.level;
  for (const o of sim.pucks) {
    o.t += dt;
    const steps = Math.ceil((Math.hypot(o.vx, o.vz) * dt) / 0.4);
    for (let i = 0; i < steps && !o.dead; i++) slide(sim, L, o, dt / steps);
    const f = Math.exp(-0.25 * dt);
    o.vx *= f;
    o.vz *= f;
    if (o.t > STICK.life || Math.hypot(o.vx, o.vz) < 6) o.dead = true;
    if (o.dead) sim.emit('puckGone', { id: o.id, x: o.x, y: o.y, z: o.z });
  }
  sim.pucks = sim.pucks.filter((o) => !o.dead);
}
function slide(sim, L, o, dt) {
  const was = o.z;
  o.x += o.vx * dt;
  o.z += o.vz * dt;
  const bounce = (x, z) => {
    if (--o.left < 0) o.dead = true;
    sim.emit('ricochet', { id: o.id, x: x ?? o.x, y: o.y, z: z ?? o.z });
  };
  for (const g of L.goals) {
    if (was <= g.z || o.z > g.z || Math.abs(o.x - g.x) > g.w) continue;
    o.dead = true;
    const e = sim.enemies.find((q) => q.type === 'goalie');
    sim.goals++;
    sim.emit('goal', { x: g.x, y: o.y, z: g.z, n: sim.goals, live: !!e });
    if (e) {
      please(sim, 40);
      sim.score += 250;
      sim.damage(e, e.maxHp / 3 + 1, { goal: true });
      if (e.hp > 0) {
        e.state = 'sulk';
        e.t = 0;
      }
    }
    return;
  }
  const enc = sim.encounter, half = halfAt(L, o.z);
  if (Math.abs(o.x) > half + 0.6) {
    o.vx = -Math.sign(o.x) * Math.abs(o.vx) * 0.94;
    o.x = Math.sign(o.x) * (half + 0.6);
    bounce();
  }
  if (enc && o.z < enc.gateZ + 1) (o.vz = Math.abs(o.vz) * 0.94), (o.z = enc.gateZ + 1), bounce();
  else if (sim.active && o.z > enc.backZ + 5) (o.vz = -Math.abs(o.vz) * 0.94), (o.z = enc.backZ + 5), bounce();
  const reflect = (c, r) => {
    const nx = o.x - c.x, nz = o.z - c.z, n = Math.hypot(nx, nz) || 1, d = (o.vx * nx + o.vz * nz) / n;
    if (d < 0) (o.vx -= (2 * d * nx) / n), (o.vz -= (2 * d * nz) / n);
    o.x = c.x + (nx / n) * r;
    o.z = c.z + (nz / n) * r;
  };
  for (const b of [...L.obstacles]) {
    if (Math.hypot(b.x - o.x, b.z - o.z) > b.r + 0.18) continue;
    reflect(b, b.r + 0.19);
    if (Number.isFinite(b.hp)) sim.damageBlock(b, STICK.block * (0.5 + o.power));
    bounce();
  }
  for (const e of [...sim.enemies]) {
    if (e.id === o.last || !targetable(e) || Math.hypot(e.x - o.x, e.z - o.z) > e.r + 0.35 || e.y > o.y + 1) continue;
    const s = Math.hypot(o.vx, o.vz) || 1;
    const held = sim.guarding(e, { x: e.x - o.vx, z: e.z - o.vz });
    sim.damage(e, STICK.damage * (0.45 + 0.55 * o.power) * (o.hits ? STICK.again : 1), { kx: (o.vx / s) * STICK.knock, kz: (o.vz / s) * STICK.knock, from: { x: e.x - o.vx, z: e.z - o.vz } });
    o.last = e.id;
    o.hits = (o.hits ?? 0) + 1;
    reflect(e, e.r + 0.36);
    bounce();
    // Off one and on to the next, like a pinball.
    const next = held ? null : sim.enemies.filter((q) => q !== e && q.hp > 0 && targetable(q) && Math.hypot(q.x - o.x, q.z - o.z) < STICK.seek).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z))[0];
    if (next) {
      const a = Math.atan2(next.x - o.x, next.z - o.z);
      o.vx = Math.sin(a) * s * 0.96;
      o.vz = Math.cos(a) * s * 0.96;
      if (o.hits === 2) sim.emit('trick', { name: 'Off one, into another!', points: 80 }), (sim.score += 80), please(sim, 15);
    }
    return;
  }
}
export { please };
