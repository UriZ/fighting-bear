import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { mount } from '../src/sim/ride.js';
import { CARVE, RIDE } from '../src/sim/tuning.js';
import { courseX } from '../src/sim/slope.js';
import { laneHalf } from '../src/sim/sea.js';
import { level2 } from '../src/levels/level2.js';

/** On a clear stretch of the mountain, with nothing in the way, already up to speed. */
const rider = (z = -60, x = 0) => {
  const s = new Sim({ ...level2, ramps: [], pipes: [], obstacles: [], spawns: [], encounters: [], pickups: [] });
  s.placePlayer({ x: courseX(level2, z) + x, z });
  mount(s);
  s.player.invuln = 999;
  s.seen = [];
  return s;
};
const run = (s, sec, input = {}) => {
  for (let i = 0; i < Math.round(sec / STEP); i++) {
    s.update(STEP, { ...NO_INPUT, ...input });
    s.seen.push(...s.drainEvents());
  }
  return s;
};
const speed = (s) => Math.hypot(s.player.vx, s.player.vz);
const carves = (s) => s.seen.filter((e) => e.type === 'carve');

describe('carving', () => {
  it('has three speeds he can feel: a tuck, a cruise, and nearly stopped', () => {
    const tuck = speed(run(rider(), 3, { moveZ: -1 })), cruise = speed(run(rider(), 3)), slow = speed(run(run(rider(), 2), 1.5, { moveZ: 1 }));
    expect(tuck).toBeGreaterThan(cruise + 5);
    expect(cruise).toBeGreaterThan(RIDE.cruise - 2);
    expect(slow).toBeLessThan(5);
  });
  it('pulls up from a full tuck in about a second and a half, and gets going again', () => {
    const s = run(run(rider(), 3, { moveZ: -1 }), 1.5, { moveZ: 1 });
    expect(speed(s)).toBeLessThan(6);
    expect(s.player.skid).toBeGreaterThan(0);
    expect(speed(run(s, 2.5))).toBeGreaterThan(RIDE.cruise - 4);
  });
  it('turns in an arc, not a slide: the angle builds, and he goes where the board points', () => {
    const s = run(rider(), 2), at = [];
    for (let i = 0; i < 4; i++) at.push(Math.abs(Math.atan2(run(s, 0.1, { moveX: 1 }).player.vx, -s.player.vz)));
    for (let i = 1; i < 4; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
    expect(at[0]).toBeLessThan(CARVE.angle * 0.6);
    expect(at[3]).toBeGreaterThan(0.45);
  });
  it('turning costs speed, and a tuck turns wider than a cruise', () => {
    const straight = -run(rider(-60, -8), 2.7).player.vz, turn = run(run(rider(-60, -8), 2), 0.7, { moveX: 1 }), tucked = run(run(rider(-60, -8), 2, { moveZ: -1 }), 0.7, { moveX: 1, moveZ: -1 });
    expect(-turn.player.vz).toBeLessThan(straight - 2);
    const angle = (s) => Math.atan2(s.player.vx, -s.player.vz);
    expect(angle(tucked)).toBeLessThan(angle(turn) - 0.1);
  });
  it('a hard turn springs him out of it; a flick of the board is worth nothing', () => {
    const s = run(run(rider(-60, -6), 2), 0.7, { moveX: 1 }), before = speed(s);
    let best = 0;
    for (let i = 0; i < 12; i++) best = Math.max(best, speed(run(s, STEP)));
    expect(carves(s)).toHaveLength(1);
    expect(best).toBeGreaterThan(before + 1.5);
    const flick = run(run(run(rider(), 2), 0.15, { moveX: 1 }), 0.5);
    expect(carves(flick)).toHaveLength(0);
  });
  it('one turn after another links up and scores, and stopping between breaks the chain', () => {
    const s = run(rider(), 1.5), score = s.score;
    for (let i = 0; i < 6; i++) run(s, 0.65, { moveX: i % 2 ? 1 : -1 });
    expect(Math.max(...carves(s).map((e) => e.links))).toBeGreaterThanOrEqual(4);
    expect(s.score).toBeGreaterThan(score);
    run(s, CARVE.linkTime + 0.5);
    s.seen = [];
    run(run(s, 0.8, { moveX: 1 }), 0.2);
    for (const e of carves(s)) expect(e.links).toBe(1);
  });
  it('never carves off the piste, or beyond its top speed, whatever he holds', () => {
    for (const input of [{ moveX: 1 }, { moveX: -1, moveZ: -1 }, { moveX: 1, moveZ: 1 }]) {
      const s = rider();
      for (let i = 0; i < 8; i++) {
        run(s, 0.5, input);
        expect(Math.abs(s.player.x - courseX(s.level, s.player.z))).toBeLessThanOrEqual(laneHalf(s.level, s.player.z) + 0.3);
        expect(speed(s)).toBeLessThan(CARVE.top + 6);
        expect(-s.player.vz).toBeGreaterThan(CARVE.slowest - 0.01);
      }
    }
  });
});
