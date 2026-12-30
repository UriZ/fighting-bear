// To Mars: the launch pad on the ice, then space (stars, the Milky Way, Earth falling away below, the Moon going
// by, the asteroid belt, a stretch at warp speed), the fiery way down through the Martian sky, and the red plain.
// Everything that lives on the sky dome follows the camera and is placed by how far along the route he is.
import * as THREE from 'three';
import { EARTH, earthTexture } from './earth.js';
import { FOG, Gate, NOISE, SKY, Shards, createDen, createTerrain, createWater } from './environment.js';
import { bergGeometry } from './berg.js';
import { LavaPools } from './fireworld.js';
import { compact, shared } from './materials.js';
import { Shore } from './water.js';
import { buildWorld, landHeight } from '../sim/world.js';
import { marsRelief } from '../sim/relief.js';
import { laneHalf } from '../sim/sea.js';
import { createRng } from '../sim/math.js';
import { ROUTE } from '../levels/level8.js';
import { CATCH } from '../sim/tuning.js';
import { catchPhase } from '../sim/fly.js';
import { PLANE_LIFT } from './sky.js';
import { ROCKET_TAIL } from './rocket.js';
import { bevelBox } from './wear.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** 0 at `a`, 1 at `b`, smoothly; `a` and `b` may run either way. */
const smooth = (a, b, x) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const lerp = (a, b, k) => a + (b - a) * k;
const DEG = Math.PI / 180;
export const MARS_FOG = new THREE.Color('#b8704a');
const SPACE_FOG = new THREE.Color('#02030a');
const SUN = V(0.62, 0.3, -0.72).normalize();

/**
 * How the trip looks at `z`: how much of the Earth's and Mars' skies are left, warp and re-entry, and
 * where the Earth, the Moon and Mars sit in the sky (`el` up from the horizon, `az` round to the right
 * from straight ahead, `size` the angle from the middle to the edge, all in radians).
 */
export function trip(z) {
  const earthT = smooth(-30, -520, z), gone = smooth(-520, -680, z);
  const moonT = smooth(-400, -720, z);
  const marsT = smooth(-540, ROUTE.entry[0], z);
  const [w0, w1] = ROUTE.warp, [e0, e1] = ROUTE.entry;
  return {
    earthSky: 1 - smooth(-24, -120, z),
    marsSky: smooth(e0, e0 - 55, z),
    warp: smooth(w0, w0 - 30, z) * (1 - smooth(w1 + 30, w1, z)),
    entry: smooth(e0, e0 - 25, z) * (1 - smooth(e1 + 15, e1 - 5, z)),
    earth: { el: lerp(-80, -26, earthT) * DEG - gone * 0.8, az: -22 * DEG * earthT, size: lerp(1.25, 0.085, earthT ** 0.6), show: (1 - gone) * smooth(-40, -110, z) },
    moon: { el: lerp(10, 3, moonT) * DEG, az: (-10 - 52 * moonT ** 2) * DEG, size: 0.035 + 0.42 * smooth(0, 1, moonT), show: smooth(-380, -420, z) * (1 - smooth(-720, -760, z)) },
    mars: { el: lerp(-4, -40, marsT ** 1.6) * DEG, az: lerp(5, 0, marsT) * DEG, size: lerp(0.012, 1.05, marsT ** 2.4), show: smooth(-520, -560, z) * (1 - smooth(e0 + 10, e0 - 30, z)) },
  };
}

// ── The sky ───────────────────────────────────────────────────────────────
const DOME = 820;
export function createDome(sun = SUN) {
  const uniforms = { ...shared, uEarth: { value: 1 }, uMars: { value: 0 }, uWarp: { value: 0 }, uEntry: { value: 0 }, uNebula: { value: 1 }, uCloud: { value: 0 }, uSun: { value: sun } };
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `varying vec3 vD; uniform float uTime, uEarth, uMars, uWarp, uEntry, uNebula, uCloud; uniform vec3 uSun; ${NOISE} ${SKY}
      float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      vec3 stars(vec3 d) {
        vec3 c = vec3(0.0);
        for (int l = 0; l < 3; l++) {
          float sc = 110.0 + float(l) * 130.0;
          vec3 p = d * sc, i = floor(p), f = fract(p) - 0.5;
          float h = h3(i + float(l) * 17.0);
          if (h > 0.972) {
            float b = (h - 0.972) / 0.028, tw = 0.75 + 0.25 * sin(uTime * (2.0 + h * 9.0) + h * 40.0);
            c += mix(vec3(0.65, 0.78, 1.0), vec3(1.0, 0.82, 0.62), fract(h * 91.0)) * (1.0 - smoothstep(0.0, 0.22, length(f))) * b * b * 2.4 * tw;
          }
        }
        return c;
      }
      vec3 tri(vec3 d, float s) { vec3 w = abs(d); w /= w.x + w.y + w.z; return vec3(fbm(d.yz * s) * w.x + fbm(d.xz * s + 3.1) * w.y + fbm(d.xy * s + 7.3) * w.z); }
      void main() {
        vec3 d = normalize(vD);
        // Deep space: a band of the Milky Way, clouds of nebula, and stars.
        vec3 band = normalize(vec3(0.35, 0.82, -0.45));
        float m = exp(-pow(dot(d, band), 2.0) * 14.0) * uNebula;
        float dust = tri(d, 3.0).x, fine = tri(d, 9.0).x;
        vec3 c = vec3(0.004, 0.006, 0.02);
        c += vec3(0.32, 0.26, 0.42) * m * smoothstep(0.3, 0.8, dust) * (0.5 + fine);
        c -= vec3(0.12, 0.1, 0.12) * m * smoothstep(0.55, 0.75, fine); // dark lanes
        float neb = smoothstep(0.5, 0.85, tri(d * 1.0 + 0.3, 1.6).x);
        c += mix(vec3(0.35, 0.06, 0.4), vec3(0.03, 0.3, 0.42), smoothstep(0.3, 0.7, tri(d, 2.4).x)) * neb * 0.55 * uNebula;
        c += stars(d) * (1.0 + m * 1.5);
        // The sun: a white-hot disc and a wide glow.
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.92, 0.8) * (smoothstep(0.9995, 0.99975, s) * 6.0 + pow(s, 600.0) * 1.5 + pow(s, 30.0) * 0.18);
        c = max(c, 0.0);
        // Still under the Earth's sky, with the aurora.
        c = mix(c, skyColor(d, uTime, true), uEarth);
        // Under the Martian sky: butterscotch at the horizon, dusky overhead, and a blue glow round the sun.
        float h = max(d.y, 0.0);
        vec3 mars = mix(vec3(0.86, 0.56, 0.36), vec3(0.42, 0.24, 0.2), smoothstep(0.0, 0.55, h));
        mars = mix(mars, vec3(0.6, 0.36, 0.26), smoothstep(0.45, 0.75, fbm(vec2(atan(d.x, -d.z) * 3.0 + uTime * 0.01, h * 6.0))) * 0.35);
        mars += vec3(0.4, 0.62, 0.95) * pow(s, 18.0) * 0.6 + vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, s) * 2.0;
        mars += stars(d) * 0.08 * smoothstep(0.3, 0.9, h);
        // Below the horizon, the red desert far beneath him: dunes, dark rock and craters, fading into the haze.
        if (d.y < 0.0) {
          vec2 g = d.xz / max(-d.y, 0.02) * 0.6;
          float n = fbm(g * 0.5), m = fbm(g * 2.3 + 5.0);
          vec3 ground = mix(vec3(0.62, 0.3, 0.16), vec3(0.85, 0.5, 0.28), n);
          ground = mix(ground, vec3(0.32, 0.14, 0.08), smoothstep(0.55, 0.72, m) * 0.8);
          ground *= 0.85 + 0.3 * smoothstep(0.3, 0.7, fbm(g * 6.0));
          mars = mix(ground, mars, smoothstep(-0.28, 0.0, d.y));
        }
        c = mix(c, mars, uMars);
        // Coming in hot: a glow of fire ahead and streaks of flame rushing past at the edges.
        float fore = max(-d.z, 0.0);
        float a2 = atan(d.y, d.x);
        float flame = smoothstep(0.55, 0.9, noise(vec2(a2 * 30.0, uTime * 9.0 - fore * 6.0))) * (1.0 - smoothstep(0.6, 0.95, fore)) * smoothstep(0.0, 0.4, fore);
        c += uEntry * (vec3(1.0, 0.45, 0.1) * pow(fore, 6.0) * 1.6 + vec3(1.0, 0.6, 0.2) * flame * 1.2);
        // At warp the stars ahead smear into streaks.
        float ahead = max(-d.z, 0.0);
        float ray = noise(vec2(atan(d.y, d.x) * 60.0, 0.0)) * noise(vec2(atan(d.y, d.x) * 23.0, 3.0));
        c += vec3(0.45, 0.6, 1.0) * uWarp * smoothstep(0.5, 0.95, ray) * (1.0 - smoothstep(0.55, 0.98, ahead)) * smoothstep(0.1, 0.5, ahead) * 1.4;
        c += vec3(0.4, 0.5, 1.0) * uWarp * pow(ahead, 40.0) * 2.0;
        c = mix(c, vec3(0.21, 0.29, 0.42) * (0.75 + 0.5 * fbm(vec2(atan(d.x, -d.z) * 2.0, d.y * 3.0 + uTime * 1.6))), uCloud);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(DOME, 64, 40), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return { mesh: s, uniforms };
}

/** How much bigger than the Earth the glow of its air reaches. */
const AIR = 1.09;
/** A planet, lit by the sun, with a glowing rim of air. `kind` 0 Earth, 1 Moon, 2 Mars. */
export function createPlanet(kind, sun = SUN) {
  const uniforms = { ...shared, uSun: { value: sun }, uKind: { value: kind }, uShow: { value: 1 }, uRound: { value: 0 }, uMap: { value: kind ? null : earthTexture() } };
  const m = new THREE.ShaderMaterial({
    fog: false, transparent: true, depthWrite: false, uniforms,
    vertexShader: /* glsl */ `varying vec3 vN, vW, vL; flat varying vec3 vX, vY, vZ, vMid; uniform float uRound, uKind;
      void main() {
        vL = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position * (uKind < 0.5 && uRound > 0.5 ? ${AIR.toFixed(3)} : 1.0), 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        vX = normalize(modelMatrix[0].xyz); vY = normalize(modelMatrix[1].xyz); vZ = normalize(modelMatrix[2].xyz); vMid = modelMatrix[3].xyz;
        // A lens pulls a ball near the edge of the picture into an egg. With uRound it's drawn as if it were in the middle, then
        // moved to its place, so it's a circle wherever it is.
        vec3 mid = (viewMatrix * vec4(modelMatrix[3].xyz, 1.0)).xyz;
        if (uRound > 0.5 && mid.z < -0.1 * length(mid)) {
          vec3 d = normalize(mid), a = vec3(d.y, -d.x, 0.0); float c = -d.z;
          vec3 o = mat3(viewMatrix) * (w.xyz - modelMatrix[3].xyz);
          o = o * c + cross(a, o) * -1.0 + a * dot(a, o) / (1.0 + c);
          vec4 at = projectionMatrix * vec4(mid, 1.0), q = projectionMatrix * vec4(o + vec3(0.0, 0.0, -length(mid)), 1.0);
          gl_Position = vec4((q.xy / q.w + at.xy / at.w) * q.w, q.zw);
        }
      }`,
    fragmentShader: /* glsl */ `varying vec3 vN, vW, vL; flat varying vec3 vX, vY, vZ, vMid; uniform float uTime, uKind, uShow, uRound; uniform vec3 uSun; ${NOISE}
      float tri(vec3 d, float s) { vec3 w = pow(abs(d), vec3(4.0)); w /= w.x + w.y + w.z; return fbm(d.yz * s) * w.x + fbm(d.xz * s + 3.1) * w.y + fbm(d.xy * s + 7.3) * w.z; }
      ${EARTH}
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW), l = vL;
        float r = 0.0, soft = 0.0;
        if (uKind < 0.5 && uRound > 0.5) {
          // Seen whole, the ball drawn is a little bigger than the Earth, to leave room round it for the glow of its air.
          v = normalize(cameraPosition - vMid);
          vec3 s = (n - v * dot(n, v)) * ${AIR.toFixed(3)}; r = length(s); soft = fwidth(r);
          n = normalize(s + v * sqrt(max(1.0 - r * r, 0.0)));
          l = normalize(transpose(mat3(vX, vY, vZ)) * n);
        }
        float sun = dot(n, uSun), lit = smoothstep(-0.15, 0.35, sun);
        float rim = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 3.0);
        vec3 col, air; float night = 0.0;
        if (uKind < 0.5) {
          air = vec3(0.0); col = vec3(0.0);
        } else if (uKind < 1.5) {
          float maria = smoothstep(0.45, 0.6, tri(l, 1.6));
          col = mix(vec3(0.68, 0.67, 0.64), vec3(0.32, 0.32, 0.33), maria);
          float cr = tri(l, 14.0);
          col *= 0.8 + 0.4 * smoothstep(0.35, 0.65, cr) - 0.25 * smoothstep(0.66, 0.7, cr);
          air = vec3(0.0);
        } else {
          col = mix(vec3(0.62, 0.26, 0.11), vec3(0.83, 0.47, 0.24), tri(l, 3.0));
          col = mix(col, vec3(0.3, 0.13, 0.08), smoothstep(0.55, 0.68, tri(l, 1.8)) * 0.8);
          float canyon = (1.0 - smoothstep(0.0, 0.012, abs(l.y - 0.05 + 0.08 * tri(l, 4.0)))) * (1.0 - smoothstep(0.0, 0.2, abs(l.z)));
          col = mix(col, vec3(0.25, 0.1, 0.06), canyon);
          col = mix(col, vec3(0.97, 0.93, 0.9), smoothstep(0.86, 0.9, abs(l.y) + 0.04 * tri(l, 10.0)));
          air = vec3(1.0, 0.6, 0.45);
        }
        vec3 c = col * (0.03 + 1.05 * lit) + vec3(1.0, 0.8, 0.45) * night * (1.0 - lit);
        c += air * rim * (0.25 + 1.4 * smoothstep(-0.3, 0.4, sun));
        // The very edge fades over a pixel, so it's a clean line.
        float edge = dot(n, v);
        if (uKind < 0.5) {
          c = earth(l, n, v, uSun);
          if (uRound > 0.5) {
            float in0 = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r), far = clamp((r - 1.0) / ${(AIR - 1).toFixed(3)}, 0.0, 1.0);
            float glow = exp(-far * 5.0) * (1.0 - far) * smoothstep(-0.25, 0.5, dot(n, uSun)) * 0.75;
            gl_FragColor = vec4(mix(vec3(0.3, 0.58, 1.0), c, in0), uShow * max(in0, glow));
            return;
          }
        }
        gl_FragColor = vec4(c, uShow * (uRound > 0.5 ? smoothstep(0.0, max(0.03, fwidth(edge)), edge) : 1.0));
      }`,
  });
  const p = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), m);
  p.frustumCulled = false;
  p.renderOrder = -9;
  return { mesh: p, uniforms };
}
/** Put a planet `dist` away in direction (el, az), big enough to fill `size` radians. */
export function place(mesh, o, dist) {
  const d = V(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), -Math.cos(o.az) * Math.cos(o.el));
  mesh.position.copy(d.multiplyScalar(dist));
  mesh.scale.setScalar(dist * Math.sin(Math.min(o.size, 1.4)));
  mesh.visible = o.show > 0.005;
  mesh.material.uniforms.uShow.value = o.show;
}

// ── Rock ──────────────────────────────────────────────────────────────────
const rockMaterial = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0.05, flatShading: true, vertexColors: true });
/** A lumpy rock: an icosphere pushed in and out. */
export function rockGeometry(rng, r, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position, c = [];
  const sx = 0.75 + rng() * 0.5, sy = 0.65 + rng() * 0.5, sz = 0.75 + rng() * 0.5, seed = rng() * 10;
  for (let i = 0; i < p.count; i++) {
    const v = V(p.getX(i), p.getY(i), p.getZ(i));
    const n = v.clone().normalize();
    const bump = 1 + 0.22 * Math.sin(n.x * 5 + seed) * Math.cos(n.y * 4 - seed) + 0.12 * Math.sin(n.z * 9 + seed * 2);
    v.multiplyScalar(bump).multiply(V(sx, sy, sz));
    p.setXYZ(i, v.x, v.y, v.z);
    const k = 0.75 + 0.35 * Math.sin(n.y * 7 + seed) * 0.5 + rng() * 0.15;
    c.push(k, k, k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

/** Asteroids where the sim has tall pillars: a stack of rocks, tumbling slowly, from the bottom of the lane to the top. */
function createAsteroid(o, rng, mat) {
  const g = new THREE.Group();
  const n = Math.max(1, Math.round(o.h / 7));
  for (let i = 0; i < n; i++) {
    const r = o.r * (0.85 + rng() * 0.45);
    const m = new THREE.Mesh(rockGeometry(rng, r), mat);
    m.position.set((rng() - 0.5) * o.r * 0.6, ((i + 0.5) / n) * o.h - 0.5, (rng() - 0.5) * o.r * 0.6);
    m.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    m.userData.spin = V((rng() - 0.5) * 0.4, (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.4);
    m.castShadow = true;
    g.add(m);
  }
  g.position.set(o.x, 0, o.z);
  return g;
}

// ── The launch pad ────────────────────────────────────────────────────────
function createPad(x, z, y) {
  const g = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: '#8d939c', roughness: 0.85 });
  const red = new THREE.MeshStandardMaterial({ color: '#c8322a', roughness: 0.5, metalness: 0.3 });
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.35, metalness: 0.8 });
  const lamp = new THREE.MeshStandardMaterial({ color: '#ffe8b0', emissive: '#ffd27a', emissiveIntensity: 3 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 0.8, 8), concrete);
  base.position.y = 0.2;
  g.add(base);
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Mesh(bevelBox(1.2, 0.05, 0.4), i % 2 ? red : new THREE.MeshStandardMaterial({ color: '#f2e9d8', roughness: 0.6 }));
    const a = (i / 8) * Math.PI * 2;
    s.position.set(Math.cos(a) * 4.1, 0.63, Math.sin(a) * 4.1);
    s.rotation.y = -a;
    g.add(s);
  }
  // The gantry: a lattice tower with a swing arm, and lights up its side.
  const tower = new THREE.Group();
  for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
    const leg = new THREE.Mesh(bevelBox(0.16, 13, 0.16), red);
    leg.position.set(dx, 6.5, dz);
    tower.add(leg);
  }
  for (let h = 1; h < 13; h += 1.4)
    for (const [w, d, rx] of [[1.6, 0.1, 0], [0.1, 1.6, 0]]) {
      const b = new THREE.Mesh(bevelBox(w, 0.1, d), red);
      b.position.y = h;
      b.rotation.x = rx;
      tower.add(b);
    }
  const arm = new THREE.Mesh(bevelBox(3, 0.3, 0.6), steel);
  arm.position.set(-1.9, 9.5, 0);
  tower.add(arm);
  for (let h = 2; h < 13; h += 3) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lamp);
    l.position.set(-0.8, h, 0.8);
    tower.add(l);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff3a2a', emissive: '#ff2a1a', emissiveIntensity: 4 }));
  beacon.position.y = 13.3;
  tower.add(beacon);
  tower.position.set(5.2, 0.6, 0);
  g.add(tower);
  // Flood lights on poles round the pad.
  for (const a of [0.7, 2.4, 4, 5.5]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 6), steel);
    pole.position.set(Math.cos(a) * 9, 3, Math.sin(a) * 9);
    const head = new THREE.Mesh(bevelBox(0.8, 0.4, 0.3), lamp);
    head.position.set(Math.cos(a) * 9, 6.1, Math.sin(a) * 9);
    head.lookAt(0, 0, 0);
    g.add(pole, head);
  }
  g.position.set(x, y - 0.2, z);
  g.userData.beacon = beacon;
  return g;
}

// ── Mars ──────────────────────────────────────────────────────────────────
function valueNoise(x, z) {
  const h = (i, j) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
  return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), w);
}
export const fbm2 = (x, z) => valueNoise(x, z) * 0.5 + valueNoise(x * 2.1, z * 2.1) * 0.3 + valueNoise(x * 4.3, z * 4.3) * 0.2;

/** The red plain: dusty orange where he walks, darker rock, and the rise of the hills on either side. */
function createMarsGround(level) {
  const relief = { h: 0, crater: 0, rim: 0, lift: 0 };
  const land = level.land[1];
  const zMax = land.zMax + 4, zMin = land.zMin - 60, w = 320, d = zMax - zMin;
  const geo = new THREE.PlaneGeometry(w, d, 260, Math.round(d / 1.1));
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, (zMax + zMin) / 2);
  const p = geo.attributes.position, col = [];
  const a = new THREE.Color('#c4673a'), b = new THREE.Color('#8a3d22'), c = new THREE.Color('#e3a06a'), dark = new THREE.Color('#5a2716');
  const out = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let h = Math.max(0.2, landHeight(level, x, z));
    const side = Math.max(0, Math.abs(x) - 30);
    h += side * side * 0.004 * (0.6 + fbm2(x * 0.03, z * 0.03)) + fbm2(x * 0.15, z * 0.15) * 0.5 * Math.min(1, side / 10);
    if (z > land.zMax - 2) h = lerp(h, -2, clamp01((z - land.zMax + 2) / 6));
    p.setY(i, h);
    const n = fbm2(x * 0.07, z * 0.07), m = fbm2(x * 0.4 + 9, z * 0.4);
    out.copy(a).lerp(b, n).lerp(c, Math.max(0, m - 0.55) * 1.6).lerp(dark, Math.max(0, n - 0.62) * 1.5);
    // Craters: dark, rocky floors and pale dust thrown up round their rims. Pale crests and shaded hollows on the dunes.
    marsRelief(level, x, z, relief);
    const dune = relief.h - relief.lift;
    out.lerp(dark, relief.crater * 0.55).lerp(c, relief.rim * 0.45);
    out.lerp(c, clamp01(dune * 0.35) * 0.4).lerp(b, clamp01(-dune * 0.4) * 0.35);
    col.push(out.r, out.g, out.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }));
  m.receiveShadow = true;
  return m;
}
/** Bands of lighter and darker rock up the side, as on a real mesa. Every rock material here reads vertex colours. */
function strata(geo, seed) {
  const p = geo.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 0.78 + 0.14 * Math.sin(y * 0.9 + seed) + 0.08 * Math.sin(y * 3.1 + seed * 2);
    c.push(k, k * 0.96, k * 0.92);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return geo;
}
/** Mesas and spires of red rock out on the plain, and pebbles strewn about. */
function createMarsRocks(level, rng) {
  const g = new THREE.Group(), mat = rockMaterial('#9a4a2c'), far = rockMaterial('#7a3a24');
  const land = level.land[1];
  for (let z = land.zMax - 20; z > land.zMin - 60; z -= 18 + rng() * 14)
    for (const s of [-1, 1]) {
      const x = s * (34 + rng() * 60), h = 8 + rng() ** 2 * 30;
      const m = new THREE.Mesh(strata(bergGeometry(rng, h * (0.8 + rng()), h, h * (0.7 + rng() * 0.6), 0.55 + rng() * 0.4), z), rng() < 0.5 ? mat : far);
      // Down into the ground, lowest under its foot, so it never stands on a crater's slope in mid-air.
      let low = Infinity;
      for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) low = Math.min(low, landHeight(level, x + u * h * 0.4, z + v * h * 0.4));
      m.position.set(x, Math.min(-1, low - 1.5), z);
      m.rotation.y = rng() * 6;
      m.castShadow = true;
      g.add(m);
    }
  // Far ranges.
  // Far ranges, well off to the sides and beyond the end, never across the way he flies in.
  for (let i = 0; i < 26; i++) {
    const h = 40 + rng() * 70, side = i % 2 ? 1 : -1, end = i >= 22;
    const m = new THREE.Mesh(strata(bergGeometry(rng, h * 2.2, h, h * 1.8, 0.35 + rng() * 0.3), i), far);
    if (end) m.position.set((i - 23.5) * 90, -3, land.zMin - 160 - rng() * 60);
    else m.position.set(side * (170 + rng() * 140), -3, land.zMax + 60 - (Math.floor(i / 2) / 11) * (land.zMax - land.zMin + 200));
    g.add(m);
  }
  // Pebbles.
  const pebble = new THREE.InstancedMesh(rockGeometry(rng, 0.35, 0), mat, 420), o = new THREE.Object3D();
  for (let i = 0; i < pebble.count; i++) {
    const x = (rng() - 0.5) * 70, z = land.zMax - rng() * (land.zMax - land.zMin);
    o.position.set(x, Math.max(0.2, landHeight(level, x, z)) - 0.05, z);
    o.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    o.scale.setScalar(0.4 + rng() ** 3 * 2.6);
    o.updateMatrix();
    pebble.setMatrixAt(i, o.matrix);
  }
  pebble.receiveShadow = pebble.castShadow = true;
  compact(g);
  g.add(pebble);
  return g;
}
/** The martians' base: glass domes lit from inside, radio masts with winking lights and a radar dish that turns. */
function createBase(level, rng) {
  const g = new THREE.Group(), blink = [];
  const metal = new THREE.MeshStandardMaterial({ color: '#b9c2cc', roughness: 0.3, metalness: 0.85 });
  const glass = new THREE.MeshStandardMaterial({ color: '#7cf2b0', emissive: '#2bdc8a', emissiveIntensity: 0.9, roughness: 0.1, transparent: true, opacity: 0.55 });
  const glow = new THREE.MeshStandardMaterial({ color: '#9dff7a', emissive: '#7dff4a', emissiveIntensity: 5 });
  const ground = (x, z) => Math.max(0.2, landHeight(level, x, z));
  for (const [x, z, r] of [[-26, -1610, 6], [27, -1640, 7.5], [-30, -1700, 9], [25, -1725, 5], [-24, -1800, 7], [28, -1860, 8], [-27, -1905, 6]]) {
    const y = ground(x, z);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    dome.position.set(x, y, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.35, 8, 40), metal);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, y + 0.2, z);
    g.add(dome, rim);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rng(), w = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), glow);
      w.position.set(x + Math.cos(a) * r * 0.97, y + 0.9, z + Math.sin(a) * r * 0.97);
      g.add(w);
    }
  }
  for (const [x, z, h] of [[-20, -1570, 16], [21, -1690, 20], [-21, -1760, 14], [22, -1890, 18]]) {
    const y = ground(x, z);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.35, h, 6), metal);
    mast.position.set(x, y + h / 2, z);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff4a3a', emissive: '#ff2a1a', emissiveIntensity: 4 }));
    tip.position.set(x, y + h + 0.3, z);
    blink.push(tip);
    g.add(mast, tip);
  }
  const dish = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 10, 0, Math.PI * 2, 0, 1.1), metal);
  bowl.material.side = THREE.DoubleSide;
  bowl.rotation.x = -Math.PI / 2 + 0.6;
  bowl.position.y = 6;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.6, 6, 8), metal);
  stem.position.y = 3;
  dish.add(bowl, stem);
  dish.position.set(30, ground(30, -1760), -1760);
  g.add(dish);
  return { group: g, blink, dish };
}

// ── The catching tower ────────────────────────────────────────────────────
/** Where the tower's arms close on the rocket: the hull just below his seat, with the rocket hanging caught. */
export const armHeight = (ground) => ground + CATCH.hang + PLANE_LIFT + 0.6 + ROCKET_TAIL - 1.2 - 1.1;
/**
 * A lattice tower with two great arms that swing shut on the rocket as it comes down, SpaceX's "chopsticks".
 * `close(k)`: 0 the arms wide open, 1 shut on the hull.
 */
function createCatchTower(level) {
  const C = level.catch, g = new THREE.Group();
  const ground = landHeight(level, C.x, C.z), tx = C.x + C.tower, H = 34, w = 2.6;
  const steel = new THREE.MeshStandardMaterial({ color: '#4a4f58', roughness: 0.55, metalness: 0.7 });
  const pale = new THREE.MeshStandardMaterial({ color: '#8d939c', roughness: 0.45, metalness: 0.75 });
  const hazard = new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.5, metalness: 0.2 });
  const red = new THREE.MeshStandardMaterial({ color: '#ff4a3a', emissive: '#ff2a1a', emissiveIntensity: 5 });
  const white = new THREE.MeshStandardMaterial({ color: '#fff4d8', emissive: '#ffd890', emissiveIntensity: 1.1 });
  const beam = (a, b, t, mat) => {
    const d = b.clone().sub(a), m = new THREE.Mesh(bevelBox(t, t, d.length()), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.lookAt(b);
    return m;
  };
  const tower = new THREE.Group();
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [(a * w) / 2, (b * w) / 2]);
  for (const [x, z] of corners) tower.add(beam(V(x, 0, z), V(x, H, z), 0.32, steel));
  // Cross bracing up every face, and a floor at each level.
  for (let y = 0; y < H - 0.1; y += 3.4)
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = corners[i], [x1, z1] = corners[(i + 1) % 4];
      tower.add(beam(V(x0, y, z0), V(x1, y + 3.4, z1), 0.12, steel), beam(V(x1, y, z1), V(x0, y + 3.4, z0), 0.12, steel), beam(V(x0, y, z0), V(x1, y, z1), 0.16, steel));
    }
  // A footing, and red lights winking at the top.
  const foot = new THREE.Mesh(bevelBox(w + 2.2, 0.8, w + 2.2), new THREE.MeshStandardMaterial({ color: '#6a6e74', roughness: 0.9 }));
  foot.position.y = 0.1;
  tower.add(foot);
  const blink = [];
  for (const [x, z] of corners) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), red);
    l.position.set(x, H + 0.2, z);
    tower.add(l);
    blink.push(l);
  }
  tower.position.set(tx, ground - 0.3, C.z);
  g.add(tower);

  // The carriage that holds the arms, round the tower at their height.
  const ay = armHeight(ground);
  const carriage = new THREE.Mesh(bevelBox(w + 0.8, 1.6, w + 0.8), pale);
  carriage.position.set(tx, ay, C.z);
  g.add(carriage);
  // The two arms: long trusses hinged on the tower's face, with yellow pads to cradle the hull.
  const hingeX = tx - w / 2 - 0.3, L = hingeX - C.x + 2.6, gap = 1.12;
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, ay, C.z + s * gap);
    const arm = new THREE.Group();
    for (const y of [-0.45, 0.45]) arm.add(beam(V(0, y, 0), V(-L, y * 0.6, 0), 0.22, pale));
    for (let x = 0; x < L - 0.6; x += 0.9) arm.add(beam(V(-x, -0.45, 0), V(-x - 0.9, 0.45 * 0.6, 0), 0.08, pale));
    const pad = new THREE.Mesh(bevelBox(1.6, 0.9, 0.22), hazard);
    pad.position.set(-(hingeX - C.x), 0, -s * 0.16);
    arm.add(pad);
    const lamp = new THREE.Mesh(bevelBox(L * 0.8, 0.06, 0.06), white);
    lamp.position.set(-L * 0.45, 0.62, 0);
    arm.add(lamp);
    pivot.add(arm);
    g.add(pivot);
    return { pivot, s };
  });
  const open = 0.75;
  let shut = 0;
  return {
    group: g, blink, top: ground + H,
    close(k) {
      shut = k;
      // Each swings out away from the rocket to open (a turn about y moves an arm's tip toward its own side).
      for (const { pivot, s } of arms) pivot.rotation.y = s * open * (1 - k);
    },
    get shut() { return shut; },
  };
}

// ── The base, where he can smash it ──────────────────────────────────────
/** Materials shared by the base's buildings. */
function buildingKit() {
  return {
    metal: new THREE.MeshStandardMaterial({ color: '#b9c2cc', roughness: 0.3, metalness: 0.85 }),
    dark: new THREE.MeshStandardMaterial({ color: '#3a3f48', roughness: 0.5, metalness: 0.6 }),
    stripe: new THREE.MeshStandardMaterial({ color: '#e8b43a', roughness: 0.5, metalness: 0.2 }),
    glow: new THREE.MeshStandardMaterial({ color: '#9dff7a', emissive: '#7dff4a', emissiveIntensity: 5 }),
    red: new THREE.MeshStandardMaterial({ color: '#ff4a3a', emissive: '#ff2a1a', emissiveIntensity: 4 }),
  };
}
/** A dome of green glass on a metal rim, a radio mast with a red light, or a striped fuel tank. */
function createBuilding(o, kit) {
  const g = new THREE.Group();
  if (o.look === 'dome') {
    const glass = new THREE.Mesh(new THREE.SphereGeometry(o.r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7cf2b0', emissive: '#2bdc8a', emissiveIntensity: 0.9, roughness: 0.1, transparent: true, opacity: 0.55 }));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(o.r, 0.22, 8, 36), kit.metal);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.15;
    // Ribs over the glass, and a green glow inside.
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(o.r * 1.005, 0.06, 6, 30, Math.PI), kit.metal);
      rib.rotation.y = (i / 4) * Math.PI;
      g.add(rib);
    }
    const core = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.25, o.r * 0.32, o.r * 0.7, 12), kit.glow);
    core.position.y = o.r * 0.35;
    g.add(glass, rim, core);
    g.userData.glass = glass;
  } else if (o.look === 'mast') {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, o.h, 6), kit.metal);
    mast.position.y = o.h / 2;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.5, 8), kit.dark);
    foot.position.y = 0.25;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), kit.red);
    tip.position.y = o.h + 0.2;
    for (const y of [0.45, 0.7]) {
      const bar = new THREE.Mesh(bevelBox(1.4 - y, 0.06, 0.06), kit.metal);
      bar.position.y = o.h * y;
      g.add(bar);
    }
    g.add(mast, foot, tip);
  } else {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.85, o.r * 0.85, o.h * 0.8, 16), kit.metal);
    body.position.y = o.h * 0.45;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), kit.metal);
    cap.position.y = o.h * 0.85;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.87, o.r * 0.87, o.h * 0.14, 16), kit.stripe);
    band.position.y = o.h * 0.45;
    const light = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.88, o.r * 0.88, 0.08, 16), kit.glow);
    light.position.y = o.h * 0.68;
    g.add(body, cap, band, light);
  }
  return g;
}

// ── Warp streaks ──────────────────────────────────────────────────────────
function createStreaks(rng) {
  const n = 700, pos = new Float32Array(n * 6), seeds = [];
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, r = 5 + rng() ** 0.6 * 60;
    seeds.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.75, z: -rng() * 260, len: 8 + rng() * 30 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: '#9fc4ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 5;
  return { lines, seeds, pos };
}

/** How far the sea has dropped away under the rocket, 0 to 1, with him at `z`. */
export const seaDrop = (z) => smooth(ROUTE.launch - 12, ROUTE.launch - 110, z) ** 1.5;

// ── The world ─────────────────────────────────────────────────────────────
export function createSpace(scene, source) {
  const level = buildWorld(source);
  const root = new THREE.Group();
  scene.add(root);
  const rng = createRng(88);
  const dome = createDome(), sky = new THREE.Group();
  // Mars is lit from over his shoulder, so the side he flies down to is the sunny one.
  const earth = createPlanet(0), moon = createPlanet(1), mars = createPlanet(2, V(0.35, 0.55, 0.75).normalize());
  sky.add(dome.mesh, earth.mesh, moon.mesh, mars.mesh);
  // Phobos and Deimos, small and quick, over Mars.
  const moons = [0.6, 0.35].map((s, i) => {
    const m = new THREE.Mesh(rockGeometry(createRng(5 + i), 1, 2), new THREE.MeshBasicMaterial({ color: '#b39a8a', fog: false, transparent: true, opacity: 0 }));
    m.scale.setScalar(s * 9);
    m.renderOrder = -8;
    sky.add(m);
    return m;
  });
  root.add(sky);

  // Ice under the pad, and Mars at the far end.
  const ice = createTerrain({ ...level, land: [level.land[0]] });
  const padY = Math.max(0.6, landHeight(level, level.board.x, level.board.z));
  const pad = createPad(level.board.x, level.board.z, padY);
  const marsGround = createMarsGround(level), marsRocks = createMarsRocks(level, rng), base = createBase(level, rng);
  const marsWorld = new THREE.Group();
  marsWorld.add(marsGround, marsRocks, base.group);
  const tower = level.catch ? createCatchTower(level) : null;
  if (tower) {
    tower.close(0);
    marsWorld.add(tower.group);
  }
  // The sea round the pad, washing against the ice and the pad's legs.
  const fogColor = FOG.clone(), shore = new Shore({ x0: -110, x1: 110, z0: -110, z1: 60 }), sea = createWater(level, shore, fogColor);
  sea.material.transparent = true;
  sea.renderOrder = -1; // under the smoke
  pad.traverse((m) => m.isMesh && shore.add(m.id, m));
  shore.drawAll((x, z) => landHeight(level, x, z));
  root.add(ice, pad, sea, marsWorld);
  const pools = new LavaPools(level);
  marsWorld.add(pools.group);

  // The asteroids and the red boulders: the sim's blocks.
  // What breaks here is red rock.
  const shards = new Shards(340, { color: '#a4502e', roughness: 0.95 });
  root.add(shards.mesh);
  const asteroid = rockMaterial('#6f665e'), boulder = rockMaterial('#9c4a2a'), kit = buildingKit();
  const blocks = new Map(), tumbling = [];
  for (const o of level.obstacles) {
    let mesh;
    if (o.kind === 'berg') {
      mesh = createAsteroid({ ...o, h: Math.min(o.h, 34) }, rng, asteroid);
      tumbling.push(mesh);
    } else {
      mesh = o.look === 'dome' || o.look === 'mast' || o.look === 'tank' ? createBuilding(o, kit) : new THREE.Mesh(strata(bergGeometry(rng, o.w, o.h * 0.8, o.d, 0.6), o.z), boulder);
      mesh.position.set(o.x, Math.max(0.2, landHeight(level, o.x, o.z)) - (o.look === 'rock' || !o.look ? 0.3 : 0.05), o.z);
      mesh.rotation.y = rng() * 6;
      mesh.traverse((q) => (q.castShadow = q.receiveShadow = true));
    }
    root.add(mesh);
    blocks.set(o.id, { mesh, x: o.x, z: o.z, y: mesh.position.y, shake: 0, hp: o.maxHp, maxHp: o.maxHp, look: o.look ?? 'rock', belt: o.kind === 'berg', tilt: [rng() - 0.5, rng() - 0.5] });
  }
  // The rest of the belt, out of reach on either side, above and below.
  const [b0, b1] = ROUTE.belt;
  const field = new THREE.InstancedMesh(rockGeometry(rng, 1, 1), asteroid, 260), o3 = new THREE.Object3D();
  for (let i = 0; i < field.count; i++) {
    const s = rng() < 0.5 ? -1 : 1;
    o3.position.set(s * (30 + rng() * 160), -40 + rng() * 90, lerp(b0 + 40, b1 - 40, rng()));
    o3.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    o3.scale.setScalar(1 + rng() ** 3 * 14);
    o3.updateMatrix();
    field.setMatrixAt(i, o3.matrix);
  }
  root.add(field);
  const streaks = createStreaks(rng);
  root.add(streaks.lines);

  const den = createDen(level.home, Math.max(0.6, landHeight(level, level.home.x, level.home.z)));
  root.add(den);
  // Its lamp stays when the den is put away: hiding one has every material built again, just as he lands.
  const lamps = [];
  den.traverse((o) => o.isLight && lamps.push(o));
  for (const l of lamps) root.attach(l);

  const hemi = new THREE.HemisphereLight('#c9d8f0', '#40506a', 1.2);
  const sun = new THREE.DirectionalLight('#fff1dc', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  const fill = new THREE.DirectionalLight('#7aa8ff', 0.8);
  root.add(hemi, sun, sun.target, fill, fill.target);

  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, laneHalf(level, e.gateZ), 120 + i));
  gates.forEach((g) => {
    g.group.position.y = Math.max(0.2, landHeight(level, 0, g.z)) - 0.6;
    root.add(g.group);
  });

  const o = V(), tmp = new THREE.Color();
  const cold = new THREE.Color('#c9d8f0'), white = new THREE.Color('#fff4e6'), warm = new THREE.Color('#ffc89a');
  let hazy = true;
  const env = {
    root, gates, shards, ice: asteroid, blocks, sea: false, space: true, dust: '#c4673a', fog: 0.0105, fogColor,
    trip: trip(level.start.z),
    warmIce: () => new THREE.Mesh(strata(new THREE.BoxGeometry(1, 1, 1), 0), asteroid),
    syncIce(world, dt) {
      const live = new Map(world.obstacles.map((q) => [q.id, q]));
      for (const [id, b] of blocks) {
        const q = live.get(id);
        b.mesh.visible = !!q && !(b.belt && hazy);
        if (!q) continue;
        if (q.hp < b.hp) b.shake = 1;
        b.hp = q.hp;
        b.shake = Math.max(0, b.shake - dt * 5);
        b.mesh.position.x = b.x + (Math.random() - 0.5) * b.shake * (b.look === 'mast' ? 0.25 : 0.1);
        // The more it's hit, the more it crumbles: a rock wears down and leans, a building sags and lists.
        const worn = 1 - b.hp / b.maxHp;
        if (b.look === 'rock') {
          b.mesh.scale.set(1 - worn * 0.22, 1 - worn * 0.4, 1 - worn * 0.22);
          b.mesh.rotation.x = b.tilt[0] * worn * 0.5;
          b.mesh.rotation.z = b.tilt[1] * worn * 0.5;
        } else if (b.look === 'mast') {
          b.mesh.rotation.x = b.tilt[0] * worn * 0.35;
          b.mesh.rotation.z = b.tilt[1] * worn * 0.35;
        } else if (b.mesh.userData.glass) b.mesh.userData.glass.material.opacity = 0.55 - worn * 0.25;
      }
      pools.sync(world);
      shards.update(dt, world);
    },
    tower,
    /** The tower's arms: open until the rocket drops between them, then they swing shut on it and stay shut. */
    syncSim(sim, dt) {
      if (!tower) return;
      const c = sim.player.catching, ph = c ? catchPhase(c.t) : null;
      const want = sim.level.caughtRocket ? 1 : ph?.name === 'grab' ? Math.min(1, ph.k / 0.55) : ph && ph.name !== 'in' && ph.name !== 'drop' ? 1 : 0;
      tower.close(want);
      const on = Math.sin(shared.uTime.value * 3) > 0;
      for (const l of tower.blink) l.visible = on;
    },
    beacon: den.userData.beacon,
    setPixelScale() {},
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      const t = (this.trip = trip(camera.position.z));
      this.place = t.marsSky > 0.5 ? 'mars' : t.earthSky > 0.5 ? 'pad' : 'space';
      sky.position.copy(camera.position);
      dome.uniforms.uEarth.value = t.earthSky;
      dome.uniforms.uMars.value = t.marsSky;
      dome.uniforms.uWarp.value = t.warp;
      dome.uniforms.uEntry.value = t.entry;
      place(earth.mesh, t.earth, 600);
      place(moon.mesh, t.moon, 620);
      place(mars.mesh, t.mars, 640);
      earth.mesh.rotation.y += dt * 0.01;
      mars.mesh.rotation.y += dt * 0.006;
      moons.forEach((m, i) => {
        const a = shared.uTime.value * (i ? 0.02 : 0.05) + i * 2;
        m.position.set(Math.cos(a) * 500, 180 + i * 90, -Math.sin(a) * 200 - 400);
        m.material.opacity = t.marsSky;
        m.visible = t.marsSky > 0.01;
      });
      // The ground at either end only exists while he's near it: out in space there's nothing below.
      ice.visible = pad.visible = camera.position.z > -260;
      marsWorld.visible = den.visible = t.marsSky > 0.01 || camera.position.z < ROUTE.entry[1];
      // The sea falls away below as he climbs, fading into the globe, and the asteroids only show once he's out of the haze.
      sea.position.y = -0.12 - 420 * seaDrop(camera.position.z);
      sea.material.uniforms.uShow.value = 1 - smooth(-30, -58, camera.position.z);
      sea.visible = camera.position.z > -58;
      hazy = t.earthSky > 0.3;
      field.visible = !hazy;
      // Fog: the Earth's air, then nothing, then the dust of Mars.
      const space = 1 - Math.max(t.earthSky, t.marsSky);
      this.fog = lerp(lerp(0.0105, 0.0072, t.marsSky / Math.max(1e-3, t.marsSky + t.earthSky)), 0.0006, space);
      fogColor.copy(FOG).lerp(MARS_FOG, t.marsSky).lerp(SPACE_FOG, space);
      scene.fog.density = this.fog;
      scene.fog.color.copy(fogColor);
      // Light: cold over the ice, hard white in space, warm under the Martian dust.
      sun.color.copy(cold).lerp(white, space).lerp(warm, t.marsSky);
      sun.intensity = lerp(2.4, 3.4, space);
      hemi.intensity = lerp(1.2, 0.35, space) + t.marsSky * 0.5;
      hemi.color.copy(cold).lerp(tmp.set('#d8a080'), t.marsSky);
      hemi.groundColor.set(t.marsSky > 0.5 ? '#6a3020' : '#2a3448');
      sun.position.copy(focus).addScaledVector(SUN, 40);
      sun.target.position.copy(focus);
      fill.position.copy(focus).add(o.set(-9, 6, 14));
      fill.target.position.copy(focus);
      fill.color.set(t.marsSky > 0.5 ? '#ff9a6a' : '#7aa8ff');
      for (const m of tumbling)
        for (const r of m.children) {
          r.rotation.x += r.userData.spin.x * dt;
          r.rotation.y += r.userData.spin.y * dt;
        }
      field.rotation.y = Math.sin(shared.uTime.value * 0.01) * 0.02;
      base.dish.rotation.y += dt * 0.4;
      base.blink.forEach((b, i) => (b.visible = Math.sin(shared.uTime.value * 3 + i * 1.7) > -0.2));
      pad.userData.beacon.visible = Math.sin(shared.uTime.value * 5) > 0;
      // Warp: streaks rushing past, moving with him.
      const w = t.warp, s = streaks;
      s.lines.visible = w > 0.01;
      if (s.lines.visible) {
        s.lines.material.opacity = w;
        s.lines.position.set(camera.position.x, camera.position.y, camera.position.z);
        for (let i = 0; i < s.seeds.length; i++) {
          const q = s.seeds[i];
          q.z += dt * 320 * w;
          if (q.z > 20) q.z -= 280;
          const len = q.len * (0.3 + w);
          s.pos.set([q.x, q.y, q.z, q.x, q.y, q.z - len], i * 6);
        }
        s.lines.geometry.attributes.position.needsUpdate = true;
      }
      gates.forEach((g) => g.update(dt));
    },
  };
  return env;
}
