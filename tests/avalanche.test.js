import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { level9 } from '../src/levels/level9.js';
import { LEVELS } from '../src/levels/index.js';
import { botInput } from '../src/sim/bot.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { AVA, crackAt } from '../src/sim/avalanche.js';
import { courseX, rampLift, slopeHeight } from '../src/sim/slope.js';
import { COATS } from '../src/view/beasts.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    s.update(STEP, typeof input === 'function' ? input(s) : { ...NO_INPUT, ...input });
    ev.push(...s.drainEvents());
    if (s.phase !== 'playing') break;
  }
  return ev;
};
/** On the board at the top, the mountain just woken. */
const riding = (seed = 1) => {
  const s = new Sim(level9, { seed });
  s.placePlayer({ x: level9.board.x, z: level9.board.z + 1 });
  s.woke = run(s, STEP * 2);
  return s;
};

describe('Avalanche!', () => {
  it('is the ninth level: a snowboard run, with an avalanche that stops before the last fight', () => {
    expect(LEVELS[8]).toBe(level9);
    expect(level9.kind).toBe('slope');
    const { stop } = level9.avalanche;
    expect(stop).toBeLessThan(level9.checkpoints.at(-1).z);
    expect(stop).toBeGreaterThan(level9.encounters[0].checkpoint.z);
  });

  it('wakes when he gets on the board, and settles a little way behind him while he rides', () => {
    const s = riding();
    expect(s.player.riding).toBe(true);
    expect(s.woke.some((e) => e.type === 'rumble')).toBe(true);
    expect(s.avalanche.z).toBeGreaterThan(s.player.z + AVA.gap);
    run(s, 12, botInput);
    expect(s.avalanche.z - s.player.z).toBeGreaterThan(AVA.gap - 4);
    expect(s.avalanche.z - s.player.z).toBeLessThan(AVA.gap + 4);
  });

  it('catches him if he brakes, and buries him again and again until he goes', () => {
    const s = riding();
    s.seracs = [];
    const ev = run(s, 10, { moveZ: 1 });
    const hits = ev.filter((e) => e.type === 'buried');
    expect(hits.length).toBeGreaterThan(1);
    expect(s.player.hp).toBeLessThan(100);
  });

  it('a crack he rides into hurts him and throws him out on the far side', () => {
    const s = riding();
    const c = level9.crevasses[0];
    const x = courseX(level9, c.z - 1);
    Object.assign(s.player, { x, z: c.z - 1, y: slopeHeight(level9, x, c.z - 1), vy: 0, grounded: true, invuln: 0 });
    s.avalanche.on = false;
    const hp = s.player.hp;
    const ev = run(s, STEP);
    expect(ev.some((e) => e.type === 'crevasse')).toBe(true);
    expect(s.player.hp).toBeLessThan(hp);
    expect(s.player.z).toBeLessThan(c.z - c.w);
    expect(s.player.grounded).toBe(false);
  });

  it('every crack has a kicker right before it that clears it at riding speed', () => {
    for (const c of level9.crevasses) {
      const lip = level9.ramps.find((r) => r.z > c.z && r.z - r.len - c.z < 3 && r.z - r.len >= c.z);
      expect(lip, `crack at ${c.z}`).toBeTruthy();
      expect(rampLift(level9, 0, lip.z - lip.len + 0.01)).toBeGreaterThan(3);
      expect(crackAt(level9, c.z - c.w / 2)).toBe(c);
      expect(crackAt(level9, c.z + 1)).toBeUndefined();
    }
  });

  it('ice falls where he is going, marked first, and hurts if he is still there when it lands', () => {
    const s = riding();
    const ev = run(s, AVA.seracEvery * 1.3, { moveZ: -1 });
    const mark = ev.find((e) => e.type === 'serac');
    expect(mark).toBeTruthy();
    expect(mark.z).toBeLessThan(s.player.z + 40);
    // Stand him under the next one.
    const o = s.seracs[0] ?? { ...mark, t: 0 };
    if (!s.seracs.length) s.seracs.push(o);
    o.t = AVA.seracTime - STEP / 2;
    Object.assign(s.player, { x: o.x, z: o.z, y: slopeHeight(level9, o.x, o.z), vy: 0, grounded: true, invuln: 0 });
    s.avalanche.on = false;
    const hp = s.player.hp;
    const fell = run(s, STEP);
    expect(fell.some((e) => e.type === 'seracFall')).toBe(true);
    expect(s.player.hp).toBeLessThan(hp);
  });

  it('settles at the bottom, and comes back after he falls', () => {
    const s = riding();
    s.player.z = level9.avalanche.stop - 6;
    s.avalanche.z = level9.avalanche.stop + 20;
    const ev = run(s, 8, botInput);
    expect(ev.some((e) => e.type === 'settle')).toBe(true);
    expect(s.avalanche.on).toBe(false);
  });

  it('the bot rides it out and wins, on every seed', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = new Sim(level9, { seed, weapons: ['laser'] });
      for (let i = 0; i < 60 * 240 && s.phase !== 'won'; i++) {
        s.update(STEP, botInput(s));
        s.drainEvents();
        if (s.phase === 'dead') s.respawn();
      }
      expect(s.phase, `seed ${seed}`).toBe('won');
    }
  }, 60000);
});

describe('the pack at the bottom', () => {
  it('is all white wolves, dressed in a coat that is really white', () => {
    const pack = level9.encounters.flatMap((e) => e.waves.flat());
    expect(pack.length).toBeGreaterThan(4);
    for (const e of pack) expect(e.skin).toBe('white');
    const light = (c) => new THREE.Color(c).getHSL({}).l;
    for (const part of ['body', 'light', 'back']) expect(light(COATS.white[part])).toBeGreaterThan(light(COATS.grey[part]) + 0.35);
    // Dressed differently, but the same wolf to fight.
    const s = new Sim(level9, { seed: 1 });
    expect(s.spawn({ type: 'wolf', skin: 'white', x: 0, z: 0 }).def).toEqual(s.spawn({ type: 'wolf', x: 0, z: 0 }).def);
  });
});
