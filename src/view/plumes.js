// The explosion where the lip of the big wave comes down: plumes of torn white water bursting up all along the line it
// lands on, lit through from behind, hanging a moment and raining back. Big sheets facing the camera, not little drops.
import * as THREE from 'three';
import { SURF, alongCrest, crestZ, sectionAt, snowHeight, wavePoint, waveSize } from '../sim/slope.js';
import { NOISE } from './environment.js';
import { shared } from './materials.js';

const COUNT = 190, LIFE = 1.7;
/** How far along the crest from him they burst, to his left and right. */
const REACH = [-75, 150];

export class Plumes {
  constructor({ fog, density, sun }) {
    this.list = Array.from({ length: COUNT }, (_, i) => ({ age: LIFE * (i / COUNT), life: 0, x: 0, y: 0, z: 0, up: 0, vx: 0, vz: 0, size: 0, seed: Math.random() }));
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
    this.how = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 2), 2);
    g.setAttribute('aAt', this.at); // where, and how big
    g.setAttribute('aHow', this.how); // how far through its life, and its seed
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { ...shared, uFog: { value: fog }, uSun: { value: sun } },
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute vec2 aHow; varying vec2 vQ; varying vec2 vHow; varying float vDist; varying vec2 vSunward; uniform vec3 uSun;
        void main() {
          vQ = position.xy * 2.0; vHow = aHow;
          vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0);
          mv.xy += position.xy * aAt.w * vec2(1.0, 1.25);
          vDist = -mv.z;
          vSunward = (viewMatrix * vec4(uSun, 0.0)).xy;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec2 vHow; varying float vDist; varying vec2 vSunward; uniform vec3 uFog; uniform float uTime;
        ${NOISE}
        float thick(vec2 q) {
          vec2 p = q * 1.5 + vHow.y * 37.0 - vec2(0.0, vHow.x * 0.9);
          float n = fbm(p) * 0.62 + noise(p * 5.0) * 0.22 + noise(p * 15.0) * 0.16;
          // Fingers of it reach up higher than the rest.
          float finger = noise(vec2(q.x * 3.2 + vHow.y * 19.0, vHow.y * 7.0)) * 0.55;
          return n + 0.52 - length(q * vec2(1.0, 1.0 - finger * step(0.0, q.y))) * 0.95;
        }
        void main() {
          float t = thick(vQ), torn = 0.42 + vHow.x * 0.34;
          float a = smoothstep(torn, torn + 0.42, t) * (1.0 - smoothstep(0.75, 1.0, length(vQ)));
          a *= smoothstep(0.0, 0.07, vHow.x) * smoothstep(1.0, 0.45, vHow.x) * smoothstep(7.0, 18.0, vDist);
          if (a < 0.01) discard;
          // Bright where it's thin towards the sun, blue in its own shadow.
          float lit = clamp(0.62 + (t - thick(vQ + normalize(vSunward + 0.001) * 0.16)) * 2.6, 0.0, 1.0);
          vec3 c = mix(vec3(0.42, 0.65, 0.78), vec3(1.04, 1.03, 1.0), lit);
          c = mix(c, uFog, 1.0 - exp(-pow(vDist * ${density.toFixed(4)}, 2.0)));
          gl_FragColor = vec4(c, a * 0.85);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 54;
    this.mesh.visible = false;
  }
  /** Start one off somewhere along where the lip is landing now. */
  born(q, level, x, z) {
    const w = alongCrest(level, x, z) + REACH[0] + Math.random() * (REACH[1] - REACH[0]), { lip } = sectionAt(level, w);
    [q.x, q.z] = wavePoint(level, w, lip - 1 + Math.random() * 2.5);
    q.y = snowHeight(level, q.x, q.z);
    const big = 0.6 + Math.random() ** 2 * 0.9 + (lip - SURF.lip) * 0.02;
    Object.assign(q, { age: 0, life: LIFE * (0.6 + Math.random() * 0.5), up: 7.5 * big, size: 5.2 * big, seed: Math.random() });
    // Thrown out ahead of the wave, and carried along with it.
    const [ax, az] = wavePoint(level, w, lip + 1), [bx, bz] = wavePoint(level, w, lip);
    [q.vx, q.vz] = [(ax - bx) * 9, (az - bz) * 9];
  }
  update(level, x, z, dt) {
    const on = level.crest !== undefined && waveSize(level, crestZ(level)) > SURF.breaks + 2;
    let live = false;
    this.list.forEach((q, i) => {
      q.age += dt;
      if (q.age > q.life && on) {
        // (Not all at once when the wave first breaks.)
        if (q.life || Math.random() < 0.04) this.born(q, level, x, z);
      } else if (q.age > q.life && !on) q.life = 0;
      const k = q.life ? Math.min(1, q.age / q.life) : 1;
      live ||= k < 1;
      this.at.setXYZW(i, q.x + q.vx * q.age, q.y + q.up * q.age - 4.5 * q.age * q.age + q.size * 0.25, q.z + q.vz * q.age, k < 1 ? q.size * (0.55 + 1.15 * Math.sqrt(k)) : 0);
      this.how.setXY(i, k, q.seed);
    });
    this.at.needsUpdate = this.how.needsUpdate = true;
    this.mesh.visible = live;
  }
}
