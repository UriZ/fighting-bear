import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { level1 } from '../src/levels/level1.js';
import { level2 } from '../src/levels/level2.js';
import { FROST } from '../src/sim/tuning.js';

const run = (sim, seconds, input = {}) => {
  for (let i = 0; i < seconds * 60 && sim.phase === 'playing'; i++) sim.update(STEP, { ...NO_INPUT, ...input });
};
const armed = (...weapons) => {
  const s = new Sim(level1, { weapons });
  s.pickups = [];
  s.placePlayer({ x: 0, z: 0 });
  s.player.invuln = 99;
  return s;
};
const still = (s, type = 'wolf', z = -9) => Object.assign(s.spawn({ type, x: 0, z }), { stun: 99 });

describe('weapons', () => {
  it('walking over the mega blaster picks it up and equips it', () => {
    const s = new Sim(level1);
    s.pickups.push({ weapon: 'mega', x: 0, z: -4 });
    expect(s.weapons).toEqual(['laser']);
    run(s, 2.2, { moveZ: -1 });
    expect(s.weapons).toEqual(['laser', 'mega']);
    expect(s.weapon).toBe('mega');
    expect(s.drainEvents().some((e) => e.type === 'pickup' && e.weapon === 'mega')).toBe(true);
  });
  it('switches by number and by stepping, only among owned weapons', () => {
    const s = armed('laser', 'mega');
    s.update(STEP, { ...NO_INPUT, weapon: 'laser' });
    expect(s.weapon).toBe('laser');
    s.update(STEP, { ...NO_INPUT, weapon: 'freeze' });
    expect(s.weapon).toBe('laser');
    s.update(STEP, { ...NO_INPUT, swap: 1 });
    expect(s.weapon).toBe('mega');
    s.update(STEP, { ...NO_INPUT, swap: 1 });
    expect(s.weapon).toBe('laser');
  });
  it('the mega blaster hits harder than the laser', () => {
    const lost = (w) => {
      const s = armed(w);
      const e = Object.assign(still(s), { hp: 1000 });
      run(s, 1, { fire: true });
      return 1000 - e.hp;
    };
    expect(lost('mega')).toBeGreaterThan(lost('laser') * 1.8);
  });
  it('the freeze ray freezes a wolf, which then thaws', () => {
    const s = armed('freeze');
    const e = Object.assign(s.spawn({ type: 'wolf', x: 0, z: -9 }), { hp: 500 });
    run(s, 1.6, { fire: true });
    expect(e.frozen).toBeGreaterThan(0);
    const { x, z } = e;
    run(s, 1);
    expect([e.x, e.z]).toEqual([x, z]);
    run(s, FROST.hold);
    expect(e.frozen).toBe(0);
  });
  it('frozen enemies break more easily', () => {
    const s = armed('laser');
    const e = Object.assign(still(s), { hp: 500, frozen: 3 });
    s.damage(e, 10);
    expect(e.hp).toBe(500 - 10 * FROST.brittle);
  });
  it('bosses take far longer to freeze', () => {
    const s = new Sim(level2, { weapons: ['freeze'] });
    s.placePlayer({ x: 0, z: -1126 });
    s.player.invuln = 99;
    const e = s.spawn({ type: 'king', x: 0, z: -1142 });
    e.wait = 99;
    run(s, 1, { fire: true, aimZ: -1200 });
    expect(e.frozen).toBe(0);
    run(s, 1.6, { fire: true, aimZ: -1200 });
    expect(e.frozen).toBeGreaterThan(0);
  });
  it('weapons survive a respawn', () => {
    const s = armed('laser', 'mega');
    s.player.invuln = 0;
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.weapons).toEqual(['laser', 'mega']);
  });
});
