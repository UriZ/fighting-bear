import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { level10 } from '../src/levels/level10.js';
import { LEVELS } from '../src/levels/index.js';
import { botInput } from '../src/sim/bot.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { BOIL_BACK, BOIL_SIDE, SURF, courseX, faceShape, rampLift, slopeHeight, waveSize } from '../src/sim/slope.js';
import { buildWorld } from '../src/sim/world.js';
import { Lip, TRAIL_LIFE, Trail, throwAt, waterHeight } from '../src/view/surfworld.js';
import { SURFBOARD, surfHalfWidth } from '../src/view/arctic.js';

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

describe('the surfboard', () => {
  it('is a long gun: pointed at the nose, a narrow pin at the tail, widest just ahead of the middle', () => {
    const { tail, nose, wide } = SURFBOARD;
    expect(nose - tail).toBeGreaterThan(2.6);
    expect(surfHalfWidth(nose)).toBe(0);
    expect(surfHalfWidth(nose - 0.1)).toBeLessThan(wide * 0.45);
    expect(surfHalfWidth(tail + 0.05)).toBeLessThan(wide * 0.4);
    let best = tail;
    for (let z = tail; z <= nose; z += 0.01) if (surfHalfWidth(z) > surfHalfWidth(best)) best = z;
    expect(surfHalfWidth(best)).toBeCloseTo(wide, 2);
    expect(best).toBeGreaterThan(tail + (nose - tail) * 0.4);
    expect(best).toBeLessThan(tail + (nose - tail) * 0.55);
    // No wiggles in the outline: it only widens to the widest point, then only narrows.
    for (let z = tail; z < nose - 0.01; z += 0.01) {
      const d = surfHalfWidth(z + 0.01) - surfHalfWidth(z);
      if (z + 0.01 < best) expect(d).toBeGreaterThanOrEqual(-1e-9);
      else if (z > best) expect(d).toBeLessThanOrEqual(1e-9);
    }
  });
});

describe('the foam trail', () => {
  const level = buildWorld(level10);
  const rider = (z) => ({ x: courseX(level, z), z, vx: 0, vz: -30, riding: true, grounded: true, flying: false, airT: 0 });
  const ride = (trail, p, sec) => {
    for (let t = 0; t < sec; t += STEP) { p.z += p.vz * STEP; p.x = courseX(level, p.z); trail.update(p, STEP); }
  };
  it('is laid on the water behind him, spreads as it ages, and fades out', () => {
    const trail = new Trail(level), p = rider(-300);
    ride(trail, p, 1.5);
    expect(trail.pts.length).toBeGreaterThan(40);
    const pos = trail.mesh.geometry.attributes.position.array;
    expect(pos.every(Number.isFinite)).toBe(true);
    // Its newest point sits on the water at the board.
    const last = trail.pts.at(-1);
    expect(Math.abs(last.z - p.z)).toBeLessThan(1.5);
    const i = trail.pts.length - 1, y = pos[i * 6 + 1];
    expect(y).toBeCloseTo(waterHeight(level, pos[i * 6], pos[i * 6 + 2]) + 0.06, 3);
    // Older is wider.
    const width = (k) => Math.hypot(pos[k * 6] - pos[k * 6 + 3], pos[k * 6 + 2] - pos[k * 6 + 5]);
    expect(width(0)).toBeGreaterThan(width(i) * 1.5);
    // Stop laying it and it is gone once its life is up.
    p.riding = false;
    ride(trail, p, TRAIL_LIFE + 0.1);
    expect(trail.pts.length).toBe(0);
  });
  it('is cut by a real jump, but not by a hop off the chop', () => {
    const trail = new Trail(level), p = rider(-300);
    ride(trail, p, 0.5);
    Object.assign(p, { grounded: false, airT: 0.1 });
    ride(trail, p, 0.1);
    expect(trail.pts.some((q) => q.end)).toBe(false);
    p.airT = 0.5;
    ride(trail, p, 0.1);
    expect(trail.pts.at(-1).end).toBe(true);
  });
});

describe('the boils', () => {
  it('are a kicker up the middle, but round mounds of water with no walls round them', () => {
    for (const r of level10.ramps) {
      const cx = courseX(level10, r.z) + r.x;
      // Up the middle, the same kicker as ever, so he still gets his air.
      for (let d = 0.5; d <= r.len; d += 0.5) {
        const t = d / r.len;
        for (const dx of [-r.w / 2 + 0.1, 0, r.w / 2 - 0.1]) expect(rampLift(level10, cx + dx, r.z - d)).toBeCloseTo(r.h * (0.35 * t + 0.65 * t * t), 6);
      }
      // Everywhere round it, no step bigger than a slope: no cliffs at the sides or behind the top.
      for (let d = -2; d < r.len + BOIL_BACK + 2; d += 0.1)
        for (let dx = -r.w / 2 - BOIL_SIDE - 1; dx < r.w / 2 + BOIL_SIDE + 1; dx += 0.1) {
          const h = rampLift(level10, cx + dx, r.z - d);
          expect(Math.abs(rampLift(level10, cx + dx + 0.1, r.z - d) - h)).toBeLessThan(0.15);
          expect(Math.abs(rampLift(level10, cx + dx, r.z - d - 0.1) - h)).toBeLessThan(0.15);
        }
      // And it is gone again a little way past it.
      expect(rampLift(level10, cx, r.z - r.len - BOIL_BACK - 0.5)).toBe(0);
      expect(rampLift(level10, cx + r.w / 2 + BOIL_SIDE + 0.5, r.z - r.len / 2)).toBe(0);
    }
  });

  it('still throw him into the air at speed', () => {
    const s = new Sim(level10, { seed: 3, weapons: ['laser'] });
    let best = 0;
    for (let i = 0; i < 60 * 120 && s.player.z > level10.ramps[2].z - 30 && s.phase === 'playing'; i++) {
      s.update(STEP, botInput(s));
      s.drainEvents();
      if (!s.player.grounded) best = Math.max(best, s.player.airT);
    }
    expect(best).toBeGreaterThan(0.8);
  });
});
