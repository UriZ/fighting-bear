import { HEAT } from './shades.js';
import * as THREE from 'three';
import { bergGeometry, shardGeometry } from './berg.js';
import { createRng } from '../sim/math.js';
import { FLOE_TOP, buildWorld, floeRadius, landHeight, onMoon, surfaceAt } from '../sim/world.js';
import { ICE, MOON } from '../sim/tuning.js';
import { courseX, rampLift, snowHeight } from '../sim/slope.js';
import { seaHeight } from '../sim/sea.js';
import { Shore, seaLook } from './water.js';
import { compact, shared, glow } from './materials.js';
import { ball, limb, sculpt } from './sculpt.js';

export const FOG = new THREE.Color('#3d6288');
export const NOISE = /* glsl */ `
  uniform sampler2D uNoise;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float hashS(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return texture2D(uNoise, (i + f + 0.5) / 256.0).r; }
  uniform sampler2D uFbm;
  float fbm(vec2 p) { return texture2D(uFbm, p / 16.0).r; }
  float fbm0(vec2 p) { return textureLod(uFbm, p / 16.0, 0.0).r; }`;

// Cracks and holes in walkable ice: [x, z, level or radius, seed or openness].
const MAX_CRACKS = 14, MAX_HOLES = 8;
const vec4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());
const broken = { uCracks: { value: vec4s(MAX_CRACKS) }, uHoles: { value: vec4s(MAX_HOLES) } };
export const HOLES = /* glsl */ `
  uniform vec4 uHoles[${MAX_HOLES}];
  // Signed distance to the nearest ragged hole edge, negative inside.
  float holeEdge(vec2 p) {
    float e = 99.0;
    for (int i = 0; i < ${MAX_HOLES}; i++) {
      if (uHoles[i].w <= 0.0) continue;
      vec2 d = p - uHoles[i].xy; float a = atan(d.y, d.x);
      e = min(e, length(d) - uHoles[i].z * uHoles[i].w * (1.0 + 0.07 * sin(a * 5.0 + uHoles[i].x) + 0.05 * sin(a * 11.0 + uHoles[i].y)));
    }
    return e;
  }`;

// The sky is shared by the dome and the water reflection.
export const SKY = /* glsl */ `
  vec3 skyAround(float a, float h, float t, bool rich) {
    vec3 c = mix(vec3(0.07, 0.15, 0.25), vec3(0.014, 0.04, 0.105), smoothstep(0.0, 0.3, h));
    c = mix(c, vec3(0.004, 0.012, 0.04), smoothstep(0.3, 1.0, h));
    float clouds = rich ? fbm(vec2(a * 3.0 + t * 0.01, h * 11.0)) : 0.5;
    c = mix(c, vec3(0.12, 0.2, 0.3), smoothstep(0.45, 0.8, clouds) * 0.55 * (1.0 - smoothstep(0.0, 0.2, h)));
    for (int i = 0; i < 3; i++) {
      float f = float(i);
      float s = a * (1.5 + f * 0.6) + f * 2.4;
      float wave = noise(vec2(s * 1.6 + t * 0.03, t * 0.04 + f * 9.0));
      float base = 0.05 + 0.07 * f + 0.19 * wave;
      float y = h - base;
      float rays = 0.45 + 0.75 * noise(vec2(a * 34.0 + wave * 9.0 + t * 0.2, f * 5.0)) * noise(vec2(a * 11.0 - t * 0.1, f));
      float body = smoothstep(-0.035, 0.03, y) * exp(-max(y, 0.0) * (5.2 - f));
      float on = smoothstep(0.32, 0.7, noise(vec2(s * 1.15 - t * 0.02, f * 3.7 + 1.5)));
      float purple = smoothstep(0.35, 0.75, noise(vec2(a * 2.4 + f * 5.0, 8.0))) * 0.85 + smoothstep(0.1, 0.4, y) * 0.6;
      vec3 col = mix(vec3(0.07, 0.72, 0.5), vec3(0.5, 0.17, 0.72), clamp(purple, 0.0, 1.0));
      c += col * body * rays * on * 0.95;
    }
    return c;
  }
  // Right behind the start the angle jumps from pi to -pi, so there the two ends of the sky melt into each other.
  vec3 skyColor(vec3 d, float t, bool rich) {
    float h = max(d.y, 0.0), a = atan(d.x, -d.z), seam = smoothstep(2.5, 3.14159, abs(a)) * 0.5;
    vec3 c = skyAround(a, h, t, rich);
    if (seam > 0.0) c = mix(c, skyAround(a - sign(a) * 6.28318, h, t, rich), seam);
    return c;
  }`;

export function createSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared },
    vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; uniform float uTime; ${NOISE} ${SKY}
      void main() {
        vec3 d = normalize(vD);
        vec3 c = skyColor(d, uTime, true);
        vec2 sp = vec2(atan(d.x, d.z) * 90.0, d.y * 110.0);
        vec2 cell = floor(sp); vec2 f = fract(sp) - 0.5 - (vec2(hash(cell + 3.0), hash(cell + 9.0)) - 0.5) * 0.7;
        float star = smoothstep(0.1, 0.0, length(f)) * step(0.86, hash(cell)) * (0.5 + 0.5 * sin(uTime * 2.0 + hash(cell) * 60.0));
        c += star * smoothstep(0.06, 0.35, d.y) * 0.9;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 32), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

/** Snow and ice: white wind-packed tops, glowing blue-teal sides. */
const CRACKS = /* glsl */ `
  uniform vec4 uCracks[${MAX_CRACKS}];
  // x: dark fissure, y: pale crushed halo.
  vec2 cracks(vec2 p) {
    vec2 o = vec2(0.0);
    for (int i = 0; i < ${MAX_CRACKS}; i++) {
      vec4 c = uCracks[i]; if (c.z <= 0.0) continue;
      vec2 q = p - c.xy; float d = length(q), R = 0.8 + 2.1 * c.z;
      if (d > R) continue;
      float n = 9.0;
      float a = (atan(q.y, q.x) / 6.28318 + 0.5) * n + c.w + (fbm0(p * 1.7) - 0.5) * 1.5 * smoothstep(0.0, 0.8, d);
      float ray = abs(fract(a) - 0.5) * 6.28318 * d / n;
      float alive = step(hash(vec2(mod(floor(a), n), c.w)) * 0.6, 1.0 - d / R + 0.25);
      float w = (0.02 + 0.05 * c.z) * (1.0 - d / R);
      float ring = min(abs(d - R * 0.34 + (fbm0(p * 2.1 + 5.0) - 0.5) * 0.7), abs(d - R * 0.66 + (fbm0(p * 1.6) - 0.5) * 0.9));
      ring += step(hash(vec2(floor(a * 1.5), c.w + 3.0)), 0.45);
      float l = min(ray + (1.0 - alive), ring);
      o.x = max(o.x, smoothstep(w, w * 0.4, l));
      o.y = max(o.y, smoothstep(w * 4.0 + 0.08, 0.0, l) * (1.0 - d / R));
    }
    return o;
  }`;

/**
 * Snow underfoot, by how it lies: `snowLie` is its height in deep soft pillows, drifts the wind has drawn out, and
 * grains; and `glitter` is the crystals on top, each one facing its own way, so they wink on and off as you go by.
 */
const POWDER = /* glsl */ `
  float snowLie(vec2 p, float near) {
    vec2 q = p + (fbm0(p * 0.12) - 0.5) * 5.0;
    float drift = fbm0(vec2(q.x * 0.32, q.y * 0.9) + 3.0), ruffle = 1.0 - abs(fbm0(q * vec2(0.9, 3.1) + 8.0) * 2.0 - 1.0);
    return fbm0(p * 0.34) * 0.95 + drift * 0.26 + ruffle * 0.045 * smoothstep(0.45, 0.62, fbm0(p * 0.16 + 5.0)) + (noise(p * 9.0) * 0.012 + noise(p * 27.0) * 0.006) * near;
  }
  float glitter(vec2 p, float size, vec3 eye) {
    vec2 i = floor(p * size), f = fract(p * size) - 0.5;
    vec3 n = vec3(hashS(i), hashS(i + 17.0), hashS(i + 43.0)) - 0.5;
    return step(0.92, hashS(i + 71.0)) * smoothstep(0.42, 0.1, length(f)) * pow(max(sin(dot(n, eye) * 46.0 + n.x * 60.0), 0.0), 14.0);
  }`;
/** `ground` ice can crack and open up; other ice shows fractures from `material.damage`. `powder` lies deep and soft on it. */
export function iceMaterial({ flat = false, snowLine = 0.55, tint = 1, ground = false, lava = false, powder = ground && !lava } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 });
  m.damage = { value: 0 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, ground ? broken : { uDamage: m.damage }, lava ? lavaGround : {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 toWorld = modelMatrix;
        #ifdef USE_INSTANCING
          toWorld = modelMatrix * instanceMatrix;
        #endif
        vW = (toWorld * vec4(position, 1.0)).xyz; vWN = normalize(mat3(toWorld) * normal);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform float uTime; ${NOISE} ${ground ? HOLES + CRACKS : 'uniform float uDamage;'} ${lava ? LAVA_GLSL : ''} ${powder ? POWDER : ''}
        vec4 gChisel;
        // Cellular facets: each cell gets its own tilt and tone, like chipped ice.
        vec4 chisel(vec2 p) {
          vec2 i = floor(p), f = fract(p), id = vec2(0.0); float d1 = 9.0, d2 = 9.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 o = g + vec2(hash(i + g + 71.0), hash(i + g + 37.0)) - f;
            float d = dot(o, o);
            if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d;
          }
          return vec4(hash(id + 5.0), hash(id + 91.0), hash(id + 13.0), sqrt(d2) - sqrt(d1));
        }`)
      .replace('#include <color_fragment>', `
        float far = length(vViewPosition);
        ${ground ? 'float hole = holeEdge(vW.xz); if (hole < 0.0) discard;' : ''}
        vec3 wn = normalize(vWN);
        float n1 = fbm(vW.xz * 0.55), n2 = mix(fbm(vW.xz * vec2(2.2, 4.0) + n1 * 3.0), 0.5, smoothstep(25.0, 70.0, far));
        float strata = fbm(vec2(vW.y * 2.6 + n1 * 2.0, (vW.x + vW.z) * 0.55));
        float facet = fbm(vec2((vW.x - vW.z) * 1.3, vW.y * 0.7) + 4.0);
        float up = wn.y + (n2 - 0.5) * 0.3;
        float snow = smoothstep(${(snowLine - 0.1).toFixed(2)}, ${(snowLine + 0.1).toFixed(2)}, up);
        vec3 deep = vec3(0.045, 0.24, 0.34), ice = vec3(0.27, 0.62, 0.71), pale = vec3(0.62, 0.86, 0.9);
        vec3 side = mix(deep, ice, smoothstep(-1.5, 2.2, vW.y + strata * 1.5));
        side = mix(side, pale, smoothstep(0.42, 0.75, strata * 0.6 + facet * 0.5));
        float along = abs(wn.x) > abs(wn.z) ? vW.z : vW.x;
        vec2 cp = vec2(along + vW.y * 0.35, vW.y * 0.62 - along * 0.12) + (n1 - 0.5) * 0.5 + (vec2(fbm(vec2(along, vW.y) * 1.1), fbm(vec2(along, vW.y) * 1.1 + 5.0)) - 0.5) * 1.1;
        vec4 c1 = vec4(0.5), c2 = vec4(0.5);
        if (snow < 0.99) { c1 = chisel(cp * 0.55 + 40.0); if (far < 60.0) c2 = chisel(cp * 1.7 + 9.0); }
        gChisel = vec4((c1.xy - 0.5) * 0.4 + (c2.xy - 0.5) * 0.22 + (vec2(fbm(vec2(along, vW.y) * 1.5 + 21.0), fbm(vec2(along, vW.y) * 1.5 + 33.0)) - 0.5) * 1.3 * smoothstep(90.0, 30.0, far), 1.0 - snow, 0.0);
        side = mix(side, side * 0.5 + deep * 0.35, c1.z * 0.3);
        side = mix(side, pale, smoothstep(0.62, 1.0, c2.z) * 0.22);
        side = mix(side, pale * 1.05, smoothstep(0.035, 0.0, c1.w) * 0.35 + smoothstep(0.03, 0.0, c2.w) * 0.14);
        side *= 0.85 + 0.3 * facet;
        vec3 top = mix(vec3(0.42, 0.57, 0.76), vec3(0.8, 0.87, 0.94), smoothstep(0.25, 0.6, n1 * 0.65 + n2 * 0.35));
        ${powder ? `
        // Clean new snow: nearly white, bluer in the hollows between the pillows.
        float lie0 = snowLie(vW.xz, 0.0);
        top = mix(vec3(0.6, 0.72, 0.88), vec3(0.93, 0.96, 0.99), smoothstep(0.42, 0.78, lie0)) * (0.97 + 0.05 * n1);` : ''}
        diffuseColor.rgb = mix(side, top, snow) * ${tint.toFixed(2)};
        ${ground ? `
        vec2 ck = vec2(0.0);
        if (far < 45.0 && wn.y > 0.3) {
          ck = cracks(vW.xz);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.86, 0.95), ck.y * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01, 0.09, 0.16), ck.x);
        }
        // Wet, broken lip around a hole.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.45, 0.55), smoothstep(0.4, 0.05, hole));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.93, 0.97), smoothstep(0.1, 0.0, hole));` : `
        if (uDamage > 0.0) {
          // Fractures run along the facets and widen as the block weakens.
          vec4 f1 = chisel(cp * 0.8 + 3.0), f2 = chisel(cp * 2.1 + 17.0);
          float w = 0.02 + 0.07 * uDamage;
          float fr = smoothstep(w, w * 0.3, f1.w) + smoothstep(w * 0.8, 0.0, f2.w) * smoothstep(0.35, 0.8, uDamage);
          float halo = smoothstep(w * 4.0, 0.0, f1.w) * uDamage;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.95, 1.0), halo * 0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01, 0.1, 0.18), clamp(fr, 0.0, 1.0) * min(1.0, 0.45 + uDamage));
        }`}
        float spark = step(0.9965, hashS(floor(vW.xz * 42.0 + 911.0))) * snow;
        ${lava ? `
        // Lava under the ice: the ice above it goes dark and glassy, and round open lava it's wet and scorched.
        vec3 lg = wn.y > 0.5 ? lavaGlow(vW.xz) : vec3(0.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.05, 0.08), clamp(lg.x * 1.2 + lg.z * 0.95, 0.0, 1.0));
        spark *= 1.0 - lg.x;` : ''}`)
      .replace('#include <roughnessmap_fragment>', `
        // Bare ice is wet and shining, smudged here and frosted there; snow isn't. Close to, it has hairline cracks and bubbles in it.
        float bare = (1.0 - snow) * (1.0 - smoothstep(18.0, 45.0, far));
        float roughnessFactor = mix(roughness, 0.16 + 0.5 * smoothstep(0.4, 0.7, facet * 0.6 + strata * 0.4), (1.0 - snow) * 0.85);
        if (bare > 0.01) {
          vec2 iq = vec2(along, vW.y);
          float fine = smoothstep(0.014, 0.0, abs(fbm(iq * 1.6 + n1 * 2.0) - 0.5)) + 0.6 * smoothstep(0.012, 0.0, abs(fbm(iq * 4.2 + 7.0) - 0.5));
          float bubble = smoothstep(0.80, 0.9, noise(iq * vec2(26.0, 17.0))) * smoothstep(0.5, 0.62, fbm(iq * 1.3 + 3.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, pale * 1.08, clamp(fine * 0.4 + bubble * 0.45, 0.0, 1.0) * bare);
          diffuseColor.rgb *= 1.0 - 0.22 * bare * smoothstep(0.5, 0.66, fbm(iq * 0.9 + 12.0));
          roughnessFactor = min(1.0, roughnessFactor + (fine * 0.25 + bubble * 0.2) * bare);
        }`)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        if (snow > 0.02 && length(vViewPosition) < 70.0) { float e = 0.07;
          ${powder ? `
          float near = 1.0 - smoothstep(4.0, 16.0, length(vViewPosition)); e = mix(0.22, 0.04, near);
          float a0 = snowLie(vW.xz, near), ax = snowLie(vW.xz + vec2(e, 0.0), near), az = snowLie(vW.xz + vec2(0.0, e), near);
          vec3 bump = vec3(a0 - ax, 0.0, a0 - az) / e * 0.62 * snow;` : `
          float a0 = fbm0(vW.xz * vec2(1.1, 2.3)), ax = fbm0((vW.xz + vec2(e, 0.0)) * vec2(1.1, 2.3)), az = fbm0((vW.xz + vec2(0.0, e)) * vec2(1.1, 2.3));
          vec3 bump = vec3(a0 - ax, 0.0, a0 - az) / e * 0.3 * snow;`}
          normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz); }
        { vec3 tang = normalize(cross(vec3(0.0, 1.0, 0.0), wn + vec3(1e-4, 0.0, 0.0)));
          normal = normalize(normal + (viewMatrix * vec4(tang * gChisel.x + vec3(0.0, gChisel.y, 0.0), 0.0)).xyz * gChisel.z); }`)
      .replace('#include <opaque_fragment>', `
        // Light bleeding through the ice near its edges and waterline.
        float thru = pow(max(1.0 - abs(dot(normalize(vViewPosition), normal)), 0.0), 2.0);
        outgoingLight += (1.0 - snow) * ice * (0.1 + 0.28 * thru);
        ${powder ? `{
          // Light goes into the snow and comes out again, blue, so its shaded sides are never grey; and it glitters.
          vec3 eye = normalize(vW - cameraPosition);
          float lum = dot(outgoingLight, vec3(0.3, 0.5, 0.2));
          outgoingLight += vec3(0.05, 0.11, 0.21) * snow * (1.0 - smoothstep(0.1, 0.6, lum));
          float g = glitter(vW.xz, 46.0, eye) * (1.0 - smoothstep(5.0, 15.0, far)) + glitter(vW.xz + 9.0, 17.0, eye) * smoothstep(4.0, 12.0, far) * (1.0 - smoothstep(16.0, 40.0, far));
          outgoingLight += mix(vec3(0.75, 0.9, 1.0), vec3(1.0, 0.95, 0.85), hashS(floor(vW.xz * 46.0))) * g * snow * (0.25 + lum) * 3.4;
        }` : ''}
        outgoingLight += spark * pow(0.5 + 0.5 * sin(uTime * 2.5 + hashS(floor(vW.xz * 42.0 + 911.0)) * 900.0), 6.0) * 1.3;
        ${lava ? 'outgoingLight += vec3(1.0, 0.3, 0.05) * (pow(max(lg.x, 0.0), 5.0) * (1.7 + 0.5 * sin(uTime * 1.4 + vW.x * 0.3 + vW.z * 0.2)) + lg.y * lg.y * 0.6);' : ''}
        ${lava && ground ? '// Cracks in the ice show the lava under it, glowing, not dark water.\n        outgoingLight += vec3(1.0, 0.32, 0.04) * (ck.x * (1.6 + 0.4 * sin(uTime * 3.0 + vW.x + vW.z)) + ck.y * 0.25);' : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `ice${flat}${snowLine}${tint}${ground}${lava}${powder}`;
  return m;
}

export function createTerrain(level) {
  const group = new THREE.Group();
  const mat = iceMaterial({ snowLine: 0.62, ground: true, lava: !!level.fire });
  // Long stretches of land come in pieces of 150 m at most.
  const pieces = level.land.flatMap((l) => {
    const out = [];
    for (let top = l.zMax; top > l.zMin; top -= 150) out.push({ zMax: top, zMin: Math.max(l.zMin, top - 150), first: top === l.zMax });
    return out;
  });
  for (const land of pieces) {
    const zMax = land.zMax + (land.first ? 3 : 0.3), zMin = land.zMin - 3;
    const w = 150, d = zMax - zMin;
    const geo = new THREE.PlaneGeometry(w, d, Math.round(w / 0.75), Math.round(d / 0.6));
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, (zMax + zMin) / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, landHeight(level, p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

/** The mountain: fine mesh where he rides, coarse up the sides, cut into chunks so far ones can be skipped. */
function createSlope(level) {
  const group = new THREE.Group();
  const mat = iceMaterial({ snowLine: 0.56, ground: true });
  const cols = [];
  for (let x = 0; x <= 16; x += 0.8) cols.push(x);
  cols.push(18, 20.5, 24, 28, 34, 42, 54, 70, 95);
  const xs = [...cols.slice(1).reverse().map((x) => -x), ...cols];
  const LEN = 80;
  for (let z0 = 50; z0 > level.home.z - 110; z0 -= LEN) {
    const pos = [], idx = [];
    for (let i = 0; i <= LEN; i++) {
      const z = z0 - i, mid = courseX(level, z);
      for (const x of xs) pos.push(mid + x, snowHeight(level, mid + x, z), z);
    }
    const N = xs.length;
    for (let i = 0; i < LEN; i++)
      for (let j = 0; j < N - 1; j++) {
        const a = i * N + j;
        idx.push(a, a + 1, a + N, a + 1, a + N + 1, a + N);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    group.add(m);
  }
  group.add(createRamps(level), createPipeLights(level));
  return group;
}
/** Pines up both banks, deep in snow, standing thicker the further from the course; none where he rides. */
export function slopeTrees(level) {
  const rng = createRng(91), out = [];
  for (let z = 40; z > level.home.z - 60; z -= 1.5)
    for (const s of [-1, 1]) {
      // In stands, with gaps between.
      if (rng() > 0.5 + 0.45 * Math.sin(z * 0.045 + s * 1.7)) continue;
      const u = 19.5 + rng() ** 1.5 * 46, x = courseX(level, z) + s * u;
      if (Math.hypot(x - level.home.x, z - level.home.z) < 24 || level.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 3.5)) continue;
      const h = 5 + rng() ** 1.3 * 11;
      out.push({ x, y: snowHeight(level, x, z), z, h, r: 0.07 + h * 0.021, seed: rng() });
    }
  return out;
}

/**
 * A kicker's block: its top follows the snow under it all the way across (a wide one spans the whole valley, which
 * is higher at its sides), with walls down into the snow at its sides and a face at its lip.
 */
export function rampGeometry(level, r) {
  const mid = courseX(level, r.z) + r.x, N = 12, M = Math.max(2, Math.ceil(r.w / 0.8)), pos = [], idx = [];
  const at = (x, t) => {
    const z = r.z - Math.min(t, 0.9999) * r.len, inner = Math.min(Math.max(x, mid - r.w / 2 + 0.01), mid + r.w / 2 - 0.01);
    return [x, snowHeight(level, x, z) + rampLift(level, inner, z) + 0.02, r.z - t * r.len];
  };
  const C = M + 3; // a row: the bottom of the left wall, M + 1 across the top, the bottom of the right wall
  for (let i = 0; i <= N; i++) {
    const t = i / N, row = [];
    for (let j = 0; j <= M; j++) row.push(at(mid - r.w / 2 + (j / M) * r.w, t));
    const foot = (p, s) => [p[0] + s * 0.35, Math.min(p[1], snowHeight(level, p[0] + s * 0.35, p[2])) - 1, p[2]];
    pos.push(...foot(row[0], -1), ...row.flat(), ...foot(row[M], 1));
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < C - 1; j++) {
      const a = i * C + j, b = a + C;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  // The face at the lip, down into the snow (or the crack) below it.
  const base = pos.length / 3, last = N * C;
  for (let j = 0; j < C; j++) {
    const k = (last + j) * 3;
    pos.push(pos[k], Math.min(pos[k + 1], snowHeight(level, pos[k], pos[k + 2])) - r.h - 1, pos[k + 2]);
  }
  for (let j = 0; j < C - 1; j++) idx.push(last + j, last + j + 1, base + j, last + j + 1, base + j + 1, base + j);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Kickers, built from the sim's own ramp curve, with chevrons that run up them. */
function createRamps(level) {
  const g = new THREE.Group();
  const ice = iceMaterial({ flat: true, snowLine: 0.97 });
  const arrow = glow('#ff9a3c', 1.5), edge = glow('#5fe0ff', 1.6);
  for (const r of level.ramps) {
    const mid = courseX(level, r.z) + r.x;
    const top = (x, t) => {
      const z = r.z - Math.min(t, 0.9999) * r.len;
      return [x, snowHeight(level, x, z) + rampLift(level, Math.abs(x - mid) > r.w / 2 - 0.01 ? mid + Math.sign(x - mid) * (r.w / 2 - 0.01) : x, z) + 0.02, r.z - t * r.len];
    };
    const geo = rampGeometry(level, r);
    g.add(new THREE.Mesh(geo, ice));
    const strip = (pts, m) => {
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
      q.setIndex([0, 1, 2, 2, 1, 3]);
      q.computeVertexNormals();
      m.side = THREE.DoubleSide;
      g.add(new THREE.Mesh(q, m));
    };
    const up = ([x, y, z]) => [x, y + 0.05, z];
    for (const t of [0.25, 0.5, 0.75])
      for (const s of [-1, 1]) strip([up(top(mid, t + 0.1)), up(top(mid, t + 0.17)), up(top(mid + s * r.w * 0.3, t - 0.03)), up(top(mid + s * r.w * 0.3, t + 0.04))], arrow);
    // The glowing line along the lip, in short pieces so it follows the snow across.
    const K = Math.max(1, Math.ceil(r.w / 2));
    for (let k = 0; k < K; k++) {
      const x0 = mid - r.w / 2 + (k / K) * r.w, x1 = mid - r.w / 2 + ((k + 1) / K) * r.w;
      strip([up(top(x0, 0.97)), up(top(x0, 1)), up(top(x1, 0.97)), up(top(x1, 1))], edge);
    }
  }
  return compact(g);
}

/** A line of light along both lips of each half-pipe, so its shape reads at speed. */
function createPipeLights(level) {
  const g = new THREE.Group();
  const m = glow('#5fe0ff', 1.5);
  for (const p of level.pipes)
    for (const s of [-1, 1]) {
      const pts = [];
      for (let z = p.from - 14; z >= p.to + 14; z -= 4) {
        const x = courseX(level, z) + s * 8.5;
        pts.push(new THREE.Vector3(x, snowHeight(level, x, z) + 0.06, z));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.07, 5), m));
    }
  return compact(g);
}

export function createFloes(level) {
  const group = new THREE.Group();
  const mat = iceMaterial({ flat: true, snowLine: 0.75, ground: true });
  const rng = createRng(5);
  for (const f of level.floes) {
    const N = Math.round(26 + f.r * 4);
    const pos = [], idx = [];
    // Rings: centre, worn rim, cliff, undercut.
    const rings = [[0.55, 0], [0.93, 0], [1, -0.1], [1.015, -0.55], [0.9, -1.5], [0.62, -2.6]];
    pos.push(f.x, FLOE_TOP, f.z);
    rings.forEach(([k, y], r) => {
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const j = r > 1 ? (rng() - 0.5) * 0.3 : 0;
        const rad = floeRadius(f, a) * k + j;
        pos.push(f.x + Math.cos(a) * rad, FLOE_TOP + y + (r > 2 ? (rng() - 0.5) * 0.25 : 0), f.z + Math.sin(a) * rad);
      }
    });
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      idx.push(0, 1 + j, 1 + i);
      for (let r = 0; r < rings.length - 1; r++) {
        const a = 1 + r * N + i, b = 1 + r * N + j, c = a + N, d = b + N;
        idx.push(a, b, c, b, d, c);
      }
      // The underside, for whoever swims beneath it.
      const u = 1 + (rings.length - 1) * N;
      idx.push(u + i, u + j, pos.length / 3);
    }
    pos.push(f.x, FLOE_TOP - 2.9, f.z);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = m.castShadow = true;
    group.add(m);
  }
  return group;
}

function createBergs(level) {
  const group = new THREE.Group();
  const slope = level.kind === 'slope';
  const ice = iceMaterial({ flat: true, snowLine: 0.58 });
  const rng = createRng(77);
  const berg = (parent, x, y, z, w, h, d, taper) => {
    const m = new THREE.Mesh(bergGeometry(rng, w, h, d, taper), ice);
    m.position.set(x, y, z);
    m.rotation.y = rng() * 6;
    parent.add(m);
  };
  // Breakable: one mesh each, rubble included, so a block can go on its own.
  const blocks = new Map();
  for (const o of level.obstacles) {
    const g = new THREE.Group();
    const cover = o.kind === 'cover';
    berg(g, 0, 0, 0, o.w, o.h, o.d, cover ? 0.7 : 0.6 + rng() * 0.25);
    if (cover)
      for (let i = 0; i < 3; i++) {
        const a = rng() * 6.28;
        berg(g, Math.cos(a) * o.r, 0.15, Math.sin(a) * o.r, 0.9, 0.7, 0.8, 0.6);
      }
    else if (rng() < 0.8) berg(g, -Math.sign(o.x) * (o.w * 0.5 + 1), 0.2, rng() * 6 - 3, 4, 2 + rng() * 2.6, 4, 0.6);
    const m = compact(g).children[0];
    m.position.set(o.x, slope ? o.y - (cover ? 0.4 : 1.6) : cover ? 0.2 : -0.8, o.z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp });
  }
  // Pure scenery, baked into a few chunks.
  if (slope) {
    // Peaks on both sides, following the mountain down.
    const list = [];
    for (let z = 60; z > level.home.z - 300; z -= 46)
      for (const s of [-1, 1]) {
        const h = 46 + rng() * 74, w = h * (1.5 + rng() * 0.7), x = s * (74 + w * 0.32 + rng() * 60);
        list.push({ x, y: snowHeight(level, s * 90, z) - 16, z: z + rng() * 24, w, h, d: w * (0.8 + rng() * 0.4), flutes: 0.34, ribs: 5 + Math.floor(rng() * 4), sharp: 1.25 });
      }
    // And whole ranges behind those.
    for (let z = 0; z > level.home.z - 300; z -= 330)
      for (const s of [-1, 1]) list.push({ range: true, x: s * 330, y: snowHeight(level, s * 90, z) - 30, z: z - 80, w: 460, h: 190, d: 210, gap: 42, cols: 110, rows: 18, turn: -s * Math.PI / 2 });
    group.add(mountains(rng, list, mountainMaterial('snow', { haze: `#${FOG.getHexString()}`, fade: 1.3 })));
    return { group, blocks, ice };
  }
  const far = new THREE.Group();
  for (let i = 0; i < 46; i++) {
    const a = rng() * Math.PI * 2, r = 120 + rng() * 170;
    const h = 8 + rng() * 26;
    const x = Math.cos(a) * r;
    if (Math.abs(x) < 55) continue;
    berg(far, x, -2, -100 + Math.sin(a) * r * 1.3, h * (1.4 + rng()), h, h * 1.4, 0.45 + rng() * 0.3);
  }
  group.add(compact(far));
  const scenery = [far];
  const brash = Array.from({ length: 4 }, () => new THREE.Group());
  for (let i = 0; i < 170; i++) {
    const x = (rng() - 0.5) * 70, z = -68 - rng() * 112;
    if (level.floes.some((f) => Math.hypot(x - f.x, z - f.z) < f.r + 1.2)) continue;
    const s = 0.5 + rng() ** 2 * 2.2;
    berg(brash[Math.min(3, Math.floor((-68 - z) / 28))], x, -0.18, z, s, 0.3 + rng() * 0.25, s * 0.8, 0.85);
  }
  brash.forEach((g) => group.add(compact(g)));
  scenery.push(...brash);
  return { group, blocks, ice, far: scenery };
}

/** Tumbling ice chunks for everything that breaks. */
export class Shards {
  /** Ice by default; `look` makes them something else (red rock on Mars). */
  constructor(max = 340, look = { color: '#a9dbe6', roughness: 0.35, emissive: '#1d6b80', emissiveIntensity: 0.2, userData: { ice: true } }) {
    this.max = max;
    this.list = [];
    const mat = new THREE.MeshStandardMaterial({ flatShading: true, ...look });
    this.mesh = new THREE.InstancedMesh(shardGeometry(createRng(9), 1, 0.8, 0.8, 0.6), mat, max);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  burst(x, y, z, n, { spread = 1, height = 1, size = 0.5, speed = 5, up = 6 } = {}) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const a = Math.random() * 6.28, k = Math.sqrt(Math.random());
      this.list.push({
        p: new THREE.Vector3(x + Math.cos(a) * k * spread, y + Math.random() * height, z + Math.sin(a) * k * spread),
        v: new THREE.Vector3(Math.cos(a) * speed * (0.3 + Math.random()), up * (0.3 + Math.random()), Math.sin(a) * speed * (0.3 + Math.random())),
        r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), w: (Math.random() - 0.5) * 12,
        s: size * (0.3 + Math.random() ** 2 * 1.2), t: 0, life: 2.2 + Math.random() * 1.6,
      });
    }
  }
  update(dt, level) {
    this.list = this.list.filter((o) => (o.t += dt) < o.life);
    const deep = level.kind === 'deep';
    this.list.forEach((o, i) => {
      o.v.y -= (deep ? 6 : onMoon(level, o.p.z) ? MOON.gravity : 20) * dt;
      if (deep) o.v.multiplyScalar(Math.exp(-1.6 * dt));
      o.p.addScaledVector(o.v, dt);
      o.r.x += o.w * dt;
      o.r.z += o.w * 0.7 * dt;
      if (o.v.y < 0 && (o.p.y < 3 || deep || level.kind === 'slope' || level.moon)) {
        const g = surfaceAt(level, o.p.x, o.p.z);
        if (g.kind === 'water') {
          // Bob at the waterline.
          const top = seaHeight(level, o.p.x, o.p.z) - 0.1;
          if (o.p.y < top) {
            o.p.y = top;
            o.v.set(o.v.x * 0.3, 0, o.v.z * 0.3);
            o.w *= 0.5;
          }
        } else if (o.p.y < g.height + o.s * 0.2) {
          o.p.y = g.height + o.s * 0.2;
          o.v.set(o.v.x * 0.5, -o.v.y * 0.3, o.v.z * 0.5);
          o.w *= 0.5;
        }
      }
      const fade = Math.min(1, (o.life - o.t) / 0.6);
      // Pieces that fly at the camera melt away before they can fill the screen.
      const near = THREE.MathUtils.smoothstep(this.eye ? o.p.distanceTo(this.eye) - o.s : 99, 2, 9);
      this.mesh.setMatrixAt(i, _mat.compose(o.p, _quat.setFromEuler(o.r), _scl.setScalar(o.s * fade * near)));
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const _mat = new THREE.Matrix4(), _quat = new THREE.Quaternion(), _scl = new THREE.Vector3();

/** An empty map for the ice in `level`, `half` metres to each side of the way through it. */
export function shoreOf(level, half) {
  if (level.kind === 'slope') return new Shore({ x0: 0, x1: 4, z0: 0, z1: 4 });
  const xs = [];
  for (let z = 40; z > level.home.z - 60; z -= 20) xs.push(level.kind === 'ocean' ? courseX(level, z) : 0);
  return new Shore({ x0: Math.min(...xs) - half, x1: Math.max(...xs) + half, z0: level.home.z - 90, z1: 60 });
}
/** Put the blocks, the scenery and the land on it. */
export function mapIce(shore, level, blocks, scenery) {
  for (const [id, b] of blocks) shore.add(id, b.mesh);
  scenery.forEach((g, i) => g.traverse((m) => m.isMesh && shore.add(`far${i}-${m.id}`, m)));
  shore.drawAll((x, z) => landHeight(level, x, z));
}

/** A still, dark sea by night. `fog` is the colour it fades to. */
export function createWater(level, shore, fog = FOG) {
  const floes = level.floes.map((f) => new THREE.Vector3(f.x, f.z, f.r));
  if (!floes.length) floes.push(new THREE.Vector3(0, 0, -50)); // the shader needs at least one
  const m = new THREE.ShaderMaterial({
    uniforms: { ...shared, ...shore.uniforms, uFloes: { value: floes }, uHoles: broken.uHoles, uFog: { value: fog }, uShow: { value: 1 } },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime, uShow; uniform vec3 uFloes[${floes.length}]; uniform vec3 uFog; ${NOISE} ${SKY} ${HOLES}
      const vec3 SUN = vec3(-0.4528, 0.4226, -0.7851); // the moon, here
      ${seaLook({ deep: 'vec3(0.004, 0.034, 0.066)', glow: 'vec3(0.012, 0.16, 0.18)', ice: 'vec3(0.13, 0.33, 0.42)', foam: 'vec3(0.42, 0.57, 0.68)', sun: 'vec3(0.34, 0.42, 0.46)', path: '0.07' })}
      void main() {
        float dist = length(cameraPosition - vW), edge = 9.0;
        for (int i = 0; i < ${floes.length}; i++) edge = min(edge, length(vW.xz - uFloes[i].xy) - uFloes[i].z);
        float hole = holeEdge(vW.xz); if (hole < 0.0) edge = min(edge, 0.25 - hole);
        vec3 c = seaLook(vW, vec3(0.0, 1.0, 0.0), 0.3, 0.12, edge, 0.0, 0.0);
        float fog = 1.0 - exp(-pow(dist * 0.0085, 2.0));
        gl_FragColor = vec4(mix(c, uFog, fog), uShow);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, -0.12, -110);
  return mesh;
}

/** Wind-blown snow in a box that follows the camera. Near flakes are big and soft. */
export function createSnow({ embers = false } = {}) {
  const n = 2600;
  const p = new Float32Array(n * 3), r = new Float32Array(n);
  const rng = createRng(3);
  for (let i = 0; i < n; i++) {
    p.set([rng() * 44, rng() * 24, rng() * 44], i * 3);
    r[i] = rng();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(r, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uScale: { value: 600 } },
    vertexShader: `attribute float aR; uniform float uTime, uScale; varying float vA;
      void main() {
        vec3 box = vec3(44.0, 24.0, 44.0);
        vec3 q = position + ${embers ? 'vec3(uTime * (0.6 + aR * 0.8), uTime * (0.9 + aR * 1.6), -uTime * 0.4)' : 'vec3(uTime * (2.0 + aR), -uTime * (1.5 + aR * 1.5), uTime * 0.8)'};
        q.x += sin(uTime * (0.8 + aR) + aR * 40.0) * 0.6;
        q = mod(q - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition;
        vec4 mv = viewMatrix * vec4(q, 1.0);
        gl_Position = projectionMatrix * mv;
        float s = aR > 0.97 ? 0.14 : 0.035 + aR * 0.045;
        gl_PointSize = min(s * uScale / -mv.z, 42.0);
        vA = smoothstep(0.8, 2.5, -mv.z) * (1.0 - smoothstep(16.0, 22.0, -mv.z)) * (0.45 + aR * 0.4)${embers ? ' * step(0.72, fract(aR * 13.7)) * (0.6 + 0.4 * sin(uTime * 6.0 + aR * 50.0))' : ''};
      }`,
    fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(${embers ? 'vec3(2.4, 0.9, 0.25)' : 'vec3(0.86, 0.93, 1.0)'}, smoothstep(1.0, 0.15, d) * vA); }`,
  });
  const pts = new THREE.Points(geo, m);
  pts.frustumCulled = false;
  pts.renderOrder = 50;
  return pts;
}

/** Ice barrier that shatters when an encounter is cleared. */
export class Gate {
  /** Under water, `roof` hangs a second row from the ice above. */
  constructor(z, halfWidth, seed, { roof = 0, pull = roof ? 7 : 20 } = {}) {
    this.z = z;
    this.group = new THREE.Group();
    this.parts = [];
    const rng = createRng(seed);
    const mat = iceMaterial({ flat: true, snowLine: 0.72 });
    for (let x = -halfWidth - 14; x <= halfWidth + 14; x += 2.1) {
      for (const hang of roof ? [false, true] : [false]) {
        const m = new THREE.Mesh(bergGeometry(rng, 2.4 + rng(), 4 + rng() * 4.2 + roof * 0.22, 2.2 + rng(), 0.3 + rng() * 0.2), mat);
        m.position.set(x + rng(), hang ? roof + 1 : -0.8, z + (rng() - 0.5) * 1.6);
        m.rotation.set((rng() - 0.5) * 0.35 + (hang ? Math.PI : 0), rng() * 6, (rng() - 0.5) * 0.35);
        m.castShadow = m.receiveShadow = true;
        m.userData = { v: new THREE.Vector3((rng() - 0.5) * 7, hang ? 0 : 5 + rng() * 8, -3 - rng() * 8), w: rng() * 4 - 2 };
        this.group.add(m);
        this.parts.push(m);
      }
    }
    this.pull = pull; // ice sinks slowly
    this.t = -1;
  }
  shatter() {
    if (this.t < 0) this.t = 0;
  }
  update(dt) {
    if (this.t < 0 || !this.group.visible) return;
    this.t += dt;
    for (const p of this.parts) {
      const { v, w } = p.userData;
      v.y -= this.pull * dt;
      p.position.addScaledVector(v, dt);
      p.rotation.x += w * dt;
      p.rotation.z += w * 0.7 * dt;
    }
    if (this.t > 3) this.group.visible = false;
  }
}

/** A shaft of light, so that home is visible from the very first step. */
export function createBeacon() {
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 1.5, 130, 24, 1, true),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared },
      vertexShader: `varying vec2 vU; varying vec3 vN, vV; void main() { vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vU; varying vec3 vN, vV; uniform float uTime;
        void main() { float f = pow(abs(dot(vN, vV)), 2.0); gl_FragColor = vec4(vec3(1.0, 0.42, 0.12) * f * pow(max(1.0 - vU.y, 0.0), 2.0) * (0.5 + 0.06 * sin(uTime * 2.0)), 1.0); }`,
    }),
  );
  beam.layers.enable(HEAT); // the way home must show through infrared shades too
  return beam;
}

export function createDen(home, ground) {
  const g = new THREE.Group();
  const bones = [{ name: 'a', pos: [0, 0, 0] }];
  const geo = sculpt([
    ball('a', [0, 0.5, 0], [7.5, 5.4, 5.5], {}),
    ball('a', [-5, 0.2, -1], [5, 3.4, 4.5], {}),
    ball('a', [5.5, 0, -1.5], [5, 4.2, 5], {}),
    limb('a', [0, 1.3, -1.2], [0, 1.3, 8], 2.1, 2.7, { sub: true, k: 0.6 }),
  ], bones, { cell: 0.28, blend: 1.4, soft: 1 });
  const dome = new THREE.Mesh(geo, iceMaterial({ snowLine: 0.35 }));
  dome.castShadow = dome.receiveShadow = true;
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), glow('#ff9a3c', 2.5));
  ember.position.set(0, 0.35, -2.1);
  const light = new THREE.PointLight('#ff9d4a', 45, 30, 1.6);
  light.position.set(0, 1.8, 0.4);
  const beam = createBeacon();
  beam.position.set(0, 66, -1);
  g.add(dome, ember, light, beam);
  g.position.set(home.x, ground - 0.2, home.z - 8);
  g.userData.beacon = beam;
  return g;
}

/** A tiny studio version of the sky, so metal and wet skin have something to reflect. */
export function createReflections(renderer) {
  const s = new THREE.Scene();
  const dome = createSky();
  dome.scale.setScalar(0.05);
  s.add(dome);
  const panel = (color, k, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(color, k));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel('#dcecff', 7, -9, 13, 9, 10, 5);
  panel('#cfe6ff', 5, 8, 9, 12, 9, 3);
  panel('#4fe0b8', 2, -14, 5, -10, 12, 5);
  panel('#b06cff', 2, 14, 5, -8, 10, 5);
  panel('#9fc0dc', 0.9, 0, -8, 0.01, 60, 60);
  const gen = new THREE.PMREMGenerator(renderer);
  const tex = gen.fromScene(s, 0.02, 0.1, 100).texture;
  gen.dispose();
  return tex;
}

/** Everything walkable ice does: cracks, holes with ragged walls, and floes that sink and come back. */
export const breakage = {
  uHoles: broken.uHoles,
  uCracks: broken.uCracks,
  /** GLSL `cracks(p)`; needs NOISE. */
  cracks: CRACKS,
  walls(root) {
    // Ragged inner walls, so a hole looks cut through thick ice.
    const wallMat = iceMaterial({ flat: true, snowLine: 0.9 });
    wallMat.side = THREE.DoubleSide;
    return Array.from({ length: MAX_HOLES }, () => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 0.92, 1.1, 22, 1, true), wallMat);
      w.visible = false;
      root.add(w);
      return w;
    });
  },
  sync(world, floes, water, walls) {
    world.floes.forEach((f, i) => {
      const m = floes.children[i];
      const rise = 1.4;
      m.visible = f.gone < rise;
      m.position.y = f.gone > 0 ? -1.3 * (f.gone / rise) : 0;
      water.material.uniforms.uFloes.value[i].z = m.visible ? f.r : -50;
    });
    const cracks = world.cracks.slice(-MAX_CRACKS);
    broken.uCracks.value.forEach((v, i) => {
      const c = cracks[i];
      if (c) v.set(c.x, c.z, c.level * Math.min(1, (ICE.crackLife - c.t) / 4), (c.id % 17) + 0.3);
      else v.set(0, 0, 0, 0);
    });
    const holes = world.holes.slice(-MAX_HOLES);
    broken.uHoles.value.forEach((v, i) => {
      const h = holes[i];
      walls[i].visible = !!h;
      if (!h) return v.set(0, 0, 0, 0);
      const open = Math.min(1, h.t / 0.12 + 0.3, (ICE.refreeze - h.t) / 1.5);
      v.set(h.x, h.z, h.r, open);
      const top = Math.max(0.3, landHeight(world, h.x, h.z));
      walls[i].position.set(h.x, top - 0.6, h.z);
      walls[i].scale.set(h.r * open, 1, h.r * open);
    });
  },
};

/** Show which blocks still stand, how cracked they are, and shake those just hit. A block not of ice brings its own `whole` material, and `worn()` for once it is hit. */
export function syncBlocks(world, blocks, ice, dt, look = { flat: true, snowLine: 0.58 }) {
  const live = new Map(world.obstacles.map((o) => [o.id, o]));
  for (const [id, b] of blocks) {
    const o = live.get(id);
    b.mesh.visible = !!o;
    if (!o) continue;
    const damage = 1 - o.hp / o.maxHp;
    if (o.hp < b.hp) b.shake = 1;
    b.hp = o.hp;
    // Only damaged blocks get a material of their own.
    const whole = b.whole ?? ice;
    if (damage > 0 && b.mesh.material === whole) b.mesh.material = b.worn?.() ?? iceMaterial(look);
    if (b.mesh.material !== whole) b.mesh.material.damage.value = damage;
    b.shake = Math.max(0, b.shake - dt * 5);
    const k = b.shake * (0.015 + 0.05 * damage);
    b.mesh.position.x = b.x + (Math.random() - 0.5) * k;
    b.mesh.position.z = b.z + (Math.random() - 0.5) * k;
  }
}

export function createEnvironment(scene, source) {
  const level = buildWorld(source);
  scene.fog ??= new THREE.FogExp2(FOG, 0.0105);
  const root = new THREE.Group();
  scene.add(root);
  const slope = level.kind === 'slope', fire = !!level.fire;
  const sky = fire ? createFireSky() : createSky();
  const snow = createSnow({ embers: fire });
  const pools = fire ? new LavaPools(level) : null;
  if (fire) root.add(createVolcanoes(level), pools.group);
  const shore = shoreOf(level, 130), water = createWater(level, shore);
  const floes = createFloes(level);
  const bergs = createBergs(level);
  const shards = new Shards();
  water.visible = !slope;
  if (!slope) mapIce(shore, level, bergs.blocks, bergs.far);
  root.add(sky, snow, water, slope ? createSlope(level) : createTerrain(level), floes, bergs.group, shards.mesh);
  const pines = slope ? new Pines(slopeTrees(level), { uSunDir: { value: new THREE.Vector3(-0.44, 0.66, 0.61) }, uSunCol: { value: new THREE.Color(0.35, 0.55, 0.8) } }) : null;
  if (pines) root.add(pines.group);
  const walls = breakage.walls(root);
  const den = createDen(level.home, slope ? snowHeight(level, level.home.x, level.home.z) : 0.6);
  root.add(den);

  root.add(fire ? new THREE.HemisphereLight('#b48c94', '#c0542c', 1.05) : new THREE.HemisphereLight('#8fc0ea', '#4a6d8c', 0.95));
  const key = new THREE.DirectionalLight(fire ? '#ffdcc4' : '#eaf3ff', fire ? 1.9 : 2.25);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.05;
  // Over the fire, the side lights are the glow of the lava and the volcanoes.
  const aurora = new THREE.DirectionalLight(fire ? '#ff5a1a' : '#4fe0b8', fire ? 1.0 : 0.75);
  const violet = new THREE.DirectionalLight(fire ? '#ff9a4a' : '#b06cff', fire ? 0.55 : 0.4);
  root.add(key, key.target, aurora, violet, aurora.target, violet.target);

  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, level.halfWidth, 40 + i));
  gates.forEach((g) => {
    if (slope) g.group.position.y = snowHeight(level, 0, g.z) - 0.6;
    root.add(g.group);
  });

  return {
    root,
    fire,
    /** What isn't there from under the water. */
    above: [sky, snow, water],
    fog: slope ? 0.0075 : fire ? 0.0085 : 0.0105,
    fogColor: fire ? FIRE_FOG : FOG,
    gates,
    shards,
    ice: bergs.ice,
    blocks: bergs.blocks,
    /** A block in its damaged material, so that shader is ready before the first crack. */
    warmIce: () => new THREE.Mesh(bergs.blocks.get(1).mesh.geometry, iceMaterial({ flat: true, snowLine: 0.58 })),
    /** Match every mesh to the sim's ice. State-driven, so respawns need no special case. */
    syncIce(world, dt) {
      breakage.sync(world, floes, water, walls);
      pools?.sync(world);
      syncBlocks(world, bergs.blocks, bergs.ice, dt);
      if (!slope) for (const [id, b] of bergs.blocks) shore.set(id, b.mesh.visible);
      shards.update(dt, world);
    },
    beacon: den.userData.beacon,
    setPixelScale: (h) => (snow.material.uniforms.uScale.value = h),
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      sky.position.copy(camera.position);
      const off = this.heroLight ? _o.set(7, 13, 14) : _o.set(-10, 15, 14);
      key.position.copy(focus).add(off);
      key.target.position.copy(focus);
      aurora.position.copy(focus).add(_o.set(-14, 8, -16));
      aurora.target.position.copy(focus);
      violet.position.copy(focus).add(_o.set(16, 7, -12));
      violet.target.position.copy(focus);
      gates.forEach((g) => g.update(dt));
      if (pines) {
        seeing.uSee.value.copy(focus).y += 1.2;
        pines.update(dt, camera);
      }
    },
  };
}
const _o = new THREE.Vector3();
import { mountainMaterial, mountains } from './mountains.js';
import { Pines, seeing } from './pines.js';
import { FIRE_FOG, LAVA_GLSL, LavaPools, createFireSky, createVolcanoes, lavaGround } from './fireworld.js';
