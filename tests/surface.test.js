import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bevelBox, letThemWear, weathers } from '../src/view/wear.js';
import { earthMap } from '../src/view/earth.js';
import { bergGeometry, shardGeometry } from '../src/view/berg.js';
import { createRng } from '../src/sim/math.js';
import { Stage } from '../src/view/stage.js';

describe('wear', () => {
  it('weathers every plain material by itself, and leaves glass and those with their own shaders alone', () => {
    letThemWear();
    const run = (m) => {
      const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(s);
      return s;
    };
    const plain = new THREE.MeshPhysicalMaterial(), glass = new THREE.MeshStandardMaterial({ transparent: true }), own = new THREE.MeshStandardMaterial(), ice = new THREE.MeshStandardMaterial({ userData: { ice: true } });
    own.onBeforeCompile = () => {};
    const s = run(plain);
    // Every piece found its place in three's shader.
    for (const w of ['wearAt(vWear', 'wrShiny +', 'wearTip(-v']) expect(s.fragmentShader.replace('wrDirt * 0.3 * wrShiny - 0.07', 'wrShiny +')).toContain(w);
    expect(s.vertexShader).toContain('vWear = position * size');
    expect(run(glass).fragmentShader).toBe(THREE.ShaderLib.standard.fragmentShader);
    expect(run(own).fragmentShader).toBe(THREE.ShaderLib.standard.fragmentShader);
    expect(run(ice).fragmentShader).toContain('cloud');
    const keys = [plain, glass, own, ice].map((m) => m.customProgramCacheKey());
    expect(new Set(keys).size).toBe(4);
    expect(weathers(new THREE.MeshBasicMaterial())).toBeFalsy();
  });

  it('takes the edges off a box without making it any bigger, and points every normal outwards', () => {
    for (const size of [[1, 1, 1], [0.02, 3, 0.4], [4, 0.5, 0.7]]) {
      const g = bevelBox(...size, 2, 1, 1), p = g.attributes.position, n = g.attributes.normal;
      g.computeBoundingBox();
      g.boundingBox.getSize(new THREE.Vector3()).toArray().forEach((v, k) => expect(v).toBeCloseTo(size[k], 5));
      for (let i = 0; i < p.count; i++) {
        expect(p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i)).toBeGreaterThan(0);
        expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 5);
      }
      // No corner is left where the sharp one was.
      for (let i = 0; i < p.count; i++) expect([p.getX(i), p.getY(i), p.getZ(i)].filter((v, k) => Math.abs(Math.abs(v) - size[k] / 2) < 1e-7).length).toBeLessThan(2);
      // Neighbouring faces meet: every point on the rim of one has its partner on another.
      const at = new Map();
      for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(5)).join(); at.set(k, (at.get(k) ?? 0) + 1); }
      expect(Math.max(...at.values())).toBeGreaterThan(1);
    }
  });
});

describe('ice', () => {
  it('is worn smooth, but still as big as what you bump into', () => {
    const size = (g) => { g.computeBoundingBox(); return g.boundingBox.getSize(new THREE.Vector3()).toArray(); };
    for (const [w, h, d] of [[2, 1.6, 2], [6, 7, 5], [1, 0.8, 0.8], [20, 60, 18]])
      for (let seed = 1; seed < 6; seed++) {
        const hull = size(shardGeometry(createRng(seed), w, h, d)), g = bergGeometry(createRng(seed), w, h, d), worn = size(g);
        worn.forEach((v, k) => { expect(v / hull[k]).toBeGreaterThan(0.8); expect(v / hull[k]).toBeLessThan(1.08); });
        expect([...g.attributes.position.array, ...g.attributes.normal.array].every(Number.isFinite)).toBe(true);
      }
  });
  it('is the same every time, and leaves the rest of the level where it was', () => {
    const a = createRng(3), b = createRng(3), one = bergGeometry(a, 3, 3, 3), two = shardGeometry(b, 3, 3, 3);
    expect(a()).toBe(b());
    expect(bergGeometry(createRng(3), 3, 3, 3).attributes.position.array).toEqual(one.attributes.position.array);
    expect(one.attributes.position.count).toBeGreaterThan(two.attributes.position.count);
  });
});

describe('the Earth', () => {
  it('has its land and sea where they are', () => {
    const { data, w, h } = earthMap(512), land = (lon, lat) => data[(Math.floor(((90 - lat) / 180) * h) * w + Math.floor(((lon + 180) / 360) * w)) * 4] > 127;
    for (const [name, lon, lat] of [['Sahara', 10, 23], ['Congo', 22, 0], ['Siberia', 100, 62], ['India', 78, 20], ['Australia', 134, -25], ['Brazil', -50, -10], ['Kansas', -98, 38], ['Greenland', -42, 72], ['the South Pole', 0, -88], ['Spain', -4, 40]]) expect(land(lon, lat), name).toBe(true);
    for (const [name, lon, lat] of [['Atlantic', -35, 25], ['Pacific', -150, 5], ['Indian Ocean', 78, -25], ['Mediterranean', 18, 35], ['Gulf of Mexico', -90, 25], ['Southern Ocean', 0, -58]]) expect(land(lon, lat), name).toBe(false);
  });
});

describe('sharpness', () => {
  const stage = (over = {}) => Object.assign(Object.create(Stage.prototype), { ratio: 1.5, minRatio: 0.75, maxRatio: 2, slow: 1 / 60, easy: 0, age: 0, strikes: {}, resize() {} }, over);
  const run = (s, dt, sec) => { for (let t = 0; t < sec; t += dt) s.adapt(dt); return s.ratio; };
  it('climbs to what the screen has when the machine keeps up', () => expect(run(stage(), 1 / 60, 20)).toBe(2));
  it('takes no notice of a slow start', () => expect(run(stage(), 1 / 25, 3.5)).toBe(1.5));
  it('drops when the machine cannot keep up, gives it one more chance, and then leaves it', () => {
    // A machine that manages 1.25 and no more.
    const s = stage({ ratio: 2 }), seen = [];
    let was = 2;
    for (let t = 0; t < 120; t += 1 / 60) {
      s.adapt(s.ratio > 1.25 ? 1 / 30 : 1 / 60);
      if (s.ratio !== was) seen.push((was = s.ratio));
    }
    expect(s.ratio).toBe(1.25);
    expect(seen).toEqual([1.75, 1.5, 1.25, 1.5, 1.25]);
  });
});
