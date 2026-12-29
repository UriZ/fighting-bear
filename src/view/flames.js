// What comes out of a jet: the flame itself, the trail it draws across the sky, and the dragons' frost, which is the
// same thing cold.
import * as THREE from 'three';
import { shared } from './materials.js';

const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V();

/**
 * A plume along a line, always turned to the camera: a hot core with shock diamonds in it, a body that flickers, and a
 * torn edge. `cold` makes it a breath of frost: wide at the far end, streaked with ice, no diamonds.
 */
export class Plume {
  constructor({ core = '#ffffff', body = '#5aa8ff', edge = '#ff7a2a', cold = false } = {}) {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
    geo.translate(0, 0.5, 0);
    const c = (v) => ({ value: new THREE.Color(v) });
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...shared, uCore: c(core), uBody: c(body), uEdge: c(edge), uPower: { value: 1 }, uLen: { value: 1 }, uSeed: { value: Math.random() * 9 }, uWide: { value: 1 } },
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform sampler2D uNoise; uniform float uTime, uPower, uLen, uSeed, uWide; uniform vec3 uCore, uBody, uEdge;
        float n(vec2 p) { return texture2D(uNoise, p / 256.0).r; }
        void main() {
          float x = vU.x * 2.0 - 1.0, y = vU.y, p = min(uPower, 1.6);
          ${cold ? `
          // Frost: opens out like a cone, ragged and streaming.
          float flow = uTime * 46.0;
          float half_ = mix(0.1, 0.92, pow(max(y, 0.0), 0.55));
          float a = abs(x) / half_;
          float s = n(vec2(x * 7.0 / half_ + uSeed * 31.0, y * uLen * 0.55 - flow * 0.55)) * 0.6 + n(vec2(x * 19.0 + uSeed * 7.0, y * uLen * 1.3 - flow)) * 0.4;
          float body = smoothstep(1.0, 0.25, a + (s - 0.5) * 0.75);
          float core = smoothstep(0.55, 0.05, a + (s - 0.5) * 0.35) * smoothstep(1.0, 0.1, y);
          float ice = smoothstep(0.7, 0.86, n(vec2(x * 38.0 / half_ + 50.0, y * uLen * 2.1 - flow * 1.4))) * body;
          float ends = smoothstep(0.0, 0.02, y) * smoothstep(1.0, 0.72, y);
          vec3 c = uCore * (core * 1.1 + ice * 0.9) + uBody * body * (0.35 + 0.6 * s) + uEdge * smoothstep(0.35, 1.0, a) * body * 0.5;
          gl_FragColor = vec4(c * p * ends, clamp(body * (0.35 + 0.4 * s) + core * 0.3, 0.0, 0.85) * min(p, 1.0) * ends);` : `
          float flow = uTime * 26.0;
          // It necks in just past the nozzle, swells, and tapers away to nothing.
          float half_ = (0.3 + 0.16 * sin(min(y * 9.0, 3.1416))) * (1.0 - y * y * 0.8) * (1.0 - smoothstep(0.62, 1.0, y) * 0.75);
          float lick = (n(vec2(x * 3.0 + uSeed * 20.0, y * 6.0 - flow)) - 0.5) * 0.7 + (n(vec2(x * 7.0, y * 17.0 - flow * 1.7 + uSeed)) - 0.5) * 0.4;
          float a = abs(x + lick * 0.16 * y) / max(half_, 0.001);
          a += lick * (0.15 + 0.75 * y);
          float body = smoothstep(1.0, 0.35, a) * smoothstep(1.0, 0.45, y + lick * 0.25);
          float core = smoothstep(0.62, 0.08, a) * smoothstep(0.75, 0.05, y);
          // Shock diamonds, closer together and fainter down the flame.
          float run = pow(max(y, 0.0), 0.86) * 9.5 - 0.35, gem = pow(max(0.5 + 0.5 * cos(run * 6.2832), 0.0), 3.0) * smoothstep(0.68, 0.04, y);
          float diamond = gem * smoothstep(0.75 * (0.4 + 0.6 * gem), 0.0, a) * smoothstep(0.35, 0.8, p);
          float halo = pow(max(1.0 - abs(x), 0.0), 2.4) * smoothstep(1.0, 0.0, y) * 0.3;
          vec3 c = mix(uBody, uEdge, smoothstep(0.3, 1.05, a + y * 0.55)) * body * 1.5 + uCore * (core * 1.5 + diamond * 2.4) + uBody * halo;
          float cover = clamp(body * 0.45 + core * 0.45 + diamond * 0.3, 0.0, 0.9);
          float start = smoothstep(0.0, 0.015, y);
          gl_FragColor = vec4(c * p * start, cover * min(p, 1.0) * start);`}
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 60;
    this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
  }
  /** From `at`, along the unit vector `dir`. */
  set(at, dir, len, width, power, camera) {
    this.mesh.visible = power > 0.02 && len > 0.02;
    if (!this.mesh.visible) return;
    const view = _a.copy(camera.position).sub(at), n = _b.copy(view).cross(dir);
    // Seen end-on there is no telling which way is across: any will do.
    if (n.lengthSq() < 1e-6) n.set(1, 0, 0).cross(dir);
    n.normalize();
    this.mesh.matrix.makeBasis(_c.copy(n).multiplyScalar(-width), _d.copy(dir).multiplyScalar(len), _e.copy(n).cross(dir)).setPosition(at);
    this.mesh.matrixWorldNeedsUpdate = true;
    const u = this.mat.uniforms;
    u.uPower.value = power;
    u.uLen.value = len;
  }
  hide() {
    this.mesh.visible = false;
  }
}

/** The flare you see looking into a jet: a soft star round the nozzle, always facing the camera. */
export class Flare {
  constructor(color = '#8fd0ff') {
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: 1 }, uTurn: { value: Math.random() * 6 } },
      vertexShader: 'varying vec2 vP; uniform float uK; void main() { vP = position.xy * 2.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.z += 0.25; float s = length(modelMatrix[0].xyz); gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0.0, 0.0)); }',
      fragmentShader: `varying vec2 vP; uniform vec3 uColor; uniform float uK, uTurn;
        void main() {
          float d = length(vP), a = atan(vP.y, vP.x) + uTurn, soft = max(1.0 - d, 0.0);
          float rays = pow(max(abs(cos(a * 3.0)), 0.0), 14.0) * pow(soft, 3.0) * 0.5;
          vec3 c = uColor * (pow(soft, 3.0) * 0.55 + rays) + vec3(1.0) * pow(soft, 14.0) * 1.6;
          gl_FragColor = vec4(c * uK, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 61;
    this.mesh.visible = false;
  }
  set(at, size, k) {
    this.mesh.visible = k > 0.02;
    this.mesh.position.copy(at);
    this.mesh.scale.setScalar(size);
    this.mat.uniforms.uK.value = k;
  }
}

/** Trails: ribbons of vapour hanging where each jet has been. All of them are one mesh. */
export class Ribbons {
  constructor(count, { points = 54, life = 0.85, color = '#dbe9ff', hot = '#ffb27a' } = {}) {
    Object.assign(this, { count, N: points, life });
    this.lines = Array.from({ length: count }, () => []);
    const n = count * points * 2;
    this.pos = new Float32Array(n * 3);
    this.data = new Float32Array(n * 3); // across, age, strength
    const idx = [];
    for (let c = 0; c < count; c++)
      for (let i = 0; i < points - 1; i++) {
        const a = (c * points + i) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aD', new THREE.BufferAttribute(this.data, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uHot: { value: new THREE.Color(hot) } },
      vertexShader: 'attribute vec3 aD; varying vec3 vD; varying vec3 vW; void main() { vD = aD; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD, vW; uniform sampler2D uNoise; uniform vec3 uColor, uHot;
        void main() {
          float a = max(1.0 - abs(vD.x), 0.0), age = vD.y;
          float n = texture2D(uNoise, vec2(vW.x + vW.y, vW.z) * 0.012).r * 0.6 + texture2D(uNoise, vec2(vW.x - vW.y, vW.z) * 0.031).r * 0.4;
          float k = a * a * vD.z * smoothstep(1.0, 0.25, age) * smoothstep(age * 0.55, age * 0.55 + 0.4, n + 0.22);
          vec3 c = mix(uHot * 1.5, uColor, smoothstep(0.0, 0.16, age));
          gl_FragColor = vec4(c * k * 0.62, k * 0.42);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 54;
  }
  clear() {
    this.lines = this.lines.map(() => []);
  }
  /** `heads` are where the jets are now, with how strong a trail each leaves; `drift` carries the vapour. */
  update(dt, heads, camera, width = 0.2) {
    const { N, pos, data } = this;
    for (let c = 0; c < this.count; c++) {
      const line = this.lines[c], h = heads?.[c];
      for (const p of line) p.t += dt;
      while (line.length && line.at(-1).t > this.life) line.pop();
      if (h && dt > 0) line.unshift({ x: h.x, y: h.y, z: h.z, t: 0, k: h.k });
      if (line.length > N) line.length = N;
      for (let i = 0; i < N; i++) {
        const o = (c * N + i) * 6, p = line[Math.min(i, line.length - 1)];
        if (!p) {
          pos.fill(0, o, o + 6);
          data.fill(0, o, o + 6);
          continue;
        }
        const q = line[Math.min(i + 1, line.length - 1)], r = line[Math.max(0, Math.min(i, line.length - 1) - 1)];
        _a.set(r.x - q.x, r.y - q.y, r.z - q.z);
        _b.copy(camera.position).sub(p).cross(_a);
        const l = _b.length(), w = l > 1e-6 ? (width * (0.35 + 1.9 * Math.sqrt(p.t / this.life))) / l : 0, k = i < line.length - 1 && i < N - 1 ? p.k : 0;
        pos[o] = p.x - _b.x * w; pos[o + 1] = p.y - _b.y * w; pos[o + 2] = p.z - _b.z * w;
        pos[o + 3] = p.x + _b.x * w; pos[o + 4] = p.y + _b.y * w; pos[o + 5] = p.z + _b.z * w;
        data[o] = -1; data[o + 1] = p.t / this.life; data[o + 2] = k;
        data[o + 3] = 1; data[o + 4] = p.t / this.life; data[o + 5] = k;
      }
    }
    const g = this.mesh.geometry.attributes;
    g.position.needsUpdate = g.aD.needsUpdate = true;
  }
}
