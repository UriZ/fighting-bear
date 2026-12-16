import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { level1 } from '../src/levels/level1.js';
import { surfaceAt } from '../src/sim/world.js';
import { CLAW, ENEMY } from '../src/sim/tuning.js';

const run = (sim, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds * 60) && sim.phase === 'playing'; i++) sim.update(STEP, { ...NO_INPUT, ...input });
};
const press = (sim, input = {}) => sim.update(STEP, { ...NO_INPUT, claw: true, ...input });
const wolf = (sim, x, z) => {
  const w = sim.spawn({ type: 'wolf', x: sim.player.x + x, z: sim.player.z + z });
  w.stun = 99;
  return w;
};
const count = (sim, type) => sim.drainEvents().filter((e) => e.type === type).length;

// The bear faces -Z throughout.
describe('claw', () => {
  it('rakes enemies on both sides in front, and none behind or out of reach', () => {
    const s = new Sim(level1);
    const front = [wolf(s, -2.4, -1.6), wolf(s, 2.4, -1.6), wolf(s, 0, -3)];
    const safe = [wolf(s, 0, 3), wolf(s, -2, 2.5), wolf(s, 2, 2.5), wolf(s, 0, -8)];
    press(s);
    run(s, 0.3);
    for (const w of front) expect(w.hp).toBe(ENEMY.wolf.hp - CLAW.damage);
    for (const w of safe) expect(w.hp).toBe(ENEMY.wolf.hp);
  });

  it('lands with the paws, within 0.15 s of the press', () => {
    const s = new Sim(level1);
    const w = wolf(s, 0, -2.5);
    press(s);
    expect(count(s, 'claw')).toBe(1);
    expect(w.hp).toBe(ENEMY.wolf.hp);
    run(s, CLAW.windup - 2 * STEP);
    expect(w.hp).toBe(ENEMY.wolf.hp);
    run(s, 0.15 - CLAW.windup + 2 * STEP);
    expect(w.hp).toBe(ENEMY.wolf.hp - CLAW.damage);
    const strike = s.drainEvents().find((e) => e.type === 'clawStrike');
    expect(strike.hits).toBe(1);
  });

  it('strikes once per swing however long the key is held', () => {
    const s = new Sim(level1);
    run(s, CLAW.cooldown * 2.5, { claw: true });
    const types = s.drainEvents().map((e) => e.type);
    expect(types.filter((t) => t === 'claw')).toHaveLength(3);
    expect(types.filter((t) => t === 'clawStrike')).toHaveLength(3);
  });

  it('works in mid-air and while firing', () => {
    const s = new Sim(level1);
    const w = wolf(s, 2.2, -1.8);
    s.update(STEP, { ...NO_INPUT, jump: true });
    press(s, { fire: true });
    run(s, 0.2, { fire: true });
    expect(s.player.grounded).toBe(false);
    expect(s.player.firing).toBe(true);
    expect(w.hp).toBe(ENEMY.wolf.hp - CLAW.damage);
  });

  it('works while swimming, but not on a submerged shark', () => {
    const s = new Sim(level1);
    s.cleared = 1;
    s.placePlayer({ x: 15, z: -100 });
    run(s, 0.3);
    expect(s.player.swimming).toBe(true);
    const near = s.spawn({ type: 'shark', x: 13, z: -102 });
    const deep = s.spawn({ type: 'shark', x: 17, z: -102 });
    near.y = -0.5;
    deep.y = -3;
    const hp = near.hp;
    s.clawStrike(0, -1);
    expect(near.hp).toBeLessThan(hp);
    expect(deep.hp).toBe(hp);
    s.enemies = [];
    s.drainEvents();
    press(s);
    run(s, 0.2);
    expect(count(s, 'clawStrike')).toBe(1);
    expect(s.player.swimming).toBe(true);
  });

  it('breaks ice blocks', () => {
    const s = new Sim(level1);
    const b = s.level.obstacles[0];
    s.placePlayer({ x: b.x, z: b.z + b.r + 1.5 });
    const swings = Math.ceil(b.maxHp / CLAW.damage);
    press(s);
    run(s, 0.2);
    expect(b.hp).toBe(b.maxHp - CLAW.damage);
    for (let i = 1; i < swings; i++) {
      run(s, CLAW.cooldown);
      press(s);
      run(s, 0.2);
    }
    expect(s.level.obstacles).not.toContain(b);
    expect(count(s, 'iceBreak')).toBe(1);
  });

  it('lunges a short way forward, but never off the ice', () => {
    const s = new Sim(level1);
    const z = s.player.z;
    press(s);
    run(s, 0.5);
    expect(z - s.player.z).toBeGreaterThan(0.6);
    expect(z - s.player.z).toBeLessThan(1.4);
    const f = level1.floes[2];
    s.cleared = 3;
    let edge = f.z;
    while (surfaceAt(s.level, f.x, edge - 0.1).kind !== 'water') edge -= 0.1;
    s.placePlayer({ x: f.x, z: edge });
    for (let i = 0; i < 5; i++) {
      press(s, { aimX: f.x, aimZ: f.z - 100 });
      run(s, CLAW.cooldown, { aimX: f.x, aimZ: f.z - 100 });
    }
    expect(s.player.grounded).toBe(true);
  });

  it('is cancelled by a respawn', () => {
    const s = new Sim(level1);
    press(s);
    s.player.invuln = 0;
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    s.drainEvents();
    run(s, 0.3);
    expect(count(s, 'clawStrike')).toBe(0);
  });
});
