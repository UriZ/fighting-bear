// Snowy pines. One bough is grown needle by needle; up close it is drawn just like that, every needle a sliver of
// its own with snow lying along the twigs. Further off the same bough, painted on a bent card, stands in for it, and
// far away a whole tree is a few rings of those. So a tree looks the same from any distance, only cheaper.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../sim/math.js';
import { boughReach } from '../sim/forestbeasts.js';
import { NOISE } from './environment.js';
import { shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** How far whole boughs and rings reach (m), and how many boughs get real needles. */
export const LOD = { boughs: COARSE ? 24 : 38, needles: COARSE ? 9 : 14, count: COARSE ? 40 : 130 };
const MOST = COARSE ? 3200 : 9000;

/** How a bough hangs: out, and then down under its snow. */
const sag = (z) => 0.1 * z - 0.34 * z * z;

/** Everything on one bough a metre long, lying along +z: `twigs`, `needles` and `snow`. */
export function growBough(seed = 5) {
  const rng = createRng(seed), twigs = [], sprigs = [], needles = [], snow = [];
  const stem = [];
  for (let i = 0; i <= 8; i++) stem.push(V(Math.sin(i * 1.7) * 0.008, sag(i / 8), i / 8));
  for (let i = 0; i < 8; i++) twigs.push({ a: stem[i], b: stem[i + 1], r: 0.016 * (1 - i / 9) });
  for (let z = 0.13, k = 0; z < 0.97; z += 0.052, k++)
    for (const s of [-1, 1]) {
      const at = z + (s > 0 ? 0.02 : 0), len = (0.4 * Math.max(0, 1 - at) ** 0.75 * Math.min(1, 0.35 + at * 2.4) + 0.05) * (0.85 + rng() * 0.3);
      const a = 0.95 + rng() * 0.2, base = V(0, sag(at), at), dir = V(s * Math.sin(a), -0.1 - rng() * 0.12, Math.cos(a)).normalize();
      const mid = base.clone().addScaledVector(dir, len * 0.55), tip = mid.clone().addScaledVector(V(dir.x * 0.85, dir.y - 0.22, dir.z + 0.25).normalize(), len * 0.45);
      twigs.push({ a: base, b: mid, r: 0.006 }, { a: mid, b: tip, r: 0.004 });
      // Smaller sprigs fork off it, both ways, all in one flat spray.
      for (const [k0, side] of len > 0.1 ? [[0.3, 1], [0.42, -1], [0.62, 1], [0.74, -1], [0.88, 1]] : []) {
        const from = k0 < 0.55 ? base.clone().lerp(mid, k0 / 0.55) : mid.clone().lerp(tip, (k0 - 0.55) / 0.45), w = side * (0.6 + rng() * 0.25), c = Math.cos(w), q = Math.sin(w);
        sprigs.push({ a: from, b: from.clone().addScaledVector(V(dir.x * c + dir.z * q, dir.y - 0.12, dir.z * c - dir.x * q), len * (0.36 - k0 * 0.16)), r: 0.0025 });
      }
      // Snow lies along the twigs in small lumps that run together, thinner towards the tips, with gaps where it has slid off.
      if (rng() < 0.74)
        for (let q = 0.12; q < 0.8; q += 0.028 / len) {
          const at_ = q < 0.55 ? base.clone().lerp(mid, q / 0.55) : mid.clone().lerp(tip, (q - 0.55) / 0.45), r = (0.019 + rng() * 0.017) * (1.15 - q * 0.6);
          snow.push({ p: at_.add(V((rng() - 0.5) * 0.014, 0.017 + r * 0.25, (rng() - 0.5) * 0.02)), r: V(r * 1.15, r * (0.62 + rng() * 0.3), r) });
        }
    }
  for (let z = 0.1; z < 0.9; z += 0.03) {
    const r = 0.027 + rng() * 0.014;
    if (rng() < 0.85) snow.push({ p: V((rng() - 0.5) * 0.015, sag(z) + 0.02, z), r: V(r, r * 0.8, r * 1.2) });
  }
  // Needles all round each twig, leaning towards its tip.
  twigs.push(...sprigs);
  for (const { a, b } of twigs) {
    const along = b.clone().sub(a), len = along.length();
    along.normalize();
    const side = V(along.z, 0, -along.x).normalize(), up = along.clone().cross(side).normalize();
    if (up.y < 0) up.negate();
    for (let d = 0; d < len; d += 0.0125)
      for (let i = 0; i < 3; i++) {
        const w = -0.7 + rng() * (Math.PI + 1.4), out = side.clone().multiplyScalar(Math.cos(w)).addScaledVector(up, Math.sin(w));
        const p = a.clone().addScaledVector(along, d + rng() * 0.01);
        needles.push({ a: p, b: p.clone().addScaledVector(out, 0.017 + rng() * 0.008).addScaledVector(along, 0.021 + rng() * 0.009), out, tone: rng() });
      }
  }
  return { twigs, needles, snow };
}

/** Kinds of surface, in `aKind`: needle, wood, snow. */
function boughGeometry({ twigs, needles, snow }) {
  const pos = [], nor = [], kind = [], tone = [];
  const put = (p, n, k, t) => {
    pos.push(p.x, p.y, p.z);
    nor.push(n.x, n.y, n.z);
    kind.push(k);
    tone.push(t);
  };
  for (const { a, b, out, tone: t } of needles) {
    const across = b.clone().sub(a).cross(out).normalize().multiplyScalar(0.0021), n = out.clone().add(V(0, 0.7, 0)).normalize();
    put(a.clone().add(across), n, 0, t * 0.6);
    put(a.clone().sub(across), n, 0, t * 0.6);
    put(b, n, 0, 0.4 + t * 0.6);
  }
  for (const { a, b, r } of twigs) {
    const g = new THREE.CylinderGeometry(r * 0.7, r, a.distanceTo(b), r > 0.003 ? 4 : 3, 1, true).toNonIndexed();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())).translate(...a.clone().lerp(b, 0.5).toArray());
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) put(V().fromBufferAttribute(p, i), V().fromBufferAttribute(n, i), 1, 0.5);
  }
  const lump = new THREE.SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI * 0.6).toNonIndexed(), p = lump.attributes.position, n = lump.attributes.normal;
  for (const { p: at, r } of snow)
    for (let i = 0; i < p.count; i++) put(V().fromBufferAttribute(p, i).multiply(r).add(at), V().fromBufferAttribute(n, i).add(V(0, 0.5, 0)).normalize(), 2, 0.5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 1));
  return g;
}

/** The same bough seen from above, painted. x from -0.5 to 0.5 across, z from 0 to 1.06 along. */
function paintBough({ twigs, needles, snow }) {
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), X = (p) => (p.x + 0.5) * N, Y = (p) => N - (p.z / 1.06) * N;
  const line = (a, b, w, col) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(X(a), Y(a));
    g.lineTo(X(b), Y(b));
    g.stroke();
  };
  g.lineCap = 'round';
  for (const t of twigs) line(t.a, t.b, Math.max(1.3, t.r * 2.2 * N), 'rgb(92,70,54)');
  for (const o of [...needles].sort((p, q) => p.a.y - q.a.y)) {
    const k = o.tone;
    line(o.a, o.b, 2.1, `rgb(${Math.round(30 + k * 44)},${Math.round(54 + k * 50)},${Math.round(44 + k * 20)})`);
  }
  // First all the shaded undersides, then all the tops, so that the lumps run together.
  for (const [dy, k, tone] of [[2.5, 1.12, [196, 210, 230]], [0, 1, [236, 242, 250]], [-1.5, 0.6, [254, 255, 255]]])
    for (const { p, r } of snow) {
      const o = Math.sin(p.x * 91 + p.z * 57) * 5;
      g.fillStyle = `rgb(${tone.map((v) => Math.min(255, Math.round(v + o))).join(',')})`;
      g.beginPath();
      g.ellipse(X(p) - (dy < 0 ? 1 : 0), Y(p) + dy, r.x * N * k, r.z * N * k * 0.95, 0, 0, 7);
      g.fill();
    }
  const t = new THREE.CanvasTexture(c);
  t.premultiplyAlpha = true;
  t.anisotropy = 4;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** The card it is painted on: a ridge along the stem, sagging as the bough does. */
function cardGeometry(rows = 4) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const z = (i / rows) * 1.06;
    for (const x of [-0.5, 0, 0.5]) {
      pos.push(x, sag(z) - Math.abs(x) * 0.42, z);
      uv.push(x + 0.5, i / rows);
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j;
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Where the boughs sit on a tree `h` metres high: `{ y, turn, pitch, len }`, from the lowest up. */
export function boughsOf(h, seed) {
  const rng = createRng(Math.floor(seed * 1e6) + 3), out = [], tiers = Math.max(5, Math.round(4 + h * 0.95)), low = h < 3 ? 0.06 : 0.13 + rng() * 0.05;
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1), n = Math.round(7 - k * 3), len = boughReach(h, k * h) + 0.16 + h * 0.012, spin = rng() * 6.28;
    for (let j = 0; j < n; j++)
      out.push({ y: h * (low + (0.965 - low) * k) + (rng() - 0.5) * 0.25 * (1 - k), turn: spin + ((j + (rng() - 0.5) * 0.55) / n) * 6.283, pitch: 0.34 - 0.72 * k + (rng() - 0.5) * 0.18, len: len * (0.82 + rng() * 0.32) });
  }
  // And one straight up, the leader at the very top.
  out.push({ y: h * 0.95, turn: rng() * 6, pitch: -1.5, len: 0.35 + h * 0.03 });
  return out;
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _p = V(), _s = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), UP = V(0, 1, 0);

/** Between the camera and the cub, trees thin out so that he is never hidden: `uSee` is where he is. */
export const seeing = { uSee: { value: V(0, -999, 0) } };
const SEE = `uniform vec3 uSee;
  void seeThrough(vec3 at) {
    vec3 line = uSee - cameraPosition; float len = length(line), k = dot(at - cameraPosition, line) / (len * len);
    float off = length(at - cameraPosition - line * clamp(k, 0.0, 1.0));
    float clear = (1.0 - smoothstep(0.9, 2.1, off)) * (1.0 - smoothstep(0.8, 0.95, k));
    if (clear > 0.0 && fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(0.0671, 0.00584)))) < clear * 0.97) discard;
  }`;
const FOLIAGE = {
  common: `varying vec3 vWp; varying float vReach; uniform float uTime; uniform vec3 uSunDir, uSunCol;`,
  sway: `#include <begin_vertex>
    vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float reach = SWAY_AT;
    transformed.y += (sin(uTime * 1.5 + root.x * 0.5 + root.z * 0.35 + root.y * 0.8) + 0.4 * sin(uTime * 3.7 + root.x * 1.9)) * 0.02 * reach * reach;
    vReach = reach;
    vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`,
  // The low sun comes through the needles, and the hollow of the tree near the trunk is dark.
  light: `
    float hollow = mix(0.42, 1.0, smoothstep(0.0, 0.55, vReach));
    outgoingLight *= hollow;
    vec3 eye = normalize(vWp - cameraPosition);
    outgoingLight += diffuseColor.rgb * uSunCol * pow(clamp(dot(eye, uSunDir), 0.0, 1.0), 3.0) * 0.8 * hollow;
    #include <opaque_fragment>`,
};
function foliage(sun, { card = false, far = false, map = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, ...(card ? { map, alphaTest: 0.38 } : {}) });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, sun, seeing);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${FOLIAGE.common.replace('uniform vec3 uSunDir, uSunCol;', '')} ${card ? '' : 'attribute float aKind, aTone; varying float vKind, vTone;'} ${far ? 'attribute float aReach; attribute float aWood; varying float vWood;' : ''}`)
      .replace('#include <begin_vertex>', FOLIAGE.sway.replace('SWAY_AT', far ? 'aReach' : 'position.z') + (card ? '' : '\nvKind = aKind; vTone = aTone;') + (far ? '\nvWood = aWood;' : ''));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FOLIAGE.common} ${card ? '' : NOISE} ${SEE} ${card ? '' : 'varying float vKind, vTone;'} ${far ? 'varying float vWood;' : ''}`)
      .replace('#include <opaque_fragment>', FOLIAGE.light);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'void main() {\nseeThrough(vWp);');
    if (card)
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
        vec4 leaf = texture2D(map, vMapUv);
        // Thin things vanish as they shrink; hold on to them.
        vec2 dx = dFdx(vMapUv) * 512.0, dy = dFdy(vMapUv) * 512.0;
        float lod = 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1.0));
        diffuseColor.a = leaf.a * (1.0 + lod * 0.32);
        diffuseColor.rgb = pow(max(leaf.rgb / max(leaf.a, 0.04), 0.0), vec3(2.2));
        ${far ? 'if (vWood > 0.5) { diffuseColor = vec4(0.09, 0.06, 0.045, 1.0); }' : ''}`);
    else
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
        vec3 green = mix(vec3(0.014, 0.038, 0.027), vec3(0.07, 0.14, 0.055), vTone);
        diffuseColor.rgb = vKind < 0.5 ? green : vKind < 1.5 ? vec3(0.107, 0.062, 0.037) : vec3(0.8, 0.86, 0.94) * (0.72 + 0.4 * noise(vWp.xz * 21.0 + vWp.y * 13.0)) + step(0.985, hash(floor(vWp.xz * 90.0) + floor(vWp.y * 90.0))) * 0.5;`);
  };
  m.customProgramCacheKey = () => `pine${card}${far}`;
  return m;
}

/** Bark: long plates split by dark cracks, redder higher up, with snow blown against one side. */
export function barkMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, seeing);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vWn; varying vec3 vWp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 inst = modelMatrix;
        #ifdef USE_INSTANCING
          inst = modelMatrix * instanceMatrix;
        #endif
        vec3 sc = vec3(length(inst[0].xyz), length(inst[1].xyz), length(inst[2].xyz));
        vAt = position * sc + vec3(0.0, inst[3].x * 3.7 + inst[3].z, 0.0); vWn = normalize(mat3(inst) * (normal / (sc * sc))); vWp = (inst * vec4(position, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying vec3 vWn; varying vec3 vWp; ${SEE} ${NOISE}
        float plates(vec2 p) {
          vec2 q = p * vec2(7.0, 1.7) + (vec2(noise(p * vec2(3.0, 1.3)), noise(p * vec2(4.0, 1.9) + 9.0)) - 0.5) * 1.6;
          vec2 i = floor(q), f = fract(q); float d1 = 9.0, d2 = 9.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y)); vec2 o = g + vec2(hash(i + g + 3.0), hash(i + g + 31.0)) - f; float d = dot(o, o);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
          }
          return sqrt(d2) - sqrt(d1);
        }`)
      .replace('void main() {', 'void main() {\nseeThrough(vWp);')
      .replace('#include <color_fragment>', `
        float around = atan(vAt.x, vAt.z) * 0.5; vec2 bp = vec2(around * 1.6, vAt.y);
        float grain = noise(bp * vec2(46.0, 9.0)), fine = plates(bp * vec2(2.3, 2.7) + 7.0);
        // Broken scales: ragged plates, with smaller flakes on each.
        float plate = plates(bp) + (grain - 0.5) * 0.16, ridge = smoothstep(-0.04, 0.3, plate) * (0.62 + 0.38 * smoothstep(0.0, 0.2, fine));
        diffuseColor.rgb = mix(vec3(0.045, 0.029, 0.022), mix(vec3(0.15, 0.092, 0.062), vec3(0.27, 0.18, 0.125), grain), ridge) * (0.7 + 0.6 * noise(bp * 3.0));
        float rime = smoothstep(0.5, 0.95, vWn.x * 0.75 + vWn.z * 0.35 + (noise(bp * vec2(9.0, 5.0)) - 0.5) * 0.9) * (0.35 + 0.65 * ridge);
        rime = max(rime, smoothstep(0.55, 0.8, vWn.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.78, 0.84), rime * 0.8);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (length(vViewPosition) < 30.0) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hx = dFdx(ridge), hy = dFdy(ridge);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * 0.03); }`);
  };
  m.customProgramCacheKey = () => 'bark';
  return m;
}

/** A whole tree a metre high and, at its widest, `1` across from trunk to tip: rings of painted boughs. */
function farGeometry() {
  // Each ring hangs steeper than the real thing does, so that from the side you see boughs and not their edges.
  const rng = createRng(8), list = [], rings = 11;
  for (let i = 0; i < rings; i++) {
    const k = i / (rings - 1), n = k > 0.75 ? 4 : 6, len = (1 - k) ** 0.82 * 0.95 + 0.1;
    for (let j = 0; j < n; j++) {
      const g = cardGeometry(1), p = g.attributes.position, reach = new Float32Array(p.count);
      const turn = ((j + (i % 2) * 0.5 + (rng() - 0.5) * 0.35) / n) * 6.283, c = Math.cos(turn), s = Math.sin(turn), l = len * (0.85 + rng() * 0.3);
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v) * l * 1.35, z = p.getZ(v) * l;
        reach[v] = p.getZ(v);
        p.setXYZ(v, x * c + z * s, 0.2 + k * 0.8 + p.getY(v) * l * 0.2 - z * (0.15 - k * 0.02), z * c - x * s);
      }
      g.computeVertexNormals();
      g.setAttribute('aReach', new THREE.BufferAttribute(reach, 1));
      g.setAttribute('aWood', new THREE.BufferAttribute(new Float32Array(p.count), 1));
      list.push(g);
    }
  }
  const t = new THREE.CylinderGeometry(0.012, 0.08, 1.02, 5, 1, true).translate(0, 0.49, 0);
  t.setAttribute('aReach', new THREE.BufferAttribute(new Float32Array(t.attributes.position.count).fill(0.5), 1));
  t.setAttribute('aWood', new THREE.BufferAttribute(new Float32Array(t.attributes.position.count).fill(1), 1));
  return mergeGeometries([...list, t]);
}

/** Every tree in the wood. `trees` are `{ x, y, z, h, r, seed, id? }`; those with an `id` can shake, fall and come back. */
export class Pines {
  constructor(trees, sun) {
    const root = (this.group = new THREE.Group()), bough = growBough(), map = paintBough(bough);
    this.trees = trees.map((t) => ({ ...t, tilt: 0, dx: 0, dz: 0, shake: 0, gone: false, sink: 0 }));
    this.byId = new Map(this.trees.filter((t) => t.id).map((t) => [t.id, t]));
    const many = (geo, mat, n, cast) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = cast;
      m.receiveShadow = true;
      m.count = 0;
      root.add(m);
      return m;
    };
    this.near = many(boughGeometry(bough), foliage(sun), LOD.count, false);
    this.card = many(cardGeometry(), foliage(sun, { card: true, map }), MOST, true);
    // The real needles are too fine to throw shadows with: their cards do it for them, unseen.
    const ghost = foliage(sun, { card: true, map });
    ghost.colorWrite = ghost.depthWrite = false;
    this.ghost = many(this.card.geometry, ghost, LOD.count, true);
    this.ghost.receiveShadow = false;
    this.far = many(farGeometry(), foliage(sun, { card: true, far: true, map }), trees.length, false);
    this.bark = barkMaterial();
    // Rooted: it flares where it goes into the snow.
    const trunk = new THREE.CylinderGeometry(0.16, 1, 1, 14, 8, true).translate(0, 0.5, 0), tp = trunk.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i), a = Math.atan2(tp.getX(i), tp.getZ(i)), k = 1 + Math.exp(-y * 26) * (0.55 + 0.35 * Math.sin(a * 5));
      tp.setXYZ(i, tp.getX(i) * k, y, tp.getZ(i) * k);
    }
    trunk.computeVertexNormals();
    this.trunk = many(trunk, this.bark, 520, true);
    const stump = new THREE.CylinderGeometry(1, 1.35, 1, 14, 2).translate(0, 0.5, 0);
    this.stump = many(stump, this.bark, 80, true);
    this.at = V(1e9, 0, 0);
  }
  /** Where everything on a tree is, now: `{ boughs, trunk }` as matrices. Standing still, it is worked out once. */
  shape(t) {
    if (t.cache && !t.moving) return t.cache;
    const list = (t.boughs ??= boughsOf(t.h, t.seed)), out = t.cache?.boughs ?? new Float32Array(list.length * 16);
    const a = t.tilt, lean = V(t.dx * Math.sin(a), Math.cos(a), t.dz * Math.sin(a));
    if (t.shake > 0) lean.add(V(Math.sin(t.shake * 40) * 0.02 * t.shake, 0, Math.cos(t.shake * 33) * 0.02 * t.shake)).normalize();
    const tq = new THREE.Quaternion().setFromUnitVectors(UP, lean), base = t.tilt ? 0.55 : 0;
    const world = new THREE.Matrix4().compose(V(t.x, t.y - 0.1 + base - t.sink, t.z), tq, V(1, 1, 1));
    list.forEach((b, i) => {
      _n.compose(_p.set(0, b.y - base, 0), _q.setFromEuler(_e.set(b.pitch, b.turn, 0, 'YXZ')), _s.set(b.len * 1.12, b.len, b.len));
      _m.multiplyMatrices(world, _n).toArray(out, i * 16);
    });
    const trunk = new THREE.Matrix4().multiplyMatrices(world, _n.compose(_p.set(0, 0, 0), _q.identity(), _s.set(t.r, t.h * 0.97 - base, t.r)));
    return (t.cache = { boughs: out, trunk });
  }
  knock(id, k = 1) {
    const t = this.byId.get(id);
    if (t) t.shake = Math.max(t.shake, k);
  }
  /** Timber: over it goes, slowly and then all at once, away from whoever felled it. */
  fell({ id, dx, dz }, time) {
    const t = this.byId.get(id);
    if (t) Object.assign(t, { falling: 0, time, dx, dz, gone: false });
  }
  /** Match the sim: a tree missing there without having been seen to fall is just gone; one that is back stands again. */
  sync(live) {
    for (const [id, t] of this.byId) {
      const there = live.has(id);
      if (there && (t.falling !== undefined || t.gone)) {
        Object.assign(t, { falling: undefined, tilt: 0, sink: 0, gone: false, cache: null });
        this.dirty = true;
      } else if (!there && t.falling === undefined && !t.gone) {
        t.gone = true;
        this.dirty = true;
      }
    }
  }
  update(dt, camera) {
    let busy = this.dirty;
    this.dirty = false;
    for (const t of this.byId.values()) {
      t.moving = false;
      if (t.shake > 0) {
        t.shake = Math.max(0, t.shake - dt * 2.2);
        t.moving = true;
      }
      if (t.falling !== undefined && !t.gone) {
        t.falling += dt;
        const k = Math.min(1, t.falling / t.time);
        t.tilt = 1.5 * k ** 2.6 - (k === 1 ? 0.05 * Math.exp(-(t.falling - t.time) * 5) * Math.abs(Math.sin((t.falling - t.time) * 12)) : 0);
        // Lies there a while, then the snow takes it.
        t.sink = Math.max(0, t.falling - t.time - 9) * 0.5;
        t.moving = k < 1 || t.falling < t.time + 1 || t.sink > 0;
        if (t.sink > 2.6) t.gone = true;
      }
      busy ||= t.moving;
    }
    if (!busy && this.at.distanceToSquared(camera.position) < 4) return;
    this.at.copy(camera.position);
    this.lay(camera.position);
  }
  /** Share the trees out between real needles, cards and rings, by how far they are. */
  lay(eye) {
    const { near, card, ghost, far, trunk, stump } = this;
    let nc = 0, nf = 0, nt = 0, ns = 0;
    const close = [], order = [];
    for (const t of this.trees) {
      const d = Math.hypot(t.x - eye.x, t.z - eye.z);
      if (!(t.z > eye.z + 9 && d > 26) && d < 190) order.push([d, t]);
      else if (t.falling !== undefined) order.push([999, t]);
    }
    // Nearest first, so that if the boughs run out it is the far ones that make do with less.
    order.sort((a, b) => a[0] - b[0]);
    let kept = 0;
    for (const [d, t] of order) {
      if (t.falling !== undefined && ns < 80) stump.setMatrixAt(ns++, _m.compose(_p.set(t.x, t.y - 0.1, t.z), _q.identity(), _s.set(t.r, 0.62, t.r)));
      if (t.gone || d > 190) continue;
      t.boughs ??= boughsOf(t.h, t.seed);
      if (d < LOD.boughs && nt < 520 && kept + t.boughs.length < MOST) {
        kept += t.boughs.length;
        const { boughs, trunk: at } = this.shape(t), n = boughs.length / 16;
        trunk.setMatrixAt(nt++, at);
        if (d < LOD.needles + 3)
          for (let i = 0; i < n; i++) {
            const o = i * 16, bd = Math.hypot(boughs[o + 12] - eye.x, boughs[o + 13] - eye.y, boughs[o + 14] - eye.z);
            // No use spending real needles on what is behind us.
            close.push({ d: boughs[o + 14] > eye.z - 0.5 ? 99 : bd, boughs, o });
          }
        else {
          card.instanceMatrix.array.set(boughs, nc * 16);
          nc += n;
        }
      } else {
        const w = (t.h * 0.215 + 0.45) * 1.05;
        far.setMatrixAt(nf++, _m.compose(_p.set(t.x, t.y - 0.1, t.z), _q.setFromAxisAngle(UP, t.seed * 6.28), _s.set(w, t.h, w)));
      }
    }
    close.sort((a, b) => a.d - b.d);
    let nn = 0;
    for (const { d, boughs, o } of close) {
      const at = boughs.subarray(o, o + 16);
      if (nn < LOD.count && d < LOD.needles) {
        near.instanceMatrix.array.set(at, nn * 16);
        ghost.instanceMatrix.array.set(at, nn++ * 16);
      } else card.instanceMatrix.array.set(at, nc++ * 16);
    }
    for (const [m, n] of [[near, nn], [ghost, nn], [card, nc], [far, nf], [trunk, nt], [stump, ns]]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
  }
}
