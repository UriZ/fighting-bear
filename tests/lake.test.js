import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { botInput } from '../src/sim/bot.js';
import { airTime } from '../src/sim/skate.js';
import { LAKE_Y, landHeight, surfaceAt } from '../src/sim/world.js';
import { wrapAngle } from '../src/sim/math.js';
import { level15 } from '../src/levels/level15.js';
import { ENEMY, GOALIE, GRINDER, PLAYER, SKATE, STICK } from '../src/sim/tuning.js';

const run = (sim, seconds, input = {}) => {
  const fn = typeof input === 'function' ? input : () => ({ ...NO_INPUT, ...input });
  for (let i = 0; i < Math.round(seconds * 60) && sim.phase === 'playing'; i++) sim.update(STEP, fn(sim));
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
const speed = (s) => Math.hypot(s.player.vx, s.player.vz);
const course = (s) => Math.atan2(s.player.vx, s.player.vz);
/** Out on empty ice, skates on. */
const skater = (z = -20, obstacles = false) => {
  const s = new Sim(level15, { seed: 4 });
  s.pickups = [];
  s.skates = true;
  if (!obstacles) s.level.obstacles = [];
  s.placePlayer({ x: 0, z });
  s.player.invuln = 0;
  s.drainEvents();
  return s;
};
/** The fight with this id under way, with only what `keep` names in it. */
const fight = (id, keep) => {
  const n = level15.encounters.findIndex((e) => e.id === id), s = skater(level15.encounters[n].checkpoint.z, true);
  s.cleared = n;
  s.placePlayer({ x: 0, z: level15.encounters[n].triggerZ - 1 });
  run(s, STEP * 2);
  s.enemies = s.enemies.filter((e) => e.type === keep);
  s.player.invuln = 0;
  s.drainEvents();
  return [s, s.enemies[0]];
};

describe('lacing up', () => {
  it('the skates wait at the end of the jetty, and he can\'t get past them', () => {
    const s = new Sim(level15, { seed: 4 });
    run(s, 1, { moveX: 1 });
    run(s, 3, (q) => ({ ...NO_INPUT, moveZ: -1, moveX: q.player.x < 6 ? 1 : 0 }));
    expect(s.skates).toBe(false);
    expect(s.player.z).toBeGreaterThan(level15.run.top + level15.shore + 1);
  });
  it('he sits down to put them on, and is shot out onto the ice', () => {
    const s = new Sim(level15, { seed: 4 });
    expect(wait(s, 6, () => s.skates, { moveZ: -1 })).toBe(true);
    const { x, z } = s.player;
    run(s, SKATE.lace - 0.2, { moveX: 1, fire: true });
    expect([s.player.x, s.player.z]).toEqual([x, z]);
    run(s, 0.6);
    expect(seen(s, 'laced')).toHaveLength(1);
    expect(s.player.vz).toBeLessThan(-8);
  });
  it('after a fall he still has them on', () => {
    const s = skater();
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.skates).toBe(true);
    run(s, 1, { moveZ: -1 });
    expect(speed(s)).toBeGreaterThan(PLAYER.speed);
  });
});

describe('on the ice', () => {
  it('he gathers speed in long strides, and glides a long way when he stops pushing', () => {
    const s = skater(-14);
    run(s, 0.25, { moveZ: -1 });
    expect(speed(s)).toBeLessThan(SKATE.speed * 0.6);
    run(s, 1.2, { moveZ: -1 });
    expect(speed(s)).toBeCloseTo(SKATE.speed, 0);
    run(s, 1);
    expect(speed(s)).toBeGreaterThan(SKATE.speed * 0.8);
    expect(s.player.sk.glide).toBeGreaterThan(0.9);
  });
  it('turns in a curve, leaning into it', () => {
    const s = skater(-14);
    run(s, 1.5, { moveZ: -1 });
    run(s, 0.2, { moveX: 1 });
    expect(Math.abs(wrapAngle(course(s) - Math.PI))).toBeGreaterThan(0.3);
    expect(Math.abs(wrapAngle(course(s) - Math.PI / 2))).toBeGreaterThan(0.5);
    const right = s.player.sk.lean;
    expect(Math.abs(right)).toBeGreaterThan(0.15);
    run(s, 0.8, { moveX: 1 });
    expect(course(s)).toBeCloseTo(Math.PI / 2, 1);
    const t = skater(-14);
    run(t, 1.5, { moveZ: -1 });
    run(t, 0.2, { moveX: -1 });
    expect(Math.sign(t.player.sk.lean)).toBe(-Math.sign(right));
  });
  it('back the way he came is a hockey stop, and then off again', () => {
    const s = skater(-14);
    run(s, 1.5, { moveZ: -1 });
    run(s, 0.2, { moveZ: 1 });
    expect(s.player.sk.stop).toBeGreaterThan(0.9);
    expect(s.player.vz).toBeLessThan(0);
    run(s, 0.9, { moveZ: 1 });
    expect(seen(s, 'hockeyStop')).toHaveLength(1);
    expect(s.player.vz).toBeGreaterThan(6);
  });
  it('the jets throw him forward, and can\'t be held on for ever', () => {
    const s = skater(-14);
    run(s, 0.4, { moveZ: -1, dash: true });
    expect(speed(s)).toBeCloseTo(SKATE.turbo, 0);
    run(s, 0.6, { moveZ: -1, dash: true });
    expect(seen(s, 'turbo')).toHaveLength(1);
    run(s, 0.4, { moveZ: -1, dash: true });
    expect(seen(s, 'turbo')).toHaveLength(1);
  });
  it('stays on the lake whatever he does, and the boards send him back', () => {
    const s = skater();
    run(s, 2, { moveX: 1, dash: true });
    expect(s.player.x).toBeLessThanOrEqual(level15.halfWidth);
    expect(seen(s, 'boards').length).toBeGreaterThan(0);
    for (let i = 0; i < 1200; i++) {
      run(s, STEP, { moveX: Math.sin(i * 0.05) * 1.5, moveZ: Math.cos(i * 0.031) * 1.5, dash: i % 40 === 0, jump: i % 70 === 0, claw: i % 90 === 0 });
      const p = s.player;
      expect(Number.isFinite(p.x + p.y + p.z + p.sk.lean + p.sk.heading)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(level15.halfWidth);
      expect(p.y).toBeGreaterThanOrEqual(LAKE_Y - 2);
    }
  });
  it('wet ice doesn\'t hold him', () => {
    const drift = (wet) => {
      const s = skater(-14);
      run(s, 1.5, { moveZ: -1 });
      if (wet) for (let z = -20; z > -70; z -= 1) s.slicks.push({ x: 0, z, r: 9, t: 0 });
      run(s, 0.5, { moveX: 1 });
      return Math.abs(wrapAngle(course(s) - Math.PI));
    };
    expect(drift(true)).toBeLessThan(drift(false) * 0.5);
  });
});

describe('figures', () => {
  const jump = (presses, dash = false) => {
    const s = skater(-14);
    s.crackAt = () => {};
    run(s, 1.2, { moveZ: -1 });
    if (dash) run(s, 0.25, { moveZ: -1, dash: true });
    s.drainEvents();
    run(s, STEP, { moveZ: -1, jump: true });
    for (let i = 0; i < presses; i++) (run(s, 0.12, { moveZ: -1 }), run(s, STEP, { moveZ: -1, jump: true }));
    let least = 1;
    wait(s, 2, () => (s.player.grounded || (least = s.player.sk.turned), s.player.grounded), { moveZ: -1 });
    return { s, least, name: seen(s, 'trick')[0]?.name };
  };
  it('a jump at speed is an axel; more presses on the way up are more turns, up to four', () => {
    expect(jump(0).name).toBe('Axel');
    expect(jump(1).name).toBe('Double Axel');
    expect(jump(2).name).toBe('Triple Axel');
    expect(jump(6).name).toBe('Quadruple Axel!');
    expect(jump(0, true).name).toBe('Double Axel');
  });
  it('however many turns, he is square again when he lands, still moving', () => {
    for (const n of [0, 1, 2, 5]) {
      const { s, least } = jump(n);
      expect(least).toBeGreaterThan(0.99);
      expect(speed(s)).toBeGreaterThan(SKATE.speed * 0.9);
    }
  });
  it('standing still it\'s just a hop, and it clears a puck', () => {
    const s = skater();
    run(s, STEP, { jump: true });
    run(s, airTime() / 2);
    expect(s.player.y).toBeGreaterThan(LAKE_Y + 1.5);
    run(s, 1);
    expect(seen(s, 'trick')).toHaveLength(0);
    expect(s.player.grounded).toBe(true);
  });
  it('a pirouette cuts everyone round him, and sends a puck back to the one who shot it', () => {
    const s = skater();
    for (const [x, z] of [[2, 0], [-2, 0], [0, 2.2]]) s.spawn({ type: 'winger', x, z: z - 20 }).stun = 9;
    run(s, SKATE.pir + 0.1, { claw: true });
    for (const e of s.enemies) expect(e.hp).toBeLessThan(ENEMY.winger.hp);
    expect(seen(s, 'bladeRing')).toHaveLength(SKATE.cuts);
    const t = skater(), e = t.spawn({ type: 'winger', x: 0, z: -34 });
    e.stun = 9;
    t.bolts.push({ id: 99, kind: 'puck', x: 0, y: LAKE_Y + 0.1, z: -24, vx: 0, vy: 0, vz: 20, t: 0, damage: 9, from: e.id });
    run(t, 1.2, { claw: true });
    expect(t.player.hp).toBe(PLAYER.hp);
    expect(e.hp).toBeLessThan(ENEMY.winger.hp);
  });
  it('elegance adds up to a perfect ten: he shines, is healed, and the jets hardly need a rest', () => {
    const s = skater();
    s.player.hp = 40;
    run(s, 0.8, { moveZ: -1 });
    Object.assign(s, { grace: 95, graceT: 4 });
    run(s, STEP, { moveZ: -1, jump: true });
    run(s, 1.3, { moveZ: -1 });
    expect(seen(s, 'perfect')).toHaveLength(1);
    expect(s.gold).toBeGreaterThan(SKATE.gold - 1.5);
    expect(s.player.hp).toBe(40 + SKATE.goldHeal);
    run(s, SKATE.gold + 1);
    expect(s.gold).toBe(0);
  });
  it('a body check at full tilt knocks a penguin over', () => {
    const s = skater(-14), e = s.spawn({ type: 'winger', x: 0, z: -24 });
    e.wait = 99;
    run(s, 0.9, (q) => (Object.assign(e, q.drainEvents().some((o) => o.type === 'check') ? {} : { x: 0, z: -24 }), { ...NO_INPUT, moveZ: -1, dash: true }));
    expect(e.hp).toBeLessThan(ENEMY.winger.hp - 30);
    expect(s.player.hp).toBe(PLAYER.hp);
  });
});

describe('stick and puck', () => {
  const shooter = () => {
    const s = skater();
    s.weapons = ['stick'];
    s.weapon = 'stick';
    return s;
  };
  it('the longer he winds up, the harder it goes; held too long it goes by itself', () => {
    const shot = (seconds) => {
      const s = shooter();
      run(s, seconds, { fire: true });
      run(s, STEP);
      return seen(s, 'slapshot');
    };
    const tap = shot(STEP * 2), full = shot(STICK.wind);
    expect(tap).toHaveLength(1);
    expect(full[0].power).toBeGreaterThan(tap[0].power * 3);
    expect(shot(STICK.wind + STICK.hold + 0.1)).toHaveLength(1);
  });
  it('a puck comes back off the boards, a few times, and then it\'s gone', () => {
    const s = shooter();
    run(s, STICK.wind, { fire: true, aimX: 100, aimZ: -20 });
    run(s, 0.8, { aimX: 100, aimZ: -20 });
    expect(seen(s, 'ricochet').length).toBeGreaterThan(0);
    for (const o of s.pucks) expect(Math.abs(o.x)).toBeLessThanOrEqual(level15.halfWidth + 0.61);
    run(s, STICK.life);
    expect(s.pucks).toHaveLength(0);
  });
  it('and goes from one enemy to the next', () => {
    const s = shooter();
    const all = [[0, -30], [7, -34], [0, -40]].map(([x, z]) => Object.assign(s.spawn({ type: 'winger', x, z }), { hp: 400, maxHp: 400 }));
    run(s, STICK.wind + 1, (q) => (all.forEach((e) => Object.assign(e, { t: 0, wait: 99, vx: 0, vz: 0, stun: 1 })), { ...NO_INPUT, fire: q.time < STICK.wind }));
    expect(all.filter((e) => e.hp < 400).length).toBeGreaterThan(1);
  });
});

describe('the other team', () => {
  it('a winger\'s puck runs along the ice: he can hop over it', () => {
    const go = (input) => {
      const s = skater(), e = s.spawn({ type: 'winger', x: 0, z: -34 });
      Object.assign(e, { state: 'windup', t: 0, yaw: 0 });
      wait(s, 2, () => s.bolts.length > 0);
      wait(s, 2, () => !s.bolts.length || s.bolts[0].z > -25, {});
      run(s, 0.6, input);
      return s.player.hp;
    };
    expect(go({})).toBe(PLAYER.hp - ENEMY.winger.boltDamage);
    expect(go({ jump: true })).toBe(PLAYER.hp);
  });
  it('a checker who misses runs into the boards and sees stars', () => {
    const s = skater(), e = s.spawn({ type: 'checker', x: 14, z: -20 });
    Object.assign(e, { state: 'charge', t: 0, yaw: Math.PI / 2 });
    s.player.invuln = 9;
    e.hit = true;
    expect(wait(s, 1, () => e.state === 'tired')).toBe(true);
    expect(seen(s, 'boards')).toHaveLength(1);
  });
  it('shots at the goalie\'s pads do next to nothing; from behind, or when he is down, they count', () => {
    const [s, e] = fight('goalie', 'goalie');
    const hit = (from, state = 'skate') => {
      Object.assign(e, { hp: 1000, state, yaw: 0 });
      s.damage(e, 100, { from: { x: e.x + from[0], z: e.z + from[1] } });
      return 1000 - e.hp;
    };
    expect(hit([0, 9])).toBeCloseTo(100 * GOALIE.pads);
    expect(hit([0, -9])).toBe(100);
    expect(hit([0, 9], 'tired')).toBeGreaterThan(100);
  });
  it('three goals and he is beaten; one is not enough', () => {
    const [s, e] = fight('goalie', 'goalie'), g = level15.goals[0];
    const score = () => {
      s.pucks.push({ id: s.nextId++, x: g.x + g.w - 0.4, y: LAKE_Y + 0.1, z: g.z + 0.6, vx: 0, vz: -40, power: 1, left: 5, t: 0, last: 0 });
      run(s, 0.1);
    };
    score();
    expect(s.enemies).toContain(e);
    expect(e.state).toBe('sulk');
    score();
    score();
    expect(seen(s, 'goal').map((q) => q.n)).toEqual([1, 2, 3]);
    expect(s.enemies).not.toContain(e);
  });
  it('he gets across for a slow shot from far out, and can be beaten by a hard one in the corner', () => {
    const shoot = (speed, x) => {
      const [s, e] = fight('goalie', 'goalie'), g = level15.goals[0];
      s.level.obstacles = s.level.obstacles.filter((o) => o.look === 'post');
      wait(s, 3, () => Math.abs(e.z - g.z - GOALIE.out) < 0.3);
      s.bolts = [];
      e.wait = 99;
      s.pucks.push({ id: s.nextId++, x, y: LAKE_Y + 0.1, z: g.z + (speed > 30 ? 15 : 22), vx: 0, vz: -speed, power: 1, left: 0, t: 0, last: 0 });
      s.drainEvents();
      run(s, 2);
      return seen(s, 'goal').length;
    };
    expect(shoot(17, 0)).toBe(0);
    expect(shoot(17, 1.6)).toBe(0);
    expect(shoot(46, 3.2) + shoot(46, -3.2)).toBeGreaterThan(0);
  });
  it('the goalie always finds his way back to his net', () => {
    const [s, e] = fight('goalie', 'goalie');
    s.placePlayer({ x: 0, z: -188 });
    expect(wait(s, 8, () => (s.player.hp = PLAYER.hp, e.state === 'sprawl'))).toBe(true);
    s.placePlayer({ x: 0, z: -165 });
    expect(wait(s, 9, () => (s.player.hp = PLAYER.hp, e.state === 'skate' && Math.hypot(e.x, e.z + 198 - GOALIE.out) < 1.5))).toBe(true);
  });
});

describe('the Ice Grinder', () => {
  it('charges till he hits something, and is stuck there', () => {
    const [s, e] = fight('grinder', 'grinder');
    Object.assign(e, { state: 'charge', t: 0, yaw: Math.PI / 2, x: 0, z: -262 });
    s.player.invuln = 99;
    expect(wait(s, 4, () => e.state === 'tired')).toBe(true);
    expect(seen(s, 'crunch')).toHaveLength(1);
    expect(s.slicks.length).toBeGreaterThan(3);
    run(s, GRINDER.stuck - 0.5);
    expect(e.state).toBe('tired');
  });
  it('his wave runs out through the ice: jump it', () => {
    const go = (jump) => {
      const [s, e] = fight('grinder', 'grinder');
      s.placePlayer({ x: 0, z: -245 });
      s.player.invuln = 0;
      Object.assign(e, { state: 'rear', t: GRINDER.rear - 0.02, yaw: 0, x: 0, z: -262 });
      run(s, 0.1);
      e.t = -99;
      wait(s, 3, () => e.wave > 11.5);
      run(s, 0.8, { jump });
      return s.player.hp;
    };
    expect(go(false)).toBe(PLAYER.hp - GRINDER.waveDamage);
    expect(go(true)).toBe(PLAYER.hp);
  });
  it('angry, he calls the team and spins; and the wet ice dries', () => {
    const [s, e] = fight('grinder', 'grinder');
    e.hp = e.maxHp * 0.4;
    run(s, STEP);
    expect(s.enemies.filter((o) => o.type === 'winger')).toHaveLength(2);
    s.enemies = [e];
    Object.assign(e, { state: 'donut', t: 0 });
    s.player.invuln = 99;
    expect(wait(s, 5, () => e.state === 'tired')).toBe(true);
    expect(seen(s, 'dizzy')).toHaveLength(1);
    e.state = 'tired';
    e.t = -99;
    run(s, GRINDER.slick + 0.5);
    expect(s.slicks).toHaveLength(0);
  });
});

describe('the lake', () => {
  it('is flat, with banks all round it', () => {
    for (let z = level15.shore - 1; z > level15.home.z - 6; z -= 5) {
      for (const x of [-20, -7, 0, 9, 21]) expect(landHeight(level15, x, z)).toBeCloseTo(LAKE_Y, 5);
      for (const s of [-1, 1]) expect(landHeight(level15, s * (level15.halfWidth + 7), z)).toBeGreaterThan(LAKE_Y + 1.2);
    }
    expect(surfaceAt(level15, 0, level15.shore + 12).height).toBeCloseTo(LAKE_Y, 1);
  });
  it('checkpoints, waves and finds are on the right side of their gates, and clear of what stands about', () => {
    let last = level15.start.z;
    for (const e of level15.encounters) {
      expect(e.checkpoint.z).toBeLessThan(last);
      expect(e.checkpoint.z).toBeGreaterThan(e.triggerZ);
      for (const w of e.waves.flat()) expect(w.z).toBeGreaterThan(e.gateZ + 1);
      for (const q of [e.checkpoint, ...e.waves.flat()]) for (const o of level15.obstacles) expect(Math.hypot(q.x - o.x, q.z - o.z), `${q.x},${q.z}`).toBeGreaterThan(o.r + 1.6);
      last = e.gateZ;
    }
    expect(level15.home.z).toBeLessThan(last);
  });
  it.each([1, 2, 3])('can be won (seed %i)', (seed) => {
    const s = new Sim(level15, { seed });
    let died = 0;
    for (let i = 0; i < 60 * 300 && s.phase !== 'won'; i++) {
      if (s.phase === 'dead') (died++, s.respawn());
      s.update(STEP, botInput(s));
    }
    expect(s.phase).toBe('won');
    expect(died).toBeLessThan(4);
  }, 60000);
});
