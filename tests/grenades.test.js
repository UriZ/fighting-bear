import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { mount } from '../src/sim/ride.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { GRENADE } from '../src/sim/tuning.js';

const [strait, peak, deep] = LEVELS;
const armed = (level = strait, at = { x: 0, z: 0 }, weapons = ['laser', 'grenade']) => {
  const s = new Sim(level, { weapons });
  s.pickups = s.finds = [];
  s.cleared = 99;
  s.placePlayer(at);
  s.player.invuln = 1e9;
  s.drainEvents();
  return s;
};
const run = (s, sec, input = {}, each = () => {}) => {
  const ev = [];
  for (let i = 0; i < sec * 60; i++) {
    s.update(STEP, { ...NO_INPUT, aimX: s.player.x, aimZ: s.player.z - 12, ...input });
    ev.push(...s.drainEvents());
    each(s, i);
  }
  return ev;
};
const foe = (s, z, o = {}) => Object.assign(s.spawn({ type: 'wolf', x: 0, z }), { hp: 5000, stun: 99, ...o });
const shoot = (s, input) => run(s, 1 / 60, { fire: true, ...input });

describe('the grenade launcher', () => {
  it('lands on whoever he aims at, near or far', () => {
    for (const z of [-4, -9, -16, -26]) {
      const s = armed(), e = foe(s, z);
      const ev = [...shoot(s), ...run(s, 1.6)];
      expect(ev.find((o) => o.type === 'grenade')?.hit, `at ${z}`).toBe(e.id);
      expect(5000 - e.hp).toBeCloseTo(GRENADE.damage);
    }
  });
  it('is lobbed: a long shot goes up before it comes down', () => {
    const s = armed(), top = { y: 0 };
    foe(s, -26);
    shoot(s);
    const y0 = s.grenades[0].y;
    run(s, 1.2, {}, () => (top.y = Math.max(top.y, s.grenades[0]?.y ?? 0)));
    expect(top.y).toBeGreaterThan(y0 + 1);
  });
  it('leads somebody running across', () => {
    const s = armed(), e = foe(s, -18, { x: -7 });
    // Pushed along at a steady walk; he aims straight at him.
    const walk = () => (e.x += 5 / 60);
    const at = () => ({ aimX: e.x, aimZ: e.z });
    for (let i = 0; i < 30; i++) { walk(); run(s, 1 / 60, at()); }
    shoot(s, at());
    const ev = [];
    for (let i = 0; i < 80; i++) { walk(); ev.push(...run(s, 1 / 60, at())); }
    expect(ev.find((o) => o.type === 'grenade').hit).toBe(e.id);
  });
  it('catches a whole pack, the nearest worst, and nobody out of reach', () => {
    const s = armed(), mid = foe(s, -14), side = foe(s, -14, { x: 2.6 }), rim = foe(s, -14, { x: -5 }), far = foe(s, -14, { x: 12 });
    shoot(s);
    run(s, 1.5);
    const lost = [mid, side, rim, far].map((e) => 5000 - e.hp);
    expect(lost[0]).toBeGreaterThan(lost[1]);
    expect(lost[1]).toBeGreaterThan(lost[2]);
    expect(lost[2]).toBeGreaterThan(0);
    expect(lost[3]).toBe(0);
  });
  it('throws them away from it', () => {
    const s = armed(), e = foe(s, -14, { x: 2.6 });
    foe(s, -14);
    shoot(s);
    run(s, 1.5);
    expect(e.x).toBeGreaterThan(3);
  });
  it('bounces off the ground and goes off by itself', () => {
    const s = armed(), ev = [...shoot(s), ...run(s, 3)];
    const clinks = ev.filter((o) => o.type === 'clink'), booms = ev.filter((o) => o.type === 'grenade');
    expect(clinks.length).toBeGreaterThan(0);
    expect(booms).toHaveLength(1);
    expect(booms[0].z).toBeLessThan(clinks[0].z);
    expect(s.grenades).toEqual([]);
  });
  it('one round at a time, with the reload in between', () => {
    const s = armed(), ev = run(s, GRENADE.reload * 3 + 0.1, { fire: true });
    expect(ev.filter((o) => o.type === 'thump')).toHaveLength(4);
    const order = ev.filter((o) => ['thump', 'gl'].includes(o.type)).map((o) => o.step ?? 'thump');
    expect(order.slice(0, 6)).toEqual(['thump', 'open', 'load', 'flip', 'shut', 'thump']);
  });
  it('putting it away does not hurry the reload', () => {
    const s = armed();
    shoot(s);
    run(s, 0.2, { weapon: 'laser' });
    const ev = run(s, 0.5, { weapon: 'grenade', fire: true });
    expect(ev.some((o) => o.type === 'thump')).toBe(false);
  });
  it('breaks solid ice, and never gets stuck inside it', () => {
    const s = armed(strait, { x: -9, z: -9.2 }), n = s.level.obstacles.length;
    run(s, 8, { fire: true });
    expect(s.level.obstacles.length).toBeLessThan(n);
  });
  it('goes off as it hits the sea', () => {
    const s = armed(strait, { x: 0, z: -62 });
    const ev = [...shoot(s, { aimX: 16, aimZ: -76 }), ...run(s, 2)];
    expect(ev.find((o) => o.type === 'grenade').wet).toBe(true);
    expect(ev.some((o) => o.type === 'clink')).toBe(false);
  });
  it('works at the bottom of the sea, where it swims straight', () => {
    const s = armed(deep, { x: 0, z: -4 });
    const e = Object.assign(s.spawn({ type: 'diver', x: 0, z: -16 }), { hp: 5000, stun: 99 });
    run(s, 4, { fire: true, aimZ: -16 });
    expect(e.hp).toBeLessThan(5000);
  });
  it('hits from the snowboard at full speed', () => {
    const s = armed(peak, { x: 0, z: -230 });
    mount(s);
    run(s, 1.5);
    const p = s.player, e = Object.assign(s.spawn({ type: 'penguin', x: p.x, z: p.z - 18 }), { hp: 5000 });
    for (let i = 0; i < 240 && e.hp === 5000; i++) run(s, 1 / 60, { fire: true, aiming: true, aimX: e.x, aimZ: e.z });
    expect(e.hp).toBeLessThan(5000);
  });
  it('is gone from the air after a fall', () => {
    const s = armed();
    shoot(s);
    s.player.invuln = 0;
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.grenades).toEqual([]);
    expect(s.player.loadT).toBe(0);
  });
});

describe('the reload, as he does it', () => {
  it('starts and ends with the gun shut in both paws, and turns it over exactly once', async () => {
    const { loadPose } = await import('../src/view/launcher.js');
    for (const k of [0, 1]) {
      const q = loadPose(k);
      expect([q.open, q.paw, q.free, q.out].every((n) => Math.abs(n) < 1e-6), `at ${k}`).toBe(true);
    }
    expect([loadPose(0).flip, loadPose(1).flip]).toEqual([0, 1]);
    let was = loadPose(0);
    for (let k = 0.005; k <= 1; k += 0.005) {
      const q = loadPose(k);
      expect(q.flip).toBeGreaterThanOrEqual(was.flip);
      for (const n of ['open', 'paw', 'free', 'out', 'flip']) expect(Math.abs(q[n] - was[n]), `${n} at ${k.toFixed(3)}`).toBeLessThan(0.3);
      expect(q.carry && q.full).toBe(false);
      was = q;
    }
  });
});
