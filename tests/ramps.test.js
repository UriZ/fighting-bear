import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels/index.js';
import { courseX, slopeHeight, snowHeight } from '../src/sim/slope.js';
import { rampGeometry } from '../src/view/environment.js';

const slopes = LEVELS.filter((l) => l.kind === 'slope' && !l.surf && l.ramps.length);

describe('kickers', () => {
  it('there are snow levels with kickers to check', () => expect(slopes.length).toBeGreaterThan(1));

  for (const level of slopes)
    it(`sit on the snow, all the way across, on ${level.id}`, () => {
      for (const r of level.ramps) {
        const geo = rampGeometry(level, r), p = geo.attributes.position.array, ix = geo.index.array;
        const mid = courseX(level, r.z) + r.x;
        const onTop = (k) => Math.abs(p[k * 3] - mid) <= r.w / 2 + 1e-6 && p[k * 3 + 2] <= r.z + 1e-6 && p[k * 3 + 2] >= r.z - r.len - 1e-6;
        for (let t = 0; t < ix.length; t += 3) {
          const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]];
          if (![a, b, c].every(onTop)) continue;
          // Wherever the bear can ride it, the block's top is the ramp he rides: never floating, never sunk.
          const x = (p[a * 3] + p[b * 3] + p[c * 3]) / 3, y = (p[a * 3 + 1] + p[b * 3 + 1] + p[c * 3 + 1]) / 3, z = (p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2]) / 3;
          if (z < r.z - r.len + 0.5) continue; // past the lip the sim's ramp stops dead
          expect(Math.abs(y - slopeHeight(level, x, z)), `${level.id} ramp at ${r.z}, x ${(x - mid).toFixed(1)} z ${z.toFixed(1)}`).toBeLessThan(0.3);
        }
        // Everything else (walls, the face at the lip) reaches down into the snow.
        for (let k = 0; k < p.length / 3; k++) {
          if (onTop(k)) continue;
          expect(p[k * 3 + 1]).toBeLessThan(snowHeight(level, p[k * 3], p[k * 3 + 2]));
        }
      }
    });
});
