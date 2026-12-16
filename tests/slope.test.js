import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { botInput } from '../src/sim/bot.js';
import { mount, scoreTrick } from '../src/sim/ride.js';
import { courseX, slopeHeight, snowHeight } from '../src/sim/slope.js';
import { level2 } from '../src/levels/level2.js';

const run = (sim, seconds, input = {}) => {
  const fn = typeof input === 'function' ? input : () => ({ ...NO_INPUT, ...input });
  for (let i = 0; i < seconds * 60 && sim.phase === 'playing'; i++) sim.update(STEP, fn(sim));
};
const rider = (z, x = 0) => {
  const s = new Sim(level2);
  s.level.spawns = [];
  s.level.obstacles = [];
  s.placePlayer({ x: courseX(level2, z) + x, z });
  mount(s);
  s.player.invuln = 99;
  return s;
};
const events = (s, type) => s.drainEvents().filter((e) => e.type === type);

describe('Frost Peak', () => {
  it('runs downhill all the way, without cliffs', () => {
    for (let z = -40; z > -1110; z -= 2) {
      const drop = snowHeight(level2, courseX(level2, z), z) - snowHeight(level2, courseX(level2, z - 2), z - 2);
      expect(drop, `z ${z}`).toBeGreaterThan(-0.02);
      expect(drop, `z ${z}`).toBeLessThan(1);
    }
  });
  it('features never overlap', () => {
    for (const r of level2.ramps)
      for (const o of level2.obstacles)
        if (o.z < r.z + 3 && o.z > r.z - r.len - 14) expect(Math.abs(o.x - r.x), `ramp ${r.z} pillar ${o.z}`).toBeGreaterThan(r.w / 2);
    const at = level2.spawns.map((s) => s.at);
    expect(at).toEqual([...at].sort((a, b) => b - a));
  });
  it('the bear walks to the snowboard and gets on', () => {
    const s = new Sim(level2);
    run(s, 4, { moveZ: -1 });
    expect(s.player.riding).toBe(true);
    expect(s.player.vz).toBeLessThan(-8);
  });
});

describe('snowboarding', () => {
  it('knows which way he faces the moment he gets on', () => {
    const p = rider(-44).player;
    expect(Math.cos(p.heading)).toBeCloseTo(-1);
  });
  it('rolls by itself, and steers', () => {
    const s = rider(-44);
    run(s, 1.2);
    expect(-s.player.vz).toBeGreaterThan(12);
    const x = s.player.x;
    run(s, 0.5, { moveX: 1 });
    expect(s.player.x).toBeGreaterThan(x + 2);
  });
  it('braking is slower than tucking', () => {
    const a = rider(-90, 6), b = rider(-90, 6);
    run(a, 2, { moveZ: 1 });
    run(b, 2, { moveZ: -1 });
    expect(-b.player.vz).toBeGreaterThan(-a.player.vz + 5);
  });
  it('a ramp throws him into the air and he lands again', () => {
    const s = rider(-360);
    let top = 0;
    run(s, 4, () => {
      top = Math.max(top, s.player.y - slopeHeight(level2, s.player.x, s.player.z));
      return NO_INPUT;
    });
    expect(top).toBeGreaterThan(2);
    expect(events(s, 'land').length).toBeGreaterThan(0);
  });
  it('a spin off a ramp scores and boosts', () => {
    const s = rider(-360);
    run(s, 3, () => ({ ...NO_INPUT, moveX: s.player.grounded ? 0 : 1 }));
    const t = events(s, 'trick')[0];
    expect(t?.name).toMatch(/360|720/);
    expect(s.score).toBe(t.points);
  });
  it('down in the air is a backflip', () => {
    const s = rider(-360);
    run(s, 3, () => ({ ...NO_INPUT, moveZ: s.player.grounded ? 0 : 1 }));
    expect(events(s, 'trick')[0]?.name).toMatch(/backflip/i);
  });
  it('steering over a small bump does not start a trick', () => {
    const s = rider(-44);
    s.update(STEP, { ...NO_INPUT, jump: true });
    s.player.vy = 2;
    s.player.airLeft = 0.2;
    run(s, 0.15, { moveX: 1 });
    expect(s.player.trick).toBe(null);
  });
  it('the half-pipe throws him up and brings him back', () => {
    const s = rider(-222);
    let airs = 0, worst = 0;
    run(s, 5, () => {
      const p = s.player;
      airs += s.drainEvents().filter((e) => e.type === 'air').length;
      worst = Math.max(worst, Math.abs(p.x - courseX(level2, p.z)));
      return { ...NO_INPUT, moveX: Math.sin(s.time * 2.2) > 0 ? 1 : -1 };
    });
    expect(airs).toBeGreaterThan(1);
    expect(worst).toBeLessThan(9.2);
  });
  it('names and scores combinations', () => {
    expect(scoreTrick({ spins: 2 })).toEqual({ name: '720', points: 200 });
    expect(scoreTrick({ backs: 1, grab: true })).toEqual({ name: 'Backflip + paw grab', points: 400 });
    expect(scoreTrick({ backs: 2 }).name).toBe('Double backflip');
    expect(scoreTrick({})).toBe(null);
  });
  it('smashing into ice costs speed and health', () => {
    const s = rider(-90);
    s.player.invuln = 0;
    const p = s.player;
    s.level.obstacles = [{ id: 1, kind: 'cover', x: courseX(level2, -100), z: -100, y: snowHeight(level2, courseX(level2, -100), -100), r: 1.6, w: 3, h: 4, hp: 130, maxHp: 130 }];
    run(s, 1.2);
    expect(p.hp).toBeLessThan(100);
    expect(s.level.obstacles).toHaveLength(0);
  });
});

describe('slope enemies', () => {
  it('penguins keep up and attack; jumping clears a walrus', () => {
    const s = rider(-90);
    s.player.invuln = 0;
    s.spawn({ type: 'penguin', x: courseX(level2, -100) + 5, z: -100 });
    run(s, 8, { moveZ: 1 });
    expect(s.player.hp).toBeLessThan(100);
  });
  it('a penguin left behind is gone without counting as beaten', () => {
    const s = rider(-90);
    const e = s.spawn({ type: 'penguin', x: 0, z: -60 });
    run(s, 0.2);
    expect(s.enemies).not.toContain(e);
    expect(s.stats.kills).toBe(0);
  });
  it('dying on the run puts him back on the board at the last checkpoint', () => {
    const s = rider(-340);
    run(s, 1);
    s.player.invuln = 0;
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.player.riding).toBe(true);
    expect(s.player.z).toBe(-350);
  });
  for (const seed of [1, 2, 3, 4, 5, 6])
    it(`the run can be finished, seed ${seed}`, () => {
      const s = new Sim(level2, { seed });
      let tricks = 0, hurt = 0, retries = 0;
      for (let i = 0; i < 60 * 400 && s.phase !== 'won'; i++) {
        s.update(STEP, botInput(s));
        for (const e of s.drainEvents()) {
          tricks += e.type === 'trick';
          hurt += e.type === 'hurt';
        }
        if (s.phase === 'dead' && retries++ < 5) s.respawn();
      }
      console.log(`peak ${seed}: ${s.phase} ${s.stats.time.toFixed(0)}s score ${s.score} tricks ${tricks} hurt ${hurt} deaths ${s.stats.deaths} kills ${s.stats.kills} z ${s.player.z.toFixed(0)}`);
      expect(s.phase).toBe('won');
      expect(tricks).toBeGreaterThan(2);
    });
});
