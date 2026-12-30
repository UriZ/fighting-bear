import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLACES } from '../src/audio.js';
import { LEVELS } from '../src/levels/index.js';
import { AIRS, airOf, coldOf, gustAt } from '../src/view/air.js';
import { BearView } from '../src/view/bear.js';
import { Lungs, ROAR, roarShape } from '../src/view/breath.js';
import { Glances, Life, Spring, blinkAt, tumble } from '../src/view/life.js';
import { trip } from '../src/view/space.js';

const DT = 1 / 60;
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

describe('the air', () => {
  it('every level has its own, and a sound to go with it', () => {
    expect(LEVELS.map((l) => airOf(l, l.space && trip(l.start.z)))).toEqual(['arctic', 'slope', 'none', 'ocean', 'cave', 'sky', 'fire', 'arctic', 'slope', 'surf', 'forest', 'cloud', 'arctic', 'none', 'lake']);
    for (const k of Object.keys(AIRS)) expect(PLACES[k], k).toBeDefined();
  });
  it('to Mars: snow at the pad, nothing in space, red dust once he is down', () => {
    const mars = LEVELS.find((l) => l.space);
    expect(airOf(mars, trip(-600))).toBe('none');
    expect(airOf(mars, trip(-1590))).toBe('mars');
    expect(new THREE.Color(AIRS.mars.color).r).toBeGreaterThan(new THREE.Color(AIRS.mars.color).b * 2);
  });
  it('to the Moon: snow at the pad, and nothing at all once he is up', () => {
    const moon = LEVELS.find((l) => l.moon);
    expect(airOf(moon, { earthSky: 1 })).toBe('arctic');
    expect(airOf(moon, { earthSky: 0 })).toBe('none');
  });
  it('snow falls on the bathtub, and none of it goes down the drain', () => {
    const bath = LEVELS.find((l) => l.bath);
    expect(airOf(bath, { yard: true })).toBe('arctic');
    expect(airOf(bath, { yard: false })).toBe('none');
  });
  it('breath shows in the cold, and not in space, on Mars or under water', () => {
    expect(coldOf('arctic')).toBe(1);
    expect(coldOf('fire')).toBeLessThan(0.5);
    for (const k of ['none', 'mars']) expect(coldOf(k)).toBe(0);
  });
  it('gusts come and go', () => {
    const g = many(6000, (i) => gustAt(i / 10));
    expect(Math.min(...g)).toBe(0);
    expect(Math.max(...g)).toBeGreaterThan(0.8);
    expect(g.filter((x) => x > 0.5).length / g.length).toBeLessThan(0.45);
    for (let i = 1; i < g.length; i++) expect(Math.abs(g[i] - g[i - 1])).toBeLessThan(0.12);
  });
});

describe('breath', () => {
  it('a roar is a breath in, then the blast, then shaking it off', () => {
    const at = (k) => many(200, (i) => i / 100).reduce((a, t) => (roarShape(t)[k] > roarShape(a)[k] ? t : a), 0);
    expect(at('inhale')).toBeLessThan(at('blast'));
    expect(at('blast')).toBeLessThan(at('shake'));
    expect(roarShape(-1)).toEqual({ inhale: 0, blast: 0, shake: 0 });
    expect(roarShape(ROAR.time)).toEqual({ inhale: 0, blast: 0, shake: 0 });
  });
  it('he breathes slowly at rest, pants after a run, and gets his breath back', () => {
    const l = new Lungs(), puffs = (sec, work) => many(sec * 60, () => l.update(DT, work).puff).filter(Boolean).length;
    const rest = puffs(20, 0), run = puffs(20, 1);
    expect(rest).toBeGreaterThanOrEqual(5);
    expect(rest).toBeLessThanOrEqual(7);
    expect(run).toBeGreaterThan(rest * 2.5);
    puffs(20, 0);
    expect(l.effort).toBeLessThan(0.05);
  });
});

describe('signs of life', () => {
  it('a spring overshoots, settles, and survives a very slow frame', () => {
    const s = new Spring(210, 15);
    const x = many(120, () => s.step(DT, 1));
    expect(Math.max(...x)).toBeGreaterThan(1.05);
    expect(x.at(-1)).toBeCloseTo(1, 2);
    s.v = 50;
    for (let i = 0; i < 40; i++) expect(Math.abs(s.step(2))).toBeLessThan(20);
  });
  it('blinks are short, and looking about stops when there is something to do', () => {
    const shut = many(6000, (i) => blinkAt(i / 60)).filter((k) => k > 0.5).length / 6000;
    expect(shut).toBeGreaterThan(0.01);
    expect(shut).toBeLessThan(0.1);
    const g = new Glances();
    expect(Math.max(...many(1200, () => Math.abs(g.update(DT, 1).yaw)))).toBeGreaterThan(0.2);
    many(120, () => g.update(DT, 0));
    expect(Math.abs(g.out.yaw)).toBeLessThan(0.01);
  });
  it('an enemy flinches away from a blow, whichever way it faces, and is left exactly as it was', () => {
    for (const yaw of [0, 1, 2.5, -2]) {
      const group = new THREE.Group(), life = new Life(), e = { yaw, y: 0, speed: 0 };
      group.rotation.order = 'YXZ';
      group.rotation.y = yaw;
      group.scale.setScalar(1.3);
      life.hit(1, 0);
      for (let i = 0; i < 5; i++) {
        life.off(group);
        life.lay(group, e, DT, { pop: false });
      }
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(group.quaternion).x).toBeGreaterThan(0.05);
      for (let i = 0; i < 600; i++) {
        life.off(group);
        life.lay(group, e, DT, { pop: false });
      }
      life.off(group);
      expect(group.scale.x).toBeCloseTo(1.3, 6);
      expect(group.rotation.x).toBeCloseTo(0, 6);
      expect(group.rotation.z).toBeCloseTo(0, 6);
    }
  });
  it('a beaten enemy is knocked up, bounces once and lies still on the ground', () => {
    expect(tumble(0).up).toBe(0);
    expect(tumble(0.23).up).toBeGreaterThan(0.6);
    expect(tumble(0.47).down).toBe(true);
    expect(tumble(1.2).up).toBe(0);
    expect(tumble(1.2).tip).toBeCloseTo(1, 1);
  });
});

describe('the bear', () => {
  const bear = new BearView();
  const still = { vx: 0, vz: 0, time: 0 };
  const go = (sec, o = {}) => many(Math.round(sec * 60), (i) => (bear.update(DT, { ...still, time: i / 60, ...o }), bear.rig.bones.hips.position.y));
  it('sinks into a landing and comes back up', () => {
    go(2);
    const stand = go(0.1).at(-1);
    go(0.7, { air: true });
    expect(Math.min(...go(0.4))).toBeLessThan(stand - 0.12);
    go(2);
    expect(Math.abs(go(0.1).at(-1) - stand)).toBeLessThan(0.06);
  });
  it('opens his mouth for the roar only after drawing breath, with his ears flat', () => {
    go(1);
    bear.trigger('roar');
    go(0.08);
    const jaw = bear.rig.bones.jaw.rotation.x;
    go(0.35);
    expect(bear.rig.bones.jaw.rotation.x).toBeGreaterThan(jaw + 0.2);
    expect(bear.rig.bones.earL.rotation.x).toBeLessThan(-0.4);
    go(2);
    expect(bear.roarTime).toBe(-1);
  });
  it('his breath comes out in front of his face', () => {
    go(1);
    bear.group.updateWorldMatrix(true, true);
    const dir = new THREE.Vector3(), at = bear.mouth(new THREE.Vector3(), dir);
    expect(at.z).toBeGreaterThan(0.8);
    expect(at.y).toBeGreaterThan(1.8);
    expect(dir.z).toBeGreaterThan(0.8);
  });
  it('never comes apart, whatever he does', () => {
    for (const o of [{ vz: 9 }, { vx: -9, dash: true }, { swim: true, vz: 4 }, { air: true }, { ride: { along: 1, lean: 1 } }]) {
      bear.trigger('hurt');
      go(0.6, o);
      for (const [n, q] of Object.entries(bear.rig.bones)) expect(q.quaternion.toArray().every(Number.isFinite), n).toBe(true);
    }
  });
});

it('every sound the game asks for exists', () => {
  const made = new Set([...readFileSync('src/audio.js', 'utf8').matchAll(/case '(\w+)'/g)].map((m) => m[1]));
  for (const f of readdirSync('src/view')) for (const m of readFileSync(`src/view/${f}`, 'utf8').matchAll(/(?:\ba|audio)\.play\('(\w+)'/g)) expect(made, `${f}: ${m[1]}`).toContain(m[1]);
  for (const [k, p] of Object.entries(PLACES)) for (const n of p.now) expect(made, `${k}: ${n}`).toContain(n);
});
