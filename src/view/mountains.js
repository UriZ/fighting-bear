// Mountains for the far side of a level: ridges and gullies cut by the weather, dressed in snow and rock, or in jungle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE } from './environment.js';
import { shared } from './materials.js';

const TAU = Math.PI * 2;
/** A smooth random wiggle all the way round a circle, -1 to 1, with no join. */
const wiggle = (rng, waves) => {
  const list = waves.map(([n, k]) => [n, k, rng() * TAU]), sum = waves.reduce((s, w) => s + w[1], 0);
  return (a, t = 0) => list.reduce((s, [n, k, p]) => s + k * Math.sin(a * n + p + t * n * 0.21), 0) / sum;
};
/**
 * One mountain, `h` tall and about `w` by `d` across, standing on y = 0. `flutes` is how deeply its sides are cut into
 * ribs: a little for a snow peak, a lot for an old volcano that a million years of rain has run down.
 */
export function mountainGeometry(rng, { w, h, d, flutes = 0.3, ribs = 9, sharp = 1.5, around = 72, up = 20 }) {
  const out = wiggle(rng, [[1, 1], [2, 0.8], [3, 0.6], [5, 0.4]]), lean = wiggle(rng, [[ribs, 1], [ribs * 2 + 1, 0.45]]), fine = wiggle(rng, [[ribs * 3 + 2, 1], [ribs * 5, 0.6]]);
  const pos = [], idx = [], tx = (rng() - 0.5) * 0.24 * w, tz = (rng() - 0.5) * 0.24 * d;
  for (let i = 0; i <= up; i++) {
    const t = i / up; // 0 at the top, 1 at the foot
    for (let j = 0; j < around; j++) {
      const a = (j / around) * TAU, rib = Math.abs(lean(a, t * 2)), cut = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.7;
      const r = t * (1 + 0.24 * out(a)) * (1 + 0.1 * cut * fine(a, t * 3));
      const y = (1 - t) ** sharp * (1 - flutes * cut * (1 - rib)) + 0.018 * fine(a + 1, t * 5) * cut;
      pos.push(Math.cos(a) * r * w * 0.5 + tx * (1 - t), Math.max(0, y) * h, Math.sin(a) * r * d * 0.5 + tz * (1 - t));
    }
  }
  for (let i = 0; i < up; i++)
    for (let j = 0; j < around; j++) {
      const a = i * around + j, b = i * around + ((j + 1) % around);
      idx.push(a, b, a + around, b, b + around, a + around);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A range `w` long that the rain has cut like a curtain: a jagged crest, never quite the same height, and a front that
 * drops from it in tall narrow buttresses with deep gullies between, spreading into foothills. Crest along x, front to +z.
 */
export function rangeGeometry(rng, { w, h, d, gap = 30, cols = 260, rows = 26 }) {
  const waves = (list) => list.map(([l, k]) => [TAU / l, k, rng() * TAU]), sum = (list, x) => list.reduce((s, [f, k, p]) => s + k * Math.sin(x * f + p), 0);
  const big = waves([[w * 0.62, 0.2], [w * 0.27, 0.15], [w * 0.13, 0.07]]), jag = waves([[64, 0.05], [37, 0.035], [19, 0.02]]), bend = waves([[210, 26], [90, 9]]), rib = waves([[gap * 7, 1.5], [gap * 2.7, 0.55]]);
  const pos = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows; // 0 behind, up over the crest at 0.2, down the front to 1
    for (let j = 0; j <= cols; j++) {
      const u = j / cols, x = (u - 0.5) * w, ends = Math.sin(Math.PI * Math.min(1, Math.min(u, 1 - u) * 4.5) * 0.5) ** 1.3;
      const crest = h * ends * (0.62 + sum(big, x) + sum(jag, x) * 0.7), t = v < 0.2 ? (0.2 - v) / 0.2 : (v - 0.2) / 0.8, front = v >= 0.2;
      // Buttresses: broad-backed with a sharp cut between, forking lower down.
      const s = (x + t * 14 * Math.sin(x * 0.02)) / gap + sum(rib, x), b = Math.abs(Math.sin(s * Math.PI * 0.5)), fork = Math.abs(Math.sin(s * Math.PI * 1.5 + 0.6));
      const cut = Math.sin(Math.PI * t ** 0.62) ** 0.8, y = crest * ((1 - t) ** 1.75 * (1 - 0.36 * cut * (1 - b)) + 0.11 * (1 - t) * cut * b * (0.6 + 0.4 * fork));
      pos.push(x, Math.max(-2, y), sum(bend, x) + (front ? t * d * (0.72 + 0.28 * b) : -t * d * 0.4));
    }
  }
  const C = cols + 1;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * C + j; idx.push(a, a + C, a + 1, a + 1, a + C, a + C + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const DRESS = {
  // Dark banded rock, with snow lying wherever it's flat enough to hold it.
  snow: `
    float ledge = fbm(vec2(vMw.y * 0.16 + n1 * 1.5, (vMw.x + vMw.z) * 0.03));
    vec3 rock = mix(vec3(0.05, 0.07, 0.11), vec3(0.2, 0.24, 0.31), ledge * 0.7 + n2 * 0.4);
    float lie = smoothstep(0.42, 0.62, vMn.y + (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.35);
    diffuseColor.rgb = mix(rock, mix(vec3(0.5, 0.63, 0.82), vec3(0.88, 0.93, 0.98), n1 * 0.6 + 0.4 * lie), lie);`,
  // Jungle: every gully full of trees, bare red-brown rock on the knife edges, waterfall streaks down the steepest.
  jungle: `
    float steep = 1.0 - vMn.y, crowns = noise(vMw.xz * 0.55 + vMw.y * 0.3) * 0.6 + noise(vMw.xz * 1.3 + vMw.y) * 0.4;
    vec3 green = mix(vec3(0.015, 0.1, 0.025), vec3(0.17, 0.4, 0.05), crowns * 0.7 + n1 * 0.35);
    green = mix(green, vec3(0.27, 0.38, 0.1), smoothstep(0.5, 0.75, n1) * 0.55);
    vec3 rock = mix(vec3(0.09, 0.06, 0.05), vec3(0.28, 0.17, 0.11), n2);
    diffuseColor.rgb = mix(green, rock, smoothstep(0.56, 0.74, steep + (n2 - 0.5) * 0.5) * 0.75);`,
};
/** `fade`: how much of the haze reaches them; they stand further off than anything else, and must still be seen. */
export function mountainMaterial(dress, { fade = 1, haze = null } = {}) {
  const real = { value: 1 };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, fog: !haze });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uHaze: { value: new THREE.Color(haze ?? '#000') }, uReal: real });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMw, vMn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMw = position; vMn = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMw, vMn; uniform vec3 uHaze; uniform float uReal; ${NOISE}
        float lumps(vec2 p) { return fbm0(p * 0.09) + fbm0(p * 0.37) * 0.3; }`)
      .replace('#include <color_fragment>', `float n1 = fbm(vMw.xz * 0.05 + vMw.y * 0.02), n2 = fbm(vec2(vMw.x + vMw.z, vMw.y * 1.6) * 0.17 + 4.0);${DRESS[dress]}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 q = vMw.xz + vMw.y * vec2(0.5, 0.3); float e = 0.6, h0 = lumps(q);
          normal = normalize(normal + (viewMatrix * vec4(h0 - lumps(q + vec2(e, 0.0)), 0.0, h0 - lumps(q + vec2(0.0, e)), 0.0)).xyz * 3.2); }`)
      .replace('#include <fog_fragment>', haze
        ? `float away = 1.0 - exp(-length(vViewPosition) * uReal * ${(0.0016 * fade).toFixed(5)}); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, clamp(away + 0.35 * exp(-max(vMw.y, 0.0) * 0.045), 0.0, 1.0));`
        : '#include <fog_fragment>');
  };
  m.customProgramCacheKey = () => `mountain${dress}${fade}${haze}`;
  // Drawn small and near instead of big and far (see Island), this says by how much, so the haze is right.
  m.real = real;
  return m;
}
/** Many of them as one. `list` is `{ x, y, z, turn, range?, ...shape }`. */
export function mountains(rng, list, material) {
  const m = new THREE.Mesh(mergeGeometries(list.map(({ x, y, z, turn = rng() * TAU, ...shape }) => (shape.range ? rangeGeometry : mountainGeometry)(rng, shape).rotateY(turn).translate(x, y, z))), material);
  m.receiveShadow = false;
  return m;
}
/**
 * Land too far off to draw where it is: shrunk towards the eye until it's within `reach`, it looks just the same.
 * `at` is about where it stands.
 */
export class Island {
  constructor(mesh, at, reach = 560) {
    Object.assign(this, { mesh, at, reach });
    mesh.frustumCulled = false;
  }
  update(eye) {
    const k = Math.min(1, this.reach / Math.max(1, Math.hypot(this.at.x - eye.x, this.at.z - eye.z)));
    this.mesh.scale.setScalar(k);
    this.mesh.position.copy(eye).multiplyScalar(1 - k);
    this.mesh.material.real.value = 1 / k;
  }
}
