import { describe, expect, it } from 'vitest';
import { Calls, ROAR_QUIET, heard } from '../src/calls.js';
import { Audio } from '../src/audio.js';
import { level1 } from '../src/levels/level1.js';

const DT = 1 / 60;
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
/** Run for `seconds`, returning every call with its start time. */
const listen = (calls, seconds, phase = 'playing') => {
  const out = [];
  for (let i = 1; i <= Math.round(seconds / DT); i++) for (const c of calls.update(DT, phase)) out.push({ ...c, t: i * DT });
  return out;
};
const next = (calls) => {
  for (let t = DT; t < 60; t += DT) if (calls.update(DT, 'playing').length) return t;
  return Infinity;
};

describe('cub calls', () => {
  it('call a few seconds in, then every 12-25 s, sometimes answered by the other cub', () => {
    let answers = 0, solo = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const heardCalls = listen(new Calls(seeded(seed * 7919)), 300);
      expect(heardCalls[0].t).toBeGreaterThan(3.9);
      expect(heardCalls[0].t).toBeLessThan(7.1);
      let lead = null, answered = false;
      for (const c of heardCalls) {
        expect(c.happy).toBe(false);
        if (lead && c.t - lead.t < 5) {
          expect(c.cub).not.toBe(lead.cub);
          expect(c.t - lead.t).toBeGreaterThan(1.4);
          expect(answered).toBe(false);
          answered = true;
          answers++;
          continue;
        }
        if (lead) {
          expect(c.t - lead.t).toBeGreaterThan(11.9);
          expect(c.t - lead.t).toBeLessThan(25.1);
          if (!answered) solo++;
        }
        lead = c;
        answered = false;
      }
    }
    expect(answers).toBeGreaterThan(20);
    expect(solo).toBeGreaterThan(20);
  });
  it('uses all three cubs and irregular gaps', () => {
    const times = listen(new Calls(seeded(42)), 600);
    expect(new Set(times.map((c) => c.cub)).size).toBe(3);
    const gaps = times.slice(1).map((c, i) => c.t - times[i].t).filter((g) => g > 5);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(4);
  });
  it('holds a call that falls inside a roar until the roar is over', () => {
    const due = next(new Calls(() => 0.5));
    const calls = new Calls(() => 0.5);
    expect(listen(calls, due - 0.1)).toEqual([]);
    calls.roar();
    expect(listen(calls, ROAR_QUIET)).toEqual([]);
    expect(next(calls)).toBeLessThan(0.2);
  });
  it('holds an answer during a roar too', () => {
    const calls = new Calls(() => 0);
    next(calls);
    calls.roar();
    expect(listen(calls, ROAR_QUIET)).toEqual([]);
    expect(listen(calls, 2)).toHaveLength(1);
  });
  it('is silent while the bear is down, and forgets a pending answer', () => {
    const calls = new Calls(() => 0);
    next(calls);
    expect(listen(calls, 120, 'dead')).toEqual([]);
    expect(listen(calls, 5)).toEqual([]);
  });
  it('does nothing unless updated, so a pause freezes the timers', () => {
    const calls = new Calls(() => 0.5);
    listen(calls, 3);
    const { wait } = calls;
    expect(calls.update(0, 'playing')).toEqual([]);
    expect(calls.wait).toBe(wait);
  });
  it('starts afresh on a new game', () => {
    const calls = new Calls(() => 0);
    next(calls);
    calls.roar();
    calls.win();
    calls.reset();
    expect(listen(calls, 3.9)).toEqual([]);
    expect(next(calls)).toBeLessThan(0.2);
  });
  it('all three cubs shout happily on winning, but not over a roar, and then stop', () => {
    const calls = new Calls(seeded(3));
    calls.roar();
    calls.win();
    expect(listen(calls, ROAR_QUIET, 'won')).toEqual([]);
    const shouts = listen(calls, 60, 'won');
    expect(new Set(shouts.map((c) => c.cub)).size).toBe(3);
    expect(shouts.every((c) => c.happy && c.t < 3)).toBe(true);
  });
});

describe('distance', () => {
  const at = (z, x = 0) => heard({ x, z }, level1.home, level1.start);
  it('gets louder, clearer and drier all the way home', () => {
    for (let z = level1.start.z; z > level1.home.z; z -= 5) {
      const a = at(z), b = at(z - 5);
      expect(b.gain).toBeGreaterThan(a.gain);
      expect(b.cut).toBeGreaterThan(a.cut);
      expect(b.wet).toBeLessThan(a.wet);
    }
    expect(at(level1.start.z).near).toBe(0);
    expect(at(level1.home.z).near).toBe(1);
    expect(at(level1.maxZ).near).toBe(0);
  });
  it('comes from the side home is on', () => {
    expect(at(-100, -12).pan).toBeGreaterThan(0);
    expect(at(-100, 12).pan).toBeLessThan(0);
    expect(at(-100).pan).toBeCloseTo(0);
    for (const x of [-17, 17]) expect(Math.abs(at(-212, x).pan)).toBeLessThanOrEqual(0.8);
  });
});

describe('audio before start()', () => {
  it('is harmless', () => {
    const a = new Audio();
    for (const n of ['roar', 'bigcat', 'hug', 'claw', 'papa', 'dead', 'hit']) expect(() => a.play(n)).not.toThrow();
    expect(() => a.update(true, true, true)).not.toThrow();
    expect(a.toggle()).toBe(true);
    expect(a.toggle()).toBe(false);
  });
});
