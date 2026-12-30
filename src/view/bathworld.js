// Down the drain: first a bathtub out on the ice, then the pipe, then the sea at the bottom of it, floored with old
// bathroom tiles, roofed with suds, and full of everything that ever went down a plughole.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { buildWorld } from '../sim/world.js';
import { roofAt, seaHalf, seabedHeight } from '../sim/dive.js';
import { COURSE, onWall, pipeMid } from '../sim/drain.js';
import { DRAIN } from '../sim/tuning.js';
import { FOG as HAZE, Gate, NOISE, Shards, createSky, createSnow, iceMaterial, syncBlocks } from './environment.js';
import { bergGeometry } from './berg.js';
import { compact, glow, shared } from './materials.js';
import { Kit, STEEL, DARK, box, cyl, hardMaterial, orb, ring, tube } from './arctic.js';
import { FOG, createDome, createExit, createGarden, createMotes, createShafts, createShoals, fogged, litMaterial, scatter, shaftMaterial, sheet } from './deepworld.js';
import { mountainMaterial, mountains } from './mountains.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, H = Math.PI / 2;
/** Bathwater: greener and warmer than the sea under the ice, and a little cloudy with soap. */
const WATER = new THREE.Color('#0a4d60'), DENSITY = 0.018, NIGHT = 0.009, PIPE_FOG = new THREE.Color('#03181c');
const BRASS = { c: '#c98f3c', m: 0.85, r: 0.32 }, ENAMEL = { c: '#f2efe6', r: 0.22 };

/** The colours of a soap film, by how thick it is. */
const FILM = /* glsl */ `vec3 film(float k) { return 0.5 + 0.5 * cos(6.28318 * (k + vec3(0.0, 0.33, 0.67))); }`;

/** A still thing made of parts, in one draw call. */
const thing = (f, look = {}) => {
  const k = new Kit();
  f((geo, fin, p, r, s) => k.add('', geo, fin, p, r, s));
  const m = new THREE.Mesh(k.build(), hardMaterial({ frost: 0, hot: 2, core: 1.6, ...look }).material);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const canvas = (w, h, draw) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// ── The sea ───────────────────────────────────────────────────────────────
/** Blue and white tiles, laid by somebody long ago, cracked and half under the sand. Where the duck lives they make a star. */
const tileMaterial = (arena) => litMaterial('bath-tiles', { roughness: 0.62 }, `float far = length(vViewPosition);
    float n1 = fbm(vW.xz * 0.35), n2 = fbm(vW.xz * 1.7 + n1 * 2.0), n3 = fbm(vW.xz * 0.11 + 7.0);
    vec2 q = (up > 0.62 ? vW.xz : abs(vWN.x) > abs(vWN.z) ? vW.zy : vW.xy) / 1.15;
    vec2 id = floor(q), f = fract(q) - 0.5;
    float near = smoothstep(46.0, 12.0, far), edge = max(abs(f.x), abs(f.y)), r = length(f), c = length(abs(f) - 0.5);
    // A ring in the middle, a quarter ring in each corner, and four petals between.
    float ink = smoothstep(0.035, 0.0, abs(r - 0.17) - 0.02) + smoothstep(0.035, 0.0, abs(c - 0.3) - 0.03) + smoothstep(0.03, 0.0, abs(abs(f.x) - abs(f.y)) - 0.035) * step(0.2, r) * step(r, 0.42);
    ink += smoothstep(0.02, 0.0, r - 0.06);
    vec3 glaze = mix(vec3(0.42, 0.52, 0.5), vec3(0.012, 0.07, 0.27), clamp(ink, 0.0, 1.0) * (0.75 + 0.25 * n2));
    vec2 from = vW.xz - vec2(${arena.x.toFixed(1)}, ${arena.z.toFixed(1)});
    float d = length(from) / 1.65; // the hall is a big one
    if (d < 13.5) {
      // Little stones laid in rings round a compass star.
      float row = floor(d / 0.42), n = max(6.0, floor(row * 6.28318)), a = atan(from.y, from.x) / 6.28318 + 0.5, cell = a * n + hashS(vec2(row, 3.0));
      f = vec2(fract(cell) - 0.5, fract(d / 0.42) - 0.5); id = vec2(floor(cell), row + 400.0); edge = max(abs(f.x), abs(f.y)) * 0.97;
      float k = abs(fract(a * 8.0) - 0.5) * 2.0, k2 = abs(fract(a * 8.0 + 0.5) - 0.5) * 2.0;
      vec3 navy = vec3(0.02, 0.09, 0.26), gold = vec3(0.72, 0.42, 0.07), cream = vec3(0.66, 0.7, 0.62), red = vec3(0.5, 0.06, 0.05);
      glaze = d > 12.2 ? gold : d > 11.2 ? navy : cream;
      if (d < 11.2) glaze = (1.0 - k2) * 9.0 > d + 1.0 ? red : glaze;
      if (d < 11.2) glaze = (1.0 - k) * 11.5 > d ? navy : glaze;
      if (d < 2.4) glaze = d < 1.3 ? red : gold;
    }
    float one = hashS(id + 3.0);
    glaze *= 0.8 + 0.4 * one;
    glaze = mix(glaze, glaze * 0.55 + vec3(0.05, 0.07, 0.04), smoothstep(0.45, 0.8, n2)); // stained
    float gap = smoothstep(0.455, 0.485, edge) * near, gone = step(one, 0.1);
    glaze = mix(glaze, vec3(0.05, 0.075, 0.08), max(gap, gone * 0.85));
    vec3 silt = mix(vec3(0.17, 0.23, 0.23), vec3(0.46, 0.46, 0.37), n2) * (0.84 + 0.2 * sin(vW.z * 3.2 + n1 * 14.0));
    float under = smoothstep(0.42, 0.56, n3 * 0.7 + n1 * 0.3 + (n2 - 0.5) * 0.16 + (d < 13.5 ? -0.13 : 0.02));
    diffuseColor.rgb = mix(glaze, silt, under);`, { light: 1.4 });

/** The surface, seen from below: a thick raft of suds, bright where it is thin. */
function createSuds(level, windows) {
  const at = (x, z) => roofAt(level, z) + 0.55 * Math.sin(x * 0.31 + z * 0.17) + 0.4 * Math.sin(z * 0.29 - x * 0.2) + 0.7;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared, ...fogged, uWin: { value: windows.map((w) => new THREE.Vector3(w.x, w.z, w.r)) } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform float uTime; uniform vec3 uWin[${windows.length}]; ${NOISE} ${FOG} ${FILM}
      // One layer of bubbles: xy the way the nearest one's skin faces, z how near its edge, w which one.
      vec4 suds(vec2 p) {
        vec2 i = floor(p), f = fract(p), v = vec2(0.0); float d1 = 9.0, d2 = 9.0, id = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y)), h = vec2(hashS(i + g), hashS(i + g + 57.0));
          vec2 o = g + 0.5 + 0.42 * sin(h * 6.28 + uTime * 0.25) - f; float d = dot(o, o);
          if (d < d1) { d2 = d1; d1 = d; v = -o; id = h.x; } else if (d < d2) d2 = d;
        }
        return vec4(v, sqrt(d2) - sqrt(d1), id);
      }
      void main() {
        float dist = length(cameraPosition - vW);
        vec4 a = suds(vW.xz * 0.62), b = suds(vW.xz * 1.9 + 11.0);
        float big = smoothstep(0.45, 0.62, fbm(vW.xz * 0.09 + 3.0));
        vec4 s = mix(b, a, step(0.5, big + (a.w - 0.5) * 0.4));
        vec3 N = normalize(vec3(s.xy * 1.5, -0.55)), E = normalize(vec3((vW - cameraPosition).xz, max(vW.y - cameraPosition.y, 0.4)));
        float rim = smoothstep(0.32, 0.0, s.z), lit = 0.5 + 0.5 * dot(normalize(vec2(0.6, -0.8)), normalize(s.xy + 1e-4)) * min(1.0, length(s.xy) * 2.2);
        float calm = smoothstep(9.0, 34.0, dist);
        lit = mix(lit, 0.5, calm * 0.7); rim = mix(rim, 0.3, calm * 0.6);
        vec3 c = mix(vec3(0.012, 0.13, 0.19), vec3(0.12, 0.42, 0.48), lit * (0.35 + 0.65 * fbm(vW.xz * 0.3)));
        c += film(s.w * 2.0 + length(s.xy) * 1.3 + uTime * 0.04 + fbm(vW.xz * 0.5)) * vec3(0.3, 0.2, 0.34) * (0.22 + rim) * 0.6;
        c += vec3(0.45, 0.8, 0.85) * rim * 0.22;
        c += vec3(1.0, 1.0, 0.95) * smoothstep(0.16, 0.05, length(s.xy - vec2(0.2, -0.22))) * 0.55 * (1.0 - calm);
        float open = 0.0;
        for (int i = 0; i < ${windows.length}; i++) { float d = length(vW.xz - uWin[i].xy) / uWin[i].z; open += exp(-d * d * 1.7); }
        c = mix(c, vec3(1.0, 0.97, 0.88) * (1.0 + 0.25 * lit) + film(s.w + s.z * 2.0) * 0.12, clamp(open, 0.0, 1.0) * (0.25 + 0.6 * lit));
        gl_FragColor = vec4(mix(uFog, c, clear(dist)), 1.0);
      }`,
  });
  return sheet(level, at, m, { flip: true });
}

/** The skin of a soap bubble: next to nothing in the middle, all colours at the edge. `move` places each one. */
const bubbleMaterial = (move = '') => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...shared, ...fogged, uTop: { value: 13 }, uDim: { value: 1 } },
  vertexShader: `varying vec3 vN, vV; varying float vK; uniform float uTime, uTop;
    void main() {
      vec3 at = instanceMatrix[3].xyz, p = mat3(instanceMatrix) * position; vK = fract(sin(at.x * 12.9 + at.z * 4.1) * 43758.5);
      ${move}
      vec4 mv = modelViewMatrix * vec4(at + p, 1.0); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `varying vec3 vN, vV; varying float vK; uniform float uTime, uDim; ${FOG} ${FILM}
    void main() {
      vec3 N = normalize(vN), E = normalize(vV); float f = 1.0 - abs(dot(N, E)), d = length(vV), k = clear(d) * smoothstep(1.6, 5.0, d) * uDim;
      vec3 c = film(vK * 3.0 + f * 1.5 + N.y * 0.5 + uTime * 0.06) * (0.05 + pow(max(f, 0.0), 2.2) * 0.85) + vec3(0.8, 1.0, 1.0) * pow(max(f, 0.0), 5.0) * 0.7;
      c += vec3(1.0) * smoothstep(0.965, 0.985, dot(N, normalize(vec3(-0.45, 0.6, 0.66)))) + vec3(0.6, 0.8, 0.8) * smoothstep(0.97, 0.985, dot(N, normalize(vec3(0.5, -0.5, 0.7)))) * 0.5;
      gl_FragColor = vec4(c * k, (0.06 + pow(max(f, 0.0), 3.0) * 0.35) * k);
    }`,
});
function createBubbles(level) {
  const g = new THREE.Group(), rng = createRng(5), ball = new THREE.SphereGeometry(0.5, 20, 14);
  // Big ones wobbling up from the bottom.
  const drift = scatter(ball, bubbleMaterial(`
      float up = fract(vK * 7.0 + uTime * (0.018 + 0.02 * vK));
      p *= 1.0 + 0.07 * sin(uTime * 3.0 + vK * 40.0 + position.y * 5.0);
      p *= smoothstep(0.0, 0.05, up) * smoothstep(1.0, 0.985, up);
      at.y = up * uTop * (1.0 + 0.5 * (1.0 - smoothstep(-216.0, -204.0, at.z)) * smoothstep(-310.0, -296.0, at.z)); at.x += sin(uTime * 0.5 + vK * 50.0) * 1.2; at.z += cos(uTime * 0.37 + vK * 70.0) * 0.9;`), 170, (r) => ({ x: (r() - 0.5) * 40, y: 0, z: 14 - r() * (14 - level.home.z + 10), s: 0.2 + r() ** 3 * 1.0 }), rng);
  // Clumps of foam hanging under the suds, and a few that settled on the bottom.
  const clumps = Array.from({ length: 34 }, (_, i) => ({ x: (rng() - 0.5) * 36, z: 10 - rng() * (10 - level.home.z), low: i % 4 === 0 }));
  const foam = scatter(ball, bubbleMaterial(), 520, (r, i) => {
    const c = clumps[i % clumps.length], a = r() * TAU, d = r() ** 0.6 * 1.7, s = 0.3 + r() * 0.95, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
    const far = c.low && Math.abs(c.x) < seaHalf(level, z) ? seaHalf(level, z) * Math.sign(c.x || 1) : 0;
    return { x: x + far, z, y: c.low ? seabedHeight(level, x + far, z) + s * 0.3 + (1.7 - d) * 0.35 : roofAt(level, z) - 0.1 - (1.7 - d) * 0.75 * r(), s };
  }, rng);
  drift.renderOrder = foam.renderOrder = 46;
  g.add(drift, foam);
  return g;
}

/** Bath salt grown into towers, in the four colours it is sold in. */
const SALTS = ['#ff8fb8', '#58d8d0', '#a58bff', '#ffd27a'];
function saltMaterial(n) {
  const c = new THREE.Color(SALTS[n]), rgb = `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`, damage = { value: 0 };
  const m = litMaterial(`salt${n}`, { flatShading: true, roughness: 0.24 }, `float grain = fbm(vec2(vW.x + vW.z, vW.y) * 0.9), fleck = fbm(vec2(vW.x - vW.z, vW.y * 0.6) * 2.3);
      diffuseColor.rgb = mix(${rgb} * 0.24, ${rgb} * 0.95, grain) + vec3(0.42) * smoothstep(0.52, 0.78, fleck);
      float cut = 1.0 - smoothstep(0.0, 0.03 + 0.07 * uDamage, abs(fbm(vec2(vW.x + vW.z * 1.3, vW.y) * 0.8 + 9.0) - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), cut * step(0.001, uDamage) * 0.85);
      saltGlow = ${rgb} * (0.1 + 0.3 * smoothstep(0.4, 0.75, grain) + cut * uDamage * 0.6);`, { light: 1.2 });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s);
    s.uniforms.uDamage = damage;
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uDamage; vec3 saltGlow;\nvoid main() {').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += saltGlow * (0.55 + 0.7 * pow(max(1.0 - abs(dot(normalize(vViewPosition), normal)), 0.0), 2.0));');
  };
  m.damage = damage;
  return m;
}
const crystal = (r, h, lean = 0, turn = 0) => {
  const g = new THREE.CylinderGeometry(r, r * 0.86, h, 6, 1), tip = new THREE.CylinderGeometry(r * 0.12, r, r * 1.5, 6, 1).translate(0, h / 2 + r * 0.75, 0);
  return [g, tip].map((q) => q.translate(0, h / 2, 0).rotateZ(lean).rotateY(turn));
};
function saltTower(rng, w, h) {
  const g = new THREE.Group(), add = (list, y, flip) => list.forEach((q) => g.add(new THREE.Mesh(flip ? q.rotateX(Math.PI).translate(0, y, 0) : q.translate(0, y, 0))));
  for (let i = 0; i < 7; i++) {
    // Columns side by side, some up from the floor and some down from the roof, passing each other.
    const a = i * 2.4 + rng() * 0.5, d = i ? w * 0.36 : 0, r = w * (0.24 + rng() * 0.1), down = i % 2 === 1;
    add(crystal(r, h * (i ? 0.45 + rng() * 0.32 : 0.86), (rng() - 0.5) * 0.09, rng() * 6).map((q) => q.translate(Math.cos(a) * d, 0, Math.sin(a) * d * (down ? -1 : 1))), down ? h : 0, down);
  }
  for (let i = 0; i < 8; i++) add(crystal(w * (0.13 + rng() * 0.15), h * (0.12 + rng() * 0.26), 0.2 + rng() * 0.5, i * 0.785 + rng() * 0.5), 0);
  for (let i = 0; i < 6; i++) add(crystal(w * (0.11 + rng() * 0.13), h * (0.1 + rng() * 0.16), 0.2 + rng() * 0.5, i * 1.05 + rng() * 0.5), h, true);
  g.children.forEach((m) => (m.material = g.children[0].material));
  return compact(g).children[0].geometry;
}

/** Old copper: bright where it's rubbed, green where it isn't. */
const copperMaterial = () => litMaterial('copper', { metalness: 0.75, roughness: 0.38, color: '#ffffff' }, `float green = fbm(vec2(vW.x + vW.z, vW.y * 0.5) * 0.9), drip = fbm(vec2((vW.x + vW.z) * 3.0, vW.y * 0.35));
    vec3 cop = mix(vec3(0.28, 0.1, 0.045), vec3(0.85, 0.4, 0.2), fbm(vec2(vW.x - vW.z, vW.y) * 2.1));
    diffuseColor.rgb = mix(cop, mix(vec3(0.06, 0.26, 0.22), vec3(0.25, 0.62, 0.52), drip), smoothstep(0.42, 0.66, green * 0.65 + drip * 0.35));`, { light: 0.7 });
function copperPipe(rng, w, h) {
  const g = new THREE.Group(), r = w * 0.62, add = (geo, x = 0, y = 0, z = 0) => g.add(new THREE.Mesh(geo.translate(x, y, z)));
  add(new THREE.CylinderGeometry(r, r, h + 1.6, 30, 1), 0, h / 2);
  const flange = (y) => {
    add(new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.2, 30), 0, y - 0.13);
    add(new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.2, 30), 0, y + 0.13);
    for (let i = 0; i < 10; i++) add(new THREE.CylinderGeometry(0.085, 0.085, 0.64, 6), Math.cos(i * TAU / 10) * r * 1.16, y, Math.sin(i * TAU / 10) * r * 1.16);
  };
  [h * 0.18, h * 0.5, h * 0.84].forEach(flange);
  // A thinner one joins it, with a wheel to turn.
  add(tube([[0, h * 0.34, r * 0.7], [0, h * 0.34, r * 1.7], [0, h * 0.5, r * 2.1], [0, h + 1, r * 2.1]], [r * 0.3, r * 0.3], { n: 14, seg: 26 }).rotateY(0.6));
  add(new THREE.TorusGeometry(r * 0.62, 0.07, 8, 26).translate(0, h * 0.66, r * 1.42));
  add(new THREE.CylinderGeometry(0.07, 0.07, r * 0.6, 8).rotateX(H).translate(0, h * 0.66, r * 1.18));
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.045, 0.045, r * 1.2, 6).rotateZ(i * Math.PI / 4).translate(0, h * 0.66, r * 1.42));
  g.children.forEach((m) => (m.material = g.children[0].material));
  return compact(g).children[0].geometry.rotateY(rng() * 0.8 - 0.4);
}

/** Everything lying about: giant soap, sponges, toothbrushes, a bottle someone finished, taps left running. */
function createLitter(level) {
  const g = new THREE.Group(), rng = createRng(44), floor = (x, z) => seabedHeight(level, x, z);
  const put = (m, x, z, up = 0, rot = [0, 0, 0], s = 1) => {
    m.position.set(x, floor(x, z) + up, z);
    m.rotation.set(...rot);
    m.scale.setScalar(s);
    g.add(m);
    return m;
  };
  // Soap.
  const stamp = canvas(512, 256, (q, w, h) => {
    q.font = '900 124px Georgia, serif';
    q.textAlign = 'center';
    for (const [d, c] of [[3, 'rgba(255,255,255,.75)'], [-3, 'rgba(60,30,50,.45)'], [0, 'rgba(120,80,100,.35)']]) {
      q.fillStyle = q.strokeStyle = c;
      q.fillText('POLAR', w / 2 + d, 126 + d);
      q.font = 'italic 700 44px Georgia, serif';
      q.fillText('extra slippery', w / 2 + d, 192 + d);
      q.font = '900 124px Georgia, serif';
      q.lineWidth = 7;
      q.strokeRect(24 + d, 20 + d, w - 48, h - 40);
    }
  });
  const bar = new THREE.SphereGeometry(1, 48, 32), at = bar.attributes.position, pow = (v, k) => Math.sign(v) * Math.abs(v) ** k;
  for (let i = 0; i < at.count; i++) at.setXYZ(i, pow(at.getX(i), 0.42) * 2.1, pow(at.getY(i), 0.5) * 0.72 * (1 - 0.06 * Math.cos(at.getX(i) * 3)), pow(at.getZ(i), 0.42) * 1.25);
  bar.computeVertexNormals();
  const face = new THREE.PlaneGeometry(3.3, 1.65).rotateX(-H).translate(0, 0.735, 0), ink = new THREE.MeshStandardMaterial({ map: stamp, transparent: true, depthWrite: false, roughness: 0.5 });
  for (const [x, z, c, ry, rz, s] of [[13, -9, '#f2a9c4', 0.6, 0.25, 1.2], [-14.5, -57, '#a9e0c8', -0.5, -0.3, 1.5], [14, -118, '#f3e0a4', 0.4, 0.2, 1.3], [-14, -166, '#c3b4f0', 1.1, -0.2, 1.4], [15, -208, '#f2a9c4', -0.7, 0.35, 1.6], [-14, -280, '#a9e0c8', 0.5, -0.25, 1.5]]) {
    const b = new THREE.Group(), body = new THREE.Mesh(bar, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.4, emissive: c, emissiveIntensity: 0.07 }));
    body.castShadow = body.receiveShadow = true;
    b.add(body, new THREE.Mesh(face, ink));
    put(b, x, z, 0.55 * s, [0.12, ry, rz], s);
  }
  // Sponges: full of holes, some of them deep.
  const sponge = litMaterial('sponge', { roughness: 1, color: '#ffffff' }, `vec2 sp = (abs(vWN.y) > 0.6 ? vW.xz : abs(vWN.x) > 0.6 ? vW.zy : vW.xy) * 2.6, si = floor(sp), sf = fract(sp); float hole = 9.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), h = vec2(hashS(si + g), hashS(si + g + 31.0)); hole = min(hole, length(g + h - sf) - 0.12 - 0.26 * h.x * h.y); }
      diffuseColor.rgb *= mix(0.12, 1.0, smoothstep(-0.05, 0.1, hole)) * (0.8 + 0.4 * noise(vW.xz * 9.0));`, { light: 0.9 });
  const lump = new THREE.IcosahedronGeometry(1, 5), lp = lump.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const [x, y, z] = [lp.getX(i), lp.getY(i), lp.getZ(i)], k = 1 + 0.12 * Math.sin(x * 4 + 1) * Math.cos(z * 3.4) + 0.08 * Math.sin(y * 6 + z * 3);
    lp.setXYZ(i, x * k, y * k * 0.72, z * k);
  }
  lump.computeVertexNormals();
  const sponges = scatter(lump, sponge, 26, (r) => { const s = r() < 0.5 ? -1 : 1, x = s * (13 + r() * 7), z = 8 - r() * (10 - level.home.z), k = 0.7 + r() * 1.7; return { x, z, y: floor(x, z) + k * 0.35, s: k }; }, rng);
  const shades = ['#f2c832', '#f28a3c', '#e86a8c', '#7ac46a'].map((c) => new THREE.Color(c));
  for (let i = 0; i < 26; i++) sponges.setColorAt(i, shades[i % 4]);
  sponges.castShadow = true;
  g.add(sponges);
  // Loose crystals.
  for (let n = 0; n < 4; n++) g.add(scatter(compact((() => { const q = new THREE.Group(); [[0.3, 1.2, 0.1, 0], [0.2, 0.8, 0.7, 1], [0.22, 0.7, 0.8, 3], [0.16, 0.6, 0.9, 5]].flatMap((a) => crystal(...a)).forEach((x) => q.add(new THREE.Mesh(x))); q.children.forEach((m) => (m.material = q.children[0].material)); return q; })()).children[0].geometry, saltMaterial(n), 24, (r) => {
    const s = r() < 0.5 ? -1 : 1, x = s * (11 + r() * 10), z = 10 - r() * (12 - level.home.z);
    return { x, z, y: floor(x, z) - 0.15, s: 0.6 + r() * 1.7, rz: (r() - 0.5) * 0.5 };
  }, rng));
  // Toothbrushes, stuck in the bottom like fence posts.
  for (const [i, [x, z, lean]] of [[-16, -24, 0.3], [16.5, -72, -0.35], [-16.5, -110, 0.22], [16, -140, -0.2], [-17, -196, 0.4], [31, -256, -0.3]].entries()) {
    const c = ['#e2343c', '#2a86d8', '#22b08a'][i % 3];
    put(thing((add) => {
      add(tube([[0, -1, 0], [0.1, 3, 0], [-0.12, 6, 0.1], [0, 8, 0]], [0.42, 0.36, 0.22, 0.2], { n: 14, seg: 30 }), { c, r: 0.25 }, [0, 0, 0], [0, 0, 0], [1, 1, 0.6]);
      add(box(0.72, 2.3, 0.3), { c, r: 0.25 }, [0, 9, 0]);
      for (let a = 0; a < 5; a++) for (let b = 0; b < 12; b++) add(cyl(0.062, 0.05, 0.62 + 0.07 * Math.sin(b * 1.3), 6), { c: b % 6 < 3 ? '#f4f6f2' : '#8fd0f0', r: 0.7 }, [-0.26 + a * 0.13, 8 + b * 0.18, 0.42], [H + (rng() - 0.5) * 0.24, 0, (rng() - 0.5) * 0.24]);
      add(tube([[0, 1.2, 0.2], [0, 2.4, 0.24], [0, 3.6, 0.2]], [0.16, 0.2, 0.14], { n: 8, seg: 12 }), { c: '#f4f6f2', r: 0.6 });
    }), x, z, 0, [0.12 * (i % 2 ? 1 : -1), i % 2 ? -1.2 : 1.2, lean]);
  }
  // The bottle: somebody lives in it now.
  const label = canvas(1024, 512, (q, w, h) => {
    q.fillStyle = '#f6eed8';
    q.fillRect(0, 0, w, h);
    q.strokeStyle = '#b3263a';
    q.lineWidth = 14;
    q.strokeRect(22, 22, w - 44, h - 44);
    q.fillStyle = '#b3263a';
    q.textAlign = 'center';
    q.font = '900 176px Georgia, serif';
    q.fillText('GRIZZLY', w / 2, 220);
    q.font = 'italic 700 74px Georgia, serif';
    q.fillStyle = '#1d3a55';
    q.fillText('bubble bath for beasts', w / 2, 326);
    q.font = '700 46px Georgia, serif';
    q.fillText('do not drink the sea', w / 2, 420);
    q.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 60; i++) {
      const a = rng() * w, b = rng() < 0.5 ? rng() * 50 : h - rng() * 50;
      q.beginPath();
      q.arc(a, b, 8 + rng() * 34, 0, 7);
      q.fill();
    }
  });
  const bottle = new THREE.Group(), prof = [[0, 0], [2.4, 0], [2.7, 0.3], [2.7, 9], [2.4, 10.2], [1.1, 11.2], [1.05, 12.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const glass = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), new THREE.MeshPhysicalMaterial({ color: '#ff7ab0', roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.48, side: THREE.DoubleSide, emissive: '#ff4a90', emissiveIntensity: 0.18, depthWrite: false }));
  glass.renderOrder = 20;
  const sticker = new THREE.Mesh(new THREE.CylinderGeometry(2.74, 2.74, 5, 40, 1, true, -1.35, 2.7), new THREE.MeshStandardMaterial({ map: label, transparent: true, roughness: 0.7, side: THREE.DoubleSide }));
  sticker.position.y = 5.2;
  sticker.renderOrder = 21;
  const lamp = new THREE.Mesh(orb(0.4, 14), glow('#ffc46a', 2.4));
  lamp.position.set(0, 3, -0.8);
  bottle.add(glass, sticker, lamp, thing((add) => {
    add(new THREE.LatheGeometry([[1.2, 11.9], [1.3, 12], [1.3, 13.6], [1.1, 13.8], [0, 13.8]].map(([r, y]) => new THREE.Vector2(r, y)), 28), { c: '#f4f1e8', r: 0.35 });
    for (let i = 0; i < 28; i++) add(box(0.06, 1.4, 0.08), { c: '#e6e2d6', r: 0.4 }, [Math.sin(i * TAU / 28) * 1.31, 12.8, Math.cos(i * TAU / 28) * 1.31], [0, i * TAU / 28, 0]);
    add(tube([[-1.7, 0.6, -0.9], [-1.9, 3, -1.1], [-1.5, 6, -1.4], [-1.8, 9, -1.2]], [0.1, 0.1], { n: 6 }), DARK);
    add(box(2.4, 0.2, 1.6), { c: '#7a5230', r: 0.8 }, [0, 1.4, -1.2], [0.2, 0.3, 0]);
  }));
  bottle.rotation.order = 'YXZ';
  put(bottle, -17.5, -71, 2.2, [0, 0.3, 0]).rotation.set(H - 0.12, 0.35, 0.9);
  // Taps in the valley wall, left running.
  for (const [x, z, y] of [[-17, -46, 9], [17.4, -98, 9.5], [-17.5, -150, 9], [17.6, -202, 9.4], [-31.5, -272, 13]]) {
    const s = -Math.sign(x), t = thing((add) => {
      add(tube([[-3, 0, 0], [0.6, 0, 0], [2.3, 0.1, 0], [2.9, -0.4, 0], [3, -1.5, 0]], [0.62, 0.6, 0.55, 0.52, 0.56], { n: 20, seg: 34 }), BRASS);
      add(cyl(0.64, 0.64, 0.24, 24), BRASS, [3, -1.5, 0]);
      add(cyl(1.1, 1.1, 0.3, 28), BRASS, [-0.6, 0, 0], [0, 0, H]);
      add(cyl(0.2, 0.26, 1.3, 14), BRASS, [1.1, 1.05, 0]);
      for (const a of [0, H]) add(tube([[Math.cos(a) * -0.95, 0, Math.sin(a) * -0.95], [0, 0.06, 0], [Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95]], [0.17, 0.12, 0.17], { n: 10, seg: 12 }), BRASS, [1.1, 1.75, 0]);
      add(cyl(0.34, 0.34, 0.16, 22), ENAMEL, [1.1, 1.9, 0]);
      add(cyl(0.2, 0.2, 0.18, 18), { c: '#c8202a', r: 0.35 }, [1.1, 1.9, 0]);
    });
    t.position.set(x, y, z);
    t.rotation.y = s > 0 ? 0 : Math.PI;
    const run = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.5, y - 1.5, 18, 1, true), shaftMaterial('#ffd9b0', 0.5));
    run.position.set(x + s * 3, (y - 1.5) / 2, z);
    run.renderOrder = 41;
    g.add(t, run);
  }
  // The plug, its chain slung from the roof.
  const [cx, cz] = [11.5, -84], links = [], sag = (k) => V(-13 + (cx + 13) * k, level.ceiling + 0.6 - 26 * k * (1 - k) * 0.28 - (k > 0.8 ? ((k - 0.8) / 0.2) ** 1.6 * (level.ceiling - 1.4) : 0), -78 - 6 * k);
  for (let i = 0; i < 74; i++) {
    const a = sag(i / 74), b = sag((i + 1) / 74), q = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), b.clone().sub(a).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (i % 2) * H + 0.4));
    links.push(new THREE.Matrix4().compose(a.lerp(b, 0.5), q, V(1.5, 1, 1)));
  }
  const chain = new THREE.InstancedMesh(new THREE.TorusGeometry(0.26, 0.075, 8, 18), new THREE.MeshStandardMaterial({ color: '#c9d2d8', metalness: 0.9, roughness: 0.28 }), links.length);
  links.forEach((m, i) => chain.setMatrixAt(i, m));
  chain.frustumCulled = false;
  chain.castShadow = true;
  g.add(chain);
  put(thing((add) => {
    add(new THREE.LatheGeometry([[0, 0], [1.5, 0], [1.75, 0.9], [2.1, 1], [2.1, 1.3], [1.9, 1.42], [0, 1.5]].map(([r, y]) => new THREE.Vector2(r, y)), 40), { c: '#191c22', r: 0.6 });
    add(ring(0.42, 0.09, 24, 8), STEEL, [0, 1.8, 0]);
    add(cyl(0.3, 0.4, 0.2, 18), STEEL, [0, 1.5, 0]);
  }), cx, cz, -0.1, [0.14, 0, 0.18]);
  // A tin steamer that never made it.
  put(thing((add) => {
    const hull = new THREE.CylinderGeometry(1, 0.55, 1.5, 30, 6).scale(1, 1, 3.4), p = hull.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - Math.abs(p.getZ(i) / 3.4) ** 3 * 0.7));
    hull.computeVertexNormals();
    add(hull, { c: '#c8322c', m: 0.2, r: 0.35 }, [0, 0.75, 0]);
    add(new THREE.CylinderGeometry(1.03, 1.0, 0.22, 30).scale(1, 1, 3.3), { c: '#f2ead0', r: 0.4 }, [0, 1.42, 0]);
    add(box(1.1, 0.8, 2.2), { c: '#f2ead0', r: 0.4 }, [0, 1.9, 0.3]);
    for (const z of [-0.4, 0.3, 1]) for (const x of [-1, 1]) add(cyl(0.16, 0.16, 0.05, 14), { c: '#ffcf6a', e: -1 }, [x * 0.56, 1.95, z], [0, 0, H]);
    for (const z of [-0.1, 0.8]) add(cyl(0.24, 0.26, 1.3, 18), { c: '#c8322c', r: 0.4 }, [0, 2.9, z], [-0.1, 0, 0]), add(cyl(0.27, 0.27, 0.24, 18), DARK, [0, 3.5, z - 0.06], [-0.1, 0, 0]);
    for (const x of [-1, 1]) { add(ring(0.62, 0.1, 26, 8), BRASS, [x * 1.02, 0.95, 0.2], [0, H, 0]); for (let i = 0; i < 6; i++) add(box(0.3, 1.1, 0.07), { c: '#2a6fb0', r: 0.4 }, [x * 1.05, 0.95, 0.2], [i * Math.PI / 6, 0, 0]); }
  }), 14.5, -178, 0.3, [0.1, 0.9, 0.45], 1.6);
  return g;
}

/** A chrome plughole in the roof: a ring, a cross, and what's beyond it. */
const plughole = (g, x, top, z, r = 4.5) => {
  const m = thing((add) => {
    add(ring(r, 0.42, 60, 14), STEEL, [0, 0, 0], [H, 0, 0]);
    add(ring(r + 0.7, 0.2, 60, 10), BRASS, [0, 0.1, 0], [H, 0, 0]);
    for (let i = 0; i < 4; i++) add(tube([[-r, 0.05, 0], [0, -0.25, 0], [r, 0.05, 0]], [0.13, 0.17, 0.13], { n: 10, seg: 20 }), STEEL, [0, 0, 0], [0, i * Math.PI / 4, 0]);
    add(orb(0.5, 18), STEEL, [0, -0.2, 0], [0, 0, 0], [1, 0.5, 1]);
    for (let i = 0; i < 12; i++) add(orb(0.13, 10), STEEL, [Math.cos(i * TAU / 12) * (r + 0.35), -0.18, Math.sin(i * TAU / 12) * (r + 0.35)]);
  });
  m.position.set(x, top - 0.35, z);
  m.castShadow = false;
  g.add(m);
};

function createSea(level) {
  const root = new THREE.Group(), rng = createRng(90), windows = [{ x: 3, z: -4, r: 2.6 }], arena = level.encounters.at(-1).arena;
  for (let z = -16; z > level.home.z + 24; z -= 15 + rng() * 9) windows.push({ x: (rng() - 0.5) * 24, z, r: 2 + rng() * 2.4 });
  const dome = createDome(), garden = createGarden(level), motes = createMotes(level, { vents: 24 }), shards = new Shards();
  const shoals = createShoals([[-6, 7, -14], [7, 5.5, -60], [-7, 8, -96], [8, 6, -146], [-6, 7, -176], [-9, 8.5, -214], [-20, 12, -240], [21, 11, -270], [-4, 6, -322], [5, 8, -330]]);
  const exit = createExit(level, plughole), entry = new THREE.Group();
  plughole(entry, level.start.x, level.ceiling, level.start.z, 2.7);
  root.add(dome, sheet(level, (x, z) => seabedHeight(level, x, z), tileMaterial(arena)), createSuds(level, windows), createShafts(level, windows, '#a8f0dc'), garden.group, createLitter(level), createBubbles(level), shoals, motes, shards.mesh, exit, entry);

  const salts = SALTS.map((_, n) => saltMaterial(n)), copper = copperMaterial(), blocks = new Map(), ice = iceMaterial({ flat: true, snowLine: 1.6, tint: 0.9 });
  level.obstacles.forEach((o, i) => {
    // What a find is frozen into is ice, as everywhere; the rest is salt or copper.
    const kind = o.look === 'pipe' ? 'pipe' : o.find ? 'ice' : 'salt', n = i % 4;
    const geo = kind === 'pipe' ? copperPipe(rng, o.w, o.h) : kind === 'ice' ? bergGeometry(rng, o.w * 0.9, o.h, o.w * 0.9, 0.9) : saltTower(rng, o.w, o.h);
    const whole = kind === 'pipe' ? copper : kind === 'ice' ? ice : salts[n], m = new THREE.Mesh(geo, whole);
    m.position.set(o.x, o.y, o.z);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp, whole, worn: kind === 'salt' ? () => saltMaterial(n) : undefined });
  });
  return { root, dome, blocks, ice, shoals, motes, shards, beacon: exit.userData.beacon };
}

// ── The bath ──────────────────────────────────────────────────────────────
/** Half as wide and half as long as the tub is at height `k` 0..1 of its side, and how high that is at each end. */
const TUB = { floor: 0.42, rim: 1.28, back: 0.34 };
export const tubSize = (k) => [0.5 + 0.5 * Math.sqrt(Math.max(0, k)) - 0.03 * k, 0.95 + 0.6 * Math.sqrt(Math.max(0, k))];
const oval = (a, w, l, out = V()) => { const s = Math.sin(a), c = Math.cos(a); return out.set(Math.sign(s) * Math.abs(s) ** 0.8 * w, 0, Math.sign(c) * Math.abs(c) ** 0.8 * l); };
/** The rim climbs towards the end he leans on. */
const rimLift = (z, k) => TUB.back * k * k * Math.max(0, -z / 1.55) ** 1.6;
function tubShell(off, flip) {
  const N = 72, M = 18, pos = [], idx = [], p = V();
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const k = j / M, [w, l] = tubSize(k);
    oval((i / N) * TAU, (w + off) * (j ? 1 : 0.0001), (l + off) * (j ? 1 : 0.0001), p);
    pos.push(p.x, TUB.floor - (flip ? 0 : off) + (TUB.rim - TUB.floor + (flip ? 0 : off)) * k + rimLift(p.z, k), p.z);
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + N + 1;
    idx.push(...(flip ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** The tub itself, on its four paws, with a tap, a chain, and what he likes to have near him. */
function createTub() {
  const g = new THREE.Group();
  g.add(thing((add) => {
    add(tubShell(0.07, false), { c: '#8e1f2a', r: 0.3 });
    add(tubShell(0, true), ENAMEL);
    const rim = Array.from({ length: 49 }, (_, i) => { const [w, l] = tubSize(1), q = oval((i / 48) * TAU, w + 0.05, l + 0.05); return [q.x, TUB.rim + rimLift(q.z, 1), q.z]; });
    add(tube(rim, [0.085, 0.085], { n: 14, seg: 120 }), ENAMEL);
    // Bear paws for feet, naturally.
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const at = [x * 0.66, 0, z * 0.95];
      add(tube([[x * 0.5, 0.62, z * 0.72], [x * 0.72, 0.42, z * 0.98], [x * 0.68, 0.14, z * 0.98]], [0.13, 0.11, 0.1], { n: 12, seg: 14 }), BRASS);
      add(orb(0.17, 18), BRASS, [at[0], 0.1, at[2] + 0.06], [0, 0, 0], [1, 0.62, 1.2]);
      for (const q of [-0.1, 0, 0.1]) add(orb(0.062, 10), BRASS, [at[0] + q, 0.06, at[2] + 0.24]), add(new THREE.ConeGeometry(0.026, 0.12, 6), { c: '#3a2a18', r: 0.4 }, [at[0] + q, 0.05, at[2] + 0.33], [H + 0.3, 0, 0]);
    }
    // Taps, on two tall pipes beside the foot of it.
    for (const x of [-0.24, 0.24]) {
      add(cyl(0.045, 0.045, 1.72, 14), BRASS, [x, 0.86, 1.86]);
      add(cyl(0.1, 0.12, 0.06, 18), BRASS, [x, 0.03, 1.86]);
      add(cyl(0.075, 0.075, 0.16, 16), BRASS, [x, 1.74, 1.86]);
      for (const a of [0, H]) add(cyl(0.022, 0.022, 0.26, 10), BRASS, [x, 1.9, 1.86], [a ? H : 0, 0, a ? 0 : H]);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(orb(0.036, 10), BRASS, [x + dx * 0.13, 1.9, 1.86 + dz * 0.13]);
      add(cyl(0.05, 0.05, 0.03, 16), { c: x < 0 ? '#c8202a' : '#2a62c8', r: 0.3 }, [x, 1.95, 1.86]);
    }
    add(cyl(0.05, 0.05, 0.5, 14), BRASS, [0, 1.74, 1.86], [0, 0, H]);
    add(tube([[0, 1.74, 1.86], [0, 1.98, 1.78], [0, 2.0, 1.5], [0, 1.76, 1.4]], [0.05, 0.05, 0.048, 0.055], { n: 12, seg: 26 }), BRASS);
    // Overflow and the ball chain that goes down to the plug.
    add(cyl(0.09, 0.09, 0.03, 18), STEEL, [0, 1.12, 1.47], [H - 0.2, 0, 0]);
    for (let i = 0; i < 13; i++) add(orb(0.022, 8), STEEL, [0.03 * Math.sin(i), 1.1 - i * 0.016, 1.43 - i * 0.04]);
  }));
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.3, 72).rotateX(-H), new THREE.MeshBasicMaterial({ color: '#010203', fog: false }));
  hole.position.set(0, TUB.floor + 0.05, 0.35);
  g.add(hole);
  // A stool with a lantern and a brush; a towel over the rim; a rack for the soap.
  g.add(thing((add) => {
    const wood = { c: '#7a4f2c', r: 0.75 };
    add(cyl(0.36, 0.36, 0.07, 26), wood, [1.72, 0.72, 0.3]);
    for (let i = 0; i < 3; i++) add(tube([[1.72 + Math.cos(i * 2.1) * 0.2, 0.7, 0.3 + Math.sin(i * 2.1) * 0.2], [1.72 + Math.cos(i * 2.1) * 0.33, 0, 0.3 + Math.sin(i * 2.1) * 0.33]], [0.05, 0.04], { n: 8, seg: 4 }), wood);
    add(cyl(0.13, 0.15, 0.06, 18), BRASS, [1.68, 0.79, 0.22]);
    add(cyl(0.075, 0.075, 0.25, 14), { c: '#ffb04a', e: 1 }, [1.68, 0.94, 0.22]);
    for (let i = 0; i < 6; i++) add(cyl(0.012, 0.012, 0.32, 6), DARK, [1.68 + Math.cos(i * 1.047) * 0.125, 0.96, 0.22 + Math.sin(i * 1.047) * 0.125]);
    add(new THREE.ConeGeometry(0.16, 0.13, 18), BRASS, [1.68, 1.18, 0.22]);
    add(ring(0.07, 0.013, 18, 6), BRASS, [1.68, 1.29, 0.22]);
    add(box(0.13, 0.05, 0.3), { c: '#c89a5c', r: 0.6 }, [1.88, 0.79, 0.42], [0, 0.4, 0]);
    // The sign. It won't help.
    add(cyl(0.05, 0.06, 1.9, 10), wood, [-1.95, 0.95, 1.25], [0, 0, 0.05]);
    add(box(1.16, 0.62, 0.07), { c: '#8a5c34', r: 0.8 }, [-1.99, 1.62, 1.3], [0, 0.32, 0.05]);
  }, { hot: 4 }));
  const tray = thing((add) => {
    const wood = { c: '#7a4f2c', r: 0.75 };
    // A tray across the tub, with a mug and the soap.
    add(box(2.3, 0.05, 0.3), wood, [0, 1.42, 0.78]);
    for (const x of [-0.62, -0.4]) add(box(0.02, 0.06, 0.26), { c: '#5a3a20', r: 0.8 }, [x, 1.43, 0.78]);
    add(cyl(0.1, 0.09, 0.19, 18), { c: '#2f6f8f', r: 0.3 }, [0.52, 1.54, 0.78]);
    add(cyl(0.085, 0.085, 0.02, 18), { c: '#4a2412', r: 0.3 }, [0.52, 1.625, 0.78]);
    add(ring(0.055, 0.017, 18, 8), { c: '#2f6f8f', r: 0.3 }, [0.64, 1.54, 0.78]);
    add(new THREE.SphereGeometry(0.11, 18, 12).scale(1.3, 0.45, 0.85), { c: '#f2a9c4', r: 0.3 }, [-0.5, 1.5, 0.78]);
  });
  g.add(tray);
  g.userData.tray = tray;
  const note = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.53), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.8, map: canvas(512, 256, (q, w) => {
    q.textAlign = 'center';
    q.fillStyle = '#f7ead0';
    q.font = '900 84px Georgia, serif';
    q.fillText('DO NOT', w / 2, 110);
    q.fillText('DISTURB', w / 2, 200);
  }) }));
  note.position.set(-1.978, 1.62, 1.338);
  note.rotation.set(0, 0.32, 0.05);
  g.add(note);
  // A towel, thrown over the side, red with a white stripe.
  const cloth = new THREE.PlaneGeometry(0.75, 1.5, 14, 30), cp = cloth.attributes.position, tint = [], red = new THREE.Color('#b8232e'), white = new THREE.Color('#f3ece0');
  for (let i = 0; i < cp.count; i++) {
    const u = cp.getX(i), v = cp.getY(i) / 1.5 + 0.5, a = v * 1.5, fold = 0.025 * Math.sin(u * 17 + v * 3) * Math.min(1, Math.abs(a - 0.85) * 2);
    // Over the rim: up the outside, round the top, and a little way down inside.
    const [x, y] = a < 0.85 ? [1.13 - (0.85 - a) * 0.12, 0.5 + a] : a < 1.15 ? [1.13 - (1 - Math.cos((a - 0.85) / 0.3 * Math.PI)) * 0.1, 1.35 + Math.sin((a - 0.85) / 0.3 * Math.PI) * 0.1] : [0.93 - (a - 1.15) * 0.12, 1.35 - (a - 1.15)];
    cp.setXYZ(i, x + fold + (a < 0.85 ? 0.02 : -0.0), y, -0.62 + u + fold * 0.6);
    const s = (v > 0.1 && v < 0.16) || (v > 0.19 && v < 0.21) ? white : red;
    tint.push(s.r, s.g, s.b);
  }
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  cloth.computeVertexNormals();
  const towel = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }));
  towel.castShadow = towel.receiveShadow = true;
  g.add(towel);
  return g;
}
/** Suds on the bathwater. `pull` 0..1: how far down the plughole it has all been drawn, round and round. */
function createBathwater() {
  const geo = new THREE.RingGeometry(0.0001, 1, 72, 26), uniforms = { ...shared, uPull: { value: 0 }, uSpin: { value: 0 }, uLevel: { value: 1.16 } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.35, side: THREE.DoubleSide });
  m.userData.clean = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    const HEAP = `uniform float uTime, uPull, uSpin; ${NOISE}
      vec2 swirl(vec2 p) { p.y -= 0.35 * uPull; float r = length(p), a = uSpin * 1.4 + uPull * 5.0 / (0.25 + r); return mat2(cos(a), -sin(a), sin(a), cos(a)) * p; }
      float heap(vec2 p) { vec2 q = swirl(p) * 1.6 + 5.0; float f = fbm0(q * 1.1), g = fbm0(q * 4.0 + 3.0); return smoothstep(0.22, 0.6, f) * (0.17 + 0.1 * g) * (1.0 - uPull * 0.6); }`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; varying float vFoam; uniform float uLevel; ${HEAP}`)
      .replace('#include <beginnormal_vertex>', `vec2 P = position.xy * vec2(1.0, 1.55);
        float e = 0.05, f0 = heap(P), dx = heap(P + vec2(e, 0.0)) - f0, dy = heap(P + vec2(0.0, e)) - f0;
        vec3 objectNormal = normalize(vec3(-dx / e * 0.45, 1.0, -dy / e * 0.45));`)
      .replace('#include <begin_vertex>', `vP = P; vFoam = f0; float r0 = length(P - vec2(0.0, 0.35));
        vec3 transformed = vec3(P.x, uLevel - uPull * 0.42 - uPull * 0.75 * exp(-r0 * r0 * 7.0) + f0 * smoothstep(1.0, 0.86, length(position.xy)), P.y);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; varying float vFoam; ${HEAP} ${FILM}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = swirl(vP); float cells = fbm0(q * 14.0) * 0.6 + noise(q * 60.0) * 0.4, on = smoothstep(0.01, 0.05, vFoam + (cells - 0.5) * 0.05);
        vec3 wet = mix(vec3(0.03, 0.26, 0.3), vec3(0.18, 0.55, 0.55), fbm0(q * 3.0));
        vec3 suds = mix(vec3(0.72, 0.82, 0.92), vec3(1.0), smoothstep(0.2, 0.5, cells) * (0.6 + vFoam * 2.0)) + (film(cells * 2.0 + vFoam * 6.0) - 0.5) * 0.09;
        diffuseColor.rgb = mix(wet, suds, on);
        roughnessFoam = mix(0.06, 0.6, on);`)
      .replace('void main() {', 'float roughnessFoam;\nvoid main() {')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughnessFoam;');
  };
  const mesh = new THREE.Mesh(geo, m);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.u = uniforms;
  return mesh;
}
/** Heaps of foam on it: `drift(level, pull, spin)` floats them round, and down with the water. */
function createFoam() {
  const n = 420, rng = createRng(9), m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.42, sheen: 0.6, sheenColor: '#d8c8ff', emissive: '#8fa8c8', emissiveIntensity: 0.22 }), n), o = new THREE.Object3D();
  m.material.userData.clean = true;
  m.frustumCulled = false;
  m.receiveShadow = true;
  const heaps = Array.from({ length: 15 }, (_, i) => [i * 2.4 + rng() * 0.6, 0.3 + 0.66 * Math.sqrt((i + 0.6) / 15), 0.6 + rng() * 0.6]);
  const bits = Array.from({ length: n }, (_, i) => {
    const [a, d, big] = heaps[i % 15], t = rng() * TAU, q = Math.sqrt(rng()) * 0.24 * big, r = (0.045 + rng() ** 2 * 0.075) * big;
    return { x: Math.sin(a) * d * 0.8 + Math.cos(t) * q, z: Math.cos(a) * d * 1.3 + Math.sin(t) * q, y: (0.24 * big - q) * 0.8 * rng(), r };
  });
  m.userData.drift = (level, pull, spin) => {
    bits.forEach((b, i) => {
      const cz = 0.35 * pull, in1 = 1 - pull * 0.75, r = Math.hypot(b.x, b.z), a = Math.atan2(b.x, b.z) + spin * 1.2 + (pull * 2.2) / (0.3 + r), d = r * in1;
      let x = Math.sin(a) * d, z = Math.cos(a) * d;
      // As the heaps come round, the sides keep them in.
      const out = Math.hypot(x / 0.86, z / 1.4);
      if (out > 1) (x /= out), (z /= out);
      o.position.set(x, level + 0.15 * (1 - pull) + b.y * 1.5 * (1 - pull * 0.7) - 0.6 * pull * Math.exp(-d * d * 7), z + cz);
      o.scale.setScalar(b.r * (1 - 0.55 * pull));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  };
  m.userData.drift(1.14, 0, 0);
  return m;
}
/** Where it all begins: a clear cold night, snow to the hills, and one hot bath. */
function createYard(level) {
  const g = new THREE.Group(), rng = createRng(21);
  const land = new THREE.PlaneGeometry(260, 260, 130, 130).rotateX(-H), p = land.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
    p.setY(i, Math.min(1, Math.max(0, (d - 5) / 14)) * (0.55 * Math.sin(x * 0.19 + 1) * Math.cos(z * 0.16) + 0.3 * Math.sin(x * 0.41 + z * 0.3)) + Math.max(0, d - 40) * 0.035);
  }
  land.computeVertexNormals();
  const snow = new THREE.Mesh(land, iceMaterial({ snowLine: 0.2 }));
  snow.receiveShadow = true;
  const ice = iceMaterial({ flat: true }), bergs = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4 + rng(), d = 17 + rng() * 60, s = 1.5 + rng() * 4 + d * 0.05, b = new THREE.Mesh(bergGeometry(rng, s, s * (0.8 + rng()), s, 0.6), ice);
    b.position.set(Math.cos(a) * d, -0.4, Math.sin(a) * d);
    b.rotation.y = rng() * 6;
    b.castShadow = true;
    bergs.add(b);
  }
  const range = mountains(rng, Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU, d = 190 + rng() * 60; return { x: Math.cos(a) * d, y: -4, z: Math.sin(a) * d, w: 90 + rng() * 50, h: 34 + rng() * 40, d: 80 }; }), mountainMaterial('snow', { haze: `#${HAZE.getHexString()}`, fade: 1.2 }));
  const sky = createSky(), flakes = createSnow(), tub = createTub(), water = createBathwater(), foam = createFoam();
  g.add(foam, snow, compact(bergs), range, flakes, tub, water);
  g.position.set(level.bath.x, 0, level.bath.z);
  return { group: g, sky, flakes, tub, water, foam };
}

// ── The pipe ──────────────────────────────────────────────────────────────
/** Copper, seen from inside, with the water running down it. `v` runs along it in metres, `u` round it from the bottom. */
function createPipe() {
  const g = new THREE.Group(), LEN = DRAIN.pipe + 60, R = DRAIN.bore, N = 48, M = Math.round(LEN / 0.8), pos = new Float32Array((N + 1) * (M + 1) * 3), uv = new Float32Array((N + 1) * (M + 1) * 2), idx = [], q = {};
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const s = -25 + (j / M) * LEN, a = (i / N) * TAU, o = j * (N + 1) + i;
    onWall(s, a, 0, q);
    pos.set([q.x, q.y, q.z], o * 3);
    uv.set([i / N, s], o * 2);
    if (i < N && j < M) idx.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const uniforms = { ...shared, uHim: { value: V() }, uS: { value: 0 }, uFlow: { value: 0 } };
  const wall = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false, uniforms,
    vertexShader: 'varying vec3 vW, vN; varying vec2 vU; void main() { vU = uv; vN = normal; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vW, vN; varying vec2 vU; uniform vec3 uHim; uniform float uTime, uS, uFlow; ${NOISE} ${FILM}
      float around(float u) { return min(u, 1.0 - u); }
      void main() {
        float s = vU.y, low = around(vU.x) * 2.0; // 0 at the bottom of the pipe, 1 at the top
        float far = length(cameraPosition - vW), a = vU.x * 16.0;
        vec2 p = vec2(a, s);
        // Joints every nine metres: a raised band with rivets on it.
        float j = abs(fract(s / 9.0 + 0.5) - 0.5) * 9.0, band = smoothstep(0.5, 0.44, j), lipShade = smoothstep(0.62, 0.46, j) - band;
        vec2 rv = vec2(fract(vU.x * 22.0) - 0.5, (j - 0.24) * 1.35); float rivet = smoothstep(0.16, 0.1, length(rv * vec2(0.74, 1.0)));
        // Two skins of water racing down, thicker towards the bottom.
        float run = fbm0(vec2(a * 0.9, (s - uFlow * 1.0) * 0.11)), fast = fbm0(vec2(a * 2.2 + 7.0, (s - uFlow * 1.6) * 0.17));
        float edge = low + (run - 0.5) * 0.5, wet = smoothstep(0.52, 0.26, edge), foam = wet * smoothstep(0.56, 0.72, fast) + smoothstep(0.07, 0.0, abs(edge - 0.42)) * smoothstep(0.35, 0.6, fast);
        // The lie of it all, as a slope across and along.
        float h1 = fbm0(p * vec2(0.8, 0.5)), h2 = fbm0(p * vec2(2.6, 1.7) + 4.0);
        vec2 e = vec2(0.07, 0.0);
        vec2 slope = vec2(fbm0((p + e.xy) * vec2(0.8, 0.5)) - h1, fbm0((p + e.yx) * vec2(0.8, 0.5)) - h1) * 5.0 * (1.0 - wet);
        slope += vec2(fbm0(vec2((a + 0.1) * 0.9, (s - uFlow) * 0.11)) - run, fbm0(vec2(a * 0.9, (s + 0.6 - uFlow) * 0.11)) - run) * vec2(7.0, 3.0) * wet;
        slope.y += lipShade * sign(fract(s / 9.0 + 0.5) - 0.5) * 0.9;
        slope += rv * rivet * 5.0 * band;
        vec3 IN = normalize(-vN) * sign(dot(-vN, cameraPosition - vW));
        vec3 T = normalize(cross(vec3(0.0, 0.42, 0.9), IN)), B = normalize(cross(IN, T)), N = normalize(IN - T * slope.x - B * slope.y);
        vec3 E = normalize(cameraPosition - vW);
        float green = smoothstep(0.46, 0.64, h1 * 0.6 + h2 * 0.4 + 0.08 * sin(s * 0.13)), lime = smoothstep(0.6, 0.74, fbm0(p * vec2(1.1, 0.35) + 20.0)) * smoothstep(0.7, 0.35, abs(low - 0.45) * 2.0);
        vec3 cop = mix(vec3(0.2, 0.065, 0.028), vec3(0.82, 0.36, 0.16), h2 * 0.8 + 0.2 * h1);
        vec3 c = mix(cop, mix(vec3(0.03, 0.2, 0.17), vec3(0.2, 0.6, 0.5), h2), green * 0.8 * (1.0 - band * 0.6));
        c = mix(c, vec3(0.72, 0.74, 0.66), lime * 0.75);
        c *= 1.0 - lipShade * 0.65;
        c = mix(c, vec3(0.03, 0.22, 0.25), wet * 0.62);
        // Light: his own, the way ahead, and daylight through a grating every so often.
        vec3 L = uHim - vW; float d = length(L); L /= d;
        float glow = 1.0 / (1.0 + d * d * 0.045);
        vec3 lit = vec3(0.1, 0.13, 0.15) + vec3(1.0, 0.82, 0.62) * (max(dot(N, L), 0.0) * 1.7 + 0.18) * glow;
        float G = fract(s / 45.0), beam = exp(-pow((G - 0.5) * 9.0, 2.0)), top = smoothstep(0.35, 1.0, low);
        lit += vec3(0.35, 0.85, 0.95) * beam * (0.35 + 0.9 * max(dot(N, vec3(0.0, 1.0, 0.0)), 0.0));
        vec3 col = c * lit;
        float gloss = mix(mix(18.0, 60.0, 1.0 - green), 240.0, wet), power = mix(0.5 * (1.0 - green * 0.7), 1.6, wet);
        vec3 half1 = normalize(L + E);
        col += vec3(1.0, 0.86, 0.7) * pow(max(dot(N, half1), 0.0), gloss) * power * glow * 1.6;
        col += vec3(0.5, 0.95, 1.0) * pow(max(1.0 - max(dot(N, E), 0.0), 0.0), 3.0) * (0.06 + 0.32 * wet) * (0.4 + beam);
        col += vec3(0.7, 0.92, 0.95) * foam * (0.2 + 0.75 * (glow + beam * 0.6));
        // The grating itself.
        float slot = step(0.93, low) * step(abs(G - 0.5), 0.014) * step(0.3, fract(vU.x * 60.0));
        col = mix(col, vec3(0.7, 1.4, 1.5), slot);
        // Down there: the green light of the sea.
        float end = smoothstep(${(DRAIN.pipe - 75).toFixed(1)}, ${(DRAIN.pipe + 6).toFixed(1)}, s);
        col += vec3(0.1, 0.62, 0.66) * end * end * 1.3;
        float seen = exp(-far * 0.021);
        gl_FragColor = vec4(mix(mix(vec3(0.004, 0.03, 0.035), vec3(0.12, 0.62, 0.66), smoothstep(${(DRAIN.pipe - 120).toFixed(1)}, ${DRAIN.pipe.toFixed(1)}, uS)), col, seen), 1.0);
      }`,
  }));
  wall.frustumCulled = false;
  g.add(wall);

  // Pearls of soap, and lumps of lime.
  const pearl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 22, 16), new THREE.ShaderMaterial({
    uniforms: { ...shared },
    vertexShader: 'varying vec3 vN, vV; varying float vK; void main() { vK = fract(instanceMatrix[3].z * 0.13); vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vN, vV; varying float vK; uniform float uTime; ${FILM} void main() {
      vec3 N = normalize(vN), E = normalize(vV); float f = 1.0 - max(dot(N, E), 0.0);
      vec3 c = mix(vec3(0.95, 0.86, 0.9), film(f * 1.4 + vK + uTime * 0.2 + N.y * 0.3), 0.32 + 0.3 * f) * (0.75 + 0.5 * N.y) + vec3(0.35, 0.3, 0.4) * f;
      c += vec3(1.6) * smoothstep(0.93, 0.98, dot(N, normalize(vec3(-0.4, 0.65, 0.65))));
      gl_FragColor = vec4(mix(vec3(0.02, 0.14, 0.16), c * 1.25, exp(-length(vV) * 0.016)), 1.0); }`,
  }), COURSE.filter((o) => !o.lime).length);
  const stone = new THREE.MeshStandardMaterial({ color: '#cfd2bd', roughness: 0.85, flatShading: true, emissive: '#4a6a58', emissiveIntensity: 0.35 });
  const lump = new THREE.Group(), rng = createRng(8);
  for (let i = 0; i < 6; i++) lump.add(new THREE.Mesh(bergGeometry(rng, 0.75, 0.9, 0.75, 0.5).rotateX((rng() - 0.5) * 1.2).rotateZ((rng() - 0.5) * 1.2).translate((rng() - 0.5) * 1.1, 0, (rng() - 0.5) * 1.1), stone));
  const lime = new THREE.InstancedMesh(compact(lump).children[0].geometry, stone, COURSE.filter((o) => o.lime).length), o3 = new THREE.Object3D(), at = {}, mid = {};
  pearl.frustumCulled = lime.frustumCulled = false;
  let a = 0, b = 0;
  COURSE.forEach((o) => {
    onWall(o.s, o.a, o.lime ? 0.05 : 0.6, at);
    pipeMid(o.s, mid);
    o3.position.set(at.x, at.y, at.z);
    o3.quaternion.setFromUnitVectors(V(0, 1, 0), V(mid.x - at.x, mid.y - at.y, mid.z - at.z).normalize());
    o3.scale.setScalar(1);
    o3.updateMatrix();
    if (o.lime) lime.setMatrixAt(a++, o3.matrix);
    else pearl.setMatrixAt(b++, o3.matrix);
  });
  g.add(pearl, lime);
  // `n` in COURSE to its place among the pearls.
  const which = [];
  COURSE.forEach((o) => which.push(o.lime ? -1 : which.filter((x) => x >= 0).length));
  const home = pearl.instanceMatrix.array.slice(), none = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    group: g, uniforms,
    take(n) { if (which[n] >= 0) pearl.setMatrixAt(which[n], none), (pearl.instanceMatrix.needsUpdate = true); },
    fill() { pearl.instanceMatrix.array.set(home); pearl.instanceMatrix.needsUpdate = true; },
  };
}

// ── All of it ─────────────────────────────────────────────────────────────
/** The light in each of the three places: from the sky, from the ground, and three lamps. */
const LIGHT = {
  tub: { sky: ['#8fc0ea', '#4a6d8c', 0.95], key: ['#eaf3ff', 2.1, [6, 13, 13]], rim: ['#4fe0b8', 0.85, [-14, 8, -16]], warm: ['#ff9a4a', 0.75, [9, 2.4, 3]] },
  pipe: { sky: ['#a8dce4', '#6f8288', 1.25], key: ['#fff4e6', 2.2, [2, 8, 14]], rim: ['#5fe8ff', 1.5, [-4, 5, -14]], warm: ['#ff9a5a', 0.8, [10, -2, 4]] },
  sea: { sky: ['#8fdce0', '#143f48', 1.1], key: ['#f2fff0', 2.1, [-5, 20, 7]], rim: ['#6fd0ff', 0.9, [-12, 5, -16]], warm: ['#ff9ab0', 0.6, [10, 3, -18]] },
};
export function createBath(scene, source) {
  const level = buildWorld(source), root = new THREE.Group();
  scene.add(root);
  const sea = createSea(level), yard = createYard(level), pipe = createPipe();
  const hemi = new THREE.HemisphereLight('#fff', '#fff', 1), key = new THREE.DirectionalLight('#fff', 2.3), rim = new THREE.DirectionalLight('#fff', 0.9), warm = new THREE.DirectionalLight('#fff', 0.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.05;
  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, seaHalf(level, e.gateZ), 70 + i, { roof: roofAt(level, e.gateZ) }));
  gates.forEach((g) => sea.root.add(g.group));
  // Lamps belong to the root: hiding one with its scene would have every material built again.
  const lamps = [];
  for (const part of [sea.root, yard.group, pipe.group]) part.traverse((o) => o.isLight && lamps.push(o));
  for (const l of lamps) l.parent.updateWorldMatrix(true, false), l.position.applyMatrix4(l.parent.matrixWorld);
  root.add(sea.root, yard.sky, yard.group, pipe.group, hemi, key, key.target, rim, rim.target, warm, warm.target, ...lamps);

  const env = {
    root, gates, shards: sea.shards, ice: sea.ice, blocks: sea.blocks, fog: DENSITY, fogColor: WATER, tub: yard.tub, water: yard.water, foam: yard.foam, pipe,
    /** 'tub', 'pipe' or 'sea'. */
    place: '',
    trip: { yard: false },
    /** Only at the bottom is he under water. */
    get deep() {
      return this.place === 'sea';
    },
    /** Show one of the three places, in its own light. */
    show(place) {
      if (place === this.place) return;
      this.place = place;
      this.trip.yard = place === 'tub';
      sea.root.visible = place === 'sea';
      yard.group.visible = yard.sky.visible = place === 'tub';
      pipe.group.visible = place === 'pipe';
      this.fog = place === 'sea' ? DENSITY : place === 'tub' ? NIGHT : 0.012;
      this.fogColor = place === 'sea' ? WATER : place === 'tub' ? HAZE : PIPE_FOG;
      const L = LIGHT[place];
      hemi.color.set(L.sky[0]);
      hemi.groundColor.set(L.sky[1]);
      hemi.intensity = L.sky[2];
      for (const [l, [c, k]] of [[key, L.key], [rim, L.rim], [warm, L.warm]]) l.color.set(c), (l.intensity = k);
      if (scene.fog) scene.fog.density = this.fog, scene.fog.color.copy(this.fogColor);
    },
    warmIce: () => new THREE.Mesh(sea.blocks.get(1).mesh.geometry, iceMaterial({ flat: true, snowLine: 1.6, tint: 0.9 })),
    syncIce(world, dt) {
      syncBlocks(world, sea.blocks, sea.ice, dt, { flat: true, snowLine: 1.6, tint: 0.9 });
      sea.shards.update(dt, world);
    },
    beacon: sea.beacon,
    setPixelScale(h) {
      sea.motes.material.uniforms.uScale.value = yard.flakes.material.uniforms.uScale.value = h;
    },
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      fogged.uFog.value = WATER;
      fogged.uDense.value = DENSITY;
      (this.place === 'tub' ? yard.sky : sea.dome).position.copy(camera.position);
      sea.shoals.userData.bear.value.copy(focus);
      const L = LIGHT[this.place || 'sea'];
      for (const [l, [, , at]] of [[key, L.key], [rim, L.rim], [warm, L.warm]]) l.position.copy(focus).add(_o.set(...at)), l.target.position.copy(focus);
      gates.forEach((g) => g.update(dt));
    },
  };
  env.show('sea');
  return env;
}
const _o = V();
