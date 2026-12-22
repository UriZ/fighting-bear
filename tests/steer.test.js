import { describe, expect, it } from 'vitest';
import { FORWARD, MOUSE_HOLD, Steering } from '../src/steer.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { level1 } from '../src/levels/level1.js';

const STILL = { travel: 0, clicked: false, down: false };
const bear = { x: 0, z: 0 };
const behind = { x: -2, z: 9 };
const IDLE = { x: 0, z: 0 };
const turn = (s, seconds, mouse = STILL, walk = IDLE, pointer = behind) => {
  let aim;
  for (let i = 0; i < seconds * 60; i++) aim = s.update(STEP, mouse, walk, bear, pointer);
  return aim;
};
const facingHome = (s) => Math.cos(s.yaw - FORWARD) > 0.999;

describe('facing', () => {
  it('looks forward when the pointer is merely resting behind the bear', () => {
    const s = new Steering();
    const aim = turn(s, 1);
    expect(s.byMouse).toBe(false);
    expect(aim.z).toBeLessThan(-10);
    expect(aim.x).toBeCloseTo(0);
  });
  it.each([['up', 0, -1], ['left', -1, 0], ['right', 1, 0], ['down', 0, 1], ['up and left', -1, -1]])('turns and walks forwards on %s', (_, x, z) => {
    const sim = new Sim(level1);
    sim.placePlayer({ x: 0, z: 0 });
    const s = new Steering();
    for (let i = 0; i < 45; i++) {
      const aim = s.update(STEP, STILL, { x, z }, sim.player, { x: sim.player.x - 2, z: sim.player.z + 9 });
      sim.update(STEP, { ...NO_INPUT, moveX: x, moveZ: z, aimX: aim.x, aimZ: aim.z });
    }
    const p = sim.player, len = Math.hypot(x, z);
    expect((Math.sin(p.yaw) * x + Math.cos(p.yaw) * z) / len).toBeGreaterThan(0.99);
    expect(p.vx * Math.sin(p.yaw) + p.vz * Math.cos(p.yaw)).toBeGreaterThan(7.5);
  });
  it('keeps facing the way he walked when he stops', () => {
    const s = new Steering();
    turn(s, 1, STILL, { x: -1, z: 0 });
    turn(s, 2);
    expect(Math.sin(s.yaw)).toBeLessThan(-0.99);
  });
  it('the mouse still wins while walking', () => {
    const s = new Steering();
    expect(turn(s, 1, { ...STILL, down: true }, { x: -1, z: 0 })).toEqual(behind);
  });
  it('turns with the mouse, then swings back once it rests', () => {
    const s = new Steering();
    expect(turn(s, 0.1, { ...STILL, travel: 12 })).toEqual(behind);
    expect(s.byMouse).toBe(true);
    turn(s, MOUSE_HOLD - 0.2);
    expect(s.byMouse).toBe(true);
    turn(s, 1.2);
    expect(facingHome(s)).toBe(true);
  });
  it('ignores a bumped desk', () => {
    const s = new Steering();
    s.update(STEP, { ...STILL, travel: 6 }, IDLE, bear, behind);
    expect(s.byMouse).toBe(false);
  });
  it('a click aims at once, and holding fire keeps the aim', () => {
    const s = new Steering();
    expect(s.update(STEP, { ...STILL, clicked: true }, IDLE, bear, behind)).toEqual(behind);
    turn(s, 5, { ...STILL, down: true });
    expect(s.byMouse).toBe(true);
  });
});

describe('riding', () => {
  it('rests looking the way he is going, not the way he walked before he got on', () => {
    const s = new Steering();
    // Walked left to the rocket.
    turn(s, 1, STILL, { x: -1, z: 0 });
    expect(Math.sin(s.yaw)).toBeLessThan(-0.99);
    // On board, flying straight on, then veering a little right.
    const rider = { x: 0, z: 0, heading: FORWARD };
    for (let i = 0; i < 60; i++) s.update(STEP, STILL, { x: 0, z: 0, ride: true }, rider, behind);
    expect(Math.cos(s.yaw - FORWARD)).toBeGreaterThan(0.999);
    rider.heading = FORWARD - 0.3;
    let aim;
    for (let i = 0; i < 60; i++) aim = s.update(STEP, STILL, { x: 0, z: 0, ride: true }, rider, behind);
    expect(Math.cos(s.yaw - rider.heading)).toBeGreaterThan(0.999);
    expect(aim.z).toBeLessThan(-10);
  });
});
