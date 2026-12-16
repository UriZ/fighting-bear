import { describe, expect, it } from 'vitest';
import { level1 } from '../src/levels/level1.js';
import { level5 } from '../src/levels/level5.js';
import { botInput } from '../src/sim/bot.js';
import { caveHalf, caveRoof } from '../src/sim/cave.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { ENEMY, HANG, SABRE, WEAPONS } from '../src/sim/tuning.js';
import { surfaceAt } from '../src/sim/world.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec; t += STEP) {
    s.update(STEP, { ...NO_INPUT, aimX: s.player.x, aimZ: s.player.z - 10, ...(typeof input === 'function' ? input(s) : input) });
    ev.push(...s.drainEvents());
  }
  return ev;
};
/** Alone with one animal in the first hall. */
const duel = (type, gap = 8, opts = {}) => {
  const s = new Sim(level5, opts);
  s.level.obstacles = [];
  s.placePlayer({ x: 0, z: -34 });
  s.player.invuln = 0;
  s.active = true;
  const e = s.spawn({ type, x: 0, z: -34 - gap });
  s.drainEvents();
  return { s, e };
};

describe('the cave', () => {
  it('opens out into halls with a higher roof', () => {
    expect(caveHalf(level5, -168)).toBeGreaterThan(caveHalf(level5, -130) + 5);
    expect(caveRoof(level5, -168)).toBeGreaterThan(caveRoof(level5, -70) + 5);
  });
  it('keeps him between the walls', () => {
    const s = new Sim(level5);
    run(s, 4, { moveX: 1 });
    expect(Math.abs(s.player.x)).toBeLessThanOrEqual(caveHalf(level5, s.player.z) + 0.01);
    expect(s.player.grounded).toBe(true);
  });
  it('has a floor that never cracks under him', () => {
    const s = new Sim(level5);
    run(s, 6, (o) => ({ jump: o.player.grounded }));
    expect(s.level.holes).toHaveLength(0);
  });
});

describe('seals', () => {
  it('toboggan into him', () => {
    const { s } = duel('seal');
    const ev = run(s, 5);
    expect(ev.some((e) => e.type === 'lunge')).toBe(true);
    expect(s.player.hp).toBeLessThan(100);
  });
  it('bounce off the walls', () => {
    const { s, e } = duel('seal', 4);
    s.player.invuln = 1e9;
    Object.assign(e, { state: 'slide', t: 0, x: caveHalf(s.level, e.z) - 2, yaw: 1.3 });
    run(s, 0.4);
    expect(Math.sin(e.yaw)).toBeLessThan(0);
  });
  it('knock themselves silly on solid ice', () => {
    const { s, e } = duel('seal', 8);
    s.level.obstacles = [{ id: 1, kind: 'cover', x: 0, z: -38, r: 1.5, w: 3, h: 3, hp: 1e3, maxHp: 1e3, y: 0 }];
    Object.assign(e, { state: 'slide', t: 0, yaw: 0 });
    run(s, 0.4);
    expect(e.state).toBe('recover');
    expect(e.hp).toBeLessThan(e.maxHp);
  });
  it('with red noses keep away and spit', () => {
    const { s } = duel('hooded', 11);
    const ev = run(s, 5);
    expect(ev.filter((e) => e.type === 'throw').length).toBeGreaterThanOrEqual(ENEMY.hooded.shots);
  });
  it('as big as the bull bring the roof down, and a jump clears the shock', () => {
    const { s, e } = duel('bull', 3);
    Object.assign(e, { state: 'rear', t: ENEMY.bull.windup - 0.25 });
    const ev = run(s, 0.4, { jump: true });
    expect(ev.some((o) => o.type === 'slam')).toBe(true);
    expect(s.falling.length).toBeGreaterThan(0);
    expect(s.player.hp).toBe(100);
  });
});

describe('the icicle gun', () => {
  const armed = { weapons: ['laser', 'icicle'] };
  it('is found after the first hall', () => {
    const s = new Sim(level5);
    s.cleared = 1;
    s.placePlayer({ x: 0, z: -68 });
    run(s, 1, { moveZ: -1, roar: true });
    expect(s.weapons).toContain('icicle');
    expect(s.weapon).toBe('icicle');
  });
  it('fires spikes that take time to arrive', () => {
    const { s, e } = duel('bull', 14, armed);
    s.weapon = 'icicle';
    e.shock = 99;
    run(s, 0.1, { fire: true });
    expect(s.spikes.length).toBeGreaterThan(0);
    expect(e.hp).toBe(e.maxHp);
    run(s, 0.5);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(s.spikes).toHaveLength(0);
  });
  it('bursts once enough have stuck, hurting those nearby', () => {
    const { s, e } = duel('bull', 8, armed);
    s.weapon = 'icicle';
    const pal = s.spawn({ type: 'seal', x: 3, z: -42.5 });
    e.shock = pal.shock = 99;
    const ev = run(s, 1.2, { fire: true });
    expect(ev.some((o) => o.type === 'spikeBurst')).toBe(true);
    expect(pal.hp).toBeLessThanOrEqual(pal.maxHp - WEAPONS.icicle.burstDamage);
  });
  it('sticks in ice, and chips it', () => {
    const { s } = duel('seal', 25, armed);
    s.enemies.length = 0;
    s.active = false;
    s.weapon = 'icicle';
    const b = { id: 9, kind: 'cover', x: 0, z: -40, r: 1.5, w: 3, h: 3, hp: 1e3, maxHp: 1e3, y: 0 };
    s.level.obstacles = [b];
    s.cleared = 3;
    run(s, 0.6, { fire: true });
    expect(b.hp).toBeLessThan(1e3);
  });
  it('works in other levels too, and from his back on the board', () => {
    const s = new Sim(level1, armed);
    s.weapon = 'icicle';
    const ev = run(s, 2, { fire: true });
    expect(ev.filter((e) => e.type === 'spike').length).toBeGreaterThan(8);
  });
});

describe('hanging icicles', () => {
  it('fall on enemies when he roars, then grow back', () => {
    const { s, e } = duel('seal', 6);
    s.level.icicles = [{ id: 1, x: 0, z: -40, size: 1, fall: 0, gone: 0 }];
    e.shock = 99;
    const ev = run(s, 1, { roar: true });
    expect(ev.some((o) => o.type === 'iceFall')).toBe(true);
    expect(s.level.icicles[0].gone).toBeGreaterThan(0);
    expect(e.hp).toBeLessThanOrEqual(e.maxHp - HANG.damage);
    s.enemies.length = 0;
    s.active = false;
    run(s, HANG.regrow + 0.5);
    expect(s.level.icicles[0].gone).toBe(0);
  });
});

describe('the sabre-tooth', () => {
  const boss = () => {
    const s = new Sim(level5);
    s.cleared = 2;
    s.placePlayer({ x: 0, z: -150 });
    run(s, STEP * 2);
    s.level.obstacles = [];
    return { s, e: s.enemies.find((o) => o.type === 'sabre') };
  };
  it('uses everything he has', () => {
    const { s, e } = boss();
    s.player.invuln = 1e9;
    const seen = new Set();
    for (let t = 0; t < 60; t += STEP) {
      if (t > 28) e.hp = Math.min(e.hp, e.maxHp * 0.4);
      run(s, STEP / 2);
      seen.add(e.state);
    }
    for (const k of ['circle', 'windup', 'leap', 'climb', 'perch', 'drop', 'tired', 'roar', 'ghost']) expect(seen).toContain(k);
    expect(Math.abs(e.x)).toBeLessThan(caveHalf(s.level, e.z) + 1);
  });
  it('a pounce hits someone who stands still, not someone who moves', () => {
    for (const [moveX, hurt] of [[0, true], [1, false]]) {
      const { s, e } = boss();
      s.player.invuln = 0;
      s.player.z = -160;
      Object.assign(e, { x: 0, z: -170, state: 'windup', t: 0, y: 0.6 });
      // Turns back just as he leaves the ground.
      run(s, 1.6, (o) => ({ moveX: e.state === 'leap' ? moveX : 0, dash: moveX > 0 && e.state === 'leap' }));
      expect(s.player.hp < 100).toBe(hurt);
    }
  });
  it('gets his teeth stuck after a drop from the wall, and then takes more damage', () => {
    const { s, e } = boss();
    s.player.invuln = 1e9;
    Object.assign(e, { state: 'perch', t: 0, x: 20, z: -168, y: SABRE.ledge });
    const ev = run(s, SABRE.perch + SABRE.dropTime + 0.2);
    expect(ev.some((o) => o.type === 'stuck')).toBe(true);
    expect(e.state).toBe('tired');
    const hp = e.hp;
    s.damage(e, 100);
    expect(hp - e.hp).toBeCloseTo(150);
  });
  it('only ever climbs a wall the bear can see', () => {
    const { s, e } = boss();
    s.player.invuln = 1e9;
    s.player.z = -172;
    for (let i = 0; i < 60 * 40; i++) {
      run(s, STEP / 2);
      if (e.state === 'climb') expect(e.ez).toBeLessThan(s.player.z);
    }
  });
  it('swipes at anyone who comes close', () => {
    const { s, e } = boss();
    s.player.invuln = 0;
    Object.assign(s.player, { x: 0, z: -166 });
    Object.assign(e, { x: 0, z: -169, state: 'circle', t: 0.6 });
    const ev = run(s, 0.8);
    expect(ev.some((o) => o.type === 'swipe')).toBe(true);
    expect(s.player.hp).toBeLessThan(100);
  });
  it('stands on the floor again after a shock or a freeze on the wall', () => {
    const { s, e } = boss();
    s.player.invuln = 1e9;
    Object.assign(e, { state: 'perch', t: 0, x: 20, z: -168, y: SABRE.ledge, shock: 3 });
    run(s, 8);
    if (['circle', 'windup', 'tired'].includes(e.state)) expect(Math.abs(e.y - surfaceAt(s.level, e.x, e.z).height)).toBeLessThan(0.5);
  });
});

describe('the whole level', () => {
  for (const seed of [1, 2, 3, 4, 5])
    it(`can be finished, seed ${seed}`, () => {
      const s = new Sim(level5, { seed });
      for (let i = 0; i < 60 * 300 && s.phase !== 'won'; i++) {
        s.update(STEP, botInput(s));
        s.drainEvents();
        expect(Number.isFinite(s.player.x + s.player.y + s.player.z)).toBe(true);
        if (s.phase === 'dead') s.respawn();
      }
      expect(s.phase).toBe('won');
      expect(s.stats.deaths).toBeLessThan(4);
    });
});
