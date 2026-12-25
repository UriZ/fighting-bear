import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { PRINTS, PRINT_LIFE, Footprints, footfalls } from '../src/view/footprints.js';
import { buildWorld, landHeight, surfaceAt } from '../src/sim/world.js';
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

describe('footprints', () => {
  it('one foot comes down, then the other, once each a stride, however long the frames are', () => {
    for (const dt of [1 / 120, 1 / 60, 1 / 20]) {
      const seen = [];
      for (let i = 0, ph = 0; ph < Math.PI * 2 * 10 - 0.001; i++) {
        const next = Math.min(ph + dt * 9, Math.PI * 2 * 10);
        seen.push(...footfalls(ph, next));
        ph = next;
      }
      expect(seen.length).toBe(20);
      for (let i = 1; i < seen.length; i++) expect(seen[i]).toBe(-seen[i - 1]);
    }
    expect(footfalls(3, 3)).toEqual([]);
  });

  it('lie on the snow where he trod, and none on water', () => {
    const L = buildWorld(LEVELS[0]), f = new Footprints(), m = new THREE.Matrix4(), at = new THREE.Vector3();
    const land = L.land[0], z = (land.zMin + land.zMax) / 2;
    expect(surfaceAt(L, 0, z).kind).toBe('land');
    expect(f.add(L, 0, z, 0, 1)).toBe(true);
    f.mesh.getMatrixAt(0, m);
    at.setFromMatrixPosition(m);
    expect(at.y - landHeight(L, 0, z)).toBeGreaterThan(0);
    expect(at.y - landHeight(L, 0, z)).toBeLessThan(0.06);
    let sea = land.zMin;
    while (surfaceAt(L, 0, sea).kind !== 'water') sea -= 0.5;
    expect(f.add(L, 0, sea, 0, 1)).toBe(false);
    expect(f.mesh.count).toBe(1);
  });

  it('go when the ice breaks under them', () => {
    const L = buildWorld(LEVELS[0]), f = new Footprints(), z = (L.land[0].zMin + L.land[0].zMax) / 2;
    f.add(L, 0, z, 0, 1);
    f.update(L, 1 / 60, 'snow', UP, 0.01);
    expect(f.prints[0].gone).toBeFalsy();
    L.holes.push({ x: 0, z, r: 3 });
    expect(surfaceAt(L, 0, z).kind).toBe('water');
    f.update(L, 1 / 60, 'snow', UP, 0.01);
    expect(f.prints[0].gone).toBe(true);
  });

  it('never run out: the oldest makes room, and there are enough for a minute of running', () => {
    const L = buildWorld(LEVELS[0]), f = new Footprints(), z = (L.land[0].zMin + L.land[0].zMax) / 2;
    for (let i = 0; i < PRINTS + 5; i++) f.add(L, (i % 5) - 2, z, 0, i % 2 ? 1 : -1);
    expect(f.mesh.count).toBe(PRINTS);
    expect(f.prints.length).toBe(PRINTS);
    expect(PRINTS / PRINT_LIFE).toBeGreaterThan(3.5);
    f.clear();
    expect(f.mesh.count).toBe(0);
  });
});
