import { describe, expect, it } from 'vitest';
import { level6 } from '../src/levels/level6.js';
import { LEVELS } from '../src/levels/index.js';
import { botInput } from '../src/sim/bot.js';
import { courseX, seaHeight } from '../src/sim/sea.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { ENEMY, FLY, GUST, RIDE } from '../src/sim/tuning.js';
import { GUN_Y, gunTarget, stowGuns } from '../src/sim/guns.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    s.update(STEP, typeof input === 'function' ? input(s) : { ...NO_INPUT, ...input });
    ev.push(...s.drainEvents());
  }
  return ev;
};
/** Just found the plane, beside it on the water, with nothing else about. */
const pilot = () => {
  const s = new Sim(level6);
  s.level.spawns = [];
  s.placePlayer({ x: 0, z: -14 });
  run(s, STEP);
  s.drainEvents();
  return s;
};
/** Up in the air at `z`, nothing about. */
const flying = (z = -200, y = 8) => {
  const s = pilot();
  run(s, FLY.takeoff + 0.1);
  Object.assign(s.player, { x: courseX(s.level, z), z, y, vy: 0, pitch: 0, invuln: 0 });
  s.level.obstacles = [];
  s.drainEvents();
  return s;
};
const height = (s) => s.player.y - seaHeight(s.level, s.player.x, s.player.z);

describe('the level', () => {
  it('comes after the sabre-tooth cave', () => {
    expect(LEVELS.at(-1)).toBe(level6);
    expect(LEVELS.indexOf(level6)).toBe(5);
  });
  it('the tall spires always leave a way through, and the short ones can be flown over', () => {
    const tall = level6.bergs.filter((b) => b.h > FLY.top + 2);
    expect(level6.bergs.some((b) => b.h < FLY.top - 6)).toBe(true);
    for (let z = -30; z > level6.encounters[0].triggerZ; z -= 1) {
      let gap = 0, best = 0;
      for (let x = -level6.halfWidth; x <= level6.halfWidth; x += 0.25) best = Math.max(best, (gap = tall.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 1) ? 0 : gap + 0.25));
      expect(best, `at ${z}`).toBeGreaterThan(8);
    }
  });
  it('lands where there is land to walk home on', () => {
    expect(level6.land.some((l) => l.zMax >= level6.rideEnd && l.zMin <= level6.home.z)).toBe(true);
    expect(level6.rideEnd).toBeLessThan(level6.encounters[0].gateZ);
  });
});

describe('the sea plane', () => {
  it('runs along the water, then takes off and climbs', () => {
    const s = pilot();
    expect(s.player.flying).toBe(true);
    expect(s.player.grounded).toBe(true);
    let ev = run(s, FLY.takeoff * 0.8);
    expect(height(s)).toBeLessThan(0.05);
    expect(ev.some((e) => e.type === 'takeoff')).toBe(false);
    ev = run(s, FLY.takeoff * 0.2 + 2, { moveZ: -1 });
    expect(ev.some((e) => e.type === 'takeoff')).toBe(true);
    expect(s.player.grounded).toBe(false);
    expect(height(s)).toBeGreaterThan(FLY.low + 5);
  });
  it('climbs with up and never goes above the top; left alone low down, she skims the waves', () => {
    const s = flying(-200, 8);
    run(s, 6, { moveZ: -1 });
    expect(s.player.y).toBeCloseTo(FLY.top, 1);
    run(s, 6, { moveZ: 1 });
    run(s, 2);
    expect(height(s)).toBeGreaterThan(FLY.low - 0.3);
    expect(height(s)).toBeLessThan(FLY.low + 0.6);
    expect(s.player.skim).toBe(true);
  });
  it('held down, she touches the water on her floats with a splash, and lifts off again', () => {
    const s = flying(-200, 6);
    const ev = run(s, 4, { moveZ: 1 });
    expect(ev.filter((e) => e.type === 'dip').length).toBe(1);
    expect(s.player.wet).toBe(true);
    expect(height(s)).toBeGreaterThan(-0.01);
    run(s, 1.5);
    expect(s.player.wet).toBe(false);
    expect(height(s)).toBeGreaterThan(FLY.low - 0.3);
  });
  it('flies itself forward and steers left and right', () => {
    const s = flying(-200);
    const z = s.player.z;
    run(s, 1);
    expect(z - s.player.z).toBeGreaterThan(FLY.speed * 0.9);
    const x = s.player.x - courseX(s.level, s.player.z);
    run(s, 0.6, { moveX: 1 });
    expect(s.player.x - courseX(s.level, s.player.z)).toBeGreaterThan(x + 3);
  });
  it('loops the loop on Space, comes out at the same height, and scores it', () => {
    const s = flying(-200, 9);
    const ev = run(s, STEP, { jump: true });
    expect(ev.some((e) => e.type === 'jump')).toBe(true);
    let top = 0;
    const more = run(s, FLY.loop + 0.1, (q) => ((top = Math.max(top, q.player.y)), NO_INPUT));
    expect(top).toBeGreaterThan(9 + FLY.loopR * 1.8);
    expect(s.player.y).toBeCloseTo(9, 0);
    const trick = more.find((e) => e.type === 'trick');
    expect(trick?.points).toBe(FLY.loopPoints);
    expect(s.score).toBe(FLY.loopPoints);
  });
  it('cannot loop before take-off', () => {
    const s = pilot();
    const ev = run(s, 0.3, { jump: true });
    expect(ev.some((e) => e.type === 'jump')).toBe(false);
    expect(s.player.loop).toBe(0);
  });
  it('a barrel roll on Shift makes him untouchable, swings him aside, and scores', () => {
    const s = flying();
    const x0 = s.player.x - courseX(s.level, s.player.z);
    run(s, STEP, { dash: true, moveX: 1 });
    expect(s.player.roll).toBeGreaterThan(0);
    expect(s.hurtPlayer(10, s.player)).toBe(false);
    const ev = run(s, FLY.roll + 0.2);
    expect(s.player.roll).toBe(0);
    expect(s.player.x - courseX(s.level, s.player.z) - x0).toBeGreaterThan(FLY.rollSide * 0.8);
    expect(ev.find((e) => e.type === 'trick')?.name).toBe('Barrel roll');
    expect(s.score).toBe(FLY.rollPoints);
    expect(s.hurtPlayer(10, s.player)).toBe(true);
  });
  it('bounces off a spire taller than he is, but flies over a short one', () => {
    const hit = (h) => {
      const s = flying(-200, 9);
      s.level.obstacles = [{ id: 1, kind: 'berg', x: s.player.x, z: -215, r: 3.5, w: 8, h, y: -1, hp: 1e4, maxHp: 1e4 }];
      return run(s, 1.5).some((e) => e.type === 'bump');
    };
    expect(hit(30)).toBe(true);
    expect(hit(6)).toBe(false);
  });
  it('lands on the water before the shore, and he gets out and walks home', () => {
    const s = flying(level6.rideEnd + FLY.approach + 20, 18);
    s.cleared = 1;
    const ev = run(s, 8);
    expect(ev.some((e) => e.type === 'splashdown')).toBe(true);
    expect(ev.some((e) => e.type === 'dismount')).toBe(true);
    expect(s.player.riding).toBe(false);
    run(s, 8, (q) => ({ ...NO_INPUT, moveX: Math.sign(level6.home.x - q.player.x) * 0.3, moveZ: -1 }));
    expect(s.phase).toBe('won');
  });
  it('after a fall he is back in the air at the checkpoint', () => {
    const s = flying(-300);
    run(s, STEP);
    s.player.invuln = 0;
    s.hurtPlayer(1e4, s.player);
    expect(s.phase).toBe('dead');
    s.respawn();
    expect(s.player.riding && s.player.flying).toBe(true);
    expect(s.player.takeoff).toBe(FLY.takeoff);
    expect(s.player.y).toBe(FLY.cruise);
  });
});

describe('the machine guns', () => {
  it('are his in the plane, first in the list, and stay with the plane when he gets out', () => {
    const s = new Sim(level6, { weapons: ['laser', 'mega'] });
    expect(s.weapons).not.toContain('guns');
    s.placePlayer({ x: 0, z: -14 });
    run(s, STEP);
    expect(s.weapon).toBe('guns');
    expect(s.weapons).toEqual(['guns', 'laser', 'mega']);
    stowGuns(s);
    expect(s.weapons).toEqual(['laser', 'mega']);
    expect(s.weapon).toBe('mega');
  });
  it('the turret swings round to where he aims, tips up to a bird above, but not straight up or behind', () => {
    const hits = (dx, dz, dy, aim = [dx, dz]) => {
      const s = flying(-200, 9);
      const p = s.player;
      const e = s.spawn({ type: 'eagle', x: p.x + dx, z: p.z + dz });
      Object.assign(e, { y: 9 + GUN_Y - e.def.center + dy, state: 'circle', wait: 99 });
      s.enemies = [e];
      p.yaw = Math.atan2(aim[0], aim[1]);
      return !!gunTarget(s, p);
    };
    expect(hits(0, -22, 0)).toBe(true);
    expect(hits(18, -6, 0)).toBe(true); // off to the side, with the turret turned
    expect(hits(18, -6, 0, [0, -1])).toBe(false); // ...but not while it points ahead
    expect(hits(0, -22, 12)).toBe(true); // well above: the gun tips up
    expect(hits(0, -10, 30)).toBe(false); // nearly overhead
    expect(hits(0, 22, 0)).toBe(false); // straight behind, past the tail
  });
  it('shred a gull in a short burst', () => {
    const s = flying(-200, 9);
    const g = s.spawn({ type: 'gull', x: s.player.x, z: s.player.z - 20 });
    Object.assign(g, { y: 9 + GUN_Y - g.def.center, wait: 99 });
    const ev = [];
    for (let i = 0; i < 60 && g.hp > 0; i++) {
      g.y = s.player.y + GUN_Y - g.def.center;
      g.z = s.player.z - 20;
      g.x = s.player.x;
      ev.push(...run(s, STEP, { fire: true, aimX: g.x, aimZ: g.z }));
    }
    expect(g.hp).toBeLessThanOrEqual(0);
    const shots = ev.filter((e) => e.type === 'gunfire');
    expect(shots.length).toBeGreaterThan(2);
    expect(shots.length).toBeLessThan(10);
  });
});

describe('what flies', () => {
  it('gulls keep pace, then dive at him and hit if he holds his line', () => {
    const dive = (input) => {
      const s = flying(-200);
      const g = s.spawn({ type: 'gull', x: s.player.x, z: s.player.z - 16 });
      g.wait = 0.4;
      let hurt = false;
      for (let i = 0; i < 60 * 4 && g.attacks === 0 && !hurt; i++) {
        const ev = run(s, STEP, g.state === 'dive' ? input : {});
        hurt = ev.some((e) => e.type === 'hurt');
        if (g.state === 'dive' && g.t >= ENEMY.gull.diveTime - STEP) break;
      }
      expect(g.hp).toBeGreaterThan(0);
      return hurt;
    };
    expect(dive({})).toBe(true);
    expect(dive({ dash: true, moveX: 1 })).toBe(false);
  });
  it('flying fish only leap at him when he flies low', () => {
    const leaps = (y) => {
      const s = flying(-200, y);
      for (let i = 0; i < 4; i++) s.spawn({ type: 'flyfish', x: s.player.x + (i % 2 ? 3 : -3), z: s.player.z - 24 - i * 3 });
      return run(s, 5, { moveZ: 0 }).filter((e) => e.type === 'leap').length;
    };
    expect(leaps(FLY.low)).toBeGreaterThan(0);
    expect(leaps(12)).toBe(0);
  });
  it('anything left behind is gone', () => {
    const s = flying(-200);
    s.spawn({ type: 'gull', x: s.player.x, z: s.player.z + 40 });
    run(s, 0.2);
    expect(s.enemies.length).toBe(0);
  });
  it('a shocked bird hangs in the air instead of dropping to the sea floor', () => {
    const s = flying(-200);
    const g = s.spawn({ type: 'eagle', x: s.player.x, z: s.player.z - 12 });
    g.y = 14;
    g.shock = 1;
    run(s, 0.2);
    expect(g.y).toBeGreaterThan(10);
  });
});

describe('the Thunder Eagle', () => {
  const arena = () => {
    const s = flying(level6.encounters[0].triggerZ + 4, 9);
    run(s, 0.5);
    const e = s.enemies.find((o) => o.type === 'roc');
    expect(e).toBeTruthy();
    return { s, e };
  };
  it('keeps him inside the arena by turning him back', () => {
    const { s } = arena();
    const a = level6.encounters[0].arena;
    run(s, 12, { moveX: 1 });
    expect(Math.hypot(s.player.x - a.x, s.player.z - a.z)).toBeLessThan(a.r);
  });
  it('his ring of wind hurts at its own height, and climbing over it is safe', () => {
    const ring = (dy) => {
      const { s, e } = arena();
      s.enemies = [e];
      Object.assign(e, { state: 'circle', t: -99, x: s.player.x, z: s.player.z - 4, y: s.player.y + 2.1 - dy });
      Object.assign(e, { wave: 0.1, waveHit: false, wx: e.x, wy: e.y, wz: e.z });
      s.player.invuln = 0;
      const hp = s.player.hp;
      run(s, 1, () => ({ ...NO_INPUT }));
      return hp - s.player.hp;
    };
    expect(ring(0)).toBe(GUST.damage);
    expect(ring(GUST.height + 1.5)).toBe(0);
  });
  it('calls the gulls when he is half beaten', () => {
    const { s, e } = arena();
    e.hp = e.maxHp * 0.49;
    const ev = run(s, STEP);
    expect(ev.some((o) => o.type === 'enrage')).toBe(true);
    expect(s.enemies.filter((o) => o.type === 'gull').length).toBe(4);
  });
  it('is hit harder while he gets his breath back after a dive', () => {
    const { s, e } = arena();
    e.state = 'tired';
    const hp = e.hp;
    s.damage(e, 100);
    expect(hp - e.hp).toBe(150);
  });
});

describe('the bot', () => {
  it('flies the whole level, beats the Thunder Eagle, lands and gets home', () => {
    for (const seed of [3, 11]) {
      const s = new Sim(level6, { seed });
      const seen = new Set();
      for (let i = 0; i < 60 * 240 && s.phase === 'playing'; i++) {
        s.update(STEP, botInput(s));
        for (const e of s.drainEvents()) seen.add(e.type);
      }
      expect(s.phase, `seed ${seed}`).toBe('won');
      for (const t of ['board', 'takeoff', 'encounter', 'cleared', 'splashdown', 'dismount']) expect(seen.has(t), t).toBe(true);
      expect(s.stats.deaths).toBe(0);
    }
  }, 60_000);
});

it('a dash on the plane costs the same cooldown as on the board', () => {
  const s = flying();
  run(s, STEP, { dash: true });
  expect(s.player.dashCd).toBeCloseTo(RIDE.dashCooldown, 5);
});
