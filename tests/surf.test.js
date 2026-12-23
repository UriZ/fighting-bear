import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { level10 } from '../src/levels/level10.js';
import { LEVELS } from '../src/levels/index.js';
import { botInput } from '../src/sim/bot.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { SURF, courseX, faceShape, slopeHeight, waveSize } from '../src/sim/slope.js';
import { buildWorld } from '../src/sim/world.js';
import { Lip, throwAt, waterHeight } from '../src/view/surfworld.js';

const run = (s, sec, input = {}) => {
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    s.update(STEP, typeof input === 'function' ? input(s) : { ...NO_INPUT, ...input });
    s.drainEvents();
  }
};

describe('Big Wave', () => {
  it('is the tenth level: a run along a wave that builds after the start and dies on the beach', () => {
    expect(LEVELS[9]).toBe(level10);
    expect(waveSize(level10, 8)).toBe(0);
    expect(waveSize(level10, -400)).toBeCloseTo(SURF.height);
    expect(waveSize(level10, level10.rideEnd)).toBe(0);
    // The break runs out in the shallows, before he steps on to the sand.
    expect(level10.avalanche.stop).toBeGreaterThan(level10.rideEnd);
  });

  it('rises from the trough on the left to the crest on the right, and he rides its lower face', () => {
    let last = -1;
    for (let u = SURF.trough; u <= SURF.crest; u += 2) {
      expect(faceShape(u)).toBeGreaterThanOrEqual(last);
      last = faceShape(u);
    }
    expect(faceShape(SURF.crest)).toBeCloseTo(1);
    expect(faceShape(SURF.crest + 30)).toBeLessThan(0.01);
    const z = -500, mid = courseX(level10, z);
    // Even at the top of the lane, the crest is a long way above him.
    expect(slopeHeight(level10, mid + level10.halfWidth, z)).toBeLessThan(waveSize(level10, z) * 0.4);
  });

  it('what you see is what he rides', () => {
    for (const z of [-100, -300, -700, -1000])
      for (const u of [-14, -5, 0, 7, 14]) {
        const x = courseX(level10, z) + u;
        expect(waterHeight(level10, x, z) - slopeHeight(level10, x, z)).toBeCloseTo(-0.05, 1);
      }
  });

  it('goes faster high on the face than low down', () => {
    const speedAt = (u) => {
      const s = new Sim(level10, { seed: 1 });
      s.placePlayer({ x: level10.board.x, z: level10.board.z + 1 });
      run(s, STEP * 2);
      s.avalanche = null;
      s.level.avalanche = null;
      run(s, 14, (sim) => ({ ...NO_INPUT, moveX: Math.max(-1, Math.min(1, (courseX(sim.level, sim.player.z) + u - sim.player.x) / 2)) }));
      return -s.player.vz;
    };
    expect(speedAt(10)).toBeGreaterThan(speedAt(-10) + 3);
  });

  it('has no icebergs up its banks', () => {
    expect(buildWorld(level10).obstacles.every((o) => o.kind === 'cover')).toBe(true);
  });

  it("throws its lip further the nearer the break, and the tube stays clear of him", () => {
    expect(throwAt(0)).toBe(1);
    expect(throwAt(95)).toBe(0);
    for (let d = 0; d < 90; d += 5) expect(throwAt(d)).toBeGreaterThan(throwAt(d + 5));
    // Where the lip is over the lane, it's well above the face, all the way out to where it lands.
    const q = new THREE.Vector2(), size = SURF.height;
    for (const k of [0.3, 0.6, 0.85, 0.95])
      for (let t = 0; t <= 1; t += 0.05) {
        Lip.curve(k, t, size, q);
        if (Math.abs(q.x) > level10.halfWidth || t > 0.97) continue;
        expect(q.y, `k ${k} t ${t}`).toBeGreaterThan(size * faceShape(q.x) + 3);
      }
    // Fully thrown, it lands beyond the lane, in the trough.
    expect(Lip.curve(1, 1, size, q).x).toBeLessThan(-level10.halfWidth);
  });

  it('the bot rides it to the beach and wins, on every seed', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = new Sim(level10, { seed, weapons: ['laser'] });
      for (let i = 0; i < 60 * 240 && s.phase !== 'won'; i++) {
        s.update(STEP, botInput(s));
        s.drainEvents();
        if (s.phase === 'dead') s.respawn();
      }
      expect(s.phase, `seed ${seed}`).toBe('won');
    }
  }, 60000);
});
