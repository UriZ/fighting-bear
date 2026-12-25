// The prints his paws press into the snow (and into the sand, and the dust on Mars): one where each foot comes down,
// lying on the ground there, slowly filling in again.
import * as THREE from 'three';
import { FLOE_TOP, landHeight, surfaceAt } from '../sim/world.js';

/** How many there can be at once, how long they last, and how long they take to fill in at the end (s). */
export const PRINTS = 280, PRINT_LIFE = 70, PRINT_FADE = 25;
/** Half the width and length of the patch each is drawn on (m). The paw itself is about two thirds of it, drawn in a space 0.46 by 0.56. */
const HALF = [0.56, 0.68];
/** What a print looks like in each: the colour in its shadow, the colour of its sunny edge, and how strong. */
export const GROUND = {
  snow: { dark: '#1d3f70', light: '#f4faff', deep: 0.8 },
  sand: { dark: '#4a3418', light: '#ffe9c0', deep: 0.7 },
  mars: { dark: '#3c1408', light: '#f0905c', deep: 0.6 },
};

/** Which foot came down as the stride went from `a` to `b`: a foot lands each time its own cycle passes a quarter turn. */
export function footfalls(a, b) {
  const out = [];
  for (const [side, off] of [[1, 0], [-1, Math.PI]]) {
    const n = (ph) => Math.floor((ph + off - Math.PI / 2) / (Math.PI * 2));
    if (n(b) > n(a)) out.push(side);
  }
  return out;
}

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Footprints {
  constructor() {
    this.clock = 0;
    this.next = 0;
    this.prints = [];
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(PRINTS * 3), 3);
    geo.setAttribute('aInfo', this.info);
    this.uniforms = { uClock: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uDark: { value: new THREE.Color() }, uLight: { value: new THREE.Color() }, uDeep: { value: 0.8 }, uFogD: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aInfo; varying vec2 vP; varying vec3 vInfo; varying vec2 vSun; varying float vDist; uniform vec3 uSun;
        void main() {
          vP = position.xz * vec2(0.46, 0.56); vInfo = aInfo;
          mat3 r = mat3(instanceMatrix);
          // The way the light comes, as this print sees it.
          vSun = vec2(dot(normalize(r[0]), uSun) * sign(aInfo.y), dot(normalize(r[2]), uSun));
          vec4 mv = viewMatrix * instanceMatrix * vec4(position, 1.0);
          vDist = -mv.z; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vInfo; varying vec2 vSun; varying float vDist;
        uniform float uClock, uDeep, uFogD; uniform vec3 uDark, uLight;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        float egg(vec2 p, vec2 c, vec2 r) { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
        float join(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
        /** How far outside the paw's outline: a broad heel, five toes in an arc ahead of it, and a nick for each claw. */
        float paw(vec2 p) {
          p += (vec2(noise(p * 16.0 + vInfo.z * 40.0), noise(p * 16.0 + 9.0 + vInfo.z * 40.0)) - 0.5) * 0.035;
          float d = join(egg(p, vec2(0.0, -0.1), vec2(0.2, 0.17)), egg(p, vec2(0.02, -0.24), vec2(0.13, 0.13)), 0.08);
          for (int i = 0; i < 5; i++) {
            float a = (float(i) - 2.0) * 0.46;
            vec2 way = vec2(sin(a), cos(a)), c = vec2(0.0, -0.06) + way * vec2(0.235, 0.265);
            d = min(d, egg(p, c, vec2(0.056, 0.066)));
            d = min(d, egg(p, c + way * 0.1, vec2(0.014, 0.03)));
          }
          return d;
        }
        /** The shape pressed in the snow: down inside the outline, with a soft rim pushed up round it. */
        float shape(vec2 p) {
          float d = paw(p);
          return -smoothstep(0.03, -0.045, d) + 0.34 * exp(-pow((d - 0.055) / 0.035, 2.0));
        }
        void main() {
          float age = uClock - vInfo.x, left = clamp((${PRINT_LIFE.toFixed(1)} - age) / ${PRINT_FADE.toFixed(1)}, 0.0, 1.0);
          if (left <= 0.0) discard;
          // (Left and right are mirror images.)
          vec2 p = vec2(vP.x * sign(vInfo.y), vP.y);
          float e = 0.012, h = shape(p);
          vec2 g = vec2(shape(p + vec2(e, 0.0)) - h, shape(p + vec2(0.0, e)) - h) / e * 0.05;
          float lit = dot(-g, vSun) * 1.5, pit = max(-h, 0.0);
          float shade = clamp(max(-lit, 0.0) + pit * 0.62, 0.0, 1.0), shine = clamp(lit, 0.0, 1.0) * 0.8 * (1.0 - pit * 0.6);
          float edge = (1.0 - smoothstep(0.38, 0.46, abs(vP.x))) * (1.0 - smoothstep(0.48, 0.56, abs(vP.y)));
          float k = left * edge * uDeep * min(abs(vInfo.y), 1.2) * exp(-pow(vDist * uFogD, 2.0)) * (1.0 - smoothstep(45.0, 75.0, vDist));
          float a = max(shade, shine);
          if (a * k < 0.01) discard;
          gl_FragColor = vec4(mix(uDark, uLight, shine / max(shine + shade, 0.001)), min(a * k, 0.92));
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, PRINTS);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  clear() {
    this.prints = [];
    this.next = this.mesh.count = 0;
  }
  /** Press one in at (x, z), pointing the way `yaw` does: `side` 1 for his left, -1 for his right; `depth` 1 for an ordinary step. */
  add(level, x, z, yaw, side, depth = 1) {
    const s = surfaceAt(level, x, z);
    if (s.kind === 'water') return false;
    const at = (dx, dz) => (s.kind === 'floe' ? FLOE_TOP : landHeight(level, x + dx, z + dz)), e = 0.4;
    _y.set(at(-e, 0) - at(e, 0), 2 * e, at(0, -e) - at(0, e)).normalize();
    // Too steep to hold snow.
    if (_y.y < 0.72) return false;
    _z.set(Math.sin(yaw), 0, Math.cos(yaw));
    _x.crossVectors(_y, _z).normalize();
    _z.crossVectors(_x, _y);
    _m.makeBasis(_x.clone().multiplyScalar(HALF[0]), _y, _z.clone().multiplyScalar(HALF[1])).setPosition(x, at(0, 0) + 0.03, z);
    const i = this.next;
    this.next = (i + 1) % PRINTS;
    this.prints[i] = { x, z, kind: s.kind, born: this.clock };
    this.mesh.setMatrixAt(i, _m);
    this.info.setXYZ(i, this.clock, side * depth, Math.random());
    this.mesh.instanceMatrix.needsUpdate = this.info.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    return true;
  }
  /** `sun` points to the light. A print goes when the ice under it does. */
  update(level, dt, ground, sun, fog) {
    this.clock += dt;
    const u = this.uniforms, look = GROUND[ground];
    u.uClock.value = this.clock;
    u.uSun.value.copy(sun);
    u.uDark.value.set(look.dark);
    u.uLight.value.set(look.light);
    u.uDeep.value = look.deep;
    u.uFogD.value = fog;
    // A few each frame is plenty.
    for (let n = 0; n < Math.min(8, this.prints.length); n++) {
      const i = (this.look = ((this.look ?? 0) + 1) % this.prints.length), p = this.prints[i];
      if (!p.gone && surfaceAt(level, p.x, p.z).kind !== p.kind) {
        p.gone = true;
        this.info.setX(i, -1e6);
        this.info.needsUpdate = true;
      }
    }
  }
}
