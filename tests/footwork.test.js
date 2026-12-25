import { describe, expect, it } from 'vitest';
import { SWORD_MOVES } from '../src/sim/tuning.js';
import { swordBody, swordPose, swordSpin } from '../src/view/sword.js';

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
    // One check per move: tens of thousands of separate ones take seconds.
    for (const m of MOVES)
      for (const d of [1, -1]) {
        let worst = 0, where = '';
        const note = (v, what) => v > worst && ([worst, where] = [v, what]);
        for (let i = 0, a = at(m, 0, d); i < 1000; i++) {
          const b = at(m, (i + 1) / 1000, d);
          for (const f of ['lead', 'back']) note(Math.hypot(...a[f].map((v, j) => v - b[f][j])), `${m} ${f} at ${i}`);
          for (const f of ['drop', 'twist', 'pitch', 'fwd']) note(Math.abs(a[f] - b[f]), `${m} ${f} at ${i}`);
          a = b;
        }
        expect(worst, where).toBeLessThan(0.025);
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

describe('one-handed moves', () => {
  const ONE = ['slash', 'wheel', 'fence', 'reel'];
  const each = (f) => { for (const m of ONE) for (const d of [1, -1]) for (let i = 0; i <= 200; i++) f(swordPose(m, i / 200, d), `${m} ${d} at ${i / 200}`, i / 200); };
  const len = (v) => Math.hypot(...v);
  it('are all in the combo, the first by the third swing', () => {
    const names = SWORD_MOVES.map((m) => m.name);
    for (const m of ONE) expect(names).toContain(m);
    expect(names.findIndex((m) => ONE.includes(m))).toBeLessThan(3);
  });
  it('let go with the left paw through the cut, and have both back on the hilt at each end', () => {
    for (const m of ONE) {
      expect(swordPose(m, 0, 1).one, m).toBe(0);
      expect(swordPose(m, 1, 1).one, m).toBe(0);
      for (const h of SWORD_MOVES.find((x) => x.name === m).hits) expect(swordPose(m, h, 1).one, m).toBeGreaterThan(0.95);
    }
    for (const m of MOVES.filter((x) => !ONE.includes(x))) expect(swordPose(m, 0.4, 1).one ?? 0, m).toBe(0);
  });
  it('never ask either arm to reach further than it can', () => {
    each((p, at) => {
      expect(len(p.arm), at).toBeLessThan(1);
      expect(len(p.free), at).toBeLessThan(1.02);
    });
  });
  it('keep the empty paw away from the sword paw', () => {
    each((p, at) => {
      if (p.one < 0.9) return;
      // Shoulders are about an arm's length apart.
      expect(len([p.free[0] + 1 - p.arm[0], p.free[1] - p.arm[1], p.free[2] - p.arm[2]]), at).toBeGreaterThan(0.6);
    });
  });
  it('move the sword arm smoothly', () => {
    for (const m of ONE) for (const d of [1, -1]) {
      let worst = 0;
      for (let i = 0; i < 1000; i++) {
        const a = swordPose(m, i / 1000, d).arm, b = swordPose(m, (i + 1) / 1000, d).arm;
        worst = Math.max(worst, len(a.map((v, j) => v - b[j])));
      }
      expect(worst, m).toBeLessThan(0.02);
    }
  });
  it('stab twice in the double stab, arm straight as each lands', () => {
    const out = (k) => len(swordPose('fence', k, 1).arm);
    for (const h of SWORD_MOVES.find((m) => m.name === 'fence').hits) expect(out(h)).toBeGreaterThan(0.93);
    expect(out(0.46)).toBeLessThan(0.8);
  });
  it('turn him exactly once round in the one-armed turn', () => {
    expect(swordSpin('reel', 1, 1)).toBeCloseTo(Math.PI * 2);
    expect(swordSpin('reel', 1, -1)).toBeCloseTo(-Math.PI * 2);
  });
});
