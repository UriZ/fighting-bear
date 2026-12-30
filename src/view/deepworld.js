// Under the ice: a drowned valley lit from above, with kelp, jellyfish, shoals of fish, old bones and a wreck.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { buildWorld } from '../sim/world.js';
import { roofAt, seaHalf, seabedHeight } from '../sim/dive.js';
import { Gate, NOISE, Shards, iceMaterial, syncBlocks } from './environment.js';
import { bergGeometry } from './berg.js';
import { compact, glow, shared } from './materials.js';
import { tube } from './arctic.js';
import { HEAT } from './shades.js';
import { bevelBox, weather } from './wear.js';

const WATER = new THREE.Color('#0b4a66');
const DENSITY = 0.0185;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The colour and thickness of the water, for everything seen through it. */
export const fogged = { uFog: { value: WATER }, uDense: { value: DENSITY } };
export const FOG = /* glsl */ `uniform vec3 uFog; uniform float uDense;
  float clear(float d) { return exp(-pow(d * uDense, 2.0)); }`;
/** Bright ripples of light that the waves overhead throw on everything below. */
const CAUSTIC = /* glsl */ `
  float caustic(vec2 p) {
    float t = uTime * 0.35;
    vec2 w = vec2(noise(p * 0.5 + t), noise(p * 0.5 - t + 7.0)) * 1.3;
    float a = 1.0 - abs(noise(p * 0.8 + w + vec2(t, -t * 0.6)) * 2.0 - 1.0);
    float b = 1.0 - abs(noise(p * 1.1 - w + vec2(-t * 0.7, t) + 19.0) * 2.0 - 1.0);
    return pow(clamp(a * b, 0.0, 1.0), 4.0);
  }`;

/** Standard material with world position, noise and caustics to hand. `color` edits diffuseColor; `up` is the world normal's y. */
export function litMaterial(key, opts, color, { light = 1.1, vertex = '' } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, ...opts });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    if (opts.flatShading) weather(s, { noise: false });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW, vWN; varying float vH; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vH = position.y;
        mat4 toWorld = modelMatrix;
        #ifdef USE_INSTANCING
          toWorld = modelMatrix * instanceMatrix;
        #endif
        ${vertex}
        vW = (toWorld * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(toWorld) * normal);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW, vWN; varying float vH; uniform float uTime; ${NOISE} ${CAUSTIC}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float up = normalize(vWN).y;
        ${color}`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += diffuseColor.rgb * vec3(0.55, 1.0, 0.95) * caustic(vW.xz + vW.y * 0.4) * smoothstep(0.0, 0.7, up) * ${light.toFixed(2)};
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `lit-${key}`;
  return m;
}

export function createDome() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared, ...fogged },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uFog; void main() { float h = normalize(vD).y;
      vec3 c = mix(uFog, vec3(0.1, 0.5, 0.58), smoothstep(0.0, 0.7, h));
      gl_FragColor = vec4(mix(c, vec3(0.004, 0.035, 0.07), smoothstep(0.0, -0.4, h)), 1.0); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

/** A sheet of height `at(x, z)`, cut into chunks along the way so far ones can be skipped. */
export function sheet(level, at, mat, { half = 62, flip = false } = {}) {
  const g = new THREE.Group();
  const LEN = 60, STEP = 1.1;
  for (let z0 = 50; z0 > level.home.z - 70; z0 -= LEN) {
    const geo = new THREE.PlaneGeometry(half * 2, LEN, Math.round((half * 2) / STEP), Math.round(LEN / STEP));
    geo.rotateX(flip ? Math.PI / 2 : -Math.PI / 2).translate(0, 0, z0 - LEN / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, at(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = !flip;
    g.add(m);
  }
  return g;
}

/** The underside of the ice: thick and dark between pale seams, blazing where the sky gets through. */
function createRoof(level, windows) {
  const at = (x, z) => level.ceiling + 0.5 * Math.sin(x * 0.4 + z * 0.21) + 0.45 * Math.sin(z * 0.37 - x * 0.17) + 0.3 * Math.sin(x * 0.9) * Math.cos(z * 0.8) + 0.7;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared, ...fogged, uWin: { value: windows.map((w) => new THREE.Vector3(w.x, w.z, w.r)) } },
    vertexShader: 'varying vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW, vN; uniform float uTime; uniform vec3 uWin[${windows.length}]; ${NOISE} ${FOG}
      void main() {
        float thick = fbm(vW.xz * 0.35), fine = fbm(vW.xz * 1.6 + thick * 2.0);
        float seam = 1.0 - smoothstep(0.0, 0.05, abs(fbm(vW.xz * 0.22 + 5.0) - 0.5));
        vec3 c = mix(vec3(0.02, 0.16, 0.24), vec3(0.16, 0.5, 0.58), smoothstep(0.35, 0.75, thick * 0.6 + fine * 0.4));
        c += vec3(0.2, 0.55, 0.6) * seam * (0.35 + 0.65 * fine);
        c *= 0.75 + 0.5 * abs(normalize(vN).x + normalize(vN).z * 0.7);
        float open = 0.0;
        for (int i = 0; i < ${windows.length}; i++) { float d = length(vW.xz - uWin[i].xy) / uWin[i].z; open += exp(-d * d * (1.6 + 1.2 * fine)); }
        c = mix(c, vec3(0.75, 1.0, 0.98) * (1.1 + 0.25 * sin(uTime * 0.8 + vW.x)), clamp(open, 0.0, 1.0));
        float seen = clear(length(cameraPosition - vW));
        gl_FragColor = vec4(mix(uFog, c, seen), 1.0);
      }`,
  });
  return sheet(level, at, m, { flip: true });
}

/** A slanting column of light. */
export function shaftMaterial(color, power, fog = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { ...shared, ...fogged, ...fog, uColor: { value: new THREE.Color(color).multiplyScalar(power) } },
    vertexShader: `varying vec2 vU; varying vec3 vN, vV, vW; void main() {
      // Drawn one at a time, or many together, each with a place of its own.
      vec4 at = vec4(position, 1.0); vec3 n = normal;
      #ifdef USE_INSTANCING
        at = instanceMatrix * at; n = mat3(instanceMatrix) * n;
      #endif
      vU = uv; vW = (modelMatrix * at).xyz; vec4 mv = modelViewMatrix * at; vN = normalize(normalMatrix * n); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vU; varying vec3 vN, vV, vW; uniform vec3 uColor; uniform float uTime; ${NOISE} ${FOG}
      void main() {
        float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float rays = 0.45 + 0.9 * noise(vec2(vU.x * 26.0 + uTime * 0.15, 3.0)) * noise(vec2(vU.x * 9.0 - uTime * 0.2, uTime * 0.15));
        float d = length(vV);
        gl_FragColor = vec4(uColor * f * rays * pow(clamp(vU.y, 0.0, 1.0), 1.3) * smoothstep(1.0, 7.0, d) * clear(d * 0.8), 1.0);
      }`,
  });
}
export function createShafts(level, windows, color = '#9ff5f0') {
  const mat = shaftMaterial(color, 0.42);
  const list = windows.map((w) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w.r * 0.55, w.r * 1.35, roofAt(level, w.z) + 3, 22, 1, true));
    m.position.set(w.x + 1.2, roofAt(level, w.z) / 2 - 0.5, w.z - 0.8);
    m.rotation.set(0.1, 0, 0.16);
    m.material = mat;
    return m;
  });
  const g = new THREE.Group();
  g.add(...list);
  g.children.forEach((m) => (m.renderOrder = 40));
  return g;
}

/** Scatter `n` things where `where` says, as one draw call. */
export function scatter(geo, mat, n, where, rng) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  const q = new THREE.Quaternion(), mtx = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const o = where(rng, i);
    q.setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? rng() * 6.28, o.rz ?? 0));
    m.setMatrixAt(i, mtx.compose(V(o.x, o.y, o.z), q, V(o.s, o.sy ?? o.s, o.s)));
  }
  m.frustumCulled = false;
  return m;
}

export const rockMaterial = () => litMaterial('rock', { flatShading: true }, `float grain = fbm(vW.xz * 0.7 + vW.y * 0.5);
    diffuseColor.rgb = mix(vec3(0.05, 0.085, 0.11), vec3(0.2, 0.27, 0.29), grain) + vec3(0.02, 0.12, 0.07) * smoothstep(0.4, 0.9, up) * fbm(vW.xz * 2.0);`);
/** Silt in ripples, bare stone where it's steep. */
export const sandMaterial = () => litMaterial('sand', {}, `float far = length(vViewPosition);
    float n1 = fbm(vW.xz * 0.35), n2 = fbm(vW.xz * 1.7 + n1 * 2.0);
    float dunes = 0.5 + 0.5 * sin(vW.z * 3.2 + n1 * 14.0 + vW.x * 0.7);
    vec3 silt = mix(vec3(0.2, 0.27, 0.27), vec3(0.5, 0.53, 0.44), n2) * (0.82 + 0.25 * dunes * smoothstep(40.0, 10.0, far));
    vec3 stone = mix(vec3(0.045, 0.085, 0.11), vec3(0.17, 0.25, 0.28), n2) + vec3(0.0, 0.07, 0.04) * n1;
    diffuseColor.rgb = mix(stone, silt, smoothstep(0.72, 0.93, up + (n2 - 0.5) * 0.25));`, { light: 1.5 });
export function kelpGeometry() {
  const pos = [], idx = [];
  const ribbon = (pts, width) => {
    const base = pos.length / 3;
    pts.forEach(([x, y, z], i) => {
      const w = width(i / (pts.length - 1));
      pos.push(x - w, y, z, x + w, y, z + w * 0.4);
      if (i) idx.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2);
    });
  };
  ribbon(Array.from({ length: 9 }, (_, i) => [0, i * 0.125, 0]), () => 0.007);
  for (let i = 1; i < 15; i++) {
    const a = i * 2.4, y = i / 15, L = 0.2 * (1 - y * 0.45);
    ribbon([0, 0.35, 0.7, 1].map((k) => [Math.cos(a) * L * k, y + 0.1 * k - 0.13 * k * k, Math.sin(a) * L * k]), (k) => 0.02 * Math.sin(Math.min(1, k + 0.12) * 2.9) + 0.002);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export const SWAY = `float bend = transformed.y * transformed.y; vec3 root = toWorld[3].xyz;
  transformed.x += sin(uTime * 0.8 + root.x * 0.7 + root.z * 0.2 + transformed.y * 2.5) * 0.13 * bend;
  transformed.z += cos(uTime * 0.6 + root.z * 0.5 + transformed.y * 2.0) * 0.09 * bend;`;

/** Beside the swimming lane, and up the valley walls. */
const beside = (level, from, to) => (rng) => {
  const s = rng() < 0.5 ? -1 : 1;
  let x, z;
  do {
    const out = 0.82 + rng() * 0.9;
    z = 12 - rng() * (12 - level.home.z + 20);
    x = s * (level.halfWidth * out + seaHalf(level, z) - level.halfWidth);
  } while (level.wreck && Math.hypot(x - level.wreck.x, (z - level.wreck.z) * 0.5) < 6.5);
  const k = from + rng() * (to - from);
  return { x, z, y: seabedHeight(level, x, z) - 0.1, s: k };
};

export function createGarden(level) {
  const g = new THREE.Group(), rng = createRng(61);
  const kelp = litMaterial('kelp', { side: THREE.DoubleSide, color: '#ffffff', emissive: '#0c3a24', emissiveIntensity: 0.6 },
    'diffuseColor.rgb = mix(vec3(0.05, 0.16, 0.07), vec3(0.42, 0.62, 0.16), vH) * (0.7 + 0.6 * noise(vW.xz * 2.0));', { vertex: SWAY, light: 1.4 });
  const clumps = Array.from({ length: 46 }, () => beside(level, 4, 9)(rng));
  g.add(scatter(kelpGeometry(), kelp, 250, (r, i) => {
    const c = clumps[i % clumps.length], x = c.x + (r() - 0.5) * 3.4, z = c.z + (r() - 0.5) * 3.4;
    return { x, z, y: seabedHeight(level, x, z) - 0.2, s: Math.min(level.ceiling - 2, c.s * (0.6 + r() * 0.6)) };
  }, rng));

  // Soft corals: a fan of fingers with lit tips, in a few strong colours.
  const fingers = new THREE.Group();
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, k = 0.25 + (i % 4) * 0.12, h = 0.65 + ((i * 7) % 5) * 0.1;
    fingers.add(new THREE.Mesh(tube([[0, 0, 0], [Math.cos(a) * k * 0.6, h * 0.5, Math.sin(a) * k * 0.6], [Math.cos(a) * k, h, Math.sin(a) * k]], [0.075, 0.06, 0.085, 0.02], { n: 6, seg: 6 })));
  }
  fingers.children.forEach((m) => (m.material = fingers.children[0].material));
  const finger = compact(fingers).children[0].geometry;
  for (const [key, low, tip] of [['a', '0.25, 0.03, 0.12', '1.0, 0.28, 0.42'], ['b', '0.2, 0.08, 0.02', '1.0, 0.55, 0.12'], ['c', '0.08, 0.04, 0.25', '0.55, 0.35, 1.0']]) {
    const m = litMaterial(`coral-${key}`, {}, `diffuseColor.rgb = mix(vec3(${low}), vec3(${tip}), smoothstep(0.1, 0.95, vH));
      totalGlow = vec3(${tip}) * smoothstep(0.55, 1.0, vH) * 0.45;`, { vertex: SWAY.replace('0.13', '0.06').replace('0.09', '0.05') });
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      base(s);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'vec3 totalGlow;\nvoid main() {').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += totalGlow;');
    };
    g.add(scatter(finger, m, 46, beside(level, 0.8, 2.4), rng));
  }

  const rock = rockMaterial();
  for (let v = 0; v < 3; v++)
    g.add(scatter(bergGeometry(rng, 1.6, 1, 1.3, 0.6), rock, 60, (r) => {
      const o = beside(level, 0.7, 4.2)(r);
      return { ...o, y: o.y - o.s * 0.25, sy: o.s * (0.6 + r() * 0.9), rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 };
    }, rng));
  return { group: g, rock };
}

/** A whale that came to rest here long ago. The way on leads through its ribs. */
function createBones(level, z0, z1) {
  const g = new THREE.Group();
  const bone = litMaterial('bone', {}, 'diffuseColor.rgb = mix(vec3(0.3, 0.36, 0.3), vec3(0.78, 0.8, 0.7), fbm(vW.xz * 1.5 + vW.y) * 1.2) * 0.9;', { light: 0.7 });
  const add = (geo) => {
    const m = new THREE.Mesh(geo, bone);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const N = 8, top = level.ceiling - 1.4;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), z = z0 + (z1 - z0) * k, w = 11.5 * (0.72 + 0.28 * Math.sin(Math.PI * (0.2 + k * 0.7)));
    for (const s of [-1, 1]) {
      if (i === 5 && s > 0) continue; // one has fallen
      const foot = seabedHeight(level, s * w * 0.86, z) - 0.6;
      add(tube([[s * 0.3, top, z], [s * w * 0.55, top + 0.4, z - 0.2], [s * w, top * 0.6, z + 0.5], [s * w * 0.98, top * 0.25, z + 0.9], [s * w * 0.86, foot, z + 1]], [0.34, 0.42, 0.36, 0.3, 0.16], { n: 8, seg: 22 }));
    }
    for (const dz of [0, (z1 - z0) / N / 2]) {
      const v = add(new THREE.CylinderGeometry(0.62, 0.62, 0.8, 10).rotateX(Math.PI / 2));
      v.position.set(0, top, z + dz);
      const f = add(bevelBox(0.2, 1.1, 0.5));
      f.position.set(0, top + 0.8, z + dz);
      f.rotation.x = -0.4;
    }
  }
  const fallen = add(tube([[0, 0, 0], [3, 0.3, 1.5], [6, 0.2, 1], [8.5, 0, -1.5]], [0.3, 0.36, 0.3, 0.14], { n: 8, seg: 16 }));
  fallen.position.set(4, 0.2, z1 + 5);
  return compact(g);
}

/** A whaling ship on its side, hull stove in. Nobody's been aboard for a hundred years, but there's a light on. */
function createWreck(level, { x, z }) {
  const g = new THREE.Group();
  const wood = litMaterial('wood', { side: THREE.DoubleSide }, `float plank = smoothstep(0.06, 0.0, abs(fract(vH * 1.9) - 0.5) - 0.42);
    diffuseColor.rgb = mix(vec3(0.05, 0.04, 0.035), vec3(0.2, 0.15, 0.1), fbm(vec2(vW.z * 0.4, vH * 5.0))) * (0.45 + 0.55 * plank) + vec3(0.01, 0.07, 0.045) * fbm(vW.zx * 1.3);`, { light: 0.6 });
  const L = 23, rng = createRng(12);
  const rib = (t) => {
    const w = 3.5 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.6 * (t > 0.9 ? (1 - t) * 8 + 0.2 : 1), keel = 0.9 * (Math.abs(t - 0.5) * 2) ** 3;
    return (a) => [Math.sin(a) * w, keel + (1 - Math.cos(a)) * 3.5, (t - 0.5) * -L];
  };
  const M = 14, K = 20, pos = [], idx = [];
  for (let i = 0; i <= K; i++) for (let j = 0; j <= M; j++) pos.push(...rib(i / K)((j / M - 0.5) * 3.1));
  for (let i = 0; i < K; i++)
    for (let j = 0; j < M; j++) {
      const hole = Math.hypot((i - 12) / 3.4, (j - 3.5) / 2.6) < 1 || Math.hypot((i - 5) / 1.7, (j - 10) / 2) < 1 || (j > M - 3 && rng() < 0.3);
      if (hole) continue;
      const a = i * (M + 1) + j;
      idx.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1);
    }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setIndex(idx);
  hull.computeVertexNormals();
  const add = (geo) => {
    const m = new THREE.Mesh(geo, wood);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  add(hull);
  for (let i = 1; i < K; i += 1.5) add(tube(Array.from({ length: 9 }, (_, j) => rib(i / K)((j / 8 - 0.5) * 3.2).map((v, n) => (n === 0 ? v * 0.97 : v))), [0.11, 0.14, 0.11], { n: 5, seg: 14 }));
  for (const [t, h] of [[0.3, 10], [0.62, 12.5]]) {
    const mast = add(new THREE.CylinderGeometry(0.16, 0.3, h, 8));
    mast.position.set(0, h / 2 + 1, (t - 0.5) * -L);
    const yard = add(new THREE.CylinderGeometry(0.09, 0.09, 6, 6).rotateZ(Math.PI / 2 + 0.2));
    yard.position.set(0, h * 0.72, (t - 0.5) * -L);
  }
  const sprit = add(new THREE.CylinderGeometry(0.1, 0.2, 5, 7).rotateX(-Math.PI / 2 + 0.35));
  sprit.position.set(0, 5.6, -L / 2 - 1.6);
  compact(g);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), glow('#ffb04a', 2.6));
  lantern.position.set(-2, 4.6, L * 0.3);
  g.add(lantern);
  g.position.set(x, seabedHeight(level, x, z) + 0.5, z);
  g.rotation.set(0.05, 0.12, 0.38);
  return g;
}

/** Pulsing bells with trailing threads, glowing faintly. All one draw call, all moved by the shader. */
function createJellies(level) {
  const rng = createRng(8);
  const bell = new THREE.LatheGeometry([[0, 0.55], [0.22, 0.52], [0.42, 0.4], [0.54, 0.2], [0.56, 0.02], [0.46, -0.04], [0.3, 0.06], [0, 0.12]].map(([r, y]) => new THREE.Vector2(r, y)), 18);
  const threads = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28, r = i % 3 ? 0.42 : 0.12, L = i % 3 ? 1.7 : 1.1;
    const p = new THREE.PlaneGeometry(i % 3 ? 0.035 : 0.12, L, 1, 10).translate(0, -L / 2, 0).rotateY(a).translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    threads.push(new THREE.Mesh(p));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(bell), ...threads);
  const one = g.children[0].material;
  g.children.forEach((m) => (m.material = one));
  const geo = compact(g).children[0].geometry;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...shared, ...fogged },
    vertexShader: `varying vec3 vN, vV; varying float vY, vK; uniform float uTime;
      void main() {
        vec3 at = instanceMatrix[3].xyz; vK = fract(sin(at.x * 12.9 + at.z * 4.1) * 43758.5);
        float beat = sin(uTime * (1.5 + vK) + vK * 40.0);
        vec3 p = position; vY = p.y;
        p.xz *= p.y > -0.05 ? 1.0 - 0.16 * beat * (0.7 - p.y) : 1.0 - 0.12 * beat + 0.1 * p.y;
        if (p.y < -0.05) p.xz += vec2(sin(uTime * 1.6 + p.y * 3.0 + vK * 9.0), cos(uTime * 1.3 + p.y * 2.6)) * 0.14 * -p.y;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        w.y += sin(uTime * 0.4 + vK * 30.0) * 1.1 + 0.1 * beat; w.x += sin(uTime * 0.17 + vK * 50.0) * 1.5;
        vec4 mv = viewMatrix * w; vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vN, vV; varying float vY, vK; uniform float uTime; ${FOG}
      void main() {
        float rim = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.0);
        vec3 hue = vK < 0.4 ? vec3(1.0, 0.35, 0.75) : vK < 0.75 ? vec3(0.3, 0.75, 1.0) : vec3(1.0, 0.65, 0.3);
        float thread = smoothstep(-0.05, -0.12, vY);
        float a = mix(0.16 + rim * 0.7, 0.5 * smoothstep(-1.8, 0.0, vY), thread);
        float d = length(vV), k = clear(d) * smoothstep(1.5, 4.0, d);
        gl_FragColor = vec4(hue * (a * 0.85 + rim * 0.5 * (1.0 - thread)) * k, a * 0.45 * k);
      }`,
  });
  const m = scatter(geo, mat, 54, (r) => {
    const s = r() < 0.5 ? -1 : 1;
    return { x: s * (3.5 + r() * 15), y: 5.5 + r() * 5, z: 4 - r() * (4 - level.home.z), s: 0.6 + r() * 1.3, rx: (r() - 0.5) * 0.5 };
  }, rng);
  m.renderOrder = 45;
  return m;
}

/** Shoals that wheel about a moving point, and open up as the bear comes through. */
/** Fish going round and round, a shoal at each of `spots`. They scatter from the bear. */
export function createShoals(spots) {
  const rng = createRng(19);
  const body = new THREE.SphereGeometry(0.16, 8, 6).scale(0.32, 0.75, 1.5), tail = new THREE.ConeGeometry(0.12, 0.2, 4).scale(0.2, 1, 1).rotateX(Math.PI / 2).translate(0, 0, -0.3);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(body), new THREE.Mesh(tail));
  g.children[1].material = g.children[0].material;
  const geo = compact(g).children[0].geometry;
  const out = new THREE.Group();
  out.userData.bear = { value: V(0, -99, 0) };
  for (const [x, y, z] of spots) {
    const n = 80, m = new THREE.InstancedMesh(geo.clone(), null, n);
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seed.set([rng() * 6.28, 1.4 + rng() * 3.4, (rng() - 0.5) * 2.8, 0.75 + rng() * 0.5], i * 4);
    m.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    m.material = new THREE.ShaderMaterial({
      uniforms: { ...shared, ...fogged, uAt: { value: V(x, y, z) }, uBear: out.userData.bear },
      vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uAt, uBear; varying vec3 vN, vW; varying float vY;
        void main() {
          float a = aSeed.x + uTime * 0.5 * aSeed.w; vec3 c = uAt + vec3(sin(uTime * 0.21 + uAt.z) * 3.0, sin(uTime * 0.3 + uAt.x), cos(uTime * 0.17 + uAt.x) * 3.0);
          vec3 at = c + vec3(cos(a) * aSeed.y * 1.4, aSeed.z + sin(uTime * 0.9 + aSeed.x) * 0.3, sin(a) * aSeed.y);
          vec3 off = at - uBear; float d = length(off); at += off / max(d, 0.1) * 3.4 * smoothstep(5.0, 1.0, d);
          vec3 f = normalize(vec3(-sin(a) * 1.4, 0.0, cos(a))), r = vec3(f.z, 0.0, -f.x);
          vec3 p = position; p.x += sin(uTime * 14.0 + aSeed.x * 9.0 + p.z * 6.0) * 0.06 * (0.3 - p.z);
          vW = at + r * p.x + vec3(0, 1, 0) * p.y + f * p.z; vN = r * normal.x + vec3(0, 1, 0) * normal.y + f * normal.z; vY = position.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: `varying vec3 vN, vW; varying float vY; ${FOG}
        void main() {
          vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
          vec3 c = mix(vec3(0.5, 0.72, 0.75), vec3(0.05, 0.2, 0.28), smoothstep(-0.03, 0.06, vY)) * (0.45 + 0.75 * max(N.y * 0.5 + 0.5, 0.0));
          c += vec3(0.8, 1.0, 0.95) * pow(max(dot(N, normalize(V + vec3(0, 1, 0))), 0.0), 12.0) * 0.9;
          gl_FragColor = vec4(mix(uFog, c, clear(length(cameraPosition - vW))), 1.0);
        }`,
    });
    m.frustumCulled = false;
    out.add(m);
  }
  return out;
}

/** Specks drifting in the light, and strings of bubbles from cracks in the sea floor. */
export function createMotes(level, { vents = 14 } = {}) {
  const n = 1500, per = 22, total = n + vents * per;
  const p = new Float32Array(total * 3), r = new Float32Array(total), b = new Float32Array(total);
  const rng = createRng(3);
  for (let i = 0; i < n; i++) {
    p.set([rng() * 40, rng() * 20, rng() * 40], i * 3);
    r[i] = rng();
  }
  for (let v = 0; v < vents; v++) {
    const x = (rng() - 0.5) * level.halfWidth * 1.7, z = -rng() * -level.home.z;
    for (let i = 0; i < per; i++) {
      const k = n + v * per + i;
      p.set([x, seabedHeight(level, x, z), z], k * 3);
      r[k] = (i + rng() * 0.6) / per;
      b[k] = 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(r, 1));
  geo.setAttribute('aB', new THREE.BufferAttribute(b, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, ...fogged, uScale: { value: 600 }, uTop: { value: level.ceiling } },
    vertexShader: `attribute float aR, aB; uniform float uTime, uScale, uTop; varying float vA, vB; ${FOG}
      void main() {
        vec3 box = vec3(40.0, 20.0, 40.0), q;
        float s = 0.025 + aR * 0.04;
        if (aB > 0.5) {
          float k = fract(aR + uTime * 0.11);
          q = position + vec3(sin(k * 22.0 + aR * 60.0) * 0.25, k * uTop, cos(k * 17.0 + aR * 40.0) * 0.25);
          s = (0.07 + 0.09 * fract(aR * 37.0)) * (0.6 + k * 0.7);
        } else {
          q = position + vec3(sin(uTime * 0.3 + aR * 40.0) * 0.8 + uTime * 0.15, -uTime * (0.08 + aR * 0.12), cos(uTime * 0.23 + aR * 70.0) * 0.8);
          q = mod(q - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition;
        }
        vec4 mv = viewMatrix * vec4(q, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(s * uScale / max(-mv.z, 0.3), 40.0);
        vA = smoothstep(0.6, 2.5, -mv.z) * (aB > 0.5 ? clear(-mv.z) : (1.0 - smoothstep(14.0, 20.0, -mv.z)) * (0.2 + aR * 0.4)); vB = aB;
      }`,
    fragmentShader: `varying float vA, vB; void main() {
      vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0;
      float bubble = smoothstep(1.0, 0.86, d) * (0.16 + 0.8 * smoothstep(0.55, 0.9, d)) + smoothstep(0.22, 0.05, length(c - vec2(-0.16, -0.17)));
      gl_FragColor = vec4(vec3(0.72, 0.96, 1.0), mix(smoothstep(1.0, 0.1, d), bubble, vB) * vA);
    }`,
  });
  const pts = new THREE.Points(geo, m);
  pts.frustumCulled = false;
  pts.renderOrder = 50;
  return pts;
}

const iceRim = (g, x, top, z) => {
  const ice = iceMaterial({ flat: true, snowLine: 2 }), rng = createRng(31);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 6.28, m = new THREE.Mesh(bergGeometry(rng, 2.6, 1.6 + rng() * 1.2, 2, 0.5), ice);
    m.position.set(x + Math.cos(a) * 5, top + 0.9, z + Math.sin(a) * 5);
    m.rotation.set(Math.PI + (rng() - 0.5) * 0.4, rng() * 6, 0);
    g.add(m);
  }
};
/** The way out: a hole in the ice with a warm evening above it, and its light reaching all the way down. */
export function createExit(level, rim = iceRim) {
  const { x, z } = level.home, top = level.ceiling;
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.4, 40).rotateX(Math.PI / 2), glow('#ffbe6a', 1.5));
  disc.position.set(x, top - 0.1, z);
  rim(g, x, top, z);
  compact(g);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.4, top + 1, 30, 1, true), shaftMaterial('#ff9a3c', 0.7));
  beam.position.set(x, top / 2, z);
  beam.renderOrder = 41;
  // Seen from the very start: this column isn't dimmed by the water.
  const far = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2, top + 2, 20, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vN, vV; varying float vFar; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vFar = smoothstep(16.0, 50.0, -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vN, vV; varying float vFar; uniform float uTime; void main() { gl_FragColor = vec4(vec3(1.0, 0.42, 0.1) * vFar * pow(abs(dot(vN, vV)), 2.0) * (0.6 + 0.08 * sin(uTime * 2.0)), 1.0); }',
  }));
  far.position.set(x, top / 2, z);
  far.layers.enable(HEAT);
  const light = new THREE.PointLight('#ffa04d', 70, 34, 1.5);
  light.position.set(x, 8, z);
  g.add(disc, beam, far, light);
  g.userData.beacon = far;
  return g;
}

export function createDeep(scene, source) {
  const level = buildWorld(source);
  const root = new THREE.Group();
  scene.add(root);
  const rng = createRng(90);
  const windows = [{ x: 0, z: 5, r: 4.5 }];
  for (let z = -16; z > level.home.z + 24; z -= 17 + rng() * 9) windows.push({ x: (rng() - 0.5) * 24, z, r: 1.8 + rng() * 2 });

  root.add(createDome(), sheet(level, (x, z) => seabedHeight(level, x, z), sandMaterial()), createRoof(level, windows), createShafts(level, windows));
  const garden = createGarden(level);
  const shoals = createShoals([[-6, 7, -14], [7, 5.5, -60], [-7, 8, -96], [8, 6, -146], [-6, 7, -176], [6, 7.5, -214], [-4, 6, -282], [5, 8, -290]]), motes = createMotes(level), shards = new Shards();
  const exit = createExit(level);
  root.add(garden.group, createBones(level, -71, -83), createWreck(level, level.wreck), createJellies(level), shoals, motes, shards.mesh, exit);

  // Pillars: a spike from the floor meeting one from the roof.
  const ice = iceMaterial({ flat: true, snowLine: 1.6, tint: 0.9 });
  const blocks = new Map();
  for (const o of level.obstacles) {
    const g = new THREE.Group();
    const berg = (y, w, h, taper, flip) => {
      const m = new THREE.Mesh(bergGeometry(rng, w, h, w, taper), ice);
      m.position.y = y;
      m.rotation.set(flip ? Math.PI : 0, rng() * 6, 0);
      g.add(m);
    };
    berg(0, o.w * 1.25, o.h * 0.42, 0.55);
    berg(0.1, o.w * 0.85, o.h - 0.2, 0.92);
    berg(o.h, o.w * 1.6, o.h * 0.45, 0.45, true);
    const m = compact(g).children[0];
    m.position.set(o.x, o.y, o.z);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp });
  }

  root.add(new THREE.HemisphereLight('#7fd6e8', '#123a4a', 1.25));
  const key = new THREE.DirectionalLight('#c9fff6', 2.3);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.05;
  const rim = new THREE.DirectionalLight('#35c8ff', 0.9), warm = new THREE.DirectionalLight('#ff9a5a', 0.5);
  root.add(key, key.target, rim, rim.target, warm, warm.target);

  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, level.halfWidth, 70 + i, { roof: level.ceiling }));
  gates.forEach((g) => root.add(g.group));
  const o = V();
  return {
    root, gates, shards, ice, blocks, fog: DENSITY, fogColor: WATER, deep: true,
    warmIce: () => new THREE.Mesh(blocks.get(1).mesh.geometry, iceMaterial({ flat: true, snowLine: 1.6, tint: 0.9 })),
    syncIce(world, dt) {
      syncBlocks(world, blocks, ice, dt, { flat: true, snowLine: 1.6, tint: 0.9 });
      shards.update(dt, world);
    },
    beacon: exit.userData.beacon,
    setPixelScale: (h) => (motes.material.uniforms.uScale.value = h),
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      fogged.uFog.value = WATER;
      fogged.uDense.value = DENSITY;
      root.children[0].position.copy(camera.position);
      shoals.userData.bear.value.copy(focus);
      key.position.copy(focus).add(o.set(-5, 20, 7));
      key.target.position.copy(focus);
      rim.position.copy(focus).add(o.set(-12, 5, -16));
      rim.target.position.copy(focus);
      warm.position.copy(focus).add(o.set(10, 3, -18));
      warm.target.position.copy(focus);
      gates.forEach((g) => g.update(dt));
    },
  };
}
