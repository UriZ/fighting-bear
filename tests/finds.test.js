import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { botInput } from '../src/sim/bot.js';
import { mount } from '../src/sim/ride.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { FIND } from '../src/sim/tuning.js';
import { isWater } from '../src/sim/world.js';
import { pickTarget } from '../src/touch.js';

const [strait, peak, deep, , cave] = LEVELS;
const name = (o) => o.weapon ?? o.gear;
const run = (s, sec, input = {}) => {
  const ev = [];
  for (let i = 0; i < sec * 60; i++) {
    s.update(STEP, { ...NO_INPUT, aimX: s.player.x, aimZ: s.player.z - 20, ...input });
    ev.push(...s.drainEvents());
  }
  return ev;
};
const calm = (level, at, opts) => {
  const s = new Sim(level, opts);
  s.cleared = 99;
  s.placePlayer(at);
  s.player.invuln = 1e9;
  return s;
};

/** What a level is played on or with, lying ready at the start of it, isn't a find. */
const own = (o) => !!o.board || o.gear === 'skates' || o.weapon === 'stick';

describe('finding things', () => {
  it('nothing can simply be picked up at the start of a level', () => {
    for (const level of LEVELS) {
      const s = new Sim(level);
      for (const o of s.pickups) if (!own(o) && Math.hypot(o.x - level.start.x, o.z - level.start.z) < 30) expect(o.ice, `${level.id} ${name(o)}`).toBe(true);
    }
  });
  it('every level can arm him fully, a bit at a time, the last of it well into the journey', () => {
    // On the rescue it's the cubs who play, and they fight with snowballs.
    for (const level of LEVELS.filter((l) => !l.cubs))
      for (const seed of [1, 2, 3]) {
        const s = new Sim(level, { seed }), at = [], found = [];
        for (let i = 0; i < 60 * 300 && s.phase !== 'won'; i++) {
          s.update(STEP, botInput(s));
          for (const e of s.drainEvents()) if (e.type === 'pickup') (at.push(s.time), !own(e) && found.push(s.time));
          if (s.phase === 'dead') s.respawn();
        }
        expect(s.phase).toBe('won');
        // What lies on the sea bed is for those who dive: the bot doesn't, and gets by without.
        const left = [...s.finds, ...s.pickups];
        expect(left.filter((o) => !o.sunk).map(name), level.id).toEqual([]);
        expect(at).toHaveLength(level.pickups.length - left.length);
        expect(found.filter((t) => t < 8).length).toBeLessThan(2);
        expect(found.at(-1)).toBeGreaterThan(18);
      }
  }, 60000);
  it('ice that holds something stands on firm ground, clear of other ice', () => {
    for (const level of LEVELS) {
      const s = new Sim(level);
      const cases = s.level.obstacles.filter((o) => o.kind === 'case');
      expect(cases).toHaveLength(level.pickups.filter((o) => o.ice).length);
      for (const c of cases) {
        expect(isWater(s.level, c.x, c.z), level.id).toBe(false);
        for (const o of s.level.obstacles) if (o !== c) expect(Math.hypot(o.x - c.x, o.z - c.z)).toBeGreaterThan(o.r + c.r + 1);
      }
    }
  });
  it('are not offered again once he has them', () => {
    for (const level of LEVELS) {
      const s = new Sim(level, { weapons: ['laser', 'mega', 'freeze', 'missile', 'icicle', 'sword', 'grenade', 'stick'], shades: true, belt: true });
      expect([...s.finds, ...s.pickups.filter((o) => !own(o) && o.gear !== 'sub')]).toEqual([]);
      expect(s.level.obstacles.some((o) => o.kind === 'case')).toBe(false);
    }
  });
});

describe('frozen in ice', () => {
  const belt = strait.pickups.find((o) => o.gear === 'belt');
  it('blocks his way until it is smashed, then is his', () => {
    for (const input of [{ fire: true }, { claw: true }, { blast: true }]) {
      const s = calm(strait, { x: belt.x, z: belt.z + 4 });
      const ev = run(s, 2, { moveZ: -1 });
      expect(s.belt).toBe(false);
      expect(ev.filter((e) => e.type === 'hint')).toEqual([{ type: 'hint', how: 'ice' }]);
      expect(run(s, 6, { ...input, moveZ: -1 }).some((e) => e.type === 'iceBreak')).toBe(true);
      expect(s.belt).toBe(true);
    }
  });
  it('gives way to the freeze ray and the icicle gun too, so he is never stuck', () => {
    for (const weapon of ['freeze', 'icicle', 'mega']) {
      const s = calm(strait, { x: belt.x, z: belt.z + 6 }, { weapons: [weapon] });
      run(s, 6, { fire: true, moveZ: -1 });
      expect(s.belt, weapon).toBe(true);
    }
  });
  it('is still there after a fall, and stays broken once broken', () => {
    const s = calm(strait, { x: 0, z: 0 });
    s.cleared = 0;
    s.phase = 'dead';
    s.respawn();
    const c = s.level.obstacles.filter((o) => o.kind === 'case');
    expect(c).toHaveLength(2);
    s.damageBlock(c.find((o) => o.find.gear === 'belt'), 1e4);
    run(s, STEP);
    s.phase = 'dead';
    s.respawn();
    expect(s.level.obstacles.filter((o) => o.kind === 'case')).toHaveLength(1);
    expect(s.pickups.find((o) => o.gear === 'belt').ice).toBe(false);
  });
  it('is what a thumb on Fire shoots at when nobody is near', () => {
    const s = calm(strait, { x: belt.x, z: belt.z + 6 });
    const cases = s.level.obstacles.filter((o) => o.kind === 'case');
    expect(pickTarget([], s.player, 0, cases).find.gear).toBe('belt');
    const wolf = s.spawn({ type: 'wolf', x: 0, z: -40 });
    expect(pickTarget([wolf], s.player, 0, cases)).toBe(wolf);
  });
});

describe('carried by an enemy', () => {
  it('is dropped where he falls, and picked up like anything else', () => {
    const s = calm(strait, { x: 0, z: -30 });
    const wolf = s.spawn({ type: 'wolf', x: 3, z: -40 }), alpha = s.spawn({ type: 'alpha', x: 0, z: -36 });
    expect(wolf.carries).toBeFalsy();
    expect(alpha.carries.weapon).toBe('mega');
    s.damage(alpha, 1e4);
    s.damage(wolf, 1e4);
    expect(s.pickups.find((o) => o.weapon === 'mega')).toMatchObject({ x: 0, z: -36 });
    run(s, 2, { moveZ: -1 });
    expect(s.weapon).toBe('mega');
  });
  it('passes to another if the first gets away, and never to two at once', () => {
    const s = calm(strait, { x: 0, z: -30 });
    const a = s.spawn({ type: 'alpha', x: 0, z: -36 }), b = s.spawn({ type: 'alpha', x: 5, z: -36 });
    expect([a.carries?.weapon, b.carries?.weapon]).toEqual(['mega', undefined]);
    s.enemies = [];
    expect(s.spawn({ type: 'alpha', x: 0, z: -36 }).carries.weapon).toBe('mega');
  });
  it('waits for the right wave', () => {
    const s = new Sim(deep);
    expect(s.spawn({ type: 'diver', x: 0, z: -40 }).carries).toBeFalsy();
    s.wave = 1;
    expect(s.spawn({ type: 'diver', x: 0, z: -40 }).carries.weapon).toBe('freeze');
  });
  it('flies to him when he is riding, since he cannot stop', () => {
    const s = calm(peak, { x: 0, z: -230 });
    s.level.spawns = [];
    mount(s);
    run(s, 1);
    const e = s.spawn({ type: 'penguin', x: s.player.x + 6, z: s.player.z - 8 });
    expect(e.carries.gear).toBe('belt');
    s.damage(e, 1e4);
    run(s, 2);
    expect(s.belt).toBe(true);
  });
});

describe('in the air', () => {
  const rider = (z) => {
    const s = calm(peak, { x: 0, z });
    s.level.spawns = [];
    s.level.obstacles = [];
    mount(s);
    return s;
  };
  const freeze = (s) => s.pickups.find((o) => o.weapon === 'freeze');
  it('cannot be reached from the ground, only off the ramp', () => {
    const s = rider(-100);
    const o = freeze(s);
    expect(o.air).toBe(true);
    Object.assign(s.player, { x: o.x, z: o.z, y: o.y - FIND.airUp });
    s.update(STEP, NO_INPUT);
    expect(s.weapons).not.toContain('freeze');
    Object.assign(s.player, { x: o.x, z: o.z, y: o.y, grounded: false, vy: 0 });
    s.update(STEP, NO_INPUT);
    expect(s.weapons).toContain('freeze');
  });
  it('waits at the next ramp when he misses, and on the ground at the end', () => {
    const s = rider(-100), seen = [];
    for (const z of [-155, -190, -465, -520]) {
      seen.push(Math.round(freeze(s).z));
      Object.assign(s.player, { x: 999, z });
      s.update(STEP, NO_INPUT);
    }
    expect(new Set(seen).size).toBe(4);
    expect(freeze(s).air).toBeUndefined();
    expect(freeze(s).z).toBe(-1124);
  });
});

describe('frozen into the roof', () => {
  it('comes down at a roar, and not before', () => {
    const { x, z } = cave.pickups.find((o) => o.roof);
    const s = calm(cave, { x, z });
    expect(run(s, 1).some((e) => e.type === 'hint' && e.how === 'roof')).toBe(true);
    expect(s.weapons).not.toContain('icicle');
    run(s, STEP, { roar: true });
    expect(s.weapons).not.toContain('icicle');
    run(s, FIND.fall + 0.1);
    expect(s.weapon).toBe('icicle');
  });
});
