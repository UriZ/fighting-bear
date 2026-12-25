import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LEVELS } from '../src/levels/index.js';
import { buildWorld, landHeight } from '../src/sim/world.js';
import { shoreOf } from '../src/view/environment.js';
import { seaDrop } from '../src/view/space.js';
import { ROUTE } from '../src/levels/level8.js';
import { SHORE, Shore, seaLook } from '../src/view/water.js';

/** What the shader reads at (x, z): how far to the ice, and how high it is. */
const read = (s, x, z) => {
  const i = (Math.floor(z - s.z0) * s.w + Math.floor(x - s.x0)) * 2;
  return { far: (s.data[i] / 255) * SHORE.far, high: (s.data[i + 1] / 255) ** 2 * SHORE.top };
};
const block = (x, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(6, 10, 4));
  m.position.set(x, 3, z); // from 2 m under the water to 8 m over it
  return m;
};
const map = () => new Shore({ x0: -40, x1: 40, z0: -60, z1: 20 });

describe('the map of the ice in the sea', () => {
  it('knows how far it is to the waterline, and how high the ice stands', () => {
    const s = map();
    s.add('a', block(0, -20));
    s.drawAll(() => -3);
    expect(read(s, 0.5, -20.5).high).toBeCloseTo(8, 0);
    expect(read(s, 5.5, -20.5).high).toBe(0);
    // The block's side is at x = 3.
    expect(read(s, 5.5, -20.5).far).toBeCloseTo(2.5, 1);
    expect(read(s, 3.5, -20.5).far).toBeCloseTo(0.5, 1);
    expect(read(s, 20.5, -20.5).far).toBe(SHORE.far);
  });
  it('forgets a block that breaks, keeps its neighbour, and remembers it when it is back', () => {
    const s = map();
    s.add('a', block(0, -20));
    s.add('b', block(9, -20));
    s.drawAll(() => -3);
    const before = s.data.slice();
    s.set('a', false);
    expect(read(s, 0.5, -20.5)).toEqual({ far: 6 * Math.round((5.5 / 6) * 255) / 255, high: 0 });
    expect(read(s, 9.5, -20.5).high).toBeCloseTo(8, 0);
    s.set('a', true);
    expect(s.data).toEqual(before);
  });
  it('leaves out ice that is all under water, and copes with ice off its edge', () => {
    const s = map(), low = block(0, -20);
    low.position.y = -20;
    s.add('low', low);
    s.add('edge', block(40, -20));
    s.add('away', block(400, -20));
    s.drawAll(() => -3);
    expect(read(s, 0.5, -20.5)).toEqual({ far: SHORE.far, high: 0 });
    expect(read(s, 39.5, -20.5).high).toBeCloseTo(8, 0);
  });
  it('covers each sea level from end to end, with the shore where the land comes up', () => {
    for (const n of [0, 3, 5]) {
      const L = buildWorld(LEVELS[n]), s = shoreOf(L, 130);
      expect(s.z0).toBeLessThan(L.home.z);
      expect(s.z0 + s.d * SHORE.cell).toBeGreaterThan(L.start.z);
      s.drawAll((x, z) => landHeight(L, x, z));
      const land = L.land[0], z = land.zMin + 12;
      expect(read(s, 0.5, z).high, L.name).toBeGreaterThan(0.2);
      // Somewhere off its far edge there's water's edge, then open sea.
      const fars = Array.from({ length: 24 }, (_, i) => read(s, 0.5, land.zMin + 6 - i).far);
      expect(Math.min(...fars), L.name).toBeLessThan(1);
      expect(fars.at(-1), L.name).toBe(SHORE.far);
    }
  });
});

it('every colour of a sea reaches its shader, and nothing is left undefined', () => {
  const glsl = seaLook({ deep: 'DEEP', glow: 'GLOW', ice: 'ICE', foam: 'FOAM', sun: 'LIGHT' });
  for (const c of ['DEEP', 'GLOW', 'ICE', 'FOAM', 'LIGHT']) expect(glsl).toContain(c);
  expect(glsl).not.toMatch(/undefined|NaN|\[object/);
});

it('the sea lies still at the launch pad, and is far below before the stars come out', () => {
  expect(seaDrop(8)).toBe(0);
  expect(seaDrop(ROUTE.launch)).toBe(0);
  expect(seaDrop(ROUTE.launch - 45)).toBeGreaterThan(0.1);
  expect(seaDrop(ROUTE.launch - 110)).toBe(1);
});
