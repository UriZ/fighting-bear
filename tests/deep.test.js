import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { botInput } from '../src/sim/bot.js';
import { diveRange, seabedHeight } from '../src/sim/dive.js';
import { level3 } from '../src/levels/level3.js';
import { BELT, DIVE, ENEMY, FROST, PLAYER, STORM, SUB } from '../src/sim/tuning.js';

const run = (sim, seconds, input = {}) => {
  const fn = typeof input === 'function' ? input : () => ({ ...NO_INPUT, ...input });
  for (let i = 0; i < seconds * 60 && sim.phase === 'playing'; i++) sim.update(STEP, fn(sim));
};
/** Open water in front of the first encounter, with nothing else going on. */
const diver = () => {
  const s = new Sim(level3);
  s.pickups = [];
  s.level.obstacles = [];
  s.placePlayer({ x: 0, z: 0 });
  s.player.invuln = 0;
  return s;
};
const seen = (s, type) => s.drainEvents().filter((e) => e.type === type);
/** Run until `until`, at most `seconds`. @returns whether it happened */
const wait = (s, seconds, until, input) => {
  for (let i = 0; i < seconds * 60; i++) {
    if (until(s)) return true;
    run(s, STEP, input);
  }
  return false;
};

describe('Under the Ice', () => {
  it('has a swimmable valley: floor well below the roof, pillars clear of everyone\'s starting place', () => {
    for (let z = 14; z > level3.home.z - 10; z -= 3)
      for (let x = -level3.halfWidth; x <= level3.halfWidth; x += 3) {
        const [lo, hi] = diveRange(level3, x, z);
        expect(hi - lo, `${x},${z}`).toBeGreaterThan(7);
        expect(DIVE.cruise).toBeGreaterThan(lo);
      }
    const spots = [level3.start, level3.home, ...level3.pickups.filter((o) => !o.carrier), ...level3.encounters.flatMap((e) => [e.checkpoint, ...e.waves.flat()])];
    for (const q of spots) for (const o of level3.obstacles) expect(Math.hypot(q.x - o.x, q.z - o.z), `${q.x},${q.z}`).toBeGreaterThan(o.r + 2);
    expect(seabedHeight(level3, 40, -50)).toBeGreaterThan(8); // valley walls
  });
  it('checkpoints and waves are on the right side of their gates', () => {
    let last = level3.start.z;
    for (const e of level3.encounters) {
      expect(e.checkpoint.z).toBeLessThan(last);
      expect(e.checkpoint.z).toBeGreaterThan(e.triggerZ);
      for (const w of e.waves.flat()) expect(w.z).toBeGreaterThan(e.gateZ + 1);
      last = e.gateZ;
    }
    expect(level3.home.z).toBeLessThan(last);
  });
  it('he swims up and down on command, stays in the water, and drifts back to a middling depth', () => {
    const s = diver();
    run(s, 3, { rise: 1 });
    expect(s.player.y).toBeCloseTo(level3.ceiling - DIVE.roof, 1);
    run(s, 4, { rise: -1 });
    expect(s.player.y).toBeCloseTo(diveRange(level3, 0, 0)[0], 1);
    run(s, 6);
    expect(s.player.y).toBeCloseTo(DIVE.cruise, 0);
    expect(s.player.swimming && s.player.diving).toBe(true);
  });
  it('the jump button does not throw him out of the water', () => {
    const s = diver();
    run(s, 1, { jump: true });
    expect(s.player.y).toBeCloseTo(DIVE.cruise, 0);
    expect(seen(s, 'jump')).toHaveLength(0);
  });
  it('every weapon reaches enemies above and below him', () => {
    for (const weapon of ['laser', 'mega', 'freeze'])
      for (const y of [1.5, 9]) {
        const s = diver();
        s.weapons = [weapon];
        s.weapon = weapon;
        const e = s.spawn({ type: 'eel', x: 0, z: -9 });
        Object.assign(e, { y, stun: 99 });
        run(s, 0.4, { fire: true });
        expect(e.hp, `${weapon} ${y}`).toBeLessThan(ENEMY.eel.hp);
      }
  });
  it('missiles find their way underwater and never leave it', () => {
    const s = diver();
    s.weapons = ['missile'];
    s.weapon = 'missile';
    const e = s.spawn({ type: 'hunter', x: 3, z: -18 });
    let top = 0;
    run(s, 4, () => {
      e.stun = 9;
      for (const m of s.missiles) top = Math.max(top, m.y);
      return { ...NO_INPUT, fire: true };
    });
    expect(e.hp).toBeLessThan(ENEMY.hunter.hp);
    expect(top).toBeLessThan(level3.ceiling + 0.5);
  });
});

describe('the mini sub', () => {
  const towed = () => {
    const s = new Sim(level3);
    s.cleared = 1;
    s.level.obstacles = [];
    s.pickups = s.pickups.filter((o) => o.gear === 'sub');
    s.placePlayer(s.pickups[0]);
    run(s, STEP);
    return s;
  };
  it('is found on the way, tows him faster, and is still his after a fall', () => {
    const s = towed();
    expect(s.sub).toBe(true);
    s.placePlayer({ x: 0, z: -78 });
    run(s, 1, { moveX: 1 });
    expect(s.player.vx).toBeCloseTo(SUB.speed, 1);
    expect(SUB.speed).toBeGreaterThan(DIVE.speed * 1.3);
    s.player.invuln = 0;
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.sub).toBe(true);
  });
  it('rams what is in front when he dashes, once per dash; without it a dash does no harm', () => {
    const go = (sub) => {
      const s = diver();
      s.sub = sub;
      const e = s.spawn({ type: 'hunter', x: 0, z: -5 });
      run(s, 0.4, (q) => ((e.stun = 9), { ...NO_INPUT, moveZ: -1, dash: q.player.dashCd <= 0 }));
      return ENEMY.hunter.hp - e.hp;
    };
    expect(go(true)).toBe(SUB.ram);
    expect(go(false)).toBe(0);
  });
});

describe('animals of the deep', () => {
  it('penguins dart at the bear; climbing at the last moment dodges them', () => {
    const go = (rise) => {
      const s = diver();
      const e = s.spawn({ type: 'diver', x: 0, z: -9 });
      Object.assign(e, { state: 'windup', t: 0 });
      wait(s, 1, () => e.state === 'dart');
      run(s, 0.8, { rise });
      return s.player.hp;
    };
    expect(go(0)).toBe(PLAYER.hp - ENEMY.diver.damage);
    expect(go(1)).toBe(PLAYER.hp);
  });
  it('an eel\'s lightning hits a bear who stays put, and misses one who swims aside once it has aimed', () => {
    const go = (dodge) => {
      const s = diver();
      const e = s.spawn({ type: 'eel', x: 0, z: -10 });
      Object.assign(e, { state: 'charge', t: 0 });
      expect(wait(s, 2, () => e.bolts)).toBe(true);
      run(s, 1, dodge);
      expect(seen(s, 'zap')).toHaveLength(1);
      return s.player.hp;
    };
    expect(go({})).toBe(PLAYER.hp - ENEMY.eel.damage);
    expect(go({ moveX: 1 })).toBe(PLAYER.hp);
    expect(go({ rise: 1 })).toBe(PLAYER.hp);
  });
  it('a pillar stops lightning', () => {
    const s = diver();
    s.level.obstacles = [{ id: 1, kind: 'cover', x: 0, y: 0, z: -5, r: 1.5, h: 14, w: 3, hp: 1e5, maxHp: 1e5 }];
    const e = s.spawn({ type: 'eel', x: 0, z: -11 });
    Object.assign(e, { state: 'charge', t: 0 });
    run(s, 2);
    expect(s.player.hp).toBe(PLAYER.hp);
  });
  it('an orca\'s charge hurts, and smashes any pillar in its way', () => {
    const s = diver();
    const e = s.spawn({ type: 'hunter', x: 0, z: -13 });
    Object.assign(e, { state: 'windup', t: 0 });
    run(s, 2.2);
    expect(s.player.hp).toBe(PLAYER.hp - ENEMY.hunter.damage);

    const q = diver();
    q.level.obstacles = [{ id: 1, kind: 'cover', x: 0, y: 0, z: -6, r: 1.5, h: 14, w: 3, hp: 200, maxHp: 200 }];
    const o = q.spawn({ type: 'hunter', x: 0, z: -13 });
    Object.assign(o, { state: 'windup', t: 0 });
    run(q, 2);
    expect(q.level.obstacles).toHaveLength(0);
  });
  it('at most two attack at once, and the others wait their turn', () => {
    const s = diver();
    for (let i = 0; i < 6; i++) s.spawn({ type: i % 2 ? 'eel' : 'diver', x: i * 4 - 10, z: -10 });
    let most = 0;
    run(s, 20, () => {
      s.player.hp = PLAYER.hp;
      most = Math.max(most, s.enemies.filter((e) => ['windup', 'dart', 'charge', 'zap'].includes(e.state)).length);
      return NO_INPUT;
    });
    expect(most).toBe(2);
  });
  it('frozen or shocked, they hang where they are instead of bobbing up to a surface that isn\'t there', () => {
    const s = diver();
    const e = s.spawn({ type: 'eel', x: 0, z: -9 });
    e.y = 7;
    e.frozen = FROST.hold;
    run(s, 1);
    expect(e.y).toBe(7);
    e.frozen = 0;
    e.shock = BELT.stun;
    e.state = 'charge';
    run(s, 1);
    expect(e.y).toBe(7);
    expect(e.state).toBe('circle');
  });
});

describe('the Storm Eel', () => {
  const boss = () => {
    const s = new Sim(level3);
    s.pickups = [];
    s.level.obstacles = [];
    s.cleared = 3;
    s.placePlayer({ x: 0, z: -224 });
    s.player.invuln = 0;
    run(s, STEP);
    const e = s.enemies[0];
    expect(e.type).toBe('storm');
    return [s, e];
  };
  it('sends out a wave at one depth: deadly on the level, harmless above', () => {
    const go = (input) => {
      const [s, e] = boss();
      Object.assign(e, { state: 'coil', t: 0, x: 0, z: -238, y: s.player.y + 1.1 });
      run(s, STORM.warn + STORM.radius / STORM.speed, input);
      return s.player.hp;
    };
    expect(go({})).toBe(PLAYER.hp - STORM.damage);
    expect(go({ rise: 1 })).toBe(PLAYER.hp);
  });
  it('calls two young eels once, at half strength', () => {
    const [s, e] = boss();
    e.hp = e.maxHp * 0.45;
    run(s, 1);
    expect(s.enemies.filter((o) => o.type === 'eel')).toHaveLength(2);
    run(s, 1);
    expect(s.enemies.filter((o) => o.type === 'eel').length).toBeLessThanOrEqual(2);
  });
  it('uses all three moves', () => {
    const [s, e] = boss();
    const states = new Set();
    run(s, 40, () => {
      s.player.hp = PLAYER.hp;
      states.add(e.state);
      return NO_INPUT;
    });
    for (const k of ['charge', 'zap', 'ram', 'coil', 'storm']) expect(states).toContain(k);
  });
});

it.each([1, 2, 3, 4])('the dive can be finished (seed %i)', (seed) => {
  const s = new Sim(level3, { seed });
  for (let i = 0; i < 60 * 600 && s.phase !== 'won'; i++) {
    s.update(STEP, botInput(s));
    if (s.phase === 'dead') s.respawn();
    const p = s.player;
    expect(Number.isFinite(p.x + p.y + p.z + p.hp)).toBe(true);
    for (const e of s.enemies) expect(e.y).toBeLessThan(level3.ceiling);
  }
  console.log(`deep ${seed}: ${s.phase} ${s.stats.time.toFixed(0)}s, deaths ${s.stats.deaths}, kills ${s.stats.kills}`);
  expect(s.phase).toBe('won');
});
