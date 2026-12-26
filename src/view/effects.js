import * as THREE from 'three';
import { shared } from './materials.js';
import { bezier } from './rig.js';

const V = () => new THREE.Vector3();

/** Camera-facing energy beam with a white-hot core, soft halo and crawling lightning. */
export class Beam {
  constructor(color, width) {
    this.width = width;
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
    geo.translate(0, 0.5, 0);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, fog: false,
      uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uLen: { value: 1 }, uPower: { value: 1 }, uSeed: { value: Math.random() * 9 } },
      vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vU; uniform float uTime, uLen, uPower, uSeed; uniform vec3 uColor;
        float h(float n) { return fract(sin(n * 127.1) * 43758.5453); }
        float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
        void main() {
          float x = (vU.x - 0.5) * 2.0, y = vU.y * uLen;
          float a = abs(x);
          float pulse = 0.85 + 0.3 * n1(y * 1.3 - uTime * 34.0);
          float core = smoothstep(0.1 * pulse, 0.03 * pulse, a);
          float inner = smoothstep(0.26, 0.08, a);
          float halo = pow(max(1.0 - a, 0.0), 3.2) * 0.55;
          float ph = floor(uTime * 22.0) * 3.1 + uSeed;
          float bolt = 0.0;
          for (int i = 0; i < 2; i++) {
            float f = float(i) * 17.0;
            float path = (n1(y * 1.4 + ph + f) - 0.5) * 1.1 + (n1(y * 5.0 + ph * 2.0 + f) - 0.5) * 0.35;
            bolt += smoothstep(0.035, 0.0, abs(x - path)) * step(0.42, n1(y * 0.5 + ph + f * 2.0));
          }
          float ends = smoothstep(0.0, 0.25, y) * smoothstep(0.0, 0.5, uLen - y);
          vec3 c = mix(uColor, vec3(1.0), 0.8) * core * 1.0 + uColor * (inner * 1.35 + halo * 0.75 * pulse + bolt * 1.5);
          // Partly covers what's behind it, so beams keep their colour over bright snow.
          float cover = clamp(inner * 0.95 + halo * 1.1 + bolt * 0.6, 0.0, 0.95);
          gl_FragColor = vec4(c * uPower * ends, cover * min(uPower, 1.0) * ends);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 60;
    this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
  }
  set(from, to, camera, power = 1) {
    const d = _a.copy(to).sub(from);
    const len = d.length();
    this.mesh.visible = power > 0.01 && len > 0.05;
    if (!this.mesh.visible) return;
    d.divideScalar(len);
    const w = this.width * (0.6 + 0.4 * power);
    const n = _b.copy(camera.position).sub(from).cross(d).normalize();
    const z = _c.copy(n).cross(d);
    this.mesh.matrix.makeBasis(n.clone().multiplyScalar(-w), d.clone().multiplyScalar(len), z).setPosition(from);
    this.mesh.matrixWorldNeedsUpdate = true;
    this.mat.uniforms.uLen.value = len;
    this.mat.uniforms.uPower.value = power;
  }
  hide() {
    this.mesh.visible = false;
  }
}
const _a = V(), _b = V(), _c = V(), _d = V();

/** Pooled point particles. */
export class Particles {
  /** `bubbles` draws them as clear spheres with a bright rim. */
  constructor(max, { additive, bubbles = false }) {
    this.max = max;
    this.list = [];
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.seed = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(this.seed, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute vec4 aCol; attribute float aSize; attribute float aSeed; uniform float uScale; varying vec4 vC; varying float vSeed;
        void main() { vC = aCol; vSeed = aSeed; vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; ${additive ? '' : 'vC.a *= aSeed < 0.0 ? smoothstep(0.5, 2.2, -mv.z) : smoothstep(1.5, 6.5, -mv.z);'} gl_PointSize = min(aSize * uScale / max(-mv.z, 0.5), 260.0); }`,
      fragmentShader: bubbles ? `varying vec4 vC; void main() { vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0;
        float a = smoothstep(1.0, 0.88, d) * (0.14 + 0.75 * smoothstep(0.6, 0.92, d)) + smoothstep(0.2, 0.06, length(c - vec2(-0.16, -0.17)));
        gl_FragColor = vec4(vC.rgb, min(a, 1.0) * vC.a); }` : `varying vec4 vC; varying float vSeed;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + vSeed * 7.3) * 43758.5453); }
        /** A torn handful of spray: fine drops, thickest in the middle, in a wisp of mist. */
        float spray() {
          vec2 c = gl_PointCoord - 0.5; float t = vSeed * 6.28; c = mat2(cos(t), -sin(t), sin(t), cos(t)) * c;
          float d = length(c * vec2(1.0, 1.5)) * 2.0, thick = max(1.0 - d, 0.0), a = thick * thick * 0.3;
          for (int k = 0; k < 2; k++) {
            vec2 q = c * (k == 0 ? 9.0 : 17.0) + 40.0 * float(k + 1), i = floor(q), o = vec2(rnd(i), rnd(i + 5.0)) * 0.5 + 0.25;
            a += smoothstep(0.24, 0.08, length(q - i - o)) * step(rnd(i + 11.0), thick * 1.3) * 0.75;
          }
          return min(a, 1.0);
        }
        float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(rnd(i), rnd(i + vec2(1.0, 0.0)), f.x), mix(rnd(i + vec2(0.0, 1.0)), rnd(i + vec2(1.0, 1.0)), f.x), f.y); }
        /** A wisp of breath or dust: a curl of cloud with holes in it, thinner as it fades. */
        float wisp() {
          vec2 c = gl_PointCoord - 0.5; float t = -vSeed * 6.28; c = mat2(cos(t), -sin(t), sin(t), cos(t)) * c;
          float d = length(c * vec2(1.0, 1.25)) * 2.0, n = soft(c * 5.0 + 20.0) * 0.6 + soft(c * 11.0 + 50.0) * 0.4;
          // Its edge is as torn as the rest of it, but always inside the sprite.
          float edge = smoothstep(1.0, 0.7, d);
          d += (soft(c * 3.5 + 70.0) - 0.35) * 0.9;
          return edge * smoothstep(1.0, 0.1, d) * smoothstep(0.22, 0.8, n + (1.0 - d) * 0.3);
        }
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = ${additive ? '' : 'vSeed > 0.0 ? spray() : vSeed < 0.0 ? wisp() : '}${additive ? 'pow(max(1.0 - d, 0.0), 1.6)' : 'smoothstep(1.0, 0.35, d)'}; gl_FragColor = vec4(vC.rgb, a * vC.a); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 62 : 55;
  }
  /** Spawn `n` particles; every option is optional. `wet` makes them torn spray, `wisp` curls of cloud, not soft puffs. */
  burst(p, n, { color = '#fff', power = 1, speed = 5, up = 2, spread = 0.2, size = 0.12, life = 0.6, gravity = 9, drag = 1, dir = null, cone = 1, grow = 0, alpha = 1, wet = false, wisp = false } = {}) {
    const c = _col.set(color).multiplyScalar(power);
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.3 + Math.random() * 0.9) * cone);
      if (dir) v.addScaledVector(dir, speed * (0.5 + Math.random()));
      v.y += up * Math.random();
      const l = life * (0.5 + Math.random() * 0.8);
      this.list.push({
        x: p.x + (Math.random() - 0.5) * spread * 2, y: p.y + (Math.random() - 0.5) * spread, z: p.z + (Math.random() - 0.5) * spread * 2,
        v, r: c.r, g: c.g, b: c.b, l, l0: l, s: size * (wet ? 3.2 : 1) * (0.5 + Math.random()), gravity, drag, grow, alpha, seed: wet ? 0.01 + Math.random() : wisp ? -0.01 - Math.random() : 0,
      });
    }
  }
  update(dt) {
    let n = 0;
    this.list = this.list.filter((p) => (p.l -= dt) > 0);
    for (const p of this.list) {
      p.v.y -= p.gravity * dt;
      p.v.multiplyScalar(Math.exp(-p.drag * dt));
      // Wisps are light enough for the wind to carry off.
      if (p.seed < 0 && this.wind) {
        p.v.x += this.wind.x * dt * 0.7;
        p.v.z += this.wind.z * dt * 0.7;
      }
      p.x += p.v.x * dt;
      p.y += p.v.y * dt;
      p.z += p.v.z * dt;
      const k = p.l / p.l0;
      this.pos.set([p.x, p.y, p.z], n * 3);
      this.col.set([p.r, p.g, p.b, p.alpha * Math.min(1, k * 1.6)], n * 4);
      this.size[n] = p.s * (p.grow ? 1 + (1 - k) * p.grow : 0.4 + 0.6 * k);
      this.seed[n] = p.seed;
      n++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const k of ['position', 'aCol', 'aSize', 'aSeed']) g.attributes[k].needsUpdate = true;
  }
}
const _col = new THREE.Color();

/** A jagged, branching bolt that jumps to a new path thirty times a second. */
export class Lightning {
  constructor(color, width = 0.5) {
    const N = (this.N = 18), S = (this.S = 4);
    this.width = width;
    this.pos = new Float32Array(N * S * 2 * 3);
    const uv = new Float32Array(N * S * 2 * 2), idx = [];
    for (let s = 0; s < S; s++)
      for (let i = 0; i < N; i++) {
        const v = (s * N + i) * 2;
        uv.set([-1, s, 1, s], v * 2);
        if (i) idx.push(v - 2, v - 1, v, v - 1, v + 1, v);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aU', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: 1 } },
      vertexShader: 'attribute vec2 aU; varying vec2 vU; void main() { vU = aU; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform vec3 uColor; uniform float uPower; void main() {
        float a = abs(vU.x), core = smoothstep(0.3, 0.1, a), halo = pow(max(1.0 - a, 0.0), 2.0), k = uPower * (vU.y < 0.5 ? 1.0 : 0.55);
        gl_FragColor = vec4((mix(uColor, vec3(1.0), 0.85) * core * 2.2 + uColor * halo * 1.3) * k, clamp((core + halo * 0.5) * k, 0.0, 1.0)); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 63;
    this.mesh.visible = false;
    this.next = 0;
  }
  set(from, to, camera, power, t) {
    this.mesh.visible = power > 0.02;
    if (!this.mesh.visible) return;
    this.mat.uniforms.uPower.value = power;
    if (t < this.next && this.next - t < 0.1) return;
    this.next = t + 0.033;
    const { N, S, pos } = this;
    const dir = _a.copy(to).sub(from), len = dir.length();
    dir.divideScalar(len || 1);
    const side = _b.copy(camera.position).sub(from).cross(dir).normalize(), up = _c.copy(dir).cross(side);
    for (let s = 0; s < S; s++) {
      const amp = (s ? 0.6 : 0.34) * Math.min(1.4, len * 0.12), reach = s > 1 ? 0.45 + Math.random() * 0.4 : 1;
      let x = 0, y = 0;
      for (let i = 0; i < N; i++) {
        const k = (i / (N - 1)) * reach, pin = s > 1 ? Math.min(1, k * 4) : Math.min(1, k * 5, (1 - k) * 5);
        x = x * 0.6 + (Math.random() - 0.5) * 2 * amp;
        y = y * 0.6 + (Math.random() - 0.5) * 2 * amp;
        const w = this.width * (s ? 0.4 : 1) * (1 - (s > 1 ? i / N : 0));
        const p = _d.copy(from).addScaledVector(dir, len * k).addScaledVector(side, x * pin).addScaledVector(up, y * pin);
        const o = (s * N + i) * 6;
        pos[o] = p.x - side.x * w; pos[o + 1] = p.y - side.y * w; pos[o + 2] = p.z - side.z * w;
        pos[o + 3] = p.x + side.x * w; pos[o + 4] = p.y + side.y * w; pos[o + 5] = p.z + side.z * w;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
  hide() {
    this.mesh.visible = false;
  }
}

/** Flat rings on the ice: slam warnings and shockwaves. */
export class Rings {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    // Finished rings are reused. Disposing them would also drop their compiled shader.
    this.free = { wave: [], mark: [] };
    this.geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  }
  add(x, y, z, r, life, color, kind = 'wave', power = 1) {
    const m = this.free[kind].pop() ?? this.make(kind);
    m.material.uniforms.uColor.value.set(color).multiplyScalar(power);
    m.material.uniforms.uK.value = 0;
    m.position.set(x, y, z);
    m.scale.setScalar(r);
    this.scene.add(m);
    this.list.push({ m, t: 0, life, kind });
  }
  make(kind) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { ...shared, uK: { value: 0 }, uColor: { value: new THREE.Color() } },
      vertexShader: `varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: kind === 'wave'
        ? `varying vec2 vP; uniform float uK; uniform vec3 uColor; void main() { float d = length(vP); float r = sqrt(uK); gl_FragColor = vec4(uColor * (smoothstep(0.16, 0.0, abs(d - r * 0.92)) * 2.0 + smoothstep(r, r * 0.4, d) * 0.15) * (1.0 - uK) * step(d, 1.0), 1.0); }`
        : `varying vec2 vP; uniform float uK, uTime; uniform vec3 uColor; void main() {
            float d = length(vP), a = atan(vP.y, vP.x);
            float rim = smoothstep(0.05, 0.0, abs(d - 0.95));
            float fill = step(d, uK * 0.95) * (0.22 + 0.3 * smoothstep(uK * 0.6, uK * 0.95, d));
            float ticks = step(0.5, fract(a * 3.82 + uTime * 0.4)) * smoothstep(0.04, 0.0, abs(d - 0.84));
            gl_FragColor = vec4(uColor * (rim * 1.6 + fill + ticks) * (0.75 + 0.35 * sin(uTime * (10.0 + uK * 20.0))), 1.0); }`,
    });
    const m = new THREE.Mesh(this.geo, mat);
    m.renderOrder = 20;
    return m;
  }
  clear() {
    for (const r of this.list) r.t = 1e9;
  }
  update(dt) {
    this.list = this.list.filter((r) => {
      r.t += dt;
      r.m.material.uniforms.uK.value = Math.min(1, r.t / r.life);
      if (r.t < r.life) return true;
      this.scene.remove(r.m);
      this.free[r.kind].push(r.m);
      return false;
    });
  }
}

/**
 * Claw slashes: four glowing streaks per paw, sweeping down and across in an X.
 * One static mesh in the bear's space, animated entirely in the shader.
 */
export class Slash {
  constructor(left, right) {
    const N = 28, S = 4;
    const path = [new THREE.Vector3(0.95, 3.75, -0.3), new THREE.Vector3(2.75, 3.35, 1.8), new THREE.Vector3(1.75, 0.95, 3.0), new THREE.Vector3(-2.1, 0.45, 2.0)];
    const pos = [], tan = [], data = [], col = [], index = [];
    const at = (k, x, spread, out) => {
      // Claws run side by side: offset across the stroke as seen from behind.
      bezier(path, Math.min(1, k + 0.01), _d).sub(bezier(path, Math.max(0, k - 0.01), out));
      bezier(path, k, out).addScaledVector(_d.set(-_d.y, _d.x, 0).normalize(), spread);
      out.x *= x;
      return out;
    };
    for (const [x, color] of [[1, new THREE.Color(left)], [-1, new THREE.Color(right)]])
      for (let i = 0; i < S; i++) {
        const spread = (i - 1.5) * 0.29;
        for (let j = 0; j <= N; j++) {
          at(Math.min(1, j / N + 0.01), x, spread, _a);
          at(Math.max(0, j / N - 0.01), x, spread, _b);
          _a.sub(_b).normalize();
          at(j / N, x, spread, _c);
          for (const side of [-1, 1]) {
            pos.push(_c.x, _c.y, _c.z);
            tan.push(_a.x, _a.y, _a.z);
            data.push(j / N, side, i);
            col.push(color.r, color.g, color.b);
          }
          const v = pos.length / 3 - 2;
          if (j < N) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3));
    g.setAttribute('aData', new THREE.Float32BufferAttribute(data, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uHead: { value: 0 }, uFade: { value: 0 } },
      vertexShader: `attribute vec3 aTan, aData, aCol; varying vec3 vD, vC;
        void main() {
          vD = aData; vC = aCol;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vec3 side = normalize(cross(normalize(mat3(modelViewMatrix) * aTan), normalize(p.xyz)));
          float w = 0.19 * pow(sin(3.1416 * clamp(aData.x * 0.94 + 0.03, 0.0, 1.0)), 0.7) * (aData.z == 0.0 || aData.z == 3.0 ? 0.75 : 1.0);
          p.xyz += side * aData.y * w;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `varying vec3 vD, vC; uniform float uHead, uFade;
        void main() {
          float head = uHead - abs(vD.z - 1.5) * 0.05;
          float on = smoothstep(head, head - 0.06, vD.x);
          float tail = smoothstep(uFade - 0.1, uFade + 0.75, vD.x);
          float a = abs(vD.y);
          float core = smoothstep(0.36, 0.08, a) * tail, halo = pow(max(1.0 - a, 0.0), 1.3); // edges can overshoot 1, and pow of a negative is NaN
          float k = on * min(1.0, tail * 1.6);
          gl_FragColor = vec4((mix(vC, vec3(1.0), 0.7) * core * 1.5 + vC * halo * 1.9) * k, min(1.0, halo * 1.5) * k * 0.9);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 61;
    this.mesh.visible = false;
  }
  /** @param t seconds into the attack, negative when idle */
  update(t) {
    this.mesh.visible = t > 0.07 && t < 0.5;
    this.mat.uniforms.uHead.value = THREE.MathUtils.smoothstep(t, 0.06, 0.19) * 1.2;
    this.mat.uniforms.uFade.value = THREE.MathUtils.clamp((t - 0.17) / 0.3, 0, 1) * 1.1;
  }
}
