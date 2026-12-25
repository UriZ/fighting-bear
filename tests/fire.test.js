import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { level7 } from '../src/levels/level7.js';
import { botInput } from '../src/sim/bot.js';
import { lavaAt, openCrack, riverAt } from '../src/sim/lava.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { LAVA, MAMMOTH, SWORD_MOVES, SWORD_RESET, WEAPONS } from '../src/sim/tuning.js';

const run = (s, sec, input = {}) => {
  const ev = [];
  for (let t = 0; t < sec; t += STEP) {
    s.update(STEP, { ...NO_INPUT, aimX: s.player.x, aimZ: s.player.z - 10, ...(typeof input === 'function' ? input(s) : input) });
    ev.push(...s.drainEvents());
  }
  return ev;
};
/** Out on the plain with nothing about. */
const plain = (opts = {}) => {
  const s = new Sim(level7, opts);
  s.level.obstacles = [];
  s.level.lava = [];
  s.pickups = [];
  s.placePlayer({ x: 0, z: -40 });
  s.player.invuln = 0;
  s.active = true; // no encounters starting up
  s.drainEvents();
  return s;
};
/** The bear and the mammoth in his arena. */
const arena = (opts) => {
  const s = new Sim(level7, opts);
  const enc = level7.encounters.at(-1);
  s.level.obstacles = [];
  s.pickups = [];
  s.placePlayer({ x: 0, z: enc.arena.z + 8 });
  s.cleared = level7.encounters.length - 1;
  s.update(STEP, NO_INPUT);
  s.player.invuln = 0;
  s.active = true;
  s.enemies = [];
  const e = s.spawn({ type: 'mammoth', x: 0, z: enc.arena.z - 6 });
  s.drainEvents();
  return { s, e };
};

describe('fire and ice', () => {
  it('is the seventh level, on foot, with lava', () => {
    expect(LEVELS[6]).toBe(level7);
    const s = new Sim(level7);
    expect(s.level.lava.length).toBeGreaterThan(5);
    expect(s.player.riding).toBeFalsy();
  });
  it('keeps every pool clear of the path the gates leave open', () => {
    for (const enc of level7.encounters) for (const o of level7.lava) expect(Math.abs(o.z - enc.gateZ)).toBeGreaterThan(o.r + 2);
  });
  it('burns him and throws him out of an open pool', () => {
    const s = plain();
    s.level.lava.push({ x: 0, z: -40, r: 2.5 });
    const ev = run(s, 1);
    expect(ev.some((e) => e.type === 'burn')).toBe(true);
    expect(s.player.hp).toBeLessThanOrEqual(100 - LAVA.burn);
    run(s, 2);
    expect(lavaAt(s.level, s.player.x, s.player.z, -0.35)).toBeNull();
  });
  it('lets him jump a crack', () => {
    const s = plain();
    run(s, 0.3, { jump: true });
    expect(s.player.grounded).toBe(false);
    openCrack(s, s.player.x, s.player.z, 1.2);
    let burnt = false;
    for (let i = 0; i < 10; i++) burnt ||= run(s, STEP).some((e) => e.type === 'burn');
    expect(burnt).toBe(false);
  });
  it('closes the cracks again', () => {
    const s = plain();
    openCrack(s, 5, -60);
    expect(s.level.lava).toHaveLength(1);
    run(s, LAVA.crack + 0.1);
    expect(s.level.lava).toHaveLength(0);
  });
  it('burns a wolf that runs through it, but not the mammoth', () => {
    const s = plain();
    const w = s.spawn({ type: 'wolf', x: 8, z: -70 });
    const m = s.spawn({ type: 'mammoth', x: -8, z: -70 });
    s.level.lava.push({ x: 8, z: -70, r: 3 }, { x: -8, z: -70, r: 3 });
    const [wh, mh] = [w.hp, m.hp];
    s.player.invuln = 1e9;
    run(s, 0.3);
    expect(w.hp).toBeLessThan(wh);
    expect(m.hp).toBe(mh);
  });
  it('burns quietly: no hit, with its sound and hit-stop, on every frame', () => {
    const s = plain();
    const w = s.spawn({ type: 'wolf', x: 8, z: -70 });
    w.frozen = 99;
    s.level.lava.push({ x: 8, z: -70, r: 3 });
    const ev = run(s, 0.3);
    expect(w.hp).toBeLessThan(62);
    expect(ev.filter((e) => e.type === 'hit')).toHaveLength(0);
  });
});

describe('breaking through the ice', () => {
  /** A spot over the middle of a lava river, out on the open plain. */
  const overRiver = (s, x) => {
    for (let z = -100; z > -125; z -= 0.1) if (riverAt(s.level, x, z) && riverAt(s.level, x, z - 1) && riverAt(s.level, x, z + 1)) return z;
    throw new Error('no river');
  };
  it('opens on lava over a river: he is burned and thrown out, not dropped in the water', () => {
    const s = plain();
    s.cleared = 1; // in the second fight's stretch, so its gates don't hold him back
    const z = overRiver(s, 0);
    s.placePlayer({ x: 0, z });
    s.player.invuln = 0;
    s.openHole(0, z, 1.6);
    expect(s.level.holes).toHaveLength(0);
    expect(lavaAt(s.level, 0, z)).not.toBeNull();
    const ev = run(s, 0.5);
    expect(ev.some((e) => e.type === 'burn')).toBe(true);
    expect(s.player.swimming).toBe(false);
    expect(s.player.hp).toBeLessThan(100);
  });
  it('opens on lava away from the rivers too: there is lava under all the ice here', () => {
    const s = plain();
    expect(riverAt(s.level, 0, -88)).toBeNull();
    s.openHole(0, -88, 1.6);
    expect(s.level.holes).toHaveLength(0);
    expect(lavaAt(s.level, 0, -88)).not.toBeNull();
  });
  it('still opens on water on the other ice levels', () => {
    const level = LEVELS[0];
    expect(level.fire).toBeFalsy();
    const s = new Sim(level, { seed: 1 });
    const { x, z } = level.start;
    s.openHole(x, z - 6, 1.6);
    expect(s.level.holes).toHaveLength(1);
  });
});

describe('the mammoth', () => {
  it('charges, and runs himself dizzy into the edge of the arena', () => {
    const { s, e } = arena();
    s.player.invuln = 1e9;
    Object.assign(e, { state: 'scrape', t: 0, yaw: Math.PI / 2 });
    s.player.x = 12; // straight ahead of him, and the wall beyond
    s.player.z = e.z;
    const ev = run(s, MAMMOTH.scrape + 3);
    expect(ev.some((x) => x.type === 'rush')).toBe(true);
    expect(ev.some((x) => x.type === 'stuck')).toBe(true);
    expect(['tired', 'circle']).toContain(e.state);
  });
  it('hits hard if the charge catches him', () => {
    const { s, e } = arena();
    Object.assign(e, { state: 'charge', t: 0.5, yaw: 0 });
    s.player.x = e.x;
    s.player.z = e.z + 4;
    run(s, 0.5);
    expect(s.player.hp).toBeLessThanOrEqual(100 - MAMMOTH.chargeDamage);
  });
  it('takes more damage while he is dazed', () => {
    const a = arena(), b = arena();
    Object.assign(b.e, { state: 'tired', t: 0 });
    a.s.damage(a.e, 100);
    b.s.damage(b.e, 100);
    expect(b.e.maxHp - b.e.hp).toBeGreaterThan(a.e.maxHp - a.e.hp);
  });
  it('stamps a shock wave that a standing bear takes and a jumping bear clears', () => {
    const hit = (jump) => {
      const { s, e } = arena();
      Object.assign(e, { state: 'rear', t: MAMMOTH.rear - STEP / 2, yaw: 0, attacks: 1 });
      s.player.x = e.x;
      s.player.z = e.z + e.r + 9;
      const ev = run(s, 1.6, (o) => ({ jump: jump && Math.abs(Math.hypot(o.player.x - (e.wx ?? 0), o.player.z - (e.wz ?? 0)) - (e.wave ?? 0)) < 2.2 }));
      return { s, ev };
    };
    const stood = hit(false), jumped = hit(true);
    expect(stood.ev.some((x) => x.type === 'stomp')).toBe(true);
    expect(stood.ev.some((x) => x.type === 'fissure')).toBe(true);
    expect(stood.s.player.hp).toBeLessThanOrEqual(100 - MAMMOTH.waveDamage);
    expect(jumped.ev.filter((x) => x.type === 'hurt' && x.damage === MAMMOTH.waveDamage)).toHaveLength(0);
  });
  it('calls up wolves when he is half beaten', () => {
    const { s, e } = arena();
    s.player.invuln = 1e9;
    e.hp = e.maxHp * 0.45;
    const ev = run(s, 0.2);
    expect(ev.some((x) => x.type === 'enrage')).toBe(true);
    expect(s.enemies.filter((x) => x.type === 'wolf')).toHaveLength(2);
  });
});

describe('the light sword', () => {
  const armed = () => {
    const s = plain();
    s.weapons.push('sword');
    s.equip('sword');
    return s;
  };
  it('cuts what is in front of him and nothing behind', () => {
    const s = armed();
    const front = s.spawn({ type: 'wolf', x: 0, z: -43 });
    const back = s.spawn({ type: 'wolf', x: 0, z: -37 });
    for (const w of [front, back]) w.frozen = 99;
    const [fh, bh] = [front.hp, back.hp];
    const ev = run(s, WEAPONS.sword.swing, { fire: true, aimX: 0, aimZ: -50 });
    expect(ev.some((e) => e.type === 'swing')).toBe(true);
    expect(front.hp).toBeLessThan(fh);
    expect(back.hp).toBe(bh);
  });
  it('swings back and forth while fire is held, and never heats up or fires the laser', () => {
    const s = armed();
    const ev = run(s, WEAPONS.sword.swing * 3.5, { fire: true, aimX: 0, aimZ: -50 });
    const dirs = ev.filter((e) => e.type === 'swing').map((e) => e.dir);
    expect(dirs.length).toBeGreaterThanOrEqual(3);
    expect(dirs[0]).toBe(-dirs[1]);
    expect(s.player.heat).toBe(0);
    expect(s.player.firing).toBe(false);
  });
  it('knocks a bolt out of the air', () => {
    const s = armed();
    s.bolts.push({ id: 999, x: 0, y: 1.3, z: -42.5, vx: 0, vy: 0, vz: 0.01, t: 0, damage: 10 });
    const ev = run(s, WEAPONS.sword.swing, { fire: true, aimX: 0, aimZ: -50 });
    expect(ev.some((e) => e.type === 'deflect')).toBe(true);
    expect(s.player.hp).toBe(100);
  });
  it('runs through the whole combo while fire is held, then starts it again', () => {
    const s = armed();
    const total = SWORD_MOVES.reduce((a, m) => a + WEAPONS.sword.swing * m.time, 0);
    // Every move runs on to the end of its last frame, so the whole combo takes a little longer than the sum.
    const ev = run(s, total + 0.2, { fire: true, aimX: 0, aimZ: -50 });
    const moves = ev.filter((e) => e.type === 'swing').map((e) => e.move);
    expect(moves).toEqual([...SWORD_MOVES.map((m) => m.name), 'sweep']);
  });
  it('starts the combo again after a pause', () => {
    const s = armed();
    run(s, WEAPONS.sword.swing * 2.5, { fire: true, aimX: 0, aimZ: -50 });
    run(s, WEAPONS.sword.swing + SWORD_RESET + 0.1);
    const ev = run(s, 0.05, { fire: true, aimX: 0, aimZ: -50 });
    expect(ev.find((e) => e.type === 'swing').move).toBe('sweep');
  });
  it('spins round to hit what is behind him', () => {
    const s = armed();
    s.player.combo = SWORD_MOVES.findIndex((m) => m.name === 'spin') - 1;
    s.player.swingGap = 0;
    const back = s.spawn({ type: 'wolf', x: 0, z: -37 });
    back.frozen = 99;
    const hp = back.hp;
    const ev = run(s, WEAPONS.sword.swing * 1.7, { fire: true, aimX: 0, aimZ: -50 });
    expect(ev.find((e) => e.type === 'swing').move).toBe('spin');
    expect(back.hp).toBeLessThan(hp);
  });
  /** Armed, with the next swing being `move`. */
  const before = (move) => {
    const s = armed(), i = SWORD_MOVES.findIndex((m) => m.name === move);
    if (i > 0) Object.assign(s.player, { combo: i - 1, swingGap: 0 });
    return s;
  };
  const dummy = (s, x, z, hp = 500) => Object.assign(s.spawn({ type: 'wolf', x, z }), { frozen: 99, hp });
  it('somersaults forward over a wolf and slams down all round where he lands', () => {
    const s = before('leap'), p = s.player;
    // One he leaps over, ending up behind him, and one just ahead of where he lands.
    const over = dummy(s, 0, -42.5), ahead = dummy(s, 0, -48.5);
    let top = 0;
    const ev = run(s, WEAPONS.sword.swing * 3, (q) => ((top = Math.max(top, q.player.y)), { fire: q.time < 0.05, aimX: 0, aimZ: -60 }));
    expect(top).toBeGreaterThan(1.5);
    expect(p.z).toBeLessThan(-44);
    expect(ev.filter((e) => e.type === 'swordslam')).toHaveLength(1);
    expect(over.hp).toBeLessThan(500);
    expect(ahead.hp).toBeLessThan(500);
    expect(p.z).toBeLessThan(over.z);
  });
  it('twirls the blade, cutting three times', () => {
    const s = before('twirl'), w = dummy(s, 0, -42.5);
    const ev = run(s, WEAPONS.sword.swing * 1.85, { fire: true, aimX: 0, aimZ: -60 });
    expect(ev.find((e) => e.type === 'swing').move).toBe('twirl');
    expect(ev.filter((e) => e.type === 'slice' && e.id === w.id)).toHaveLength(3);
  });
  it('lunges in with a stab that reaches further than any cut', () => {
    const s = before('thrust'), z0 = s.player.z, w = dummy(s, 0, -40 - 7.2);
    run(s, WEAPONS.sword.swing * 0.95, { fire: true, aimX: 0, aimZ: -60 });
    expect(s.player.z).toBeLessThan(z0 - 0.8);
    expect(w.hp).toBeLessThan(500);
  });
  it('cuts further with the sword in one paw, and stabs twice like a fencer', () => {
    const far = before('slash'), w = dummy(far, 0, -45.5);
    run(far, WEAPONS.sword.swing * 1.1, { fire: true, aimX: 0, aimZ: -60 });
    expect(w.hp).toBeLessThan(500);
    const s = before('fence'), v = dummy(s, 0, -44);
    const ev = run(s, WEAPONS.sword.swing * 1.35, { fire: true, aimX: 0, aimZ: -60 });
    expect(ev.filter((e) => e.type === 'slice' && e.id === v.id && e.move === 'fence')).toHaveLength(2);
  });
  it('turns once round with the sword out, hitting what is behind him', () => {
    const s = before('reel'), w = dummy(s, 0, -36.5);
    run(s, WEAPONS.sword.swing * 1.3, { fire: true, aimX: 0, aimZ: -60 });
    expect(w.hp).toBeLessThan(500);
  });
  it('chops further than it sweeps, and harder', () => {
    const at = (move) => {
      const s = armed();
      s.player.combo = SWORD_MOVES.findIndex((m) => m.name === move) - 1;
      if (s.player.combo < 0) delete s.player.combo;
      s.player.swingGap = 0;
      // Just out of a sweep's reach, inside the chop's.
      const w = s.spawn({ type: 'wolf', x: 0, z: -45.3 });
      w.frozen = 99;
      w.hp = 500;
      const hp = w.hp;
      run(s, WEAPONS.sword.swing * 1.3, { fire: true, aimX: 0, aimZ: -50 });
      return hp - w.hp;
    };
    expect(at('sweep')).toBe(0);
    expect(at('chop')).toBeGreaterThan(WEAPONS.sword.damage);
  });
  it('can be found in the ice on the way', () => {
    expect(level7.pickups.some((o) => o.weapon === 'sword' && o.ice)).toBe(true);
  });
});

describe('the bot', () => {
  for (const seed of [1, 2, 3])
    it(`finishes fire and ice, seed ${seed}`, () => {
      const s = new Sim(level7, { seed });
      for (let i = 0; i < 60 * 300 && s.phase !== 'won'; i++) {
        s.update(STEP, botInput(s));
        s.drainEvents();
        expect(Number.isFinite(s.player.x + s.player.y + s.player.z)).toBe(true);
        if (s.phase === 'dead') s.respawn();
      }
      expect(s.phase).toBe('won');
      expect(s.stats.deaths).toBeLessThan(3);
    }, 60_000);
});
