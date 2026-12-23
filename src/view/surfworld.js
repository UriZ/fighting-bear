// Big Wave: a wall of water as tall as a building, lit from behind so its upper face glows green-blue like glass,
// with streaks of foam running down it, spray feathering off its crest, and its lip curling over and crashing down
// behind him in an explosion of white water. Built from the sim's own wave (`snowHeight`), so what he rides is
// what you see.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { SURF, courseX, faceShape, rampLift, waveSize } from '../sim/slope.js';
import { buildWorld } from '../sim/world.js';
import { Gate, NOISE, Shards, bergGeometry, createDen, iceMaterial, syncBlocks } from './environment.js';
import { compact, shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { smoothstep, lerp, clamp } = THREE.MathUtils;
const FOG = new THREE.Color('#a9bfcc');
const DENSITY = 0.0042;
/** Low, and behind the wave: the light comes through its face. */
const SUN = V(0.62, 0.3, -0.72).normalize();
const SEA = 1.75;
const f = (n) => n.toFixed(4);

const SKY = /* glsl */ `
  const vec3 SUN = vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)});
  vec3 skyColor(vec3 d, float t, bool rich) {
    float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0);
    vec3 c = mix(vec3(0.78, 0.84, 0.86), vec3(0.42, 0.62, 0.82), smoothstep(0.0, 0.25, h));
    c = mix(c, vec3(0.16, 0.36, 0.66), smoothstep(0.2, 0.9, h));
    c += vec3(1.0, 0.86, 0.6) * pow(s, 8.0) * 0.5 + vec3(1.0, 0.95, 0.8) * pow(s, 120.0) * 0.8;
    if (rich) {
      // Towering clouds, bright on top.
      vec2 p = d.xz / (d.y + 0.1);
      float n = fbm(p * vec2(0.45, 0.8) + t * 0.004) * 0.7 + fbm(p * 1.9 - t * 0.003) * 0.3;
      float m = smoothstep(0.52, 0.75, n) * smoothstep(0.0, 0.08, h);
      c = mix(c, mix(vec3(0.62, 0.68, 0.76), vec3(1.05, 1.02, 0.97), smoothstep(0.6, 0.85, n) * (0.5 + 0.5 * s)), m * 0.8);
    }
    c += vec3(1.0, 0.95, 0.8) * smoothstep(0.9986, 0.9992, s) * 4.0;
    return c;
  }`;

/** The look of water, shared by the face and the lip. `vFace` is how far up the wave, 0 to 1; `vFoam` extra foam. */
const WATER = /* glsl */ `
  varying vec3 vW; varying vec3 vN; varying float vFace; varying float vFoam;
  uniform float uTime, uBreak; uniform vec3 uFog;
  ${NOISE} ${SKY}
  vec3 water(bool back) {
    vec3 V = normalize(cameraPosition - vW);
    float dist = length(cameraPosition - vW);
    // Ripples: fine chop, and long lines running up the face as the wave draws the water up it.
    vec2 p = vec2(vW.x * 0.45 + vW.y * 0.2, vW.z * 0.45);
    float e = 0.15 + dist * 0.003;
    float r0 = fbm(p + vec2(uTime * 0.22, uTime * 0.13)) + noise(vec2(vW.z * 1.7, vW.y * 0.9 - uTime * 1.6)) * 0.35;
    float rx = fbm(p + vec2(e, 0.0) + vec2(uTime * 0.22, uTime * 0.13)) + noise(vec2(vW.z * 1.7, (vW.y + e) * 0.9 - uTime * 1.6)) * 0.35;
    float rz = fbm(p + vec2(0.0, e) + vec2(uTime * 0.22, uTime * 0.13)) + noise(vec2((vW.z + e) * 1.7, vW.y * 0.9 - uTime * 1.6)) * 0.35;
    vec3 N = normalize(normalize(vN) + vec3(r0 - rx, 0.0, r0 - rz) * (1.4 / e) * 0.12 * exp(-dist * 0.006));
    if (back) N = -N;
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    float F = 0.03 + 0.97 * pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 5.0);
    float face = clamp(vFace, 0.0, 1.0);
    // Deep green-black low down, turquoise higher up, and glowing where it's thin and the sun is behind it.
    vec3 body = mix(vec3(0.005, 0.05, 0.07), vec3(0.02, 0.22, 0.26), smoothstep(0.0, 0.5, face));
    float through = pow(max(dot(-V, SUN), 0.0) * 0.6 + 0.4, 2.0);
    body += vec3(0.12, 0.72, 0.6) * pow(face, 2.2) * through * (0.55 + 0.45 * r0);
    // The top of the face, thin as glass with the sun behind it: an emerald glow.
    body += vec3(0.18, 0.95, 0.72) * smoothstep(0.62, 0.94, face) * through * 0.45;
    // Long lines of water being drawn up the face, darker and lighter, racing upward.
    float draw = noise(vec2(vW.z * 0.55 + r0 * 0.6, vW.y * 0.07 - uTime * 0.9));
    body *= 0.82 + 0.36 * smoothstep(0.3, 0.8, draw) * smoothstep(0.1, 0.35, face) * (1.0 - smoothstep(0.7, 1.0, face));
    if (back) body *= 0.45;
    vec3 c = mix(body, skyColor(R, uTime, false), F * 0.8);
    // Foam: lacing streaked down the face, a band along the crest, churn in the trough, and white water behind the break.
    float lace = smoothstep(0.6, 0.78, fbm(vec2(vW.z * 0.12, vW.y * 0.32 + uTime * 0.25) + r0 * 0.4)) * smoothstep(0.08, 0.3, face) * 0.55;
    float crest = smoothstep(0.86, 0.98, face + noise(vW.xz * 0.8 + uTime) * 0.08) * 0.85;
    float trough = smoothstep(0.06, 0.0, face) * smoothstep(0.45, 0.7, fbm(vW.xz * 0.3 + uTime * 0.05)) * 0.6;
    float broken = smoothstep(uBreak - 6.0, uBreak + 6.0, vW.z) * (0.75 + 0.25 * noise(vW.xz * 0.6 + uTime * 0.8));
    float foam = clamp(lace + crest + trough + broken + vFoam, 0.0, 1.0);
    // Foam is bubbles: pocked with holes where it's thin, and solid only where it's thick.
    float bub = noise(vW.xz * 3.1 + vec2(vW.y * 2.0, uTime * 0.6)) * 0.6 + noise(vW.xz * 7.3 - uTime * 0.4) * 0.4;
    foam *= mix(0.6, 1.0, smoothstep(0.25, 0.6, bub + foam * 0.5));
    c = mix(c, vec3(0.93, 0.97, 0.98) * (back ? 0.6 : 1.0), foam);
    float glint = max(dot(R, SUN), 0.0);
    c += (pow(glint, 280.0) * 2.4 + pow(glint, 28.0) * 0.18) * vec3(1.0, 0.92, 0.75) * (1.0 - foam);
    // Glitter: sun caught on tiny facets of the chop.
    float spark = smoothstep(0.9, 0.98, noise(vW.xz * 13.0 + vec2(uTime * 1.7, -uTime * 1.3)));
    c += spark * pow(glint, 14.0) * 1.2 * vec3(1.0, 0.95, 0.82) * (1.0 - foam) * exp(-dist * 0.03);
    return mix(c, uFog, 1.0 - exp(-pow(dist * ${f(DENSITY)}, 2.0)));
  }`;
const waterMaterial = (uniforms) =>
  new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aFace; attribute float aFoam;
      varying vec3 vW; varying vec3 vN; varying float vFace; varying float vFoam;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vFace = aFace; vFoam = aFoam;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${WATER} void main() { gl_FragColor = vec4(water(!gl_FrontFacing), 1.0); }`,
  });

function createDome() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime; ${NOISE} ${SKY} void main() { gl_FragColor = vec4(skyColor(normalize(vD), uTime, true), 1.0); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 32), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

/** The water's height: the sea, the wave on it, and the boils. Unlike the sim's, it stays down when the beach rises. */
export function waterHeight(level, x, z) {
  const u = x - courseX(level, z), k = faceShape(u);
  return SEA + waveSize(level, z) * k + 0.25 * Math.sin(z * 0.3 + u * 0.05) * k + rampLift(level, x, z);
}

/** Columns across the face: fine over the course and up to the crest, coarse out to the sides. */
const ACROSS = (() => {
  const xs = [];
  for (let u = -150; u < -40; u += 10) xs.push(u);
  for (let u = -40; u < 75; u += 1.1) xs.push(u);
  for (let u = 75; u <= 200; u += 9) xs.push(u);
  return xs;
})();
const ALONG = (() => {
  const zs = [];
  for (let d = 60; d > 0; d -= 3) zs.push(d);
  for (let d = 0; d > -90; d -= 1.2) zs.push(d);
  for (let d = -90; d > -460; d -= 5) zs.push(d);
  return zs;
})();

/** The wave: a sheet that moves with the camera and is shaped afresh as it goes. */
class Face {
  constructor(level, uniforms) {
    this.level = level;
    const W = ACROSS.length, Hn = ALONG.length, idx = [];
    for (let i = 0; i < Hn - 1; i++)
      for (let j = 0; j < W - 1; j++) {
        const a = i * W + j;
        idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(W * Hn * 3), 3));
    geo.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(W * Hn), 1));
    geo.setAttribute('aFoam', new THREE.Float32BufferAttribute(new Float32Array(W * Hn), 1));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, waterMaterial(uniforms));
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.at = null;
  }
  /** Shape it round `z`, a whole step at a time so it doesn't shimmer as it slides. */
  place(z) {
    const z0 = Math.round(z / 1.2) * 1.2;
    if (this.at === z0) return;
    this.at = z0;
    const L = this.level, g = this.mesh.geometry, pos = g.attributes.position.array, face = g.attributes.aFace.array, foam = g.attributes.aFoam.array;
    let i = 0;
    for (const d of ALONG) {
      const wz = z0 + d, mid = courseX(L, wz), size = waveSize(L, wz);
      for (const u of ACROSS) {
        const x = mid + u, y = waterHeight(L, x, wz);
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = wz;
        face[i] = (y - SEA) / SURF.height;
        // A little white water churning on the crest of each boil.
        const top = rampLift(L, x, wz) / 2.6;
        foam[i] = clamp(top ** 4 * 0.45, 0, 0.45) * (size > 1 ? 1 : 0);
        i++;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.aFace.needsUpdate = g.attributes.aFoam.needsUpdate = true;
    g.computeVertexNormals();
  }
}

/** How far the lip has thrown, `d` ahead of where the wave is breaking: 1 crashing down at the break, 0 far ahead. */
export const throwAt = (d) => clamp(1 - d / 95, 0, 1) ** 1.25;
const LIP_ROWS = 70, LIP_COLS = 22;
/** The lip: pitching out from the crest and over the face, further and further, until it lands at the break. */
export class Lip {
  constructor(level, uniforms) {
    this.level = level;
    const idx = [];
    for (let i = 0; i < LIP_ROWS - 1; i++)
      for (let j = 0; j < LIP_COLS - 1; j++) {
        const a = i * LIP_COLS + j;
        idx.push(a, a + 1, a + LIP_COLS, a + 1, a + LIP_COLS + 1, a + LIP_COLS);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(LIP_ROWS * LIP_COLS * 3), 3));
    geo.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(LIP_ROWS * LIP_COLS), 1));
    geo.setAttribute('aFoam', new THREE.Float32BufferAttribute(new Float32Array(LIP_ROWS * LIP_COLS), 1));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, waterMaterial(uniforms));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.visible = false;
  }
  /** A point on the lip's curve, `t` from the crest (0) to its tip (1), thrown `k`, on a wave `size` tall. */
  static curve(k, t, size, out) {
    const s = size / SURF.height;
    const x0 = SURF.crest, y0 = size;
    const x1 = SURF.crest - (12 + 24 * k) * s, y1 = size + (3 + 5 * k) * s;
    const x2 = lerp(SURF.crest, -24 * s, k), y2 = size * (1 - k) ** 1.1;
    const a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t;
    return out.set(a * x0 + b * x1 + c * x2, a * y0 + b * y1 + c * y2);
  }
  place(breakZ) {
    const L = this.level, g = this.mesh.geometry, pos = g.attributes.position.array, face = g.attributes.aFace.array, foam = g.attributes.aFoam.array;
    const q = new THREE.Vector2();
    let i = 0;
    for (let r = 0; r < LIP_ROWS; r++) {
      // Rows bunch up near the break, where it changes fastest.
      const d = (r / (LIP_ROWS - 1)) ** 1.6 * 110 - 4, z = breakZ - d, k = throwAt(Math.max(0, d)), size = waveSize(L, z), mid = courseX(L, z);
      for (let j = 0; j < LIP_COLS; j++) {
        const t = j / (LIP_COLS - 1);
        Lip.curve(k, t, size, q);
        pos[i * 3] = mid + q.x;
        pos[i * 3 + 1] = SEA + q.y + (t > 0.9 ? Math.sin(z * 1.3 + j) * 0.3 * k : 0);
        pos[i * 3 + 2] = z;
        // Thin and glowing out along the lip; white at its tip, and all white where it's crashing.
        face[i] = 1 - t * 0.25;
        foam[i] = smoothstep(0.75, 1, t) * (0.4 + k * 0.6) + smoothstep(0.85, 1, k) * 0.7 + (d < 0 ? 1 : 0);
        i++;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.aFace.needsUpdate = g.attributes.aFoam.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.mesh.visible = true;
  }
}

/** The white line his board cuts in the face: laid down under him, spreading and breaking up as it fades. */
export const TRAIL = 120, TRAIL_LIFE = 3.2;
export class Trail {
  constructor(level) {
    this.level = level;
    this.pts = [];
    this.gap = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
    geo.setAttribute('aAge', new THREE.Float32BufferAttribute(new Float32Array(TRAIL * 2), 1));
    geo.setAttribute('aSide', new THREE.Float32BufferAttribute(new Float32Array(TRAIL * 2), 1));
    const idx = [];
    for (let i = 0; i < TRAIL - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false,
      uniforms: { ...shared, uFog: { value: FOG } },
      vertexShader: /* glsl */ `
        attribute float aAge; attribute float aSide; varying float vAge; varying float vSide; varying vec3 vW;
        void main() { vAge = aAge; vSide = aSide; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying float vAge; varying float vSide; varying vec3 vW; uniform float uTime; uniform vec3 uFog;
        ${NOISE}
        void main() {
          float k = clamp(vAge / ${f(TRAIL_LIFE)}, 0.0, 1.0);
          // Dense white at the board; lacy, with holes opening up, as it spreads.
          float lace = noise(vW.xz * 2.4 + vec2(0.0, uTime * 0.3)) * 0.55 + noise(vW.xz * 6.5 - uTime * 0.2) * 0.45;
          // A bright seam down the middle where the rail cut, and froth either side of it.
          float seam = (1.0 - smoothstep(0.0, 0.22 + k * 0.3, abs(vSide))) * (1.0 - k) * 0.6;
          float edge = 1.0 - smoothstep(0.45, 1.0, abs(vSide));
          float a = max(seam, edge * pow(max(1.0 - k, 0.0), 1.3) * smoothstep(0.42 + k * 0.2, 0.62 + k * 0.2, lace + (1.0 - k) * 0.12));
          if (a < 0.01) discard;
          float dist = length(cameraPosition - vW);
          vec3 c = mix(vec3(0.95, 0.99, 1.0), uFog, 1.0 - exp(-pow(dist * ${f(DENSITY)}, 2.0)));
          gl_FragColor = vec4(c, a * 0.9);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  update(p, dt) {
    for (const q of this.pts) q.age += dt;
    while (this.pts.length && this.pts[0].age > TRAIL_LIFE) this.pts.shift();
    this.gap -= dt;
    // Only a real jump cuts the line, not a hop off the chop.
    const on = p.riding && !p.flying && (p.grounded || (p.airT ?? 0) < 0.2);
    if (on && this.gap <= 0) {
      this.gap = 1 / 40;
      const v = Math.hypot(p.vx, p.vz) || 1;
      this.pts.push({ x: p.x, z: p.z, sx: -p.vz / v, sz: p.vx / v, age: 0 });
      if (this.pts.length > TRAIL) this.pts.shift();
    }
    // A cut where he left the water: start a fresh line when he lands.
    if (!on && this.pts.length) this.pts.at(-1).end = true;
    const g = this.mesh.geometry, pos = g.attributes.position.array, age = g.attributes.aAge.array, side = g.attributes.aSide.array;
    const n = this.pts.length;
    for (let i = 0; i < TRAIL; i++) {
      const q = this.pts[Math.min(i, n - 1)];
      for (const s of [0, 1]) {
        const o = i * 2 + s;
        if (!q || i >= n) { pos[o * 3] = pos[o * 3 + 1] = pos[o * 3 + 2] = 0; age[o] = 99; continue; }
        const w = (0.35 + q.age * 0.9) * (s ? 1 : -1), x = q.x + q.sx * w, z = q.z + q.sz * w;
        pos[o * 3] = x;
        pos[o * 3 + 1] = waterHeight(this.level, x, z) + 0.06;
        pos[o * 3 + 2] = z;
        age[o] = q.end && i < n - 1 ? 99 : q.age;
        side[o] = s ? 1 : -1;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.aAge.needsUpdate = g.attributes.aSide.needsUpdate = true;
  }
}

/** Sand from the water's edge to the den, and a headland with a lighthouse on it. */
function createBeach(level) {
  const g = new THREE.Group();
  const z0 = level.surf.to + 20, z1 = level.home.z - 220;
  const geo = new THREE.PlaneGeometry(420, z0 - z1, 84, 90).rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = [], wet = new THREE.Color('#a8936c'), dry = new THREE.Color('#e3cf9f'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) + (z0 + z1) / 2;
    const ground = z > level.surf.to + 6 ? SEA - 1.2 - (z - level.surf.to) * 0.08 : profile(level, z);
    p.setXYZ(i, x, ground + Math.sin(x * 0.21 + z * 0.13) * 0.08 + Math.max(0, Math.abs(x) - 60) * 0.06, z);
    c.copy(wet).lerp(dry, smoothstep(level.surf.to + 2, level.surf.to - 40, z));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const sand = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  sand.receiveShadow = true;
  g.add(sand);
  // The headland: dark cliffs, green on top, and a red-roofed lighthouse looking out at the wave.
  const rng = createRng(17), rock = new THREE.MeshStandardMaterial({ color: '#5b5048', roughness: 0.9, flatShading: true });
  const cliffs = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const h = 18 + rng() * 26, m = new THREE.Mesh(bergGeometry(rng, 16 + rng() * 14, h, 14 + rng() * 12, 0.55), rock);
    m.position.set(70 + rng() * 40, -2, level.surf.to + 60 - i * 16 + rng() * 6);
    m.rotation.y = rng() * 6;
    cliffs.add(m);
  }
  const grass = new THREE.Mesh(new THREE.BoxGeometry(46, 3, 240), new THREE.MeshStandardMaterial({ color: '#5f7d3c', roughness: 1 }));
  grass.position.set(92, 34, level.surf.to - 60);
  cliffs.add(grass);
  g.add(compact(cliffs));
  const tower = new THREE.Group();
  tower.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.1, 12, 18), new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.6 })));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.6, 18), new THREE.MeshStandardMaterial({ color: '#c0352b', roughness: 0.5 }));
  roof.position.y = 8.2;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.6, 14), new THREE.MeshBasicMaterial({ color: '#ffe9a8' }));
  lamp.position.y = 6.4;
  tower.add(roof, lamp);
  tower.position.set(80, 41.5, level.surf.to - 10);
  g.add(tower);
  return g;
}
const profile = (level, z) => {
  const pts = level.profile;
  let i = 0;
  while (i < pts.length - 2 && z < pts[i + 1][0]) i++;
  const [z0, h0] = pts[i], [z1, h1] = pts[i + 1];
  return lerp(h0, h1, smoothstep(z, z0, z1));
};

export function createSurf(scene, source) {
  const level = buildWorld(source);
  const root = new THREE.Group();
  scene.add(root);
  const uniforms = { ...shared, uBreak: { value: 1e4 }, uFog: { value: FOG } };
  const dome = createDome(), face = new Face(level, uniforms), lip = new Lip(level, uniforms), shards = new Shards(), trail = new Trail(level);
  const look = { flat: true, snowLine: 0.4 }, ice = iceMaterial(look), rng = createRng(29);
  root.add(dome, face.mesh, lip.mesh, trail.mesh, shards.mesh, createBeach(level));
  // The ice floe he starts on, rocking on the swell before the wave comes.
  const floe = new THREE.Mesh(bergGeometry(rng, 18, 1.4, 26, 0.92), ice);
  floe.position.set(0, SEA - 1.3, 2);
  floe.receiveShadow = true;
  root.add(floe);

  // Lumps of sea ice riding the face.
  const blocks = new Map();
  for (const o of level.obstacles) {
    const m = new THREE.Mesh(bergGeometry(rng, o.r * 2.2, o.r * 1.6, o.r * 2, 0.6), ice);
    m.castShadow = true;
    root.add(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp });
  }
  const den = createDen(level.home, profile(level, level.home.z));
  root.add(den);

  root.add(new THREE.HemisphereLight('#cfe4f2', '#2c5560', 1.2));
  const sun = new THREE.DirectionalLight('#fff0d6', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 120 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  const fill = new THREE.DirectionalLight('#9fd8e8', 1.1);
  root.add(sun, sun.target, fill, fill.target);

  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, level.halfWidth, 120 + i));
  gates.forEach((g) => {
    g.group.position.y = profile(level, g.z) - 0.6;
    root.add(g.group);
  });
  const o = V();
  let clock = 0;
  return {
    root, gates, shards, ice, blocks, fog: DENSITY, fogColor: FOG, surf: true,
    warmIce: () => new THREE.Mesh(blocks.values().next().value.mesh.geometry, iceMaterial(look)),
    syncIce(world, dt) {
      clock += dt;
      syncBlocks(world, blocks, ice, dt, look);
      // Bobbing on the face, tipped with it.
      for (const b of blocks.values()) {
        if (!b.mesh.visible) continue;
        b.mesh.position.y = waterHeight(level, b.x, b.z) - 0.5 + Math.sin(clock * 1.3 + b.z) * 0.15;
        b.mesh.rotation.z = -faceShape(b.x - courseX(level, b.z)) * 0.6;
      }
      floe.position.y = SEA - 1.3 + Math.sin(clock * 0.8) * 0.06;
      shards.update(dt, world);
    },
    /** Where it's breaking, from the sim's avalanche, which is what the break is. */
    syncSim(sim, dt = 1 / 60) {
      const a = sim.avalanche;
      trail.update(sim.player, dt);
      uniforms.uBreak.value = a ? a.z : 1e4;
      if (a && waveSize(level, a.z) > 2) lip.place(a.z);
      else lip.mesh.visible = false;
    },
    beacon: den.userData.beacon,
    setPixelScale() {},
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      dome.position.copy(camera.position);
      face.place(camera.position.z);
      sun.position.copy(focus).add(o.copy(SUN).multiplyScalar(60));
      sun.target.position.copy(focus);
      fill.position.copy(focus).add(o.set(-20, 12, 16));
      fill.target.position.copy(focus);
      gates.forEach((g) => g.update(dt));
    },
  };
}
