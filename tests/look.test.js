import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { WEAPONS } from '../src/sim/tuning.js';
import { createRng } from '../src/sim/math.js';
import { courseX, snowHeight } from '../src/sim/slope.js';
import { buildWorld } from '../src/sim/world.js';
import { level2 } from '../src/levels/level2.js';
import { level9 } from '../src/levels/level9.js';
import { slopeTrees } from '../src/view/environment.js';
import { mountainGeometry, rangeGeometry } from '../src/view/mountains.js';

const sound = (geo) => {
  for (const [name, a] of Object.entries(geo.attributes)) expect(a.array.every(Number.isFinite), name).toBe(true);
  geo.computeBoundingBox();
  return geo.boundingBox;
};
describe('the mega blaster', () => {
  const flat = { id: 't', start: { x: 0, z: 0 }, maxZ: 20, halfWidth: 20, land: [{ zMin: -200, zMax: 40 }], floes: [], obstacles: [], pickups: [], checkpoints: [], encounters: [], home: { x: 0, z: -190, r: 3 } };
  const armed = () => {
    const s = new Sim(flat, { weapons: ['laser', 'mega'] });
    s.update(STEP, { ...NO_INPUT, weapon: 'mega' });
    s.drainEvents();
    return s;
  };
  const fire = (s, sec) => {
    const out = [];
    for (let i = 0; i < Math.round(sec / STEP); i++) { s.update(STEP, { ...NO_INPUT, fire: true }); out.push(...s.drainEvents()); }
    return out;
  };
  it('makes every tenth round a mega one', () => {
    const ev = fire(armed(), 2), n = (t) => ev.filter((e) => e.type === t).length;
    expect(n('shot')).toBeGreaterThan(20);
    expect(n('slug')).toBe(Math.floor(n('shot') / WEAPONS.mega.slug.every));
  });
  it('and that one hurts whoever is standing near too, but not those further off', () => {
    const s = armed(), at = (x, z) => Object.assign(s.spawn({ type: 'wolf', x, z }), { hp: 5000, update: null, stun: 99 });
    const hit = at(0, -9), near = at(2.2, -9.5), far = at(12, -9);
    fire(s, 0.9);
    expect(hit.hp).toBeLessThan(5000 - 10 * WEAPONS.mega.damage);
    expect(near.hp).toBeLessThan(5000);
    expect(far.hp).toBe(5000);
  });
});
describe('the scenery', () => {
  it('stands pines up both banks and never where he rides', () => {
    for (const level of [level2, level9].map(buildWorld)) {
      const trees = slopeTrees(level);
      expect(trees.length).toBeGreaterThan(150);
      for (const s of [-1, 1]) expect(trees.filter((t) => Math.sign(t.x - courseX(level, t.z)) === s).length).toBeGreaterThan(60);
      for (const t of trees) {
        expect(Math.abs(t.x - courseX(level, t.z))).toBeGreaterThan(level.halfWidth + 3);
        expect(t.y).toBeCloseTo(snowHeight(level, t.x, t.z), 5);
      }
    }
  });
  it('makes mountains as tall as asked, with no holes in the numbers', () => {
    const peak = sound(mountainGeometry(createRng(1), { w: 200, h: 100, d: 150, flutes: 0.5 }));
    expect(peak.max.y).toBeGreaterThan(80);
    expect(peak.max.y).toBeLessThan(125);
    const range = sound(rangeGeometry(createRng(2), { w: 900, h: 300, d: 200 }));
    expect(range.max.y).toBeGreaterThan(120);
    expect(range.max.y).toBeLessThan(420);
  });
});
