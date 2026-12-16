import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { MISSILE } from '../src/sim/tuning.js';
import { surfaceAt } from '../src/sim/world.js';
import { createPod } from '../src/view/missiles.js';

const run = (s, seconds, input = {}, each = () => {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    s.update(STEP, { ...NO_INPUT, aimX: s.player.x, aimZ: s.player.z - 50, ...input });
    each(s);
  }
};
const armed = (at = { x: 0, z: 0 }) => {
  const s = new Sim(LEVELS[0], { weapons: ['laser', 'missile'] });
  s.pickups = [];
  s.placePlayer(at);
  s.player.invuln = 999;
  return s;
};
const wolf = (s, x, z, hp = 9999) => Object.assign(s.spawn({ type: 'wolf', x, z }), { stun: 999, hp });
const events = (s, type) => s.drainEvents().filter((e) => e.type === type);

describe('lock-on', () => {
  it('locks enemies ahead one after another, at most four, and ignores those behind', () => {
    const s = armed();
    const behind = wolf(s, 0, 12);
    for (const x of [-6, -3, 0, 3, 6]) wolf(s, x, -20);
    run(s, 0.4);
    expect(s.locks.filter((l) => l.on).length).toBe(1);
    run(s, 0.6);
    expect(s.locks.filter((l) => l.on).length).toBe(4);
    expect(s.locks.some((l) => l.id === behind.id)).toBe(false);
  });
  it('lets go when he turns away, the enemy falls, or another weapon is drawn', () => {
    const s = armed();
    const e = wolf(s, 0, -15);
    run(s, 0.5);
    expect(s.locks.length).toBe(1);
    run(s, 0.1, { aimZ: 50 });
    expect(s.locks.length).toBe(0);
    run(s, 0.5);
    expect(s.locks.length).toBe(1);
    s.damage(e, 1e6);
    run(s, STEP);
    expect(s.locks.length).toBe(0);
    wolf(s, 0, -15);
    run(s, 0.5, { weapon: 'laser' });
    expect(s.locks.length).toBe(0);
  });
});

describe('heat-seeking missiles', () => {
  it('a tap before the lock still sends four once it is on', () => {
    const s = armed();
    wolf(s, 0, -20);
    run(s, STEP, { fire: true });
    run(s, 0.2);
    expect(events(s, 'launch').length).toBe(0);
    run(s, 0.8);
    expect(events(s, 'launch').length).toBe(4);
  });
  it('stay in the air long enough to watch, and all hit', () => {
    const s = armed();
    const e = wolf(s, 4, -24);
    let flight = 0, top = 0;
    run(s, 4, {}, () => {
      if (!flight && s.locks[0]?.on) s.update(STEP, { ...NO_INPUT, aimZ: -50, fire: true });
      flight += s.missiles.length ? STEP : 0;
      for (const m of s.missiles) top = Math.max(top, m.y);
    });
    expect(flight).toBeGreaterThan(1);
    expect(top).toBeGreaterThan(4);
    expect(events(s, 'boom').filter((b) => b.hit === e.id).length).toBe(4);
  });
  it('split between several targets', () => {
    const s = armed();
    const pack = [-5, 0, 5].map((x) => wolf(s, x, -22));
    run(s, 1);
    run(s, 3.5, { fire: false }, (q) => q.time < 1.05 && q.update(STEP, { ...NO_INPUT, aimZ: -50, fire: true }));
    const hit = new Set(events(s, 'boom').map((b) => b.hit));
    for (const e of pack) expect(hit.has(e.id)).toBe(true);
  });
  it('catch a wolf that is running', () => {
    const s = armed();
    const e = wolf(s, -14, -24);
    run(s, 1);
    run(s, STEP, { fire: true });
    run(s, 4, {}, () => (e.x = Math.min(14, e.x + 8 * STEP)));
    expect(events(s, 'boom').filter((b) => b.hit === e.id).length).toBeGreaterThanOrEqual(3);
  });
  it('fly over ice to what hides behind it', () => {
    const s = armed({ x: 8, z: -8 });
    const e = wolf(s, 8, -34); // a pillar stands at z -24
    run(s, 1);
    run(s, STEP, { fire: true });
    run(s, 4);
    expect(events(s, 'boom').filter((b) => b.hit === e.id).length).toBe(4);
  });
  it('go for someone else when their target falls', () => {
    const s = armed();
    const a = wolf(s, 0, -22), b = wolf(s, 9, -26);
    run(s, 1);
    s.locks = s.locks.filter((l) => l.id === a.id);
    run(s, 0.5, { fire: true });
    s.damage(a, 1e6);
    s.drainEvents();
    run(s, 4);
    expect(events(s, 'boom').some((o) => o.hit === b.id)).toBe(true);
  });
  it('follow a shark under water', () => {
    const s = armed({ x: 0, z: -62 });
    const e = Object.assign(s.spawn({ type: 'shark', x: 12, z: -86 }), { hp: 9999, y: -0.5 });
    s.cleared = 1;
    run(s, 8, { aimX: 12, aimZ: -86, fire: true });
    expect(e.hp).toBeLessThan(9999);
  });
  it('with nothing to chase they fly straight and break the ice ahead', () => {
    const s = armed({ x: 8, z: -8 });
    run(s, STEP, { fire: true });
    run(s, 4);
    expect(events(s, 'iceBreak').length).toBe(1);
    expect(s.missiles.length).toBe(0);
  });
  it('reload, never overheat, and are cleared by a fall', () => {
    const s = armed();
    run(s, 1, { fire: true });
    expect(s.player.ammo).toBe(0);
    expect(s.player.heat).toBe(0);
    run(s, MISSILE.reload);
    expect(s.player.ammo).toBe(4);
    run(s, 0.3, { fire: true });
    expect(s.missiles.length).toBeGreaterThan(0);
    s.phase = 'dead';
    s.respawn();
    expect([s.missiles.length, s.player.ammo]).toEqual([0, 4]);
  });
  it('outrun the snowboard', () => {
    const s = new Sim(LEVELS[1], { weapons: ['missile'] });
    s.pickups = s.pickups.filter((o) => o.board);
    s.placePlayer({ x: s.pickups[0].x, z: s.pickups[0].z });
    s.player.invuln = 999;
    run(s, 3, { aimX: 0, aimZ: -900 });
    run(s, 1, { fire: true, aimX: 0, aimZ: -900 });
    expect(s.player.riding).toBe(true);
    expect(s.missiles.length).toBeGreaterThan(0);
    for (const m of s.missiles) expect(m.z).toBeLessThan(s.player.z);
  });
  it('hit penguins racing beside the snowboard, without climbing out of sight', () => {
    const s = new Sim(LEVELS[1], { weapons: ['missile'] });
    s.pickups = s.pickups.filter((o) => o.board);
    s.placePlayer({ x: s.pickups[0].x, z: s.pickups[0].z });
    s.player.invuln = 999;
    s.spawned = 99;
    run(s, 2, { aimX: 0, aimZ: -900 });
    const { x, z } = s.player;
    const birds = [-4, 4].map((o) => Object.assign(s.spawn({ type: 'penguin', x: x + o, z: z - 10 }), { hp: 9999, wait: 99 }));
    run(s, 0.8, { aimX: 0, aimZ: -900 });
    s.drainEvents();
    let top = 0;
    for (let i = 0; i < 240; i++) {
      run(s, STEP, { aimX: 0, aimZ: -900, fire: i === 0 });
      for (const m of s.missiles) top = Math.max(top, m.y - s.player.y);
    }
    const hit = events(s, 'boom').map((b) => b.hit);
    for (const b of birds) expect(hit).toContain(b.id);
    expect(top).toBeLessThan(7);
  });
  it('wait on solid ground in every level', () => {
    for (const level of LEVELS) {
      const s = new Sim(level);
      const o = s.pickups.find((q) => q.weapon === 'missile');
      expect(surfaceAt(s.level, o.x, o.z).kind, level.id).toBe('land');
      for (const q of s.pickups) if (q !== o) expect(Math.hypot(q.x - o.x, q.z - o.z)).toBeGreaterThan(3.8);
    }
  });
});

describe('missile models', () => {
  it('build, with two missiles showing in each pod', () => {
    const pod = createPod();
    expect(pod.userData.loaded.length).toBe(2);
    expect(pod.children.length).toBe(3);
    for (const m of pod.userData.loaded) expect(m.children.length).toBeGreaterThan(3);
  });
});
