// The giant lobster on the beach of Big Wave. He scuttles sideways round the bear, always facing him, and has three
// tricks. He lifts one huge claw and brings it down on the spot where the bear stands: step off the mark, and the
// claw is stuck in the sand, which is the time to hit him. He opens both pincers and rushes, to snap them shut on
// him: step aside. And he curls his tail and flips, shooting backwards and throwing a ring of water across the sand:
// jump it. At half health he gets angry: quicker, and he smashes with one claw and then the other.
import { approach, clamp, turnToward } from './math.js';
import { LOBSTER } from './tuning.js';
import { pushOut, surfaceAt } from './world.js';

const enter = (e, state) => {
  e.state = state;
  e.t = 0;
};
const CALM = ['smash', 'snap', 'smash', 'flip'];
const FURY = ['smash', 'flip', 'snap', 'smash', 'snap', 'flip'];

/** Where he may go: on the sand, between the gates. @returns true if he came up against the edge */
function keepIn(sim, e) {
  const enc = sim.encounter, half = sim.level.halfWidth - e.r * 0.6, { x, z } = e;
  e.x = clamp(e.x, -half, half);
  if (enc) e.z = clamp(e.z, enc.gateZ + e.r, enc.backZ - 2);
  return e.x !== x || e.z !== z;
}
const move = (sim, e, yaw, v, dt) => {
  e.x += Math.sin(yaw) * v * dt;
  e.z += Math.cos(yaw) * v * dt;
  e.speed = Math.abs(v);
  pushOut(sim.level, e, e.r);
  return keepIn(sim, e);
};
/** Start lifting a claw: the left (1) or the right (-1). */
const raise = (sim, e, claw, quick = false) => {
  enter(e, 'raise');
  Object.assign(e, { claw, quick, fixed: false });
  sim.emit('windup', { id: e.id, kind: 'lobster' });
};

export function updateLobster(sim, e, dt) {
  const p = sim.player, d = e.def;
  const dist = Math.hypot(p.x - e.x, p.z - e.z), to = Math.atan2(p.x - e.x, p.z - e.z);
  const angry = e.hp < e.maxHp * 0.5, pace = angry ? 0.8 : 1;
  if (angry && !e.summoned) {
    e.summoned = true;
    e.attacks = 0;
    sim.emit('enrage', { id: e.id, title: 'He is boiling mad', text: 'Now he smashes twice' });
  }
  e.claw ??= 1;
  e.y = approach(e.y, surfaceAt(sim.level, e.x, e.z).height, 10 * dt);
  // The ring of water runs on after he's landed.
  if (e.wave !== undefined) {
    e.wave += LOBSTER.wave * dt;
    const off = Math.abs(Math.hypot(p.x - e.wx, p.z - e.wz) - e.wave);
    if (!e.waveHit && off < 1 && p.y - surfaceAt(sim.level, p.x, p.z).height < LOBSTER.waveHeight && sim.hurtPlayer(LOBSTER.waveDamage, { x: e.wx, z: e.wz })) e.waveHit = true;
    if (e.wave > LOBSTER.waveReach) e.wave = undefined;
  }
  e.speed = 0;

  switch (e.state) {
    case 'circle': {
      // Sideways, as they go, face on to him all the while, and in or out to keep his distance.
      e.yaw = turnToward(e.yaw, to, 3 * dt);
      const v = d.speed * Math.min(1, e.t * 2) * (angry ? 1.3 : 1);
      move(sim, e, to, clamp((dist - LOBSTER.ring) / 2, -1, 1) * v, dt);
      if (move(sim, e, to + (Math.PI / 2) * e.side, v, dt)) e.side *= -1;
      if (e.t > LOBSTER.rest * pace) {
        const moves = angry ? FURY : CALM, next = moves[e.attacks++ % moves.length];
        if (next === 'smash') raise(sim, e, -e.claw);
        else {
          enter(e, next === 'snap' ? 'open' : 'coil');
          sim.emit('windup', { id: e.id, kind: 'lobster' });
        }
        e.combo = 0;
        e.hit = false;
      }
      break;
    }
    case 'raise': {
      // Up goes the claw, following him; then it's fixed on a spot, which is marked, and it comes down there.
      const time = LOBSTER.raise * (e.quick ? 0.72 : 1) * pace, fix = time - LOBSTER.warn * pace;
      if (!e.fixed) {
        e.yaw = turnToward(e.yaw, to, 5 * dt);
        if (dist > LOBSTER.arm) move(sim, e, to, LOBSTER.close, dt);
        if (e.t >= fix) {
          e.fixed = true;
          const reach = clamp(dist, e.r + 1, LOBSTER.arm);
          e.sx = e.x + Math.sin(to) * reach;
          e.sz = e.z + Math.cos(to) * reach;
          sim.emit('mark', { x: e.sx, y: surfaceAt(sim.level, e.sx, e.sz).height, z: e.sz, r: LOBSTER.smashRadius, time: time - e.t });
        }
      } else e.yaw = turnToward(e.yaw, Math.atan2(e.sx - e.x, e.sz - e.z), 5 * dt);
      if (e.fixed && e.t >= time) {
        const y = surfaceAt(sim.level, e.sx, e.sz).height;
        sim.emit('slam', { x: e.sx, y, z: e.sz, r: LOBSTER.smashRadius });
        for (const o of [...sim.level.obstacles]) if (Math.hypot(o.x - e.sx, o.z - e.sz) < o.r + LOBSTER.smashRadius) sim.damageBlock(o, 1e4);
        if (Math.hypot(p.x - e.sx, p.z - e.sz) < LOBSTER.smashRadius + p.radius && p.y < y + 1.2) sim.hurtPlayer(d.damage, { x: e.sx, z: e.sz });
        if (angry && !e.combo) {
          e.combo = 1;
          raise(sim, e, -e.claw, true);
        } else {
          enter(e, 'tired');
          sim.emit('stuck', { id: e.id, x: e.sx, y, z: e.sz });
        }
      }
      break;
    }
    case 'open':
      // Backing off with both pincers wide, lining him up.
      e.yaw = turnToward(e.yaw, to, 4 * dt);
      move(sim, e, e.yaw, -1.5, dt);
      if (e.t > LOBSTER.open * pace) {
        enter(e, 'snap');
        sim.emit('rush', { id: e.id, x: e.x, y: e.y, z: e.z });
      }
      break;
    case 'snap': {
      // Dead straight, and shut as soon as he's between them.
      const edge = move(sim, e, e.yaw, LOBSTER.rush, dt);
      const off = Math.abs(Math.atan2(Math.sin(to - e.yaw), Math.cos(to - e.yaw)));
      const got = dist < e.r + LOBSTER.pincer && off < 0.75 && p.y - e.y < 2.2;
      if (got || edge || e.t > LOBSTER.rushTime) {
        enter(e, 'recover');
        sim.emit('snip', { id: e.id, x: e.x, y: e.y, z: e.z, yaw: e.yaw });
        if (got && sim.hurtPlayer(LOBSTER.snapDamage, e)) {
          p.vx += Math.sin(e.yaw) * 12;
          p.vz += Math.cos(e.yaw) * 12;
        }
      }
      break;
    }
    case 'coil':
      e.yaw = turnToward(e.yaw, to, 3 * dt);
      if (e.t > LOBSTER.coil * pace) {
        enter(e, 'flip');
        Object.assign(e, { wave: 0, wx: e.x, wz: e.z, waveHit: false });
        sim.emit('flip', { id: e.id, x: e.x, y: e.y, z: e.z });
        if (dist < e.r + 1.5) sim.hurtPlayer(LOBSTER.waveDamage, e);
      }
      break;
    case 'flip':
      // The tail snaps under him and away he shoots, backwards.
      move(sim, e, e.yaw, -LOBSTER.jet * Math.max(0, 1 - e.t / 0.6), dt);
      if (e.t > 0.8) enter(e, 'recover');
      break;
    case 'recover':
    case 'tired':
      if (e.t > (e.state === 'tired' ? LOBSTER.stuck : LOBSTER.recover) * pace) enter(e, 'circle');
      break;
    default:
      enter(e, 'circle');
  }
}
