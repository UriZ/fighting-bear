// The frozen lake at dusk: black ice you can see down into, with cracks running through it and old bubbles frozen on
// their way up, and the whole pink evening upside down in it. Lanterns on strings along the banks, fishing huts,
// snowmen, a goal, and at the far end three snowmen who give marks out of ten.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../sim/math.js';
import { LAKE_Y, buildWorld, landHeight } from '../sim/world.js';
import { Kit, box, cyl, hardMaterial, orb, ring, tube } from './arctic.js';
import { onGlacier } from '../sim/glacier.js';
import { createCourse, glacierIce, glacierTrees } from './glacierview.js';
import { bergGeometry } from './berg.js';
import { Gate, NOISE, HOLES, Shards, breakage, createBeacon, createSnow, createWater, iceMaterial, shoreOf, syncBlocks } from './environment.js';
import { glow, shared } from './materials.js';
import { flipped, reflect } from './mirror.js';
import { mountainMaterial, mountains } from './mountains.js';
import { Pines, seeing } from './pines.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const H = Math.PI / 2;
export const LAKE_FOG = new THREE.Color('#77799f');
/** Towards what's left of the sun: behind him and to the right, so the peaks ahead are pink with it. */
const SUN = V(0.5, 0.56, 0.66).normalize();
/** Lantern posts along both banks: where the first is, how far apart, how far out, how high the lamps hang. */
export const LAMPS = { z: -14, gap: 12, x: 23.8, y: 3.9 };

// Below the horizon the sky is drawn again upside down: that's what the ice shows.
function createDome() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared, uFog: { value: LAKE_FOG } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime; uniform vec3 uFog; ${NOISE}
      void main() {
        vec3 d = normalize(vD); float h = abs(d.y), a = atan(d.x, -d.z), back = smoothstep(0.1, -0.9, -d.z);
        d.y = h;
        // Away from the sun: the earth's own shadow, blue, with a band of pink over it; and behind, the glow itself.
        vec3 c = mix(vec3(0.3, 0.33, 0.52), vec3(0.95, 0.5, 0.52), smoothstep(0.03, 0.17, h));
        c = mix(c, vec3(0.44, 0.34, 0.6), smoothstep(0.17, 0.36, h));
        c = mix(c, vec3(0.09, 0.14, 0.36), smoothstep(0.32, 0.62, h));
        c = mix(c, vec3(0.025, 0.045, 0.16), smoothstep(0.6, 1.0, h));
        c = mix(c, mix(vec3(1.5, 0.62, 0.25), vec3(0.8, 0.42, 0.5), smoothstep(0.0, 0.3, h)), back * exp(-h * 4.0));
        // Thin high cloud, lit from underneath. (Two copies melt together where the angle wraps.)
        float s1 = smoothstep(2.5, 3.14159, abs(a)) * 0.5, q = h * 9.0 + a * 0.35;
        float c1 = fbm(vec2(a * 1.7 + uTime * 0.004, q)) * 0.65 + fbm(vec2(a * 5.0 - uTime * 0.006, q * 2.6)) * 0.35;
        float b = a - sign(a) * 6.28318, r = h * 9.0 + b * 0.35;
        c1 = mix(c1, fbm(vec2(b * 1.7 + uTime * 0.004, r)) * 0.65 + fbm(vec2(b * 5.0 - uTime * 0.006, r * 2.6)) * 0.35, s1);
        c = mix(c, mix(vec3(1.35, 0.6, 0.5), vec3(0.62, 0.45, 0.72), smoothstep(0.1, 0.45, h)), smoothstep(0.5, 0.74, c1) * 0.75 * smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.45, 0.8, h)));
        // First stars, and a moon nearly full.
        vec2 sp = vec2(a * 80.0, h * 100.0), cell = floor(sp), f = fract(sp) - 0.5 - (vec2(hash(cell + 3.0), hash(cell + 9.0)) - 0.5) * 0.7;
        c += smoothstep(0.1, 0.0, length(f)) * step(0.9, hash(cell)) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(cell) * 60.0)) * smoothstep(0.34, 0.7, h) * 0.8;
        vec3 M = normalize(vec3(0.42, 0.4, -0.82)); float md = distance(d, M);
        vec2 mp = vec2(d.x - M.x, d.y - M.y) * 22.0;
        float disc = smoothstep(0.052, 0.0495, md);
        c = mix(c, vec3(1.9, 1.75, 1.5) * (0.78 + 0.34 * smoothstep(0.35, 0.65, fbm(mp * 1.3 + 4.0))) * (0.75 + 0.25 * smoothstep(0.052, 0.0, md)), disc * (vD.y < 0.0 ? 0.35 : 1.0));
        c += vec3(0.75, 0.7, 0.85) * (exp(-md * 9.0) * 0.34 + exp(-md * 32.0) * 0.4);
        c = mix(c, uFog, exp(-h * 24.0) * 0.55);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 32), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

/** Where his jets are and how brightly they burn, for the ice to be lit by. */
const uJet = { value: new THREE.Vector4(0, 0, 0, 0) };
/** The evening sky once more, plainly: for ice on a slope, which can't be a true mirror. */
const SKY = `vec3 evening(vec3 d) {
    float h = max(d.y, 0.0), back = smoothstep(0.1, -0.9, -d.z);
    vec3 c = mix(vec3(0.3, 0.33, 0.52), vec3(0.95, 0.5, 0.52), smoothstep(0.03, 0.17, h));
    c = mix(c, vec3(0.44, 0.34, 0.6), smoothstep(0.17, 0.36, h)); c = mix(c, vec3(0.09, 0.14, 0.36), smoothstep(0.32, 0.62, h));
    c = mix(c, mix(vec3(1.5, 0.62, 0.25), vec3(0.8, 0.42, 0.5), smoothstep(0.0, 0.3, h)), back * exp(-h * 4.0));
    return c + vec3(0.9, 0.8, 0.8) * smoothstep(0.985, 0.999, dot(d, normalize(vec3(0.42, 0.4, -0.82)))) * 0.8;
  }`;
/**
 * The ice. What it reflects is already drawn underneath (see mirror.js), so its own colour goes on with an alpha that is
 * how little it shines: clear black ice nearly a mirror, dusted with snow hardly at all.
 */
function iceSheet(level, run = null) {
  const { x: gx, z: gz, w: gw } = level.goals[0], f = (n) => n.toFixed(3);
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, ...(!run && { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: true }) });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uHoles: breakage.uHoles, uCracks: breakage.uCracks, uJet });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW, vUp; uniform float uTime; uniform vec4 uJet; ${NOISE} ${HOLES} ${breakage.cracks} ${run ? SKY : ''}
        float gDust, gScore, gShine;
        /** How near the line where a smooth noise crosses its middle: long wandering cracks. */
        float vein(vec2 p, float w) { return smoothstep(w, 0.0, abs(fbm(p) - 0.5)); }
        /** A sheet of old cracks at some depth, each a white wall seen on edge. */
        float sheet(vec2 p, float s) { vec2 q = p + (fbm(p * 0.3 + s) - 0.5) * 2.4; return max(vein(q * vec2(0.16, 0.34) + s, 0.006), vein(q.yx * vec2(0.5, 0.22) + s * 2.3, 0.005) * smoothstep(0.42, 0.58, fbm(p * 0.21 + s))); }
        /** Gas that was on its way up when the lake froze: flat white coins, in stacks. */
        float coins(vec2 p, float s) {
          vec2 i = floor(p * 1.55), g = fract(p * 1.55) - 0.5; float r = hash(i + 7.0);
          if (r < 0.62) return 0.0;
          vec2 o = (vec2(hash(i + 3.0), hash(i + 11.0)) - 0.5) * 0.45 + (vec2(hash(i + s), hash(i + s + 5.0)) - 0.5) * 0.1;
          float R = (0.07 + 0.19 * hash(i + s * 3.0)) * smoothstep(0.62, 0.95, r), d = length(g - o);
          return (smoothstep(R, R - 0.03, d) * 0.55 + smoothstep(0.03, 0.0, abs(d - R + 0.015)) * 0.6) * step(0.3, hash(i + s * 7.0));
        }
        /** Where blades have been: arcs, and arcs across those. */
        float scores(vec2 p, float size, float s) {
          float o = 0.0, px = fwidth(p.x) + fwidth(p.y);
          for (int k = 0; k < 2; k++) {
            vec2 q = p + float(k) * size * 0.5, i = floor(q / size), c = (i + vec2(hash(i + s), hash(i + s + 9.0))) * size;
            float d = distance(q, c), R = size * (0.25 + 0.5 * hash(i + s + 4.0));
            float w = 0.012 + px * 0.6, a = atan(q.y - c.y, q.x - c.x);
            o += (smoothstep(w, 0.0, abs(d - R)) + 0.6 * smoothstep(w, 0.0, abs(d - R - 0.11))) * (0.012 / w) * smoothstep(0.3, 0.7, noise(vec2(a * 2.0 + s, hash(i) * 40.0))) * smoothstep(size * 0.5, size * 0.4, max(abs(fract(q.x / size) - 0.5), abs(fract(q.y / size) - 0.5)) * size);
          }
          return o;
        }`)
      .replace('#include <color_fragment>', `
        float hole = ${run ? '9.0' : 'holeEdge(vW.xz)'}; if (hole < 0.0) discard;
        vec2 P = vW.xz; float far = length(vViewPosition);
        vec3 eye = normalize(vW - cameraPosition); float up = max(${run ? '-dot(eye, normalize(vUp))' : '-eye.y'}, 0.05);
        // Light bends as it goes in, so things lie a little less deep than they are.
        vec2 slant = eye.xz / sqrt(0.77 + up * up) * 0.8;
        float dust = fbm(P * vec2(0.13, 0.075) + 2.0) * 0.7 + fbm(P * vec2(0.6, 0.42)) * 0.3;
        float bank = smoothstep(18.5, 23.0, abs(P.x) + 1.4 * fbm(P * 0.4)) + smoothstep(-13.0, -8.0, P.y + 1.8 * fbm(P * 0.35)) + smoothstep(${f(level.home.z - 2)}, ${f(level.home.z - 8)}, P.y);
        ${run ? `
          // Out here it's snow along both edges, on the far side of every hill, at the jetty, and where it runs out onto the lake.
          float wide = mix(${f(level.halfWidth)}, ${f(level.run.half)}, smoothstep(${f(level.shore)}, ${f(level.shore + 90)}, P.y)), ragged = 3.0 * fbm(P * vec2(0.3, 0.12));
          bank = smoothstep(wide - 5.0, wide + 1.0, abs(P.x) + ragged - 1.5) + smoothstep(${f(level.run.top - 14)}, ${f(level.run.top - 7)}, P.y + ragged) + smoothstep(11.0, 1.0, P.y - ragged);
          dust += 0.05 * clamp(vUp.z * 5.0, -1.0, 1.0);` : ''}
        dust = clamp(smoothstep(${run ? '0.57, 0.74' : '0.52, 0.66'}, dust) * ${run ? '0.6' : '0.75'} + bank, 0.0, 1.0);
        vec3 c = ${run ? 'mix(vec3(0.004, 0.05, 0.12), vec3(0.015, 0.2, 0.3), smoothstep(0.3, 0.7, fbm(P * 0.05)))' : 'mix(vec3(0.004, 0.022, 0.05), vec3(0.012, 0.075, 0.115), smoothstep(0.35, 0.7, fbm(P * 0.07)))'};
        float near = 1.0 - smoothstep(26.0, 60.0, far), soft = 0.0;
        if (near > 0.01) {
          vec3 pale = vec3(0.36, 0.52, 0.62);
          for (int i = 3; i >= 0; i--) {
            float k = float(i), dim = exp(-k * 0.42); vec2 q = P + slant * (0.06 + k * 0.3);
            c += pale * (sheet(q, k * 5.0) * 0.5 + coins(q, k * 2.0 + 1.0) * 0.55 * smoothstep(0.5, 0.6, fbm(P * 0.11 + 6.0))) * dim * near;
          }
          // The biggest cracks go right down: a wall from here to where it ends below.
          float w = fbm(P * vec2(0.06, 0.11) + 11.0) - 0.5, w1 = fbm((P + slant * 1.3) * vec2(0.06, 0.11) + 11.0) - 0.5;
          c += pale * near * (smoothstep(0.0035, 0.0, abs(w)) * 0.8 + (w * w1 < 0.0 ? 0.3 * (0.5 + fbm(P * 3.0)) : 0.0));
        }
        // Painted under the last layer: his goal, and a rink in front of it.
        vec2 G = P - vec2(${f(gx)}, ${f(gz)}); float gd = length(G * vec2(1.0, 0.9)), aa = 0.03 + fwidth(G.y);
        if (G.y > -7.0 && G.y < 50.0 && abs(G.x) < 24.0) {
          vec3 red = vec3(0.62, 0.03, 0.04), blue = vec3(0.03, 0.16, 0.55);
          if (G.y > 0.0) c = mix(c, vec3(0.1, 0.36, 0.6), smoothstep(5.2, 5.2 - aa, gd) * 0.55);
          c = mix(c, red, smoothstep(0.07 + aa, 0.07, abs(gd - 5.2)) * step(0.0, G.y));
          c = mix(c, red, smoothstep(0.07 + aa, 0.07, abs(G.y)));
          float ce = length(G - vec2(0.0, 26.0));
          c = mix(c, blue, smoothstep(0.08 + aa, 0.08, abs(ce - 6.0)) + smoothstep(0.4, 0.4 - aa, ce));
          c = mix(c, red, smoothstep(0.16 + aa, 0.16, abs(G.y - 26.0)) * step(0.5, fract(G.x * 0.5) + step(6.0, ce) * 0.0));
          c = mix(c, blue, smoothstep(0.16 + aa, 0.16, abs(G.y - 14.0)));
          for (int i = 0; i < 2; i++) { vec2 q = G - vec2(i == 0 ? 11.0 : -11.0, 7.5); float e = length(q); c = mix(c, red, smoothstep(0.06 + aa, 0.06, abs(e - 3.4)) + smoothstep(0.35, 0.35 - aa, e)); }
        }
        // On top: scratches, a dusting the wind has swept into drifts, and fresh cracks.
        gScore = clamp(scores(P, 7.0, 1.0) + scores(P + 31.0, 11.0, 2.0) + scores(P * 1.0 + 7.0, 4.3, 3.0) * 0.7, 0.0, 1.0) * (1.0 - smoothstep(20.0, 48.0, far));
        vec3 snow = vec3(0.7, 0.76, 0.86) * (0.86 + 0.2 * fbm(P * 1.3));
        c = mix(c, vec3(0.6, 0.68, 0.76), gScore * 0.42);
        c = mix(c, snow, dust * 0.92);
        vec2 ck = ${run ? 'vec2(0.0)' : 'far < 45.0 ? cracks(P) : vec2(0.0)'};
        c = mix(c, vec3(0.75, 0.86, 0.94), ck.y * 0.7);
        c = mix(c, vec3(0.005, 0.03, 0.06), ck.x);
        c = mix(c, vec3(0.8, 0.92, 0.97), smoothstep(0.14, 0.0, hole));
        gDust = dust;
        float shine = (0.17 + 0.75 * pow(max(1.0 - up, 0.0), 2.6)) * (1.0 - dust * 0.94) * (1.0 - gScore * 0.35) * (1.0 - max(ck.x, ck.y * 0.6));
        ${run ? 'gShine = clamp(shine * 0.62, 0.0, 0.62); diffuseColor = vec4(c * (1.0 - gShine), 1.0);' : 'diffuseColor = vec4(c, 1.0 - clamp(shine, 0.0, 0.94));'}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.24, 0.95, max(gDust, gScore * 0.5));')
      // (The sky it would reflect is there already, sharp, underneath.)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 0.0;\nreflectedLight.directSpecular = 0.11 * (1.0 - exp(-reflectedLight.directSpecular * 1.2));')
      .replace('#include <opaque_fragment>', `
        // The lanterns lie in warm pools along both sides, and stand in the ice as long wavering streaks.
        vec2 L = vec2(abs(vW.x) - ${f(LAMPS.x)}, (fract((vW.z - ${f(LAMPS.z)}) / ${f(LAMPS.gap)} + 0.5) - 0.5) * ${f(LAMPS.gap)});
        float lit = smoothstep(-8.0, -13.0, vW.z) * smoothstep(${f(level.home.z - 6)}, ${f(level.home.z)}, vW.z);
        outgoingLight += vec3(1.0, 0.5, 0.17) * lit * (0.05 + 0.42 * gDust + 0.2 * gScore) * 1.5 / (1.0 + dot(L, L) * 0.09);
        // The light of his jets on the ice.
        vec3 J = vW - uJet.xyz; outgoingLight += vec3(1.0, 0.45, 0.14) * uJet.w * (0.16 + 0.3 * gDust) / (1.0 + dot(J, J) * 0.35);
        ${run ? 'outgoingLight += evening(reflect(normalize(vW - cameraPosition), normalize(vUp + vec3(fbm(vW.xz * 0.8) - 0.5, 0.0, fbm(vW.zx * 0.8 + 5.0) - 0.5) * 0.1))) * gShine;' : ''}
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', 'float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, fogFactor);');
  };
  m.customProgramCacheKey = () => `lake${gx}${gz}${gw}${!!run}`;
  if (run) return m;
  const z1 = 0, z0 = level.home.z - 12, geo = new THREE.PlaneGeometry(56, z1 - z0).rotateX(-H).translate(0, LAKE_Y, (z1 + z0) / 2);
  const mesh = new THREE.Mesh(geo, m);
  mesh.receiveShadow = true;
  mesh.renderOrder = -5;
  return mesh;
}

/** The banks: snow wherever it isn't lake. */
function createBanks(level) {
  const xs = [], group = new THREE.Group(), mat = iceMaterial({ snowLine: 0.5, ground: true });
  for (let x = 0; x <= 30; x += 0.75) xs.push(x);
  xs.push(32, 35, 39, 44, 50, 58, 70, 90);
  const cols = [...xs.slice(1).reverse().map((x) => -x), ...xs], N = cols.length, step = 0.75;
  for (let top = level.run ? 0 : 40; top > level.home.z - 70; top -= 90) {
    const pos = [], idx = [], rows = 90 / step;
    for (let i = 0; i <= rows; i++) for (const x of cols) pos.push(x, landHeight(level, x, top - i * step), top - i * step);
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < N - 1; j++) {
        const a = i * N + j, q = [a, a + 1, a + N, a + N + 1];
        if (q.every((n) => pos[n * 3 + 1] < LAKE_Y + 0.001)) continue;
        idx.push(a, a + 1, a + N, a + 1, a + N + 1, a + N);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.userData.tint = '#e6edf7';
    group.add(m);
  }
  return group;
}

// ── Things standing about ─────────────────────────────────────────────────
const WOOD = { c: '#6d4a2f', r: 0.85 }, OAK = { c: '#8a6238', r: 0.8 }, SNOW = { c: '#eef4fb', r: 0.92 }, IRON = { c: '#30353f', m: 0.6, r: 0.5 }, LIGHT = { c: '#ffb45a', e: 1 };
const drift = (rx, ry, rz) => new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, H).scale(rx, ry, rz);
const HUTS = [['#a8362c', '#f2e8d8'], ['#2c6a8c', '#f2e8d8'], ['#d49a34', '#5a3a22']];

/** A fishing hut: painted boards, one lit window, a stovepipe, and a foot of snow on the roof. */
function hutGeometry(n) {
  const k = new Kit(), [paint, trim] = HUTS[n % HUTS.length], P = { c: paint, r: 0.75 }, T = { c: trim, r: 0.7 }, W = 2.7, D = 2.5, hgt = 2;
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    const x = (i - 4) * (W / 9), rise = 0.72 * (1 - Math.abs(x) / (W / 2));
    k.add('', box(W / 9 - 0.025, hgt + rise, 0.07), P, [x, 0.12 + (hgt + rise) / 2, (s * D) / 2]);
  }
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) k.add('', box(0.07, hgt, D / 8 - 0.025), P, [(s * W) / 2, 0.12 + hgt / 2, (i - 3.5) * (D / 8)]);
  k.add('', box(W - 0.1, hgt, D - 0.1), IRON, [0, 0.1 + hgt / 2, 0]);
  for (const s of [-1, 1]) for (const q of [-1, 1]) k.add('', box(0.13, hgt + 0.05, 0.13), T, [(s * W) / 2, 0.12 + hgt / 2, (q * D) / 2]);
  // On runners, to be dragged out when the ice is thick enough.
  for (const s of [-1, 1]) k.add('', tube([[s * 0.95, 0.3, 1.85], [s * 0.95, 0.06, 1.45], [s * 0.95, 0.05, -1.5]], [0.06, 0.06], { n: 6, seg: 14 }), WOOD);
  const a = Math.atan2(0.72, W / 2), L = Math.hypot(0.72, W / 2) + 0.3;
  for (const s of [-1, 1]) {
    k.add('', box(L, 0.08, D + 0.5), WOOD, [(s * (W / 2 + 0.12)) / 2, 2.12 + 0.33, 0], [0, 0, -s * a]);
    k.add('', drift(L * 0.55, 0.3, D * 0.62), SNOW, [(s * (W / 2 + 0.1)) / 2, 2.47, 0], [0, 0, -s * a]);
  }
  k.add('', drift(0.4, 0.22, D * 0.6), SNOW, [0, 2.82, 0]);
  // Door on the front, with the window in it; a lamp over it; a row of fish hung up to dry.
  k.add('', box(0.92, 1.62, 0.06), T, [0.45, 0.95, D / 2 + 0.05]);
  k.add('', box(0.78, 1.5, 0.05), WOOD, [0.45, 0.93, D / 2 + 0.08]);
  k.add('', box(0.42, 0.42, 0.04), LIGHT, [0.45, 1.3, D / 2 + 0.1]);
  for (const [w, h] of [[0.5, 0.045], [0.045, 0.5]]) k.add('', box(w, h, 0.05), T, [0.45, 1.3, D / 2 + 0.115]);
  for (const s of [-1, 1]) k.add('', box(0.04, 0.62, 0.62), LIGHT, [(s * W) / 2 + s * 0.03, 1.3, 0.1]), k.add('', box(0.06, 0.66, 0.05), T, [(s * W) / 2 + s * 0.04, 1.3, 0.1]), k.add('', box(0.06, 0.05, 0.66), T, [(s * W) / 2 + s * 0.04, 1.3, 0.1]);
  k.add('', cyl(0.1, 0.1, 1.1, 14), IRON, [-0.75, 2.85, -0.6]);
  k.add('', new THREE.ConeGeometry(0.2, 0.16, 14), IRON, [-0.75, 3.48, -0.6]);
  k.add('', cyl(0.012, 0.012, 1.0, 5), IRON, [-0.72, 1.72, D / 2 + 0.16], [0, 0, H]);
  for (let i = 0; i < 4; i++) {
    const x = -1.1 + i * 0.26, F = { c: ['#8fa9ba', '#b7c4cc'][i % 2], m: 0.4, r: 0.35 };
    k.add('', orb(0.09, 10), F, [x, 1.46, D / 2 + 0.16], [0, 0, 0], [0.7, 2, 0.5]);
    k.add('', new THREE.ConeGeometry(0.08, 0.15, 4), F, [x, 1.25, D / 2 + 0.16], [0, 0, 0], [1, 1, 0.3]);
  }
  return k.build();
}
/** @param judge how many marks out of ten he is holding up, or nothing at all */
function snowmanGeometry(n, judge = false) {
  const k = new Kit(), COAL = { c: '#14161c', r: 0.7 }, S = { c: ['#c8322a', '#2f6fb0', '#3a8a4a'][n % 3], r: 0.9 };
  k.add('', new THREE.SphereGeometry(0.82, 28, 18), SNOW, [0, 0.62, 0], [0, 0, 0], [1, 0.9, 1]);
  k.add('', new THREE.SphereGeometry(0.6, 26, 16), SNOW, [0, 1.55, 0], [0, 0, 0], [1, 0.94, 1]);
  k.add('', new THREE.SphereGeometry(0.42, 24, 16), SNOW, [0, 2.26, 0]);
  for (let i = 0; i < 3; i++) k.add('', orb(0.055, 8), COAL, [0, 1.3 + i * 0.22, 0.56 + (i === 1 ? 0.04 : 0)]);
  for (const x of [-1, 1]) k.add('', orb(0.055, 8), COAL, [x * 0.15, 2.36, 0.37]);
  for (let i = 0; i < 5; i++) k.add('', orb(0.03, 6), COAL, [(i - 2) * 0.085, 2.1 + Math.abs(i - 2) ** 2 * 0.018, 0.39]);
  k.add('', new THREE.ConeGeometry(0.065, 0.46, 10), { c: '#e8762a', r: 0.7 }, [0, 2.26, 0.6], [H, 0, 0]);
  k.add('', ring(0.36, 0.09, 26, 8), S, [0, 1.95, 0], [H, 0, 0]);
  k.add('', box(0.17, 0.62, 0.07), S, [0.22, 1.66, 0.52], [-0.25, 0, 0.12]);
  if (n % 2 && !judge) {
    // A saucepan for a helmet.
    k.add('', cyl(0.4, 0.4, 0.32, 24), { c: '#8b95a6', m: 0.7, r: 0.35 }, [0, 2.62, 0]);
    k.add('', box(0.09, 0.05, 0.55), IRON, [0.1, 2.68, -0.62]);
  } else {
    k.add('', cyl(0.46, 0.46, 0.05, 26), COAL, [0, 2.56, 0], [0.06, 0, 0]);
    k.add('', cyl(0.29, 0.31, 0.46, 24), COAL, [0, 2.8, 0], [0.06, 0, 0]);
    k.add('', cyl(0.317, 0.317, 0.09, 24), S, [0, 2.65, 0], [0.06, 0, 0]);
  }
  const arm = (s, p) => k.add('', tube(p.map(([x, y, z]) => [x * s, y, z]), [0.045, 0.035, 0.02], { n: 6, seg: 12 }), WOOD);
  if (judge) for (const s of [-1, 1]) arm(s, [[0.5, 1.7, 0.1], [0.62, 1.85, 0.5], [0.4, 2.0, 0.78]]);
  else arm(1, [[0.5, 1.7, 0], [1.0, 1.9, 0.1], [1.32, 2.3, 0.05]]), arm(-1, [[0.5, 1.7, 0], [0.85, 1.4, 0.3], [0.8, 1.05, 0.55]]);
  if (!judge) {
    // One of the team, evidently.
    k.add('', box(0.06, 1.75, 0.09), OAK, [-0.95, 0.95, 0.62], [0.32, 0, 0.12]);
    k.add('', box(0.07, 0.16, 0.55), OAK, [-1.06, 0.12, 1.1], [0, 0.3, 0]);
  }
  return k.build();
}

/** The goal: red pipes, a net of cord, and the lamp over it that goes round when somebody scores. */
function createGoal(level) {
  const g = level.goals[0], group = new THREE.Group(), k = new Kit(), RED = { c: '#d01c18', m: 0.1, r: 0.35 }, hgt = 2, deep = 1.7, W = g.w + 0.12;
  for (const s of [-1, 1]) {
    k.add('', cyl(0.1, 0.1, hgt, 14), RED, [s * W, hgt / 2, 0]);
    k.add('', tube([[s * W, hgt, 0], [s * W * 0.97, hgt * 0.94, -deep * 0.45], [s * W * 0.93, hgt * 0.4, -deep * 0.9], [s * W * 0.92, 0.05, -deep]], [0.05, 0.05], { n: 8, seg: 18 }), RED);
    k.add('', cyl(0.05, 0.05, deep, 8), RED, [s * W * 0.96, 0.06, -deep / 2], [H, 0, 0]);
  }
  k.add('', cyl(0.1, 0.1, W * 2 + 0.2, 14), RED, [0, hgt, 0], [0, 0, H]);
  k.add('', cyl(0.05, 0.05, W * 1.84, 10), RED, [0, 0.06, -deep], [0, 0, H]);
  const look = hardMaterial({ frost: 0.1, hot: 0.7 });
  const frame = new THREE.Mesh(k.build(), look.material);
  frame.castShadow = true;
  // The net hangs a little and jumps when it's hit.
  const pts = [], S = 28, T = 12, at = (u, v) => {
    const a = v * H, y = hgt * Math.cos(a) ** 0.7, z = -deep * Math.sin(a) ** 0.8;
    return [(u * 2 - 1) * W * (1 - 0.07 * v), y - 0.08 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), z];
  };
  const seg = (a, b) => pts.push(...a, ...b);
  for (let i = 0; i <= S; i++) for (let j = 0; j < T; j++) seg(at(i / S, j / T), at(i / S, (j + 1) / T));
  for (let j = 1; j <= T; j++) for (let i = 0; i < S; i++) seg(at(i / S, j / T), at((i + 1) / S, j / T));
  for (const s of [0, 1]) for (let i = 1; i < 6; i++) for (let j = 0; j < T; j++) {
    const a = at(s, j / T), b = at(s, (j + 1) / T), q = i / 6;
    seg([a[0], a[1] * q, a[2]], [b[0], b[1] * q, b[2]]);
  }
  const netGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const net = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: '#dfe6f0', transparent: true, opacity: 0.75 }));
  const under = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: '#8f98ac' }));
  under.scale.y = -1;
  const lamp = new Kit();
  lamp.add('', cyl(0.05, 0.07, 1.0, 10), IRON, [0, 2.5, 0]);
  lamp.add('', cyl(0.24, 0.27, 0.13, 20), IRON, [0, 3.02, 0]);
  lamp.add('', new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, H).scale(1, 1.3, 1), { c: '#ff1a0c', e: 1 }, [0, 3.08, 0]);
  const lampMat = hardMaterial({ frost: 0, hot: 0.7 });
  const top = new THREE.Mesh(lamp.build(), lampMat.material);
  // Two beams that sweep round.
  const sweep = new THREE.Mesh(
    mergeGeometries([0, Math.PI].map((a) => new THREE.ConeGeometry(1.5, 9, 20, 1, true).translate(0, -4.5, 0).rotateX(-H).rotateY(a))),
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } }, vertexShader: 'varying float vL; void main() { vL = length(position.xz) / 9.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vL; uniform float uK; void main() { float a = 1.0 - vL; gl_FragColor = vec4(vec3(1.0, 0.09, 0.04) * a * a * uK, 1.0); }' }),
  );
  sweep.position.y = 3.2;
  sweep.visible = false;
  group.add(frame, net, under, top, sweep);
  group.position.set(g.x, LAKE_Y, g.z);
  under.position.y = 0;
  let on = 0, jolt = 0;
  return {
    group, solid: [frame, top],
    /** Somebody has scored. */
    score() { on = 3.2; jolt = 1; },
    update(dt, t) {
      on = Math.max(0, on - dt);
      jolt = Math.max(0, jolt - dt * 1.6);
      const k = Math.min(1, on * 2);
      sweep.visible = k > 0;
      sweep.rotation.y = t * 7;
      sweep.material.uniforms.uK.value = k * 0.6;
      lampMat.uniforms.uHot.value = 0.7 + k * (5 + 4 * Math.sin(t * 14));
      net.scale.z = under.scale.z = 1 + jolt * 0.45 * Math.sin(jolt * 26);
      frame.position.z = -jolt * 0.06 * Math.abs(Math.sin(jolt * 40));
    },
  };
}

/** Strings of lamps from post to post along both banks, and across the ice at each gate and at the end. */
function createLanterns(level) {
  const posts = new Kit(), wire = [], bulbs = [], COLOURS = ['#ffb45a', '#ffb45a', '#ff6a4a', '#ffb45a', '#ffd98a', '#7ad08a', '#ffb45a', '#6ab0ff'];
  const hang = (a, b, sag, n) => {
    let was = null;
    for (let i = 0; i <= n; i++) {
      const k = i / n, p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k];
      if (was) wire.push(...was, ...p);
      was = p;
      if (i && i < n) bulbs.push([p[0], p[1] - 0.13, p[2], COLOURS[bulbs.length % COLOURS.length], 1]);
    }
  };
  for (const s of [-1, 1]) {
    let last = null;
    for (let z = LAMPS.z; z > level.home.z - 8; z -= LAMPS.gap) {
      const x = s * LAMPS.x, y = landHeight(level, x, z), top = LAKE_Y + LAMPS.y;
      posts.add('', cyl(0.07, 0.1, top - y + 0.9, 9), WOOD, [x, (top + y) / 2 + 0.05, z]);
      posts.add('', drift(0.14, 0.12, 0.14), SNOW, [x, top + 0.5, z]);
      posts.add('', box(0.75, 0.07, 0.07), WOOD, [x - s * 0.3, top + 0.28, z]);
      posts.add('', cyl(0.13, 0.13, 0.05, 12), IRON, [x - s * 0.62, top + 0.12, z]);
      posts.add('', cyl(0.13, 0.13, 0.04, 12), IRON, [x - s * 0.62, top - 0.24, z]);
      bulbs.push([x - s * 0.62, top - 0.06, z, '#ff9a3c', 1.9]);
      const at = [x, top + 0.3, z];
      if (last) hang(last, at, 0.75, 9);
      last = at;
    }
  }
  const T = LAKE_Y + 6.4;
  for (const z of [...level.encounters.map((e) => e.gateZ + 6), level.home.z + 9]) {
    for (const s of [-1, 1]) posts.add('', cyl(0.11, 0.15, 7.4, 10), WOOD, [s * 23.4, LAKE_Y + 3, z]);
    hang([-23.4, T, z], [23.4, T, z], 1.5, 34);
  }
  const wood = new THREE.Mesh(posts.build(), hardMaterial({ frost: 0.1 }).material);
  wood.castShadow = true;
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), new THREE.LineBasicMaterial({ color: '#1c2030' }));
  const lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 8).scale(1, 1.25, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), bulbs.length), o = new THREE.Object3D(), c = new THREE.Color();
  const haloAt = [], haloC = [];
  bulbs.forEach(([x, y, z, col, s], i) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    o.updateMatrix();
    lamp.setMatrixAt(i, o.matrix);
    lamp.setColorAt(i, c.set(col).multiplyScalar(2.6));
    for (const up of [1, -1]) haloAt.push(x, up > 0 ? y : 2 * LAKE_Y - y, z), haloC.push(...c.set(col).multiplyScalar((up > 0 ? 0.5 : 0.3) * s).toArray(), s);
  });
  lamp.frustumCulled = false;
  // Their glow, here and in the ice.
  const hg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(haloAt, 3)).setAttribute('aC', new THREE.Float32BufferAttribute(haloC, 4));
  const halo = new THREE.Points(hg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uScale: { value: 600 } },
    vertexShader: `attribute vec4 aC; varying vec3 vC; uniform float uTime, uScale; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vC = aC.rgb * (0.88 + 0.12 * sin(uTime * 3.0 + position.z * 2.0 + position.x)) * exp(mv.z * 0.012); gl_Position = projectionMatrix * mv; gl_PointSize = min(1.15 * aC.w * uScale / -mv.z, 240.0); }`,
    fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, k = max(1.0 - d, 0.0); gl_FragColor = vec4(vC * (k * k * 0.55 + k * k * k * k * k * k * 1.2), 1.0); }',
  }));
  halo.frustumCulled = false;
  // Before the ice goes on, those in it; after it, the same again for those above, which it can't cover.
  const deep = halo.clone();
  deep.renderOrder = -6;
  halo.renderOrder = 46;
  return { group: [wood, lines, lamp, halo, deep], solid: [wood], lamp, halo };
}

/** Boards down to the ice, a bench to sit on, and a sign that says what's at the end of it. */
function createJetty(level) {
  const k = new Kit(), rng = createRng(12), off = level.run?.top ?? 0, base = landHeight(level, 0, off - 5), y = (z) => landHeight(level, 0, z + off) - base;
  for (let z = 6.5; z > level.shore + 0.3; z -= 0.31) k.add('', box(2.7 + rng() * 0.16, 0.07, 0.27), { c: ['#7a5a3a', '#6d4f33', '#866644'][Math.floor(rng() * 3)], r: 0.85 }, [(rng() - 0.5) * 0.08, y(z) + 0.09, z], [Math.atan2(y(z - 0.3) - y(z + 0.3), 0.6), (rng() - 0.5) * 0.03, 0]);
  for (let z = 5.5; z > level.shore; z -= 2.6) for (const s of [-1, 1]) {
    k.add('', cyl(0.1, 0.11, 1.5, 10), WOOD, [s * 1.5, y(z) + 0.35, z]);
    k.add('', drift(0.14, 0.12, 0.14), SNOW, [s * 1.5, y(z) + 1.1, z]);
  }
  for (const s of [-1, 1]) {
    const p = [];
    for (let z = 5.5; z > level.shore; z -= 1.3) p.push([s * 1.5, y(z) + 0.92 - (Math.round((5.5 - z) / 1.3) % 2) * 0.16, z]);
    k.add('', tube(p, [0.03, 0.03], { n: 6, seg: 50 }), { c: '#b79a6a', r: 0.9 });
  }
  // The bench is where he sits to pull them on.
  for (const q of [-1, 0, 1]) k.add('', box(1.9, 0.06, 0.15), OAK, [2.75, y(-5) + 0.62, -5 + q * 0.17]);
  for (const s of [-1, 1]) k.add('', box(0.1, 0.6, 0.5), WOOD, [2.75 + s * 0.75, y(-5) + 0.3, -5]);
  k.add('', drift(0.5, 0.1, 0.2), SNOW, [3.2, y(-5) + 0.65, -5.05]);
  k.add('', cyl(0.07, 0.08, 2.3, 9), WOOD, [-2.3, y(-3) + 1.1, -3]);
  k.add('', box(1.35, 0.72, 0.08), OAK, [-2.3, y(-3) + 1.95, -2.93], [0, 0.18, 0.03]);
  k.add('', drift(0.72, 0.12, 0.1), SNOW, [-2.3, y(-3) + 2.31, -2.93], [0, 0.18, 0.03]);
  // On the sign, a skate: boot, sole, blade.
  const at = ([x, h]) => [-2.3 + x, y(-3) + 1.95 + h, -2.865 - x * 0.18];
  for (const [w, h, p, r] of [[0.2, 0.3, [-0.12, 0.1], 0], [0.38, 0.16, [0.0, -0.03], 0], [0.5, 0.04, [0.02, -0.2], 0], [0.03, 0.1, [-0.12, -0.15], 0], [0.03, 0.1, [0.13, -0.15], 0]]) k.add('', box(w, h, 0.02), { c: h > 0.05 && w > 0.1 ? '#f4efe2' : '#262b36', r: 0.6 }, at(p), [0, 0.18, r]);
  const m = new THREE.Mesh(k.build(), hardMaterial({ frost: 0.05 }).material);
  m.position.set(0, base, off);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Numbers on a card, held up by a snowman. */
function scoreCard(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 176;
  const x = c.getContext('2d');
  x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, 256, 176);
  x.strokeStyle = '#b3201a'; x.lineWidth = 12; x.strokeRect(10, 10, 236, 156);
  x.fillStyle = '#1a1c26'; x.font = 'bold 104px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 128, 94);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.79), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide }));
}
/** The end of the lake: the judges at their table, an arch of lights, and the way home. */
function createFinish(level, hard) {
  const { x, z } = level.home, g = new THREE.Group(), k = new Kit(), solid = [];
  const add = (geo, px, pz, turn, mat = hard) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, 0, pz);
    m.rotation.y = turn;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    solid.push(m);
    return m;
  };
  k.add('', box(7.4, 0.12, 1.1), OAK, [0, 1.0, 1.15]);
  k.add('', box(7.2, 0.95, 0.1), { c: '#28324c', r: 0.9 }, [0, 0.5, 1.6]);
  for (let i = 0; i < 9; i++) k.add('', orb(0.06, 8), LIGHT, [-3.4 + i * 0.85, 0.84, 1.69]);
  add(k.build(), 0, 0, 0);
  const cards = [-2.4, 0, 2.4].map((px, i) => {
    add(snowmanGeometry(i * 2, true), px, 0, px * -0.05);
    const c = scoreCard(['9.9', '10', '9.9'][i]);
    c.position.set(px, 2.95, 0.86);
    g.add(c);
    return c;
  });
  // An arch of ice blocks over it all.
  const rng = createRng(8), list = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI, b = bergGeometry(rng, 1.35, 1.45, 1.2, 0.86);
    list.push(b.translate(0, -0.5, 0).rotateZ(a - H).translate(-Math.cos(a) * 6.4, Math.sin(a) * 6.2 + 0.1, -1.4));
  }
  const arch = add(mergeGeometries(list), 0, 0, 0, iceMaterial({ flat: true, snowLine: 0.62 }));
  arch.userData.tint = '#8fc4dc';
  g.position.set(x, LAKE_Y, z - 6.2);
  return { group: g, solid, cards };
}

/** Pines round the lake, on its banks and up the hills. */
function lakeTrees(level) {
  const rng = createRng(17), out = [];
  for (let z = level.run ? 4 : 34; z > level.home.z - 46; z -= 1.35)
    for (const s of [-1, 1]) {
      if (rng() > 0.62 + 0.38 * Math.sin(z * 0.06 + s * 2.1)) continue;
      const x = s * (27 + rng() ** 1.4 * 40), h = 5.5 + rng() ** 1.4 * 11;
      out.push({ x, y: landHeight(level, x, z) - 0.15, z, h, r: 0.07 + h * 0.021, seed: rng() });
    }
  // And across both ends.
  for (let x = -26; x <= 26; x += 1.7) {
    const z = level.home.z - 17 - rng() * 22, h = 6 + rng() * 9;
    out.push({ x, y: landHeight(level, x, z) - 0.15, z, h, r: 0.07 + h * 0.021, seed: rng() });
  }
  return out;
}
/** The same trees as the ice shows them: snowy cones are plenty, upside down. */
function treesBelow(trees) {
  const TIERS = 7, N = 11, list = Array.from({ length: TIERS }, (_, i) => {
    // Each whorl of branches a ragged star, drooping at the tips.
    const k = i / TIERS, r = 0.2 * (1 - k * 0.9), h = 0.22 * (1 - k * 0.35), g = new THREE.ConeGeometry(r, h, N * 2, 1, true).translate(0, 0.17 + i * 0.112, 0), q = g.attributes.position;
    for (let j = 0; j < q.count; j++) if (q.getY(j) < 0.17 + i * 0.112) { const s = 0.62 + 0.5 * ((Math.round((Math.atan2(q.getX(j), q.getZ(j)) / Math.PI) * N) + i) & 1); q.setXYZ(j, q.getX(j) * s, q.getY(j) - (s - 0.62) * 0.05, q.getZ(j) * s); }
    g.computeVertexNormals();
    return g;
  }), geo = mergeGeometries(list), p = geo.attributes.position, col = [], per = p.count / TIERS;
  for (let i = 0; i < p.count; i++) col.push(...(p.getY(i) > 0.17 + Math.floor(i / per) * 0.112 ? [0.62, 0.66, 0.78] : [0.13, 0.17, 0.2]));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.InstancedMesh(geo, flipped(new THREE.MeshLambertMaterial({ vertexColors: true })), trees.length), o = new THREE.Object3D();
  trees.forEach((t, i) => {
    o.position.set(t.x, t.y, t.z);
    o.scale.setScalar(t.h);
    o.rotation.y = t.seed * 6;
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.frustumCulled = false;
  return m;
}

/** Trails of water behind the machine, freezing as you look: darker than the ice, and brighter where the sky catches them. */
class Slicks {
  constructor(max = 90) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-H);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { ...shared },
      vertexShader: 'varying vec2 vP; varying vec3 vW; varying float vK; void main() { vP = position.xz * 2.0; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vK = length(instanceMatrix[1].xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vP; varying vec3 vW; varying float vK; uniform float uTime; ${NOISE}
        void main() {
          float e = length(vP) + (fbm(vW.xz * 0.9) - 0.5) * 0.7, a = smoothstep(0.95, 0.55, e) * vK;
          vec3 v = normalize(vW - cameraPosition);
          vec2 q = vW.xz * 1.6; float t = uTime * 0.7, h0 = noise(q + t) + noise(q * 2.3 - t), hx = noise(q + t + vec2(0.1, 0.0)) + noise((q + vec2(0.1, 0.0)) * 2.3 - t);
          float glint = smoothstep(0.012, 0.09, hx - h0) * pow(clamp(1.0 + v.y, 0.0, 1.0), 2.0), rim = smoothstep(0.12, 0.0, abs(e - 0.8)) * vK;
          gl_FragColor = vec4(mix(vec3(0.02, 0.1, 0.17), vec3(0.85, 0.62, 0.72), glint * 0.8) + rim * vec3(0.18, 0.3, 0.36), a * 0.62 + rim * 0.12);
        }`,
    }), max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    this.max = max;
  }
  sync(list, life) {
    const n = (this.mesh.count = Math.min(this.max, list.length)), o = _obj;
    for (let i = 0; i < n; i++) {
      const s = list[list.length - n + i], k = Math.min(1, s.t * 3) * Math.min(1, Math.max(0.01, (life - s.t) / 1.5));
      o.position.set(s.x, LAKE_Y + 0.02, s.z);
      o.rotation.set(0, s.yaw, 0);
      o.scale.set(s.r * 2.5, Math.max(0.01, k), s.r * 2.8);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function createLake(scene, source) {
  const level = buildWorld(source), root = new THREE.Group(), rng = createRng(29);
  scene.fog ??= new THREE.FogExp2(LAKE_FOG, 0.007);
  scene.add(root);
  const dome = createDome(), snow = createSnow(), shards = new Shards(), ice = iceSheet(level), banks = createBanks(level);
  const goal = createGoal(level), lights = createLanterns(level), hard = hardMaterial({ frost: 0.1, hot: 2.1 }), jetty = createJetty(level);
  const finish = createFinish(level, hard.material), slicks = new Slicks(), berg = iceMaterial({ flat: true, snowLine: 0.58 });
  const hills = glacierIce(level, iceSheet(level, level.run)), course = createCourse(level);
  root.add(hills, course.group);
  const solid = [banks, ...goal.solid, ...lights.solid, ...finish.solid];
  root.add(dome, snow, ice, banks, shards.mesh, goal.group, ...lights.group, jetty, finish.group, slicks.mesh);

  // What he can skate into.
  const blocks = new Map(), smoke = [];
  let huts = 0, men = 0;
  for (const o of level.obstacles) {
    if (o.look === 'post') continue;
    const own = o.look === 'hut' || o.look === 'snowman';
    let geo;
    if (o.look === 'hut') geo = hutGeometry(huts++);
    else if (o.look === 'snowman') geo = snowmanGeometry(men++);
    else geo = mergeGeometries([bergGeometry(rng, o.w, o.h, o.d, 0.7), ...[0, 1, 2].map((i) => bergGeometry(rng, 0.9, 0.7, 0.8, 0.6).translate(Math.cos(i * 2.1 + o.x) * o.r, 0.05, Math.sin(i * 2.1 + o.x) * o.r))]);
    const m = new THREE.Mesh(geo, own ? hard.material : berg);
    m.position.set(o.x, o.y - (own ? 0 : 0.15), o.z);
    m.rotation.y = own ? -Math.sign(o.x) * 0.55 : rng() * 6;
    m.castShadow = m.receiveShadow = true;
    if (!own) m.userData.tint = '#7fb4cc';
    root.add(m);
    if (!onGlacier(level, o.z)) solid.push(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp, look: o.look, ...(own && { whole: hard.material, worn: () => Object.assign(hardMaterial({ frost: 0.1, hot: 2.1 }).material, { damage: { value: 0 } }) }) });
    if (o.look === 'hut') smoke.push({ id: o.id, at: V(-0.75, 3.6, -0.6).applyEuler(m.rotation).add(m.position) });
  }

  // Peaks all round, pink where the last of the sun still reaches them.
  const list = [];
  for (let z = 40; z > level.home.z - 60; z -= 52) for (const s of [-1, 1]) {
    const h = 48 + rng() * 60, w = h * (1.5 + rng() * 0.6);
    list.push({ x: s * (96 + w * 0.3 + rng() * 50), y: -4, z: z + rng() * 30, w, h, d: w * (0.8 + rng() * 0.4), flutes: 0.34, ribs: 5 + Math.floor(rng() * 4), sharp: 1.25 });
  }
  // And up above, further back from the open ice.
  for (let z = 130; z < level.run.top + 160; z += 92) for (const s of [-1, 1]) {
    const h = 70 + rng() * 75, w = h * (1.5 + rng() * 0.6);
    list.push({ x: s * (150 + w * 0.32 + rng() * 60), y: landHeight(level, 0, Math.min(z, level.run.top - 40)) - 12, z: z + rng() * 40, w, h, d: w * (0.8 + rng() * 0.4), flutes: 0.34, ribs: 5 + Math.floor(rng() * 4), sharp: 1.25 });
  }
  // The head of the valley: two ragged crests, one behind the other.
  const head = [];
  head.push({ range: true, x: -30, y: -10, z: level.home.z - 170, w: 620, h: 175, d: 120, gap: 30, cols: 220, rows: 22, turn: 0 });
  head.push({ range: true, x: 0, y: -14, z: level.home.z - 300, w: 900, h: 270, d: 200, gap: 44, cols: 170, rows: 18, turn: 0 });
  const look = () => mountainMaterial('snow', { haze: '#8a7f9f', fade: 0.62 });
  const peaks = mountains(rng, list, look()), below = new THREE.Mesh(peaks.geometry, flipped(look()));
  const crest = mountains(rng, head, look()), crestBelow = new THREE.Mesh(crest.geometry, below.material);
  below.frustumCulled = crest.frustumCulled = crestBelow.frustumCulled = false;
  root.add(crest, crestBelow);
  const trees = lakeTrees(level), pines = new Pines([...trees, ...glacierTrees(level)], { uSunDir: { value: SUN }, uSunCol: { value: new THREE.Color(0.95, 0.5, 0.42) } });
  const woods = treesBelow(trees);
  root.add(peaks, below, pines.group, woods);

  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, level.halfWidth, 60 + i));
  // One piece each in the ice: they only need to be there until they break.
  const gateBelow = gates.map((g) => {
    root.add(g.group);
    const m = new THREE.Mesh(mergeGeometries(g.parts.map((p) => (p.updateMatrix(), p.geometry.clone().applyMatrix4(p.matrix)))), flipped(new THREE.MeshLambertMaterial({ color: '#86b6cc' })));
    m.frustumCulled = false;
    root.add(m);
    return m;
  });
  const beacon = createBeacon();
  beacon.position.set(level.home.x, 66, level.home.z - 8);
  root.add(beacon);

  root.add(new THREE.HemisphereLight('#8f9be0', '#5a5a86', 1.15));
  const key = new THREE.DirectionalLight('#ffc4a0', 2.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.06;
  const rim = new THREE.DirectionalLight('#ff7f8e', 0.9), cool = new THREE.DirectionalLight('#6f8cff', 0.6);
  root.add(key, key.target, rim, rim.target, cool, cool.target);
  const upside = solid.flatMap((s) => reflect(s));

  // Only a hole shows the water, so that's all there is of it.
  const water = createWater(level, shoreOf(level, 40), LAKE_FOG), pools = Array.from({ length: 8 }, () => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.15, 30).rotateX(-H), water.material);
    m.position.y = -0.12;
    m.visible = false;
    root.add(m);
    return m;
  });
  const walls = breakage.walls(root), floes = new THREE.Group();
  return {
    root, lake: true, slicks, fog: 0.0072, fogColor: LAKE_FOG, gates, shards, beacon, goal, smoke, blocks, pines, finish,
    course, jet: uJet.value,
    above: [dome, snow, ice, hills, course.group, below, woods, peaks, crest, crestBelow, ...gateBelow, ...upside, ...lights.group],
    ice: berg,
    warmIce: () => {
      const g = new THREE.Group(), geo = blocks.values().next().value.mesh.geometry;
      const worn = blocks.values().next().value.worn();
      g.add(new THREE.Mesh(geo, iceMaterial({ flat: true, snowLine: 0.58 })), new THREE.Mesh(geo, worn));
      return g;
    },
    syncIce(world, dt) {
      breakage.sync(world, floes, water, walls);
      const holes = world.holes.slice(-pools.length);
      pools.forEach((m, i) => {
        const h = holes[i];
        m.visible = !!h;
        if (h) m.position.set(h.x, -0.12, h.z), m.scale.setScalar(h.r);
      });
      syncBlocks(world, blocks, berg, dt);
            shards.update(dt, world);
    },
    setPixelScale: (h) => ((snow.material.uniforms.uScale.value = h), (lights.halo.material.uniforms.uScale.value = h)),
    update(dt, focus, camera) {
      const t = (shared.uTime.value += dt);
      // Up on the glacier the horizon is as high as he is, the air is clearer, the peaks at the head of the valley stay as
      // far off as peaks do, and there is nothing yet that has to be upside down.
      const high = THREE.MathUtils.smoothstep(focus.z, 20, 110), near = focus.z < 330 || (this.shown = (this.shown ?? 0) + 1) < 4; // (all of it shown at first, so that it's ready)
      dome.position.set(camera.position.x, LAKE_Y + (focus.y - LAKE_Y) * high, camera.position.z);
      crest.position.z = Math.max(0, focus.z - 330);
      crest.position.y = (focus.y - LAKE_Y) * 0.7 * high;
      if (focus.z > -20 && scene.fog) scene.fog.density = this.fog = THREE.MathUtils.lerp(0.0072, 0.0034, high);
      if (near !== this.near) {
        this.near = near;
        for (const o of [ice, below, crestBelow, woods]) o.visible = near;
      }
      if (focus.z > -60 !== this.hilly) hills.visible = course.group.visible = this.hilly = focus.z > -60;
      if (this.hilly) course.update(dt, t);
      key.target.position.copy(focus).add(_o.set(0, 0, -5));
      key.position.copy(key.target.position).addScaledVector(SUN, 46);
      rim.position.copy(focus).add(_o.set(-16, 9, -14));
      cool.position.copy(focus).add(_o.set(15, 8, -13));
      rim.target.position.copy(focus);
      cool.target.position.copy(focus);
      seeing.uSee.value.copy(focus).y += 1.2;
      pines.update(dt, camera);
      gates.forEach((g, i) => {
        g.update(dt);
        gateBelow[i].visible = g.group.visible && g.t < 0;
      });
      goal.update(dt, t);
      finish.cards.forEach((c, i) => (c.rotation.z = Math.sin(t * 2.1 + i * 1.7) * 0.05));
    },
  };
}
const _o = V(), _obj = new THREE.Object3D();
