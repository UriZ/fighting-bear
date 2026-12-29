import { describe, expect, it } from 'vitest';
import { level12 } from '../src/levels/level12.js';
import { LEVELS } from '../src/levels/index.js';
import { botInput } from '../src/sim/bot.js';
import { offBreath } from '../src/sim/dragons.js';
import { targetable } from '../src/sim/enemies.js';
import { JET_MID } from '../src/sim/jets.js';
import { courseX } from '../src/sim/sea.js';
import { mount } from '../src/sim/ride.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { DRAGON, JETS } from '../src/sim/tuning.js';
import { landHeight } from '../src/sim/world.js';
import { Follow, jetPose, suitStage } from '../src/view/jetpose.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    s.update(STEP, typeof input === 'function' ? input(s, t) : { ...NO_INPUT, ...input });
    ev.push(...s.drainEvents());
  }
  return ev;
};
const named = (ev, type) => ev.filter((e) => e.type === type);
/** On the pad with the suit just touched, and nobody else about. */
const suited = () => {
  const s = new Sim(level12);
  s.level.spawns = [];
  s.placePlayer({ x: 0, z: -11 });
  s.drainEvents();
  return s;
};
/** Up in the air at `z`, nothing in the way. */
const flying = (z = -120, y = 10) => {
  const s = suited();
  run(s, JETS.suit + JETS.lift + 0.2);
  Object.assign(s.player, { x: courseX(s.level, z), z, y, vx: 0, vy: 0, invuln: 0 });
  Object.assign(s.level, { obstacles: [], halos: [] });
  s.drainEvents();
  return s;
};
/** Face to face with Old Winter. */
const duel = () => {
  const s = new Sim(level12);
  s.level.spawns = [];
  s.pickups = [];
  s.cleared = 1;
  s.placePlayer(level12.encounters[1].checkpoint);
  mount(s);

  for (let i = 0; i < 60 * 12 && !s.enemies.some((e) => e.type === 'dragon'); i++) run(s, STEP);
  return s;
};

describe('Rocket Paws', () => {
  it('is the twelfth level, and can be won, over and over', () => {
    expect(LEVELS[11]).toBe(level12);
    for (const seed of [21, 22, 23, 24]) {
      const s = new Sim(level12, { seed });
      const ev = run(s, 240, (q) => (q.phase === 'dead' && q.respawn(), botInput(q)));
      expect(s.phase, `seed ${seed}`).toBe('won');
      expect(s.stats.time).toBeGreaterThan(60);
      expect(named(ev, 'cleared')).toHaveLength(2);
      expect(named(ev, 'touchdown')).toHaveLength(1);
    }
  }, 30000);
  it('always leaves a way between the towers', () => {
    for (let z = -100; z > level12.rideEnd; z -= 1) {
      let gap = 0, best = 0;
      for (let x = -level12.halfWidth; x <= level12.halfWidth; x += 0.25) best = Math.max(best, (gap = level12.bergs.some((b) => b.h > JETS.top && Math.hypot(b.x - x, b.z - z) < b.r + 1) ? 0 : gap + 0.25));
      expect(best, `at ${z}`).toBeGreaterThan(8);
    }
  });
  it('every ring can be flown through: high enough, low enough, and clear of rock', () => {
    for (const h of level12.halos) {
      expect(h.y - JET_MID, `ring at ${h.z}`).toBeGreaterThan(JETS.low);
      expect(h.y - JET_MID).toBeLessThan(JETS.top);
      expect(level12.bergs.some((b) => b.h > h.y - 2 && Math.hypot(b.x - h.x, b.z - h.z) < b.r + 1.5), `ring at ${h.z}`).toBe(false);
    }
  });
  it('the pads are level', () => {
    for (const o of level12.pads) for (const [x, z] of [[0, 0], [1, 0], [0, 1.6], [-1.4, 1]]) expect(landHeight(level12, o.x + x, o.z + z)).toBeCloseTo(o.h, 5);
  });
  it('he can\'t walk off the edge of the ledge', () => {
    const s = new Sim(level12);
    s.level.spawns = [];
    s.pickups = [];
    run(s, 9, { moveZ: -1 });
    expect(s.player.z).toBeGreaterThan(-23);
    expect(s.player.swimming).toBe(false);
  });
});

describe('the suit', () => {
  it('waits on its pad, wherever he walks, and he can still go and get it', () => {
    const s = new Sim(level12), suit = () => s.pickups.find((o) => o.board);
    s.level.spawns = [];
    s.placePlayer({ x: 9, z: 4 });
    run(s, 4, { moveZ: -1 });
    expect(suit()).toMatchObject({ x: level12.board.x, z: level12.board.z });
    expect(s.player.jets).toBeFalsy();
    run(s, 3, { moveX: -1 });
    expect(s.player.jets).toBe(true);
  });
  it('goes on a piece at a time, lights, and lifts him off', () => {
    const s = suited(), ev = run(s, JETS.suit - 0.1);
    expect(named(ev, 'clamp').map((e) => e.n)).toEqual([0, 1, 2, 3]);
    expect(named(ev, 'jetsOn')).toHaveLength(1);
    expect(s.player.y).toBeCloseTo(level12.pads[0].h, 1);
    run(s, JETS.lift + 0.3);
    expect(s.player.y).toBeCloseTo(JETS.cruise, 0);
    expect(s.player.grounded).toBe(false);
  });
  it('goes where he\'s steered, and up means up', () => {
    for (const [input, axis, sign] of [[{ moveX: 1 }, 'x', 1], [{ moveX: -1 }, 'x', -1], [{ moveZ: -1 }, 'y', 1], [{ moveZ: 1 }, 'y', -1]]) {
      const s = flying(-60), was = { ...s.player };
      run(s, 0.6, input);
      expect((s.player[axis] - was[axis]) * sign, JSON.stringify(input)).toBeGreaterThan(3);
      expect(s.player.z).toBeLessThan(was.z - 7);
    }
  });
  it('stays between the cloud and the top of the sky', () => {
    const s = flying(-60);
    run(s, 5, { moveZ: -1 });
    expect(s.player.y).toBeLessThanOrEqual(JETS.top);
    const ev = run(s, 5, { moveZ: 1 });
    expect(s.player.y).toBeGreaterThan(-1.5);
    expect(named(ev, 'cloudDip').length).toBeGreaterThan(0);
    run(s, 1.5);
    expect(s.player.y).toBeGreaterThanOrEqual(JETS.low - 0.01);
  });
  it('is thrown back off a wall, falls, and gets going again round it', () => {
    for (const off of [-2, 0, 1.5]) {
      const s = flying(-120, 14), p = s.player, x = courseX(s.level, -140);
      s.level.obstacles = [{ id: 'b', kind: 'berg', x: x + off, z: -140, r: 3.6, h: 40, y: 0 }];
      let hit = null, back = -1e9, low = 99;
      const ev = run(s, 6, () => {
        if (p.knock > 0) {
          hit ??= p.z;
          back = Math.max(back, p.z);
          low = Math.min(low, p.y);
        }
        return NO_INPUT;
      });
      expect(named(ev, 'crash').length, `off ${off}`).toBeGreaterThan(0);
      expect(named(ev, 'crash').length).toBeLessThan(3);
      expect(back - hit).toBeGreaterThan(4);
      expect(low).toBeLessThan(13);
      expect(named(ev, 'jetsOn')).toHaveLength(named(ev, 'crash').length);
      expect(p.z).toBeLessThan(-146);
    }
  });
  it('comes down on top of a low one and bounces, and only scrapes along the side of a tall one', () => {
    const top = flying(-140, 14), tower = (o) => ({ id: 'b', kind: 'berg', x: courseX(top.level, -150), z: -150, r: 4, h: 11, y: 0, ...o });
    top.level.obstacles = [tower()];
    Object.assign(top.player, { x: tower().x, z: -149, y: 11, vy: -8 });
    const a = run(top, 0.3);
    expect(named(a, 'scrape').length).toBeGreaterThan(0);
    expect(named(a, 'crash')).toHaveLength(0);
    const s = flying(-140, 14), b = tower({ h: 40 });
    s.level.obstacles = [b];
    Object.assign(s.player, { x: b.x + b.r + s.player.radius - 0.1, z: -149.5, vx: 0, vz: -17 });
    const e = run(s, 0.5);
    expect(named(e, 'crash')).toHaveLength(0);
    expect(named(e, 'hurt')).toHaveLength(0);
  });
  it('punches straight through ice, and bounces off it, hurt, if he just flies into it', () => {
    for (const jump of [true, false]) {
      const s = flying(-120, 6), p = s.player;
      s.level.obstacles = [{ id: 'c', kind: 'cover', x: courseX(s.level, -130), z: -130, r: 1.7, h: 18, y: 0, hp: 200, maxHp: 200 }];
      const ev = run(s, 0.9, (q, t) => ({ ...NO_INPUT, jump: jump && t === 0 }));
      // It cracks, and won't take another.
      expect(s.level.obstacles).toHaveLength(jump ? 0 : 1);
      if (!jump) expect(s.level.obstacles[0].hp).toBeLessThan(100);
      expect(named(ev, 'hurt')).toHaveLength(jump ? 0 : 1);
      expect(p.hp < 100).toBe(!jump);
    }
  });
  it('the punch finds whoever is ahead of him', () => {
    // Where they really fly, once they have settled ahead of him.
    for (const type of ['gull', 'eagle', 'drake']) for (const x of [-3, 3]) {
      const s = flying(-60), e = s.spawn({ type, x: s.player.x + x, z: -80 });
      e.y = 12;
      s.player.invuln = 99;
      run(s, 1.2);
      e.state = 'circle';
      e.t = 0;
      const ev = run(s, JETS.punchTime + 0.05, (q, t) => ({ ...NO_INPUT, jump: t === 0 }));
      expect(named(ev, 'punchHit').map((o) => o.id), type).toContain(e.id);
    }
  });
  it('rings in a row are worth more and more, until he misses one', () => {
    const s = flying(-60), x = (z) => courseX(s.level, z);
    s.level.halos = [-70, -80, -90, -100].map((z, id) => ({ id, z, x: x(z) + (id === 2 ? 12 : 0), y: 10 + JET_MID }));
    const ev = named(run(s, 3), 'halo');
    expect(ev.map((e) => e.id)).toEqual([0, 1, 3]);
    expect(ev.map((e) => e.n)).toEqual([1, 2, 1]);
    expect(ev[1].points).toBeGreaterThan(ev[0].points);
  });
  it('puts him down in the middle of the pad', () => {
    const s = flying(-1070, 14), p = s.player;
    s.cleared = 9;
    const ev = run(s, 6);
    expect(named(ev, 'touchdown')).toHaveLength(1);
    expect(p.jets).toBe(false);
    expect(Math.hypot(p.x, p.z - level12.rideEnd)).toBeLessThan(0.3);
    expect(p.y).toBeCloseTo(level12.pads[1].h, 1);
  });
  it('back at a checkpoint he is in the air in it already', () => {
    const s = flying(-400);
    run(s, STEP);
    s.player.hp = 1;
    s.player.invuln = 0;
    s.hurtPlayer(50, { x: 0, z: 0 });
    expect(s.phase).toBe('dead');
    s.respawn();
    run(s, 0.5);
    expect(s.phase).toBe('playing');
    expect(s.player.jets).toBe(true);
    expect(s.player.y).toBeGreaterThan(5);
  });
});

describe('the drakes', () => {
  it('stay where he can see them, clear of the storm wall', () => {
    const s = new Sim(level12), wall = level12.encounters[0].gateZ;
    s.level.spawns = [];
    s.pickups = [];
    s.placePlayer(level12.encounters[0].checkpoint);
    mount(s);
    let seen = 0, hidden = 0;
    run(s, 25, (q) => {
      q.player.hp = 100;
      if (q.active && q.player.hover > 0.9) for (const e of q.enemies) if (e.state !== 'dive') e.z < wall + 7 ? hidden++ : seen++;
      return { ...botInput(q), fire: false, blast: false, jump: false };
    });
    expect(seen).toBeGreaterThan(1000);
    expect(hidden / seen).toBeLessThan(0.1);
  });
});

describe('Old Winter', () => {
  it('his breath catches whoever hangs still, and misses whoever keeps sliding', () => {
    const hits = (moveX) => {
      const s = duel(), e = s.enemies.find((o) => o.type === 'dragon');
      let n = 0;
      // One breath at a time, him well again before each.
      for (let k = 0; k < 4; k++) {
        Object.assign(e, { state: 'inhale', t: 0, side: k % 2 ? 1 : -1, hp: e.maxHp });
        Object.assign(s.player, { hp: 100, invuln: 0 });
        n += named(run(s, DRAGON.inhale + DRAGON.breath, { moveX: moveX * e.side }), 'hurt').filter((h) => h.damage === DRAGON.breathDamage).length;
      }
      return n;
    };
    expect(hits(0)).toBeGreaterThan(3);
    // Away from the side it starts on, either way round.
    expect(Math.min(hits(1), hits(-1))).toBeLessThanOrEqual(1);
  });
  it('only what is in front of his mouth is in his breath', () => {
    const e = { x: 0, y: 10, z: 0, r: 2.4, yaw: 0, beam: { yaw: 0, pitch: 0 } };
    expect(offBreath(e, { x: 0, y: 10 + 2.4 * 0.35, z: 20 })).toBeCloseTo(0, 5);
    expect(offBreath(e, { x: 5, y: 10 + 2.4 * 0.35, z: 20 })).toBeCloseTo(5, 5);
    expect(offBreath(e, { x: 0, y: 10, z: -20 })).toBe(Infinity);
  });
  it('comes up out of the cloud in front of him, out of reach until he does, and roars once', () => {
    const s = duel(), e = s.enemies.find((o) => o.type === 'dragon'), p = s.player;
    run(s, STEP);
    expect([e.state, targetable(e)]).toEqual(['rise', false]);
    expect(Math.hypot(e.x - p.x, e.z - p.z)).toBeGreaterThan(12);
    const ev = run(s, DRAGON.rise + 0.1);
    expect(named(ev, 'burst')).toHaveLength(1);
    expect(named(ev, 'roar2')).toHaveLength(1);
    expect(named(ev, 'hurt')).toHaveLength(0);
    expect([e.state, targetable(e)]).toEqual(['circle', true]);
    expect(e.y).toBeGreaterThan(8);
  });
  it('comes up from below at whoever waits for him, and misses whoever moves', () => {
    const hits = (input) => {
      let n = 0;
      for (const side of [-1, 1]) {
        const s = duel(), e = s.enemies.find((o) => o.type === 'dragon');
        run(s, 4);
        Object.assign(e, { state: 'under', t: 0, y0: e.y, hit: false, set: false });
        Object.assign(s.player, { invuln: 0, x: 8 * side });
        const ev = run(s, DRAGON.under + DRAGON.stir + DRAGON.breach + 0.1, (q) => ({ ...NO_INPUT, ...input(q, side) }));
        expect(named(ev, 'stir')).toHaveLength(1);
        n += named(ev, 'hurt').filter((h) => h.damage === DRAGON.breachDamage).length;
      }
      return n;
    };
    expect(hits(() => ({}))).toBe(2);
    expect(hits((q, side) => ({ moveX: side }))).toBe(0);
  });
  it('angry, he roars and calls his drakes, once', () => {
    const s = duel(), e = s.enemies.find((o) => o.type === 'dragon');
    run(s, 4);
    e.hp = e.maxHp * 0.4;
    s.player.invuln = 99;
    const ev = run(s, 6);
    expect(named(ev, 'enrage')).toHaveLength(1);
    expect(s.enemies.filter((o) => o.type === 'drake')).toHaveLength(2);
  });
  it('beaten, he takes a while to go, can\'t hurt anyone, and only then is the way open', () => {
    const s = duel(), e = s.enemies.find((o) => o.type === 'dragon');
    run(s, 4);
    s.spawn({ type: 'drake', x: e.x, z: e.z });
    s.damage(e, 1e6);
    s.damage(e, 1e6);
    expect([e.state, e.hp]).toEqual(['fall', 1]);
    expect(s.enemies.filter((o) => o.hp > 0)).toEqual([e]);
    const early = run(s, DRAGON.fall - 0.2);
    expect(named(early, 'cleared').length + named(early, 'hurt').length).toBe(0);
    const late = run(s, 0.6);
    expect(named(late, 'death').filter((d) => d.kind === 'dragon')).toHaveLength(1);
    expect(named(late, 'cleared')).toHaveLength(1);
  });
  it('is out of breath after a charge', () => {
    const s = duel(), e = s.enemies.find((o) => o.type === 'dragon');
    Object.assign(e, { state: 'windup', t: 0 });
    s.player.invuln = 99;
    expect(named(run(s, 6), 'tired')).toHaveLength(1);
  });
});

describe('how he steers, with his arms and legs', () => {
  const at = (o) => jetPose({ burn: 0.8, ...o });
  it('to turn, the arm on the outside swings out and burns harder, and he banks', () => {
    for (const hover of [0, 1]) {
      const still = at({ hover }), right = at({ hover, sx: 1 }), left = at({ hover, sx: -1 });
      expect(right.hand.L[0]).toBeGreaterThan(still.hand.L[0] + 0.25);
      expect(left.hand.R[0]).toBeLessThan(still.hand.R[0] - 0.25);
      expect(right.jet.armL).toBeGreaterThan(right.jet.armR * 2);
      expect(left.jet.armR).toBeGreaterThan(left.jet.armL * 2);
      expect(right.bank * left.bank).toBeLessThan(0);
      // Both legs go over together.
      expect(Math.sign(right.foot.L[0] - still.foot.L[0])).toBe(Math.sign(right.foot.R[0] - still.foot.R[0]));
      expect(Math.abs(right.foot.L[0] - left.foot.L[0])).toBeGreaterThan(0.4);
    }
  });
  it('left is right in a mirror', () => {
    const r = at({ sx: 1 }), l = at({ sx: -1 });
    expect(r.hand.L[0]).toBeCloseTo(-l.hand.R[0], 5);
    expect(r.foot.L[0]).toBeCloseTo(-l.foot.R[0], 5);
  });
  it('to climb, arms and legs push down and burn harder than to dive', () => {
    const up = at({ sy: 1 }), down = at({ sy: -1 });
    for (const s of ['L', 'R']) {
      expect(up.hand[s][2]).toBeGreaterThan(down.hand[s][2] + 0.8);
      expect(up.foot[s][2]).toBeGreaterThan(down.foot[s][2] + 0.6);
      expect(up.jet[`leg${s}`]).toBeGreaterThan(down.jet[`leg${s}`]);
    }
  });
  it('punches with his right fist in front, and that jet is shut', () => {
    const q = at({ punch: 1 });
    expect(q.hand.R[1]).toBeGreaterThan(2.7);
    expect(q.hand.L[1]).toBeLessThan(1.2);
    expect(q.jet.armR).toBeLessThan(q.jet.armL * 0.2);
  });
  it('an arm that shoots stops pushing, and the others make up for it', () => {
    const q = at({ fire: 1 }), still = at({});
    expect(q.jet.armR).toBeLessThan(0.1);
    expect(q.jet.armL).toBeGreaterThan(still.jet.armL);
  });
  it('a corkscrew goes round once and ends as it began; no pose is ever broken', () => {
    expect(at({ roll: 1e-6 }).bank).toBeCloseTo(0, 2);
    expect(Math.abs(at({ roll: 1 - 1e-6 }).bank)).toBeCloseTo(Math.PI * 2, 2);
    for (let i = 0; i < 400; i++) {
      const r = (k) => Math.sin(i * k) * 0.5 + 0.5;
      const q = at({ t: i, hover: r(1.1), sx: r(2.3) * 2 - 1, sy: r(3.7) * 2 - 1, boost: r(0.7), punch: r(4.1), roll: r(5.3), fire: r(6.1), blast: r(7.9), land: r(8.3), kneel: r(9.7), suit: r(1.9), forth: r(2.9) * 28 - 14 });
      for (const v of [...Object.values(q.hand).flat(), ...Object.values(q.foot).flat(), ...Object.values(q.jet), q.pitch, q.bank]) expect(Number.isFinite(v)).toBe(true);
      for (const j of Object.values(q.jet)) expect(j).toBeGreaterThanOrEqual(0);
    }
  });
  it('limbs swing past and settle, even when the picture stutters', () => {
    const f = new Follow();
    f.step([0, 0, 0], 1 / 60);
    let far = 0;
    for (let i = 0; i < 90; i++) far = Math.max(far, f.step([1, 0, 0], 1 / 60)[0]);
    expect(far).toBeGreaterThan(1.02);
    expect(f.x[0]).toBeCloseTo(1, 2);
    const slow = new Follow();
    slow.step([0, 0, 0], 0.1);
    for (let i = 0; i < 40; i++) expect(Math.abs(slow.step([1, 0, 0], 0.4)[0])).toBeLessThan(1.6);
  });
  it('he stands in it before it lifts him, and the jets are not lit until they catch', () => {
    expect(suitStage(0).suit).toBe(1);
    expect(suitStage(JETS.catch - 0.01).lit).toBe(0);
    expect(suitStage(JETS.suit).lit).toBe(1);
    expect(suitStage(JETS.suit + JETS.lift).suit).toBe(0);
  });
});
