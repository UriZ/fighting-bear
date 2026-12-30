// Inside the glacier: scalloped walls of blue ice with daylight soaking through, icicles overhead, and the bones of older hunters.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { buildWorld } from '../sim/world.js';
import { caveFloor, caveHalf, caveRoof } from '../sim/cave.js';
import { HANG, SABRE, WHALE } from '../sim/tuning.js';
import { Gate, NOISE, Shards, createDen, createSnow, iceMaterial, syncBlocks } from './environment.js';
import { bergGeometry } from './berg.js';
import { scatter, shaftMaterial } from './deepworld.js';
import { compact, shared } from './materials.js';
import { tube } from './arctic.js';

const MURK = new THREE.Color('#0d3a4a'), DAY = new THREE.Color('#7fa9c4');
const DENSITY = 0.0125;
const TOP = 30; // where the cave starts, behind the bear
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep: step } = THREE.MathUtils;

/** The bare vault: a wide arch, steep at the sides. `a` runs from 0 at the left foot to 1 at the right. */
const SIDE = 2.6;
const wallHalf = (level, z) => caveHalf(level, z) + 2.4;
function vault(level, a, z, out) {
  const w = wallHalf(level, z), h = caveRoof(level, z) + 1.5, t = a * Math.PI, c = Math.cos(t), s = Math.sin(t);
  return out.set(-Math.sign(c) * Math.abs(c) ** (2 / SIDE) * w, s ** (2 / SIDE) * h - 1, z);
}
/** The height of the roof above any point of the floor. */
export function roofAt(level, x, z) {
  const k = clamp(Math.abs(x) / wallHalf(level, z), 0, 1);
  return (1 - k ** SIDE) ** (1 / SIDE) * (caveRoof(level, z) + 1.5) - 1;
}

/** Dishes melted into the ice by old winds: how far the surface is pushed out, and 0 along the ridges between them. */
function scallop(u, v, seed) {
  const hash = (i, j, k) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + seed) * 43758.5453;
    return s - Math.floor(s);
  };
  const iu = Math.floor(u), iv = Math.floor(v);
  let d1 = 9, d2 = 9;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const du = iu + i + 0.15 + hash(iu + i, iv + j, 1) * 0.7 - u, dv = iv + j + 0.15 + hash(iu + i, iv + j, 2) * 0.7 - v, d = Math.hypot(du, dv);
      if (d < d1) (d2 = d1), (d1 = d);
      else if (d < d2) d2 = d;
    }
  return step(d2 - d1, 0, 0.75);
}

function createWalls(level, material) {
  const g = new THREE.Group();
  const NA = 92, DZ = 0.5, rows = Math.ceil((TOP - level.exit) / DZ) + 1, W = NA + 1;
  const pos = new Float32Array(rows * W * 3), dish = new Float32Array(rows * W);
  const p = V(), q = V(), mid = V();
  for (let r = 0; r < rows; r++) {
    const z = TOP - r * DZ;
    mid.set(0, caveRoof(level, z) * 0.35, z);
    const w = wallHalf(level, z);
    for (let i = 0; i <= NA; i++) {
      vault(level, i / NA, z, p);
      const u = (i / NA) * (w * 0.32 + 5.5), big = scallop(u * 0.62, z * 0.17 + Math.sin(u) * 0.2, 3), small = scallop(u * 1.5, z * 0.4, 8);
      const swell = Math.sin(z * 0.21 + u * 1.3) * 0.55 + Math.sin(z * 0.083 - u * 0.7) * 0.8;
      // Out is away from the middle of the passage; never in over the floor he walks on.
      q.copy(p).sub(mid).normalize();
      p.addScaledVector(q, big * 1.5 + small * 0.4 + swell * 0.6 - 0.5);
      const j = r * W + i;
      pos.set([p.x, p.y, z], j * 3);
      dish[j] = big * 0.7 + small * 0.3;
    }
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  whole.setAttribute('aDish', new THREE.BufferAttribute(dish, 1));
  const quads = (r0, r1) => {
    const idx = [];
    for (let r = r0; r < r1; r++)
      for (let i = 0; i < NA; i++) {
        const a = r * W + i, b = a + W;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    return idx;
  };
  whole.setIndex(quads(0, rows - 1));
  whole.computeVertexNormals();
  // In pieces, so that only those in sight are drawn. Seen from outside there is no wall: the camera may stand in it.
  const LEN = 60;
  for (let r = 0; r < rows - 1; r += LEN) {
    const end = Math.min(rows - 1, r + LEN), geo = new THREE.BufferGeometry();
    for (const k of ['position', 'aDish', 'normal']) geo.setAttribute(k, whole.attributes[k]);
    geo.setIndex(quads(r, end));
    geo.boundingSphere = new THREE.Sphere(V(0, 6, TOP - ((r + end) / 2) * DZ), 36);
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Old glacier ice: near black where it's thick, teal where light gets in, with pale bands and frozen cracks. */
function wallMaterial(lights) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.2, color: '#ffffff', envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uGlow: { value: lights } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDish; varying float vDish; varying vec3 vW, vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal; vDish = aDish;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vDish; varying vec3 vW, vWN; uniform float uTime; uniform vec4 uGlow[${lights.length}]; ${NOISE}
        float soak;`)
      .replace('#include <color_fragment>', `
        vec3 wn = normalize(vWN);
        vec2 sp = abs(wn.x) > abs(wn.y) ? vec2(vW.z, vW.y * 1.4) : vec2(vW.z, vW.x * 1.2);
        float far = length(vViewPosition);
        float n1 = fbm(sp * 0.16 + 3.0), n2 = fbm(sp * vec2(0.5, 1.1) + n1 * 2.0);
        float band = fbm(vec2(vW.y * 0.9 + n1 * 3.5 + vW.x * 0.12, vW.z * 0.07));
        vec3 c = mix(vec3(0.004, 0.05, 0.085), vec3(0.03, 0.27, 0.36), smoothstep(0.28, 0.62, n1 * 0.55 + vDish * 0.35 + n2 * 0.12));
        c = mix(c, vec3(0.22, 0.6, 0.68), smoothstep(0.5, 0.72, band) * 0.6);
        // Ridges between the dishes are thin enough to glow.
        c = mix(c, vec3(0.5, 0.86, 0.9), smoothstep(0.32, 0.0, vDish) * (0.25 + 0.5 * n2));
        float crack = 1.0 - smoothstep(0.0, 0.016, abs(fbm(sp * 0.21 + 9.0) - 0.5));
        c = mix(c, vec3(0.62, 0.9, 0.94), crack * 0.55 * n2);
        float bubbles = smoothstep(0.7, 0.8, noise(sp * 9.0)) * smoothstep(0.52, 0.66, fbm(sp * 0.4 + 20.0)) * smoothstep(34.0, 12.0, far);
        c = mix(c, vec3(0.6, 0.88, 0.92), bubbles * 0.4);
        // Snow that has blown in and stuck.
        float rime = smoothstep(0.25, 0.6, wn.y + (n2 - 0.5) * 0.9) + smoothstep(2.4, 0.2, vW.y + n2 * 2.0) * 0.75;
        c = mix(c, vec3(0.66, 0.79, 0.9), clamp(rime, 0.0, 1.0));
        soak = 0.0;
        for (int i = 0; i < ${lights.length}; i++) { vec3 o = vW - uGlow[i].xyz; soak += exp(-dot(o, o) / (uGlow[i].w * uGlow[i].w)); }
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(0.14 + 0.3 * n2 + clamp(rime, 0.0, 1.0) * 0.6, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (far < 60.0) { float e = 0.09;
          float a0 = fbm0(sp * 0.9), ax = fbm0((sp + vec2(e, 0.0)) * 0.9), ay = fbm0((sp + vec2(0.0, e)) * 0.9);
          vec3 bump = abs(wn.x) > abs(wn.y) ? vec3(0.0, a0 - ay, a0 - ax) : vec3(a0 - ay, 0.0, a0 - ax);
          normal = normalize(normal + (viewMatrix * vec4(bump / e * 0.28, 0.0)).xyz); }`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += c * vec3(0.55, 1.0, 1.0) * (0.1 + 0.16 * vDish) + mix(vec3(0.02, 0.32, 0.42), vec3(0.55, 0.95, 1.0), clamp(soak * 0.7, 0.0, 1.0)) * soak * (0.25 + 0.75 * n2) * (0.3 + vDish * 0.4);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'cavewall';
  return m;
}

function createFloor(level) {
  const g = new THREE.Group(), mat = iceMaterial({ snowLine: 0.5, tint: 0.74 });
  const LEN = 40;
  for (let z0 = TOP + 6; z0 > level.home.z - 60; z0 -= LEN) {
    const geo = new THREE.PlaneGeometry(2, LEN, 64, 56).rotateX(-Math.PI / 2).translate(0, 0, z0 - LEN / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), out = step(-z, -level.exit - 2, -level.exit + 4);
      const x = p.getX(i) * lerp(caveHalf(level, z) + 4.5, 46, out), u = Math.abs(x) - 14;
      p.setXYZ(i, x, caveFloor(level, x, z) + (u > 0 ? out * u * 0.14 * (1 + 0.4 * Math.sin(x * 0.3 + z * 0.2)) : 0), z);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** One long cone of ice with a few rings of thickening, point down. */
function icicleGeometry(rng, { n = 1, spread = 0, sides = 7 } = {}) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial();
  for (let i = 0; i < n; i++) {
    const L = i ? 0.35 + rng() * 0.6 : 1, r = (i ? 0.035 + rng() * 0.04 : 0.085) * (n > 1 ? 1 : 1.5), pts = [];
    for (let k = 0; k <= 9; k++) {
      const t = k / 9;
      pts.push(new THREE.Vector2(Math.max(0.001, r * (1 - t) ** 0.8 * (1 + 0.16 * Math.sin(t * 25 + i * 2)) + (t < 0.12 ? (0.12 - t) * r * 1.5 : 0)), -t * L));
    }
    const a = rng() * 6.28, d = i ? spread * (0.3 + rng() * 0.7) : 0;
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, sides), mat);
    m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    g.add(m);
  }
  return compact(g).children[0].geometry;
}
/** Clear ice that catches every light. */
function clearIce(glow = 0.25) {
  const m = new THREE.MeshStandardMaterial({ color: '#bfe9f2', roughness: 0.06, metalness: 0.1, emissive: '#1f9cb8', emissiveIntensity: glow, side: THREE.DoubleSide, envMapIntensity: 1.8 });
  m.onBeforeCompile = (s) => {
    // Those right in front of the camera melt out of its way.
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        transformed *= smoothstep(5.0, 9.0, distance(cameraPosition, instanceMatrix[3].xyz));
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = pow(clamp(1.0 - abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 2.0);
      outgoingLight += vec3(0.3, 0.75, 0.85) * edge * 0.55;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'clearice';
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V(), _p = V();
/** A pool of icicles placed by hand every frame. */
function pool(geo, mat, n) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false;
  m.castShadow = true;
  m.count = 0;
  m.userData.put = (x, y, z, s, tilt = 0) => m.setMatrixAt(m.count++, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(tilt, x * 7, tilt * 0.6)), _s.set(s * 0.8, s, s * 0.8)));
  m.userData.start = () => (m.count = 0);
  m.userData.done = () => (m.instanceMatrix.needsUpdate = true);
  return m;
}

/** Tusks and ribs: something far bigger than a bear came in here once. */
function createBones(level) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#cbb995', roughness: 0.6 });
  const add = (geo, x, y, z, ry = 0, rz = 0, s = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(0, ry, rz);
    m.scale.setScalar(s);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  // Mammoth tusks, set up like a gate in front of the sabre-tooth's den.
  for (const [z, k] of [[-133, 0.9], [-138, 1.05]])
    for (const x of [-1, 1]) {
      const w = caveHalf(level, z) - 0.6;
      add(tube([[x * w, -0.6, 0], [x * (w + 1.3), 2.4 * k, 0.4], [x * (w + 0.2), 5.4 * k, 0.9], [x * (w - 3.6), 7.1 * k, 1.2]], [0.5, 0.46, 0.32, 0.03], { n: 12, seg: 26 }), 0, 0.6, z);
    }
  // A rib cage half sunk in the den, and long bones lying about.
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) add(tube([[0, 0.2, 0], [s * 1.5, 1.4 - i * 0.1, 0], [s * 1.9, 0.5, 0.1], [s * 1.2, -0.7, 0.2]].map(([x, y, z]) => [x * (1 - i * 0.08), y, z]), [0.15, 0.15, 0.12, 0.05], { n: 7, seg: 12 }), -15.5, 1.5, -170 - i * 1.05, 0.2);
  const rng = createRng(5);
  for (const [x, z] of [[14.5, -164], [16, -172], [-16, -160], [9.5, -108], [-11, -84], [11, -44], [-17, -180]]) {
    const L = 1.1 + rng() * 0.9;
    add(tube([[-L, 0, 0], [-L * 0.8, 0.03, 0], [L * 0.8, 0.05, 0.05], [L, 0.05, 0.05]], [0.2, 0.1, 0.1, 0.22], { n: 7, seg: 12 }), x, caveFloor(level, x, z) + 0.12, z, rng() * 6);
  }
  // Another sabre-tooth's skull would be a cheap trick; a mammoth's tusk frozen in the wall is a better one.
  add(tube([[0, 0, 0], [2.2, -1, 0.6], [4.4, -0.6, 1.4], [5.6, 1.2, 1.6]], [0.42, 0.4, 0.28, 0.04], { n: 12, seg: 24 }), -16.5, 5, -96, -0.5);
  return compact(g);
}

/** Shelves along the walls of the den, where he waits before he drops. */
function createLedges(level, ice) {
  const g = new THREE.Group(), rng = createRng(17), a = level.encounters.at(-1).arena;
  for (const s of [-1, 1])
    for (let z = a.z - 15; z <= a.z + 15; z += 2.1) {
      const w = caveHalf(level, z), h = 1.2 + rng() ** 2 * 3.4;
      const m = new THREE.Mesh(bergGeometry(rng, 4.6 + rng() * 1.6, h, 3.6, 0.35), ice);
      // Flat side up, level with his paws.
      m.position.set(s * (w + 1.9), SABRE.ledge - 0.25, z);
      m.rotation.set(Math.PI, rng() * 0.6, (rng() - 0.5) * 0.12);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
  return compact(g);
}

function createDaySky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime; ${NOISE}
      void main() { vec3 d = normalize(vD); float h = max(d.y, 0.0);
        vec3 c = mix(vec3(0.72, 0.86, 0.95), vec3(0.16, 0.4, 0.72), smoothstep(0.0, 0.55, h));
        float cl = fbm(d.xz / (h + 0.25) * 1.4 + uTime * 0.004); c = mix(c, vec3(1.0), smoothstep(0.5, 0.75, cl) * 0.7 * smoothstep(0.02, 0.2, h));
        float sun = max(dot(d, normalize(vec3(0.35, 0.34, -0.87))), 0.0);
        c += vec3(1.0, 0.78, 0.5) * (pow(sun, 24.0) * 0.5 + pow(sun, 600.0) * 2.5);
        gl_FragColor = vec4(c * 0.82, 1.0); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

export function createCave(scene, source) {
  const level = buildWorld(source), root = new THREE.Group(), rng = createRng(64);
  scene.add(root);
  // Holes in the roof where daylight falls in, and the cave mouth.
  const windows = [{ x: 3, z: 4, r: 1.5 }, { x: -4, z: -36, r: 2 }, { x: 5, z: -62, r: 1.3 }, { x: 5, z: -96, r: 2.1 }, { x: -3, z: -130, r: 1.3 }, { x: 0, z: -169, r: 3.6 }, { x: -11, z: -184, r: 1.7 }, { x: 12, z: -152, r: 1.6 }];
  const glow = windows.map((w) => new THREE.Vector4(w.x, roofAt(level, w.x, w.z), w.z, 3.5 + w.r * 3));
  glow.push(new THREE.Vector4(0, 6, level.exit, 15));
  const sky = createDaySky(), snow = createSnow(), shards = new Shards();
  root.add(sky, snow, shards.mesh, createWalls(level, wallMaterial(glow)), createFloor(level));

  const fogUniforms = { uFog: { value: MURK }, uDense: { value: DENSITY } };
  const beams = shaftMaterial('#a9ecff', 0.3, fogUniforms);
  for (const w of windows) {
    const top = roofAt(level, w.x, w.z) + 2;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w.r * 0.6, w.r * 1.5, top + 1, 24, 1, true), beams);
    m.position.set(w.x + 0.5, top / 2, w.z);
    m.rotation.z = 0.1;
    m.renderOrder = 40;
    root.add(m);
  }

  // Solid things: pillars to hide behind, shelves, bones, boulders.
  const ice = iceMaterial({ flat: true, snowLine: 0.62 });
  const blocks = new Map();
  for (const o of level.obstacles) {
    const g = new THREE.Group();
    for (const [dx, dz, w, h, taper] of [[0, 0, 1.05, 1, 0.28], [0.42, 0.2, 0.62, 0.62, 0.2], [-0.4, 0.28, 0.58, 0.48, 0.25], [0.05, -0.42, 0.6, 0.72, 0.2]]) {
      const m = new THREE.Mesh(bergGeometry(rng, o.w * w, o.h * h, o.w * w, taper), ice);
      m.position.set(dx * o.r, 0, dz * o.r);
      m.rotation.y = rng() * 6;
      g.add(m);
    }
    const m = compact(g).children[0];
    m.position.set(o.x, o.y, o.z);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp });
  }
  root.add(createLedges(level, ice), createBones(level));
  const foot = (r, spill = 0) => {
    const z = 18 - r() * (18 - level.exit), x = (r() < 0.5 ? -1 : 1) * (caveHalf(level, z) + 0.2 + r() * 2 - spill);
    return { x, z, y: caveFloor(level, x, z) };
  };
  const rock = new THREE.MeshStandardMaterial({ color: '#4b4640', roughness: 0.95, flatShading: true });
  for (let v = 0; v < 2; v++) root.add(scatter(bergGeometry(rng, 1.4, 0.9, 1.1, 0.6), rock, 70, (r) => {
    const o = foot(r, 0.6), s = 0.15 + r() ** 2 * 0.9;
    return { ...o, y: o.y - s * 0.2, s, rx: (r() - 0.5) * 0.6 };
  }, rng));
  root.add(scatter(bergGeometry(rng, 1.2, 1.5, 1.1, 0.3), ice, 90, (r) => {
    const o = foot(r), s = 0.5 + r() ** 2 * 1.7;
    return { ...o, y: o.y - s * 0.3, s, rz: (r() - 0.5) * 0.5 };
  }, rng));

  // Icicles by the hundred. They're part of the roof; the big ones that fall are the sim's.
  const clear = clearIce();
  for (let v = 0; v < 3; v++) {
    const m = scatter(icicleGeometry(rng, { n: 7, spread: 0.55 }), clear, 150, (r) => {
      const z = 20 - r() * (20 - level.exit - 1), side = r() < 0.6, w = wallHalf(level, z), x = (r() < 0.5 ? -1 : 1) * w * (side ? 0.72 + r() * 0.2 : r() * 0.7);
      return { x, z, y: roofAt(level, x, z) + 0.9, s: (side ? 1.4 : 0.9) + r() ** 2 * 2.2 };
    }, rng);
    root.add(m);
  }
  // A curtain of them round the mouth.
  root.add(scatter(icicleGeometry(rng, { n: 9, spread: 0.6 }), clear, 46, (r, i) => {
    const x = ((i + 0.5) / 46 - 0.5) * 2 * wallHalf(level, level.exit) * 0.93;
    return { x, z: level.exit + 0.6 + r() * 1.5, y: roofAt(level, x, level.exit) + 0.8, s: 1.5 + r() * 2.2 };
  }, rng));
  const loose = pool(icicleGeometry(rng, { n: 4, spread: 0.2, sides: 8 }), clearIce(0.75), level.icicles.length + 24);
  root.add(loose);

  const den = createDen(level.home, caveFloor(level, level.home.x, level.home.z));
  root.add(den);
  // Mountains outside.
  const far = iceMaterial({ flat: true, snowLine: 0.35 });
  const peaks = new THREE.Group();
  for (const [x, z, w, h] of [[-46, -262, 34, 26], [-24, -292, 30, 20], [12, -300, 40, 30], [44, -275, 36, 24], [52, -238, 26, 16], [-52, -232, 26, 18]]) {
    const m = new THREE.Mesh(bergGeometry(rng, w, h, w * 0.8, 0.3), far);
    m.position.set(x, -1, z);
    peaks.add(m);
  }
  root.add(compact(peaks));

  const hemi = new THREE.HemisphereLight('#8fdcea', '#2c5a6c', 1.15);
  const key = new THREE.DirectionalLight('#e6f8ff', 2.1);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.05;
  const rim = new THREE.DirectionalLight('#46d8ff', 1.1), warm = new THREE.DirectionalLight('#ffc48a', 0.55);
  root.add(hemi, key, key.target, rim, rim.target, warm, warm.target);

  const look = { flat: true, snowLine: 0.62 };
  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, caveHalf(level, e.gateZ) - 9, 90 + i, { roof: caveRoof(level, e.gateZ) + 1, pull: 20 }));
  gates.forEach((g) => root.add(g.group));
  const o = V();
  return {
    root, gates, shards, ice, blocks, fog: DENSITY, fogColor: MURK, cave: true,
    warmIce: () => new THREE.Mesh(blocks.get(1).mesh.geometry, iceMaterial(look)),
    syncIce(world, dt) {
      syncBlocks(world, blocks, ice, dt, look);
      shards.update(dt, world);
    },
    /** Icicles: hanging, trembling, falling or growing back, and those he has roared down on the bear. */
    syncSim(sim) {
      const { put, start, done } = loose.userData;
      start();
      for (const i of sim.level.icicles) {
        const top = roofAt(level, i.x, i.z) + 0.3, s = 2.3 * i.size * (i.gone ? step(HANG.regrow - i.gone, HANG.regrow - 3, HANG.regrow) : 1);
        if (s < 0.05) continue;
        const ground = caveFloor(level, i.x, i.z), k = Math.max(0, i.fall - 0.2) / HANG.fall;
        put(i.x, lerp(top, ground + s, Math.min(1, k * k)), i.z, s, i.fall > 0 && k === 0 ? Math.sin(i.fall * 90) * 0.06 : 0);
      }
      for (const f of sim.falling) {
        const s = 2.6, k = clamp(f.t / WHALE.bombTime, 0, 1), top = roofAt(level, f.x, f.z) + 0.3;
        put(f.x, lerp(top, caveFloor(level, f.x, f.z) + s * 0.8, k ** 3), f.z, s * Math.min(1, k * 5), k < 0.4 ? Math.sin(f.t * 70) * 0.06 : 0);
      }
      done();
    },
    beacon: den.userData.beacon,
    setPixelScale: (h) => (snow.material.uniforms.uScale.value = h),
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      sky.position.copy(camera.position);
      // Stepping out of the dark into the day.
      const out = step(-focus.z, -level.exit - 16, -level.exit + 10);
      this.place = out > 0.5 ? 'out' : 'in';
      scene.fog.color.lerpColors(MURK, DAY, out);
      scene.fog.density = lerp(DENSITY, 0.006, out);
      hemi.intensity = 1.15 - out * 0.1;
      key.intensity = 2.1 + out * 0.2;
      key.position.copy(focus).add(o.set(-9, 20, 9));
      key.target.position.copy(focus);
      rim.position.copy(focus).add(o.set(9, 7, -18));
      rim.target.position.copy(focus);
      warm.position.copy(focus).add(o.set(-12, 4, -14));
      warm.target.position.copy(focus);
      gates.forEach((g) => g.update(dt));
    },
  };
}
