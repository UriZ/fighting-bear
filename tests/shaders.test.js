import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SKY } from '../src/view/environment.js';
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
it('the northern lights have no seam behind the start: both ends of the circle are mixed half and half there', () => {
  expect(SKY).toMatch(/smoothstep\(2\.5, 3\.14159, abs\(a\)\) \* 0\.5/);
  expect(SKY).toContain('skyAround(a - sign(a) * 6.28318, h, t, rich), seam)');
});

it('draws each of many light shafts in its own place', async () => {
  const { shaftMaterial } = await import('../src/view/deepworld.js');
  expect(shaftMaterial('#ffffff', 1).vertexShader).toContain('instanceMatrix');
});
