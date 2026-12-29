// Moon dust: grey, fine as flour and into everything. There's no air to hold it, so what a wheel throws up flies in
// long clean arcs and falls straight back; the finest of it hangs low for a moment and shines when the sun's behind it.
import * as THREE from 'three';
import { Particles } from './effects.js';
import { MOON } from '../sim/tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
export const SHADES = ['#f2ebdd', '#dcd5c8', '#c4beb2', '#a39e95'];
const shade = () => SHADES[(Math.random() * SHADES.length) | 0];
const MOTES = 420, BOX = 26;

/** How much a wheel throws up, 0 to about 2.5: more for speed, much more sideways or with the rocket lit. */
export const kicked = ({ speed, slip = 0, boost = 0, rear = true }) => (speed < 1.5 ? 0 : Math.min(1, speed / 22) * (rear ? 1 : 0.45) + Math.min(0.8, Math.abs(slip) * 0.12) + (boost > 0 ? 0.7 : 0));
/** How grey the buggy has got after `metres` of driving, 0 to 1: quick at first, and never quite all of her. */
export const caked = (metres) => 0.82 * (1 - Math.exp(-Math.max(0, metres) / 260));

export class MoonDust {
  constructor(scene, scale) {
    this.grains = new Particles(3200, { additive: false });
    this.grains.mat.uniforms.uScale = scale;
    // Specks that never settle, lifted off the ground by the sun itself: a box of them goes along with the camera.
    const p = new Float32Array(MOTES * 3).map(() => Math.random() * BOX), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uScale: scale, uAt: { value: V() }, uFloor: { value: 0 } },
      vertexShader: `uniform float uT, uScale, uFloor; uniform vec3 uAt; varying float vA;
        void main() {
          vec3 q = position + vec3(sin(uT * 0.21 + position.y * 3.0), 0.0, uT * 0.12 + cos(uT * 0.17 + position.x)) * 0.8;
          q = mod(q - uAt, ${BOX}.0) - ${BOX / 2}.0 + uAt;
          float up = position.y / ${BOX}.0; q.y = uFloor + 0.15 + up * up * 4.2 + 0.25 * sin(uT * 0.4 + position.z * 5.0);
          vec4 mv = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv;
          float d = -mv.z; vA = smoothstep(0.8, 2.5, d) * smoothstep(${BOX / 2}.0, 7.0, d) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uT * 1.7 + position.x * 9.0), 4.0));
          gl_PointSize = max(1.0, uScale * 0.026 / d);
        }`,
      fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * vA * 0.55 * smoothstep(1.0, 0.2, d), 1.0); }',
    }));
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 54;
    this.group = new THREE.Group();
    this.group.add(this.grains.points, this.motes);
    scene.add(this.group);
  }
  clear() {
    this.grains.list.length = 0;
    this.grains.update(0);
  }
  update(dt, at, floor) {
    const u = this.motes.material.uniforms;
    u.uT.value += dt;
    u.uAt.value.copy(at);
    u.uFloor.value = floor;
    this.grains.update(dt);
  }
  /** `n` handfuls of grit going the way of `dir`, and with them the fine stuff that hangs. */
  throw(at, n, dir, { speed = 4, up = 3, size = 0.16, veil = 0.3, spread = 0.15, life = 2.1 } = {}) {
    const { grains } = this;
    for (let i = 0; i < n; i++) {
      grains.burst(at, 1, { wet: true, color: shade(), speed, up, dir, cone: 0.32, size, life, gravity: MOON.gravity, drag: 0, alpha: 0.95, spread });
      if (Math.random() < veil) grains.burst(at, 1, { wisp: true, color: shade(), speed: speed * 0.5, up: up * 0.45, dir, cone: 0.4, size: size * 7.5, life: life * 1.3, gravity: MOON.gravity * 0.26, drag: 0.5, alpha: 0.5, grow: 2.8, spread: spread * 2 });
    }
  }
  /** A wheel at speed: a rooster tail behind it. `vx, vz` is how she's moving. */
  wheel(at, vx, vz, k, dt) {
    let n = k * dt * 105;
    n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    if (!n) return;
    const s = Math.hypot(vx, vz) || 1, dir = V((-vx / s) * 0.5, 0.62, (-vz / s) * 0.5);
    this.throw(at, n, dir, { speed: 3.4 + s * 0.15, up: 2.4 + k * 2, size: 0.18 + k * 0.04, veil: 0.42 });
  }
  /** Something heavy coming down: a crown of dust jumping outwards, `k` as hard as it was. */
  crown(x, y, z, k) {
    const n = Math.round(12 + 34 * k);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * 0.2, d = V(Math.sin(a), 0.42 + Math.random() * 0.3, Math.cos(a));
      this.throw(V(x + d.x * 1.1, y + 0.1, z + d.z * 1.1), k > 0.5 ? 3 : 2, d, { speed: 2 + 4.2 * k, up: 1 + 2.6 * k, size: 0.17, veil: 0.4, life: 2.4 });
    }
  }
  /** A paw put down: a little fan of it, more the faster he goes. */
  paw(at, vx, vz, k = 1) {
    const s = Math.hypot(vx, vz) || 1;
    this.throw(at, Math.round(2 + 4 * k), V((vx / s) * 0.35, 0.5, (vz / s) * 0.35), { speed: 1.4 + s * 0.16, up: 1.3, size: 0.11, veil: 0.3, life: 1.5, spread: 0.2 });
  }
  /** Blown out flat from under an engine, in straight lines, for there is nothing to make it billow. */
  blast(x, y, z, k, dt) {
    for (let i = 0; i < 16; i++) if (Math.random() < k * dt * 85) {
      const a = Math.random() * TAU, d = V(Math.sin(a), 0.07, Math.cos(a)), at = V(x + d.x * 1.3, y + 0.15, z + d.z * 1.3), wisp = Math.random() < 0.45;
      this.grains.burst(at, 1, { wet: !wisp, wisp, color: shade(), speed: 17 * (0.5 + k), cone: 0.05, dir: d, up: 0.8, size: wisp ? 1.3 : 0.42, life: 1.7, gravity: 1.3, drag: 0.15, alpha: 0.6, grow: 3 });
    }
  }
}
