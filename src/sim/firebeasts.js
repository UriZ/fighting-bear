// The woolly mammoth. Slow until he isn't: he walks round the bear, then either scrapes the ice and charges,
// rears up and stamps a shock wave across the plain (jump it), or swings his tusks if the bear gets close.
// A charge that ends against the edge of the arena leaves him dazed: that is the moment to hit him.
import { approach, clamp, turnToward } from './math.js';
import { MAMMOTH } from './tuning.js';
import { pushOut, surfaceAt } from './world.js';
import { lavaAt, openCrack } from './lava.js';

const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const distTo = (e, p) => Math.hypot(p.x - e.x, p.z - e.z);
const yawTo = (e, p) => Math.atan2(p.x - e.x, p.z - e.z);
const CYCLE = ['charge', 'stomp', 'charge', 'stomp'];
const FURY = ['charge', 'charge', 'stomp', 'charge', 'stomp'];

/** Where he may go: inside the arena and between the gates. @returns true if he ran into its edge */
function keepIn(sim, e) {
  const enc = sim.encounter, L = sim.level;
  let hit = false;
  const half = L.halfWidth - e.r * 0.6;
  if (Math.abs(e.x) > half) {
    e.x = Math.sign(e.x) * half;
    hit = true;
  }
  if (enc && (e.z < enc.gateZ + e.r || e.z > enc.backZ - 2)) {
    e.z = clamp(e.z, enc.gateZ + e.r, enc.backZ - 2);
    hit = true;
  }
  return hit;
}

export function updateMammoth(sim, e, dt) {
  const p = sim.player, d = e.def;
  const dist = distTo(e, p), to = yawTo(e, p), angry = e.hp < e.maxHp * 0.5, pace = angry ? 0.8 : 1;
  if (angry && !e.summoned) {
    e.summoned = true;
    e.attacks = 0;
    sim.emit('enrage', { id: e.id, title: 'He is furious', text: 'Jump the shock waves' });
    const a = sim.encounter?.arena ?? e;
    for (const s of [-1, 1]) sim.spawn({ type: 'wolf', skin: e.minions, x: a.x + s * 12, z: a.z - 12 });
  }
  e.y = approach(e.y, surfaceAt(sim.level, e.x, e.z).height, 10 * dt);
  // The shock wave runs on after he's done stamping.
  if (e.wave !== undefined) {
    e.wave += MAMMOTH.wave * dt;
    const D = Math.hypot(p.x - e.wx, p.z - e.wz);
    if (!e.waveHit && Math.abs(D - e.wave) < 1 && p.y - surfaceAt(sim.level, p.x, p.z).height < MAMMOTH.waveHeight && sim.hurtPlayer(MAMMOTH.waveDamage, { x: e.wx, z: e.wz })) e.waveHit = true;
    if (e.wave > MAMMOTH.waveReach) e.wave = undefined;
  }

  switch (e.state) {
    case 'circle': {
      // A slow, heavy walk round him, keeping his distance.
      const b = Math.atan2(e.x - p.x, e.z - p.z) + e.side * 0.35;
      const gx = p.x + Math.sin(b) * MAMMOTH.ring, gz = p.z + Math.cos(b) * MAMMOTH.ring;
      const go = Math.atan2(gx - e.x, gz - e.z), far = Math.hypot(gx - e.x, gz - e.z);
      const v = d.speed * Math.min(1, far / 3) * Math.min(1, e.t * 1.5);
      e.yaw = turnToward(e.yaw, dist < MAMMOTH.ring + 3 ? to : go, 2.2 * dt);
      e.x += Math.sin(go) * v * dt;
      e.z += Math.cos(go) * v * dt;
      e.speed = v;
      pushOut(sim.level, e, e.r);
      if (keepIn(sim, e)) e.side *= -1;
      if (dist < MAMMOTH.tuskReach && e.t > 0.5) {
        enter(e, 'tusk');
        e.hit = false;
        sim.emit('windup', { id: e.id, kind: 'mammoth', quick: true });
      } else if (e.t > MAMMOTH.rest * pace) {
        const next = (angry ? FURY : CYCLE)[e.attacks++ % (angry ? FURY : CYCLE).length];
        enter(e, next === 'charge' ? 'scrape' : 'rear');
        sim.emit(next === 'charge' ? 'windup' : 'trumpet', { id: e.id, kind: 'mammoth', x: e.x, y: e.y, z: e.z });
      }
      break;
    }
    case 'scrape':
      // Head down, a foot scraping the ice, turning to follow him right up to the last moment.
      e.speed = 0;
      e.yaw = turnToward(e.yaw, to, 3.5 * dt);
      if (e.t > MAMMOTH.scrape * pace) {
        enter(e, 'charge');
        e.hit = false;
        sim.emit('rush', { id: e.id, x: e.x, y: e.y, z: e.z });
      }
      break;
    case 'charge': {
      // Dead straight once he's going: step aside or dash.
      const v = MAMMOTH.charge * Math.min(1, 0.4 + e.t * 2.5);
      e.speed = v;
      e.x += Math.sin(e.yaw) * v * dt;
      e.z += Math.cos(e.yaw) * v * dt;
      // Blocks of ice go flying.
      for (const o of [...sim.level.obstacles]) if (o.kind !== 'berg' && Math.hypot(o.x - e.x, o.z - e.z) < o.r + e.r) sim.damageBlock(o, 1e4);
      if (!e.hit && dist < e.r + 1.1) {
        e.hit = true;
        sim.hurtPlayer(MAMMOTH.chargeDamage, e);
        const p2 = sim.player;
        p2.vx += Math.sin(e.yaw) * 14;
        p2.vz += Math.cos(e.yaw) * 14;
      }
      if (keepIn(sim, e)) {
        // Head first into the edge: he's seeing stars.
        enter(e, 'tired');
        sim.emit('slam', { x: e.x + Math.sin(e.yaw) * e.r, y: e.y, z: e.z + Math.cos(e.yaw) * e.r, r: 3 });
        sim.emit('stuck', { id: e.id, x: e.x, y: e.y, z: e.z });
      } else if (e.t > MAMMOTH.rush) enter(e, 'recover');
      break;
    }
    case 'rear':
      // Up on his back legs, trumpeting.
      e.speed = 0;
      e.yaw = turnToward(e.yaw, to, 2 * dt);
      if (e.t > MAMMOTH.rear * pace) {
        enter(e, 'stomp');
        Object.assign(e, { wave: 0, wx: e.x + Math.sin(e.yaw) * e.r, wz: e.z + Math.cos(e.yaw) * e.r, waveHit: false });
        sim.emit('stomp', { id: e.id, x: e.wx, y: e.y, z: e.wz, r: MAMMOTH.waveReach });
        if (dist < e.r + 2.5) sim.hurtPlayer(d.damage, e);
        // The ice splits and the lava comes up through it, between him and the bear.
        const n = MAMMOTH.cracks + (angry ? 2 : 0);
        for (let i = 0; i < n; i++) {
          const k = (i + 1) / (n + 1), side = (sim.rng() - 0.5) * 7;
          const x = clamp(e.wx + (p.x - e.wx) * k * 1.1 + Math.cos(to) * side, -sim.level.halfWidth + 2, sim.level.halfWidth - 2);
          const z = e.wz + (p.z - e.wz) * k * 1.1 - Math.sin(to) * side;
          if (!lavaAt(sim.level, x, z, 1)) openCrack(sim, x, z);
        }
      }
      break;
    case 'tusk':
      e.speed = 0;
      if (e.t < MAMMOTH.tusk * 0.7) e.yaw = turnToward(e.yaw, to, 4 * dt);
      if (!e.hit && e.t > MAMMOTH.tusk) {
        e.hit = true;
        sim.emit('swipe', { id: e.id, x: e.x, y: e.y, z: e.z, yaw: e.yaw });
        const off = Math.abs(Math.atan2(Math.sin(to - e.yaw), Math.cos(to - e.yaw)));
        if (dist < MAMMOTH.tuskReach + 0.4 && off < 1.3) sim.hurtPlayer(MAMMOTH.tuskDamage, e);
      }
      if (e.t > MAMMOTH.tusk + 0.6) enter(e, 'circle');
      break;
    case 'stomp':
    case 'recover':
    case 'tired':
      e.speed = 0;
      if (e.t > (e.state === 'tired' ? MAMMOTH.stuck : MAMMOTH.recover) * pace) enter(e, 'circle');
      break;
    default:
      enter(e, 'circle');
  }
}
