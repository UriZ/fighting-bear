// The prints feet press into the snow (and into the sand, and the dust on Mars): his, one where each foot comes down,
// and the animals'. They lie on the ground there, slowly filling in again. What boards and heavy blows leave is in tracks.js.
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
  moon: { dark: '#26262a', light: '#d8d4cc', deep: 0.75 },
  /** Bare ice takes scratches: paler than what's round them. */
  ice: { dark: '#dcecff', light: '#ffffff', deep: 0.55 },
  mars: { dark: '#3c1408', light: '#f0905c', deep: 0.6 },
};

/** Whose foot: a bear's paw, a wolf's or a big cat's, a mammoth's round one, a martian's boot, a lobster's sharp leg, a penguin's web. */
export const FOOT = { bear: 0, dog: 1, round: 2, boot: 3, point: 4, web: 5 };

/** The ground at (x, z) if it takes a print, or null: water doesn't, and on the big wave that's everywhere short of the beach. */
export function soft(level, x, z) {
  if (level.surf && z > level.surf.to - 4) return null;
  const s = surfaceAt(level, x, z);
  return s.kind === 'water' ? null : s;
}

/** GLSL shared by everything pressed into the ground: noise, and how a dent is lit. */
export const PRESSED = /* glsl */ `
  uniform float uClock, uDeep, uFogD; uniform vec3 uDark, uLight;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
  /** \`pit\` how deep it is here, \`lit\` how squarely its slope faces the light (below 0, away from it), \`k\` how strong. */
  vec4 pressed(float pit, float lit, float k, float dist) {
    float shade = clamp(max(-lit, 0.0) + pit * 0.62, 0.0, 1.0), shine = clamp(lit, 0.0, 1.0) * 0.8 * (1.0 - pit * 0.6);
    float a = max(shade, shine) * k * uDeep * exp(-pow(dist * uFogD, 2.0)) * (1.0 - smoothstep(45.0, 75.0, dist));
    if (a < 0.01) discard;
    return vec4(mix(uDark, uLight, shine / max(shine + shade, 0.001)), min(a, 0.92));
  }`;
export const pressedUniforms = () => ({ uClock: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uDark: { value: new THREE.Color() }, uLight: { value: new THREE.Color() }, uDeep: { value: 0.8 }, uFogD: { value: 0 } });
/** Set the look for this ground and light. */
export function lookOf(u, clock, ground, sun, fog) {
  const look = GROUND[ground];
  u.uClock.value = clock;
  u.uSun.value.copy(sun);
  u.uDark.value.set(look.dark);
  u.uLight.value.set(look.light);
  u.uDeep.value = look.deep;
  u.uFogD.value = fog;
}
export const pressedMaterial = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, ...o });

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
  /** Room for `max` prints, each lasting `life` seconds. */
  constructor(max = PRINTS, life = PRINT_LIFE) {
    this.max = max;
    this.clock = 0;
    this.next = 0;
    this.prints = [];
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    geo.setAttribute('aInfo', this.info);
    this.uniforms = pressedUniforms();
    const mat = pressedMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aInfo; varying vec2 vP; varying vec4 vInfo; varying vec2 vSun; varying float vDist; uniform vec3 uSun;
        void main() {
          vP = position.xz * vec2(0.46, 0.56); vInfo = aInfo;
          mat3 r = mat3(instanceMatrix);
          // The way the light comes, as this print sees it.
          vSun = vec2(dot(normalize(r[0]), uSun) * sign(aInfo.y), dot(normalize(r[2]), uSun));
          vec4 mv = viewMatrix * instanceMatrix * vec4(position, 1.0);
          vDist = -mv.z; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec4 vInfo; varying vec2 vSun; varying float vDist;
        ${PRESSED}
        float egg(vec2 p, vec2 c, vec2 r) { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
        float join(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
        /** How far outside the foot's outline. The bear's: a broad heel, five toes in an arc ahead of it, and a nick for each claw. */
        float paw(vec2 p) {
          p += (vec2(noise(p * 16.0 + vInfo.z * 40.0), noise(p * 16.0 + 9.0 + vInfo.z * 40.0)) - 0.5) * 0.035;
          if (vInfo.w > 4.5) {
            // A web: three toes spread from the heel, with the skin between them.
            float d = egg(p, vec2(0.0, -0.22), vec2(0.07, 0.1));
            for (int i = 0; i < 3; i++) {
              float a = (float(i) - 1.0) * 0.55; vec2 q = p - vec2(0.0, -0.22);
              q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
              d = join(d, egg(q, vec2(0.0, 0.28), vec2(0.055, 0.28)), 0.09);
            }
            return d;
          }
          if (vInfo.w > 3.5) return egg(p, vec2(0.0), vec2(0.13, 0.26));
          if (vInfo.w > 2.5) {
            // A boot: sole and heel, with bars of tread.
            float d = min(egg(p, vec2(0.0, 0.13), vec2(0.19, 0.27)), egg(p, vec2(0.0, -0.3), vec2(0.155, 0.14)));
            return max(d, 0.03 - abs(fract(p.y * 9.0) - 0.5) * 0.13);
          }
          if (vInfo.w > 1.5) {
            float d = egg(p, vec2(0.0, -0.03), vec2(0.33, 0.36));
            for (int i = 0; i < 4; i++) { float a = (float(i) - 1.5) * 0.5; d = min(d, egg(p, vec2(sin(a) * 0.36, cos(a) * 0.4 - 0.03), vec2(0.07, 0.05))); }
            return d;
          }
          if (vInfo.w > 0.5) {
            float d = join(egg(p, vec2(0.0, -0.13), vec2(0.17, 0.13)), egg(p, vec2(0.0, -0.05), vec2(0.1, 0.12)), 0.06);
            for (int i = 0; i < 4; i++) {
              float a = (float(i) - 1.5) * 0.46; vec2 c = vec2(sin(a) * 0.27, cos(a) * 0.3 - 0.07);
              d = min(d, egg(p, c, vec2(0.072, 0.095)));
              d = min(d, egg(p, c + vec2(sin(a) * 0.06, 0.12), vec2(0.014, 0.03)));
            }
            return d;
          }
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
          float age = uClock - vInfo.x, left = clamp((${life.toFixed(1)} - age) / ${PRINT_FADE.toFixed(1)}, 0.0, 1.0);
          if (left <= 0.0) discard;
          // (Left and right are mirror images.)
          vec2 p = vec2(vP.x * sign(vInfo.y), vP.y);
          float e = 0.012, h = shape(p);
          vec2 g = vec2(shape(p + vec2(e, 0.0)) - h, shape(p + vec2(0.0, e)) - h) / e * 0.05;
          float lit = dot(-g, vSun) * 1.5, pit = max(-h, 0.0);
          float edge = (1.0 - smoothstep(0.38, 0.46, abs(vP.x))) * (1.0 - smoothstep(0.48, 0.56, abs(vP.y)));
          gl_FragColor = pressed(pit, lit, left * edge * min(abs(vInfo.y), 1.2), vDist);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  clear() {
    this.prints = [];
    this.next = this.mesh.count = 0;
  }
  /**
   * Press one in at (x, z), pointing the way `yaw` does: `side` 1 for his left, -1 for his right; `depth` 1 for an ordinary step;
   * `foot` whose it is, and `size` how big next to his. */
  add(level, x, z, yaw, side, depth = 1, foot = FOOT.bear, size = 1) {
    const s = soft(level, x, z);
    if (!s) return false;
    const at = (dx, dz) => (s.kind === 'floe' ? FLOE_TOP : landHeight(level, x + dx, z + dz)), e = 0.4;
    _y.set(at(-e, 0) - at(e, 0), 2 * e, at(0, -e) - at(0, e)).normalize();
    // Too steep to hold snow.
    if (_y.y < 0.72) return false;
    _z.set(Math.sin(yaw), 0, Math.cos(yaw));
    _x.crossVectors(_y, _z).normalize();
    _z.crossVectors(_x, _y);
    _m.makeBasis(_x.clone().multiplyScalar(HALF[0] * size), _y, _z.clone().multiplyScalar(HALF[1] * size)).setPosition(x, at(0, 0) + 0.03, z);
    const i = this.next;
    this.next = (i + 1) % this.max;
    this.prints[i] = { x, z, kind: s.kind, born: this.clock };
    this.mesh.setMatrixAt(i, _m);
    this.info.setXYZW(i, this.clock, side * depth, Math.random(), foot);
    this.mesh.instanceMatrix.needsUpdate = this.info.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    return true;
  }
  /** `sun` points to the light. A print goes when the ice under it does. */
  update(level, dt, ground, sun, fog) {
    this.clock += dt;
    lookOf(this.uniforms, this.clock, ground, sun, fog);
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
