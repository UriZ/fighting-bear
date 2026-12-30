// What lives down the drain: a gang of shrimps, puffer fish, tin toy divers that run down, bath bombs, and the rubber duck.
import { approach, clamp, turnToward, wrapAngle } from './math.js';
import { CHEST, circle, confine, enter, face, flat, launch, mid, ready, rest, rush, startled, swimTo, tip } from './deepbeasts.js';
import { seaHalf } from './dive.js';
import { DUCK_BOSS as Q, FIZZ } from './tuning.js';

export const BATH = ['shrimp', 'puffer', 'tindiver', 'fizzer', 'duckling', 'duck'];

// ── Shrimps ───────────────────────────────────────────────────────────────
/** They flick their tails and shoot off backwards, zigzag, three flicks to a rush; or snap a claw at him, and out flies a bubble. */
function updateShrimp(sim, e, dt) {
  const p = sim.player, d = e.def;
  if (e.state === 'windup') {
    face(sim, e, dt, 11);
    if (e.t < d.windup) return;
    e.flick = 0;
    flick(sim, e, p);
  } else if (e.state === 'dart') {
    // Hard off the mark, and slowing.
    rush(sim, e, d.dart * (1.3 - 0.8 * (e.t / d.dartTime)), dt);
    if (e.t < d.dartTime) return;
    if (++e.flick < d.flicks && !e.hit) flick(sim, e, p);
    else rest(sim, e, 0.7, 2);
  } else if (e.state === 'aim') {
    face(sim, e, dt, 9);
    if (e.t < d.aim) return;
    sim.shoot(e);
    rest(sim, e, 1, 2.4);
  } else {
    circle(sim, e, 8, dt);
    if (!ready(sim, e) || flat(e, p) > 15) return;
    const shoots = e.attacks++ % 3 === (e.id % 3);
    enter(e, shoots ? 'aim' : 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}
function flick(sim, e, p) {
  // Off to one side of him, then the other; the last one goes straight for him.
  const last = e.flick === e.def.flicks - 1, off = last ? 0 : (e.flick % 2 ? -1 : 1) * e.side * 2.6;
  const a = Math.atan2(p.x - e.x, p.z - e.z);
  launch(e, { x: p.x + Math.cos(a) * off, y: p.y, z: p.z - Math.sin(a) * off }, 'dart');
  sim.emit('flick', { id: e.id, x: e.x, y: mid(e), z: e.z });
}

// ── Puffer fish ───────────────────────────────────────────────────────────
/** Comes close, blows itself up, and lets fly with its spines all round. After that it's a limp little thing for a while. */
function updatePuffer(sim, e, dt) {
  const p = sim.player, d = e.def;
  if (e.state === 'swell') {
    face(sim, e, dt, 2);
    e.size = Math.min(1, e.t / d.swell);
    if (e.t < d.swell) return;
    const y = mid(e), turn = sim.rng() * 6.28;
    // A ring of them, tipped towards the bear's own depth.
    const dip = clamp((p.y + CHEST - y) / Math.max(3, flat(e, p)), -0.8, 0.8);
    for (let i = 0; i < d.spines; i++) {
      const a = turn + (i / d.spines) * Math.PI * 2, s = d.boltSpeed;
      sim.bolts.push({ id: sim.nextId++, kind: 'spine', x: e.x + Math.sin(a) * 1.2, y, z: e.z + Math.cos(a) * 1.2, vx: Math.sin(a) * s, vy: dip * s, vz: Math.cos(a) * s, t: 1.1, damage: d.boltDamage, from: e.id });
    }
    sim.emit('spines', { id: e.id, x: e.x, y, z: e.z });
    enter(e, 'tired');
  } else if (e.state === 'tired') {
    e.size = Math.max(-0.4, e.size - dt * 5);
    e.speed = 0.3;
    e.y = approach(e.y, 1.6, 0.6 * dt);
    tip(e, 0.4, dt);
    confine(sim, e);
    if (e.t > d.tired) rest(sim, e, 1, 2.4);
  } else {
    e.size = approach(e.size ?? 0, 0, dt);
    circle(sim, e, 6, dt);
    if (!ready(sim, e) || flat(e, p) > 9) return;
    enter(e, 'swell');
    sim.emit('swell', { id: e.id, x: e.x, y: mid(e), z: e.z });
  }
}

// ── Tin divers ────────────────────────────────────────────────────────────
/** Clockwork. Each harpoon lets the spring down a little; when it's all gone he stops dead until his key winds itself up again. */
function updateTin(sim, e, dt) {
  const p = sim.player, d = e.def;
  e.wound ??= d.winds;
  if (e.state === 'aim') {
    // He follows the bear, then holds still for the last moment before he shoots.
    if (e.t < d.aim - d.fix) face(sim, e, dt, 6);
    else e.speed = 0;
    if (e.t < d.aim) return;
    const a = e.yaw, y = e.y + 1.35, dist = Math.max(3, flat(e, p)), s = d.boltSpeed;
    sim.bolts.push({ id: sim.nextId++, kind: 'harpoon', x: e.x + Math.sin(a) * 1.3, y, z: e.z + Math.cos(a) * 1.3, vx: Math.sin(a) * s, vy: ((p.y + 1.2 - y) / dist) * s, vz: Math.cos(a) * s, t: 0.8, damage: d.boltDamage, from: e.id });
    sim.emit('bolt', { x: e.x, y, z: e.z, id: e.id, kind: 'harpoon' });
    if (--e.wound > 0) return rest(sim, e, 0.9, 2);
    enter(e, 'tired');
    sim.emit('rundown', { id: e.id, x: e.x, y: mid(e), z: e.z });
  } else if (e.state === 'tired') {
    e.speed = 0;
    tip(e, -0.35, dt);
    if (e.t < d.tired) return;
    e.wound = d.winds;
    rest(sim, e, 0.4, 1);
  } else {
    circle(sim, e, 11, dt);
    // Turned towards him all the while: he paddles sideways.
    e.yaw = turnToward(e.yaw, Math.atan2(p.x - e.x, p.z - e.z), 9 * dt);
    if (!ready(sim, e) || flat(e, p) > 24) return;
    enter(e, 'aim');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

// ── Bath bombs ────────────────────────────────────────────────────────────
/** Everyone near takes it: the bear, his enemies, and the next bath bomb along. */
export function goOff(sim, e) {
  if (e.gone) return;
  e.gone = true;
  const p = sim.player, y = mid(e);
  sim.emit('fizzBoom', { id: e.id, x: e.x, y, z: e.z, r: FIZZ.reach, hue: e.id % 4 });
  // With the duck beaten, what he left behind does the bear no harm.
  const over = sim.enemies.some((o) => o.def.boss && o.hp <= 0);
  if (!over && Math.hypot(p.x - e.x, p.y + CHEST - y, p.z - e.z) < FIZZ.reach) sim.hurtPlayer(FIZZ.damage, e);
  for (const o of [...sim.enemies]) {
    const d = Math.hypot(o.x - e.x, mid(o) - y, o.z - e.z) - o.r;
    if (o === e || o.hp <= 0 || d > FIZZ.reach) continue;
    // The next one along catches light, rather than all of them at once.
    if (o.type === 'fizzer') {
      if (o.state !== 'fuse') enter(o, 'fuse');
      o.t = Math.max(o.t, o.def.fuse - 0.16);
    } else {
      const n = Math.hypot(o.x - e.x, o.z - e.z) || 1;
      sim.damage(o, o.def.boss ? FIZZ.boss : FIZZ.others, { kx: ((o.x - e.x) / n) * 9, kz: ((o.z - e.z) / n) * 9 });
    }
  }
  for (const o of [...sim.level.obstacles]) if (o.look !== 'pipe' && Math.hypot(o.x - e.x, o.z - e.z) < o.r + 1.6) sim.damageBlock(o, 90);
}
function updateFizzer(sim, e, dt) {
  const p = sim.player, d = e.def;
  e.speed = 1;
  if (e.state === 'fuse') {
    if (e.t < d.fuse) return;
    // Gone, and nobody's kill: nothing to pick up either.
    e.hp = 0;
    goOff(sim, e);
    sim.emit('death', { id: e.id, kind: e.type, x: e.x, y: e.y, z: e.z, r: e.r, frozen: false });
    return;
  }
  // Spat out by the duck it flies, then drifts.
  if (e.fly) {
    e.fly = Math.max(0, e.fly - dt);
    e.x += e.dx * dt;
    e.z += e.dz * dt;
    confine(sim, e);
    return;
  }
  const slow = e.stun > 0 ? 0.2 : 1, a = Math.sin(sim.time * 1.1 + e.id * 2) * 0.7;
  swimTo(sim, e, p.x + Math.cos(e.id) * a * 3, p.y + CHEST + a, p.z + Math.sin(e.id) * a * 3, d.speed * slow, d.turn, dt);
  e.pitch = 0;
  if (Math.hypot(flat(e, p), p.y + CHEST - mid(e)) > d.near) return;
  enter(e, 'fuse');
  sim.emit('fuse', { id: e.id, x: e.x, y: mid(e), z: e.z });
}

// ── The rubber duck ───────────────────────────────────────────────────────
function updateDuckling(sim, e, dt) {
  const p = sim.player, d = e.def;
  if (e.state === 'windup') {
    face(sim, e, dt, 9);
    if (e.t < d.windup) return;
    launch(e, p, 'dart');
    sim.emit('peep', { id: e.id, x: e.x, y: mid(e), z: e.z });
  } else if (e.state === 'dart') {
    rush(sim, e, d.dart, dt);
    if (e.t > d.dartTime) rest(sim, e, 0.8, 2.2);
  } else {
    circle(sim, e, 7.5, dt);
    if (!ready(sim, e) || flat(e, p) > 13) return;
    enter(e, 'windup');
    sim.emit('windup', { id: e.id, kind: e.type });
  }
}

/** The ways he fights, in turn. Once he's angry he pulls the plug as well. */
const TURNS = ['windup', 'spit', 'squeeze'], ANGRY = ['windup', 'plug', 'spit', 'squeeze'];

/**
 * Admiral Quack. He charges and bounces off the walls like the rubber he is; spits bath bombs, which hurt him as much as
 * anyone; squeezes himself for a squeak that spreads flat at his depth; and, angry, spins until the water drags the bear in.
 */
function updateDuck(sim, e, dt) {
  const p = sim.player, d = e.def, A = sim.encounter?.arena ?? { x: 0, z: e.z, r: 16 }, L = sim.level;
  const angry = e.hp < e.maxHp * 0.5;
  if (angry && !e.summoned) {
    e.summoned = true;
    sim.emit('enrage', { id: e.id, title: 'Who squeezed the duck?', text: 'He calls his ducklings' });
    for (const s of [-1, 0, 1]) sim.spawn({ type: 'duckling', x: A.x + s * 9, z: A.z - 13 + Math.abs(s) * 3 });
  }
  switch (e.state) {
    case 'windup':
      // He backs up, wagging, and then:
      face(sim, e, dt, 5);
      if (e.t < d.windup * (angry ? 0.75 : 1)) return;
      launch(e, p, 'ram');
      e.bounced = 0;
      sim.emit('quack', { id: e.id, x: e.x, y: mid(e), z: e.z });
      break;
    case 'ram': {
      const speed = d.ram * (1 - 0.12 * e.bounced), hx = seaHalf(L, e.z), enc = sim.encounter;
      const lo = (enc?.gateZ ?? A.z - 26) + e.r + 1.05, hi = (enc?.backZ ?? A.z + 26) + 5.95;
      const nx = e.x + e.dx * speed * dt, nz = e.z + e.dz * speed * dt;
      let boing = false;
      if (Math.abs(nx) > hx - 0.05) boing = !!(e.dx = -Math.sign(nx) * Math.abs(e.dx));
      if (nz < lo || nz > hi) boing = !!(e.dz = (nz < lo ? 1 : -1) * Math.abs(e.dz));
      for (const o of [...L.obstacles]) {
        const ox = e.x - o.x, oz = e.z - o.z, n = Math.hypot(ox, oz) || 1;
        if (n > o.r + e.r + 0.35 || e.dx * ox + e.dz * oz >= 0) continue;
        const k = 2 * ((e.dx * ox + e.dz * oz) / (n * n));
        e.dx -= ox * k;
        e.dz -= oz * k;
        boing = true;
        if (o.look !== 'pipe') sim.damageBlock(o, 1e4);
      }
      if (boing) {
        e.bounced++;
        // Off the wall and, more or less, at him again.
        const a = Math.atan2(e.dx, e.dz), to = Math.atan2(p.x - e.x, p.z - e.z), off = clamp(wrapAngle(to - a), -0.7, 0.7) * 0.8, h = Math.hypot(e.dx, e.dz);
        e.dx = Math.sin(a + off) * h;
        e.dz = Math.cos(a + off) * h;
        e.dy = clamp((p.y + CHEST - mid(e)) / 12, -0.35, 0.35);
        e.hit = false;
        e.boing = 1;
        sim.emit('boing', { id: e.id, x: e.x, y: mid(e), z: e.z, n: e.bounced });
      }
      e.boing = Math.max(0, (e.boing ?? 0) - dt * 3);
      e.yaw = turnToward(e.yaw, Math.atan2(e.dx, e.dz), 14 * dt);
      rush(sim, e, speed, dt);
      if (e.bounced > Q.bounces || e.t > Q.bounceTime) {
        enter(e, 'tired');
        e.nap = Q.tired;
        sim.emit('dizzy', { id: e.id, x: e.x, y: mid(e), z: e.z });
      }
      break;
    }
    case 'spit':
      face(sim, e, dt, 5);
      e.spat ??= 0;
      if (e.t > Q.spit + e.spat * Q.spitGap) {
        const a = e.yaw + (e.spat - (Q.bombs - 1) / 2) * 0.55;
        const b = sim.spawn({ type: 'fizzer', x: e.x + Math.sin(a) * 3.2, z: e.z + Math.cos(a) * 3.2 });
        Object.assign(b, { y: mid(e) + 0.6, fly: 0.55, dx: Math.sin(a) * 11, dz: Math.cos(a) * 11 });
        sim.emit('spit', { id: e.id, x: b.x, y: b.y, z: b.z });
        e.spat++;
      }
      if (e.spat < Q.bombs) return;
      e.spat = 0;
      rest(sim, e, Q.rest + 0.6, Q.rest + 1.2);
      break;
    case 'squeeze':
      // Pressed flat, at the bear's depth. It's the letting go that squeaks.
      e.speed = 0;
      e.y = approach(e.y, p.y + CHEST - d.center, 4 * dt);
      tip(e, 0, dt);
      if (e.t < Q.squeeze) return;
      enter(e, 'squeak');
      Object.assign(e, { wave: 0, hit: false });
      sim.emit('squeal', { id: e.id, x: e.x, y: mid(e), z: e.z, r: Q.waveReach, time: Q.waveReach / Q.wave });
      break;
    case 'squeak': {
      e.speed = 0;
      const was = e.wave, D = flat(e, p);
      e.wave += Q.wave * dt;
      if (!e.hit && D < e.wave + 0.6 && D > was - 0.8 && Math.abs(p.y + CHEST - mid(e)) < Q.waveHeight) {
        e.hit = true;
        sim.hurtPlayer(Q.waveDamage, e);
      }
      if (e.wave < Q.waveReach) return;
      // Angry, he squeaks twice.
      e.again = angry && !e.again;
      if (e.again) enter(e, 'squeeze');
      else rest(sim, e, Q.rest, Q.rest + 0.6);
      break;
    }
    case 'plug':
      // To the middle, and down, and then he starts to turn.
      swimTo(sim, e, A.x, 4, A.z - 3, d.speed * 1.6, 5, dt);
      if (Math.hypot(e.x - A.x, e.z - A.z + 3) > 2 && e.t < 3) return;
      enter(e, 'whirl');
      sim.emit('whirl', { id: e.id, x: e.x, y: mid(e), z: e.z, time: Q.spin + Q.whirl });
      break;
    case 'whirl': {
      e.speed = 0;
      const k = Math.min(1, e.t / Q.spin);
      e.yaw = wrapAngle(e.yaw + (3 + k * 11) * dt);
      tip(e, 0, dt);
      const D = flat(e, p) || 1, pull = Q.pull * k * clamp(1.35 - D / 34, 0.4, 1);
      p.x += ((e.x - p.x) / D) * pull * dt + ((e.z - p.z) / D) * pull * 0.5 * dt;
      p.z += ((e.z - p.z) / D) * pull * dt - ((e.x - p.x) / D) * pull * 0.5 * dt;
      p.y = approach(p.y, e.y, k * 1.2 * dt);
      if (k === 1 && D < Q.core) sim.hurtPlayer(d.damage, e);
      if (e.t < Q.spin + Q.whirl) return;
      // He's made himself giddy: the best chance there is.
      enter(e, 'tired');
      e.nap = Q.dizzy;
      sim.emit('dizzy', { id: e.id, x: e.x, y: mid(e), z: e.z });
      break;
    }
    case 'tired':
      e.speed = 0;
      e.boing = 0;
      tip(e, 0.12, dt);
      e.y = approach(e.y, 5.4, 1.2 * dt);
      confine(sim, e);
      if (e.t > (e.nap ?? Q.tired)) rest(sim, e, Q.rest * 0.6, Q.rest);
      break;
    default: {
      // Keep to the far side, where the camera can see him.
      const a = sim.time * 0.5 * e.side;
      swimTo(sim, e, A.x + Math.sin(a) * 9, p.y + Math.sin(sim.time * 1.3) * 1.6, Math.min(A.z - 6 + Math.cos(a * 2) * 5, p.z - 8), d.speed, d.turn, dt);
      if (e.t < e.wait * (angry ? 0.65 : 1) || e.stun > 0) return;
      const turns = angry ? ANGRY : TURNS;
      const next = turns[e.attacks++ % turns.length];
      // Never more bath bombs than there's room for.
      enter(e, next === 'spit' && sim.enemies.filter((o) => o.type === 'fizzer').length > 2 ? 'windup' : next);
      sim.emit(next === 'squeeze' ? 'squeeze' : 'windup', { id: e.id, kind: e.type, x: e.x, y: mid(e), z: e.z });
    }
  }
}

export function updateBath(sim, e, dt) {
  if (e.type !== 'duck' && e.type !== 'fizzer') startled(sim, e, dt);
  else if (e.stun > 0) e.stun -= dt;
  ({ shrimp: updateShrimp, puffer: updatePuffer, tindiver: updateTin, fizzer: updateFizzer, duckling: updateDuckling, duck: updateDuck })[e.type](sim, e, dt);
}
