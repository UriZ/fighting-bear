import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { level11 } from '../src/levels/level11.js';
import { botInput } from '../src/sim/bot.js';
import { targetable } from '../src/sim/enemies.js';
import { pathX } from '../src/sim/forest.js';
import { Sim, STEP } from '../src/sim/sim.js';
import { fell, hurtCub } from '../src/sim/team.js';
import { TEAM } from '../src/sim/tuning.js';

/** Hands off: standing still, looking ahead. */
const idle = (s) => ({ moveX: 0, moveZ: 0, aimX: s.player.x + Math.sin(s.player.yaw), aimZ: s.player.z + Math.cos(s.player.yaw) });
const run = (s, seconds, input = {}, until = () => false) => {
  const events = [];
  for (let i = 0; i < seconds * 60 && !until(s); i++) {
    s.update(STEP, { ...idle(s), ...(typeof input === 'function' ? input(s) : input) });
    events.push(...s.drainEvents());
  }
  return events;
};
const named = (events, type) => events.filter((e) => e.type === type);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** The forest with the wave of encounter `n` just started, by the bot. */
const upTo = (type, state, seed = 1) => {
  const s = new Sim(level11, { seed });
  run(s, 120, botInput, () => s.enemies.some((e) => e.type === type && (!state || e.state === state)));
  return s;
};

describe('Save Papa!', () => {
  it('is the last level, and can be won, over and over', () => {
    expect(LEVELS[10]).toBe(level11);
    for (const seed of [11, 12, 13, 14]) {
      const s = new Sim(level11, { seed });
      const events = run(s, 240, botInput, () => s.phase !== 'playing');
      expect(s.phase, `seed ${seed}`).toBe('won');
      expect(named(events, 'cleared')).toHaveLength(3);
      expect(s.time).toBeGreaterThan(45);
    }
  }, 20000);
  it('has a clear way through the trees', () => {
    const pines = new Sim(level11).level.obstacles.filter((o) => o.look === 'pine');
    expect(pines.length).toBeGreaterThan(50);
    for (const o of pines) expect(Math.abs(o.x - pathX(o.z))).toBeGreaterThan(2);
  });
});

describe('three cubs', () => {
  it('changes places with the cub you switch to, each with their own health', () => {
    const s = new Sim(level11);
    run(s, 1);
    const m = s.mates.find((o) => o.who === 1);
    m.hp = 41;
    const was = { x: s.player.x, z: s.player.z, hp: s.player.hp }, to = { x: m.x, z: m.z };
    const events = run(s, STEP, { weapon: 'mega' });
    expect(named(events, 'switch')).toHaveLength(1);
    expect(s.cub).toBe(1);
    expect(flat(s.player, to)).toBeLessThan(0.3);
    expect(s.player.hp).toBeLessThan(45);
    const sister = s.mates.find((o) => o.who === 0);
    expect(flat(sister, was)).toBeLessThan(0.3);
    expect(sister.hp).toBe(was.hp);
    expect(s.mates.map((o) => o.who).sort()).toEqual([0, 2]);
  });
  it('goes round all three with one button', () => {
    const s = new Sim(level11), seen = [];
    for (let i = 0; i < 3; i++) (run(s, STEP, { swap: 1 }), run(s, 0.3), seen.push(s.cub));
    expect(seen).toEqual([1, 2, 0]);
  });
  it('the other two keep up', () => {
    const s = new Sim(level11, { seed: 3 });
    run(s, 40, botInput, () => s.player.z < -15);
    for (const m of s.mates) expect(flat(m, s.player)).toBeLessThan(6);
  });
  it('hands over when one is knocked flat, who gets up again later', () => {
    const s = new Sim(level11);
    run(s, 1);
    s.player.invuln = 0;
    s.hurtPlayer(500, { x: s.player.x, z: s.player.z - 1 });
    expect(s.phase).toBe('playing');
    expect(s.cub).not.toBe(0);
    const sister = s.mates.find((o) => o.who === 0);
    expect(sister.down).toBeGreaterThan(0);
    // No waking her early.
    const cub = s.cub;
    run(s, STEP, { weapon: 'laser' });
    expect(s.cub).toBe(cub);
    run(s, TEAM.nap + 0.5);
    expect(sister.down).toBe(0);
    expect(sister.hp).toBeGreaterThan(0);
  });
  it('is only over when all three are down, and then they all start again', () => {
    const s = new Sim(level11);
    run(s, 1);
    for (const m of s.mates) (m.invuln = 0, hurtCub(s, m, 1e4, { x: m.x, z: m.z - 1 }));
    expect(s.mates.every((m) => m.down > 0)).toBe(true);
    s.player.invuln = 0;
    s.hurtPlayer(500, { x: s.player.x, z: s.player.z - 1 });
    expect(s.phase).toBe('dead');
    s.respawn();
    expect(s.phase).toBe('playing');
    expect(s.mates.every((m) => !m.down && m.hp > 0)).toBe(true);
  });
  it('each has a trick of their own', () => {
    for (const [who, check] of [[0, (s) => s.balls.length >= 7], [1, (s) => s.balls.some((b) => b.roll)], [2, (s) => s.player.slide > 0]]) {
      const s = new Sim(level11);
      run(s, 0.5);
      if (who) run(s, STEP, { weapon: ['laser', 'mega', 'freeze'][who] });
      s.player.blastCd = 0;
      run(s, STEP, { blast: true });
      expect(check(s), TEAM.cubs[who].name).toBe(true);
    }
  });
});

describe('the gang', () => {
  it("marmots can't be hit under the snow, only when they pop up", () => {
    const s = upTo('marmot', 'burrow'), e = s.enemies.find((o) => o.state === 'burrow');
    run(s, STEP);
    expect(targetable(e)).toBe(false);
    run(s, 20, {}, () => e.state === 'pop');
    run(s, STEP * 2);
    expect(e.state).toBe('pop');
    expect(targetable(e)).toBe(true);
  });
  it('squirrels sit up in the trees, and come down with the tree', () => {
    const s = upTo('squirrel', 'perch'), e = s.enemies.find((o) => o.state === 'perch');
    const tree = s.level.obstacles.find((o) => o.id === e.tree);
    expect(e.y - s.player.y).toBeGreaterThan(1.5);
    s.damageBlock(tree, 1e4, false, s.player);
    expect(s.level.obstacles).not.toContain(tree);
    const events = run(s, 3, {}, () => e.state === 'recover' || e.hp <= 0);
    expect(named(events, 'squeak').length).toBeGreaterThan(0);
    expect(e.hp <= 0 || e.stun > 0).toBe(true);
  });
  it('a snowball reaches a squirrel in his tree', () => {
    const s = upTo('squirrel', 'perch'), e = s.enemies.find((o) => o.state === 'perch'), hp = e.hp;
    s.mates.forEach((m) => (m.down = 99));
    run(s, 3, () => ({ fire: true, aimX: e.x, aimZ: e.z }), () => e.hp < hp);
    expect(e.hp).toBeLessThan(hp);
  });
  it('a falling tree lands on whoever stands under it', () => {
    const s = upTo('chief', 'circle'), e = s.enemies.find((o) => o.type === 'chief');
    s.mates.forEach((m) => (m.down = 99));
    const hp = e.hp;
    fell(s, { id: -1, x: e.x, z: e.z + 5, h: 12 }, { x: e.x, z: e.z + 8 });
    Object.assign(e, { state: 'tired', t: 0, dizzy: 5 });
    run(s, TEAM.timber.time + 0.1);
    expect(hp - e.hp).toBeGreaterThanOrEqual(TEAM.timber.damage);
  });
  it('the king knocks himself silly on a tree', () => {
    const s = upTo('chief', 'circle'), e = s.enemies.find((o) => o.type === 'chief');
    const tree = s.level.obstacles.filter((o) => o.look === 'pine').sort((a, b) => flat(a, e) - flat(b, e))[0];
    Object.assign(e, { state: 'roll', t: 0, hit: true, x: tree.x, z: tree.z + 3.5, yaw: Math.PI });
    const events = run(s, 1, {}, () => e.state === 'tired');
    expect(e.state).toBe('tired');
    expect(e.dizzy).toBeGreaterThan(2);
    expect(named(events, 'fell').length).toBeGreaterThan(0);
  });
});

it("the cage only gives way once the king is beaten, and it isn't won before that", () => {
  const s = upTo('chief', 'circle'), cage = s.level.obstacles.find((o) => o.look === 'cage'), hp = cage.hp;
  s.damageBlock(cage, 1e4, false);
  expect(cage.hp).toBe(hp);
  run(s, 120, botInput, () => !s.encounter);
  expect(s.encounter).toBeFalsy();
  Object.assign(s.player, { x: level11.home.x, z: level11.home.z + 3 });
  s.mates.forEach((m) => (m.down = 99));
  run(s, 1);
  expect(s.phase).toBe('playing');
  s.damageBlock(cage, 1e4, false);
  run(s, 3, {}, () => s.phase === 'won');
  expect(s.phase).toBe('won');
});
