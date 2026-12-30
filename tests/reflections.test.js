import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LEVELS } from '../src/levels/index.js';
import { Reflections, SHINE, shineOf } from '../src/view/reflections.js';

const setup = () => {
  const scene = new THREE.Scene(), r = new Reflections({ shadowMap: {} }, scene, 'plain'), shots = [];
  r.photograph = () => (shots.push(1), { shot: shots.length });
  return { scene, r, shots, go: (id, part, n = 1) => { for (let i = 0; i < n; i++) r.update(1 / 60, id, part, new THREE.Vector3(), []); } };
};

describe('reflections', () => {
  it('knows how strongly every level shines back, in every part of it', () => {
    for (const { id } of LEVELS) for (const s of [SHINE[id]].flatMap((o) => (typeof o === 'object' ? Object.values(o) : [o]))) expect(s).toBeGreaterThan(0.1);
    expect(shineOf('strait', 'under')).toBe(SHINE.under);
    expect(shineOf('mars', 'space')).toBe(SHINE.mars.space);
  });

  it('starts a level with its own, and takes each picture only once', () => {
    const { scene, shots, go } = setup();
    go('strait');
    expect(scene.environment.shot).toBe(1);
    expect(scene.environmentIntensity).toBeCloseTo(SHINE.strait);
    go('fire');
    expect(scene.environment.shot).toBe(2);
    go('strait', undefined, 5);
    expect(scene.environment.shot).toBe(1);
    expect(shots.length).toBe(2);
  });

  it('fades from one part of a level into the next instead of jumping', () => {
    const { scene, go } = setup();
    go('mars', 'pad');
    const seen = [];
    for (let i = 0; i < 60; i++) go('mars', 'space'), seen.push([scene.environment.shot, scene.environmentIntensity]);
    const swap = seen.findIndex(([s]) => s === 2);
    expect(seen[swap][1]).toBeLessThan(0.05);
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i][1] - seen[i - 1][1])).toBeLessThan(0.05);
    expect(seen.at(-1)[1]).toBeCloseTo(SHINE.mars.space);
  });

  it('keeps him and everyone else out of the picture, and puts all of it back afterwards', () => {
    const scene = new THREE.Scene(), place = new THREE.Group(), hill = new THREE.Mesh(), snow = new THREE.Points(), bear = new THREE.Group(), fur = new THREE.Mesh(), lamp = new THREE.PointLight();
    place.add(hill, snow);
    bear.add(fur, lamp);
    scene.add(place, bear);
    const shadowMap = { autoUpdate: true }, r = new Reflections({ shadowMap }, scene, 'plain');
    r.gen = { fromScene: () => {
      expect([hill, snow, fur, lamp].map((o) => o.layers.mask)).toEqual([1, 0, 0, 1]);
      expect([bear.visible, fur.visible, scene.environment, shadowMap.autoUpdate]).toEqual([true, true, 'plain', false]);
      return { texture: 'picture' };
    } };
    scene.environment = 'before';
    expect(r.photograph(new THREE.Vector3(), [place])).toBe('picture');
    expect([hill, snow, fur].map((o) => o.layers.mask)).toEqual([1, 1, 1]);
    expect([scene.environment, shadowMap.autoUpdate]).toEqual(['before', true]);
  });
});
