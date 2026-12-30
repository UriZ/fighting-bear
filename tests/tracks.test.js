import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { ENEMY } from '../src/sim/tuning.js';
import { buildWorld, landHeight, surfaceAt } from '../src/sim/world.js';
import { FOOT, GROUND, soft } from '../src/view/footprints.js';
import { DENTS, DENT_LIFE, GROOVES, GROOVE_LIFE, GROOVE_STEP, Dents, Grooves, Tracks, WALK, dentOf, walkOf } from '../src/view/tracks.js';
import * as THREE from 'three';

const [strait, peak] = LEVELS, wave = LEVELS[9];
const mid = (L) => (L.land[0].zMin + L.land[0].zMax) / 2;
/** Pieces of groove there are. */
const cuts = (g) => Array.from(g.geo.attributes.aCut.array).filter((v, i) => i % 12 === 1 && v > -1e5).length;
const wolf = (o) => ({ id: 1, type: 'wolf', def: ENEMY.wolf, yaw: Math.PI, ...o });

describe('grooves behind a board', () => {
  it('run on in one line down the snow, lying on it, and stop while he is in the air', () => {
    const L = buildWorld(peak), g = new Grooves();
    for (let i = 0; i <= 40; i++) g.cut(L, 'board', 0, -100 - i, 0.5);
    expect(cuts(g)).toBe(39);
    const { position: p } = g.geo.attributes;
    for (let i = 0; i < 39 * 4; i++) {
      const h = p.getY(i) - landHeight(L, p.getX(i), p.getZ(i));
      expect(h).toBeGreaterThan(0);
      expect(h).toBeLessThan(0.05);
    }
    // Each piece starts where the last one ended.
    for (let k = 1; k < 39; k++) for (const s of [0, 1]) expect(p.getZ(k * 4 + s)).toBe(p.getZ(k * 4 - 2 + s));
    g.lift('board');
    g.cut(L, 'board', 0, -145, 0.5);
    g.cut(L, 'board', 0, -146, 0.5);
    g.cut(L, 'board', 0, -147, 0.5);
    expect(cuts(g)).toBe(40);
    expect(Math.max(p.getZ(39 * 4), p.getZ(39 * 4 + 2))).toBeLessThan(-145);
  });
  it('are cut in the sand by the surfboard, but not in the sea', () => {
    const L = buildWorld(wave), g = new Grooves();
    for (let z = -1100; z > -1190; z--) g.cut(L, 'board', 0, z, 0.5);
    expect(cuts(g)).toBe(0);
    for (let z = -1200; z > -1222; z--) g.cut(L, 'board', 0, z, 0.5);
    expect(cuts(g)).toBeGreaterThan(15);
  });
  it('last long enough at full speed, and are all gone after a clear', () => {
    expect((GROOVES * GROOVE_STEP) / 31).toBeGreaterThan(20);
    expect(GROOVE_LIFE).toBeGreaterThan(20);
    const L = buildWorld(peak), g = new Grooves();
    for (let i = 0; i < GROOVES + 50; i++) g.cut(L, 'board', 0, -60 - i, 0.5);
    expect(cuts(g)).toBe(GROOVES);
    g.clear();
    expect(cuts(g)).toBe(0);
  });
});

describe('the animals leave tracks', () => {
  it('everything that walks or slides on land has some, and the martians wear boots', () => {
    for (const L of LEVELS)
      for (const e of [...L.encounters.flatMap((x) => x.waves.flat()), ...(L.spawns ?? [])]) {
        const def = ENEMY[e.type];
        if (L.kind === 'deep' || def.flies || def.leaps || ['shark', 'raider', 'hunter', 'orca', 'whale', 'storm', 'eel', 'diver'].includes(e.type)) continue;
        expect(walkOf(e), `${L.name}: ${e.skin ?? e.type}`).toBeTruthy();
      }
    expect(walkOf({ type: 'wolf', skin: 'martian' }).foot).toBe(FOOT.boot);
    expect(walkOf({ type: 'wolf', skin: 'white' })).toBe(WALK.wolf);
  });
  it('a wolf\'s fall left and right by turns; a leaping one\'s stop', () => {
    const L = buildWorld(strait), t = new Tracks(new THREE.Scene()), z = mid(L), y = (zz) => surfaceAt(L, 0, zz).height;
    for (let i = 0; i < 50; i++) t.walk(L, wolf({ x: 0, z: z - i * 0.1, y: y(z - i * 0.1) }));
    const { prints } = t.feet;
    expect(prints.length).toBeGreaterThan(5);
    for (let i = 1; i < prints.length; i++) expect(Math.sign(prints[i].x)).toBe(-Math.sign(prints[i - 1].x));
    const n = prints.length;
    for (let i = 50; i < 90; i++) t.walk(L, wolf({ x: 0, z: z - i * 0.1, y: y(z - i * 0.1) + 1.5 }));
    expect(t.feet.prints.length).toBe(n);
  });
  it('a walrus ploughs a furrow', () => {
    const L = buildWorld(strait), t = new Tracks(new THREE.Scene()), z = mid(L);
    for (let i = 0; i < 40; i++) t.walk(L, { id: 2, type: 'walrus', def: ENEMY.walrus, x: 0, z: z - i * 0.2, y: surfaceAt(L, 0, z - i * 0.2).height, yaw: 0 });
    expect(cuts(t.grooves)).toBeGreaterThan(5);
    expect(t.feet.prints.length).toBe(0);
  });
});

describe('dents', () => {
  it('are left by blows on the ground, not in the air or the water', () => {
    expect(dentOf({ type: 'slam', r: 5 }, 0)[0]).toBeGreaterThan(2);
    expect(dentOf({ type: 'slam', r: 8, sea: true }, 0)).toBe(null);
    expect(dentOf({ type: 'boom', y: 0.5 }, 0)).toEqual([2.3, 1]);
    expect(dentOf({ type: 'boom', y: 4 }, 0)).toBe(null);
    expect(dentOf({ type: 'boom', y: 0, wet: true }, 0)).toBe(null);
    expect(dentOf({ type: 'jump' }, 0)).toBe(null);
  });
  it('lie on the ground all over, make room for new ones, and go when the ice does', () => {
    const L = buildWorld(strait), d = new Dents(), z = mid(L), look = ['snow', new THREE.Vector3(0, 1, 0), 0.01];
    for (let i = 0; i < DENTS + 3; i++) expect(d.add(L, 0, z, 3)).toBe(true);
    const p = d.geo.attributes.position;
    for (let i = 0; i < p.count; i++) expect(p.getY(i) - landHeight(L, p.getX(i), p.getZ(i))).toBeCloseTo(0.04, 3);
    L.holes.push({ x: 0, z, r: 3 });
    d.update(L, 1 / 60, ...look);
    expect(d.list.every((o) => o.gone)).toBe(true);
    expect(Math.max(...Array.from(d.geo.attributes.aDent.array).filter((_, i) => i % 3 === 0))).toBeLessThan(-DENT_LIFE);
    expect(d.add(L, 0, z, 3)).toBe(false);
  });
  it('and nothing at all marks the sea', () => {
    expect(soft(buildWorld(wave), 0, -600)).toBe(null);
    expect(soft(buildWorld(wave), 0, -1260)?.kind).toBe('land');
    expect(Object.keys(GROUND)).toEqual(['snow', 'sand', 'moon', 'ice', 'mars']);
  });
});
