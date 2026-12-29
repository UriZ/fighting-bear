import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { level13 } from '../src/levels/level13.js';
import { mount } from '../src/sim/ride.js';
import { Sim } from '../src/sim/sim.js';
import { RIDE } from '../src/sim/tuning.js';
import { RANGE, readings } from '../src/view/dash.js';
import { MoonDust, caked, kicked } from '../src/view/moondust.js';
import { moonSky } from '../src/view/moonworld.js';

const riding = () => {
  const s = new Sim(level13);
  s.pickups = [];
  s.cleared = 1;
  s.placePlayer({ x: 0, z: -1010 });
  mount(s);
  s.enemies = [];
  Object.assign(s.player, { heading: Math.PI, vx: 0, vz: -20, y: 5, dashCd: 0 });
  return s;
};
const foe = (x, z, more = {}) => ({ x, z, hp: 1, def: {}, ...more });

describe('the instruments', () => {
  it('tell the truth: speed, height, rocket and air', () => {
    const s = riding(), r = readings(s, 2);
    expect(r.speed).toBe(72);
    expect(r.height).toBe(3);
    expect(r.rocket).toBe(1);
    expect(r.air).toBe(1);
    s.player.dashCd = RIDE.dashCooldown;
    s.player.hp = 50;
    expect(readings(s, 9).rocket).toBe(0);
    expect(readings(s, 9).height).toBe(0);
    expect(readings(s, 9).air).toBeCloseTo(0.5);
  });
  it('the radar puts what is ahead at the top and what is on his right on the right, whichever way he faces', () => {
    const s = riding(), p = s.player;
    s.enemies = [foe(p.x, p.z - 30), foe(p.x + 30, p.z), foe(p.x, p.z, { hp: 0 })];
    let [a, b, ...rest] = readings(s, 0).blips;
    expect(rest).toHaveLength(0);
    expect(a.x).toBeCloseTo(0);
    expect(a.y).toBeCloseTo(30 / RANGE);
    expect(b.x).toBeCloseTo(30 / RANGE);
    expect(b.y).toBeCloseTo(0);
    // Turned to the right, the first is now on his left.
    p.heading = Math.PI / 2;
    [a, b] = readings(s, 0).blips;
    expect(a.x).toBeCloseTo(-30 / RANGE);
    expect(b.y).toBeCloseTo(30 / RANGE);
  });
  it('whatever is out of range sits on the rim, and the home needle points home', () => {
    const s = riding(), p = s.player;
    s.enemies = [foe(p.x + 500, p.z - 500)];
    const [a] = readings(s, 0).blips;
    expect(Math.hypot(a.x, a.y)).toBeCloseTo(1);
    expect(readings(s, 0).bearing).toBeCloseTo(0);
    p.heading = Math.PI / 2;
    expect(readings(s, 0).bearing).toBeCloseTo(-Math.PI / 2);
  });
});

describe('Moon dust', () => {
  it('more for speed, sliding and the rocket, and none when she stands', () => {
    expect(kicked({ speed: 0, boost: 1 })).toBe(0);
    expect(kicked({ speed: 20 })).toBeGreaterThan(kicked({ speed: 8 }));
    expect(kicked({ speed: 20, rear: false })).toBeLessThan(kicked({ speed: 20 }));
    expect(kicked({ speed: 20, slip: -5 })).toBeGreaterThan(kicked({ speed: 20 }));
    expect(kicked({ speed: 20, boost: 1 })).toBeGreaterThan(kicked({ speed: 20 }));
  });
  it('she gets greyer all the way, but is never lost under it', () => {
    expect(caked(0)).toBe(0);
    expect(caked(900)).toBeGreaterThan(caked(200));
    expect(caked(1e6)).toBeLessThan(0.9);
  });
  it('comes down again: nothing hangs for ever, and the pool never overflows', () => {
    const d = new MoonDust(new THREE.Group(), { value: 600 }), at = new THREE.Vector3();
    for (let i = 0; i < 240; i++) {
      for (let w = 0; w < 4; w++) d.wheel(at, 0, -30, 2.5, 1 / 60);
      if (i % 20 === 0) d.crown(0, 0, 0, 1.5);
      d.update(1 / 60, at, 0);
      expect(d.grains.list.length).toBeLessThanOrEqual(d.grains.max);
    }
    expect(d.grains.list.length).toBeGreaterThan(500);
    for (let i = 0; i < 300; i++) d.update(1 / 60, at, 0);
    expect(d.grains.list).toHaveLength(0);
  });
});

it('the Earth is clear of the hills and small enough to be seen whole', () => {
  const { earth } = moonSky({ stage: 'moon' });
  expect(earth.el - earth.size).toBeGreaterThan(0.05);
  expect(earth.el + earth.size).toBeLessThan(0.4);
});
