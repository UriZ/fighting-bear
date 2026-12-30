import { describe, expect, it } from 'vitest';
import { level2 } from '../src/levels/level2.js';
import { level4 } from '../src/levels/level4.js';
import { botInput } from '../src/sim/bot.js';
import { bodyDist } from '../src/sim/seabeasts.js';
import { courseX, laneHalf, rideHeight, roughness, seaHeight } from '../src/sim/sea.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { ENEMY, JET, WHALE } from '../src/sim/tuning.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec; t += STEP) {
    s.update(STEP, typeof input === 'function' ? input(s) : { ...NO_INPUT, ...input });
    ev.push(...s.drainEvents());
  }
  return ev;
};
/** On the jet ski at `z`, with nothing about. */
const rider = (z = -90, empty = true) => {
  const s = new Sim(level4);
  s.cleared = 1;
  s.placePlayer({ x: 0, z: -72 });
  run(s, STEP);
  Object.assign(s.player, { x: courseX(s.level, z), z, y: seaHeight(s.level, 0, z) });
  if (empty) {
    s.level.obstacles = [];
    s.level.ramps = [];
    s.level.spawns = [];
  }
  s.drainEvents();
  return s;
};
/** In the arena with the whale. */
const arena = () => {
  const s = rider(-880);
  run(s, 0.5);
  s.player.invuln = 0;
  return { s, w: s.enemies.find((e) => e.type === 'whale') };
};

describe('the course', () => {
  it('ramps, bergs and growlers never overlap, and there is always a way through', () => {
    const things = [...level4.ramps.map((r) => ({ x: r.x, z0: r.z, z1: r.z - r.len, w: r.w / 2 })), ...[...level4.bergs, ...level4.obstacles].map((o) => ({ x: o.x, z0: o.z + o.r, z1: o.z - o.r, w: o.r }))];
    for (const a of things)
      for (const b of things) {
        if (a === b || a.z1 > b.z0 || b.z1 > a.z0) continue;
        expect(Math.abs(a.x - b.x), `${JSON.stringify(a)} ${JSON.stringify(b)}`).toBeGreaterThan(a.w + b.w);
      }
    for (let z = -80; z > -880; z -= 1) {
      let gap = 0, best = 0;
      for (let x = -level4.halfWidth; x <= level4.halfWidth; x += 0.25) best = Math.max(best, (gap = level4.bergs.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 0.8) ? 0 : gap + 0.25));
      expect(best, `at ${z}`).toBeGreaterThan(6);
    }
  });
  it('no iceberg wall stands in the lane, and the lane opens out for the whale', () => {
    const s = new Sim(level4);
    for (const b of s.level.obstacles.filter((o) => o.kind === 'berg').slice(level4.bergs.length)) expect(Math.abs(b.x - courseX(s.level, b.z)) - b.r).toBeGreaterThan(laneHalf(s.level, b.z));
    const a = level4.encounters.at(-1).arena;
    expect(laneHalf(s.level, a.z)).toBe(a.r);
    expect(laneHalf(s.level, -500)).toBe(level4.halfWidth);
  });
  it('the sea is flat for swimming and at the far shore, and rolls in between', () => {
    for (const z of [0, -60, level4.rideEnd]) expect(roughness(level4, z)).toBe(0);
    expect(roughness(level4, -400)).toBe(1);
  });
});

describe('finding the jet ski', () => {
  it('comes to him, so he never gets past without it', () => {
    const s = new Sim(level4);
    s.cleared = 1;
    s.placePlayer({ x: 11, z: -66 });
    for (let i = 0; i < 360 && !s.player.riding; i++) {
      s.update(STEP, { ...NO_INPUT, moveZ: -1 });
      expect(s.player.z).toBeGreaterThan(-76);
    }
    expect(s.player.riding).toBe(true);
  });
});

describe('the ride', () => {
  it('follows the waves and steers', () => {
    const s = rider(-200);
    run(s, 3);
    expect(Math.abs(s.player.y - rideHeight(s.level, s.player.x, s.player.z))).toBeLessThan(1.2);
    const x = s.player.x - courseX(s.level, s.player.z);
    run(s, 0.6, { moveX: 1 });
    expect(s.player.x - courseX(s.level, s.player.z)).toBeGreaterThan(x + 2);
  });
  it('bounces off a great berg, and cannot be stuck behind it', () => {
    const s = rider(-200);
    const x = courseX(s.level, -215);
    s.level.obstacles = [{ id: 1, kind: 'berg', x, z: -215, r: 3.5, w: 8, h: 8, y: -1, hp: 100, maxHp: 100 }];
    s.player.invuln = 0;
    const ev = run(s, 4);
    expect(ev.some((e) => e.type === 'bump')).toBe(true);
    expect(s.player.hp).toBe(100 - JET.bump);
    expect(s.player.z).toBeLessThan(-222);
    expect(s.level.obstacles.length).toBe(1);
  });
  it('sharks race alongside, leap across his bow, and hit only if he holds his line', () => {
    const leap = (input) => {
      const s = rider(-200);
      s.player.invuln = 0;
      const e = s.spawn({ type: 'shark', x: s.player.x + 7, z: s.player.z - 4 });
      Object.assign(e, { y: -0.5, wait: 0.5, side: 1 });
      let hit = false, leapt = false;
      for (let i = 0; i < 60 * 5 && !leapt; i++) {
        run(s, STEP, e.state === 'leap' ? input : {});
        leapt = hit || (e.hit && (hit = true)) || (e.state === 'circle' && e.side === -1);
      }
      expect(leapt).toBe(true);
      return hit;
    };
    expect(leap({})).toBe(true);
    expect(leap({ dash: true, moveX: -1 })).toBe(false);
  });
  it('raiders fire at him and can hit at full speed', () => {
    const s = rider(-200);
    const e = s.spawn({ type: 'raider', x: s.player.x + 8, z: s.player.z - 5 });
    Object.assign(e, { y: -0.5, wait: 0.1 });
    const ev = run(s, 4);
    expect(ev.filter((v) => v.type === 'bolt').length).toBeGreaterThanOrEqual(3);
    expect(ev.some((v) => v.type === 'hurt')).toBe(true);
  });
  it('what he leaves behind is gone without counting', () => {
    const s = rider(-200);
    s.spawn({ type: 'shark', x: 0, z: -175 });
    run(s, STEP * 2);
    expect(s.enemies.length).toBe(0);
    expect(s.stats.kills).toBe(0);
  });
  it('falling on the way puts him back on the jet ski', () => {
    const s = rider(-310);
    run(s, STEP);
    s.player.invuln = 0;
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.player.riding).toBe(true);
    expect(s.player.z).toBeCloseTo(-290, 0);
  });
  it.each([['snowboard', level2, -60], ['jet ski', level4, -100]])('falling before the first checkpoint leaves the %s where he can find it', (_, level, z) => {
    const s = new Sim(level);
    s.cleared = level === level4 ? 1 : 0;
    s.placePlayer({ x: 0, z: level.board.z });
    run(s, STEP);
    expect(s.player.riding).toBe(true);
    s.player.z = z;
    s.player.invuln = 0;
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.player.riding).toBe(false);
    expect(s.pickups.some((o) => o.board)).toBe(true);
  });
});

describe('Leviathan', () => {
  const until = (s, w, state, max = 30) => {
    const ev = [];
    for (let t = 0; t < max && w.state !== state; t += STEP) {
      s.player.invuln = 1;
      ev.push(...run(s, STEP, { moveX: 1 }));
    }
    expect(w.state).toBe(state);
    s.player.invuln = 0;
    return ev;
  };
  it('steering is free in his water, and he cannot leave it', () => {
    const { s } = arena();
    s.enemies[0].hp = 0;
    s.enemies[0].state = 'x';
    s.active = true;
    s.enemies = [s.spawn({ type: 'shark', x: 0, z: -960 })];
    Object.assign(s.player, { x: 0, z: -932, vx: 0, vz: 0 });
    run(s, 3, { moveZ: 1 });
    expect(s.player.z).toBeGreaterThan(-910);
    run(s, 6, { moveX: 1 });
    expect(Math.hypot(s.player.x, s.player.z + 932)).toBeLessThan(44);
  });
  it('is long: shots and claws land on his tail as well as his head', () => {
    const { s, w } = arena();
    Object.assign(w, { x: 0, z: -930, yaw: Math.PI / 2, y: -0.5 });
    Object.assign(s.player, { x: 5.5, z: -915, yaw: Math.PI });
    expect(s.alongRay(0, -1, 30, 0.1).length).toBe(1);
    s.player.x = 12;
    expect(s.alongRay(0, -1, 30, 0.1).length).toBe(0);
    expect(bodyDist(w, 6, -930)).toBeCloseTo(0);
    expect(bodyDist(w, ENEMY.whale.half + 3, -930)).toBeCloseTo(3);
  });
  it('blows ice into the air that lands where it was marked', () => {
    const { s, w } = arena();
    until(s, w, 'spout');
    const ev = run(s, 4.5, { moveX: 1 });
    const marks = ev.filter((e) => e.type === 'mark' && e.r === WHALE.bombRadius), falls = ev.filter((e) => e.type === 'iceFall');
    expect(falls.length).toBe(5);
    falls.forEach((f, i) => expect(Math.hypot(f.x - marks[i].x, f.z - marks[i].z)).toBeLessThan(0.01));
  });
  it('bursts out where his shadow stopped: staying hurts, leaving does not', () => {
    const burst = (stay) => {
      const { s, w } = arena();
      until(s, w, 'mark');
      for (let i = 0; i < 600 && !w.fixed; i++) run(s, STEP);
      Object.assign(s.player, { x: w.x + (stay ? 0 : 12), z: w.z, vx: 0, vz: 0, invuln: 0, hp: 100 });
      s.level.obstacles = [];
      for (let i = 0; i < 600 && w.state !== 'tired'; i++) {
        if (stay || w.state === 'mark') Object.assign(s.player, { x: w.state === 'mark' ? w.x + (stay ? 0 : 12) : s.player.x, z: w.state === 'mark' ? w.z : s.player.z });
        run(s, STEP, stay ? {} : { moveX: 1 });
      }
      return 100 - s.player.hp;
    };
    expect(burst(true)).toBeGreaterThanOrEqual(WHALE.burstDamage);
    expect(burst(false)).toBe(0);
  });
  it('his wave can be jumped', () => {
    const wave = (jump) => {
      const { s, w } = arena();
      Object.assign(w, { state: 'tired', t: -9, x: 0, z: -932, wx: 0, wz: -932, wave: 3, waveHit: false });
      Object.assign(s.player, { x: 18, z: -932, invuln: 0 });
      run(s, 2, () => ({ ...NO_INPUT, jump: jump && w.wave > 0 && Math.abs(Math.hypot(s.player.x, s.player.z + 932) - w.wave) < 3 }));
      return 100 - s.player.hp;
    };
    expect(wave(false)).toBe(WHALE.waveDamage);
    expect(wave(true)).toBe(0);
  });
  it('charges, and is easier to hurt while he gets his breath back', () => {
    const { s, w } = arena();
    until(s, w, 'ram');
    expect(Math.hypot(w.x, w.z + 932)).toBeLessThan(48);
    w.state = 'circle';
    s.damage(w, 100);
    const a = w.maxHp - w.hp;
    w.state = 'tired';
    s.damage(w, 100);
    expect(w.maxHp - w.hp - a).toBeCloseTo(150);
  });
  it('calls two orcas at half strength, once', () => {
    const { s, w } = arena();
    s.damage(w, w.hp * 0.6);
    run(s, 1);
    expect(s.enemies.filter((e) => e.type === 'raider').length).toBe(2);
  });
  it('losing to him starts the fight again, on the jet ski', () => {
    const { s } = arena();
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.player.riding).toBe(true);
    expect(s.active).toBe(false);
    const ev = run(s, 4);
    expect(ev.some((e) => e.type === 'encounter' && e.id === 'whale')).toBe(true);
  });
});

describe('the chase', () => {
  it('is followed by chasers who soon attack', () => {
    const s = rider(-140, false);
    s.update(STEP, NO_INPUT);
    const ev = run(s, 4);
    expect(ev.some((e) => e.type === 'windup')).toBe(true);
  });
});

describe('the whole level', () => {
  for (const seed of [1, 2, 3, 4])
    it(`can be finished, seed ${seed}`, () => {
      const s = new Sim(level4, { seed });
      for (let i = 0; i < 60 * 400 && s.phase !== 'won'; i++) {
        s.update(STEP, botInput(s));
        s.drainEvents();
        expect(Number.isFinite(s.player.x + s.player.y + s.player.z + (s.player.heading ?? 0))).toBe(true);
        if (s.phase === 'dead') s.respawn();
      }
      if (process.env.LOG) console.log(seed, s.stats, s.score, s.phase, s.player.z);
      expect(s.phase).toBe('won');
      expect(s.player.riding).toBe(false);
      expect(s.stats.deaths).toBeLessThan(6);
      expect(s.time).toBeLessThan(140);
    }, 30000);
});
