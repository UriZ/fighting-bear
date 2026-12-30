import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { botInput } from '../src/sim/bot.js';
import { diveRange, roofAt, seaHalf } from '../src/sim/dive.js';
import { COURSE, onWall, pipeMid } from '../src/sim/drain.js';
import { level14 } from '../src/levels/level14.js';
import { DIVE, DRAIN, DUCK_BOSS, ENEMY, FIZZ, PLAYER } from '../src/sim/tuning.js';

const run = (sim, seconds, input = {}) => {
  const fn = typeof input === 'function' ? input : () => ({ ...NO_INPUT, ...input });
  for (let i = 0; i < seconds * 60 && sim.phase === 'playing'; i++) sim.update(STEP, fn(sim));
};
/** Run until `until`, at most `seconds`. @returns whether it happened */
const wait = (s, seconds, until, input) => {
  for (let i = 0; i < seconds * 60; i++) {
    if (until(s)) return true;
    run(s, STEP, input);
  }
  return until(s);
};
const seen = (s, type) => s.drainEvents().filter((e) => e.type === type);
/** In the water at the bottom, with nothing else going on. */
const swimmer = (z = 0) => {
  const s = new Sim(level14, { seed: 4 });
  s.player.voyage = null;
  s.pickups = [];
  s.level.obstacles = [];
  s.placePlayer({ x: 0, z });
  s.player.invuln = 0;
  return s;
};
/** The last fight, with the duck alone in it. */
const duel = () => {
  const s = swimmer(-224);
  s.cleared = 3;
  s.placePlayer({ x: 0, z: -232 });
  expect(wait(s, 4, () => s.enemies.length > 0)).toBe(true);
  const e = s.enemies.find((o) => o.type === 'duck');
  Object.assign(e, { x: 0, z: -250, t: 0, wait: 99 });
  s.player.invuln = 0;
  s.drainEvents();
  return [s, e];
};

describe('down the drain', () => {
  it('bath, plug, pipe, sea: in that order, and nobody has to press anything', () => {
    const s = new Sim(level14, { seed: 4 });
    expect(s.player.voyage.phase).toBe('tub');
    const phases = [];
    expect(wait(s, 40, () => {
      const k = s.player.voyage?.phase;
      if (k && k !== phases.at(-1)) phases.push(k);
      return !k;
    })).toBe(true);
    expect(phases).toEqual(['tub', 'pipe', 'drop']);
    expect(s.drainEvents().map((e) => e.type).filter((t) => ['gurgle', 'plug', 'pipe', 'splashIn', 'dived'].includes(t))).toEqual(['gurgle', 'plug', 'pipe', 'splashIn', 'dived']);
    const p = s.player, [lo, hi] = diveRange(level14, p.x, p.z);
    expect(p.y).toBeGreaterThanOrEqual(lo);
    expect(p.y).toBeLessThanOrEqual(hi);
    expect(p.hp).toBeGreaterThan(0);
  });
  it('jump pulls the plug early, once', () => {
    const s = new Sim(level14, { seed: 4 });
    run(s, DRAIN.skip + 0.3, { jump: true });
    expect(s.player.voyage.popped).toBe(true);
    run(s, 2, { jump: true });
    expect(seen(s, 'plug')).toHaveLength(1);
  });
  it('he steers right with right, all the way round the wall, and never leaves it', () => {
    const s = new Sim(level14, { seed: 4 });
    wait(s, 20, () => s.player.voyage.phase === 'pipe');
    let far = 0;
    wait(s, 30, () => {
      const p = s.player, v = p.voyage;
      if (v?.phase !== 'pipe') return true;
      if (v.t > 0.1) {
        const m = pipeMid(v.s);
        expect(Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z)).toBeCloseTo(DRAIN.bore - 0.55, 3);
      }
      if (v.t < 0.6) far = Math.max(far, v.a);
      return false;
    }, { moveX: 1 });
    expect(far).toBeGreaterThan(0.3);
  });
  it('pearls are worth points and lime costs him, but the pipe can\'t kill him', () => {
    const chase = (lime) => {
      const s = new Sim(level14, { seed: 4 });
      wait(s, 20, () => s.player.voyage.phase === 'pipe');
      const from = s.score;
      s.player.hp = 40;
      wait(s, 30, () => {
        const v = s.player.voyage;
        if (v?.phase !== 'pipe') return true;
        const o = COURSE.find((q) => q.s > v.s && !!q.lime === lime);
        if (o) v.a = o.a;
        return false;
      });
      return { got: s.score - from, hp: s.player.hp, n: seen(s, lime ? 'lime' : 'pearl').length };
    };
    const good = chase(false), bad = chase(true);
    expect(good.n).toBe(COURSE.filter((o) => !o.lime).length);
    expect(good.got).toBeGreaterThanOrEqual(good.n * DRAIN.points);
    expect(good.hp).toBeGreaterThan(40);
    expect(bad.n).toBeGreaterThan(3);
    expect(bad.hp).toBeGreaterThanOrEqual(20);
  });
  it('the pipe is nowhere near the sea or the tub, and bends gently', () => {
    for (let s = 0; s < DRAIN.pipe; s += 2) {
      const a = pipeMid(s), b = pipeMid(s + 2);
      expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(3);
      expect(a.y > level14.ceiling + DRAIN.bore || a.z > level14.maxZ + 20, `${s}`).toBe(true);
    }
    expect(onWall(30, 0).y).toBeLessThan(pipeMid(30).y);
  });
  it('after a fall he starts again in the sea, not in the bath', () => {
    const s = swimmer();
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.player.voyage).toBeFalsy();
  });
});

describe('the sea at the bottom of the pipe', () => {
  it('has room to swim, and nobody starts inside a tower', () => {
    const spots = [level14.start, level14.home, ...level14.pickups.filter((o) => !o.carrier), ...level14.encounters.flatMap((e) => [e.checkpoint, ...e.waves.flat()])];
    for (const q of spots) {
      const [lo, hi] = diveRange(level14, q.x, q.z);
      expect(hi - lo, `${q.x},${q.z}`).toBeGreaterThan(7);
      for (const o of level14.obstacles) expect(Math.hypot(q.x - o.x, q.z - o.z), `${q.x},${q.z}`).toBeGreaterThan(o.r + 2);
    }
  });
  it('checkpoints and waves are on the right side of their gates', () => {
    let last = level14.start.z;
    for (const e of level14.encounters) {
      expect(e.checkpoint.z).toBeLessThan(last);
      expect(e.checkpoint.z).toBeGreaterThan(e.triggerZ);
      for (const w of e.waves.flat()) expect(w.z).toBeGreaterThan(e.gateZ + 1);
      last = e.gateZ;
    }
    expect(level14.home.z).toBeLessThan(last);
  });
});

describe('what lives in the bath', () => {
  it('a shrimp comes in three flicks, and the last one is straight at him', () => {
    const s = swimmer(), e = s.spawn({ type: 'shrimp', x: 0, z: -11 });
    Object.assign(e, { state: 'windup', t: 0 });
    expect(wait(s, 4, () => s.player.hp < PLAYER.hp)).toBe(true);
    expect(seen(s, 'flick').length).toBe(ENEMY.shrimp.flicks);
  });
  it('a puffer swells, then its spines go out all round; far off they miss him, and it lies there limp', () => {
    const go = (z) => {
      const s = swimmer(), e = s.spawn({ type: 'puffer', x: 0, z });
      Object.assign(e, { state: 'swell', t: 0 });
      expect(wait(s, 3, () => e.state === 'tired')).toBe(true);
      expect(s.bolts.filter((b) => b.kind === 'spine')).toHaveLength(ENEMY.puffer.spines);
      run(s, 1.2);
      expect(e.size).toBeLessThan(0);
      return s.player.hp;
    };
    expect(go(-3)).toBeLessThan(PLAYER.hp);
    expect(go(-22)).toBe(PLAYER.hp);
  });
  it('a tin diver fires until his spring runs down, stands there, and winds up again', () => {
    const s = swimmer(), e = s.spawn({ type: 'tindiver', x: 0, z: -12 });
    expect(wait(s, 30, () => (s.player.hp = PLAYER.hp) && e.state === 'tired')).toBe(true);
    expect(seen(s, 'bolt').filter((b) => b.kind === 'harpoon')).toHaveLength(ENEMY.tindiver.winds);
    const at = { x: e.x, z: e.z };
    run(s, ENEMY.tindiver.tired * 0.8);
    expect(e.state).toBe('tired');
    expect(Math.hypot(e.x - at.x, e.z - at.z)).toBeLessThan(0.5);
    expect(wait(s, 3, () => e.state !== 'tired')).toBe(true);
    expect(e.wound).toBe(ENEMY.tindiver.winds);
  });
  it('his harpoon goes where he was: swimming aside at the last moment dodges it', () => {
    const go = (moveX) => {
      const s = swimmer(), e = s.spawn({ type: 'tindiver', x: 0, z: -14 });
      Object.assign(e, { state: 'aim', t: 0, yaw: 0, wound: 1, y: s.player.y });
      wait(s, 3, () => e.t > ENEMY.tindiver.aim - ENEMY.tindiver.fix);
      run(s, 1.4, { moveX });
      return s.player.hp;
    };
    expect(go(0)).toBeLessThan(PLAYER.hp);
    expect(go(1)).toBe(PLAYER.hp);
  });
  it('one bath bomb sets off the next, and the fish between them pays for it', () => {
    const s = swimmer(), at = (type, x) => Object.assign(s.spawn({ type, x, z: -20 }), { y: 5 });
    const bombs = [0, 3, 6, 9].map((x) => at('fizzer', x - 4)), fish = at('puffer', -1);
    fish.stun = 9;
    s.damage(bombs[0], 1e4, {});
    run(s, 2);
    expect(seen(s, 'fizzBoom')).toHaveLength(4);
    expect(fish.hp).toBeLessThanOrEqual(ENEMY.puffer.hp - FIZZ.others);
    expect(s.player.hp).toBe(PLAYER.hp);
    expect(s.enemies.filter((e) => e.type === 'fizzer' && e.hp > 0)).toHaveLength(0);
  });
  it('a lit bath bomb gives him time to get away', () => {
    const go = (input) => {
      const s = swimmer(), e = Object.assign(s.spawn({ type: 'fizzer', x: 0, z: -1.6 }), { y: s.player.y + 1 });
      Object.assign(e, { state: 'fuse', t: 0 });
      run(s, ENEMY.fizzer.fuse + 0.1, input);
      return s.player.hp;
    };
    expect(go({})).toBe(PLAYER.hp - FIZZ.damage);
    expect(go({ moveX: 1 })).toBe(PLAYER.hp);
  });
});

describe('Admiral Quack', () => {
  it('charges, bounces off the walls, stays in his arena, and ends up dizzy', () => {
    const [s, e] = duel();
    Object.assign(e, { state: 'windup', t: 0 });
    const enc = s.encounter;
    expect(wait(s, 8, () => {
      s.player.hp = PLAYER.hp;
      expect(Math.abs(e.x)).toBeLessThan(level14.hall.half + 2);
      expect(e.z).toBeGreaterThan(enc.gateZ);
      return e.state === 'tired';
    }, (q) => ({ ...NO_INPUT, moveX: Math.sin(q.time * 2) }))).toBe(true);
    expect(seen(s, 'boing').length).toBeGreaterThan(0);
  });
  it('has a hall to himself: far wider and higher than the way there, and the bear can use all of it', () => {
    const enc = level14.encounters.at(-1), mid = enc.arena.z, tight = -150;
    expect(seaHalf(level14, tight)).toBe(level14.halfWidth);
    expect(roofAt(level14, tight)).toBe(level14.ceiling);
    for (const z of [enc.backZ, mid, enc.gateZ + 2]) expect(seaHalf(level14, z), `${z}`).toBeGreaterThan(level14.halfWidth * 1.8);
    expect(roofAt(level14, mid)).toBeGreaterThan(level14.ceiling * 1.4);
    expect(enc.backZ - enc.gateZ).toBeGreaterThan(75);
    const far = (input) => { const [s, e] = duel(); Object.assign(e, { x: 0, z: mid - 25 }); wait(s, 7, () => (s.player.hp = PLAYER.hp, false), input); return s.player; };
    expect(far({ moveX: 1 }).x).toBeGreaterThan(27);
    expect(far({ rise: 1 }).y).toBeGreaterThan(level14.ceiling + 2);
  });
  it('there is no submarine down here', () => expect(level14.pickups.some((o) => o.gear === 'sub')).toBe(false));
  it('his squeak spreads flat: above it or below it he is safe', () => {
    const go = (rise) => {
      const [s, e] = duel();
      Object.assign(e, { state: 'squeeze', t: 0, y: s.player.y });
      wait(s, 3, () => e.state === 'squeak');
      s.player.invuln = 0;
      run(s, 2, { rise });
      return s.player.hp;
    };
    expect(go(0)).toBe(PLAYER.hp - DUCK_BOSS.waveDamage);
    expect(go(1)).toBe(PLAYER.hp);
  });
  it('spits bath bombs, and they hurt him more than anyone', () => {
    const [s, e] = duel();
    Object.assign(e, { state: 'spit', t: 0 });
    wait(s, 4, () => e.state !== 'spit');
    const bombs = s.enemies.filter((o) => o.type === 'fizzer');
    expect(bombs).toHaveLength(DUCK_BOSS.bombs);
    const b = bombs[0], hp = e.hp;
    Object.assign(b, { x: e.x, z: e.z + e.r + 1, y: e.y + 1, fly: 0 });
    s.player.invuln = 9;
    s.damage(b, 1e4, {});
    expect(hp - e.hp).toBeGreaterThanOrEqual(FIZZ.boss);
  });
  it('angry, he calls his ducklings and pulls the bear in; swimming away hard gets him out', () => {
    const go = (input) => {
      const [s, e] = duel();
      e.hp = e.maxHp * 0.4;
      run(s, 0.1);
      expect(s.enemies.filter((o) => o.type === 'duckling')).toHaveLength(3);
      s.enemies = [e];
      Object.assign(e, { state: 'whirl', t: 0, x: 0, z: -265 });
      s.placePlayer({ x: 0, z: -253 });
      s.player.invuln = 0;
      let near = 99;
      wait(s, 7, () => (s.player.hp = PLAYER.hp, near = Math.min(near, Math.hypot(s.player.x - e.x, s.player.z - e.z)), e.state === 'tired'), input);
      expect(e.state).toBe('tired');
      return near;
    };
    expect(go({})).toBeLessThan(5);
    expect(go({ moveZ: 1 })).toBeGreaterThan(9);
  });
});

describe('the whole bath', () => {
  it.each([1, 2])('a player who never dies can finish it (seed %i)', (seed) => {
    const s = new Sim(level14, { seed });
    let died = 0;
    for (let i = 0; i < 60 * 240 && s.phase !== 'won'; i++) {
      if (s.phase === 'dead') {
        died++;
        s.respawn();
      }
      s.update(STEP, botInput(s));
      for (const e of [s.player, ...s.enemies]) if (!Number.isFinite(e.x + e.y + e.z)) throw new Error(`lost at ${s.time}`);
    }
    expect(s.phase).toBe('won');
    expect(died).toBeLessThan(4);
  }, 60000);
  it('everything that happens in it is seen by the view, and every sound it asks for exists', () => {
    const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
    const emits = [...(read('sim/drain.js') + read('sim/bathbeasts.js')).matchAll(/emit\('(\w+)'/g)].map((m) => m[1]);
    const trip = read('view/bathtrip.js'), view = trip + read('view/gameview.js'), audio = read('audio.js');
    expect(emits.length).toBeGreaterThan(15);
    for (const e of new Set(emits)) expect(new RegExp(`case '${e}'|'${e}'|\\b${e}[:(]`).test(view), e).toBe(true);
    for (const [, k] of trip.matchAll(/audio\.play\('(\w+)'/g)) expect(audio.includes(`case '${k}'`), k).toBe(true);
  });
  it('is swum in water you can dive in, at a depth that is there', () => {
    expect(level14.kind).toBe('deep');
    expect(DIVE.cruise).toBeLessThan(level14.ceiling);
  });
});
