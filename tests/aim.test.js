import { describe, expect, it } from 'vitest';
import { meetGround, pickOnScreen } from '../src/aim.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { mount } from '../src/sim/ride.js';
import { courseX, slopeHeight } from '../src/sim/slope.js';
import { level2 } from '../src/levels/level2.js';

describe('aiming on the mountain', () => {
  it('the pointer means the spot of snow it covers', () => {
    const spot = { x: courseX(level2, -420) + 2, z: -420 };
    const o = { x: spot.x - 2, z: -395 };
    o.y = slopeHeight(level2, o.x, -402) + 5;
    const y = slopeHeight(level2, spot.x, spot.z) + 1.2;
    const len = Math.hypot(spot.x - o.x, y - o.y, spot.z - o.z);
    const at = meetGround(o, { x: (spot.x - o.x) / len, y: (y - o.y) / len, z: (spot.z - o.z) / len }, (x, z) => slopeHeight(level2, x, z));
    expect(Math.hypot(at.x - spot.x, at.z - spot.z)).toBeLessThan(0.3);
  });
  it('aiming at the sky still gives a point ahead', () => {
    expect(meetGround({ x: 0, y: 5, z: 0 }, { x: 0, y: 0.6, z: -0.8 }, () => 0).z).toBeCloseTo(-64);
  });
  it('locks on near the pointer and holds on', () => {
    const marks = [{ id: 1, x: 100, y: 100 }, { id: 2, x: 160, y: 100 }];
    expect(pickOnScreen(marks, 120, 100, 80).id).toBe(1);
    expect(pickOnScreen(marks, 133, 100, 80, 1).id).toBe(1);
    expect(pickOnScreen(marks, 400, 100, 80)).toBe(null);
  });
  for (const aiming of [true, false])
    it(`a penguin beside the board can be shot, ${aiming ? 'with the mouse' : 'with only the fire key'}`, () => {
      const s = new Sim(level2);
      s.level.spawns = [];
      s.level.obstacles = [];
      s.placePlayer({ x: courseX(level2, -90), z: -90 });
      mount(s);
      s.player.invuln = 99;
      const e = s.spawn({ type: 'penguin', x: courseX(level2, -93) + 5, z: -93 });
      for (let i = 0; i < 90 && e.hp > 0; i++) s.update(STEP, { ...NO_INPUT, fire: true, aiming, aimX: e.x, aimZ: e.z });
      expect(e.hp).toBeLessThanOrEqual(0);
    });
});
