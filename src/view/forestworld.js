// The Pine Forest: a still winter's afternoon, the sun low and gold between the trees, everything deep in snow.
// And at the end of the path, the marmots' cage of logs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../sim/math.js';
import { pathX } from '../sim/forest.js';
import { TEAM } from '../sim/tuning.js';
import { buildWorld, forestOf, landHeight } from '../sim/world.js';
import { NOISE, Shards, breakage, createBeacon, createSnow, createTerrain, iceMaterial } from './environment.js';
import { compact, glow, shared } from './materials.js';
import { Pines, barkMaterial } from './pines.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const FOREST_FOG = new THREE.Color('#c6c4d2');
/** Towards the sun: ahead and to the left, low. */
export const SUN = V(-0.62, 0.42, -0.66).normalize();

function createDome() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared, uSunDir: { value: SUN }, uFog: { value: FOREST_FOG } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime; uniform vec3 uSunDir, uFog; ${NOISE}
      void main() {
        vec3 d = normalize(vD); float h = max(d.y, 0.0), a = atan(d.x, -d.z), s = max(dot(d, uSunDir), 0.0);
        vec3 c = mix(vec3(0.62, 0.66, 0.74), vec3(0.2, 0.36, 0.62), smoothstep(0.02, 0.55, h));
        c = mix(c, vec3(1.0, 0.7, 0.42), exp(-h * 4.5) * (0.4 + 0.6 * smoothstep(0.1, 0.95, s)) * 0.9);
        float cl = fbm(vec2(a * 2.2 + uTime * 0.004, h * 7.0)) * 0.7 + fbm(vec2(a * 6.0 - uTime * 0.006, h * 19.0)) * 0.3;
        c = mix(c, mix(vec3(0.72, 0.68, 0.74), vec3(1.15, 0.86, 0.62), smoothstep(0.3, 1.0, s)), smoothstep(0.52, 0.76, cl) * 0.6 * smoothstep(0.03, 0.15, h));
        // Two ridges of snowy hills, the wood climbing up them.
        for (int i = 0; i < 2; i++) {
          float f = float(i), top = 0.13 - f * 0.05 + 0.1 * (fbm(vec2(a * (1.3 + f) + f * 7.0, 2.0)) - 0.4) + 0.006 * noise(vec2(a * 260.0, f));
          float in_ = (1.0 - smoothstep(-0.003, 0.003, d.y - top));
          vec3 hill = mix(vec3(0.55, 0.62, 0.76), vec3(0.34, 0.42, 0.52), smoothstep(0.35, 0.65, fbm(vec2(a * 20.0, d.y * 50.0 + f * 3.0))));
          c = mix(c, mix(hill, uFog, 0.45 - f * 0.15 + 0.35 * (1.0 - smoothstep(0.0, 0.1, d.y))), in_);
        }
        c += vec3(1.5, 0.95, 0.5) * (pow(s, 400.0) * 3.0 + pow(s, 24.0) * 0.35);
        gl_FragColor = vec4(mix(c, uFog, 1.0 - smoothstep(-0.02, 0.03, d.y)), 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(600, 40, 24), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

/** Long bars of sunlight slanting down between the trees. They stand still; walking through them makes them live. */
function createRays(level) {
  const rng = createRng(31), list = [];
  for (let z = 0; z > level.home.z - 10; z -= 9 + rng() * 8) {
    const w = 0.7 + rng() * 1.6, g = new THREE.PlaneGeometry(w, 26, 1, 1).translate(0, 13, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), SUN));
    const x = pathX(z) + (rng() - 0.35) * 18;
    g.translate(x, landHeight(level, x, z), z);
    list.push(g);
  }
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared },
    vertexShader: 'varying vec2 vU; varying float vFar; varying vec3 vW; void main() { vU = uv; vW = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec2 vU; varying float vFar; varying vec3 vW; uniform float uTime; ${NOISE}
      void main() {
        float side = sin(vU.x * 3.1416), dust = 0.6 + 0.6 * noise(vec2(vW.x * 1.3 + uTime * 0.12, vW.y * 0.9 - uTime * 0.08));
        gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * side * side * dust * 0.13 * smoothstep(0.0, 0.12, vU.y) * (1.0 - smoothstep(0.35, 1.0, vU.y)) * smoothstep(4.0, 12.0, vFar) * exp(-vFar * 0.014), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(mergeGeometries(list), m);
  mesh.renderOrder = 45;
  mesh.frustumCulled = false;
  return mesh;
}

/** A pine cone: rows of woody scales, spiralling up. */
export function coneGeometry() {
  const list = [new THREE.SphereGeometry(0.5, 8, 6).scale(0.52, 0.95, 0.52)];
  for (let i = 0; i < 46; i++) {
    const k = i / 45, a = i * 2.39996, r = 0.34 * Math.sin(0.35 + k * 2.55), y = -0.52 + k * 1.02;
    const g = new THREE.ConeGeometry(0.12 * (1.1 - k * 0.45), 0.24, 5).scale(1, 1, 0.42);
    g.rotateX(1.05 - k * 0.5).translate(0, 0, r).rotateY(a).translate(0, y, 0);
    list.push(g);
  }
  return mergeGeometries(list.map((g) => g.toNonIndexed()));
}
export const coneMaterial = () => new THREE.MeshStandardMaterial({ color: '#7a4d2c', roughness: 0.85, flatShading: true });

const log = (len, r, bark, end) => {
  const g = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, len, 12, 3, true), bark);
  g.add(b);
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(r * 0.96, 12).rotateX((-s * Math.PI) / 2), end);
    c.position.y = (s * len) / 2;
    g.add(c);
  }
  return g;
};
/** Sawn wood: rings. */
function endGrain() {
  const m = new THREE.MeshStandardMaterial({ color: '#d8b078', roughness: 0.8 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'float rr = length(vUvR - 0.5) * 2.0; diffuseColor.rgb *= 0.72 + 0.28 * sin(rr * 46.0) * 0.6 + 0.2 * (1.0 - rr);').replace('#include <common>', '#include <common>\nvarying vec2 vUvR;');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUvR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUvR = uv;');
  };
  m.customProgramCacheKey = () => 'endgrain';
  return m;
}
/** Lumps of snow lying on top of things. */
const cap = (mat, x, y, z, sx, sy, sz) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
};

/** Logs stand as one piece, which is much quicker to draw, until they fly apart. */
function asOne(parts) {
  const g = new THREE.Group();
  for (const p of parts) g.add(p.clone());
  g.traverse((o) => (o.userData = {}));
  compact(g);
  g.traverse((o) => (o.castShadow = o.receiveShadow = true));
  return g;
}

/** The marmots' barricade: sharpened logs, crossed and stacked. Thrown aside once the fight is won. */
class LogGate {
  constructor(level, z, bark, end, snow) {
    this.z = z;
    this.t = -1;
    this.group = new THREE.Group();
    this.parts = [];
    const rng = createRng(Math.round(-z));
    const add = (g, at, turn) => {
      const m = compact(g);
      m.position.copy(at);
      m.rotation.set(...turn);
      m.traverse((o) => (o.castShadow = o.receiveShadow = true));
      m.userData = { v: V((rng() - 0.5) * 9, 4 + rng() * 6, -4 - rng() * 6), w: rng() * 5 - 2.5 };
      this.group.add(m);
      this.parts.push(m);
    };
    for (let x = -level.halfWidth - 4; x <= level.halfWidth + 4; x += 1.5) {
      const y = landHeight(level, x, z), len = 3.4 + rng() * 1.3, g = log(len, 0.17 + rng() * 0.05, bark, end);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.55, 10), end);
      tip.position.y = len / 2 + 0.25;
      g.add(tip);
      add(g, V(x + (rng() - 0.5) * 0.4, y + len * 0.36, z + (rng() - 0.5) * 0.5), [0.35 + rng() * 0.3, 0, (rng() - 0.5) * 0.7]);
    }
    for (let x = -level.halfWidth - 2; x <= level.halfWidth + 2; x += 4.4)
      for (const h of [0.35, 1.15]) {
        const g = log(5.2, 0.24, bark, end);
        const s = cap(snow, 0.17, 0, 0, 0.12, 2.3, 0.2);
        g.add(s);
        add(g, V(x, landHeight(level, x, z) + h, z + 0.3), [0, 0, Math.PI / 2 + (rng() - 0.5) * 0.16]);
      }
    for (const p of this.parts) p.userData.home = [p.position.clone(), p.rotation.clone(), p.userData.v.clone()];
    this.group.add((this.whole = asOne(this.parts)));
    this.show();
  }
  show() {
    this.whole.visible = this.t < 0;
    for (const p of this.parts) p.visible = this.t >= 0;
  }
  shatter() {
    if (this.t >= 0) return;
    this.t = 0;
    for (const p of this.parts) {
      const [at, turn, v] = p.userData.home;
      p.position.copy(at);
      p.rotation.copy(turn);
      p.userData.v.copy(v);
    }
    this.show();
  }
  update(dt) {
    if (this.t < 0) return this.whole.visible ? undefined : this.show();
    if (!this.group.visible) return;
    this.t += dt;
    for (const p of this.parts) {
      const { v, w } = p.userData;
      v.y -= 18 * dt;
      p.position.addScaledVector(v, dt);
      p.rotation.x += w * dt;
      p.rotation.z += w * 0.6 * dt;
    }
    if (this.t > 3) this.group.visible = false;
  }
}

/** Upright logs in a ring with a heavy lid, lashed with rope, a lantern on one side. */
class Cage {
  constructor(level, bark, end, snow) {
    const { x, z } = level.home, y = landHeight(level, x, z);
    this.group = new THREE.Group();
    this.group.position.set(x, y, z);
    this.parts = [];
    const rope = new THREE.MeshStandardMaterial({ color: '#b08d57', roughness: 0.9 });
    const add = (g, at, turn = [0, 0, 0]) => {
      const m = compact(g);
      m.position.copy(at);
      m.rotation.set(...turn);
      m.traverse((o) => (o.castShadow = o.receiveShadow = true));
      m.userData = { at: at.clone(), turn, v: V() };
      this.group.add(m);
      this.parts.push(m);
    };
    const N = 13, R = 2.1;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, g = log(3.5, 0.13, bark, end);
      for (const h of [-1.1, 1.25]) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 12).rotateX(Math.PI / 2), rope);
        r.position.y = h;
        g.add(r);
      }
      add(g, V(Math.sin(a) * R, 1.65, Math.cos(a) * R));
    }
    for (const h of [0.55, 2.9])
      for (let i = 0; i < N; i++) {
        const a = ((i + 0.5) / N) * Math.PI * 2, g = log(1.1, 0.075, bark, end);
        add(g, V(Math.sin(a) * R * 0.98, h, Math.cos(a) * R * 0.98), [0, a, Math.PI / 2]);
      }
    for (let i = -3; i <= 3; i++) {
      const len = 2 * Math.sqrt(Math.max(0.4, 2.45 ** 2 - (i * 0.62) ** 2)), g = log(len, 0.19, bark, end);
      g.add(cap(snow, 0.13, 0, 0, 0.13, len * 0.44, 0.17));
      add(g, V(0, 3.5, i * 0.62), [0, 0, Math.PI / 2]);
    }
    const lamp = new THREE.Group();
    lamp.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), glow('#ffb050', 2.4)));
    add(lamp, V(1.5, 2.5, 1.95));
    this.group.add((this.whole = asOne(this.parts)));
    for (const p of this.parts) p.visible = false;
    this.t = -1;
  }
  open() {
    if (this.t >= 0) return;
    this.t = 0;
    this.whole.visible = false;
    for (const p of this.parts) {
      p.visible = true;
      const { at, v } = p.userData, out = V(at.x, 0, at.z);
      if (out.length() < 0.5) out.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      v.copy(out.normalize().multiplyScalar(6 + Math.random() * 5)).setY(5 + Math.random() * 6);
      p.userData.w = Math.random() * 8 - 4;
    }
  }
  sync(there, dt, knock) {
    if (there) {
      if (this.t >= 0) for (const p of this.parts) (p.position.copy(p.userData.at), p.rotation.set(...p.userData.turn), (p.visible = false));
      this.t = -1;
      this.whole.visible = true;
      this.group.visible = true;
      this.group.rotation.set(Math.sin(knock * 30) * knock * 0.02, 0, Math.cos(knock * 26) * knock * 0.02);
      return;
    }
    if (this.t < 0) this.open();
    if (!this.group.visible) return;
    this.t += dt;
    for (const p of this.parts) {
      p.userData.v.y -= 18 * dt;
      p.position.addScaledVector(p.userData.v, dt);
      p.rotation.x += p.userData.w * dt;
      // It comes to rest lying in the snow, off to the side.
      if (p.position.y < 0.15) {
        p.position.y = 0.15;
        p.userData.v.multiplyScalar(0.0);
        p.userData.w = 0;
        p.rotation.x = Math.PI / 2;
      }
    }
  }
}

export function createForest(scene, source) {
  const level = buildWorld(source), root = new THREE.Group();
  scene.fog ??= new THREE.FogExp2(FOREST_FOG, 0.0105);
  scene.add(root);
  const sun = { uSunDir: { value: SUN }, uSunCol: { value: new THREE.Color(1.5, 0.95, 0.5) } };
  const rng = createRng(63), ground = (t) => ({ ...t, y: landHeight(level, t.x, t.z) });
  // Saplings stand about under the big trees, just the height of a cub, so there are needles right beside the path.
  const young = [];
  for (let i = 0; i < 420 && young.length < 95; i++) {
    const z = 12 - rng() * (12 - level.home.z), side = rng() < 0.5 ? -1 : 1, x = pathX(z) + side * (3.4 + rng() * 17);
    if (Math.abs(x) > 26 || Math.hypot(x - level.home.x, z - level.home.z) < 6 || level.encounters.some((e) => Math.abs(z - e.gateZ) < 2.5 || Math.hypot(x - e.arena.x, z - e.arena.z) < e.arena.r - 2)) continue;
    const h = 0.9 + rng() * 1.7;
    young.push({ x, z, h, r: 0.03 + h * 0.016, seed: rng() });
  }
  const pines = new Pines([...level.obstacles.filter((o) => o.look === 'pine'), ...forestOf(source).wood, ...young].map(ground), sun);
  const dome = createDome(), snow = createSnow(), shards = new Shards(200, { color: '#6b4a33', roughness: 0.9 });
  const bark = barkMaterial(), end = endGrain(), white = new THREE.MeshStandardMaterial({ color: '#eef4fb', roughness: 0.9 });
  root.add(dome, snow, createTerrain(level), pines.group, createRays(level), shards.mesh);

  // On the ground: cones, twigs, rocks under snow, and logs that came down long ago.
  const litter = (geo, mat, n, place) => {
    const m = new THREE.InstancedMesh(geo, mat, n), at = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      place(at, i);
      at.updateMatrix();
      m.setMatrixAt(i, at.matrix);
    }
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    root.add(m);
  };
  const trees = level.obstacles.filter((o) => o.look === 'pine'), under = (o, r) => {
    const t = trees[Math.floor(rng() * trees.length)], a = rng() * 6.28, d = t.r + 0.3 + rng() * r;
    o.position.set(t.x + Math.sin(a) * d, 0, t.z + Math.cos(a) * d);
    o.position.y = landHeight(level, o.position.x, o.position.z);
  };
  litter(coneGeometry(), coneMaterial(), 260, (o) => {
    under(o, 2.6);
    o.position.y += 0.05;
    o.rotation.set(1.3 + rng() * 0.6, rng() * 6, rng());
    o.scale.setScalar(0.13 + rng() * 0.07);
  });
  litter(new THREE.CylinderGeometry(0.35, 1, 1, 5), new THREE.MeshStandardMaterial({ color: '#4a3526', roughness: 0.95 }), 320, (o) => {
    under(o, 3.2);
    o.position.y += 0.015;
    o.rotation.set(Math.PI / 2 + (rng() - 0.5) * 0.2, 0, rng() * 6);
    o.scale.set(0.012 + rng() * 0.012, 0.3 + rng() * 0.7, 0.012 + rng() * 0.012);
  });
  const old = new THREE.Group();
  for (let i = 0; i < 34; i++) {
    const z = 10 - rng() * 230, side = rng() < 0.5 ? -1 : 1, x = side * (19.5 + rng() * 9), y = landHeight(level, x, z), g = new THREE.Group();
    if (i % 2) {
      const len = 3 + rng() * 4, r = 0.24 + rng() * 0.16, l = log(len, r, bark, end);
      l.add(cap(white, r * 0.7, 0, 0, r * 0.6, len * 0.42, r * 0.85));
      l.rotation.z = Math.PI / 2;
      g.add(l);
      g.position.set(x, y + r * 0.7, z);
    } else {
      const s = 0.6 + rng() * 1.1, r = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), new THREE.MeshStandardMaterial({ color: '#565b66', roughness: 0.95, flatShading: true }));
      r.scale.y = 0.75;
      g.add(r, cap(white, 0, s * 0.3, 0, s * 0.92, s * 0.55, s * 0.92));
      // Well bedded in: the banks are steep.
      g.position.set(x, y - s * 0.32, z);
    }
    g.rotation.y = rng() * 6;
    old.add(g);
  }
  old.traverse((o) => (o.castShadow = o.receiveShadow = true));
  root.add(compact(old));

  const cage = new Cage(level, bark, end, white), beacon = createBeacon();
  beacon.position.set(level.home.x, 68, level.home.z);
  root.add(cage.group, beacon);
  const gates = level.encounters.map((e) => new LogGate(level, e.gateZ, bark, end, white));
  gates.forEach((g) => root.add(g.group));

  root.add(new THREE.HemisphereLight('#a9c4ee', '#8e93a8', 1.15));
  const key = new THREE.DirectionalLight('#ffd09a', 3.1);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.06;
  // The snow throws the sky's light back from behind us.
  const fill = new THREE.DirectionalLight('#9db8ea', 0.8);
  root.add(key, key.target, fill, fill.target);

  const floes = new THREE.Group(), walls = breakage.walls(root), noWater = { material: { uniforms: { uFloes: { value: [] } } } };
  let knock = 0, cageHp = Infinity;
  return {
    root, forest: true, fog: 0.0118, fogColor: FOREST_FOG, gates, shards, beacon, pines, cage,
    ice: white, blocks: new Map(),
    warmIce: () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), iceMaterial({ flat: true, snowLine: 0.58 })),
    fell: (ev) => pines.fell(ev, TEAM.timber.time),
    syncIce(world, dt) {
      breakage.sync(world, floes, noWater, walls);
      pines.sync(new Set(world.obstacles.map((o) => o.id)));
      const c = world.obstacles.find((o) => o.look === 'cage');
      if (c && c.hp < cageHp) knock = 1;
      cageHp = c?.hp ?? Infinity;
      knock = Math.max(0, knock - dt * 3);
      cage.sync(!!c, dt, knock);
      shards.update(dt, world);
    },
    setPixelScale: (h) => (snow.material.uniforms.uScale.value = h),
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      dome.position.copy(camera.position);
      key.target.position.copy(focus).add(_o.set(0, 0, -7));
      key.position.copy(key.target.position).addScaledVector(SUN, 46);
      fill.position.copy(focus).add(_o.set(8, 12, 16));
      fill.target.position.copy(focus);
      pines.update(dt, camera);
      gates.forEach((g) => g.update(dt));
    },
  };
}
const _o = V();
