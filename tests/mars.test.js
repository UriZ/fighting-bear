import { describe, expect, it } from 'vitest';
import { ROUTE, level8 } from '../src/levels/level8.js';
import { LEVELS } from '../src/levels/index.js';
import { botInput } from '../src/sim/bot.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { CATCH, FLY, takeoffTime } from '../src/sim/tuning.js';
import { LAUNCH, launchRise } from '../src/sim/fly.js';
import { buildWorld, landHeight, surfaceAt } from '../src/sim/world.js';
import { trip } from '../src/view/space.js';
import { SKINS } from '../src/view/martians.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    s.update(STEP, typeof input === 'function' ? input(s) : { ...NO_INPUT, ...input });
    ev.push(...s.drainEvents());
  }
  return ev;
};
/** In the rocket on the pad, nothing else about. */
const aboard = () => {
  const s = new Sim(level8);
  s.level.spawns = [];
  s.placePlayer({ x: level8.board.x, z: level8.board.z + 1 });
  s.boarding = run(s, STEP);
  return s;
};

describe('To Mars', () => {
  it('is the eighth level, and its route runs in order from the pad to the landing', () => {
    expect(LEVELS[7]).toBe(level8);
    expect(level8.space && level8.sky).toBe(true);
    const order = [ROUTE.launch, ROUTE.earth, ROUTE.moon, ...ROUTE.belt, ...ROUTE.warp, ...ROUTE.entry, ROUTE.land];
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeLessThan(order[i - 1]);
    expect(level8.rideEnd).toBeLessThan(ROUTE.land);
  });

  it('counts down 3, 2, 1 on the pad, then lifts off straight up', () => {
    const s = aboard();
    expect(s.player.riding && s.player.flying).toBe(true);
    const x0 = s.player.x, z0 = s.player.z, ground = Math.max(0, landHeight(s.level, x0, z0));
    const ev = [...s.boarding, ...run(s, LAUNCH.lift - 0.05)];
    expect(ev.filter((e) => e.type === 'countdown').map((e) => e.n)).toEqual([3, 2, 1]);
    // Still on the pad through the countdown.
    expect(s.player.y).toBeCloseTo(ground, 5);
    expect(Math.hypot(s.player.x - x0, s.player.z - z0)).toBeLessThan(1);
    const lift = run(s, 1.6);
    expect(lift.some((e) => e.type === 'countdown' && e.n === 0)).toBe(true);
    // Going up much faster than along.
    const up = s.player.y - ground, along = Math.abs(s.player.z - z0);
    expect(up).toBeGreaterThan(0.2);
    expect(up).toBeGreaterThan(along);
  });

  it('is up at the top of its climb when the launch ends, and flies on from there', () => {
    const s = aboard();
    const ev = run(s, takeoffTime(s.level) + 0.05);
    expect(ev.some((e) => e.type === 'takeoff')).toBe(true);
    expect(s.player.y).toBeGreaterThan(LAUNCH.height - 1);
    expect(s.player.grounded).toBe(false);
    run(s, 2);
    expect(s.player.vz).toBeLessThan(-FLY.speed * 0.8);
  });

  it('rises smoothly: never down, never a jump', () => {
    let last = 0;
    for (let k = 0; k <= 1.0001; k += 0.001) {
      const r = launchRise(k);
      expect(r).toBeGreaterThanOrEqual(last);
      expect(r - last).toBeLessThan(0.01);
      last = r;
    }
    expect(launchRise(0)).toBe(0);
    expect(launchRise(1)).toBe(1);
    expect(takeoffTime(level8)).toBe(FLY.launch);
    expect(takeoffTime(LEVELS[5])).toBe(FLY.takeoff);
  });

  it('a rocket mounted again in flight does not launch again', () => {
    const s = aboard();
    run(s, takeoffTime(s.level) + 0.1);
    s.placePlayer({ x: 0, z: -400 });
    expect(s.player.takeoff ?? takeoffTime(s.level)).toBeGreaterThanOrEqual(takeoffTime(s.level));
  });

  it('dying after the landing puts him back on Mars on foot, not in the rocket', () => {
    const s = new Sim(level8);
    // He flew here: the rocket isn't waiting on the pad any more.
    s.pickups = s.pickups.filter((o) => !o.board);
    s.placePlayer({ x: 0, z: -1560 });
    run(s, 0.2);
    s.player.hp = 0;
    run(s, 4);
    expect(s.player.z).toBeLessThan(level8.rideEnd);
    expect(s.player.riding).toBeFalsy();
    // And the rocket isn't put back on the pad on Earth.
    expect(s.pickups.some((o) => o.board)).toBe(false);
  });

  it('the sky goes from the Earth, through space and warp, to Mars', () => {
    const at = (z) => trip(z);
    expect(at(0).earthSky).toBe(1);
    expect(at(0).marsSky).toBe(0);
    const belt = at((ROUTE.belt[0] + ROUTE.belt[1]) / 2);
    expect(belt.earthSky + belt.marsSky).toBe(0);
    expect(belt.moon.show + belt.mars.show).toBeGreaterThan(0);
    expect(at((ROUTE.warp[0] + ROUTE.warp[1]) / 2).warp).toBe(1);
    expect(at(ROUTE.belt[0]).warp).toBe(0);
    expect(at(ROUTE.entry[0] - 40).entry).toBeGreaterThan(0.9);
    expect(at(ROUTE.land).marsSky).toBe(1);
    expect(at(ROUTE.land).entry).toBe(0);
    // Mars grows as he gets nearer.
    expect(at(-1200).mars.size).toBeGreaterThan(at(-800).mars.size);
    for (let z = 10; z > -1600; z -= 7) for (const v of Object.values(at(z)).flatMap((o) => (typeof o === 'number' ? [o] : Object.values(o)))) expect(Number.isFinite(v)).toBe(true);
  });

  it('every martian and machine in the level has a look of its own', () => {
    const skins = [...level8.spawns, ...level8.encounters.flatMap((e) => e.waves?.flat() ?? e.enemies ?? [])].map((o) => o.skin).filter(Boolean);
    expect(skins.length).toBeGreaterThan(3);
    for (const k of skins) expect(SKINS[k], k).toBeTypeOf('function');
  });

  it('the bot flies to Mars and wins', () => {
    const s = new Sim(level8, { seed: 2 });
    let t = 0;
    while (s.phase === 'playing' && t < 320) {
      s.update(STEP, botInput(s));
      s.drainEvents();
      t += STEP;
    }
    expect(s.phase).toBe('won');
  }, 60000);
});

describe('martian guns', () => {
  /** On Mars on foot, with one martian of `skin` a little way off and nothing else about. */
  const facing = (type, skin, d = 12) => {
    const s = new Sim(level8, { seed: 4 });
    s.level.spawns = [];
    // He flew here: the rocket isn't waiting on the pad any more.
    s.pickups = s.pickups.filter((o) => !o.board);
    const { x, z } = level8.encounters[0].checkpoint;
    s.placePlayer({ x, z });
    run(s, 0.2);
    s.enemies = [];
    s.spawn({ type, skin, x, z: z - d });
    s.player.invuln = 1e9;
    return s;
  };
  it('a martian takes ray-gun shots at him while it circles, and they are ray bolts, not snowballs', () => {
    const s = facing('wolf', 'martian');
    const ev = run(s, 6);
    const shots = ev.filter((e) => e.type === 'bolt');
    expect(shots.length).toBeGreaterThan(1);
    expect(shots.every((e) => e.ray)).toBe(true);
    expect(ev.some((e) => e.type === 'throw')).toBe(false);
  });
  it('a zapper fires its ray gun: fast and straight, no snowballs', () => {
    const s = facing('hooded', 'zapper', 14);
    let seen = null;
    for (let t = 0; t < 8 && !seen; t += STEP) {
      s.update(STEP, NO_INPUT);
      s.drainEvents();
      seen = s.bolts[0];
    }
    expect(seen).toBeTruthy();
    expect(seen.snow).toBeFalsy();
    expect(seen.ray).toBe(true);
    expect(Math.hypot(seen.vx, seen.vz)).toBeGreaterThan(25);
  });
  it('the ray gun hurts', () => {
    const s = facing('wolf', 'martian', 14);
    s.player.invuln = 0;
    // Keep the martian circling, never leaping, so only its gun can hurt him.
    for (let t = 0; t < 8 && s.player.hp === 100; t += STEP) {
      s.enemies[0].wait = 1e9;
      s.update(STEP, NO_INPUT);
      s.drainEvents();
    }
    expect(s.player.hp).toBeLessThan(100);
  });
  it('the wolves back home have no guns', () => {
    const s = facing('wolf', undefined);
    expect(run(s, 6).some((e) => e.type === 'bolt')).toBe(false);
  });
});

describe('breaking things on Mars', () => {
  const onMars = () => {
    const s = new Sim(level8, { seed: 4 });
    s.level.spawns = [];
    s.pickups = s.pickups.filter((o) => !o.board);
    s.placePlayer(level8.encounters[0].checkpoint);
    run(s, 0.2);
    s.enemies = [];
    s.player.invuln = 1e9;
    return s;
  };
  it('has plenty of rocks and base buildings, all where he can reach them', () => {
    const s = onMars();
    const mars = s.level.obstacles.filter((o) => o.look);
    expect(mars.filter((o) => o.look === 'rock').length).toBeGreaterThan(14);
    for (const look of ['dome', 'mast', 'tank']) expect(mars.some((o) => o.look === look), look).toBe(true);
    for (const o of mars) expect(Math.abs(o.x) - o.r, `${o.look} at ${o.z}`).toBeLessThan(level8.halfWidth);
    // Bigger rocks take more hitting.
    const rocks = mars.filter((o) => o.look === 'rock').sort((a, b) => a.r - b.r);
    expect(rocks.at(-1).hp).toBeGreaterThan(rocks[0].hp * 2);
  });
  it('a rock clawed enough chips, then breaks', () => {
    const s = onMars();
    const rock = s.level.obstacles.find((o) => o.look === 'rock' && o.z < -1550 && o.z > -1570);
    s.placePlayer({ x: rock.x, z: rock.z + rock.r + 1.2 });
    const ev = run(s, 12, (q) => ({ ...NO_INPUT, claw: true, aimX: rock.x, aimZ: rock.z }));
    expect(ev.some((e) => e.type === 'blockHit' && e.id === rock.id)).toBe(true);
    expect(ev.some((e) => e.type === 'iceBreak' && e.id === rock.id && e.look === 'rock')).toBe(true);
    expect(s.level.obstacles.includes(rock)).toBe(false);
  });
  it('a fuel tank blows up the martians round it, and not him from a safe distance', () => {
    const s = onMars();
    const tank = s.level.obstacles.find((o) => o.look === 'tank');
    s.spawn({ type: 'wolf', skin: 'martian', x: tank.x + 2.5, z: tank.z });
    s.player.invuln = 0;
    s.placePlayer({ x: tank.x + 12, z: tank.z });
    const hp = s.player.hp;
    s.damageBlock(tank, 1e4);
    const ev = s.drainEvents();
    expect(ev.some((e) => e.type === 'tankBoom')).toBe(true);
    expect(s.enemies[0].hp).toBeLessThanOrEqual(0);
    expect(s.player.hp).toBe(hp);
  });
  it('a tank going up sets off the one beside it', () => {
    const s = onMars();
    const [a, b] = s.level.obstacles.filter((o) => o.look === 'tank' && o.z > -1660 && o.z < -1645);
    s.damageBlock(a, 1e4);
    expect(s.drainEvents().filter((e) => e.type === 'tankBoom')).toHaveLength(2);
    expect(s.level.obstacles.includes(b)).toBe(false);
  });
});

describe('the lie of the land on Mars', () => {
  const w = buildWorld(level8);
  it('has craters and dunes: not flat', () => {
    let lo = Infinity, hi = -Infinity;
    for (let z = -1560; z > -1900; z -= 1) for (let x = -14; x <= 14; x += 1) {
      const h = landHeight(w, x, z);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    expect(hi - lo).toBeGreaterThan(2.5);
    // In a crater the floor is well down, and the rim stands up round it.
    const [x, z, r] = level8.relief.craters[2];
    expect(landHeight(w, x, z)).toBeLessThan(landHeight(w, x + r, z) - 1.2);
  });
  it('is all land he can walk: no crater is deep enough to be sea, and no slope is a cliff', () => {
    // Every spot is checked, but only the bad ones collected: tens of thousands of `expect`s take longer than the checks.
    const bad = [];
    for (let z = -1490; z > -1935; z -= 0.5)
      for (let x = -16; x <= 16; x += 0.5) {
        const h = landHeight(w, x, z), sx = Math.abs(landHeight(w, x + 0.5, z) - h), sz = Math.abs(landHeight(w, x, z - 0.5) - h);
        if (surfaceAt(w, x, z).kind !== 'land' || !(sx < 0.45) || !(sz < 0.45)) bad.push([x, z, sx, sz]);
      }
    expect(bad).toEqual([]);
  });
  it('is level where the rocket lands, under each gate, and at the den', () => {
    const flat = (z) => {
      const hs = [-10, -5, 0, 5, 10].map((x) => landHeight(w, x, z));
      return Math.max(...hs) - Math.min(...hs);
    };
    expect(flat(-1505)).toBeLessThan(0.8);
    for (const e of level8.encounters) expect(flat(e.gateZ), e.id).toBeLessThan(0.8);
    expect(flat(level8.home.z)).toBeLessThan(0.8);
  });
});

describe('the catch on Mars', () => {
  /** Flying over Mars just before the tower, the launch long done. */
  const coming = () => {
    const s = new Sim(level8, { seed: 2 });
    s.level.spawns = [];
    s.placePlayer({ x: level8.board.x, z: level8.board.z + 1 });
    run(s, STEP);
    const p = s.player;
    Object.assign(p, { takeoff: 99, z: level8.catch.z + 90, y: 14, vz: -14 });
    s.enemies = [];
    return s;
  };
  it('the rocket slows to a stop over the tower, drops upright, is caught in the arms, and he climbs down', () => {
    const s = coming(), C = level8.catch, p = s.player, ground = landHeight(s.level, C.x, C.z);
    let maxY = 0, upright = 0, minStillY = Infinity, ev = [];
    for (let t = 0; t < 20 && p.flying; t += STEP) {
      s.update(STEP, NO_INPUT);
      ev.push(...s.drainEvents());
      if (p.catching) {
        maxY = Math.max(maxY, p.y);
        upright = Math.max(upright, p.catching.upright);
        // It never goes past the tower.
        expect(p.z).toBeGreaterThan(C.z - 0.01);
      }
    }
    const types = ev.map((e) => e.type);
    expect(types).toContain('catchStart');
    expect(types).toContain('caught');
    expect(types.indexOf('caught')).toBeLessThan(types.indexOf('dismount'));
    expect(maxY - ground).toBeGreaterThan(CATCH.high - 1);
    expect(upright).toBeCloseTo(1, 6);
    // Down on Mars, on foot, beside the tower, and the rocket left hanging in its arms.
    expect(p.flying).toBe(false);
    expect(p.riding).toBe(false);
    expect(Math.abs(p.y - landHeight(s.level, p.x, p.z))).toBeLessThan(0.05);
    expect(s.level.caughtRocket.y - ground).toBeCloseTo(CATCH.hang, 1);
  });
  it('comes in smoothly: no jump in where the rocket is from one moment to the next', () => {
    const s = coming(), p = s.player;
    let last = null;
    for (let t = 0; t < 14 && p.flying; t += STEP) {
      s.update(STEP, NO_INPUT);
      s.drainEvents();
      if (last && p.flying) expect(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z)).toBeLessThan(0.6);
      last = { x: p.x, y: p.y, z: p.z };
    }
  });
  it('his controls do nothing once the catch has begun', () => {
    const s = coming(), p = s.player;
    for (let t = 0; t < 8 && !p.catching; t += STEP) s.update(STEP, NO_INPUT);
    const a = { x: p.x, y: p.y };
    run(s, 1, { ...NO_INPUT, moveX: 1, moveZ: -1, jump: true, dash: true });
    expect(p.catching).toBeTruthy();
    expect(Math.abs(p.x - level8.catch.x)).toBeLessThan(Math.abs(a.x - level8.catch.x) + 0.01);
  });
});
