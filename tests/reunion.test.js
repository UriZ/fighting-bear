import { describe, expect, it } from 'vitest';
import { PERCH, REUNION_TIME, SPOTS, TURN, facing, reunion } from '../src/reunion.js';
import { LEVELS } from '../src/levels/index.js';

const STEP = 1 / 60;
/** Every way into the circle round home that the game allows: he can't get more than 3 m past it. */
const arrivals = LEVELS.flatMap((level) =>
  [-1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2.2, -2.2].map((a) => {
    const h = level.home, r = h.r - 0.1, wide = level.kind === 'deep' ? 1.5 : 1;
    const p = { x: h.x + Math.sin(a) * r, z: Math.max(h.z - 3, h.z + Math.cos(a) * r) };
    return { name: `${level.name} ${a}`, p, yaw: facing(p, h), from: SPOTS.map(([x, z]) => ({ x: h.x + x * wide, z: h.z + z })) };
  }));
const play = ({ p, yaw, from }, until = REUNION_TIME) => Array.from({ length: Math.round(until / STEP) }, (_, i) => reunion(i * STEP, p, yaw, from));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

describe('the reunion', () => {
  it('starts with the cubs where they were waiting, and they run to him', () => {
    const a = arrivals.find((o) => o.name.endsWith(' 0')), film = play(a);
    film[0].cubs.forEach((q, i) => expect(dist(q, a.from[i])).toBe(0));
    for (const i of [0, 1]) {
      expect(dist(a.from[i], a.p)).toBeGreaterThan(7);
      let far = Infinity;
      for (const f of film.filter((o) => !o.cubs[i].hold)) {
        expect(dist(f.cubs[i], a.p)).toBeLessThanOrEqual(far + 1e-9);
        far = dist(f.cubs[i], a.p);
      }
      expect(Math.max(...film.map((f) => f.cubs[i].speed))).toBeGreaterThan(4.5);
    }
  });

  it('opens his arms before they arrive and closes them only once they are there', () => {
    for (const a of arrivals) {
      const film = play(a);
      const landed = film.findIndex((f) => f.cubs.some((q) => q.hold > 0.5)), closed = film.findIndex((f) => f.wrap > 0.9);
      expect(film[landed].open, a.name).toBeGreaterThan(0.5);
      expect(closed, a.name).toBeGreaterThan(film.findIndex((f) => f.cubs.every((q) => q.hold > 0.99)));
    }
  });

  it('ends with both held, well before the next screen, however he got there', () => {
    for (const a of arrivals) {
      const end = reunion(REUNION_TIME - 1.5, a.p, a.yaw, a.from);
      expect(end.wrap, a.name).toBe(1);
      expect(end.lift, a.name).toBe(1);
      expect(end.yaw).toBeCloseTo(a.yaw + TURN);
      end.cubs.forEach((q, i) => {
        expect(q.hold).toBe(1);
        expect(dist(q, a.p)).toBeCloseTo(Math.hypot(PERCH[i][0], PERCH[i][1]));
        expect(q.up).toBeCloseTo(PERCH[i][2]);
      });
      expect(dist(...end.cubs)).toBeGreaterThan(1.2); // one on each arm, not inside each other
    }
  });

  it('never makes anyone jump from one place to another', () => {
    for (const a of arrivals) {
      const film = play(a);
      for (let k = 1; k < film.length; k++)
        for (const i of [0, 1]) {
          expect(dist(film[k].cubs[i], film[k - 1].cubs[i]), `${a.name} at ${k}`).toBeLessThan(0.12);
          const turn = film[k].cubs[i].yaw - film[k - 1].cubs[i].yaw;
          expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))), `${a.name} turn at ${k}`).toBeLessThan(0.35);
        }
    }
  });
});
