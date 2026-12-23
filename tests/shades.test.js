import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { surfaceAt } from '../src/sim/world.js';
import { WolfView } from '../src/view/beasts.js';
import { HEAT } from '../src/view/shades.js';

const press = (s) => s.update(STEP, { ...NO_INPUT, shades: true });

describe('infrared shades', () => {
  it('do nothing until found, then go straight on', () => {
    const s = new Sim(LEVELS[0]);
    press(s);
    expect(s.infrared).toBe(false);
    s.pickups.push({ gear: 'shades', x: s.player.x, z: s.player.z });
    s.update(STEP, NO_INPUT);
    expect([s.shades, s.infrared, s.weapon]).toEqual([true, true, 'laser']);
    expect(s.pickups.some((q) => q.gear === 'shades')).toBe(false);
  });
  it('lift and lower at a press', () => {
    const s = new Sim(LEVELS[0], { shades: true });
    press(s);
    expect(s.infrared).toBe(true);
    s.update(STEP, NO_INPUT);
    expect(s.infrared).toBe(true);
    press(s);
    expect(s.infrared).toBe(false);
  });
  it('come along to the next level and survive a fall', () => {
    const s = new Sim(LEVELS[1], { shades: true });
    expect(s.pickups.some((q) => q.gear === 'shades')).toBe(false);
    s.phase = 'dead';
    s.respawn();
    expect(s.shades).toBe(true);
  });
  it('see each animal once, not once per layer of fur', () => {
    const warm = [];
    new WolfView({ type: 'wolf' }).group.traverse((o) => o.isMesh && o.layers.mask === 1 << HEAT && warm.push(o));
    expect(warm.length).toBe(1);
  }, 20000); // Building every animal is slow on a busy machine.
});
