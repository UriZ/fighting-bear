// Level 2: the toboggan gang, their king, and the bear's snowboard and guns.
// Every animal is two draw calls: a wet sculpted body, and one skinned mesh that
// holds all the hard parts (metal, ivory, lamps) with their finish in the vertices.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, both, limb, sculpt } from './sculpt.js';
import { Rig } from './rig.js';
import { shared, wetMaterial } from './materials.js';
import { WEAR, bevelBox } from './wear.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { damp, lerp, smoothstep: step, clamp } = THREE.MathUtils;
const H = Math.PI / 2;
// Lamp colours are deeper than they look: tone mapping washes bright ones out.
const RED = '#ff1206', ORANGE = '#ff4a06', CYAN = '#0fb4ff', MAGENTA = '#ff129c';
const memo = {};
const once = (k, f) => (memo[k] ??= f());

// ── Hard parts ────────────────────────────────────────────────────────────
// c colour, m metalness, r roughness, e glow: positive follows uHot, negative uCore.
export const STEEL = { c: '#8b95a6', m: 0.68, r: 0.38 };
export const DARK = { c: '#343b49', m: 0.6, r: 0.46 };
export const IVORY = { c: '#f0e4c6', m: 0, r: 0.32 };
export const BLACK = { c: '#08090c', m: 0, r: 0.4 };
const HOT = { c: RED, e: 1 };
const CORE = { c: ORANGE, e: -1 };

/** One material for metal, ivory, rubber and lamps, so each prop is one draw call. */
export function hardMaterial({ hot = 3, core = 3, frost = 0.22, rime = '#9ebddb' } = {}, flash = { value: 0 }) {
  const uniforms = { uFlash: flash, uHot: { value: hot }, uCore: { value: core }, uFrost: { value: frost }, uGhost: { value: 0 }, uRime: { value: new THREE.Color().setStyle(rime, THREE.LinearSRGBColorSpace) }, uNoise: shared.uNoise, uFbm: shared.uFbm };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat, vRest, vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vRest = position; vRestN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uFlash, uHot, uCore, uFrost, uGhost; uniform vec3 uRime; uniform sampler2D uNoise, uFbm; varying vec3 vMat, vRest, vRestN; ${WEAR}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vRestN);
        vec2 q = an.y > max(an.x, an.z) ? vRest.xz : an.x > an.z ? vRest.zy : vRest.xy;
        float grime = texture2D(uNoise, q * 0.06).r * 0.6 + texture2D(uNoise, q * 0.21 + 0.3).r * 0.4;
        wearAt(vRest, normalize(vRestN), length(vViewPosition));
        float shiny = smoothstep(0.75, 0.4, vMat.y);
        float lamp = min(1.0, abs(vMat.z));
        if (uGhost > 0.5 && lamp < 0.01) discard; // only what glows is left to see
        float rime = smoothstep(0.45, 0.95, vRestN.y * 0.6 + grime * 0.7) * uFrost * vMat.x * (1.0 - lamp);
        diffuseColor.rgb *= mix(1.0, 0.62 + 0.75 * grime, vMat.x) * (1.0 - lamp) * (1.0 + wrGrain * mix(0.18, 0.05, shiny));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.52, 0.46), wrDirt * 0.8);
        vec3 bare = mix(mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.67), 0.65), vec3(0.75, 0.78, 0.82), vMat.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, bare, clamp(wrEdge * 0.75 + wrCut * mix(0.14, 0.3, vMat.x), 0.0, 1.0) * mix(0.2, 1.0, shiny) * (1.0 - lamp));
        diffuseColor.rgb = mix(diffuseColor.rgb, uRime, rime);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.y + (grime - 0.5) * 0.3 * vMat.x + rime * 0.5 + (wrDirt * 0.28 - 0.06) * shiny + wrGrain * 0.08 + wrCut * 0.2 - wrEdge * 0.12, 0.06, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = wearTip(-vViewPosition, normal, mix(0.8, 0.1, shiny));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x * (1.0 - rime);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (vMat.z > 0.0 ? vMat.z * uHot : -vMat.z * uCore);')
      .replace('#include <opaque_fragment>', 'outgoingLight += (uFlash < 0.0 ? vec3(0.3, 0.75, 1.0) * -uFlash : vec3(1.0, 0.5, 0.35) * uFlash);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'hard';
  return { material: m, uniforms };
}

/** Collects parts in model space and merges them. With bones, the result is skinned. */
export class Kit {
  constructor(bones) {
    this.index = bones && new Map(bones.map((b, i) => [b.name, i]));
    this.list = [];
  }
  add(bone, geo, { c, m = 0, r = 0.5, e = 0 }, p = [0, 0, 0], rot = [0, 0, 0], s = 1) {
    const sc = typeof s === 'number' ? V(s, s, s) : V(...s);
    const mat = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), sc);
    geo = geo.clone().applyMatrix4(mat);
    geo.deleteAttribute('uv');
    const n = geo.attributes.position.count;
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    const col = new THREE.Color(c);
    const fill = (name, v, A = Float32Array) => {
      const a = new A(n * v.length);
      for (let i = 0; i < n; i++) a.set(v, i * v.length);
      geo.setAttribute(name, new THREE.BufferAttribute(a, v.length));
    };
    fill('color', [col.r, col.g, col.b]);
    fill('aMat', [m, r, e]);
    if (this.index && !geo.attributes.skinIndex) {
      fill('skinIndex', [this.index.get(bone), 0, 0, 0], Uint16Array);
      fill('skinWeight', [1, 0, 0, 0]);
    }
    this.list.push(geo);
    return this;
  }
  /** The same part on both sides; `p`, `rot` and an L bone are mirrored. */
  pair(bone, geo, fin, p, rot = [0, 0, 0], s = 1) {
    this.add(bone, geo, fin, p, rot, s);
    return this.add(bone.replace(/L$/, 'R'), geo, fin, [-p[0], p[1], p[2]], [rot[0], -rot[1], -rot[2]], s);
  }
  build() {
    const g = mergeGeometries(this.list);
    g.computeBoundingSphere();
    return g;
  }
}

export const box = (x, y, z) => bevelBox(x, y, z);
export const cyl = (a, b, h, n = 20, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
export const orb = (r, n = 16) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));
export const ring = (r, t, n = 32, m = 10) => new THREE.TorusGeometry(r, t, m, n);
/** Cone whose base sits at the origin and points along `dir`. */
export const thorn = (r, len, dir, n = 5) => {
  const g = new THREE.ConeGeometry(r, len, n, 1, true);
  g.translate(0, len / 2, 0);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...dir).normalize()));
};
export const faceted = (g) => {
  if (g.index) g = g.toNonIndexed();
  g.computeVertexNormals();
  return g;
};
/** Six-sided ice crystal standing on the origin along `dir`. */
const crystal = (r, len, dir) => {
  const g = faceted(new THREE.LatheGeometry([[0.7, 0], [1, 0.55], [0.75, 0.74], [0, 1]].map(([a, b]) => new THREE.Vector2(a * r, b * len)), 6));
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...dir).normalize()));
};

/** Tapered tube through points: horns, beaks, pipes. `mirrorX` flips it to the other side. */
export function tube(pts, radii, { n = 8, seg = 10, mirrorX = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
  const { normals, binormals } = curve.computeFrenetFrames(seg);
  const pos = [], idx = [];
  const p = V();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, p);
    const f = (i / seg) * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(f));
    const r = lerp(radii[k], radii[k + 1], f - k);
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
      pos.push(p.x + normals[i].x * c + binormals[i].x * s, p.y + normals[i].y * c + binormals[i].y * s, p.z + normals[i].z * c + binormals[i].z * s);
      if (i < seg) {
        const o = i * n, j1 = (j + 1) % n;
        idx.push(o + j, o + j1, o + n + j, o + j1, o + n + j1, o + n + j);
      }
    }
  }
  if (mirrorX) {
    for (let i = 0; i < pos.length; i += 3) pos[i] *= -1;
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  }
  return surface(pos, idx);
}
export function surface(pos, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A plate moulded to a sculpted body, sharing its skin weights so it never clips.
 * Rays leave `o + w * axis` along `u cos a + v sin a`, for a in [a0, a1] and w in [-half(a), half(a)].
 */
function plate(body, skip, { o, axis, u, v, a0, a1, half, lift = 0.03, na = 10, nw = 2 }) {
  const O = V(...o), W = V(...axis), U = V(...u), Q = V(...v);
  const P = body.attributes.position.array, SI = body.attributes.skinIndex.array, SW = body.attributes.skinWeight.array;
  const c = V(), d = V();
  const hit = () => {
    for (let r = 0.05; r < 0.5; r *= 1.7) {
      let best = -1, far = 0;
      for (let i = 0; i < P.length / 3; i++) {
        if (skip.has(SI[i * 4])) continue;
        const x = P[i * 3] - c.x, y = P[i * 3 + 1] - c.y, z = P[i * 3 + 2] - c.z;
        const t = x * d.x + y * d.y + z * d.z;
        if (t > far && x * x + y * y + z * z - t * t < r * r) { far = t; best = i; }
      }
      if (best >= 0) return [far, best];
    }
    return [0.1, 0];
  };
  const pos = [], idx = [], si = [], sw = [];
  const put = (t, i) => {
    pos.push(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t);
    for (let k = 0; k < 4; k++) { si.push(SI[i * 4 + k]); sw.push(SW[i * 4 + k]); }
    return pos.length / 3 - 1;
  };
  const grid = [];
  for (let i = 0; i <= na; i++) {
    const a = lerp(a0, a1, i / na), h = typeof half === 'function' ? half(Math.abs((i / na) * 2 - 1)) : half;
    grid.push(Array.from({ length: nw + 1 }, (_, j) => {
      c.copy(O).addScaledVector(W, lerp(-h, h, j / nw));
      d.copy(U).multiplyScalar(Math.cos(a)).addScaledVector(Q, Math.sin(a)).normalize();
      const [t, k] = hit();
      return { top: put(t + lift, k), edge: put(t + lift, k), low: put(Math.max(0.01, t - 0.02), k) };
    }));
  }
  const quad = (a, b, e, f) => idx.push(a, b, e, b, f, e);
  for (let i = 0; i < na; i++) {
    for (let j = 0; j < nw; j++) quad(grid[i][j].top, grid[i + 1][j].top, grid[i][j + 1].top, grid[i + 1][j + 1].top);
    quad(grid[i + 1][0].edge, grid[i][0].edge, grid[i + 1][0].low, grid[i][0].low);
    quad(grid[i][nw].edge, grid[i + 1][nw].edge, grid[i][nw].low, grid[i + 1][nw].low);
  }
  if (Math.abs(a1 - a0) < 6.2)
    for (let j = 0; j < nw; j++) {
      quad(grid[0][j].edge, grid[0][j + 1].edge, grid[0][j].low, grid[0][j + 1].low);
      quad(grid[na][j + 1].edge, grid[na][j].edge, grid[na][j + 1].low, grid[na][j].low);
    }
  // Face outwards whatever the handedness of the axes.
  if (U.clone().cross(Q).dot(W) * (a1 - a0) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = surface(pos, idx);
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return g;
}

/** Adds shader code to the wet skin: `color` edits diffuseColor, `height` is a bump field of vRest. */
export function skinMaterial(key, opts, { common = '', color = '', height }) {
  const wet = wetMaterial(opts);
  const base = wet.material.onBeforeCompile;
  wet.material.onBeforeCompile = (s) => {
    base(s);
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `${common}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`);
    if (height)
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float hh = ${height};
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2);
          normal = normalize(abs(det) * normal - grad);
        }`);
  };
  wet.material.customProgramCacheKey = () => key;
  return wet;
}

const place = (view, e) => {
  view.group.position.set(e.x, e.y, e.z);
  view.group.rotation.set(e.pitch ?? 0, e.yaw, e.roll ?? 0);
};
/** Rig, body and hard parts shared by both animals. */
export function assemble(view, bones, { body, hard }, skin, lamps, scale) {
  const rig = (view.rig = new Rig(bones));
  view.group = new THREE.Group();
  view.group.rotation.order = 'YXZ';
  rig.group.scale.setScalar(scale);
  view.group.add(rig.group);
  view.uniforms = skin.uniforms;
  rig.skin(body, skin.material, { warm: true });
  const h = hardMaterial(lamps, skin.uniforms.uFlash);
  view.lamps = h.uniforms;
  rig.skin(hard, h.material);
}

// ── Penguin ───────────────────────────────────────────────────────────────
// Modelled standing up. On its belly the whole body is pitched a quarter turn forward.
const PENGUIN_BONES = [
  { name: 'body', pos: [0, 0.5, 0] },
  { name: 'chest', parent: 'body', pos: [0, 0.82, 0] },
  { name: 'neck', parent: 'chest', pos: [0, 1.08, 0] },
  { name: 'head', parent: 'neck', pos: [0, 1.27, 0.02] },
  { name: 'jaw', parent: 'head', pos: [0, 1.3, 0.13] },
  { name: 'tail', parent: 'body', pos: [0, 0.2, -0.24] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `wing${s}`, parent: 'chest', pos: [0.27 * x, 1.0, 0] },
      { name: `tip${s}`, parent: `wing${s}`, pos: [0.42 * x, 0.7, -0.01] },
      { name: `foot${s}`, parent: 'body', pos: [0.14 * x, 0.14, 0] },
    ];
  }),
];
const SUIT = '#ffffff', INK = '#0b0e15', INK2 = '#171b24'; // SUIT marks where the shader paints the pattern
const penguinBody = [
  limb('body', [0, 0.4, -0.02], [0, 0.7, 0], 0.3, 0.345, { color: SUIT, squash: [1, 1, 0.92] }),
  limb('chest', [0, 0.7, 0], [0, 1.0, -0.02], 0.345, 0.275, { color: SUIT, squash: [1, 1, 0.92] }),
  ball('chest', [0, 0.84, 0.12], [0.26, 0.28, 0.23], { color: SUIT }),
  limb('neck', [0, 1.0, -0.02], [0, 1.28, 0.02], 0.25, 0.13, { color: SUIT }),
  limb('tail', [0, 0.24, -0.22], [0, 0.06, -0.42], 0.12, 0.05, { color: INK, squash: [1, 1, 0.6], k: 0.06 }),
  ...both(limb('footL', [0.14, 0.28, 0.02], [0.15, 0.1, 0.03], 0.13, 0.08, { color: INK, k: 0.06 })),
  ...both(ball('footL', [0.155, 0.045, 0.13], [0.105, 0.05, 0.17], { color: INK2, k: 0.04 })),
];
const penguinHead = [
  limb('neck', [0, 1.14, -0.005], [0, 1.28, 0.02], 0.185, 0.132, { color: SUIT }),
  ball('head', [0, 1.35, 0.035], [0.132, 0.135, 0.155], { color: INK }),
  ball('head', [0, 1.41, -0.06], [0.07, 0.07, 0.12], { color: INK }),
  limb('head', [0, 1.335, 0.14], [0, 1.325, 0.23], 0.07, 0.042, { color: INK, k: 0.05 }),
  ...both(ball('head', [0.088, 1.365, 0.155], [0.04, 0.026, 0.045], { color: '#000000', sub: true, k: 0.015 })),
  ...both(limb('head', [0.022, 1.388, 0.185], [0.125, 1.455, 0.085], 0.026, 0.03, { color: INK, k: 0.02 })),
];
const penguinWings = [
  ...both(limb('wingL', [0.28, 0.99, 0], [0.42, 0.7, -0.01], 0.105, 0.1, { color: INK, squash: [0.34, 1, 1], k: 0.05 })),
  ...both(limb('tipL', [0.42, 0.7, -0.01], [0.51, 0.31, -0.07], 0.1, 0.035, { color: INK, squash: [0.3, 1, 1], k: 0.05 })),
];

function penguinGeometry() {
  return once('penguin', () => {
    const opts = { blend: 0.08, soft: 0.05, pad: 0.1 };
    const torso = sculpt(penguinBody, PENGUIN_BONES, { ...opts, cell: 0.051 });
    const body = mergeGeometries([
      torso,
      sculpt(penguinHead, PENGUIN_BONES, { ...opts, cell: 0.0265, blend: 0.05, soft: 0.035 }),
      sculpt(penguinWings, PENGUIN_BONES, { ...opts, cell: 0.037 }),
    ]);
    const k = new Kit(PENGUIN_BONES);
    const skip = new Set([5, 6, 7, 8, 9, 10, 11]);
    // Hooked beak with a blood-orange flash on the lower half.
    k.add('head', tube([[0, 1.338, 0.15], [0, 1.342, 0.25], [0, 1.318, 0.35], [0, 1.235, 0.385]], [0.056, 0.046, 0.034, 0.003], { n: 7, seg: 7 }), { c: '#15161c', r: 0.25 });
    k.add('jaw', tube([[0, 1.296, 0.14], [0, 1.284, 0.24], [0, 1.272, 0.33]], [0.044, 0.034, 0.006], { n: 6, seg: 4 }), { c: '#d8480f', r: 0.3 });
    for (let i = 0; i < 3; i++) k.pair('head', thorn(0.009, 0.034, [0, -1, 0.1], 4), IVORY, [0.03 - i * 0.005, 1.306 - i * 0.004, 0.23 + i * 0.035]);
    // Eyes: burning slits under bolted brow plates.
    k.pair('head', orb(0.03, 8), HOT, [0.087, 1.362, 0.155], [0, 0.5, 0.5], [1.25, 0.55, 0.8]);
    k.pair('head', box(0.13, 0.02, 0.075), STEEL, [0.08, 1.418, 0.155], [0.35, 0.55, 0.56]);
    k.add('head', box(0.05, 0.03, 0.2), STEEL, [0, 1.475, 0.05], [0.1, 0, 0]);
    for (let i = 0; i < 4; i++) k.add('head', thorn(0.02, 0.1 - i * 0.014, [0, 1, -0.5 - i * 0.25], 4), DARK, [0, 1.485 - i * 0.014, 0.12 - i * 0.055]);
    // Harness: collar, chest straps and a lit core.
    const round = { axis: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] };
    k.add(0, plate(torso, skip, { ...round, o: [0, 1.05, 0], a0: 0, a1: Math.PI * 2, half: 0.028, lift: 0.02, na: 18, nw: 1 }), DARK);
    k.add(0, plate(torso, skip, { ...round, o: [0, 0.62, 0], a0: 0, a1: Math.PI * 2, half: 0.035, lift: 0.014, na: 20, nw: 1 }), DARK);
    for (const x of [-1, 1]) k.add(0, plate(torso, new Set([...skip, 2]), { o: [0.17 * x, 0.8, 0], axis: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], a0: -0.5, a1: 2.1, half: 0.028, lift: 0.016, na: 8, nw: 1 }), DARK);
    for (let i = 0; i < 7; i++) {
      const a = H + 0.5 + (i / 6) * (Math.PI - 1);
      k.add('neck', thorn(0.022, 0.09, [Math.sin(a), 0.35, Math.cos(a)], 4), STEEL, [Math.sin(a) * 0.235, 1.055, Math.cos(a) * 0.235 - 0.01]);
    }
    k.add('chest', cyl(0.062, 0.075, 0.05, 6), STEEL, [0, 0.93, 0.325], [H - 0.3, 0, 0]);
    k.add('chest', cyl(0.038, 0.038, 0.02, 8), HOT, [0, 0.938, 0.352], [H - 0.3, 0, 0]);
    // Rocket pack. Its nozzles point backwards once he is on his belly.
    k.add('chest', box(0.26, 0.34, 0.12), STEEL, [0, 0.84, -0.34], [0.06, 0, 0]);
    k.add('chest', box(0.16, 0.2, 0.05), DARK, [0, 0.87, -0.41], [0.06, 0, 0]);
    for (let i = 0; i < 3; i++) k.add('chest', box(0.11, 0.018, 0.02), HOT, [0, 0.82 + i * 0.05, -0.433], [0.06, 0, 0]);
    k.pair('chest', cyl(0.062, 0.062, 0.34, 8), DARK, [0.15, 0.83, -0.35]);
    k.pair('chest', cyl(0.02, 0.06, 0.07, 8), STEEL, [0.15, 1.03, -0.35]);
    k.pair('chest', cyl(0.045, 0.072, 0.09, 8, true), STEEL, [0.15, 0.62, -0.35]);
    k.pair('chest', cyl(0.056, 0.056, 0.015, 8), CORE, [0.15, 0.6, -0.35]);
    k.pair('chest', thorn(0.05, 0.2, [0.5, 0.1, -1], 4), DARK, [0.2, 0.92, -0.35]);
    // Bladed flipper guards and claws.
    k.pair('wingL', box(0.075, 0.1, 0.25), STEEL, [0.385, 0.79, -0.005], [0, 0, 0.45]);
    k.pair('wingL', thorn(0.028, 0.13, [1, 0.5, 0], 4), DARK, [0.415, 0.81, 0.06]);
    k.pair('wingL', thorn(0.028, 0.13, [1, 0.5, 0], 4), DARK, [0.415, 0.81, -0.06]);
    k.pair('wingL', box(0.012, 0.02, 0.16), HOT, [0.427, 0.768, -0.005], [0, 0, 0.45]);
    for (const o of [-0.065, 0, 0.065]) k.pair('footL', thorn(0.02, 0.09, [o, -0.25, 1], 4), IVORY, [0.155 + o, 0.045, 0.27 - Math.abs(o) * 0.4]);
    return { body, hard: k.build(), ball: orb(0.125, 10) };
  });
}

// Pattern is painted per pixel, so its edges stay crisp on a light mesh.
const penguinSkin = () => skinMaterial('penguin', { rim: '#7fc4ff', rimPower: 0.6, roughness: 0.34 }, {
  common: `vec3 suit(vec3 p) {
    float a = atan(abs(p.x), p.z + 0.02), wob = (n3(p * 14.0) - 0.5) * 0.05;
    float edge = 1.18 + 0.12 * sin(p.y * 7.0) + wob;
    vec3 ink = mix(vec3(0.0035, 0.005, 0.011), vec3(0.018, 0.026, 0.045), smoothstep(1.7, 3.0, a) * n3(p * vec3(60.0, 14.0, 60.0)));
    float front = (1.0 - smoothstep(edge - 0.025, edge + 0.025, a)) * smoothstep(0.13, 0.2, p.y + wob);
    vec3 belly = mix(vec3(0.74, 0.8, 0.86), vec3(0.95, 0.55, 0.1), smoothstep(0.86, 1.12, p.y) * 0.9);
    belly *= 0.82 + 0.18 * n3(p * vec3(45.0, 12.0, 45.0));
    // Black throat, and the burning patch that sweeps down each side of the neck.
    vec3 c = mix(ink, belly, front * (1.0 - smoothstep(1.1, 1.13, p.y + wob)));
    vec2 d = vec2((a - 1.38 + (p.y - 1.2) * 0.9) / 0.4, (p.y - 1.2) / 0.13);
    return mix(c, mix(vec3(1.0, 0.5, 0.04), vec3(1.0, 0.2, 0.01), smoothstep(1.15, 1.3, p.y)), 1.0 - smoothstep(0.85, 1.0, length(d) + wob));
  }`,
  color: 'diffuseColor.rgb = mix(diffuseColor.rgb, suit(vRest), smoothstep(0.4, 0.7, vColor.r));',
});
const THROW = [[0, 0], [0.3, 2.5], [0.37, 2.6], [0.45, 4.1], [0.56, 5.5], [0.9, Math.PI * 2]];
const curve = (keys, t) => {
  let i = 1;
  while (i < keys.length - 1 && t > keys[i][0]) i++;
  const [t0, a] = keys[i - 1], [t1, b] = keys[i];
  return lerp(a, b, step(t, t0, t1));
};

export class PenguinView {
  constructor(e = {}) {
    const geo = penguinGeometry();
    assemble(this, PENGUIN_BONES, geo, penguinSkin(), { hot: 3, core: 3 }, e.def?.scale ?? 1);
    this.snow = new THREE.Mesh(geo.ball, once('snow', () => new THREE.MeshStandardMaterial({ color: '#eaf4fb', roughness: 0.9, emissive: '#37536b', emissiveIntensity: 0.35 })));
    this.snow.visible = false;
    this.snow.castShadow = true;
    this.rig.attach('tipR', this.snow, [-0.52, 0.3, 0]);
    this.ph = Math.random() * 6;
    this.up = e.state === 'throw' ? 1 : 0;
    this.hop = this.dizzy = this.thr = this.lean = this.spin = this.arm = 0;
    this.lastYaw = null;
  }

  update(e, dt, t) {
    const b = this.rig.bones;
    const st = e.state, speed = e.speed ?? 0, tt = e.t ?? 0;
    place(this, e);
    this.up = damp(this.up, st === 'throw' ? 1 : st === 'hop' ? 0.38 : st === 'dizzy' ? 0.8 : 0, st === 'throw' ? 13 : 9, dt);
    this.hop = damp(this.hop, st === 'hop' ? 1 : 0, 16, dt);
    this.dizzy = damp(this.dizzy, st === 'dizzy' ? 1 : 0, 10, dt);
    this.thr = damp(this.thr, st === 'throw' ? 1 : 0, 16, dt);
    // Lean into turns.
    const turn = this.lastYaw === null || dt <= 0 ? 0 : Math.atan2(Math.sin(e.yaw - this.lastYaw), Math.cos(e.yaw - this.lastYaw)) / dt;
    this.lastYaw = e.yaw;
    this.lean = damp(this.lean, clamp(-turn * 0.25, -0.5, 0.5), 6, dt);
    this.ph += dt * (5 + speed * 0.5);
    const { up, hop, dizzy: dz, thr, ph } = this;
    const low = 1 - up, run = Math.min(1, speed / 10) * low * (1 - hop) * (1 - dz);
    const steer = Math.sin(ph * 0.45);
    const wild = dz * Math.min(1, speed / 5);
    this.spin = wild > 0.02 ? this.spin + dt * 9 * wild : damp(this.spin, Math.round(this.spin / (Math.PI * 2)) * Math.PI * 2, 8, dt);

    // Wind up by twisting away, then whip through the release at 0.45 s.
    const cock = thr * (step(tt, 0, 0.32) - step(tt, 0.36, 0.46)), whip = thr * (step(tt, 0.38, 0.47) - step(tt, 0.55, 0.9));
    b.body.position.set(0, lerp(0.365, 0.5, up) + Math.sin(up * Math.PI) * 0.15 + Math.abs(Math.sin(ph * 1.7)) * 0.02 * run - cock * 0.03, lerp(-0.22, 0, up));
    b.body.rotation.set(
      low * 1.5 - hop * 0.15 - cock * 0.16 + whip * 0.2 + dz * Math.sin(t * 5) * 0.14,
      this.spin + cock * -0.35 + whip * 0.3,
      low * (steer * 0.1 * run) + dz * Math.sin(t * 6.3) * 0.22,
    );
    // Roll about the direction of travel, which on the belly is the body's own long axis.
    b.body.rotation.y += low * (this.lean + Math.sin(ph * 0.9) * 0.09 * run);
    const chin = low * (1 - dz * 0.5);
    b.chest.rotation.set(-chin * 0.24 - cock * 0.2 + whip * 0.28, cock * -0.45 + whip * 0.4, 0);
    b.neck.rotation.set(-chin * 0.6 + hop * 0.1 + whip * 0.1 + dz * Math.sin(t * 5 + 1) * 0.25, cock * 0.35 - whip * 0.3, steer * 0.06 * run + dz * Math.cos(t * 5) * 0.3);
    b.head.rotation.set(-chin * 0.62 + hop * 0.1 + dz * 0.2, (cock - whip) * 0.35 + Math.sin(t * 1.7 + this.ph * 0.02) * 0.08 * (1 - dz), dz * Math.sin(t * 7) * 0.3);
    const beak = Math.max(hop, whip, dz * 0.5, run * 0.12 + cock * 0.3);
    b.jaw.rotation.x = beak * 0.55 + hop * Math.sin(t * 38) * 0.04;

    for (const [s, x] of [['L', 1], ['R', -1]]) {
      const w = b[`wing${s}`].rotation, tip = b[`tip${s}`].rotation;
      const row = steer * x;
      // Swept back and trimming on the slide, wide open on the leap.
      let z = 0.12 + low * (0.42 + row * 0.16 * run) + hop * (1.25 + Math.sin(t * 22) * 0.16) + dz * (0.7 + Math.sin(t * 11 + x) * 0.45);
      let rx = low * (0.16 + Math.sin(ph * 1.3 + x) * 0.08 * run) - hop * 0.35;
      if (s === 'R') {
        this.arm = st === 'throw' ? curve(THROW, tt) : damp(this.arm, this.arm > Math.PI ? Math.PI * 2 : 0, 14, dt);
        rx += this.arm;
        z += (cock + whip) * 0.25;
      } else {
        rx -= cock * 1.3 - whip * 0.6; // the free flipper points at the bear
        z += (cock + whip) * 0.3;
      }
      w.set(rx, 0, z * x);
      tip.set(low * 0.12, 0, x * (low * -0.12 + hop * 0.25 + Math.sin(t * 22 - 0.8) * 0.12 * hop));
      b[`foot${s}`].rotation.set(low * 1.15 - hop * 1.1 + Math.sin(ph * 2 + x) * 0.12 * run + dz * Math.sin(t * 9 + x * 1.5) * 0.3, 0, 0);
    }
    b.tail.rotation.set(low * -0.25, steer * 0.3 * run, 0);
    this.snow.visible = st === 'throw' && tt < 0.45;
    if (this.snow.visible) this.snow.scale.setScalar(step(tt, 0.02, 0.22) + 0.001);
    this.lamps.uHot.value = dz > 0.5 ? (Math.sin(t * 31) + Math.sin(t * 17) > 0 ? 2.4 : 0.3) : 3 + hop * 2.5 + cock * 2.5 + Math.sin(t * 9 + this.ph) * 0.3;
    this.lamps.uCore.value = 1.2 + run * 2.2 + hop * 3 + Math.sin(t * 43) * 0.35;
  }
  /** World position of the throwing flipper's tip, where the snowball leaves. */
  hand(out) {
    return this.snow.getWorldPosition(out);
  }
}

// ── Walrus ────────────────────────────────────────────────────────────────
const WALRUS_BONES = [
  { name: 'hips', pos: [0, 0.5, -0.55] },
  { name: 'chest', parent: 'hips', pos: [0, 0.7, 0.05] },
  { name: 'neck', parent: 'chest', pos: [0, 1.12, 0.55] },
  { name: 'head', parent: 'neck', pos: [0, 1.4, 0.82] },
  { name: 'jaw', parent: 'head', pos: [0, 1.3, 0.96] },
  { name: 'tail', parent: 'hips', pos: [0, 0.32, -1.1] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `arm${s}`, parent: 'chest', pos: [0.48 * x, 0.66, 0.42] },
      { name: `hand${s}`, parent: `arm${s}`, pos: [0.82 * x, 0.2, 0.46] },
      { name: `fin${s}`, parent: 'tail', pos: [0.14 * x, 0.2, -1.42] },
    ];
  }),
];
const HIDE = '#5b4336', HIDE2 = '#37281f', PAD = '#8d6f5b', MAW = '#a3201f';
const walrusBody = [
  limb('tail', [0, 0.3, -1.45], [0, 0.4, -1.05], 0.17, 0.36, { color: HIDE }),
  limb('hips', [0, 0.4, -1.05], [0, 0.56, -0.4], 0.36, 0.56, { color: HIDE }),
  limb('chest', [0, 0.56, -0.4], [0, 0.84, 0.3], 0.56, 0.63, { color: HIDE }),
  limb('neck', [0, 0.88, 0.36], [0, 1.38, 0.78], 0.6, 0.35, { color: HIDE }),
  ball('chest', [0, 0.72, 0.5], [0.5, 0.48, 0.36], { color: HIDE }),
  ...both(limb('armL', [0.4, 0.68, 0.42], [0.82, 0.24, 0.46], 0.27, 0.15, { color: HIDE, k: 0.12 })),
  ...both(limb('handL', [0.84, 0.17, 0.46], [1.0, 0.09, 0.84], 0.17, 0.2, { color: HIDE2, squash: [1, 0.42, 1], k: 0.06 })),
  ...both(limb('finL', [0.13, 0.2, -1.4], [0.42, 0.1, -1.86], 0.13, 0.2, { color: HIDE2, squash: [1, 0.35, 1], k: 0.07 })),
];
const walrusHead = [
  limb('neck', [0, 1.16, 0.6], [0, 1.4, 0.8], 0.43, 0.345, { color: HIDE }),
  ball('head', [0, 1.47, 0.95], [0.3, 0.29, 0.34], { color: HIDE }),
  ball('head', [0, 1.4, 1.17], [0.23, 0.17, 0.17], { color: HIDE, k: 0.08 }),
  ...both(ball('head', [0.125, 1.35, 1.27], [0.165, 0.145, 0.14], { color: PAD, k: 0.035 })),
  ball('head', [0, 1.475, 1.32], [0.1, 0.058, 0.07], { color: '#0d0a0a', k: 0.03 }),
  ...both(ball('head', [0.19, 1.565, 1.175], [0.075, 0.05, 0.09], { sub: true, color: '#0a0706', k: 0.03 })),
  ...both(limb('head', [0.06, 1.6, 1.23], [0.25, 1.69, 1.06], 0.05, 0.06, { color: HIDE2, k: 0.04 })),
  ball('head', [0, 1.2, 1.19], [0.17, 0.095, 0.24], { sub: true, color: MAW, k: 0.03 }),
  limb('jaw', [0, 1.12, 0.96], [0, 1.085, 1.25], 0.17, 0.12, { color: HIDE, squash: [1, 0.62, 1], k: 0.03 }),
  ball('jaw', [0, 1.155, 1.17], [0.1, 0.035, 0.17], { color: MAW, k: 0.015 }),
];

function walrusGeometry(king) {
  const { body, torso } = once('walrus', () => {
    const opts = { blend: 0.14, soft: 0.1, pad: 0.12 };
    const torso = sculpt(walrusBody, WALRUS_BONES, {
      ...opts, cell: 0.067,
      // Rolls of blubber.
      post: (d, x, y, z) => (Math.abs(x) > 0.75 || z < -1.3 ? d : d + 0.018 * Math.sin((z * 0.85 + y * 0.6) * 21 + Math.sin(x * 5) * 0.7) * step(y, 0.1, 0.5)),
      paint: (p, out) => void (p.y < 0.35 && out.color.multiplyScalar(0.72 + p.y * 0.8)),
    });
    return { torso, body: mergeGeometries([torso, sculpt(walrusHead, WALRUS_BONES, { ...opts, cell: 0.036, blend: 0.09, soft: 0.055 })]) };
  });
  return once(`walrusKit${king}`, () => {
    const k = new Kit(WALRUS_BONES);
    const skip = new Set([5, 6, 7, 8, 9, 10, 11]);
    for (const x of [-1, 1]) {
      // Tusks, sleeved in steel where they leave the lip.
      const path = [[0.12, 1.31, 1.29], [0.165, 1.08, 1.39], [0.175, 0.83, 1.45], [0.13, 0.56, 1.45]];
      k.add('head', tube(path, [0.062, 0.056, 0.043, 0.004], { n: 9, seg: 12, mirrorX: x < 0 }), IVORY);
      const c = new THREE.CatmullRomCurve3(path.map((p) => V(...p)));
      const sleeve = (a, z, r, t, fin, n = 10) => {
        const p = c.getPointAt(a), d = c.getTangentAt(a), g = cyl(r, r * t, z, n);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), d));
        if (x < 0) g.scale(-1, 1, 1), g.index.array.reverse();
        k.add('head', g, fin, [p.x * x, p.y, p.z]);
      };
      sleeve(0.2, 0.13, 0.066, 1.15, STEEL);
      sleeve(0.295, 0.025, 0.072, 1, HOT);
      sleeve(0.34, 0.04, 0.066, 1.1, DARK);
      if (king) sleeve(0.62, 0.06, 0.055, 1.12, STEEL), sleeve(0.57, 0.02, 0.06, 1, CORE);
    }
    // Bristles.
    for (let i = 0; i < 11; i++) {
      const a = (i % 4) / 3, r = Math.floor(i / 4) / 2;
      k.pair('head', thorn(0.0085, 0.17 + a * 0.08, [0.45 + a * 0.8, -0.55 + r * 0.25, 0.7 - a * 0.4], 3), { c: '#d9c9a4', r: 0.5 }, [0.1 + a * 0.13, 1.29 + r * 0.1, 1.385 - a * a * 0.07 - Math.abs(r - 0.5) * 0.02]);
    }
    k.pair('head', orb(0.042, 10), HOT, [0.2, 1.56, 1.188], [0.2, 0.55, 0.5], [1.2, 0.42, 0.8]);
    k.pair('head', box(0.24, 0.045, 0.14), STEEL, [0.165, 1.665, 1.16], [0.45, 0.5, 0.42]);
    for (const o of [0, 0.075]) k.pair('head', thorn(0.024, 0.09, [0.5, 1, 0.5], 4), DARK, [0.14 + o, 1.675 + o * 0.4, 1.19 - o * 0.5]);
    for (const x of [-0.045, 0.045]) k.add('head', orb(0.02, 6), BLACK, [x, 1.475, 1.383]);
    for (const x of [-0.06, -0.02, 0.02, 0.06]) k.add('jaw', thorn(0.018, 0.075, [0, 1, 0.1], 4), IVORY, [x * 1.3, 1.14, 1.335 - Math.abs(x) * 0.6]);
    // A hot throat, so the bellow reads from far off.
    k.add('head', orb(0.12, 8), { c: '#ff2a08', e: 0.16 }, [0, 1.2, 1.03], [0, 0, 0], [1.1, 0.75, 0.7]);
    // Overlapping back armour, moulded to the blubber.
    const tilt = (a) => [0, Math.sin(a), Math.cos(a)];
    const band = (bone, y, z, a, half, spread, lift, fin = STEEL) => {
      const axis = tilt(a), u = tilt(a + H);
      k.add(bone, plate(torso, skip, { o: [0, y, z], axis, u, v: [1, 0, 0], a0: -spread, a1: spread, half: (s) => half * (1 - 0.35 * s * s), lift, na: 12, nw: 2 }), fin);
    };
    const heavy = king ? 1.2 : 1;
    const bands = [['neck', 1.0, 0.45, 0.8, 0.15, 1.2], ['chest', 0.8, 0.14, 0.45, 0.17, 1.25], ['chest', 0.66, -0.2, 0.25, 0.16, 1.2], ['hips', 0.54, -0.54, 0.22, 0.14, 1.1], ['hips', 0.46, -0.84, 0.2, 0.11, 1.0]];
    bands.forEach(([bone, y, z, a, half, spread], i) => {
      band(bone, y, z, a, half * 1.12, spread * 1.04 * heavy, 0.03, DARK);
      band(bone, y, z, a, half * 0.86, spread * 0.95 * heavy, 0.058);
      const u = tilt(a + H), R = [0.555, 0.64, 0.6, 0.53, 0.43][i] + 0.05;
      for (const s of king ? [-0.75, 0, 0.75] : [-0.5, 0, 0.5]) {
        if (king && i === 1 && s) continue; // pods sit here
        const d = [Math.sin(s), u[1] * Math.cos(s), u[2] * Math.cos(s)];
        const L = (s ? 0.15 : 0.24) * (1 - i * 0.07) * heavy;
        k.add(bone, cyl(0.05, 0.075, 0.05, 6), DARK, [d[0] * R, y + d[1] * R, z + d[2] * R], [Math.atan2(d[2], d[1]), 0, -Math.asin(d[0])]);
        k.add(bone, thorn(0.045, L, [d[0], d[1], d[2] - 0.35], 6), IVORY, [d[0] * R, y + d[1] * R, z + d[2] * R]);
      }
    });
    // Chest harness with a warning lamp on each shoulder.
    k.add(0, plate(torso, skip, { o: [0, 0.98, 0.45], axis: tilt(0.8), u: tilt(0.8 + H), v: [1, 0, 0], a0: 1.1, a1: Math.PI * 2 - 1.1, half: 0.045, lift: 0.03, na: 14, nw: 1 }), DARK);
    if (!king) k.pair('chest', cyl(0.085, 0.1, 0.07, 8), DARK, [0.6, 1.02, 0.14], [0, 0, -1.15]).pair('chest', cyl(0.055, 0.055, 0.03, 10), HOT, [0.635, 1.035, 0.14], [0, 0, -1.15]);
    k.pair('armL', cyl(0.2, 0.22, 0.12, 10), DARK, [0.72, 0.345, 0.45], [0, 0, 0.75]);
    k.pair('armL', thorn(0.05, 0.2, [1, 0.5, 0], 5), STEEL, [0.83, 0.44, 0.45]);
    for (const o of [-0.13, -0.045, 0.045, 0.13]) k.pair('handL', thorn(0.028, 0.13, [o + 0.25, -0.18, 1], 5), BLACK, [0.995 + o, 0.085, 1.0 - Math.abs(o) * 0.35]);
    if (king) regalia(k);
    return { body, hard: k.build() };
  });
}

/** Battered crown and the orca's reactor pods. */
function regalia(k) {
  const GOLD = { c: '#b98a34', m: 0.9, r: 0.36 }, RUST = { c: '#6b4a20', m: 0.8, r: 0.6 };
  const crown = (geo, fin, p, rot = [0, 0, 0], s = 1) => {
    const tip = new THREE.Matrix4().compose(V(0.02, 1.715, 0.91), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0.1)), V(1, 1, 1));
    geo = geo.clone().applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), typeof s === 'number' ? V(s, s, s) : V(...s)));
    k.add('head', geo.applyMatrix4(tip), fin);
  };
  crown(cyl(0.245, 0.235, 0.11, 16, true), GOLD, [0, 0.03, 0]);
  crown(cyl(0.24, 0.24, 0.02, 16), { c: '#3d0a0e', r: 0.8 }, [0, 0.045, 0]);
  crown(ring(0.243, 0.02, 18, 5), RUST, [0, -0.02, 0], [H, 0, 0]);
  crown(ring(0.25, 0.016, 18, 5), RUST, [0, 0.085, 0], [H, 0, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, bent = i === 3 ? 0.9 : i === 6 ? -0.25 : 0.14, L = i === 5 ? 0.09 : 0.2 + (i % 2) * 0.06;
    const out = [Math.sin(a), 0, Math.cos(a)];
    crown(thorn(0.066, L, [out[0] * bent, 1, out[2] * bent], 4), GOLD, [out[0] * 0.225, 0.07, out[2] * 0.225]);
    if (i % 2 === 0) crown(orb(0.034, 8), i ? HOT : CORE, [out[0] * 0.245, 0.035, out[2] * 0.245], [0, 0, 0], i ? 0.8 : 1.25);
  }
  for (const x of [-1, 1]) {
    const roll = -0.95 * x, at = (o, u, z = 0) => [0.56 * x + Math.cos(roll) * u * x - Math.sin(roll) * o, 1.12 + Math.sin(roll) * u * x + Math.cos(roll) * o, 0.1 + z];
    k.add('chest', cyl(0.27, 0.33, 0.2, 8), STEEL, at(0, 0), [0, 0.39, roll]);
    k.add('chest', cyl(0.21, 0.23, 0.1, 16), DARK, at(0.13, 0), [0, 0, roll]);
    k.add('chest', orb(0.165, 16), CORE, at(0.17, 0), [0, 0, roll], [1, 0.5, 1]);
    k.add('chest', new THREE.TorusGeometry(0.19, 0.028, 6, 20).rotateX(H), STEEL, at(0.19, 0), [0, 0, roll]);
    for (let i = 0; i < 4; i++) k.add('chest', box(0.4, 0.035, 0.03), DARK, at(0.225, 0), [0, i * (Math.PI / 4) + 0.2, roll]);
    k.add('chest', box(0.26, 0.17, 0.66), STEEL, at(-0.03, 0.02, -0.5), [-0.2, 0, roll]);
    for (let i = 0; i < 3; i++) k.add('chest', box(0.17, 0.03, 0.06), CORE, at(0.06 - i * 0.025, 0.02, -0.35 - i * 0.14), [-0.2, 0, roll]);
    k.add('chest', cyl(0.06, 0.085, 0.26, 10, true), DARK, at(0.0, 0.02, -0.9), [H - 0.2, 0, 0]);
    k.add('chest', cyl(0.066, 0.066, 0.02, 10), CORE, at(0.0, 0.02, -0.98), [H - 0.2, 0, 0]);
  }
}

const walrusSkin = () => skinMaterial('walrus', { rim: '#86cfff', rimPower: 0.5, roughness: 0.46 }, {
  common: `float folds(vec3 p) {
    vec3 w = p * vec3(5.0, 9.0, 9.0) + n3(p * 4.0) * 1.6;
    float a = 1.0 - abs(n3(w) * 2.0 - 1.0), b = 1.0 - abs(n3(p * vec3(17.0, 30.0, 30.0)) * 2.0 - 1.0);
    return a * a * 0.7 + b * 0.3;
  }`,
  color: `float crease = folds(vRest);
    diffuseColor.rgb *= 1.12 - 0.62 * crease * crease;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.2, 0.15), smoothstep(0.62, 0.85, n3(vRest * 2.3 + 9.0)) * 0.35);`,
  height: '-0.016 * crease * smoothstep(9.0, 4.0, length(vViewPosition) / 2.5)',
});

/** Rears up, hangs, then drops onto its chest: contact is at 0.6 s. 0 is at rest, 1 is fully reared. */
const slam = (t) => {
  if (t < 0.4) return step(t, 0, 0.36) * 1.15;
  if (t < 0.6) return 1.15 - 1.6 * ((t - 0.4) / 0.2) ** 2;
  const s = t - 0.6;
  return -0.45 * Math.exp(-s * 5) * Math.cos(s * 13);
};

export class WalrusView {
  constructor(e = {}) {
    const king = (this.king = e.type === 'king');
    this.scale = e.def?.scale ?? (king ? 1.8 : 1);
    assemble(this, WALRUS_BONES, walrusGeometry(king), walrusSkin(), { hot: 3, core: 2 }, this.scale);
    this.ph = Math.random() * 6;
    this.rear = this.low = this.pant = this.hit = this.look = this.rage = this.roar = this.from = 0;
    this.state = null;
  }

  update(e, dt, t) {
    const b = this.rig.bones, rest = this.rig.rest;
    const st = e.state, speed = e.speed ?? 0, tt = e.t ?? 0;
    place(this, e);
    if (st !== this.state) {
      this.state = st;
      this.from = this.rear;
    }
    // The slam follows its clock exactly, so the picture lands with the shock wave.
    if (st === 'slam') this.rear = lerp(this.from, slam(tt), step(tt, 0, 0.2));
    else this.rear = damp(this.rear, st === 'windup' ? 0.75 * step(tt, 0, 0.35) + 0.1 : 0, 9, dt);
    this.low = damp(this.low, st === 'charge' ? 1 : st === 'recover' ? 0.55 : 0, 8, dt);
    this.pant = damp(this.pant, st === 'recover' ? 1 : 0, 6, dt);
    this.rage = damp(this.rage, st === 'windup' || st === 'charge' || st === 'slam' ? 1 : 0, 10, dt);
    this.look = damp(this.look, st === 'idle' ? Math.sin(t * 0.7 + this.ph) * 0.45 : 0, 4, dt);
    this.hit = st === 'slam' && tt >= 0.6 ? Math.exp(-(tt - 0.6) * 7) : damp(this.hit, 0, 8, dt);
    this.ph += dt * (st === 'charge' ? 5 + speed * 0.45 : 0);
    const { rear, low, pant, rage, hit, ph } = this;
    const up = Math.max(0, rear), breath = Math.sin(t * (1.7 + pant * 5)) * (0.5 + pant * 0.9), row = low * (1 - pant);
    const heave = Math.sin(ph * 2) * row;

    b.hips.position.y = rest.hips.y + up * 0.12 - low * 0.06 + heave * 0.03 - hit * 0.05;
    b.hips.rotation.set(-up * 0.42 + low * 0.06 + heave * 0.03, 0, Math.sin(ph) * 0.06 * row);
    b.chest.rotation.set(-rear * 0.5 - (1 - low) * (1 - rage) * 0.07 + row * 0.42 + pant * low * 0.2 - heave * 0.05 + breath * 0.012, this.look * 0.15, -Math.sin(ph) * 0.05 * row);
    b.chest.scale.set(1 + breath * 0.012 + hit * 0.07, 1 - hit * 0.08, 1 + breath * 0.008);
    b.neck.rotation.set(up * 0.3 + low * 0.55 + breath * 0.02 + Math.min(0, rear) * -0.2, this.look * 0.4, 0);
    // Reared up he still glares down at the bear, jaws wide; on the charge the chin comes out and the tusks point forward.
    const bellow = st === 'windup' ? step(tt, 0.15, 0.4) : st === 'slam' ? step(tt, 0.1, 0.35) : 0;
    this.roar = damp(this.roar, bellow, 14, dt);
    b.head.rotation.set(up * 0.4 - row * 1.35 + pant * 0.3 + breath * 0.03 - this.roar * 0.22 - hit * 0.25, this.look * 0.6 + this.roar * Math.sin(t * 13) * 0.07, Math.sin(ph) * 0.07 * row + this.roar * Math.sin(t * 17) * 0.05);
    b.jaw.rotation.x = -0.2 + this.roar * (0.72 + Math.sin(t * 42) * 0.05) + row * 0.3 + pant * (0.28 + breath * 0.12);
    b.tail.rotation.set(up * 0.4 - low * 0.05 - heave * 0.08, Math.sin(ph * 0.9) * 0.14 * row, 0);
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      const k = ph * 2 + (x > 0 ? 0 : 0.5), pull = Math.sin(k) * row, lift = Math.max(0, Math.cos(k)) * row;
      b[`arm${s}`].rotation.set(up * 0.35 - pull * 0.45 - hit * 0.15, -pull * 0.5 * x, x * (up * 0.75 + lift * 0.4 + low * 0.62 + hit * 0.3 + breath * 0.01));
      b[`hand${s}`].rotation.set(up * 0.3 + pull * 0.3 - low * 0.2, pull * 0.2 * x, x * (up * -0.3 - low * 0.5 - hit * 0.2));
      b[`fin${s}`].rotation.set(heave * 0.15, x * (Math.sin(ph * 1.8 + x) * 0.25 * row + hit * 0.3), 0);
    }
    this.lamps.uHot.value = 2.8 + rage * 2.4 + Math.sin(t * 8 + this.ph) * 0.4 - pant * 1.2;
    this.lamps.uCore.value = 1.6 + rage * 1.2 + hit * 4 + Math.sin(t * 4) * 0.35 - pant * 0.5;
  }
}

// ── The bear's kit ────────────────────────────────────────────────────────
const prop = (geo, lamps) => {
  const g = new THREE.Group();
  const h = hardMaterial(lamps);
  const add = (geometry, parent = g) => {
    const m = new THREE.Mesh(geometry, h.material);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  add(geo);
  g.userData.keep = true; // so a parent's compact() leaves it whole
  g.userData.uniforms = h.uniforms;
  return { g, add };
};

/** Claw slashes on near-black. U runs across the board and V from tail to nose. */
function deckTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1024;
  const x = c.getContext('2d');
  const bg = x.createLinearGradient(0, 0, 0, 1024);
  bg.addColorStop(0, '#0d1a2b');
  bg.addColorStop(0.5, '#05070c');
  bg.addColorStop(1, '#220a24');
  x.fillStyle = bg;
  x.fillRect(0, 0, 256, 1024);
  // Faint shards of ice behind the slashes.
  let s = 7;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const px = rnd() * 256, py = rnd() * 1024, r = 20 + rnd() * 70;
    x.fillStyle = `rgba(${i % 3 ? '70,130,180' : '170,60,150'},${0.04 + rnd() * 0.08})`;
    x.beginPath();
    for (let k = 0; k < 3; k++) x.lineTo(px + Math.cos(k * 2 + i) * r, py + Math.sin(k * 2.2 + i) * r * 1.6);
    x.fill();
  }
  const slash = (x0, y0, x1, y1, w, color) => {
    const nx = y1 - y0, ny = x0 - x1, L = Math.hypot(nx, ny), n = 22;
    const side = (k, sgn, grow) => {
      const t = k / n, wide = (Math.sin(Math.PI * t ** 0.7) * w + grow * Math.sin(Math.PI * t)) * (0.85 + 0.3 * rnd()) * sgn;
      const bow = Math.sin(Math.PI * t) * 16;
      x.lineTo(lerp(x0, x1, t) + (nx / L) * (wide + bow), lerp(y0, y1, t) + (ny / L) * (wide + bow));
    };
    const shape = (grow, fill) => {
      x.fillStyle = fill;
      x.beginPath();
      for (let k = 0; k <= n; k++) side(k, 1, grow);
      for (let k = n; k >= 0; k--) side(k, -1, grow);
      x.fill();
    };
    x.shadowColor = color;
    x.shadowBlur = 26;
    shape(4, color);
    x.shadowBlur = 0;
    shape(-w * 0.55, '#f4fdff');
  };
  for (let i = 0; i < 4; i++) slash(48 + i * 60, 30 + Math.abs(i - 1.2) * 34, -8 + i * 60, 420 - Math.abs(i - 1.5) * 40, 10, CYAN);
  for (let i = 0; i < 4; i++) slash(64 + i * 60, 610 + Math.abs(i - 1.5) * 40, 4 + i * 60, 990 - Math.abs(i - 1.8) * 34, 10, MAGENTA);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 2.5 m board along Z, nose at +Z, deck at y = 0. `userData.feet` are the binding centres. */
export function createSnowboard() {
  const { deck, trim } = once('board', () => {
    const N = 44, M = 6, T = 0.034, END = 1.25, FLAT = 0.86;
    const halfW = (z) => {
      const a = Math.abs(z);
      return a < FLAT ? 0.31 - 0.028 * Math.cos((a / FLAT) * H) : 0.31 * Math.sqrt(Math.max(0, 1 - ((a - FLAT) / (END - FLAT)) ** 2.2));
    };
    const rise = (z) => Math.max(0, Math.abs(z) - 0.78) ** 2 * (z > 0 ? 1.15 : 0.95);
    // Rows bunch up at the tips, where the outline turns fastest.
    const rows = Array.from({ length: N + 1 }, (_, i) => {
      const k = (i / N) * 2 - 1;
      return Math.sin(k * H * 0.999) * 0.55 * END + k * 0.45 * END;
    });
    const pos = [], uv = [], idx = [];
    for (const y of [0, -T])
      for (const z of rows)
        for (let j = 0; j <= M; j++) {
          const k = (j / M) * 2 - 1;
          pos.push(halfW(z) * k, rise(z) + y, z);
          uv.push(0.5 + (halfW(z) * k) / 0.62, 0.5 + z / (END * 2));
        }
    const W = M + 1, B = (N + 1) * W;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const o = i * W + j;
        idx.push(o, o + W, o + 1, o + 1, o + W, o + W + 1);
        idx.push(B + o, B + o + 1, B + o + W, B + o + 1, B + o + W + 1, B + o + W);
      }
    const deck = surface(pos, idx);
    deck.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

    const k = new Kit();
    // Bands wrapped round the outline: [top, bottom, how far out].
    const wrap = (y0, y1, out, from, to, fin) => {
      const p = [], id = [];
      const loop = [...rows.map((z) => [1, z]), ...rows.slice(0, -1).reverse().map((z) => [-1, z])];
      const n = loop.length;
      loop.forEach(([s, z], i) => {
        const [sa, za] = loop[(i + n - 1) % n], [sb, zb] = loop[(i + 1) % n];
        let nx = zb - za, nz = -(sb * halfW(zb) - sa * halfW(za));
        const L = Math.hypot(nx, nz) || 1;
        nx /= L; nz /= L;
        for (const [y, o] of [[y0, out - 0.012], [y0, out], [y1, out], [y1, out - 0.012]]) p.push(s * halfW(z) + nx * o, rise(z) + y, z + nz * o);
        if (Math.abs(z) < from || Math.abs(z) > to) return;
        const a = i * 4, b = ((i + 1) % n) * 4;
        if (Math.abs(loop[(i + 1) % n][1]) > to) return;
        for (let q = 0; q < 3; q++) id.push(a + q, b + q, a + q + 1, a + q + 1, b + q, b + q + 1);
      });
      k.add(0, faceted(surface(p, id)), fin);
    };
    wrap(0.004, -0.011, 0.006, 0, 9, DARK);
    wrap(-0.011, -0.023, 0.009, 0, 0.98, { c: CYAN, e: 1 });
    wrap(-0.023, -T - 0.004, 0.008, 0, 9, { c: '#c3ccd6', m: 0.95, r: 0.22 });
    // Bindings: each foot lies across the board, under an arched strap. Either stance fits.
    for (const z of [-0.42, 0.42]) {
      k.add(0, cyl(0.15, 0.165, 0.022, 20), STEEL, [0, 0.011, z]);
      k.add(0, box(0.5, 0.02, 0.4), DARK, [0, 0.028, z]);
      for (const s of [-1, 1]) {
        k.add(0, box(0.46, 0.085, 0.03), STEEL, [0, 0.06, z + s * 0.215]);
        k.add(0, box(0.3, 0.014, 0.006), { c: MAGENTA, e: -1 }, [0, 0.07, z + s * 0.232]);
        k.add(0, box(0.07, 0.07, 0.05), DARK, [0, 0.1, z + s * 0.222]);
      }
      const arch = new THREE.TorusGeometry(1, 0.1, 4, 14, Math.PI);
      k.add(0, arch, { c: '#14171e', r: 0.6 }, [0, 0.1, z], [0, H, 0], [0.222, 0.175, 0.55]);
      k.add(0, box(0.09, 0.022, 0.08), STEEL, [0, 0.287, z]);
      k.add(0, box(0.05, 0.008, 0.045), { c: CYAN, e: 1 }, [0, 0.301, z]);
    }
    return { deck, trim: k.build() };
  });
  const { g } = prop(trim, { hot: 1.5, core: 1.6, frost: 0.2 });
  const top = new THREE.Mesh(deck, once('deckMat', () => {
    const map = deckTexture();
    return new THREE.MeshPhysicalMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.15 });
  }));
  top.castShadow = top.receiveShadow = true;
  g.add(top);
  g.userData.feet = { front: V(0, 0.04, 0.42), back: V(0, 0.04, -0.42) };
  return g;
}

/** A big-wave gun, 2.9 m from pin tail to pointed nose, along Z with the nose at +Z and the deck at y = 0. */
export const SURFBOARD = { tail: -1.35, nose: 1.55, wide: 0.31, thick: 0.075 };
/** Half its width at `z`: widest just ahead of the middle, drawn in to a sharp nose and a narrow pin tail. */
export function surfHalfWidth(z) {
  const s = (z - SURFBOARD.tail) / (SURFBOARD.nose - SURFBOARD.tail);
  if (s <= 0 || s >= 1) return 0;
  const tail = Math.sin(Math.min(1, s / 0.46) * H) ** 0.75, nose = Math.sqrt(Math.max(0, 1 - ((s - 0.46) / 0.54) ** 2.4));
  return SURFBOARD.wide * (s < 0.46 ? 0.22 + 0.78 * tail : nose);
}
/** How far the board curves up: a little at the tail, a lot at the nose. */
const surfRocker = (z) => {
  const s = (z - SURFBOARD.tail) / (SURFBOARD.nose - SURFBOARD.tail);
  return Math.max(0, s - 0.7) ** 2 * 1.9 + Math.max(0, 0.18 - s) ** 2 * 1.6;
};

/** Sunset resin on the deck, a wooden stringer down the middle, teal rails, and a black grip pad at the tail. */
function surfTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1024;
  const x = c.getContext('2d');
  // V runs tail (bottom) to nose (top); U runs round the section: deck in the left half, bottom in the right.
  const deck = x.createLinearGradient(0, 1024, 0, 0);
  deck.addColorStop(0, '#ff5a2a');
  deck.addColorStop(0.35, '#ffb347');
  deck.addColorStop(0.62, '#fff4dc');
  deck.addColorStop(1, '#fff9ee');
  x.fillStyle = deck;
  x.fillRect(0, 0, 128, 1024);
  const bottom = x.createLinearGradient(0, 1024, 0, 0);
  bottom.addColorStop(0, '#0b4f6c');
  bottom.addColorStop(0.5, '#14a3b8');
  bottom.addColorStop(1, '#e9fbff');
  x.fillStyle = bottom;
  x.fillRect(128, 0, 128, 1024);
  // Rails: a teal band where deck turns into bottom.
  x.fillStyle = '#0e8fa3';
  for (const u of [0, 116, 128, 244]) x.fillRect(u, 0, 12, 1024);
  // Pinstripes inside the rails.
  x.fillStyle = '#1b1b2a';
  for (const u of [16, 108]) x.fillRect(u, 60, 3, 900);
  // The stringer: a thin strip of wood down the middle of deck and bottom.
  for (const u of [62, 190]) {
    x.fillStyle = '#9a6a3a';
    x.fillRect(u, 0, 4, 1024);
    x.fillStyle = '#c99a5e';
    x.fillRect(u + 1, 0, 1, 1024);
  }
  // A claw mark logo on the deck, under where he stands.
  x.strokeStyle = '#ff129c';
  x.lineWidth = 7;
  x.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    x.beginPath();
    x.moveTo(40 + i * 18, 560);
    x.quadraticCurveTo(54 + i * 18, 600, 46 + i * 18, 650);
    x.stroke();
  }
  // The grip pad: black, grooved, with a kicked-up tail block.
  x.fillStyle = '#16181f';
  x.fillRect(12, 900, 104, 110);
  x.fillStyle = '#2a2e3a';
  for (let v = 906; v < 1006; v += 9) x.fillRect(14, v, 100, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createSurfboard() {
  const { hull, trim } = once('surfboard', () => {
    const N = 64, M = 20, { tail, nose, thick } = SURFBOARD;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N, z = tail + (nose - tail) * s, w = surfHalfWidth(z), y0 = surfRocker(z);
      // Thickest under his feet, thin at both ends; a domed deck and a near-flat bottom with soft rails.
      const th = thick * Math.sin(Math.PI * Math.min(1, Math.max(0, s))) ** 0.6;
      for (let j = 0; j <= M; j++) {
        const a = (j / M) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const up = sa >= 0;
        const x = w * Math.sign(ca) * Math.abs(ca) ** (up ? 0.8 : 0.55);
        const y = up ? th * sa ** 0.9 : -th * 0.3 * (-sa) ** 1.4;
        pos.push(x, y0 + y, z);
        // Deck in the left half of the texture, bottom in the right; the middle of each is the stringer.
        uv.push((up ? 0.25 : 0.75) - ca * 0.24, s);
      }
    }
    const W = M + 1;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const a = i * W + j;
        idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
      }
    const hull = surface(pos, idx);
    hull.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

    // Three fins under the tail, the middle one biggest, the side ones toed in; and the leash, tail to back foot.
    const k = new Kit();
    const finShape = (h, l) => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.lineTo(l, 0);
      sh.quadraticCurveTo(l * 0.55, -h * 0.35, -l * 0.25, -h);
      sh.quadraticCurveTo(0.02, -h * 0.4, 0, 0);
      return new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
    };
    const FIN = { c: '#0b3d52', m: 0.1, r: 0.25 };
    const fy = (z) => surfRocker(z) - thick * 0.3 * Math.sin(Math.PI * ((z - tail) / (nose - tail))) ** 0.6 * 0.3;
    k.add(0, finShape(0.15, 0.13), FIN, [-0.006, fy(-1.1) + 0.01, -1.2], [0, -H, 0]);
    k.pair('', finShape(0.12, 0.11), FIN, [0.16, fy(-0.95) + 0.01, -1.04], [0, -H - 0.08, 0.12]);
    // The leash plug, and a coiled cord out to his back ankle.
    k.add(0, new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), { c: '#111', r: 0.6 }, [0, fy(-1.22) + thick * 0.6, -1.22]);
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, a = t * Math.PI * 14;
      pts.push(V(0.04 + t * 0.12 + Math.cos(a) * 0.011, 0.02 + surfRocker(-1.22 + t * 0.78) + Math.sin(t * Math.PI) * 0.035 + Math.sin(a) * 0.011 + SURFBOARD.thick * Math.min(1, t * 4), -1.22 + t * 0.78));
    }
    k.add(0, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.008, 5), { c: '#ffb703', r: 0.5 });
    return { hull, trim: k.build() };
  });
  const { g } = prop(trim, { hot: 1, core: 1, frost: 0.1 });
  const top = new THREE.Mesh(hull, once('surfMat', () => new THREE.MeshPhysicalMaterial({ map: surfTexture(), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.2 })));
  top.castShadow = top.receiveShadow = true;
  g.add(top);
  g.userData.feet = { front: V(0, 0.07, 0.42), back: V(0, 0.07, -0.42) };
  return g;
}

/** Grip, trigger guard and fore grip shared by both guns, sized for a paw. */
const handles = (k, fore) => {
  k.add(0, box(0.1, 0.26, 0.13), DARK, [0, -0.1, -0.02], [0.28, 0, 0]);
  for (let i = 0; i < 3; i++) k.add(0, box(0.108, 0.02, 0.138), STEEL, [0, -0.06 - i * 0.055, -0.008 - i * 0.016], [0.28, 0, 0]);
  k.add(0, new THREE.TorusGeometry(0.075, 0.013, 5, 10, Math.PI), STEEL, [0, -0.005, 0.12], [0, H, Math.PI]);
  k.add(0, cyl(0.05, 0.058, 0.22, 8), DARK, [0, fore[1] - 0.03, fore[2]]);
  for (let i = 0; i < 3; i++) k.add(0, cyl(0.062, 0.062, 0.022, 8), STEEL, [0, fore[1] - 0.09 + i * 0.05, fore[2]]);
};

function megaGeometry() {
  const k = new Kit(), AMBER = { c: '#ff3a04', e: 1 }, PINK = { c: MAGENTA, e: -1 };
  const FORE = [0, -0.06, 0.66];
  handles(k, FORE);
  // Receiver.
  k.add(0, box(0.17, 0.17, 0.56), STEEL, [0, 0.1, 0.14]);
  k.add(0, box(0.12, 0.05, 0.6), DARK, [0, 0.205, 0.14]);
  k.add(0, box(0.2, 0.09, 0.3), DARK, [0, 0.07, 0.26]);
  k.pair('', box(0.012, 0.028, 0.34), AMBER, [0.088, 0.155, 0.12]);
  for (let i = 0; i < 4; i++) k.pair('', box(0.014, 0.05, 0.022), PINK, [0.103, 0.075, 0.18 + i * 0.05], [0.5, 0, 0]);
  k.add(0, box(0.05, 0.07, 0.07), STEEL, [0, 0.25, -0.1]);
  k.add(0, box(0.028, 0.02, 0.2), AMBER, [0, 0.232, 0.2]);
  // Chunky stock.
  k.add(0, box(0.11, 0.11, 0.2), DARK, [0, 0.085, -0.22], [-0.12, 0, 0]);
  k.add(0, box(0.13, 0.22, 0.17), STEEL, [0, 0.045, -0.35], [-0.12, 0, 0]);
  k.add(0, box(0.14, 0.25, 0.04), { c: '#0c0d11', r: 0.75 }, [0, 0.033, -0.445], [-0.12, 0, 0]);
  k.pair('', box(0.01, 0.1, 0.03), PINK, [0.068, 0.05, -0.35], [0.4, 0, 0]);
  // Five barrels in a ring, which whirl; a hot core glows between them. A cage and a great flared muzzle hold them.
  const B = 0.13, six = new Kit();
  six.add(0, cyl(0.045, 0.045, 0.66, 12), AMBER, [0, 0, 0.33], [H, 0, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, x = Math.cos(a) * 0.092, y = Math.sin(a) * 0.092;
    six.add(0, cyl(0.036, 0.036, 0.76, 10), i % 2 ? STEEL : DARK, [x, y, 0.38], [H, 0, 0]);
    six.add(0, cyl(0.045, 0.045, 0.07, 10), STEEL, [x, y, 0.74], [H, 0, 0]).add(0, cyl(0.024, 0.024, 0.012, 8), PINK, [x, y, 0.777], [H, 0, 0]);
    for (let j = 0; j < 4; j++) six.add(0, cyl(0.042, 0.042, 0.018, 10), AMBER, [x, y, 0.14 + j * 0.13], [H, 0, 0]);
  }
  for (const z of [0.06, 0.34, 0.64]) six.add(0, cyl(0.145, 0.145, 0.035, 20), DARK, [0, 0, z], [H, 0, 0]).add(0, ring(0.145, 0.012, 24, 6), STEEL, [0, 0, z]);
  k.add(0, cyl(0.16, 0.13, 0.16, 18), STEEL, [0, B, 0.42], [H, 0, 0]).add(0, ring(0.165, 0.02, 26, 6), AMBER, [0, B, 0.5]);
  for (const a of [0.78, 2.36, 3.93, 5.5]) k.add(0, box(0.032, 0.05, 0.62), a > 3 ? DARK : STEEL, [Math.cos(a) * 0.185, B + Math.sin(a) * 0.185, 0.78], [0, 0, a - H]);
  k.add(0, ring(0.19, 0.026, 28, 8), STEEL, [0, B, 0.76]).add(0, ring(0.196, 0.034, 28, 8), DARK, [0, B, 1.1]).add(0, ring(0.2, 0.014, 28, 6), AMBER, [0, B, 1.14]);
  k.add(0, box(0.12, 0.06, 0.4), DARK, [0, -0.075, 0.66]);
  // Power coils on its back, a scope, and a fat cable from the drum to the breech.
  for (let i = 0; i < 4; i++) k.add(0, ring(0.075, 0.02, 18, 6), i % 2 ? PINK : AMBER, [0, 0.29, 0.02 + i * 0.075]);
  k.add(0, cyl(0.055, 0.055, 0.36, 12), DARK, [0, 0.29, 0.13], [H, 0, 0]);
  k.pair('', new THREE.TorusGeometry(0.12, 0.022, 6, 14, Math.PI), DARK, [0.1, 0, 0.12], [0, H, 0]);
  k.pair('', box(0.02, 0.13, 0.32), STEEL, [0.112, 0.12, 0.1]);
  // Drum magazine: turns about the barrel axis, cells showing at its rim and face.
  const d = new Kit();
  d.add(0, cyl(0.2, 0.2, 0.17, 20), STEEL, [0, 0, 0], [H, 0, 0]);
  for (const z of [-0.09, 0.09]) {
    d.add(0, cyl(0.215, 0.215, 0.025, 20), DARK, [0, 0, z], [H, 0, 0]);
    d.add(0, cyl(0.055, 0.07, 0.05, 8), STEEL, [0, 0, z * 1.15], [z > 0 ? H : -H, 0, 0]);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    d.add(0, cyl(0.034, 0.034, 0.222, 8), i % 2 ? PINK : AMBER, [Math.cos(a) * 0.138, Math.sin(a) * 0.138, 0], [H, 0, 0]);
    d.add(0, box(0.05, 0.045, 0.11), i % 2 ? AMBER : DARK, [Math.cos(a + 0.39) * 0.19, Math.sin(a + 0.39) * 0.19, 0], [0, 0, a + 0.39]);
  }
  return { body: k.build(), spin: d.build(), at: [0, -0.15, 0.36], barrels: six.build(), from: [0, B, 0.38], muzzle: [0, B, 1.2], fore: FORE };
}

function freezeGeometry() {
  const k = new Kit(), ICE = { c: '#12b6ff', e: 1 }, WHITE = { c: '#8fe6ff', e: -1 };
  const FROST = { c: '#cfe4ee', m: 0.35, r: 0.5 }, GEM = { c: '#3cc4ff', m: 0, r: 0.08, e: 0.12 };
  const FORE = [0, -0.07, 0.48], B = 0.1;
  handles(k, FORE);
  k.add(0, box(0.16, 0.16, 0.44), STEEL, [0, B, 0.1]);
  k.add(0, box(0.11, 0.1, 0.3), DARK, [0, 0.07, -0.2]);
  k.add(0, box(0.13, 0.2, 0.06), DARK, [0, 0.06, -0.36]);
  k.pair('', box(0.012, 0.03, 0.3), ICE, [0.083, 0.09, 0.08]);
  // Frosted tanks in a cradle, gauge glowing between them.
  for (const x of [-1, 1]) {
    k.add(0, new THREE.CapsuleGeometry(0.085, 0.3, 4, 12), FROST, [0.1 * x, 0.255, 0.03], [H, 0, 0]);
    for (const z of [-0.1, 0.15]) k.add(0, ring(0.088, 0.013, 14, 5), DARK, [0.1 * x, 0.255, z]);
    k.add(0, cyl(0.09, 0.09, 0.05, 12), ICE, [0.1 * x, 0.255, 0.025], [H, 0, 0]);
    k.add(0, tube([[0.1 * x, 0.255, 0.26], [0.13 * x, 0.25, 0.34], [0.12 * x, 0.16, 0.39], [0.06 * x, 0.12, 0.42]], [0.022, 0.022], { n: 6, seg: 8 }), STEEL);
  }
  k.add(0, box(0.05, 0.05, 0.26), DARK, [0, 0.21, 0.04]);
  // Glowing core wrapped in a cooling coil.
  k.add(0, cyl(0.05, 0.05, 0.42, 12), ICE, [0, B, 0.5], [H, 0, 0]);
  const turns = 5;
  k.add(0, tube(Array.from({ length: turns * 6 + 1 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2) * 0.083, B + Math.sin((i / 6) * Math.PI * 2) * 0.083, 0.34 + (i / (turns * 6)) * 0.3]), [0.017, 0.017], { n: 5, seg: 70 }), FROST);
  k.add(0, box(0.09, 0.04, 0.34), DARK, [0, 0.002, 0.48]);
  // Wide emitter.
  k.add(0, cyl(0.075, 0.1, 0.07, 12), STEEL, [0, B, 0.68], [-H, 0, 0]);
  const bell = new THREE.LatheGeometry([[0.07, 0], [0.1, 0.06], [0.165, 0.17], [0.175, 0.2], [0.155, 0.2], [0.085, 0.06], [0.0, 0.05]].map(([r, y]) => new THREE.Vector2(r, y)), 18);
  k.add(0, bell, STEEL, [0, B, 0.69], [H, 0, 0]);
  k.add(0, ring(0.163, 0.013, 22, 5), ICE, [0, B, 0.89]);
  k.add(0, orb(0.066, 12), WHITE, [0, B, 0.79]);
  // The crystal crown turns round the emitter.
  const d = new Kit();
  d.add(0, ring(0.135, 0.018, 16, 5), DARK, [0, 0, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), big = i % 2 === 0;
    d.add(0, crystal(big ? 0.042 : 0.03, big ? 0.3 : 0.2, [c * 0.5, s * 0.5, 1]), GEM, [c * 0.135, s * 0.135, -0.01]);
    d.add(0, crystal(0.022, 0.12, [Math.cos(a + 0.4) * 1.1, Math.sin(a + 0.4) * 1.1, 0.5]), GEM, [Math.cos(a + 0.4) * 0.13, Math.sin(a + 0.4) * 0.13, -0.01]);
  }
  // Rime growing on the body.
  for (const [x, y, z, r, L, dx] of [[0.06, 0.33, 0.12, 0.022, 0.11, 0.5], [-0.03, 0.31, 0.17, 0.028, 0.14, -0.2], [-0.12, 0.32, 0.1, 0.02, 0.09, -0.8], [0.0, 0.17, 0.6, 0.02, 0.1, 0.2]])
    k.add(0, crystal(r, L, [dx, 1, 0.3]), GEM, [x, y, z]);
  return { body: k.build(), spin: d.build(), at: [0, B, 0.72], muzzle: [0, B, 0.92], fore: FORE };
}

/** The icicle gun: a frozen gatling. Six spikes in a turning crown, fed from a block of old glacier ice on top. */
function icicleGeometry() {
  const k = new Kit(), ICE = { c: '#2fd8ff', e: 1 }, GEM = { c: '#9cecff', m: 0, r: 0.06, e: 0.2 }, TEAL = { c: '#8fd3e2', m: 0.45, r: 0.3 };
  const FORE = [0, -0.07, 0.5], B = 0.1;
  handles(k, FORE);
  k.add(0, box(0.18, 0.18, 0.5), TEAL, [0, B, 0.12]);
  k.add(0, box(0.12, 0.05, 0.54), DARK, [0, 0.2, 0.12]);
  k.add(0, box(0.12, 0.12, 0.2), DARK, [0, 0.085, -0.22], [-0.12, 0, 0]);
  k.add(0, box(0.13, 0.22, 0.12), TEAL, [0, 0.05, -0.36], [-0.12, 0, 0]);
  k.pair('', box(0.012, 0.035, 0.32), ICE, [0.093, 0.13, 0.12]);
  for (const z of [-0.02, 0.1, 0.22]) k.pair('', cyl(0.018, 0.018, 0.02, 6), STEEL, [0.094, 0.05, z], [0, 0, H]);
  // The magazine: a block of ice in a steel claw, with the next few spikes showing through.
  k.add(0, new THREE.IcosahedronGeometry(0.19, 0), GEM, [0, 0.37, 0.06], [0.4, 0.3, 0.2], [1.05, 1, 1.45]);
  k.add(0, orb(0.085, 10), ICE, [0, 0.35, 0.06], [0, 0, 0], [1, 0.8, 1.6]);
  for (const [a, L] of [[-0.75, 0.2], [0.75, 0.2], [0, 0.26]]) for (const z of [-0.16, 0.28]) k.add(0, thorn(0.028, L, [Math.sin(a) * 0.9, 1, z > 0 ? -0.35 : 0.35], 4), STEEL, [Math.sin(a) * 0.14, 0.2, z]);
  for (const [x, z, L, d] of [[0.06, 0.02, 0.16, 0.5], [-0.07, 0.1, 0.2, -0.4], [0, -0.06, 0.13, 0.1]]) k.add(0, crystal(0.032, L, [d, 1, -0.3]), GEM, [x, 0.47, z]);
  // Barrel shroud and foregrip.
  k.add(0, cyl(0.115, 0.13, 0.1, 10), STEEL, [0, B, 0.42], [H, 0, 0]);
  k.add(0, box(0.1, 0.05, 0.36), DARK, [0, 0.0, 0.5]);
  for (const x of [-1, 1]) k.add(0, tube([[0.07 * x, 0.3, 0.2], [0.15 * x, 0.28, 0.32], [0.13 * x, 0.16, 0.4], [0.09 * x, B, 0.44]], [0.02, 0.02], { n: 6, seg: 8 }), DARK);
  // Icicles hanging off it.
  for (const [x, z, L] of [[0.05, 0.36, 0.1], [-0.04, 0.46, 0.14], [0.02, 0.56, 0.09], [0.07, 0.2, 0.08], [-0.07, 0.1, 0.11]]) k.add(0, crystal(0.016, L, [0, -1, 0]), GEM, [x, -0.02, z]);
  const d = new Kit();
  d.add(0, cyl(0.03, 0.03, 0.4, 8), ICE, [0, 0, 0.2], [H, 0, 0]);
  for (const z of [0.04, 0.34]) d.add(0, cyl(0.12, 0.12, 0.035, 12), z > 0.1 ? STEEL : DARK, [0, 0, z], [H, 0, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a) * 0.078, s = Math.sin(a) * 0.078;
    d.add(0, cyl(0.03, 0.03, 0.36, 7), TEAL, [c, s, 0.18], [H, 0, 0]);
    d.add(0, crystal(0.036, i % 2 ? 0.36 : 0.5, [c * 0.9, s * 0.9, 1]), GEM, [c, s, 0.34]);
  }
  return { body: k.build(), spin: d.build(), at: [0, B, 0.44], muzzle: [0, B, 1.25], fore: FORE };
}

/**
 * 'mega' (laser tommy gun), 'freeze' (ice ray) or 'icicle' (spikes). Barrel along +Z, origin at the rear grip.
 * userData: grips {R, L}, muzzle, spin (turn it about Z), uniforms {uHot, uCore} for the glow.
 */
const GUNS = {
  mega: [megaGeometry, { hot: 2.6, core: 2, frost: 0.1 }],
  freeze: [freezeGeometry, { hot: 1.5, core: 2.4, frost: 0.9 }],
  icicle: [icicleGeometry, { hot: 1.5, core: 1.5, frost: 1 }],
};
const SIZE = { icicle: 1.75, mega: 1.38 };
export function createGun(kind) {
  const [make, lamps] = GUNS[kind];
  const geo = once(`gun-${kind}`, make);
  const { g, add } = prop(geo.body, lamps);
  const spin = new THREE.Object3D();
  spin.position.set(...geo.at);
  spin.userData.keep = true;
  add(geo.spin, spin);
  g.add(spin);
  if (geo.barrels) {
    const barrels = (g.userData.barrels = new THREE.Object3D());
    barrels.position.set(...geo.from);
    barrels.userData.keep = true;
    add(geo.barrels, barrels);
    g.add(barrels);
  }
  Object.assign(g.userData, { spin, muzzle: V(...geo.muzzle), grips: { R: V(0, -0.08, -0.01), L: V(...geo.fore) } });
  // Some are big brutes of things. Grip and muzzle grow with it, as the bear reads them from here.
  const big = SIZE[kind] ?? 1;
  if (big !== 1) {
    g.scale.setScalar(big);
    for (const v of [g.userData.muzzle, g.userData.grips.R, g.userData.grips.L]) v.multiplyScalar(big);
  }
  return g;
}
