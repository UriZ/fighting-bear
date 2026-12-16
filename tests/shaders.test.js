import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { guardBloom } from '../src/view/stage.js';

// pow() of a negative number is undefined: phones return NaN, and the glow spreads it over the whole screen as black.
it('no shader raises "1.0 - something" to a power without a floor', () => {
  for (const f of readdirSync('src/view')) expect(readFileSync(`src/view/${f}`, 'utf8'), f).not.toMatch(/[^.\w]pow\(1\.0 - (?!saturate|sat\()/);
});
it('the glow drops invalid pixels, also after a three.js upgrade', () => {
  const bloom = new UnrealBloomPass(undefined, 1, 1, 1);
  guardBloom(bloom);
  expect(bloom.materialHighPassFilter.fragmentShader).toContain('isnan(texel)');
});
