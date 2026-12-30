import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { level1 } from '../src/levels/level1.js';
import { level4 } from '../src/levels/level4.js';
import { level6 } from '../src/levels/level6.js';
import { level10 } from '../src/levels/level10.js';
import { bedHeight, hasSea, plungeRange } from '../src/sim/plunge.js';
import { courseX, seaHeight } from '../src/sim/sea.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { DUCK } from '../src/sim/tuning.js';
import { SWIM_Y, landHeight, surfaceAt } from '../src/sim/world.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec; t += STEP) {
    s.update(STEP, typeof input === 'function' ? input(s) : { ...NO_INPUT, ...input });
    ev.push(...s.drainEvents());
  }
  return ev;
};
const kinds = (ev) => ev.map((e) => e.type);
/** Swimming in The Strait, with nobody about. */
const swimmer = (x = 9, z = -132) => {
  const s = new Sim(level1);
  s.cleared = 2;
  s.placePlayer({ x, z });
  run(s, 0.3);
  return s;
};

describe('diving from the surface', () => {
  it('goes down while Down is held, and no deeper than the sea floor', () => {
    const s = swimmer(), p = s.player;
    expect(p.swimming).toBe(true);
    const ev = run(s, 3, { rise: -1 });
    expect(kinds(ev)).toContain('plunge');
    expect(p.under).toBe(true);
    expect(p.y).toBeLessThan(-7);
    expect(p.y).toBeGreaterThanOrEqual(bedHeight(s.level, p.x, p.z));
  });
  it('floats back up when he lets go, and swims on', () => {
    const s = swimmer(), p = s.player;
    run(s, 1, { rise: -1 });
    const ev = run(s, 5);
    expect(ev.filter((e) => e.type === 'breach')).toMatchObject([{ leap: false }]);
    expect(p.under).toBe(false);
    expect(p.swimming).toBe(true);
    expect(p.y).toBeCloseTo(SWIM_Y, 1);
  });
  it('leaps clear of the water if he comes up fast', () => {
    const s = swimmer();
    run(s, 1.5, { rise: -1 });
    let top = -99;
    run(s, 2, (q) => ((top = Math.max(top, q.player.y)), { ...NO_INPUT, rise: 1 }));
    expect(top).toBeGreaterThan(0.5);
  });
  it('swims right under a floe, and only comes up past the edge of it', () => {
    // The floe at 1, -100 is 5.2 m across the middle.
    const s = swimmer(1, -107), p = s.player;
    run(s, 1, { rise: -1 });
    let crossed = false;
    run(s, 0.9, (q) => {
      const { roofed, hi } = plungeRange(q.level, p.x, p.z);
      if (roofed && p.under) crossed ||= p.y < hi + 1.5;
      return { ...NO_INPUT, moveZ: -1 };
    });
    expect(crossed).toBe(true);
    // Stopped underneath and trying to come up, the ice keeps him down.
    p.x = 1; p.z = -100;
    run(s, 1.5, { rise: 1 });
    expect(p.under).toBe(true);
    expect(p.y).toBeLessThan(-4);
  });
  it('comes out on the shore, never inside the land', () => {
    const s = swimmer(0, -176), p = s.player;
    Object.assign(s, { cleared: 3, active: false, enemies: [] });
    run(s, 0.8, { rise: -1 });
    run(s, 6, { rise: -1, moveZ: -1 });
    expect(p.under).toBe(false);
    expect(p.y).toBeGreaterThanOrEqual(landHeight(s.level, p.x, p.z) - 0.1);
    expect(p.grounded).toBe(true);
  });
  it('does nothing on dry land, or where the "water" is lava, snow or space', () => {
    const s = new Sim(level1);
    run(s, 1, { rise: -1 });
    expect(s.player.under).toBe(false);
    for (const L of LEVELS) if (L.fire || L.space || L.kind === 'slope' || L.kind === 'cave') expect(hasSea(L), L.name).toBe(false);
  });
  it('is out of reach of bullets, the laser and the orca landing on the ice', () => {
    const s = swimmer(), p = s.player;
    run(s, 1.5, { rise: -1 });
    p.invuln = 0;
    s.bolts.push({ id: 1, x: p.x, y: 1, z: p.z - 3, vx: 0, vy: -4, vz: 9, t: 0, damage: 10 });
    run(s, 0.8, { rise: -1 });
    expect(p.hp).toBe(100);
  });
  it('is not out of reach of a shark, who dives at him', () => {
    const s = swimmer(12, -112), p = s.player;
    const e = s.spawn({ type: 'shark', x: 12, z: -122 });
    run(s, 2, { rise: -1 });
    p.invuln = 0;
    Object.assign(e, { x: 12, z: -122, stun: 0 });
    Object.assign(e, { state: 'windup', t: 9 });
    let low = 9;
    run(s, 1.6, (q) => ((low = Math.min(low, e.state === 'leap' ? e.y : 9)), { ...NO_INPUT, rise: -1 }));
    expect(low).toBeLessThan(-5);
  });
  it('finds the icicle gun on the sea floor, and only by diving for it', () => {
    const s = swimmer(8, -132);
    run(s, 1);
    expect(s.weapons).not.toContain('icicle');
    run(s, 3, { rise: -1 });
    expect(s.weapons).toContain('icicle');
  });
});

describe('ducking a ride under the water', () => {
  const rider = (level, z) => {
    const s = new Sim(level);
    const board = s.pickups.find((o) => o.board);
    s.cleared = s.level.encounters.findIndex((e) => e.arena);
    s.placePlayer({ x: board.x, z: board.z });
    run(s, STEP * 2);
    expect(s.player.riding).toBe(true);
    Object.assign(s.player, { x: courseX(s.level, z), z, y: seaHeight(s.level, 0, z), takeoff: 99 });
    s.level.obstacles = [];
    s.level.ramps = [];
    s.level.spawns = [];
    s.drainEvents();
    return s;
  };
  it('takes the jet ski down, and bursts back out into the air', () => {
    const s = rider(level4, -120), p = s.player;
    run(s, 1, { rise: -1 });
    expect(p.under).toBe(true);
    expect(p.y).toBeLessThan(seaHeight(s.level, p.x, p.z) - 2.5);
    let top = 0;
    const ev = run(s, 1.2, (q) => ((top = Math.max(top, p.y - seaHeight(q.level, p.x, p.z))), NO_INPUT));
    expect(kinds(ev)).toContain('breach');
    expect(top).toBeGreaterThan(1);
    expect(p.under).toBe(false);
  });
  it('cannot stay down for ever', () => {
    const s = rider(level4, -120);
    const ev = run(s, DUCK.longest + 1.2, { rise: -1 });
    expect(kinds(ev)).toContain('breach');
  });
  it('passes under a lump of ice he would have crashed into', () => {
    const s = rider(level4, -120), p = s.player;
    run(s, 0.6, { rise: -1 });
    s.level.obstacles = [{ id: 5, kind: 'cover', x: p.x, z: p.z - 8, r: 2, y: -0.6, h: 3, hp: 50, maxHp: 50, w: 4 }];
    p.invuln = 0;
    run(s, 0.8, (q) => ({ ...NO_INPUT, rise: -1, moveX: Math.max(-1, Math.min(1, q.level.obstacles[0]?.x - p.x || 0)) }));
    expect(s.level.obstacles).toHaveLength(1);
    expect(p.hp).toBe(100);
  });
  it('dives the sea plane in off the waves, and out again', () => {
    const s = rider(level6, -200), p = s.player;
    p.y = seaHeight(s.level, p.x, p.z) + 0.2;
    run(s, 1, { rise: -1 });
    expect(p.under).toBe(true);
    run(s, 2.2, { rise: 1 });
    expect(p.under).toBe(false);
    expect(p.y).toBeGreaterThan(seaHeight(s.level, p.x, p.z) + 1);
  });
  it('ducks the surfboard through the wave', () => {
    const s = new Sim(level10), p0 = s.pickups.find((o) => o.board);
    s.placePlayer({ x: p0.x, z: p0.z });
    run(s, 3);
    const p = s.player;
    expect(p.riding).toBe(true);
    const ev = run(s, 1, { rise: -1 });
    expect(kinds(ev)).toContain('plunge');
    expect(p.under).toBe(true);
    run(s, 1.5);
    expect(p.under).toBe(false);
    expect(Number.isFinite(p.y)).toBe(true);
  });
});

describe('under the ice he walks on', () => {
  /** Breaks through the snow where he stands, as three hard landings do, and drops in. */
  const breakIn = (level, x, z) => {
    const s = new Sim(level);
    if (s.level.spawns) s.level.spawns = [];
    s.pickups = s.pickups.filter((o) => o.gear !== 'skates'); // (which would keep him at the jetty)
    s.placePlayer({ x, z });
    expect(surfaceAt(s.level, x, z).kind).toBe('land');
    for (let i = 0; i < 3; i++) s.crackAt(x, z);
    run(s, 0.6);
    expect(s.player.swimming).toBe(true);
    return s;
  };
  // Every level where the snow is over the sea: at the start, as a player would try it.
  const places = LEVELS.filter(hasSea).flatMap((L) => [[2, 6], [-5, 10], [3, 0]].map(([x, z]) => [L.name, L, x, L.run ? z - 24 : z]));
  it.each(places)('%s: dives through a hole in the ice, down to the sea floor', (_, L, x, z) => {
    const s = breakIn(L, x, z), p = s.player;
    const ev = run(s, 2, { rise: -1 });
    expect(kinds(ev)).toContain('plunge');
    expect(p.under).toBe(true);
    expect(p.y).toBeLessThan(-5);
    // Let go, he floats back up into the hole.
    run(s, 4);
    expect(p.under).toBe(false);
    expect(p.swimming).toBe(true);
  });
  it('dives through a hole right at the edge too, even where there is little water', () => {
    let tried = 0;
    for (let z = -20; z > -200; z -= 1.5) {
      const s = new Sim(level1);
      if (surfaceAt(s.level, 2, z).kind !== 'land') continue;
      s.cleared = 9;
      s.placePlayer({ x: 2, z });
      s.openHole(2, z, 1.9);
      run(s, 0.6);
      tried++;
      expect(kinds(run(s, 1, { rise: -1 })), `z ${z}`).toContain('plunge');
      expect(s.player.under, `z ${z}`).toBe(true);
    }
    expect(tried).toBeGreaterThan(5);
  });
  it('swims about beneath the ice, which keeps him down until he butts up through it', () => {
    const s = breakIn(level1, 2, 6), p = s.player;
    run(s, 1.5, { rise: -1 });
    run(s, 1, { moveZ: 1 });
    run(s, 2);
    expect(p.under).toBe(true);
    expect(surfaceAt(s.level, p.x, p.z).kind).toBe('land');
    expect(p.y).toBeCloseTo(-4.3, 1);
    const ev = run(s, 2, { rise: 1 });
    expect(kinds(ev)).toContain('hole');
    expect(ev.find((e) => e.type === 'breach')).toMatchObject({ leap: true });
    expect(p.under).toBe(false);
    expect(p.y).toBeGreaterThan(-1.2);
  });
  it('still gets out when the hole has frozen over above him', () => {
    const s = breakIn(level1, 2, 6), p = s.player;
    run(s, 18, { rise: -1 });
    expect(s.level.holes).toHaveLength(0);
    expect(p.under).toBe(true);
    run(s, 2, { rise: 1 });
    expect(p.under).toBe(false);
  });
  it('is always between the floor and the ice, wherever he swims', () => {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, -0.7], [-0.7, 0.7]]) {
      const s = breakIn(level1, 2, 6), p = s.player;
      run(s, 1.5, { rise: -1 });
      run(s, 7, (q) => {
        if (p.under && p.below) {
          const r = plungeRange(q.level, p.x, p.z, true);
          expect(r.lo).toBeLessThan(r.hi);
          expect(p.y).toBeGreaterThanOrEqual(r.lo - 0.05);
        }
        return { ...NO_INPUT, moveX: dx, moveZ: dz };
      });
      run(s, 2, { rise: 1 });
      expect(p.under).toBe(false);
    }
  });
  it('is out of reach of a wolf on the ice above', () => {
    const s = breakIn(level1, 2, 6), p = s.player;
    run(s, 1.5, { rise: -1 });
    run(s, 0.8, { moveZ: 1 });
    p.invuln = 0;
    const e = s.spawn({ type: 'wolf', x: p.x, z: p.z });
    run(s, 4, () => { if (e.state !== 'lunge') Object.assign(e, { state: 'lunge', t: 0, hit: false }); Object.assign(e, { x: p.x, z: p.z }); return { ...NO_INPUT, rise: -1 }; });
    expect(p.hp).toBe(100);
  });
});
