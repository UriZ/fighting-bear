import { describe, expect, it } from 'vitest';
import { pickTarget, stickVector } from '../src/touch.js';
import { framing } from '../src/view/framing.js';

describe('thumb stick', () => {
  it('ignores a resting thumb and tops out at full speed', () => {
    expect(stickVector(4, -4)).toEqual({ x: 0, z: 0 });
    expect(stickVector(0, 0)).toEqual({ x: 0, z: 0 });
    const v = stickVector(300, 0);
    expect(v.x).toBeCloseTo(1);
    expect(v.z).toBe(0);
  });
  it('up the screen is towards home, and half a push is half speed or so', () => {
    const v = stickVector(0, -24, 52);
    expect(v.z).toBeLessThan(-0.3);
    expect(v.z).toBeGreaterThan(-0.7);
  });
});

describe('aim assist', () => {
  const at = (id, x, z) => ({ id, x, z, hp: 10, y: 0, type: 'wolf', state: 'circle' });
  const p = { x: 0, z: 0 };
  it('picks the nearest enemy in range', () => {
    expect(pickTarget([at(1, 0, -20), at(2, 5, 5)], p).id).toBe(2);
    expect(pickTarget([at(1, 0, -60)], p)).toBe(null);
    expect(pickTarget([], p)).toBe(null);
  });
  it('stays on its target until another is clearly closer', () => {
    expect(pickTarget([at(1, 0, -10), at(2, 0, 9)], p, 1).id).toBe(1);
    expect(pickTarget([at(1, 0, -10), at(2, 0, 4)], p, 1).id).toBe(2);
  });
  it('skips enemies that cannot be hit', () => {
    expect(pickTarget([{ ...at(1, 0, -4), hp: 0 }, at(2, 0, -9)], p).id).toBe(2);
  });
});

describe('framing', () => {
  const halfWidth = ({ fov, back }, aspect) => Math.tan((fov * Math.PI) / 360) * aspect * back;
  it('leaves wide screens alone', () => {
    for (const a of [1.33, 1.78, 2.17]) expect(framing(50, a)).toEqual({ fov: 50, back: 1 });
  });
  it('shows an upright phone far more than a plain 50 degree lens would', () => {
    const a = 390 / 844;
    expect(halfWidth(framing(50, a), a)).toBeGreaterThan(1.8 * halfWidth({ fov: 50, back: 1 }, a));
    expect(framing(50, a).fov).toBeLessThanOrEqual(68.01);
  });
  it('changes smoothly as a tablet turns', () => {
    for (let a = 0.4; a < 1.5; a += 0.01) expect(Math.abs(framing(50, a).fov - framing(50, a + 0.01).fov)).toBeLessThan(1);
  });
});
