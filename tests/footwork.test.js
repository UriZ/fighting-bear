import { describe, expect, it } from 'vitest';
import { SWORD_MOVES } from '../src/sim/tuning.js';
import { swordBody, swordPose } from '../src/view/sword.js';

const MOVES = [...new Set(SWORD_MOVES.map((m) => m.name))];
const at = (move, k, d = 1) => swordBody(move, k, d);
const peak = (move, f) => Math.max(...Array.from({ length: 101 }, (_, i) => f(at(move, i / 100))));

describe('sword footwork', () => {
  it('stands on guard like a fencer: sword-side foot ahead, the other behind', () => {
    const g = at('sweep', 0);
    expect(g.lead[2]).toBeGreaterThan(0.2);
    expect(g.back[2]).toBeLessThan(-0.2);
    expect(g.lead[0]).toBeLessThan(0); // his right
    expect(g.drop).toBeGreaterThan(0); // knees bent
  });
  it('ends every move back on guard, so the next one starts from the same stance', () => {
    const g = at('sweep', 0);
    for (const m of MOVES) {
      const e = at(m, 1);
      for (const [a, b] of [[e.lead, g.lead], [e.back, g.back]]) for (let i = 0; i < 3; i++) expect(Math.abs(a[i] - b[i]), `${m} foot ${i}`).toBeLessThan(0.02);
      expect(Math.abs(e.drop - g.drop), m).toBeLessThan(0.02);
      expect(Math.abs(e.twist - g.twist), m).toBeLessThan(0.02);
    }
  });
  it('moves smoothly: no foot jumps between one frame and the next', () => {
    for (const m of MOVES)
      for (const d of [1, -1])
        for (let i = 0; i < 1000; i++) {
          const a = at(m, i / 1000, d), b = at(m, (i + 1) / 1000, d);
          for (const f of ['lead', 'back']) expect(Math.hypot(...a[f].map((v, j) => v - b[f][j])), `${m} ${f} at ${i}`).toBeLessThan(0.025);
          for (const f of ['drop', 'twist', 'pitch', 'fwd']) expect(Math.abs(a[f] - b[f]), `${m} ${f} at ${i}`).toBeLessThan(0.025);
        }
  });
  it('lunges into the stab further and lower than into the chop', () => {
    expect(peak('thrust', (b) => b.lead[2])).toBeGreaterThan(peak('chop', (b) => b.lead[2]) + 0.1);
    expect(peak('thrust', (b) => b.drop)).toBeGreaterThan(peak('chop', (b) => b.drop));
    expect(peak('thrust', (b) => b.lead[2])).toBeGreaterThan(0.75);
  });
  it('tucks both feet up in the somersault and lands deep', () => {
    expect(peak('leap', (b) => Math.min(b.lead[1], b.back[1]))).toBeGreaterThan(0.5);
    expect(peak('leap', (b) => b.drop)).toBeGreaterThan(0.35);
  });
  it('turns the shoulders with the sweep, one way and then the other', () => {
    const r = peak('sweep', (b) => b.twist), l = Math.min(...Array.from({ length: 101 }, (_, i) => at('sweep', i / 100, -1).twist));
    expect(r).toBeGreaterThan(0.7);
    expect(l).toBeLessThan(-0.2);
  });
  it('patters on its toes in the twirl, never both feet up at once', () => {
    for (let i = 0; i <= 100; i++) {
      const b = at('twirl', i / 100);
      expect(Math.min(b.lead[1], b.back[1])).toBeLessThan(0.15);
    }
  });
});

describe('the sweep', () => {
  it('draws back a little before the cut and carries on a little past it', () => {
    const start = swordPose('sweep', 0, 1).a, early = swordPose('sweep', 0.07, 1).a;
    expect(early).toBeGreaterThan(start); // drawn back the other way first
    const angles = Array.from({ length: 101 }, (_, i) => swordPose('sweep', i / 100, 1).a);
    expect(Math.min(...angles)).toBeLessThan(angles[100] - 0.1); // overshoots, then settles
  });
});
