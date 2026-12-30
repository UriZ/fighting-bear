// Rocket Paws: high above a sea of cloud as the sun goes down. Towers of rock and ice stand up out of it, storms flicker
// deep inside it, and it gives way under him when he skims it.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { courseX, laneHalf } from '../sim/sea.js';
import { buildWorld, landHeight } from '../sim/world.js';
import { NOISE, Shards, breakage, createDen, createFloes, createTerrain, iceMaterial, syncBlocks } from './environment.js';
import { bergGeometry } from './berg.js';
import { compact, glow, shared } from './materials.js';
import { bevelBox, weather } from './wear.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FOG = new THREE.Color('#7d5578');
const DENSITY = 0.0042;
const SUN = V(-0.6, 0.12, -0.79).normalize(), MOON = V(0.42, 0.21, -0.88).normalize();
const f = (n) => n.toFixed(4);
const v3 = (v) => `vec3(${f(v.x)}, ${f(v.y)}, ${f(v.z)})`;
const WAKES = 10;
const smooth = THREE.MathUtils.smoothstep;

const SKY = /* glsl */ `
  const vec3 SUN = ${v3(SUN)}, MOON = ${v3(MOON)};
  /** The sky without its clouds: also what everything fades into far away. */
  vec3 air(vec3 d) {
    float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0), side = dot(normalize(d.xz + 1e-4), normalize(SUN.xz)) * 0.5 + 0.5;
    vec3 low = mix(vec3(0.34, 0.2, 0.42), vec3(1.05, 0.42, 0.24), pow(side, 2.2));
    vec3 mid = mix(vec3(0.13, 0.11, 0.33), vec3(0.42, 0.17, 0.38), side * side);
    vec3 c = mix(low, mid, smoothstep(0.0, 0.24, h));
    c = mix(c, vec3(0.045, 0.05, 0.19), smoothstep(0.16, 0.55, h));
    c = mix(c, vec3(0.012, 0.016, 0.075), smoothstep(0.45, 1.0, h));
    return c + vec3(1.0, 0.42, 0.13) * pow(s, 9.0) * 0.5 + vec3(1.0, 0.7, 0.34) * pow(s, 90.0) * 0.7;
  }`;
const DOME = /* glsl */ `
  float star(vec3 d, float k) {
    vec3 p = d * k, i = floor(p), q = fract(p) - 0.5;
    float r = fract(sin(dot(i, vec3(127.1, 311.7, 74.7))) * 43758.5453);
    return smoothstep(0.12, 0.0, length(q)) * step(0.955, r) * (0.55 + 0.45 * sin(uTime * (1.5 + r * 4.0) + r * 90.0)) * fract(r * 57.0);
  }
  vec3 sky(vec3 d) {
    float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0);
    vec3 c = air(d);
    float dark = smoothstep(0.1, 0.45, h) * (1.0 - pow(s, 3.0));
    c += (vec3(0.8, 0.88, 1.0) * star(d, 95.0) * 1.5 + vec3(1.0, 0.85, 0.7) * star(d.zxy, 60.0) * 1.8) * dark;
    // The Milky Way, faintly, high up on the dark side.
    float band = exp(-pow(dot(d, normalize(vec3(0.5, 0.45, 0.62))) * 5.0, 2.0));
    c += vec3(0.16, 0.15, 0.3) * band * dark * (0.35 + 0.9 * fbm(d.xz * 5.0 + 3.0));
    // The moon: huge, low, pocked, with the light of the sunset on one side.
    float m = dot(d, MOON), R = 0.0028;
    vec3 u = normalize(cross(vec3(0.0, 1.0, 0.0), MOON)), w = cross(MOON, u);
    vec2 q = vec2(dot(d, u), dot(d, w)) / sqrt(2.0 * R);
    float disc = smoothstep(1.0, 0.975, length(q)) * step(0.0, m);
    float seas = smoothstep(0.42, 0.62, fbm(q * 1.7 + 6.0)) * 0.42 + smoothstep(0.5, 0.72, fbm(q * 5.5)) * 0.14;
    float ball = sqrt(max(1.0 - dot(q, q), 0.0)), lit = smoothstep(-0.25, 0.75, dot(vec3(q, ball), normalize(vec3(-0.55, 0.12, 0.7))));
    c = mix(c, vec3(1.0, 0.94, 0.88) * (0.12 + 1.05 * lit) * (1.0 - seas), disc);
    c += vec3(0.55, 0.55, 0.85) * (pow(max(m, 0.0), 260.0) * 0.34 + pow(max(m, 0.0), 24.0) * 0.09) * (1.0 - disc);
    // Streaks of high cloud, on fire underneath towards the sun.
    vec2 p = d.xz / (d.y + 0.16);
    float n = fbm(p * vec2(0.45, 1.25) + uTime * 0.004) * 0.62 + fbm(p * vec2(1.7, 4.2) - uTime * 0.003) * 0.38;
    float streak = smoothstep(0.52, 0.76, n) * smoothstep(0.05, 0.16, h) * smoothstep(0.75, 0.3, h);
    c = mix(c, mix(vec3(0.3, 0.17, 0.4), vec3(1.35, 0.5, 0.36), pow(s, 1.6) * 0.85 + 0.12), streak * (0.55 + 0.35 * s) * (1.0 - disc));
    // Thunderheads standing along the horizon, with their own lightning.
    float a = atan(d.x, d.z), top = 0.02 + 0.15 * pow(max(fbm(vec2(a * 2.5465, 3.0)) - 0.28, 0.0) * 2.0, 1.4) + 0.035 * fbm(vec2(a * 10.186, 7.0)) + 0.012 * fbm(vec2(a * 30.558, 1.0));
    float head = smoothstep(top, top - 0.012, h);
    float puff = fbm(vec2(a * 15.279, h * 34.0)) * 0.6 + fbm(vec2(a * 45.837, h * 90.0)) * 0.4;
    vec3 cloud = mix(vec3(0.2, 0.13, 0.32), mix(vec3(0.62, 0.34, 0.5), vec3(1.4, 0.62, 0.38), pow(s, 2.0)), smoothstep(0.3, 0.75, puff + (h / max(top, 0.01)) * 0.25));
    cloud += vec3(1.3, 0.75, 0.45) * smoothstep(0.014, 0.0, top - h) * (0.15 + pow(s, 3.0)); // silver lining
    float far = exp(-pow((a - uFlash.w) * 5.0, 2.0)) * uGlow;
    cloud += vec3(0.6, 0.66, 1.5) * far * smoothstep(0.35, 0.7, puff);
    c = mix(c, mix(air(vec3(d.x, 0.0, d.z)), cloud, 0.8), head);
    return c + vec3(1.0, 0.82, 0.55) * smoothstep(0.9988, 0.9993, s) * 3.2 * (1.0 - head);
  }`;

/** Cumulus, baked once into a tile: domes heaped on domes, three sizes of them. Red is the height, green and blue its slope. */
export function bakePuffs(N = 512) {
  const rng = createRng(4242), h = new Float32Array(N * N);
  for (const [cells, k] of [[9, 0.6], [21, 0.28], [47, 0.12]]) {
    const pts = Array.from({ length: cells * cells }, () => [rng(), rng(), 0.62 + rng() * 0.38]), size = N / cells;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v);
        let a = 0, b = 0;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const q = pts[((j + dj + cells) % cells) * cells + ((i + di + cells) % cells)];
            const dx = i + di + q[0] - u, dy = j + dj + q[1] - v, t = 1 - (dx * dx + dy * dy) / (1.05 * q[2]);
            if (t <= 0) continue;
            const d = Math.sqrt(t) * q[2];
            if (d > a) [a, b] = [d, a];
            else if (d > b) b = d;
          }
        // Where two domes meet they run into each other a little.
        h[y * N + x] += k * (a + 0.09 * Math.max(0, 1 - (a - b) / 0.16) ** 2);
      }
  }
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)], enc = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) d.set([enc(at(x, y)), enc(0.5 + (at(x + 1, y) - at(x - 1, y)) * 5), enc(0.5 + (at(x, y + 1) - at(x, y - 1)) * 5), 255], (y * N + x) * 4);
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** The top of the clouds, as a height above y = 0. Low down the lane, banked up into hills on both sides. */
const CLOUD = /* glsl */ `
  uniform vec4 uWake[${WAKES}]; uniform vec4 uFlash, uJet, uLurk; uniform float uGlow;
  uniform sampler2D uPuff; uniform vec4 uLand;
  /** Slowly rolling, and pushed about so that the tile never shows. */
  vec2 heap(vec2 p) { return (p + vec2(sin(p.y * 0.047 + sin(p.x * 0.021) * 1.3), sin(p.x * 0.039 + 2.0 + sin(p.y * 0.027))) * 6.0 + uTime * vec2(0.12, 0.35)) / 84.0; }
  float puffs(vec2 p) { return texture2D(uPuff, heap(p)).r; }
  float bank(vec2 p) {
    float side = smoothstep(24.0, 120.0, abs(p.x));
    return side * (fbm(p * 0.012 + 5.0) * 34.0 - 7.0) + (fbm(p * 0.021) - 0.5) * 3.2;
  }
  /** 1 well in over the ledges, where it must lie lower than the snow. */
  float inland(vec2 p) { return max(smoothstep(-1.0, 5.0, min(p.y - uLand.x, uLand.y - p.y)), smoothstep(-1.0, 5.0, min(p.y - uLand.z, uLand.w - p.y))) * smoothstep(60.0, 26.0, abs(p.x)); }
  float cloudTop(vec2 p) { return -inland(p) * 5.0 - 3.6 + puffs(p) * (4.6 + smoothstep(24.0, 120.0, abs(p.x)) * 7.0) + bank(p); }
  /** Where he has been skimming: a trough that slowly fills in. */
  float trough(vec2 p) {
    float k = 0.0;
    for (int i = 0; i < ${WAKES}; i++) { vec2 d = p - uWake[i].xy; k = max(k, uWake[i].w * exp(-dot(d, d) / (uWake[i].z * uWake[i].z))); }
    return k;
  }`;

const uniforms = () => ({ ...shared, uPuff: { value: bakePuffs() }, uLand: { value: new THREE.Vector4() }, uFlash: { value: new THREE.Vector4(0, 0, 40, 0) }, uGlow: { value: 0 }, uJet: { value: new THREE.Vector4(0, 50, 0, 0) }, uLurk: { value: new THREE.Vector4(0, 0, 9, 0) }, uWake: { value: Array.from({ length: WAKES }, () => new THREE.Vector4(0, 0, 1, 0)) } });

function createDome(u) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime, uGlow; uniform vec4 uFlash; ${NOISE} ${SKY} ${DOME} void main() { gl_FragColor = vec4(sky(normalize(vD)), 1.0); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(780, 48, 32), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

/** Colours of cloud in this light: `n` which way it faces, `deep` how far down in a crease it is. */
const LIT = /* glsl */ `
  vec3 cloudLight(vec3 n, vec3 v, float deep) {
    float sun = max(dot(n, normalize(SUN + vec3(0.0, 0.2, 0.0))) * 0.7 + 0.3, 0.0), up = n.y * 0.5 + 0.5, through = pow(max(dot(-v, SUN), 0.0), 4.0);
    vec3 c = mix(vec3(0.11, 0.085, 0.27), vec3(0.3, 0.24, 0.52), up * up);
    c += vec3(0.84, 0.35, 0.25) * sun * sun * (0.12 + 0.88 * (1.0 - deep));
    c += vec3(0.22, 0.25, 0.5) * max(dot(n, normalize(MOON + vec3(0.0, 0.2, 0.0))), 0.0) * 0.45;
    c += vec3(1.1, 0.45, 0.2) * through * (1.0 - deep) * 0.55;
    return c * mix(0.96, 0.27, deep);
  }`;

function createClouds(u) {
  const N = 150, axis = Array.from({ length: N + 1 }, (_, i) => {
    const k = (i / N) * 2 - 1;
    return Math.sign(k) * (Math.abs(k) * 62 + Math.abs(k) ** 5 * 640);
  });
  const pos = [], idx = [];
  for (const z of axis) for (const x of axis) pos.push(x, 0, z);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const a = i * (N + 1) + j;
      idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: u, fog: false,
    vertexShader: `varying vec3 vW; varying float vDip; uniform float uTime; ${NOISE.replace(/float fbm\(vec2 p\)[^\n]*/, 'float fbm(vec2 p) { return textureLod(uFbm, p / 16.0, 1.0).r; }')} ${CLOUD}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vDip = trough(w.xz);
        w.y += cloudTop(w.xz) - vDip * 2.4;
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `varying vec3 vW; varying float vDip; uniform float uTime; ${NOISE} ${SKY} ${CLOUD} ${LIT}
      void main() {
        vec3 to = vW - cameraPosition; float dist = length(to); vec3 v = to / dist;
        // The slope of it up close comes from finer billows than the mesh can hold.
        float e = 0.5 + dist * 0.012, h = cloudTop(vW.xz), fine = smoothstep(150.0, 20.0, dist);
        vec3 n = normalize(vec3(h - cloudTop(vW.xz + vec2(e, 0.0)), e, h - cloudTop(vW.xz + vec2(0.0, e))));
        // Smaller ones on top of those, down to the size of his head.
        vec3 t = texture2D(uPuff, heap(vW.xz) * 3.7 + 0.31).rgb, t2 = texture2D(uPuff, heap(vW.xz).yx * 11.0 + 0.7).rgb;
        n = normalize(n - vec3(t.g - 0.5, 0.0, t.b - 0.5) * 2.3 * fine - vec3(t2.b - 0.5, 0.0, t2.g - 0.5) * 1.0 * fine * smoothstep(60.0, 12.0, dist));
        float deep = smoothstep(0.62, 0.2, puffs(vW.xz) + (t.r - 0.5) * 0.3 * fine);
        vec3 c = cloudLight(n, v, deep);
        // Thin edges catch the light.
        c += vec3(0.7, 0.36, 0.34) * pow(max(1.0 - abs(dot(n, v)), 0.0), 3.0) * 0.4 * (1.0 - deep);
        // Where he has cut through: paler, stirred up.
        c = mix(c, vec3(0.95, 0.72, 0.78), vDip * (0.28 + 0.5 * smoothstep(0.35, 0.65, fbm(vW.xz * 0.8 - uTime * 0.6))));
        // Lightning, somewhere down inside.
        vec2 f = vW.xz - uFlash.xy;
        c += vec3(0.62, 0.68, 1.6) * uGlow * exp(-dot(f, f) / (uFlash.z * uFlash.z)) * (0.35 + 0.9 * smoothstep(0.3, 0.75, fbm(vW.xz * 0.09 + 2.0)));
        // Something down there, hunting: cold light that swells and narrows, with a dark shape in the middle of it.
        vec2 l = vW.xz - uLurk.xy; float lurk = dot(l, l) / (uLurk.z * uLurk.z);
        c += vec3(0.12, 0.75, 1.7) * uLurk.w * exp(-lurk) * (0.35 + 0.9 * smoothstep(0.25, 0.7, fbm(vW.xz * 0.22 + uTime * 0.35)));
        c *= 1.0 - 0.55 * min(uLurk.w, 1.0) * exp(-lurk * 9.0);
        // His jets light it up from close by.
        vec3 j = vW - uJet.xyz;
        c += vec3(0.75, 0.62, 0.85) * uJet.w * 5.0 / (6.0 + dot(j, j));
        // His shadow, straight under him, softer the higher he is.
        float high = max(uJet.y - vW.y, 0.0), r = 1.1 + high * 0.09;
        c *= 1.0 - 0.42 * exp(-dot(j.xz, j.xz) / (r * r)) * smoothstep(26.0, 3.0, high);
        float fog = 1.0 - exp(-pow(dist * ${f(DENSITY)}, 1.5));
        gl_FragColor = vec4(mix(c, air(vec3(v.x, 0.0, v.z)) * 0.92, fog), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  return mesh;
}

/** Loose cloud: soft lumps round the feet of the towers, along the lane, and thin sheets up where he flies. */
function createPuffs(u, spots) {
  const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  const a = new Float32Array(spots.length * 4), b = new Float32Array(spots.length * 3);
  spots.forEach((s, i) => {
    a.set([s.x, s.y, s.z, s.r], i * 4);
    b.set([s.seed, s.alpha, s.flat ?? 0.62], i * 3);
  });
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4));
  geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(b, 3));
  geo.instanceCount = spots.length;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: u,
    vertexShader: `attribute vec4 aAt; attribute vec3 aLook; uniform float uTime; varying vec2 vP; varying vec3 vW, vL; varying float vNear;
      void main() {
        vP = position.xy * 2.0; vL = aLook;
        vec3 at = aAt.xyz + vec3(sin(uTime * 0.13 + aLook.x * 9.0) * 1.3, sin(uTime * 0.21 + aLook.x * 5.0) * 0.35, 0.0);
        vec4 c = viewMatrix * vec4(at, 1.0);
        vNear = smoothstep(2.0, 11.0, -c.z);
        c.xy += position.xy * aAt.w * 2.0 * vec2(1.0, aLook.z);
        vW = at + vec3(0.0, position.y * aAt.w * 2.0 * aLook.z, 0.0);
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: `varying vec2 vP; varying vec3 vW, vL; varying float vNear; uniform float uTime; ${NOISE} ${SKY} ${CLOUD} ${LIT}
      void main() {
        vec2 q = vP * 1.5 + vL.x * 13.0;
        float n = fbm(q + uTime * 0.02) * 0.6 + fbm(q * 2.6 - uTime * 0.03) * 0.4, d = length(vP * vec2(1.0, 1.0 + 0.25 * step(vP.y, 0.0)));
        float a = smoothstep(1.0, 0.35, d + (0.5 - n) * 1.25) * vL.y * vNear;
        if (a < 0.004) discard;
        vec3 v = normalize(vW - cameraPosition), side = normalize(cross(v, vec3(0.0, 1.0, 0.0)));
        vec3 nn = normalize(side * (vP.x + (n - 0.5) * 1.4) + vec3(0.0, vP.y * 0.9 + 0.25 + (n - 0.5), 0.0) - v * 0.6);
        vec3 c = cloudLight(nn, v, smoothstep(0.7, 0.3, n) * 0.6);
        vec2 f = vW.xz - uFlash.xy;
        c += vec3(0.62, 0.68, 1.6) * uGlow * exp(-dot(f, f) / (uFlash.z * uFlash.z)) * 0.6;
        vec3 j = vW - uJet.xyz; c += vec3(0.75, 0.6, 0.8) * uJet.w * 3.0 / (8.0 + dot(j, j));
        float fog = 1.0 - exp(-pow(length(vW - cameraPosition) * ${f(DENSITY)}, 1.5));
        gl_FragColor = vec4(mix(c, air(vec3(v.x, 0.0, v.z)) * 0.92, fog), a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 40;
  return mesh;
}

/** Tufts all over the top of the cloud, wherever the camera goes, so that it has no hard edge anywhere. */
function createDrift(u) {
  const few = matchMedia('(pointer: coarse)').matches, rng = createRng(88), n = few ? 70 : 170, spots = [];
  for (let i = 0; i < n; i++) spots.push({ x: rng() * 150, y: rng(), z: rng() * 150, r: 3 + rng() * 5, alpha: 0.4 + rng() * 0.35, flat: 0.42 + rng() * 0.2, seed: rng() * 10 });
  const mesh = createPuffs(u, spots);
  const top = NOISE.replace(/float fbm\(vec2 p\)[^\n]*/, 'float fbm(vec2 p) { return textureLod(uFbm, p / 16.0, 1.0).r; }');
  mesh.material.vertexShader = mesh.material.vertexShader.replace('uniform float uTime;', `uniform float uTime; ${top} ${CLOUD}`)
    .replace(/vec3 at = [^\n]*/, `vec2 g = mod(aAt.xz + vec2(0.0, uTime * 0.6) - cameraPosition.xz + 75.0, 150.0) - 75.0 - vec2(0.0, 40.0) + cameraPosition.xz;
        vec3 at = vec3(g.x, cloudTop(g) - 0.2 + aAt.y * 0.7, g.y);`)
    .replace('vNear = smoothstep(2.0, 11.0, -c.z);', 'vNear = smoothstep(5.0, 16.0, -c.z) * smoothstep(118.0, 80.0, -c.z);');
  mesh.renderOrder = 39;
  return mesh;
}

/** Dark rock in tilted layers, snow wherever it can lie, a vein of blue ice here and there, its foot lost in cloud. */
function rockMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, flatShading: true });
  m.onBeforeCompile = (s) => {
    weather(s, { noise: false });
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime; ${NOISE} float gVein;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wn = normalize(cross(dFdx(vW), dFdy(vW)));
        float far = smoothstep(30.0, 90.0, length(vViewPosition)), n1 = fbm(vW.xz * 0.22 + vW.y * 0.07), n2 = mix(fbm(vec2(vW.x + vW.z, vW.y) * 1.1), 0.5, far);
        // Beds of rock, dark and pale, tipped a little, with thin cracks between; long cracks run down through them.
        float bed = vW.y * 0.5 + (vW.x - vW.z) * 0.07 + n1 * 1.4, id = floor(bed), in_ = fract(bed);
        float tone = hashS(vec2(id, 3.0));
        vec3 rock = mix(vec3(0.085, 0.075, 0.125), vec3(0.23, 0.185, 0.24), tone) * (0.86 + 0.28 * n2);
        rock = mix(rock, vec3(0.3, 0.2, 0.2), step(0.86, tone) * 0.55);
        rock *= 1.0 - 0.5 * smoothstep(0.1, 0.0, min(in_, 1.0 - in_)) * (1.0 - far * 0.6);
        float split = abs(fbm(vec2((vW.x + vW.z) * 0.42, vW.y * 0.05) + id * 0.13) - 0.5);
        rock *= 1.0 - 0.45 * smoothstep(0.03, 0.0, split) * (1.0 - far);
        float snow = smoothstep(0.32, 0.46, wn.y + (n2 - 0.5) * 0.3);
        // Snow blown up against the windward side.
        snow = max(snow, smoothstep(0.62, 0.8, dot(wn, normalize(vec3(0.5, 0.35, 0.75))) * 0.55 + n1 * 0.55) * 0.5);
        // Now and then a seam of ice, lit from inside.
        gVein = smoothstep(0.012, 0.002, abs(fbm(vec2((vW.x + vW.z) * 0.2, vW.y * 0.1) + 11.0) - 0.5)) * (1.0 - snow) * smoothstep(0.56, 0.64, fbm(vW.xz * 0.045 + vW.y * 0.02 + 3.0));
        diffuseColor.rgb = mix(rock, vec3(0.74, 0.8, 0.92), snow);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.6, 0.75), gVein * 0.8);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.1, 0.5, 0.75) * gVein * 0.7;')
      .replace('#include <opaque_fragment>', `
        float foot = smoothstep(5.5, -1.0, vW.y + (fbm(vW.xz * 0.4 + uTime * 0.05) - 0.5) * 7.0);
        outgoingLight = mix(outgoingLight, vec3(0.5, 0.31, 0.46), foot * 0.92);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'skyrock';
  return m;
}

/** A pillar of beds piled up, each a little different from the one below, so that it steps in and out; split by the same
 *  long cracks from top to bottom. `shape(k)` is how wide it is at k of its height. */
function pillarGeometry(rng, r, h, shape) {
  const N = 15, pos = [], turn = rng() * 6, crack = Array.from({ length: N }, () => 0.86 + rng() * 0.22 - (rng() < 0.22 ? 0.2 : 0));
  const ring = (y, k, jag) => Array.from({ length: N }, (_, i) => {
    const a = ((i + jag[i]) / N) * Math.PI * 2 + turn, q = r * k * crack[i];
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  });
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  let y = 0, below = null;
  while (y < h) {
    const tall = Math.min(h - y + 0.01, 1.3 + rng() * 2.9 + (rng() < 0.2 ? 3 : 0)), jag = Array.from({ length: N }, () => (rng() - 0.5) * 0.5);
    const k = shape(y / h) * (0.93 + rng() * 0.14), low = ring(y, k * (0.97 + rng() * 0.05), jag), top = ring(Math.min(h, y + tall), k, jag);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      if (below) quad(below[i], low[i], low[j], below[j]);
      quad(low[i], top[i], top[j], low[j]);
    }
    below = top;
    y += tall;
  }
  // The top: a low, lumpy cushion for the snow to lie on.
  const mid = below.map(([x, q, z]) => [x * 0.6, q + r * (0.1 + rng() * 0.12), z * 0.6]);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    quad(below[i], mid[i], mid[j], below[j]);
    pos.push(...mid[i], 0, h + r * 0.26, 0, ...mid[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A tower: one great pillar, a lower one or two leaning on it, broken blocks at the foot, and icicles off the ledges. */
function createTower(rng, r, h, rock, ice) {
  const g = new THREE.Group();
  const put = (mat, geo, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    g.add(m);
  };
  // Never wider than its own radius low down, where he can run into it.
  const spire = h > 24 && rng() < 0.55, waist = 0.1 + rng() * 0.14;
  const shape = (k) => (spire ? 1.02 - 0.72 * k ** 1.25 : 1 - waist * Math.sin(Math.min(1, k * 1.25) * Math.PI) - 0.12 * k) * (k < 0.12 ? 1 + (0.12 - k) : 1);
  put(rock, pillarGeometry(rng, r, h + 4, shape), 0, -4, 0);
  for (let i = 0, n = 1 + (rng() < 0.6); i < n; i++) {
    const a = rng() * 6.28, q = r * (0.34 + rng() * 0.12), d = r - q * 0.75, tall = h * (0.3 + rng() * 0.38);
    put(rock, pillarGeometry(rng, q, tall + 4, (k) => 1 - 0.45 * k * k), Math.cos(a) * d, -4, Math.sin(a) * d, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.06);
  }
  for (let i = 0; i < 4; i++) {
    const a = rng() * 6.28;
    put(rock, bergGeometry(rng, r * 0.5, r * 0.5, r * 0.45, 0.6), Math.cos(a) * r * 0.95, -0.6, Math.sin(a) * r * 0.95);
  }
  for (let i = 0, n = Math.round(6 + h * 0.4); i < n; i++) {
    const a = rng() * 6.28, L = 0.5 + rng() ** 2 * 2.6, k = 0.2 + rng() * 0.7;
    put(ice, new THREE.ConeGeometry(0.07 + L * 0.06, L, 5), Math.cos(a) * r * shape(k) * 0.93, k * h - L / 2, Math.sin(a) * r * shape(k) * 0.93, Math.PI);
  }
  const out = compact(g);
  for (const m of out.children) m.castShadow = m.receiveShadow = m.material === rock;
  return out;
}

/** A mountain, far off: ridges running down from the top, gullies between them. */
function peakGeometry(rng, w, h) {
  const N = 44, M = 13, pos = [], idx = [], ph = rng() * 9, arms = 4 + Math.floor(rng() * 3), lean = (rng() - 0.5) * 0.25;
  const wave = Array.from({ length: N + 1 }, () => rng());
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const q = j / M, a = (i / N) * Math.PI * 2, n = wave[i % N];
      const ridge = 1 - Math.abs(Math.sin(a * arms * 0.5 + ph + q * 1.6)), fine = 1 - Math.abs(Math.sin(a * arms * 1.5 + ph * 2 - q * 3));
      const y = (1 - q) ** 1.25 + Math.min(1, q * 3) * (1 - q) * (ridge * 0.42 + fine * 0.17 + (n - 0.5) * 0.12 - 0.18);
      const out = q * (0.82 + ridge * 0.36);
      pos.push(Math.cos(a) * out * w * 0.5 + lean * w * (1 - q) * 0.4, Math.max(0, y) * h, Math.sin(a) * out * w * 0.5);
    }
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + N + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A bridge of rock over the lane, hung with ice. */
function createArch(level, z, rng, rock, ice) {
  const g = new THREE.Group(), span = laneHalf(level, z) + 6, high = 27 + rng() * 5;
  const put = (mat, geo, x, y, w, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, w);
    m.rotation.set(rx, rx ? 0 : rng() * 6, rx ? 0 : (rng() - 0.5) * 0.4);
    g.add(m);
  };
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI, side = Math.abs(Math.cos(a)), c = Math.cos(a) * span, s = Math.sin(a) * high;
    put(rock, bergGeometry(rng, 6 + side * 5, 5 + side * 5, 7 + side * 3, 0.82), c, s - 2.5 - side * 2, (rng() - 0.5) * 2);
    put(rock, bergGeometry(rng, 5 + side * 5, 4.5 + side * 3, 6, 0.6), c * 1.14, s * 1.1 - 1, (rng() - 0.5) * 3);
  }
  for (let i = 0; i < 34; i++) {
    const a = 0.3 + rng() * 2.5, L = 0.8 + rng() ** 2 * 4.6;
    put(ice, new THREE.ConeGeometry(0.13 + L * 0.055, L, 5), Math.cos(a) * span, Math.sin(a) * high - 2.6 - L / 2, (rng() - 0.5) * 6, Math.PI);
  }
  const out = compact(g);
  for (const m of out.children) m.castShadow = true;
  out.position.set(courseX(level, z), 0, z);
  return out;
}

/** Rings to fly through: a band of light with three spinning arrowheads. Through one, and it bursts open. */
class Halos {
  constructor(level) {
    this.at = level.halos;
    this.state = new Map(this.at.map((h) => [h.id, { t: -1, hit: false }]));
    const band = new THREE.TorusGeometry(3.35, 0.1, 10, 72), arrows = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Shape([[-0.42, 0], [0, 0.62], [0.42, 0], [0.2, 0], [0, 0.3], [-0.2, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
      arrows.push(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false }).rotateZ(Math.PI).translate(0, 3.05, -0.045).rotateZ((i * Math.PI * 2) / 3)));
    }
    const n = this.at.length, own = () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const g = new THREE.Group(), mat = own();
    for (const a of arrows) (a.material = mat), g.add(a);
    this.bands = new THREE.InstancedMesh(band, own(), n);
    this.arrows = new THREE.InstancedMesh(compact(g).children[0].geometry, mat, n);
    const veil = own();
    veil.opacity = 0.5;
    veil.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy / 3.3;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform float uTime;')
        .replace('#include <opaque_fragment>', 'float d = length(vP); outgoingLight *= pow(max(d, 0.0), 5.0) * 0.55 + smoothstep(0.05, 0.0, abs(fract(d * 1.5 - uTime * 0.55) - 0.5)) * 0.1 * d;\n#include <opaque_fragment>');
    };
    this.veils = new THREE.InstancedMesh(new THREE.CircleGeometry(3.3, 40), veil, n);
    this.root = new THREE.Group();
    for (const m of [this.bands, this.arrows, this.veils]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.setColorAt(0, _col.set('#fff'));
      this.root.add(m);
    }
    this.veils.renderOrder = 45;
  }
  /** `wall` is where the nearest shut gate stands: nothing beyond it shows. */
  sync(world, dt, t, eye, wall) {
    world.halos.forEach((h, i) => {
      const s = this.state.get(h.id);
      if (h.done && s.t < 0) Object.assign(s, { t: 0, hit: !!h.hit });
      if (!h.done) s.t = -1;
      if (s.t >= 0) s.t += dt;
      const k = s.t < 0 ? 0 : Math.min(1, s.t / (s.hit ? 0.55 : 0.8)), far = Math.abs(eye.z - h.z);
      const size = k >= 1 || far > 210 || h.z < wall ? 0 : s.hit ? 1 + 0.75 * (1 - (1 - k) ** 3) : 1 - k * 0.3;
      // Gone before the camera flies through it after him.
      const bright = (s.hit ? (1 - k) ** 2 * 1.15 : (1 - k) ** 2) * (1 - smooth(h.z - eye.z, 1.5, 6)) * (1 + 0.18 * Math.sin(t * 4 - h.z * 0.12)) * smooth(210 - far, 0, 50);
      const put = (mesh, turn, power) => {
        _q.setFromEuler(_e.set(0, 0, turn));
        mesh.setMatrixAt(i, _m.compose(_p.set(h.x, h.y, h.z), _q, _s.setScalar(size)));
        mesh.setColorAt(i, _col.set(s.hit ? '#aef0ff' : '#ffb347').multiplyScalar(power * bright));
      };
      put(this.bands, 0, 2.6);
      put(this.arrows, t * 1.4 + i, 2.2);
      put(this.veils, 0, 1.1);
    });
    for (const m of [this.bands, this.arrows, this.veils]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
}
const _col = new THREE.Color(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _p = V(), _s = V();

/** Across the lane while a fight is on: a wall of storm. Win, and it tears open from the middle. */
class StormWall {
  constructor(level, z, u, seed) {
    this.z = z;
    this.t = -1;
    this.group = new THREE.Group();
    const w = laneHalf(level, z) * 2 + 150, h = 80;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { ...u, uOpen: { value: 0 }, uSeed: { value: seed } },
      vertexShader: 'varying vec2 vP; varying vec3 vW; void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vP; varying vec3 vW; uniform float uTime, uOpen, uSeed; uniform sampler2D uPuff; ${NOISE} ${SKY}
        void main() {
          vec2 p = vP * 0.11 + uSeed; float roll = uTime * 0.12;
          float a = fbm(p + vec2(roll, -roll * 0.6)), b = fbm(p * 2.3 - vec2(roll * 1.6, roll)), n = a * 0.62 + b * 0.38;
          float rim = length(vP * vec2(1.0, 1.25) - vec2(0.0, -18.0)), hole = uOpen * 62.0 - n * 22.0;
          float body = smoothstep(0.2, 0.52, n + smoothstep(46.0, 0.0, vP.y + 40.0) * 0.4) * smoothstep(${f(w / 2)}, ${f(w / 2 - 40)}, abs(vP.x)) * smoothstep(38.0, 6.0, vP.y + (0.5 - n) * 26.0);
          body *= smoothstep(hole, hole + 7.0, rim + uOpen * 0.0) * (1.0 - smoothstep(0.75, 1.0, uOpen));
          vec3 heap = texture2D(uPuff, vP * 0.016 + vec2(roll * 0.03, -roll * 0.02) + (a - 0.5) * 0.12 + uSeed).rgb; float l = heap.r * 0.85 + (0.5 - heap.b) * 0.8 + n * 0.25;
          vec3 c = mix(vec3(0.05, 0.035, 0.13), vec3(0.42, 0.27, 0.5), smoothstep(0.25, 1.0, l) * (0.7 + vP.y * 0.008));
          // Veins of lightning crawl over it.
          float beat = floor(uTime * 9.0), on = step(0.55, hashS(vec2(beat, uSeed)));
          float vein = smoothstep(0.012, 0.0, abs(fbm(p * 1.4 + beat * 3.7) - 0.5)) * smoothstep(0.55, 0.7, fbm(p * 0.7 + beat)) * on;
          c += vec3(0.65, 0.72, 1.7) * (vein * 2.4 + on * smoothstep(0.5, 0.8, fbm(p * 0.8 + beat)) * 0.35);
          c += vec3(1.5, 0.8, 0.5) * smoothstep(hole + 7.0, hole, rim) * step(0.001, uOpen);
          c = mix(c, mix(vec3(0.24, 0.16, 0.36), vec3(0.62, 0.4, 0.52), n), smoothstep(-20.0, -36.0, vP.y + (n - 0.5) * 24.0) * 0.85);
          gl_FragColor = vec4(c, body * 0.97);
        }`,
    });
    for (const [dz, k] of [[0, 1], [-5, 1.1]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat);
      m.position.set(courseX(level, z), h / 2 - 6, z + dz);
      m.scale.x = k;
      m.renderOrder = 41;
      this.group.add(m);
    }
  }
  shatter() {
    if (this.t < 0) this.t = 0;
  }
  update(dt) {
    if (this.t < 0 || !this.group.visible) return;
    this.t += dt;
    this.mat.uniforms.uOpen.value = Math.min(1, this.t / 2.2);
    if (this.t > 2.3) this.group.visible = false;
  }
}

/** The pad where the suit stands, and the one he comes down on. */
function createPad(x, y, z, r) {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: '#20242d', roughness: 0.5, metalness: 0.7 }), stripe = new THREE.MeshStandardMaterial({ color: '#ff6a13', roughness: 0.5 });
  const add = (geo, mat, a, b, c, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(a, b, c);
    m.rotation.y = ry;
    m.receiveShadow = m.castShadow = true;
    g.add(m);
  };
  add(new THREE.CylinderGeometry(r, r + 0.18, 0.16, 48), dark, 0, 0.04, 0);
  for (let i = 0; i < 16; i++) add(bevelBox(0.3, 0.02, 0.5), stripe, Math.sin((i / 16) * 6.283) * (r - 0.32), 0.125, Math.cos((i / 16) * 6.283) * (r - 0.32), (i / 16) * 6.283 + 0.5);
  add(new THREE.TorusGeometry(r - 0.72, 0.035, 8, 60).rotateX(Math.PI / 2), glow('#59e2ff', 2.4), 0, 0.13, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.26;
    add(new THREE.CylinderGeometry(0.06, 0.08, 0.34, 10), dark, Math.sin(a) * r, 0.2, Math.cos(a) * r);
    add(new THREE.SphereGeometry(0.075, 12, 8), glow('#ffb04a', 3), Math.sin(a) * r, 0.4, Math.cos(a) * r);
  }
  const out = compact(g);
  out.position.set(x, y, z);
  return out;
}

export function createCloudWorld(scene, source) {
  const level = buildWorld(source), root = new THREE.Group(), rng = createRng(51), u = uniforms();
  u.uLand.value.set(...level.land.slice(0, 2).flatMap((l) => [l.zMin, l.zMax]));
  scene.add(root);
  const dome = createDome(u), clouds = createClouds(u), floes = createFloes(level), shards = new Shards();
  const look = { flat: true, snowLine: 0.86 }, ice = iceMaterial(look), rock = rockMaterial();
  root.add(dome, clouds, createTerrain(level), floes, shards.mesh);

  // What he can break is ice, in a clump of crystals; what he can't is rock.
  const blocks = new Map(), towers = new Map(), spots = [];
  const spot = (x, y, z, r, alpha, flat) => spots.push({ x, y, z, r, alpha, flat, seed: rng() * 10 });
  for (const o of level.obstacles) {
    if (o.kind === 'berg') {
      const m = createTower(rng, o.r, o.h, rock, ice);
      m.position.set(o.x, -1, o.z);
      root.add(m);
      towers.set(o.id, { mesh: m, x: o.x, z: o.z, hp: o.maxHp, shake: 0 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * 6.28 + rng(), d = o.r * (1 + rng() * 0.5);
        spot(o.x + Math.cos(a) * d, 0.3 + rng() * 1.3, o.z + Math.sin(a) * d, 2.6 + rng() * 2.6, 0.75);
      }
      if (o.h > 26) spot(o.x + (rng() - 0.5) * o.r, o.h * (0.4 + rng() * 0.3), o.z + o.r, o.r * (1.1 + rng() * 0.6), 0.4, 0.3);
      continue;
    }
    const g = new THREE.Group();
    const spear = (a, b, w, h, lean) => {
      const m = new THREE.Mesh(bergGeometry(rng, w, h, w * 0.9, 0.35), ice);
      m.position.set(a, 0, b);
      m.rotation.set(lean * b * 0.12, rng() * 6, -lean * a * 0.12);
      g.add(m);
    };
    spear(0, 0, o.r * 1.9, o.h, 0);
    for (let i = 0; i < 5; i++) spear(Math.cos(i * 1.257) * o.r * 0.7, Math.sin(i * 1.257) * o.r * 0.7, o.r * (0.7 + rng() * 0.4), o.h * (0.35 + rng() * 0.35), 1);
    const m = compact(g).children[0];
    m.position.set(o.x, -1.4, o.z);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp });
    for (let i = 0; i < 3; i++) spot(o.x + (rng() - 0.5) * 4, 0.4, o.z + (rng() - 0.5) * 4, 2 + rng() * 1.5, 0.6);
  }
  for (const a of level.arches) {
    root.add(createArch(level, a.z, rng, rock, ice));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) spot(courseX(level, a.z) + s * (laneHalf(level, a.z) + 6) + (rng() - 0.5) * 9, 1 + rng() * 2, a.z + (rng() - 0.5) * 9, 4 + rng() * 3, 0.75);
  }
  // Scraps of cloud to rush past, and thin sheets of it to burst through.
  for (let z = -40; z > level.rideEnd; z -= 8 + rng() * 6) {
    const s = rng() < 0.5 ? -1 : 1;
    spot(courseX(level, z) + s * (3 + rng() * 22), 0.6 + rng() * 1.8, z, 2 + rng() * 3, 0.5);
    if (rng() < 0.42) spot(courseX(level, z) + (rng() - 0.5) * 44, 7 + rng() * 19, z, 5 + rng() * 6, 0.16 + rng() * 0.12, 0.26);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (const z of [-20, -1126]) spot(s * i * 4 + rng() * 2, -0.4 + rng() * 0.8, z + (z > -100 ? -2 : 2) - rng() * 2, 3 + rng() * 2, 0.7);
  const puffs = createPuffs(u, spots);
  root.add(puffs, createDrift(u));

  // Peaks of the drowned range, far out on both sides.
  const far = new THREE.Group();
  for (let z = 90; z > level.home.z - 460; z -= 62)
    for (const s of [-1, 1]) {
      const h = 40 + rng() ** 2 * 95, w = h * (1.5 + rng() * 0.8), m = new THREE.Mesh(peakGeometry(rng, w, h), rock);
      m.position.set(s * (105 + w * 0.5 + rng() * 170), -5, z + rng() * 40);
      far.add(m);
    }
  root.add(compact(far));

  const pads = level.pads.map((o) => createPad(o.x, o.h - 0.1, o.z, o.r - 0.3));
  root.add(...pads);
  const den = createDen(level.home, landHeight(level, level.home.x, level.home.z - 8));
  root.add(den);
  const halos = new Halos(level);
  root.add(halos.root);

  root.add(new THREE.HemisphereLight('#9a94e6', '#8a5670', 1.45));
  const sun = new THREE.DirectionalLight('#ffa066', 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 100 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  // Cool light from behind the camera, so that he is never only a shape against the sunset.
  const fill = new THREE.DirectionalLight('#b9c4ff', 1.9), rim = new THREE.DirectionalLight('#c79aff', 1.1), jet = new THREE.PointLight('#9cc8ff', 0, 15, 1.7);
  root.add(sun, sun.target, fill, fill.target, rim, rim.target, jet);

  const gates = level.encounters.map((e, i) => new StormWall(level, e.gateZ, u, 3 + i * 5));
  gates.forEach((g) => root.add(g.group));
  const ground = breakage.walls(root), o = V();
  let next = 1.5, storm = 0, wake = 0, wakeT = 0;
  const strike = (x, z, k = 1, r = 40) => {
    u.uFlash.value.set(x, z, r, Math.atan2(x - sun.target.position.x, z - sun.target.position.z));
    storm = Math.max(storm, k);
  };
  return {
    root, gates, shards, ice, blocks, fog: DENSITY, fogColor: FOG, clouds: true, above: [], jetLight: jet, strike,
    warmIce: () => new THREE.Mesh(blocks.values().next().value.mesh.geometry, iceMaterial(look)),
    syncIce(world, dt) {
      breakage.sync(world, floes, WATERLESS, ground);
      syncBlocks(world, blocks, ice, dt, look);
      const live = new Map(world.obstacles.map((b) => [b.id, b]));
      for (const [id, b] of towers) {
        const q = live.get(id);
        b.mesh.visible = !!q;
        if (!q) continue;
        if (q.hp < b.hp) b.shake = 1;
        b.hp = q.hp;
        b.shake = Math.max(0, b.shake - dt * 5);
        b.mesh.position.x = b.x + (Math.random() - 0.5) * b.shake * 0.05;
      }
      shards.update(dt, world);
    },
    /** Where he is and how hard he burns: it lights the clouds, presses them down, and leaves a trough. */
    syncSim(sim, dt) {
      const p = sim.player;
      u.uJet.value.set(p.x, p.jets ? p.y + 0.8 : 60, p.z, p.jets ? p.burn : 0);
      for (const w of u.uWake.value) w.w *= Math.exp(-dt * 0.55), w.z += dt * 0.7;
      wakeT -= dt;
      if (p.jets && p.y < 3.2 && !p.grounded && wakeT <= 0) {
        wakeT = 0.11;
        u.uWake.value[wake++ % WAKES].set(p.x, p.z, 1.7, smooth(3.2 - p.y, 0, 2.6));
      }
      halos.sync(sim.level, dt, shared.uTime.value, p, Math.max(-1e9, ...gates.filter((g) => g.group.visible && g.t < 0).map((g) => g.z)));
    },
    lurk: u.uLurk.value,
    beacon: den.userData.beacon,
    setPixelScale() {},
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      dome.position.copy(camera.position);
      clouds.position.x = Math.round(camera.position.x / 2) * 2;
      clouds.position.z = Math.round((camera.position.z - 18) / 2) * 2;
      // Lightning: a stutter of two or three flashes, then quiet.
      next -= dt;
      if (next < 0) {
        next = 2 + Math.random() * 5;
        strike(camera.position.x + (Math.random() - 0.5) * 220, camera.position.z - 40 - Math.random() * 190, 0.55 + Math.random() * 0.5, 26 + Math.random() * 40);
      }
      storm = Math.max(0, storm - dt * 2.3);
      u.uGlow.value = storm * (0.55 + 0.45 * Math.sin(shared.uTime.value * 47));
      sun.position.copy(focus).add(o.set(-27, 19, -30));
      sun.target.position.copy(focus);
      fill.position.copy(focus).add(o.set(7, 15, 22));
      fill.target.position.copy(focus);
      rim.position.copy(focus).add(o.set(20, 9, -20));
      rim.target.position.copy(focus);
      gates.forEach((g) => g.update(dt));
    },
  };
}
/** There is no water here for the walkable ice to tell about. */
const WATERLESS = { material: { uniforms: { uFloes: { value: [] } } } };
