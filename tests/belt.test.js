import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { BELT } from '../src/sim/tuning.js';
import { surfaceAt } from '../src/sim/world.js';

const run = (s, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) s.update(STEP, { ...NO_INPUT, aimX: s.player.x, aimZ: s.player.z - 50, ...input });
};
const press = (s) => run(s, STEP, { belt: true });
const belted = (n = 0, at = { x: 0, z: 0 }) => {
  const s = new Sim(LEVELS[n], { belt: true });
  s.pickups = [];
  s.placePlayer(at);
  s.player.invuln = 999;
  return s;
};

describe('shock belt', () => {
  it('lies on solid ground in every level, apart from other finds, and goes on when found', () => {
    for (const level of LEVELS) {
      const s = new Sim(level);
      press(s);
      expect(s.player.beltCd).toBe(0);
      const o = s.pickups.find((q) => q.gear === 'belt');
      expect(surfaceAt(s.level, o.x, o.z).kind, level.id).toBe('land');
      for (const q of s.pickups) if (q !== o) expect(Math.hypot(q.x - o.x, q.z - o.z)).toBeGreaterThan(3.8);
      s.cleared = level.encounters.filter((e) => e.gateZ > o.z).length; // past any gates before it
      s.placePlayer(o);
      run(s, STEP);
      expect(s.belt).toBe(true);
      expect(new Sim(level, { belt: true }).pickups.some((q) => q.gear === 'belt')).toBe(false);
    }
  });
  it('the wave reaches the near before the far, and spares those out of range', () => {
    const s = belted();
    const [near, far, away] = [-4, -18, -40].map((z) => s.spawn({ type: 'wolf', x: 0, z }));
    press(s);
    run(s, BELT.windup + 0.1);
    expect(near.shock).toBeGreaterThan(0);
    expect(far.shock).toBe(0);
    run(s, 0.6);
    expect(far.shock).toBeGreaterThan(0);
    expect(away.shock).toBe(0);
  });
  it('holds wolves still, then lets them go', () => {
    const s = belted();
    const e = s.spawn({ type: 'wolf', x: 5, z: -8 });
    press(s);
    run(s, 1);
    const { x, z } = e;
    run(s, 2);
    expect([e.x, e.z]).toEqual([x, z]);
    run(s, 3);
    expect(Math.hypot(e.x - x, e.z - z)).toBeGreaterThan(1);
  });
  it('stops an attack: nothing it has stunned can hurt him', () => {
    const s = belted();
    for (const x of [-3, 0, 3]) s.spawn({ type: 'wolf', x, z: -6 });
    run(s, 1.5);
    press(s);
    run(s, 0.6);
    s.player.invuln = 0;
    run(s, 3);
    expect(s.player.hp).toBe(100);
  });
  it('brings sharks to the surface', () => {
    const s = belted(0, { x: 0, z: -62 });
    s.cleared = 1;
    const e = s.spawn({ type: 'shark', x: 14, z: -76 });
    press(s);
    run(s, 1.5);
    expect(surfaceAt(s.level, e.x, e.z).kind).toBe('water');
    expect(e.y).toBeGreaterThan(-0.3);
  });
  it('holds bosses for less time, and leaves nobody in the air', () => {
    const s = belted(0, { x: 0, z: -150 });
    s.cleared = 2;
    const e = s.spawn({ type: 'orca', x: 12, z: -166 });
    let held = 0;
    press(s);
    for (let i = 0; i < 60 * 8; i++) {
      const was = e.shock;
      run(s, STEP);
      if (was > 0 && e.shock < was) {
        held += STEP;
        expect(['leap', 'dive', 'mark', 'slide']).not.toContain(e.state);
      }
    }
    expect(held).toBeCloseTo(BELT.bossStun, 1);
  });
  it('has to recharge, and wipes shots out of the air', () => {
    const s = belted();
    s.bolts.push({ id: 1, x: 3, y: 2, z: -6, vx: 0.1, vy: 0, vz: 0.1, t: 0, damage: 5 });
    press(s);
    run(s, 0.7);
    expect(s.bolts.length).toBe(0);
    press(s);
    run(s, 0.4);
    expect(s.pulse).toBe(null);
    run(s, BELT.cooldown);
    press(s);
    run(s, 0.4);
    expect(s.pulse).not.toBe(null);
  });
  it('stuns penguins from the snowboard', () => {
    const s = new Sim(LEVELS[1], { belt: true });
    s.pickups = s.pickups.filter((o) => o.board);
    s.placePlayer({ x: s.pickups[0].x, z: s.pickups[0].z });
    s.player.invuln = 999;
    run(s, 2);
    const e = s.spawn({ type: 'penguin', x: s.player.x + 4, z: s.player.z - 12 });
    press(s);
    run(s, 0.8);
    expect(e.shock).toBeGreaterThan(0);
  });
});
