import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { level10 } from '../src/levels/level10.js';
import { damageScale } from '../src/sim/enemies.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { LOBSTER } from '../src/sim/tuning.js';
import { LobsterView, SCALE, lobsterGeometry, smash } from '../src/view/lobster.js';

const enc = level10.encounters.at(-1);
/** On the beach with him, nothing else about. `state` puts him straight into an attack. */
const beach = (over = {}, dz = 7) => {
  const s = new Sim(level10, { seed: 1 });
  s.level.obstacles = [];
  s.pickups = [];
  s.placePlayer({ x: 0, z: enc.arena.z + dz });
  s.update(STEP, NO_INPUT);
  s.active = true;
  s.enemies = [];
  const e = s.spawn({ type: 'lobster', x: 0, z: enc.arena.z });
  Object.assign(e, over);
  s.player.invuln = 0;
  s.drainEvents();
  return { s, e };
};
/** Run until `done`, keeping every event. */
const until = (s, done, input = () => NO_INPUT, max = 6) => {
  const ev = [];
  for (let t = 0; t < max && !done(); t += STEP) {
    s.update(STEP, { ...NO_INPUT, ...input() });
    ev.push(...s.drainEvents());
  }
  return ev;
};

describe('the giant lobster', () => {
  it('is the boss of Big Wave', () => {
    expect(enc.waves).toEqual([[{ type: 'lobster', x: 0, z: -1284 }]]);
    const { e } = beach();
    expect(e.def.boss).toBe(true);
    expect(e.aquatic).toBe(false);
  });

  it('scuttles sideways, face on to the bear, and stays on the sand', () => {
    const { s, e } = beach({}, 12);
    let side = 0, all = 0;
    for (let i = 0; i < 60 * 25; i++) {
      const x = e.x, z = e.z, circling = e.state === 'circle' && e.t > 0.5;
      s.player.invuln = 1;
      s.update(STEP, NO_INPUT);
      s.drainEvents();
      if (circling && e.state === 'circle') {
        const dx = e.x - x, dz = e.z - z;
        side += Math.abs(dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw));
        all += Math.hypot(dx, dz);
      }
      expect(Math.abs(e.x)).toBeLessThanOrEqual(level10.halfWidth);
      expect(e.z).toBeGreaterThan(enc.gateZ);
      expect(e.z).toBeLessThan(enc.backZ);
    }
    expect(side / all).toBeGreaterThan(0.75);
  });

  it('smashes a marked spot: standing there hurts, stepping off it leaves his claw stuck and him open', () => {
    const still = beach({ state: 'raise', t: 0, claw: 1, attacks: 1 });
    const ev = until(still.s, () => still.e.state === 'tired');
    const mark = ev.find((x) => x.type === 'mark'), slam = ev.find((x) => x.type === 'slam');
    expect(mark.time).toBeGreaterThan(0.5);
    expect([slam.x, slam.z]).toEqual([mark.x, mark.z]);
    expect(still.s.player.hp).toBeLessThan(100);

    const off = beach({ state: 'raise', t: 0, claw: 1, attacks: 1 });
    until(off.s, () => off.e.state === 'tired', () => (off.e.fixed ? { moveX: 1 } : {}));
    expect(off.s.player.hp).toBe(100);
    expect(damageScale(off.e)).toBe(1.5);
    // The spot is never beyond the end of his arm.
    expect(Math.hypot(off.e.sx - off.e.x, off.e.sz - off.e.z)).toBeLessThanOrEqual(LOBSTER.arm + 1e-6);
  });

  it('rushes and snaps: he is caught if he stands there, missed if he steps aside', () => {
    const still = beach({ state: 'open', t: 0 }, 12);
    until(still.s, () => still.e.state === 'recover');
    expect(still.s.player.hp).toBeLessThan(100);
    const off = beach({ state: 'open', t: 0 }, 12);
    until(off.s, () => off.e.state === 'recover', () => (off.e.state === 'snap' ? { moveX: 1, dash: true } : {}));
    expect(off.s.player.hp).toBe(100);
  });

  it('flips away backwards and throws a ring of water that can be jumped', () => {
    const still = beach({ state: 'coil', t: 0 }, 13);
    const z = still.e.z;
    until(still.s, () => still.e.waveHit || still.e.state === 'circle', undefined, 4);
    expect(still.e.z).toBeLessThan(z - 2);
    expect(still.s.player.hp).toBeLessThan(100);
    const up = beach({ state: 'coil', t: 0 }, 13);
    until(up.s, () => up.e.wave > 14, () => ({ jump: up.e.wave !== undefined && Math.abs(up.s.player.z - up.e.wz) - up.e.wave < 2.2 }), 4);
    expect(up.s.player.hp).toBe(100);
  });

  it('gets angry at half health, once, and then smashes with one claw and the other', () => {
    const { s, e } = beach({}, 8);
    e.hp = e.maxHp * 0.49;
    let slams = 0, rage = 0;
    const claws = [];
    for (let i = 0; i < 60 * 8 && e.state !== 'tired'; i++) {
      s.player.invuln = 1;
      s.update(STEP, NO_INPUT);
      for (const v of s.drainEvents()) {
        if (v.type === 'enrage') rage++;
        if (v.type === 'slam') slams++;
      }
      if (e.state === 'raise' && claws.at(-1) !== e.claw) claws.push(e.claw);
    }
    expect(rage).toBe(1);
    expect(slams).toBe(2);
    expect(claws.length).toBe(2);
  });
});

describe('how he looks', () => {
  const view = new LobsterView(), { e } = beach();
  /** Where a bone is in the world, with him in `state` at time `t`, after settling into it. */
  const pose = (over, bone, frames = 40) => {
    Object.assign(e, over);
    for (let i = 0; i < frames; i++) view.update(e, STEP, i * STEP);
    view.group.updateMatrixWorld(true);
    return view.rig.bones[bone].getWorldPosition(new THREE.Vector3());
  };
  it('is a giant: as long as a bus, standing on the sand', () => {
    const box = new THREE.Box3();
    for (const g of lobsterGeometry().body) { g.computeBoundingBox(); box.union(g.boundingBox); }
    expect((box.max.z - box.min.z) * SCALE).toBeGreaterThan(11);
    lobsterGeometry().hard.computeBoundingBox();
    expect(lobsterGeometry().hard.boundingBox.min.y * SCALE).toBeGreaterThan(-0.05);
    expect(lobsterGeometry().hard.boundingBox.min.y * SCALE).toBeLessThan(0.15);
  });
  it('holds his claw high overhead, then lands it on the mark just as the blow does', () => {
    const y0 = pose({ state: 'circle', t: 1, yaw: 0 }, 'clawL').y;
    const up = pose({ state: 'raise', t: LOBSTER.raise * 0.55, claw: 1, quick: false, fixed: true, sx: e.x, sz: e.z + 8 }, 'clawL', 4);
    expect(up.y).toBeGreaterThan(y0 + 1.2);
    const down = pose({ t: LOBSTER.raise - 0.001 }, 'clawL', 1);
    expect(down.y).toBeLessThan(y0);
    // The tip of the claw, out beyond its wrist, is by the mark.
    const tip = view.rig.bones.clawL.localToWorld(new THREE.Vector3(0, 0, 0.95));
    expect(Math.hypot(tip.x - e.sx, tip.z - e.sz)).toBeLessThan(LOBSTER.smashRadius);
    expect(smash(0, 1)).toBe(0);
    expect(smash(1, 1)).toBeCloseTo(0);
  });
  it('never breaks: every bone stays a number through every move', () => {
    for (const state of ['circle', 'raise', 'tired', 'open', 'snap', 'recover', 'coil', 'flip'])
      for (const t of [0, 0.3, 0.9]) {
        pose({ state, t }, 'body', 3);
        for (const b of Object.values(view.rig.bones)) expect(b.matrixWorld.elements.every(Number.isFinite), `${state} ${b.name}`).toBe(true);
      }
  });
});
