// The Moon level's scenery: the pad on the ice with the tall rocket's tower, the black sky with the Earth and the Moon
// in it, and the Moon itself: grey, cratered, lit hard from one side, with nothing overhead but stars and home.
// `env.view` is set every frame by moontrip.js: where he is on the trip, so the sky can follow.
import * as THREE from 'three';
import { FOG, NOISE, Shards, createBeacon, createTerrain, createWater } from './environment.js';
import { compact, shared } from './materials.js';
import { Shore } from './water.js';
import { buildWorld, landHeight } from '../sim/world.js';
import { LIFT, moonHeight } from '../sim/moonland.js';
import { courseX } from '../sim/slope.js';
import { createRng } from '../sim/math.js';
import { MOON } from '../sim/tuning.js';
import { MOONWAY } from '../levels/level13.js';
import { createDome, createPlanet, fbm2, place, rockGeometry } from './space.js';
import { CABIN } from './moonships.js';
import { HEAT } from './shades.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp } = THREE.MathUtils;
const step = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const TAU = Math.PI * 2;
/** Low in the sky, over his right shoulder: every crater has a black side and a white side. */
export const MOONSUN = V(0.78, 0.4, 0.3).normalize();
export const MOONDUST = '#a9a59d';
const BLACK = new THREE.Color('#010103'), CLOUD = new THREE.Color('#7f93ad');

// ── The ground ────────────────────────────────────────────────────────────
/** Grey dust, drawn finer than the mesh: small craters, pebbles and grain, worked out for each point of the ground. */
function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vG;\n${NOISE}
      vec2 cell(vec2 i) { return fract(sin(vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)))) * 43758.5453); }
      /** Height of the pocks, one or none to a cell. */
      float pocks(vec2 p) {
        vec2 i = floor(p), f = p - i; vec2 q = cell(i); float r = 0.12 + 0.24 * fract(q.x * 7.3 + q.y), t = length(f - 0.4 - q * 0.2) / r;
        if (fract(q.x * 13.7) > 0.55 || t > 1.6) return 0.0;
        return r * (t < 1.0 ? (t * t - 1.0) * 0.5 + 0.18 : 0.18 * exp(-(t - 1.0) * (t - 1.0) * 16.0));
      }
      float rough(vec2 p) { return pocks(p * 0.55) / 0.55 + pocks(p * 1.6 + 7.0) / 1.6 + pocks(p * 4.1 + 3.0) / 4.1 + fbm(p * 3.0) * 0.12 + noise(p * 14.0) * 0.02; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float away = 1.0 - smoothstep(14.0, 75.0, length(vViewPosition));
        if (away > 0.0) {
          const float e = 0.035; vec2 p = vG.xz; float h0 = rough(p);
          vec3 bump = vec3(h0 - rough(p + vec2(e, 0.0)), 0.0, h0 - rough(p + vec2(0.0, e))) / e;
          normal = normalize(normal + (viewMatrix * vec4(bump * 0.8 * away, 0.0)).xyz);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 0.86 + 0.22 * fbm(vG.xz * 0.9) + 0.1 * noise(vG.xz * 9.0);`);
  };
  return m;
}
/** Where the mesh's columns are: close together where he drives, further apart out in the hills. */
function columns() {
  const x = [];
  for (let a = 0; a <= 24; a += 0.62) x.push(a);
  for (let a = 25, w = 1; a < 520; a += w, w *= 1.09) x.push(a);
  return [...x.slice(1).reverse().map((a) => -a), ...x];
}
function createGround(level) {
  const g = new THREE.Group(), mat = groundMaterial(), xs = columns(), M = level.moon, out = { crater: 0, rim: 0 };
  const pale = new THREE.Color('#b3afa6'), mid = new THREE.Color('#85827c'), dark = new THREE.Color('#4c4b4a'), snow = new THREE.Color('#aebccb'), col = new THREE.Color();
  const z0 = M.from + 90, z1 = M.to - 120, dz = 0.72, chunk = 150;
  const home = level.home;
  /** The hills: worn round, rising away on either side and closing off the far end. */
  const hills = (x, z) => {
    const off = Math.abs(x - courseX(level, z)), end = step(home.z - z, 40, 200), k = Math.max(step(off, 40, 260), end * step(off, 0, 60));
    if (k <= 0) return 0;
    const n = fbm2(x * 0.009 + 40, z * 0.009), r = fbm2(x * 0.03, z * 0.03 + 9);
    return k * (n * n * 135 + r * 16 - 12);
  };
  for (let top = z0; top > z1; top -= chunk) {
    const rows = Math.round(chunk / dz), n = xs.length, pos = new Float32Array((rows + 1) * n * 3), c = new Float32Array(pos.length);
    for (let j = 0; j <= rows; j++) {
      const z = top - (j / rows) * chunk, cx = courseX(level, z);
      for (let i = 0; i < n; i++) {
        const x = cx + xs[i], o = (j * n + i) * 3;
        pos[o] = x;
        pos[o + 1] = moonHeight(level, x, z, out, true) + hills(x, z);
        pos[o + 2] = z;
        const a = fbm2(x * 0.018, z * 0.018), b = fbm2(x * 0.11 + 5, z * 0.11);
        col.copy(mid).lerp(pale, clamp(b * 1.3 - 0.25, 0, 1)).lerp(dark, clamp((a - 0.5) * 2.2, 0, 0.6));
        col.lerp(dark, out.crater * 0.35).lerp(pale, out.rim * 0.5);
        // Home: a round of real snow under the glass.
        col.lerp(snow, 1 - step(Math.hypot(x - home.x, z - home.z + 1), 8.2, 8.7));
        c.set([col.r, col.g, col.b], o);
      }
    }
    const weave = (every) => {
      const list = [];
      for (let j = 0; j < rows; j += every) for (let i = 0; i < n - 1; i++) {
        const a = j * n + i, b = Math.min(rows, j + every) * n + i;
        list.push(a, a + 1, b, a + 1, b + 1, b);
      }
      return new THREE.BufferAttribute(new Uint32Array(list), 1);
    };
    // Far off, only every fourth row. The first and last rows are the same either way, so the pieces always meet.
    const fine = weave(1), rough = weave(4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geo.setIndex(fine);
    geo.computeVertexNormals();
    // Normals worked out from the ground itself along the seams, or the light would show every join.
    const N = geo.attributes.normal, f = (x, z) => moonHeight(level, x, z, null, true) + hills(x, z);
    for (const j of [0, rows]) for (let i = 0; i < n; i++) {
      const o = j * n + i, x = pos[o * 3], z = pos[o * 3 + 2], e = 0.6, v = V(f(x - e, z) - f(x + e, z), 2 * e, f(x, z - e) - f(x, z + e)).normalize();
      N.setXYZ(o, v.x, v.y, v.z);
    }
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    m.userData.near = (z) => geo.setIndex(z < top + 110 && z > top - chunk - 60 ? fine : rough);
    g.add(m);
  }
  return g;
}

/** Rocks: the odd boulder off the way, and pebbles everywhere. */
function createRocks(level, rng, mat) {
  const g = new THREE.Group(), o = new THREE.Object3D(), M = level.moon;
  for (const [count, size, near, far] of [[900, 0.16, 0, 24], [170, 0.7, 19, 70], [60, 2.6, 26, 130]]) {
    const im = new THREE.InstancedMesh(rockGeometry(rng, 1, size > 1 ? 2 : 1), mat, count);
    for (let i = 0; i < count; i++) {
      const z = M.from - rng() * (M.from - M.to), s = rng() < 0.5 ? -1 : 1, x = courseX(level, z) + s * lerp(near, far, rng()), k = size * (0.4 + rng() ** 3 * 2.4);
      if (Math.hypot(x - level.home.x, z - level.home.z) < 12) o.scale.setScalar(0);
      else o.scale.setScalar(k);
      o.position.set(x, moonHeight(level, x, z) + k * 0.15, z);
      o.rotation.set(rng() * 6, rng() * 6, rng() * 6);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.castShadow = size > 0.5;
    im.receiveShadow = true;
    im.frustumCulled = false;
    g.add(im);
  }
  return g;
}

/** The ramps: old landing ramps left lying about, plated, striped at the lip, with lamps down the sides. */
function createKicks(level) {
  const g = new THREE.Group();
  const plate = new THREE.MeshStandardMaterial({ color: '#8d959f', roughness: 0.4, metalness: 0.75, side: THREE.DoubleSide }), dark = new THREE.MeshStandardMaterial({ color: '#2c2f36', roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide });
  const stripe = new THREE.MeshStandardMaterial({ color: '#f0b429', roughness: 0.5, side: THREE.DoubleSide }), lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb040').multiplyScalar(2) });
  for (const k of level.moon.kicks) {
    const cx = courseX(level, k.z) + k.x, wide = Math.min(k.w, 2 * (level.halfWidth + 4)), nx = Math.round(wide / 1.5), nz = 14;
    const y = (x, t) => moonHeight(level, x, k.z - Math.min(t, 0.999) * k.len, null, true) + k.h * (0.3 * t + 0.7 * t * t) + 0.03;
    const strip = (t0, t1, n, mat, x0 = -wide / 2, x1 = wide / 2, up = 0) => {
      const pos = [], idx = [];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= nx; i++) {
        const x = cx + lerp(x0, x1, i / nx), t = lerp(t0, t1, j / n);
        pos.push(x, y(x, t) + up, k.z - t * k.len);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + nx + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    strip(0.0, 1, nz, plate);
    strip(0.9, 1, 2, stripe, -wide / 2, wide / 2, 0.02);
    for (const t of [0.22, 0.44, 0.66]) strip(t, t + 0.02, 1, dark, -wide / 2, wide / 2, 0.02);
    // The lip's front, straight down to the ground, and cheeks down both sides.
    const wall = (pts, mat) => {
      const pos = [], idx = [];
      pts.forEach(([x, top, bottom, z]) => pos.push(x, top, z, x, bottom, z));
      for (let i = 0; i < pts.length - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      g.add(m);
    };
    wall(Array.from({ length: nx + 1 }, (_, i) => { const x = cx + lerp(-wide / 2, wide / 2, i / nx), h = y(x, 1); return [x, h, h - k.h - 1.2, k.z - k.len]; }), dark);
    for (const s of [-1, 1]) {
      const x = cx + (s * wide) / 2;
      wall(Array.from({ length: nz + 1 }, (_, j) => { const t = j / nz, h = y(x, t); return [x, h, h - k.h * (0.3 * t + 0.7 * t * t) - 0.8, k.z - t * k.len]; }), dark);
      for (let j = 1; j <= 5; j++) {
        const t = j / 5, b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), lamp);
        b.position.set(x, y(x, t) + 0.1, k.z - t * k.len);
        g.add(b);
      }
    }
  }
  compact(g);
  return g;
}

/** Where to put her down: a ring of lamps and a painted cross. */
function createTarget(level) {
  const g = new THREE.Group(), { x, z } = level.moon.land, y = landHeight(level, x, z), lamps = [];
  const paint = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (const [a, b] of [[4.6, 5], [1.1, 1.4]]) g.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 60).rotateX(-Math.PI / 2), paint));
  for (const r of [0, 1, 2, 3]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 2).rotateX(-Math.PI / 2).translate(0, 0, 3), paint);
    bar.rotation.y = (r * Math.PI) / 2;
    g.add(bar);
  }
  for (let i = 0; i < 12; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff5a3a' }));
    l.position.set(Math.sin((i / 12) * TAU) * 6, 0.12, Math.cos((i / 12) * TAU) * 6);
    lamps.push(l);
    g.add(l);
  }
  g.position.set(x, y + 0.05, z);
  return { group: g, lamps };
}

/** Fences of green light between chrome posts, where the ice gates are in other levels. */
class Fence {
  constructor(level, z) {
    this.z = z;
    this.t = -1;
    this.group = new THREE.Group();
    const mid = courseX(level, z), w = level.halfWidth + 5, ground = (x) => moonHeight(level, x, z);
    const post = new THREE.MeshStandardMaterial({ color: '#c9d0d8', metalness: 0.95, roughness: 0.2 }), bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#8dff5a').multiplyScalar(2) });
    this.bulb = bulb;
    this.posts = [];
    for (let i = 0; i <= 4; i++) {
      const x = mid + lerp(-w, w, i / 4), p = new THREE.Group(), y = ground(x);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 5.4, 14).translate(0, 2.7, 0), post), b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 12).translate(0, 5.7, 0), bulb);
      m.castShadow = true;
      p.add(m, b);
      for (const h of [1.2, 2.6, 4]) p.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 20).rotateX(Math.PI / 2).translate(0, h, 0), post));
      compact(p);
      p.position.set(x, y - 0.1, z);
      this.group.add(p);
      this.posts.push(p);
    }
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { ...shared, uK: { value: 1 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uTime, uK; ${NOISE}
        void main() {
          float n = fbm(vec2(vP.x * 0.5, vP.y * 0.8 - uTime * 1.3)), wave = 0.0;
          for (int i = 0; i < 4; i++) { float y = 1.0 + float(i) * 1.25 + 0.22 * sin(vP.x * 1.7 + uTime * (5.0 + float(i)) + float(i) * 2.0) * sin(uTime * 3.1 + float(i)); wave += 0.02 / (0.012 + abs(vP.y - y) * 0.6); }
          vec3 c = vec3(0.25, 1.0, 0.3) * (n * 0.3 + wave * 0.32);
          gl_FragColor = vec4(c * uK * smoothstep(5.8, 5.0, vP.y), 1.0);
        }`,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2 * w, 6.4).translate(0, 2.6, 0), this.mat);
    sheet.position.set(mid, LIFT, z);
    sheet.renderOrder = 30;
    this.group.add(sheet);
  }
  shatter() {
    if (this.t < 0) this.t = 0;
  }
  update(dt) {
    if (this.t >= 0) this.t += dt;
    const k = this.t < 0 ? 1 : Math.max(0, 1 - this.t / 0.7) * (Math.sin(this.t * 70) > -0.2 ? 1.6 : 0.1);
    this.mat.uniforms.uK.value = k;
    this.bulb.color.set('#8dff5a').multiplyScalar(0.1 + 2 * k);
    // The power goes, and the posts fold slowly down.
    const f = this.t < 0 ? 0 : step(this.t, 0.4, 2.6);
    this.posts.forEach((p, i) => (p.rotation.x = -f * f * (1.45 + 0.05 * (i % 2))));
  }
}

/** Home, or a piece of it: a great glass dome with snow, a pine and a lamp inside, where the cubs are kept. */
function createBiodome(level) {
  const g = new THREE.Group(), { x, z } = level.home, y = landHeight(level, x, z), R = 9;
  const steel = new THREE.MeshStandardMaterial({ color: '#cfd6de', metalness: 0.9, roughness: 0.22 });
  const geo = new THREE.IcosahedronGeometry(R, 2), p = geo.attributes.position, keep = [];
  for (let i = 0; i < p.count; i += 3) {
    const c = V().fromBufferAttribute(p, i).add(V().fromBufferAttribute(p, i + 1)).add(V().fromBufferAttribute(p, i + 2)).divideScalar(3);
    // Open at the front, where he comes in.
    if (c.y > -0.6 && !(c.z > R * 0.62 && c.y < 5 && Math.abs(c.x) < 3.6)) keep.push(i, i + 1, i + 2);
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(keep.flatMap((i) => [p.getX(i), Math.max(0, p.getY(i)), p.getZ(i)]), 3));
  shell.computeVertexNormals();
  const glass = new THREE.Mesh(shell, new THREE.MeshPhysicalMaterial({ color: '#cfeaff', transparent: true, opacity: 0.13, roughness: 0.03, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, emissive: '#3a5a78', emissiveIntensity: 0.25 }));
  glass.renderOrder = 3;
  g.add(glass);
  const seen = new Set(), rib = (a, b) => {
    const key = [a, b].map((q) => q.toArray().map((n) => n.toFixed(1)).join()).sort().join('|');
    if (seen.has(key) || a.distanceTo(b) < 0.1) return;
    seen.add(key);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, a.distanceTo(b), 6).rotateX(Math.PI / 2), steel);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.lookAt(b);
    g.add(m);
  };
  const q = shell.attributes.position;
  for (let i = 0; i < q.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => V().fromBufferAttribute(q, i + k));
    rib(a, b), rib(b, c), rib(c, a);
  }
  // The way in: a round arch, lit.
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.3, 12, 40, Math.PI), steel), light = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.07, 8, 40, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc070').multiplyScalar(2) }));
  arch.position.z = light.position.z = R * 0.9;
  g.add(arch, light);
  // Three little pines and a lamp on a post.
  const needle = new THREE.MeshStandardMaterial({ color: '#2c5a3c', roughness: 0.9, flatShading: true }), white = new THREE.MeshStandardMaterial({ color: '#b4c2d0', roughness: 0.8 }), bark = new THREE.MeshStandardMaterial({ color: '#5a4030' });
  for (const [a, b, s] of [[-4.6, -4.2, 1.2], [4.9, -4, 1], [-1, -6.4, 1.35]]) {
    const t = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1, 8).translate(0, 0.4, 0), bark);
    t.add(stem);
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(1.25 - i * 0.26, 1.2, 9).translate(0, 1.1 + i * 0.68, 0), needle), w = new THREE.Mesh(new THREE.ConeGeometry(1.0 - i * 0.22, 0.75, 9).translate(0, 1.38 + i * 0.68, 0), white);
      c.rotation.y = w.rotation.y = i;
      t.add(c, w);
    }
    t.position.set(a, 0, b);
    t.scale.setScalar(s);
    t.traverse((o) => (o.castShadow = true));
    g.add(t);
  }
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc880').multiplyScalar(2) }));
  bulb.position.set(0, 5.4, -2);
  g.add(bulb);
  const beacon = createBeacon();
  beacon.position.set(0, 60, -3);
  beacon.traverse((o) => o.layers.enable(HEAT));
  g.add(beacon);
  g.position.set(x, y, z - 1);
  g.userData.beacon = beacon;
  return g;
}

/** The pad: a round of concrete, a red tower as tall as the rocket with arms that swing away, and floodlights. */
function createPad(level) {
  const g = new THREE.Group(), { x, z } = level.board, y = Math.max(0.6, landHeight(level, x, z)), tower = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#b8322a', roughness: 0.55, metalness: 0.3 }), concrete = new THREE.MeshStandardMaterial({ color: '#8d939c', roughness: 0.85 }), lamp = new THREE.MeshStandardMaterial({ color: '#ffe8b0', emissive: '#ffd27a', emissiveIntensity: 3 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 6, 0.8, 28), concrete);
  base.position.y = -0.12;
  g.add(base);
  const bar = (a, b, t) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(t, t, a.distanceTo(b)), red);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.lookAt(b);
    m.castShadow = true;
    tower.add(m);
  };
  const H = 31, w = 1.25, c = [[-w, -w], [w, -w], [w, w], [-w, w]];
  for (const [a, b] of c) bar(V(a, 0, b), V(a, H, b), 0.2);
  for (let h = 0; h < H; h += 3.1) c.forEach(([a, b], i) => {
    const [d, e] = c[(i + 1) % 4];
    bar(V(a, h, b), V(d, h + 3.1, e), 0.09);
    bar(V(a, h + 3.1, b), V(d, h + 3.1, e), 0.12);
  });
  compact(tower);
  const arms = [6, 13.4, 19.5, CABIN - 1.5].map((h) => {
    const arm = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.5, 0.7).translate(-2.05, 0, 0), red), l = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.06, 0.06).translate(-2, 0.3, 0.36), lamp);
    arm.add(m, l);
    arm.position.set(-w, h, 0);
    tower.add(arm);
    return arm;
  });
  tower.position.set(6.6, 0.2, -0.6);
  g.add(tower);
  for (const a of [0.9, 2.3, 4, 5.4]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7, 8), concrete), head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 0.3), lamp);
    pole.position.set(Math.sin(a) * 11, 3.4, Math.cos(a) * 11);
    head.position.set(Math.sin(a) * 11, 7, Math.cos(a) * 11);
    head.lookAt(0, 12, 0);
    g.add(pole, head);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshStandardMaterial({ color: '#ff3a2a', emissive: '#ff2a1a', emissiveIntensity: 5 }));
  beacon.position.set(6.6, H + 0.8, -0.6);
  g.add(beacon);
  g.position.set(x, y, z);
  return { group: g, arms, beacon, y };
}

/** Rings of light to steer through, and the wreckage floating about. */
function createCourse(level, rng) {
  const g = new THREE.Group();
  const rings = level.rings.map(([x, y, z]) => {
    const r = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#6fe0ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    r.add(new THREE.Mesh(new THREE.TorusGeometry(MOON.ring, 0.11, 10, 64), mat), new THREE.Mesh(new THREE.TorusGeometry(MOON.ring + 0.35, 0.035, 6, 64), mat));
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 4).rotateZ(Math.PI).translate(0, MOON.ring + 0.9, 0), mat), q = new THREE.Group();
      q.rotation.z = (i * Math.PI) / 2;
      q.add(t);
      r.add(q);
    }
    r.position.set(x, y, z);
    g.add(r);
    return { group: r, mat, z };
  });
  const foil = new THREE.MeshStandardMaterial({ color: '#d8a03a', metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide }), white = new THREE.MeshStandardMaterial({ color: '#e4e8ec', metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }), dark = new THREE.MeshStandardMaterial({ color: '#3a3f48', metalness: 0.7, roughness: 0.4 });
  const junk = level.debris.map(([x, y, z, r], i) => {
    const d = new THREE.Group(), add = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      d.add(m);
      return m;
    };
    if (i % 3 === 0) {
      add(new THREE.CylinderGeometry(r * 1.1, r * 1.1, r * 1.7, 12, 1, true, 0, 1.7), white);
      add(new THREE.CylinderGeometry(r * 1.06, r * 1.06, r * 1.66, 12, 1, true, 0, 1.7), dark);
    } else if (i % 3 === 1) {
      add(new THREE.SphereGeometry(r * 0.62, 20, 14), foil);
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.08, 0.08, r * 1.2, 6).translate(0, s * r * 0.8, 0), dark).rotation.z = 0.3 * s;
    } else {
      add(new THREE.BoxGeometry(r * 1.8, 0.08, r * 1.1), foil);
      for (const s of [-1, 0, 1]) add(new THREE.BoxGeometry(0.1, 0.16, r * 1.2).translate(s * r * 0.6, 0.05, 0), dark);
    }
    d.position.set(x, y, z);
    d.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    g.add(d);
    return { group: d, spin: V(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(1.4), x, y, z };
  });
  return { group: g, rings, junk };
}

/** Where the Earth and the Moon are in the sky at each stage. `el` up, `az` to the right of straight ahead, `size` to the edge, in radians. */
export function moonSky({ stage = 'pad', t = 0, up = 0, z = 0 } = {}) {
  const none = { el: -1, az: 0, size: 0.01, show: 0 }, none2 = { ...none };
  if (stage === 'pad') return { earthSky: 1, dark: 0, earth: none, moon: none2 };
  if (stage === 'launch') {
    // Up through the cloud, and out of the top of the sky.
    const cloud = step(up, 52, 92) * (1 - step(up, 104, 150));
    return { earthSky: up < 98 ? 1 : 0, cloud, dark: 0, earth: { el: -1.35, az: 0, size: lerp(1.2, 0.98, step(up, 98, 420)), show: up > 98 ? 1 : 0 }, moon: none2 };
  }
  const far = step(-z, -MOONWAY.out, -MOONWAY.far);
  if (stage === 'cruise') return { earthSky: 0, dark: 0, earth: { el: -0.12, az: Math.PI + 0.25, size: lerp(0.62, 0.05, far ** 0.4), show: 1 }, moon: { el: lerp(0.1, -0.16, far), az: lerp(0.16, 0.05, far), size: 0.045 + 0.62 * far ** 2.6, show: 1 } };
  if (stage === 'swing') {
    // Low over the far side in the dark, and then home comes up over the edge.
    const k = step(t, 0, 2.6), rise = step(t, 3.6, MOON.swing);
    return { earthSky: 0, dark: step(t, 0.6, 2) * (1 - step(t, 4, 6.4)), earth: { el: lerp(-0.34, 0.2, rise), az: 0.3, size: 0.13, show: t > 1 ? 1 : 0 }, moon: { el: lerp(-0.16, -1.24, k), az: 0.05, size: lerp(0.665, 1.16, k), show: 1 } };
  }
  return { earthSky: 0, dark: 0, earth: { el: 0.225, az: -0.34, size: 0.125, show: 1 }, moon: none2 };
}

export function createMoon(scene, source) {
  const level = buildWorld(source), root = new THREE.Group(), rng = createRng(71);
  scene.add(root);
  const sunDir = MOONSUN.clone(), dome = createDome(sunDir), sky = new THREE.Group(), earth = createPlanet(0, V().copy(MOONSUN)), moon = createPlanet(1, V().copy(MOONSUN));
  // The Earth in front of the Moon's edge or behind it: whichever comes first in the picture.
  moon.mesh.renderOrder = -8;
  sky.add(dome.mesh, earth.mesh, moon.mesh);
  root.add(sky);

  const fogColor = FOG.clone(), ice = createTerrain({ ...level, moon: undefined }), pad = createPad(level), shore = new Shore({ x0: -110, x1: 110, z0: -110, z1: 60 }), sea = createWater(level, shore, fogColor);
  shore.drawAll((x, z) => landHeight(level, x, z));
  const start = new THREE.Group();
  start.add(ice, pad.group, sea);
  const course = createCourse(level, rng);
  root.add(start, course.group);

  const rock = new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 1, flatShading: true, vertexColors: true });
  const land = new THREE.Group(), target = createTarget(level), home = createBiodome(level);
  const ground = createGround(level);
  land.add(ground, createRocks(level, rng, rock), createKicks(level), target.group, home);
  const shards = new Shards(340, { color: '#8a8781', roughness: 1 });
  root.add(land, shards.mesh);
  const blocks = new Map();
  for (const o of level.obstacles) {
    const mesh = new THREE.Mesh(rockGeometry(rng, o.r * 1.12, 2), rock);
    mesh.position.set(o.x, o.y + o.r * 0.62, o.z);
    mesh.rotation.y = rng() * 6;
    mesh.castShadow = mesh.receiveShadow = true;
    land.add(mesh);
    blocks.set(o.id, { mesh, x: o.x, hp: o.maxHp, maxHp: o.maxHp, shake: 0 });
  }
  const gates = level.encounters.map((e) => new Fence(level, e.gateZ));
  gates.forEach((g) => land.add(g.group));

  const hemi = new THREE.HemisphereLight('#c9d8f0', '#40506a', 1.2), sun = new THREE.DirectionalLight('#fff6ea', 3), fill = new THREE.DirectionalLight('#7aa8ff', 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 130 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  // One lamp does for the pad and for home: lights that come and go make every material think again.
  const lamp = new THREE.PointLight('#ffc880', 120, 50, 1.6);
  root.add(lamp, hemi, sun, sun.target, fill, fill.target);
  const cold = new THREE.Color('#c9d8f0'), white = new THREE.Color('#fff6ea'), o = V();

  return {
    root, gates, shards, ice: rock, blocks, sea: false, space: true, dust: MOONDUST, fog: 0.0105, fogColor, trip: { earthSky: 1, marsSky: 0 }, pad, target, course, home, view: { stage: 'pad' }, beacon: home.userData.beacon,
    warmIce: () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shards.mesh.material),
    syncIce(world, dt) {
      const live = new Map(world.obstacles.map((q) => [q.id, q]));
      for (const [id, b] of blocks) {
        const q = live.get(id);
        b.mesh.visible = !!q;
        if (!q) continue;
        if (q.hp < b.hp) b.shake = 1;
        b.hp = q.hp;
        b.shake = Math.max(0, b.shake - dt * 5);
        b.mesh.position.x = b.x + (Math.random() - 0.5) * b.shake * 0.1;
        const worn = 1 - b.hp / b.maxHp;
        b.mesh.scale.set(1 - worn * 0.2, 1 - worn * 0.35, 1 - worn * 0.2);
      }
      shards.update(dt, world);
    },
    setPixelScale() {},
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      const time = shared.uTime.value, { stage } = this.view, s = moonSky(this.view), onMoon = stage === 'moon', air = (this.trip.earthSky = s.earthSky);
      sky.position.copy(camera.position);
      dome.uniforms.uEarth.value = air;
      sky.rotation.y = 0;
      place(earth.mesh, s.earth, 640);
      place(moon.mesh, s.moon, 600);
      earth.mesh.rotation.y += dt * 0.012;
      // Far off it's a whole round world, and lit nearly full, so that nothing of it is lost in the dark.
      earth.uniforms.uRound.value = s.earth.size < 0.35 ? 1 : 0;
      if (onMoon) earth.uniforms.uSun.value.copy(MOONSUN).multiplyScalar(0.62).addScaledVector(o.copy(earth.mesh.position).normalize(), -1).normalize();
      else earth.uniforms.uSun.value.copy(MOONSUN);
      // Round behind the Moon the sun is on the other side of it.
      moon.uniforms.uSun.value.copy(MOONSUN).lerp(o.set(-0.1, -0.35, -1).normalize(), s.dark).normalize();
      if (stage === 'swing') moon.uniforms.uSun.value.set(lerp(0.78, 0.25, s.dark), lerp(0.4, -0.5, s.dark), lerp(0.3, -1, step(this.view.t, 0, 3))).normalize();
      start.visible = stage === 'pad' || (stage === 'launch' && this.view.up < 98);
      sea.visible = start.visible;
      course.group.visible = stage === 'cruise' || stage === 'swing';
      // Drawn for the first few frames wherever he is, far off in the fog, so that it's all ready when he gets there.
      const early = (this.age = (this.age ?? 0) + 1) < 5;
      land.visible = onMoon || early;
      if (onMoon) for (const m of ground.children) m.userData.near(camera.position.z);
      if (this.age < 6) land.traverse((m) => m.isMesh && !m.isInstancedMesh && (m.frustumCulled = !early));
      if (course.group.visible) for (const j of course.junk) {
        j.group.rotation.x += j.spin.x * dt;
        j.group.rotation.y += j.spin.y * dt;
        j.group.visible = camera.position.z - j.z < 190 && camera.position.z - j.z > -8;
      }
      this.fog = lerp(0, 0.0105, air) + (s.cloud ?? 0) * 0.055;
      dome.uniforms.uCloud.value = s.cloud ?? 0;
      // Seen from straight above, turned so that it isn't all ice cap.
      earth.mesh.rotation.x = stage === 'launch' ? 1.6 : 0;
      if (stage === 'launch') earth.mesh.rotation.y = 0;
      earth.uniforms.uShow.value *= 1 - (s.cloud ?? 0);
      fogColor.copy(BLACK).lerp(FOG, air).lerp(CLOUD, s.cloud ?? 0);
      dome.uniforms.uNebula.value = onMoon ? 0.12 : 0.75;
      scene.fog.density = this.fog;
      scene.fog.color.copy(fogColor);
      sun.color.copy(white).lerp(cold, air);
      sun.intensity = lerp(onMoon ? 4.3 : 3.6, 2.6, air) * (1 - s.dark * 0.94);
      hemi.color.copy(cold);
      hemi.groundColor.set(onMoon ? '#8a8780' : '#40506a');
      hemi.intensity = onMoon ? 0.34 : lerp(0.3, 1.2, air) * (1 - s.dark * 0.5);
      fill.intensity = onMoon ? 0.3 : 0.6;
      scene.environmentIntensity = lerp(0.22, 0.5, air);
      sun.position.copy(focus).addScaledVector(MOONSUN, 60);
      sun.target.position.copy(focus);
      fill.position.copy(focus).add(o.set(-14, 8, -6));
      fill.target.position.copy(focus);
      if (onMoon) lamp.position.copy(home.position).add(o.set(0, 5.4, -2));
      else lamp.position.copy(pad.group.position).add(o.set(-7, 5, 9));
      lamp.intensity = onMoon ? 14 : start.visible ? 160 : 0;
      pad.beacon.visible = Math.sin(time * 5) > 0;
      target.lamps.forEach((l, i) => l.material.color.set('#ff5a3a').multiplyScalar(0.3 + 2.2 * Math.max(0, Math.sin(time * 5 - (i / 12) * TAU * 2))));
      gates.forEach((g) => g.update(dt));
    },
  };
}
