// What's in the air: snow crystals, the red dust of Mars, ash, sea spray, glitter in the sun. All of it rides
// on one wind that gusts and drops, so that everything loose in a place moves together.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { surfaceAt } from '../sim/world.js';
import { shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const BOX = V(26, 14, 26);
const SHAPE = { crystal: 0, ash: 1, grain: 2, drop: 3, glint: 4 };

/**
 * What each world has in its air.
 * `wind` m/s at rest, `gust` how much more in a gust, `fall` m/s, `n` how full (0..1), `size` metres,
 * `veil` sheets of it blowing along the ground: colour, strength, and how high they stand.
 */
export const AIRS = {
  arctic: { shape: 'crystal', color: '#eef7ff', wind: [1.6, 0.5], gust: 1.2, fall: 0.85, n: 0.5, size: 0.085, veil: { color: '#dcecf8', k: 0.2, h: 1.5 } },
  slope: { shape: 'crystal', color: '#f4faff', wind: [1.2, 2.2], gust: 1.5, fall: 0.8, n: 0.6, size: 0.085, veil: { color: '#eaf4fc', k: 0.24, h: 1.7 } },
  forest: { shape: 'crystal', color: '#fff6e6', wind: [0.35, 0.2], gust: 0.5, fall: 0.5, n: 0.5, size: 0.09, glint: 0.4, veil: { color: '#ffeed6', k: 0.13, h: 1.6 } },
  cave: { shape: 'glint', color: '#ffe9bd', wind: [0.12, 0.1], gust: 0.15, fall: 0.07, n: 0.25, size: 0.03, veil: { color: '#bfe0ee', k: 0.13, h: 1.1 } },
  ocean: { shape: 'drop', color: '#e6f5fc', wind: [2.4, 1.6], gust: 1.8, fall: 0.5, n: 0.35, size: 0.028, veil: { color: '#d8ebf4', k: 0.17, h: 1.8 } },
  sky: { shape: 'glint', color: '#f4fbff', wind: [1.5, 1.5], gust: 1, fall: 0.3, n: 0.25, size: 0.035 },
  cloud: { shape: 'crystal', color: '#ffe6ea', wind: [1.4, 2.2], gust: 1.2, fall: 0.35, n: 0.45, size: 0.06, glint: 0.5 },
  surf: { shape: 'drop', color: '#fff6e4', wind: [1.8, 1.2], gust: 1.4, fall: 0.4, n: 0.35, size: 0.028, veil: { color: '#eef8fb', k: 0.13, h: 1.6 } },
  fire: { shape: 'ash', color: '#c2b2ae', wind: [0.9, 0.5], gust: 1.1, fall: 0.42, n: 0.75, size: 0.085, veil: { color: '#6a4a48', k: 0.26, h: 2.2 } },
  mars: { shape: 'grain', color: '#ffb582', wind: [6.5, 1.8], gust: 7, fall: 0.25, n: 1, size: 0.062, veil: { color: '#e08d5c', k: 0.85, h: 2.7 }, devils: true },
  lake: { shape: 'crystal', color: '#ffeef2', wind: [0.6, 0.3], gust: 0.8, fall: 0.45, n: 0.45, size: 0.07, glint: 0.5, veil: { color: '#f3dfea', k: 0.13, h: 1.1 } },
  none: { shape: 'grain', color: '#ffffff', wind: [0, 0], gust: 0, fall: 0, n: 0, size: 0.02 },
};

/** Which air belongs to a level. `trip` (the Mars level's) says whether he's at the pad, in space or on Mars. */
export function airOf(level, trip) {
  if (level.bath) return trip?.yard ? 'arctic' : 'none';
  if (level.lake) return 'lake';
  if (level.moon) return (trip?.earthSky ?? 1) > 0.4 ? 'arctic' : 'none';
  if (level.space) return !trip ? 'none' : trip.marsSky > 0.4 ? 'mars' : trip.earthSky > 0.4 ? 'arctic' : 'none';
  if (level.forest) return 'forest';
  if (level.jets) return 'cloud';
  if (level.surf) return 'surf';
  if (level.fire) return 'fire';
  return { deep: 'none', ocean: level.board?.ride === 'plane' ? 'sky' : 'ocean', cave: 'cave', slope: 'slope', sky: 'sky' }[level.kind] ?? 'arctic';
}

/** Gusts: long calm stretches, then a swell that dies away. 0..1, never repeating soon. */
export function gustAt(t) {
  const a = Math.sin(t * 0.37) * 0.5 + Math.sin(t * 0.23 + 1.7) * 0.35 + Math.sin(t * 0.91 + 0.4) * 0.15;
  return THREE.MathUtils.smoothstep(a, 0.05, 0.85);
}

/** How cold it is to breathe: 1 clouds with every breath, 0 never. */
export const coldOf = (air) => ({ arctic: 1, lake: 1, slope: 1, forest: 1, cave: 0.85, sky: 0.7, cloud: 0.8, ocean: 0.8, surf: 0.4, fire: 0.3 })[air] ?? 0;

function specks() {
  const few = matchMedia('(pointer: coarse)').matches, n = few ? 600 : 1500, rng = createRng(17);
  const p = new Float32Array(n * 3), r = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    p.set([rng() * BOX.x, rng() * BOX.y, rng() * BOX.z], i * 3);
    r.set([rng(), rng()], i * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(r, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      ...shared, uScale: { value: 600 }, uDrift: { value: V() }, uColor: { value: new THREE.Color() }, uShape: { value: 0 }, uSize: { value: 0.08 },
      uFull: { value: 0 }, uFade: { value: 0 }, uGlint: { value: 0 }, uBox: { value: BOX }, uFloat: { value: 0.4 }, uTilt: { value: 0 },
    },
    vertexShader: `attribute vec2 aR; uniform float uTime, uScale, uSize, uFull, uFade, uFloat, uShape, uGlint; uniform vec3 uDrift, uBox;
      varying float vA, vTurn, vSpin, vGlint, vR;
      void main() {
        // Light ones lag behind the wind, and every one swings about on its own way down.
        vec3 q = position + uDrift * (0.75 + aR.x * 0.5);
        q.x += sin(uTime * (0.7 + aR.x) + aR.y * 40.0) * uFloat;
        q.z += cos(uTime * (0.5 + aR.y) + aR.x * 40.0) * uFloat;
        q = mod(q - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
        vec4 mv = viewMatrix * vec4(q, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 0.4);
        gl_PointSize = min(uSize * (0.55 + aR.x * 0.9) * uScale / d, 72.0);
        vGlint = uShape > 3.5 || fract(aR.y * 7.3) < uGlint ? pow(max(sin(uTime * (2.0 + aR.x * 4.0) + aR.y * 60.0), 0.0), 10.0) : 0.0;
        vA = step(aR.y, uFull) * uFade * smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(9.0, 13.0, d));
        // Too small to see its shape any more, it thins out instead of shimmering.
        vA *= clamp(gl_PointSize / 2.5, 0.25, 1.0);
        vTurn = aR.x * 6.28 + uTime * (aR.y - 0.5) * 2.4;
        vSpin = cos(uTime * (0.8 + aR.y * 1.8) + aR.x * 30.0);
        vR = aR.x;
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uShape, uTilt; varying float vA, vTurn, vSpin, vGlint, vR;
      void main() {
        if (vA < 0.004) discard;
        vec2 p = (gl_PointCoord - 0.5) * 2.0; float a = 0.0; vec3 c = uColor;
        if (uShape < 0.5) {
          // A snow crystal, tumbling: six arms, each with two pairs of barbs.
          float s = sin(vTurn), k = cos(vTurn); p = mat2(k, -s, s, k) * p;
          p.x /= 0.35 + 0.65 * abs(vSpin);
          float r = length(p), t = atan(p.y, p.x + 1e-5);
          t = abs(mod(t + 0.5236, 1.0472) - 0.5236);
          vec2 q = r * vec2(cos(t), sin(t));
          float arm = smoothstep(0.1, 0.03, q.y) * step(q.x, 0.95);
          float w = 0.42 + vR * 0.14;
          float barb = smoothstep(0.075, 0.02, abs(q.y - (q.x - w) * 0.9)) * step(w, q.x) * step(q.x, w + 0.27)
                     + smoothstep(0.075, 0.02, abs(q.y - (q.x - 0.16) * 0.9)) * step(0.16, q.x) * step(q.x, 0.38);
          a = max(max(arm, barb), smoothstep(0.24, 0.12, r)) * smoothstep(1.0, 0.85, r) * 0.95 + smoothstep(1.0, 0.0, r) * 0.16;
          c += abs(vSpin) * 0.12;
        } else if (uShape < 1.5) {
          // A flake of ash: a ragged scrap, dark one side and pale the other.
          float s = sin(vTurn), k = cos(vTurn); p = mat2(k, -s, s, k) * p; p.y /= 0.3 + 0.7 * abs(vSpin);
          float edge = 0.62 + 0.16 * sin(atan(p.y, p.x + 1e-5) * 3.0 + vR * 20.0) + 0.1 * sin(atan(p.y, p.x + 1e-5) * 7.0);
          a = smoothstep(edge, edge - 0.22, length(p)) * 0.8; c *= 0.55 + 0.5 * step(0.0, vSpin) + vR * 0.2;
        } else if (uShape < 2.5) {
          // A grain, drawn out along the wind.
          float s = sin(uTilt), k = cos(uTilt); p = mat2(k, -s, s, k) * p; p.y *= 3.4;
          a = smoothstep(1.0, 0.1, length(p)) * (0.5 + 0.5 * vR);
        } else if (uShape < 3.5) a = smoothstep(1.0, 0.2, length(p)) * 0.55;
        else a = smoothstep(1.0, 0.0, length(p)) * 0.22;
        // It catches the light now and then.
        float star = max(0.0, 1.0 - length(p * vec2(1.0, 6.0))) + max(0.0, 1.0 - length(p * vec2(6.0, 1.0)));
        a = min(1.0, a + vGlint * star); c += vGlint * star * 1.1;
        gl_FragColor = vec4(c, a * vA);
      }`,
  });
  const pts = new THREE.Points(geo, m);
  pts.frustumCulled = false;
  pts.renderOrder = 51;
  return pts;
}

/** Sheets of dust, spindrift or mist streaming low over the ground: soft cards that always face the camera. */
class Veils {
  constructor() {
    const n = (this.n = matchMedia('(pointer: coarse)').matches ? 10 : 22), rng = createRng(29);
    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    geo.setAttribute('aAt', this.at);
    geo.instanceCount = n;
    this.list = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, s: 0.7 + rng() * 0.9, seed: rng(), t: 9, life: 0 }));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...shared, uColor: { value: new THREE.Color() }, uK: { value: 0 }, uH: { value: 2 }, uFlow: { value: 0 }, uSide: { value: V(1, 0, 0) } },
      vertexShader: `attribute vec4 aAt; uniform float uH, uK; uniform vec3 uSide; varying vec2 vP; varying float vA, vSeed;
        void main() {
          vP = uv; vSeed = fract(aAt.w) ; float s = 0.7 + vSeed * 0.9, fade = floor(aAt.w) / 100.0;
          vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          vec3 q = aAt.xyz + right * position.x * uH * 4.2 * s + vec3(0.0, (position.y + 0.42) * uH * s, 0.0);
          vec4 mv = viewMatrix * vec4(q, 1.0);
          vA = fade * uK * smoothstep(2.5, 7.0, -mv.z) * (1.0 - smoothstep(26.0, 40.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D uFbm; uniform vec3 uColor; uniform float uTime, uFlow; varying vec2 vP; varying float vA, vSeed;
        void main() {
          if (vA < 0.004) discard;
          vec2 q = vec2(vP.x * 0.55 + vSeed * 7.0 - uFlow * 0.06, vP.y * 0.3 + vSeed * 3.0);
          float n = texture2D(uFbm, q * 0.5).r * 0.65 + texture2D(uFbm, q * 1.7 + vec2(-uFlow * 0.05, uTime * 0.012)).r * 0.35;
          // Thickest near the ground, torn along the top, gone at the ends.
          float body = smoothstep(0.0, 0.3, vP.x) * smoothstep(1.0, 0.7, vP.x) * smoothstep(0.0, 0.25, vP.y);
          float a = body * smoothstep(0.36 + vP.y * 0.16, 0.6 + vP.y * 0.16, n);
          gl_FragColor = vec4(uColor * (0.85 + 0.35 * n), a * vA);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 49;
  }
  update(dt, world, camera, wind, k) {
    this.mesh.visible = k > 0.003;
    if (!this.mesh.visible) return;
    this.mat.uniforms.uK.value = k;
    this.mat.uniforms.uFlow.value += dt * wind.length();
    this.list.forEach((q, i) => {
      q.t += dt;
      q.x += wind.x * dt * 0.8;
      q.z += wind.z * dt * 0.8;
      const far = Math.hypot(q.x - camera.position.x, q.z - camera.position.z);
      if (q.t > q.life || far > 42) {
        // Ahead of the camera, more often than not: that's where he's looking.
        q.x = camera.position.x + (Math.random() - 0.5) * 44 - wind.x * 1.2;
        q.z = camera.position.z - 32 + Math.random() * 34;
        q.t = q.life ? 0 : Math.random() * 4;
        q.life = 4 + Math.random() * 4;
        q.y = undefined;
      }
      // The ground under it needn't be looked up every frame.
      if (q.y === undefined || (i + this.tick) % 6 === 0) q.y = Math.max(-0.1, surfaceAt(world, q.x, q.z).height);
      const fade = Math.min(1, q.t / 1.4, (q.life - q.t) / 1.6);
      this.at.setXYZW(i, q.x, q.y, q.z, Math.round(Math.max(0, fade) * 100) + Math.min(0.999, q.seed));
    });
    this.tick = ((this.tick ?? 0) + 1) % 6;
    this.at.needsUpdate = true;
  }
}

/** Dust devils: thin twisters that wander over the plains of Mars, well off his path. */
class Devils {
  constructor() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 24, true).translate(0, 0.5, 0);
    this.group = new THREE.Group();
    this.list = [0, 1, 2].map((i) => {
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { ...shared, uK: { value: 0 }, uSeed: { value: i * 3.7 }, uColor: { value: new THREE.Color('#e09058') } },
        vertexShader: `uniform float uTime, uSeed; varying vec2 vP; varying float vRim;
          void main() {
            vP = uv; float h = position.y;
            // Narrow at the foot, wide at the top, and never straight.
            float r = 0.35 + 1.9 * h * h + 0.35 * (1.0 - smoothstep(0.0, 0.12, h));
            vec3 q = vec3(position.x * r, h, position.z * r);
            q.x += (sin(h * 5.0 - uTime * 1.6 + uSeed) * 0.9 + sin(h * 2.2 + uTime * 0.5)) * h * 0.9;
            q.z += cos(h * 4.0 - uTime * 1.3 + uSeed) * h * 0.8;
            vec4 mv = modelViewMatrix * vec4(q, 1.0);
            vec3 n = normalize(normalMatrix * vec3(position.x, 0.0, position.z));
            vRim = abs(dot(n, normalize(-mv.xyz)));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `uniform sampler2D uFbm; uniform float uTime, uSeed, uK; uniform vec3 uColor; varying vec2 vP; varying float vRim;
          void main() {
            float n = texture2D(uFbm, vec2(vP.x * 1.0 + uTime * 0.55 + vP.y * 1.4, vP.y * 0.8 - uTime * 0.12 + uSeed)).r;
            float a = smoothstep(0.3, 0.58, n) * smoothstep(0.0, 0.7, vRim) * smoothstep(1.0, 0.45, vP.y) * smoothstep(0.0, 0.04, vP.y);
            gl_FragColor = vec4(uColor * (0.7 + 0.6 * n), a * uK);
          }`,
      });
      const mesh = new THREE.Mesh(geo, m);
      mesh.renderOrder = 48;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { mesh, side: i % 2 ? 1 : -1, off: 24 + i * 11, z: null, t: i * 5 };
    });
  }
  update(dt, world, camera, k) {
    this.group.visible = k > 0.01;
    if (!this.group.visible) return;
    this.list.forEach((q, i) => {
      q.t += dt;
      if (q.z === null || q.z > camera.position.z + 6 || q.z < camera.position.z - 130) q.z = camera.position.z - 55 - i * 24;
      q.z += Math.sin(q.t * 0.21 + i) * dt * 2;
      const x = q.side * (q.off + Math.sin(q.t * 0.17 + i * 2) * 7);
      q.mesh.position.set(x, surfaceAt(world, x, q.z).height - 0.3, q.z);
      const h = 15 + i * 5 + Math.sin(q.t * 0.3) * 2;
      q.mesh.scale.set(h * 0.13, h, h * 0.13);
      q.mesh.material.uniforms.uK.value = k * 0.75 * THREE.MathUtils.smoothstep(camera.position.z - q.z, 5, 25);
    });
  }
}

export class Air {
  constructor(scene) {
    this.specks = specks();
    this.veils = new Veils();
    this.devils = new Devils();
    this.group = new THREE.Group();
    this.group.add(this.specks, this.veils.mesh, this.devils.group);
    scene.add(this.group);
    this.kind = 'none';
    this.fade = 0;
    this.gust = 0;
    this.wind = V();
  }
  setPixelScale(h) {
    this.specks.material.uniforms.uScale.value = h;
  }
  /** @param o.level, o.world, o.trip, o.under how far under water (0..1), o.high metres above the ground */
  update(dt, camera, { level, world, trip, under = 0, high = 0 }) {
    const want = airOf(level, trip), u = this.specks.material.uniforms;
    // One world's air clears before the next one's comes in.
    if (this.level !== level) this.fade = 0;
    if (want !== this.kind && this.fade <= 0.01) {
      this.kind = want;
      const a = AIRS[want];
      u.uColor.value.set(a.color);
      u.uShape.value = SHAPE[a.shape];
      u.uSize.value = a.size;
      u.uFull.value = a.n;
      u.uGlint.value = a.glint ?? 0;
      u.uFloat.value = a.shape === 'grain' ? 0.12 : a.shape === 'drop' ? 0.2 : 0.45;
      if (a.veil) {
        this.veils.mat.uniforms.uColor.value.set(a.veil.color);
        this.veils.mat.uniforms.uH.value = a.veil.h;
      }
    }
    this.level = level;
    this.fade = THREE.MathUtils.clamp(this.fade + (want === this.kind ? 0.8 : -1.6) * dt, 0, 1);
    const a = AIRS[this.kind], t = shared.uTime.value, g = (this.gust = gustAt(t));
    const s = 1 + (g * a.gust) / Math.max(0.3, Math.hypot(...a.wind)), veer = Math.sin(t * 0.11) * 0.35;
    this.wind.set(a.wind[0] * s, 0, a.wind[1] * s + veer * a.wind[0] * s);
    const d = u.uDrift.value;
    d.addScaledVector(this.wind, dt);
    d.y -= a.fall * (1 - g * 0.45) * dt;
    u.uTilt.value = Math.atan2(a.fall, Math.max(0.5, this.wind.x)) * 0.6;
    const clear = this.fade * (1 - under);
    u.uFade.value = clear * (a.shape === 'grain' ? 0.55 + g * 0.45 : 1);
    this.specks.visible = clear > 0.01 && a.n > 0;
    const low = 1 - THREE.MathUtils.smoothstep(high, 4, 14);
    this.veils.update(dt, world, camera, this.wind, (a.veil?.k ?? 0) * clear * low * (0.45 + g * 0.55));
    this.devils.update(dt, world, camera, a.devils ? clear * low : 0);
  }
}
