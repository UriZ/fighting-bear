import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { MOONWAY, level13 } from '../src/levels/level13.js';
import { botInput } from '../src/sim/bot.js';
import { climb, parkLander } from '../src/sim/moon.js';
import { LIFT, moonHeight, rilleAt } from '../src/sim/moonland.js';
import { mount } from '../src/sim/ride.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { courseX } from '../src/sim/slope.js';
import { BUGGY, MOON, MOTHER } from '../src/sim/tuning.js';
import { gravityAt, landHeight } from '../src/sim/world.js';
import { moonSky } from '../src/view/moonworld.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    s.update(STEP, { ...NO_INPUT, ...(typeof input === 'function' ? input(s, t) : input) });
    ev.push(...s.drainEvents());
  }
  return ev;
};
const until = (s, f, input = {}, max = 60) => {
  const ev = [];
  for (let t = 0; t < max && !f(s); t += STEP) ev.push(...run(s, STEP, input));
  expect(f(s), 'got there in time').toBeTruthy();
  return ev;
};
const named = (ev, type) => ev.filter((e) => e.type === type);
/** Just strapped in on the pad. */
const aboard = () => {
  const s = new Sim(level13);
  s.placePlayer({ x: 0, z: MOONWAY.pad + 2 });
  until(s, (q) => q.player.voyage, { moveZ: -1 }, 5);
  return s;
};
/** In the lander, coming down. */
const falling = () => {
  const s = aboard();
  s.level.debris = [];
  until(s, (q) => q.player.voyage.phase === 'down', botInput, 90);
  s.drainEvents();
  return s;
};
/** In the buggy at `z`, `cleared` fights behind him, with nobody about. */
const driving = (z = -1010, cleared = 1) => {
  const s = new Sim(level13);
  s.pickups = [];
  s.cleared = cleared;
  s.spawned = 999;
  s.level.obstacles = [];
  parkLander(s, { x: 0, z: MOONWAY.land });
  s.placePlayer({ x: courseX(s.level, z), z });
  mount(s);
  s.drainEvents();
  return s;
};
/** Under the Mother Ship. */
const mothership = () => {
  const s = driving(-1735, 2);
  until(s, (q) => q.enemies.some((e) => e.type === 'mother' && e.state === 'circle'), { moveZ: -1 }, 20);
  return s;
};

describe('Bear on the Moon', () => {
  for (const seed of [31, 32, 33]) it(`is the last level, and can be won (seed ${seed})`, () => {
    expect(LEVELS.at(-1)).toBe(level13);
    const s = new Sim(level13, { seed });
    const ev = run(s, 300, (q) => (q.phase === 'dead' && q.respawn(), botInput(q)));
    expect(s.phase).toBe('won');
    expect(s.player.riding).toBe(false);
    expect(named(ev, 'cleared')).toHaveLength(3);
    expect(named(ev, 'touchdownMoon')).toHaveLength(1);
    expect(s.stats.time).toBeGreaterThan(90);
  }, 30000);
});

describe('getting there', () => {
  it('counts down, lifts off, drops the bottom half and reaches space', () => {
    const s = aboard(), ev = until(s, (q) => q.player.voyage.phase === 'cruise');
    expect(named(ev, 'countdown').map((e) => e.n)).toEqual([3, 2, 1, 0].slice(-named(ev, 'countdown').length));
    expect(ev.findIndex((e) => e.type === 'staging')).toBeLessThan(ev.findIndex((e) => e.type === 'space'));
    expect(climb(0)).toBe(0);
    for (let t = 0; t < 11; t += 0.1) expect(climb(t + 0.1)).toBeGreaterThanOrEqual(climb(t));
  });
  it('the ship blows once, and then she pulls to one side', () => {
    const s = aboard(), ev = until(s, (q) => q.player.voyage.phase === 'swing');
    expect(named(ev, 'bang')).toHaveLength(1);
    expect(s.player.hp).toBeGreaterThan(0);
    // Let go of the stick and she misses rings that a steady paw gets.
    const t = aboard(), steered = until(t, (q) => q.player.voyage.phase === 'swing', botInput);
    expect(named(steered, 'guide').length).toBeGreaterThan(named(ev, 'guide').length + 2);
  });
  it('a soft landing in the ring is perfect; just falling hurts, but never ends the trip', () => {
    const soft = falling(), a = named(until(soft, (q) => q.player.voyage.phase === 'landed', botInput), 'touchdownMoon')[0];
    expect(a.grade).not.toBe('hard');
    expect(a.points).toBeGreaterThan(0);
    const s = falling();
    s.player.hp = 5;
    const b = named(until(s, (q) => q.player.voyage.phase === 'landed'), 'touchdownMoon')[0];
    expect(b.grade).toBe('hard');
    expect(s.phase).toBe('playing');
    expect(s.player.hp).toBeGreaterThan(0);
  });
  it('holding the engine all the way neither flies off nor hangs for ever', () => {
    const s = falling();
    run(s, 8, { rise: 1 });
    expect(s.player.y - landHeight(s.level, s.player.x, s.player.z)).toBeLessThan(MOON.height + 8);
    until(s, (q) => !q.player.voyage, {}, 30);
    expect(s.player.riding).toBe(false);
    expect(Math.hypot(s.player.x - s.lander.x, s.player.z - s.lander.z)).toBeGreaterThan(2.5);
  });
  it('the sky goes from the pad to the Moon without a jump on the way out', () => {
    let was = moonSky({ stage: 'cruise', z: MOONWAY.out });
    for (let z = MOONWAY.out; z > MOONWAY.far; z -= 2) {
      const now = moonSky({ stage: 'cruise', z });
      expect(now.moon.size).toBeGreaterThanOrEqual(was.moon.size);
      expect(now.moon.size - was.moon.size).toBeLessThan(0.02);
      was = now;
    }
    // Round the far side it carries on from the size it had.
    const swing = moonSky({ stage: 'swing', t: 0, z: MOONWAY.far });
    expect(swing.moon.size).toBeCloseTo(was.moon.size, 1);
    expect(moonSky({ stage: 'pad' }).earthSky).toBe(1);
    expect(moonSky({ stage: 'moon' }).earthSky).toBe(0);
  });
});

describe('low gravity', () => {
  it('on foot he jumps far higher than at home', () => {
    const top = (z) => {
      const s = new Sim(level13);
      s.pickups = [];
      s.cleared = z < -800 ? 1 : 0;
      s.placePlayer({ x: 0, z });
      const y0 = s.player.y;
      let best = 0;
      run(s, 0.05, { jump: true });
      for (let i = 0; i < 300; i++) {
        run(s, STEP);
        best = Math.max(best, s.player.y - y0);
      }
      return best;
    };
    expect(gravityAt(level13, 0)).toBeGreaterThan(gravityAt(level13, -1000) * 2);
    expect(top(-1010)).toBeGreaterThan(top(30) * 2);
  });
  it('every ramp throws the buggy a long way, and it always comes down', () => {
    for (const k of level13.moon.kicks) {
      const s = driving(k.z + 26, k.z < -1330 ? 2 : 1), p = s.player;
      p.x = courseX(s.level, p.z) + k.x;
      let up = 0, ev = [];
      for (let i = 0; i < 60 * 9; i++) {
        ev.push(...run(s, STEP, { moveX: Math.max(-1, Math.min(1, (courseX(s.level, p.z) + k.x - p.x) * (p.z > k.z - k.len ? 0.3 : 0))) }));
        up = Math.max(up, p.y - landHeight(s.level, p.x, p.z));
        if (p.z < k.z - k.len - 20 && p.grounded) break;
      }
      expect(up, `ramp at ${k.z}`).toBeGreaterThan(2.5);
      expect(p.grounded, `down again after ${k.z}`).toBe(true);
    }
  });
  it('the ramps carry him right over the rilles, without touching a key', () => {
    for (const r of level13.moon.rilles) {
      const s = driving(r.z + 60, r.z < -1330 ? 2 : 1);
      const ev = until(s, (q) => q.player.z < r.z - r.w, {}, 12);
      expect(named(ev, 'jetOut'), `rille at ${r.z}`).toHaveLength(0);
    }
  });
  it('and if he does fall in, the rockets bring him out', () => {
    const r = level13.moon.rilles[0], s = driving(r.z);
    expect(rilleAt(s.level, s.player.x, r.z)).toBeGreaterThan(5);
    Object.assign(s.player, { y: landHeight(s.level, s.player.x, r.z) + 1, vy: 0, grounded: false });
    const ev = until(s, (q) => q.player.z < r.z - r.w, {}, 12);
    expect(named(ev, 'jetOut').length).toBeGreaterThan(0);
    expect(s.phase).toBe('playing');
  });
  it('a direction held in a big jump is a trick', () => {
    const k = level13.moon.kicks[1], s = driving(k.z + 26, k.z < -1330 ? 2 : 1);
    const ev = until(s, (q) => q.player.z < k.z - 80, (q) => ({ moveZ: q.player.grounded ? 0 : 1 }), 14);
    expect(named(ev, 'trick').some((e) => /flip/i.test(e.name))).toBe(true);
  });
  it('the ground is above nought everywhere, so nothing takes it for sea', () => {
    for (let z = level13.moon.from; z > level13.home.z; z -= 3) for (let x = -20; x <= 20; x += 4) {
      if (rilleAt(level13, courseX(level13, z) + x, z) > 0) continue;
      expect(moonHeight(level13, courseX(level13, z) + x, z)).toBeGreaterThan(0.2);
    }
    expect(LIFT).toBeGreaterThan(3);
  });
});

describe('the Moon people', () => {
  it('are run over by the buggy', () => {
    const s = driving(-1010), p = s.player;
    run(s, 1);
    const e = s.spawn({ type: 'green', x: p.x, z: p.z - 9 });
    const ev = run(s, 1.2);
    expect(named(ev, 'ram').some((q) => q.id === e.id)).toBe(true);
    expect(e.hp).toBeLessThanOrEqual(0);
  });
  it('she takes turns with everything she has, and gets angry half way', () => {
    const s = mothership(), seen = new Set(), her = s.enemies.find((e) => e.type === 'mother');
    for (let i = 0; i < 60 * 45; i++) {
      run(s, STEP, { moveX: Math.sin(i / 50), moveZ: Math.cos(i / 50) });
      s.player.hp = 100;
      seen.add(her.state);
      if (i === 60 * 25) her.hp = her.maxHp * 0.45;
    }
    for (const st of ['circle', 'windup', 'beam', 'bombs', 'slam', 'tired']) expect(seen.has(st), st).toBe(true);
  });
  it('her ring of light can be jumped', () => {
    const go = (jump) => {
      const s = mothership(), her = s.enemies.find((e) => e.type === 'mother'), p = s.player;
      s.bolts = [];
      Object.assign(her, { state: 'tired', t: 0, wave: 4, wx: her.x, wz: her.z, x: p.x + 14, z: p.z, stun: 0 });
      Object.assign(her, { wx: her.x, wz: her.z });
      Object.assign(p, { vx: 0, vz: 0, invuln: 0 });
      const hp = p.hp;
      let leapt = false;
      run(s, 1.4, () => {
        const near = 14 - (her.wave ?? 99) < 3 && !leapt;
        if (near) leapt = true;
        return { jump: jump && near };
      });
      return hp - p.hp;
    };
    expect(go(false)).toBeGreaterThanOrEqual(MOTHER.waveDamage * 0.5);
    expect(go(true)).toBe(0);
  });
});

describe('starting again', () => {
  const die = (s) => {
    s.player.invuln = 0;
    s.hurtPlayer(1e4, { x: s.player.x, z: s.player.z + 1 });
    expect(s.phase).toBe('dead');
    s.respawn();
    run(s, 0.5);
  };
  it('in each fight he is back at that fight, on foot or in the buggy, never back in the rocket', () => {
    level13.encounters.forEach((e, i) => {
      const s = driving(e.checkpoint.z, i);
      if (i === 0) Object.assign(s.player, { riding: false, buggy: false });
      s.placePlayer(e.checkpoint);
      if (e.mounted) mount(s);
      until(s, (q) => q.active, { moveZ: -1 }, 20);
      die(s);
      expect(s.phase).toBe('playing');
      expect(Math.abs(s.player.z - e.checkpoint.z), e.id).toBeLessThan(25);
      expect(!!s.player.buggy, e.id).toBe(!!e.mounted);
      expect(s.player.voyage ?? null).toBe(null);
    });
  });
  it('beaten on the road, he is back on the road', () => {
    const s = driving(-1010);
    s.spawned = 0;
    until(s, (q) => q.player.z < -1240, { moveZ: -1 }, 40);
    die(s);
    expect(s.player.z).toBeLessThan(-900);
    expect(s.player.buggy).toBe(true);
  });
});

describe('arriving', () => {
  it('however fast or high he comes, he gets out in front of the dome', () => {
    for (const vy of [0, 9]) {
      const s = driving(level13.rideEnd + 10, 3);
      Object.assign(s.player, { vy, vz: -BUGGY.boost, y: s.player.y + (vy ? 2 : 0), grounded: !vy, airLeft: vy ? 3 : 0 });
      until(s, (q) => !q.player.riding, { jump: true, dash: true, moveZ: -1 }, 8);
      expect(s.player.z).toBeGreaterThan(level13.home.z + 12);
      expect(s.phase).toBe('playing');
    }
  });
});
