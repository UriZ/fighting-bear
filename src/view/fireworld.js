// Fire and Ice: a sky lit red from below, volcanoes smoking all round the horizon, lava running under the ice
// and welling up in open pools and fresh cracks.
import * as THREE from 'three';
import { weather } from './wear.js';
import { NOISE } from './environment.js';
import { shared } from './materials.js';
import { createRng } from '../sim/math.js';
import { landHeight } from '../sim/world.js';

export const FIRE_FOG = new THREE.Color('#4a2c2c');
const MAX_POOLS = 16, MAX_RIVERS = 8;

/** What the ground shader needs to glow: the rivers under the ice, and every open pool and crack. */
export const lavaGround = {
  uRivers: { value: Array.from({ length: MAX_RIVERS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uPools: { value: Array.from({ length: MAX_POOLS }, () => new THREE.Vector4(0, 0, 0, 0)) },
};
/** GLSL: `lavaGlow(p)` is how strongly lava shows through the ice at `p`: `.x` rivers and veins, `.y` the glow round pools, `.z` scorched ice at their edge. */
export const LAVA_GLSL = /* glsl */ `
  uniform vec4 uRivers[${MAX_RIVERS}];
  uniform vec4 uPools[${MAX_POOLS}];
  vec3 lavaGlow(vec2 p) {
    float g = 0.0, rim = 0.0, burnt = 0.0;
    for (int i = 0; i < ${MAX_RIVERS}; i++) {
      vec4 r = uRivers[i]; if (r.z <= 0.0) continue;
      float zc = r.x + p.x / 40.0 * r.y + sin(p.x * 0.13 + r.x) * 2.6 + sin(p.x * 0.31 + r.x * 0.7) * 1.1;
      float d = abs(p.y - zc) + (fbm(p * 0.25 + r.x) - 0.5) * 2.2;
      // Dark glassy ice over the whole width, molten threads running in the middle, streaming along it.
      float run = fbm(vec2(p.x * 0.5 - r.x - uTime * (0.9 + 0.3 * sin(r.x)), p.y * 0.8));
      float core = smoothstep(r.z * 0.3, 0.0, d) * (0.45 + 0.55 * smoothstep(0.3, 0.7, run));
      g = max(g, smoothstep(r.z, r.z * 0.4, d) * 0.6 + core * 0.4);
    }
    // A web of thin veins everywhere, brightest near the rivers.
    float v = abs(fbm(p * 0.21 + 3.0) - 0.5);
    g = max(g, smoothstep(0.035, 0.0, v) * (0.35 + 0.4 * g));
    for (int i = 0; i < ${MAX_POOLS}; i++) {
      vec4 o = uPools[i]; if (o.z <= 0.0) continue;
      float d = length(p - o.xy) - o.z;
      rim = max(rim, smoothstep(3.0, 0.0, d) * o.w);
      burnt = max(burnt, smoothstep(1.1 + fbm(p * 0.7) * 0.8, 0.0, d) * o.w);
    }
    return vec3(g, rim, burnt);
  }`;

/** Dark smoke overhead, red and orange where the volcanoes light it from below. */
export function createFireSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared },
    vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; uniform float uTime; ${NOISE}
      void main() {
        vec3 d = normalize(vD);
        float h = max(d.y, 0.0), a = atan(d.x, -d.z);
        vec3 c = mix(vec3(0.55, 0.2, 0.1), vec3(0.16, 0.06, 0.07), smoothstep(0.0, 0.22, h));
        c = mix(c, vec3(0.04, 0.025, 0.04), smoothstep(0.22, 0.8, h));
        // Rolling smoke, lit from underneath.
        float s = fbm(vec2(a * 2.2 + uTime * 0.006, h * 6.0 - uTime * 0.01));
        float s2 = fbm(vec2(a * 5.0 - uTime * 0.01, h * 14.0) + s * 2.0);
        float smoke = smoothstep(0.35, 0.75, s * 0.6 + s2 * 0.5);
        c = mix(c, mix(vec3(0.42, 0.14, 0.08), vec3(0.08, 0.05, 0.06), smoothstep(0.0, 0.35, h)), smoke * 0.75);
        // A glow low on the horizon all round.
        c += vec3(0.6, 0.18, 0.04) * exp(-h * 14.0) * (0.6 + 0.4 * s);
        // Sparks of ember drifting high up.
        vec2 sp = vec2(a * 60.0, d.y * 70.0 - uTime * 0.6);
        vec2 cell = floor(sp); vec2 f = fract(sp) - 0.5;
        c += vec3(1.0, 0.45, 0.12) * smoothstep(0.12, 0.0, length(f)) * step(0.985, hash(cell)) * smoothstep(0.05, 0.3, d.y) * 0.8;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 32), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

/** Dark rock with lava running down it in streaks from the crater, which glows. */
function rockMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#2b2321', roughness: 0.95, flatShading: true, fog: false });
  m.onBeforeCompile = (s) => {
    weather(s, { noise: false });
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vL; uniform float uTime; ${NOISE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float hf = vL.y;
        float ang = atan(vL.x, vL.z);
        float wig = fbm(vec2(ang * 3.0, hf * 4.0)) - 0.5;
        // Lava streaming down from the crater in many runs, most of them reaching the foot.
        float lanes = ang * 1.9 + wig * 0.35;
        float lane = abs(fract(lanes) - 0.5);
        float keep = step(0.2, hash(vec2(floor(lanes), 7.0)));
        float reach = 0.5 + 0.5 * hash(vec2(floor(lanes), 3.0));
        float wide = 0.03 + 0.03 * hash(vec2(floor(lanes), 5.0)) + (1.0 - hf) * 0.03;
        float flow = smoothstep(0.05, 0.0, lane - wide) * keep * smoothstep(0.98 - reach * 0.95, 0.97, hf);
        // Brighter blobs sliding down each run.
        float pulse = 0.55 + 0.75 * smoothstep(0.35, 0.8, fbm(vec2(ang * 5.0, hf * 7.0 + uTime * 0.55)));
        float crater = smoothstep(0.9, 1.0, hf);
        totalEmissiveRadiance += vec3(3.2, 0.9, 0.15) * (flow * pulse * 1.3 + crater * 1.4);
        // Haze: further down and further off it fades into the red air.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.12, 0.08), (1.0 - hf) * 0.25);`);
  };
  m.customProgramCacheKey = () => 'volcano';
  return m;
}

/** A plume of smoke: a tall open funnel, its noise scrolling up. */
function plumeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { ...shared },
    vertexShader: `varying vec2 vU; varying vec3 vN; varying vec3 vV; void main() { vU = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vU; varying vec3 vN; varying vec3 vV; uniform float uTime; ${NOISE}
      void main() {
        float n = fbm(vec2(vU.x * 5.0, vU.y * 4.0 - uTime * 0.05));
        float n2 = fbm(vec2(vU.x * 11.0 + n * 2.0, vU.y * 9.0 - uTime * 0.09));
        float edge = abs(dot(normalize(vN), normalize(vV)));
        float billow = smoothstep(0.25, 0.7, n * 0.55 + n2 * 0.55);
        float a = billow * smoothstep(0.0, 0.05, vU.y) * (1.0 - smoothstep(0.45, 1.0, vU.y)) * smoothstep(0.05, 0.6, edge);
        // Lit orange from the crater at the bottom, dark grey above.
        vec3 c = mix(vec3(0.9, 0.3, 0.08), vec3(0.11, 0.08, 0.08), smoothstep(0.0, 0.2, vU.y)) * (0.7 + 0.5 * n2);
        gl_FragColor = vec4(c, a * 0.9);
      }`,
  });
}

/** Volcanoes round the horizon, each with a glowing crater and a column of smoke. */
export function createVolcanoes(level) {
  const g = new THREE.Group(), rng = createRng(77), rock = rockMaterial(), plume = plumeMaterial();
  const far = level.home.z;
  const spots = [
    [-150, 20, 1.1], [170, -40, 1.3], [-210, -170, 1.5], [190, -210, 1.0], [-120, far - 180, 1.7], [60, far - 260, 2.1], [240, far - 60, 1.2], [-260, far + 40, 1],
    // Small cones close by on both sides, so there is always one smoking near him.
    [100, 40, 0.6], [-75, -60, 0.55], [80, -115, 0.6], [-85, -235, 0.65], [95, -300, 0.7], [-70, far - 90, 0.6],
    [-55, 10, 0.45], [60, -75, 0.5], [-60, -150, 0.5], [62, -205, 0.5], [-58, -290, 0.55], [55, far - 30, 0.5],
    [-180, -110, 1.2], [200, -120, 1.4], [-190, -260, 1.3], [230, -280, 1.5], [-200, far - 110, 1.4], [260, 60, 1.3],
    // A far range all round, the biggest of them all behind home.
    [-300, -60, 1.6], [320, -150, 1.8], [-330, -300, 2], [330, far - 150, 1.9], [-60, far - 430, 2.4], [170, far - 400, 1.8],
  ];
  for (const [x, z, k] of spots) {
    const R = 70 * k, Hh = 95 * k, pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, r = R * (1 - t) ** 1.6 + R * 0.12;
      pts.push(new THREE.Vector2(r, t * Hh));
    }
    pts.push(new THREE.Vector2(R * 0.09, Hh * 0.93));
    const geo = new THREE.LatheGeometry(pts, 30);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)), jag = 1 + 0.08 * Math.sin(a * 5 + k * 9) + 0.05 * Math.sin(a * 13 + y * 0.05) + (rng() - 0.5) * 0.06;
      p.setX(i, p.getX(i) * jag);
      p.setZ(i, p.getZ(i) * jag);
      p.setY(i, (y / Hh) * (1 + (rng() - 0.5) * 0.02));
    }
    geo.computeVertexNormals();
    const v = new THREE.Mesh(geo, rock);
    v.position.set(x, -4, z);
    v.scale.y = Hh;
    g.add(v);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.9, R * 0.1, Hh * 1.6, 24, 1, true), plume);
    s.position.set(x, Hh * 1.7, z);
    s.renderOrder = -5;
    g.add(s);
  }
  return g;
}

/** Flowing lava: dark crust that cracks open on orange-white heat, slowly turning over. */
function poolMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uLife: { value: 1 } },
    vertexShader: `varying vec2 vP; varying vec3 vW; void main() { vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vW; uniform float uTime, uLife; ${NOISE}
      void main() {
        float r = length(vP), ang = atan(vP.y, vP.x), seed = dot(floor(vW.xz * 0.05), vec2(3.1, 7.7));
        float edge = 0.88 + 0.06 * sin(ang * 3.0 + seed) + 0.04 * sin(ang * 7.0 + seed * 2.0);
        if (r > edge) discard;
        // Black crust in plates that drift and turn, split by glowing seams; molten round the rim and in the middle.
        vec2 q = vW.xz * 0.6 + vec2(uTime * 0.04, -uTime * 0.025);
        float n = fbm(q + fbm(q * 1.9 + uTime * 0.05) * 1.3);
        float n2 = fbm(q * 2.4 - uTime * 0.03 + 5.0);
        float seam = max(smoothstep(0.06, 0.0, abs(n - 0.5)), smoothstep(0.045, 0.0, abs(n2 - 0.5)) * 0.7);
        float open = smoothstep(edge - 0.22, edge - 0.04, r) + smoothstep(0.35, 0.0, r) * 0.6;
        float hot = clamp(seam + open, 0.0, 1.0);
        vec3 crust = vec3(0.06, 0.03, 0.03) + vec3(0.4, 0.07, 0.0) * smoothstep(0.3, 0.7, n2) * 0.5;
        vec3 lava = mix(vec3(1.5, 0.3, 0.03), vec3(2.6, 1.25, 0.3), seam * seam);
        vec3 c = mix(crust, lava, hot) * (0.85 + 0.15 * sin(uTime * 2.0 + n * 12.0));
        gl_FragColor = vec4(c, smoothstep(edge, edge - 0.04, r) * uLife);
      }`,
  });
}

/** One mesh for each pool or crack in the sim's list, kept in step every frame, and the ground's glow with them. */
export class LavaPools {
  constructor(level) {
    this.group = new THREE.Group();
    this.meshes = Array.from({ length: MAX_POOLS }, () => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), poolMaterial());
      m.visible = false;
      m.renderOrder = 2;
      this.group.add(m);
      return m;
    });
    (level.rivers ?? []).slice(0, MAX_RIVERS).forEach((r, i) => lavaGround.uRivers.value[i].set(r.z, r.tilt ?? 0, r.w ?? 3, 0));
  }
  sync(world) {
    const list = world.lava ?? [];
    this.meshes.forEach((m, i) => {
      const o = list[i], u = lavaGround.uPools.value[i];
      m.visible = !!o;
      if (!o) return u.set(0, 0, 0, 0);
      // Fresh cracks open fast, and cool and close again at the end.
      const k = o.crack ? Math.min(1, (6 - o.life) * 3, o.life / 1.2) : 1;
      const r = o.r * (o.crack ? 0.5 + 0.5 * k : 1) * 1.08;
      m.position.set(o.x, landHeight(world, o.x, o.z) + 0.04, o.z);
      m.scale.set(r, 1, o.crack ? r * 0.65 : r);
      m.rotation.y = o.crack ? (o.x * 7 + o.z * 3) % 6.28 : 0;
      m.material.uniforms.uLife.value = k;
      u.set(o.x, o.z, r, k);
    });
  }
}

/** The mammoth's stamp: a ring of shattered, glowing ice running out across the plain. Jump it. The lobster's is water. */
export class Shock {
  constructor(reach) {
    this.reach = reach + 2;
    this.uniforms = { uR: { value: 0 }, uFade: { value: 1 }, uSize: { value: this.reach }, uWet: { value: 0 } };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, ...this.uniforms },
        vertexShader: `varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vP; uniform float uR, uFade, uSize, uTime, uWet; ${NOISE}
          void main() {
            float d = length(vP) * uSize, a = atan(vP.y, vP.x);
            float wob = (fbm(vec2(a * 6.0, uR * 0.3)) - 0.5) * 0.9;
            float band = smoothstep(1.0, 0.0, abs(d - uR + wob));
            float behind = smoothstep(uR, uR - 4.0, d) * step(d, uR) * 0.25;
            float cracks = smoothstep(0.04, 0.0, abs(fract(a * 7.0 + fbm(vec2(d * 0.3, a * 3.0)) * 1.5) - 0.5) - 0.44) * behind * 3.0;
            cracks *= 1.0 - uWet;
            vec3 c = mix(vec3(1.0, 0.36, 0.06), vec3(0.16, 0.5, 0.62), uWet) * (band * mix(2.0, 1.1, uWet) + behind + cracks) + mix(vec3(1.0, 0.75, 0.4), vec3(0.8, 0.95, 1.0), uWet) * pow(max(band, 0.0), 6.0) * 0.6;
            gl_FragColor = vec4(c * uFade * step(d, uSize), 1.0);
          }`,
      }),
    );
    this.mesh.renderOrder = 21;
    this.mesh.visible = false;
    this.mesh.scale.setScalar(this.reach);
  }
  /** `e` is the mammoth or the lobster, or null when there is no wave running. */
  update(e, y) {
    this.mesh.visible = !!e && e.wave !== undefined;
    if (!this.mesh.visible) return;
    this.mesh.position.set(e.wx, y + 0.08, e.wz);
    this.uniforms.uR.value = e.wave;
    this.uniforms.uWet.value = e.type === 'lobster' ? 1 : 0;
    this.uniforms.uFade.value = 1 - Math.max(0, (e.wave - (this.reach - 2) * 0.75) / ((this.reach - 2) * 0.25));
  }
}
