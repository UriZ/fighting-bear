import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Shared uniforms, ticked once per frame. */
export const shared = { uTime: { value: 0 }, uNoise: { value: randomTexture() }, uFbm: { value: fbmTexture() } };

/** White noise that shaders interpolate: one fetch instead of four hashes. */
function randomTexture() {
  const N = 256;
  const d = new Uint8Array(N * N);
  let s = 77;
  for (let i = 0; i < d.length; i++) d[i] = ((s = (s * 48271) % 2147483647) / 2147483647) * 255;
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Tiling 5-octave noise, 16 units across: one fetch where shaders used to need five. */
function fbmTexture() {
  const N = 512;
  const out = new Float32Array(N * N);
  let s = 4242;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let o = 0, cells = 16, amp = 0.5; o < 5; o++, cells *= 2, amp /= 2) {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x / N) * cells, v = (y / N) * cells;
        const i = Math.floor(u), j = Math.floor(v);
        let a = u - i, b = v - j;
        a = a * a * (3 - 2 * a);
        b = b * b * (3 - 2 * b);
        const i1 = (i + 1) % cells, j1 = ((j + 1) % cells) * cells, j0 = j * cells;
        out[y * N + x] += amp * ((g[j0 + i] * (1 - a) + g[j0 + i1] * a) * (1 - b) + (g[j1 + i] * (1 - a) + g[j1 + i1] * a) * b);
      }
  }
  const half = new Uint16Array(N * N);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(out[i]);
  const t = new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Merge shapes from different makers: keeps only the attributes they all have, and drops the index unless all have one. */
export function mergeAny(list) {
  const indexed = list.every((g) => g.index);
  const all = indexed ? list : list.map((g) => (g.index ? g.toNonIndexed() : g));
  const shared = Object.keys(all[0].attributes).filter((k) => all.every((g) => g.attributes[k]));
  for (const g of all) for (const k of Object.keys(g.attributes)) if (!shared.includes(k)) g.deleteAttribute(k);
  return mergeGeometries(all);
}

/** Bakes an object's static meshes into one mesh per material. `userData.keep` opts out. */
export function compact(root, children = root.children) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map();
  const visit = (o) => {
    if (o.userData.keep || o.isBone) return;
    if (o.isMesh && !o.isSkinnedMesh) {
      const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (!groups.has(o.material)) groups.set(o.material, { list: [], cast: false });
      const e = groups.get(o.material);
      e.list.push(g);
      e.cast ||= o.castShadow;
    }
    o.children.forEach(visit);
  };
  const doomed = children.filter((c) => !c.userData.keep && !c.isBone && !c.isSkinnedMesh);
  doomed.forEach(visit);
  doomed.forEach((c) => root.remove(c));
  for (const [mat, { list, cast }] of groups) {
    const m = new THREE.Mesh(mergeAny(list), mat);
    m.castShadow = cast;
    root.add(m);
  }
  return root;
}

// Tiling strand map: R = strand height (a cone per hair), G = clump variation.
function strandTexture() {
  const N = 512;
  const h = new Float32Array(N * N);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 21000; i++) {
    const x = rnd() * N, y = rnd() * N, top = 0.45 + rnd() * 0.55, r = 1.7 + rnd() * 1.5;
    for (let a = -4; a <= 4; a++)
      for (let b = -4; b <= 4; b++) {
        const px = Math.floor(x) + a, py = Math.floor(y) + b;
        const v = top * (1 - Math.hypot(px + 0.5 - x, py + 0.5 - y) / r);
        const o = ((py + N) % N) * N + ((px + N) % N);
        if (v > h[o]) h[o] = v;
      }
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const o = y * N + x;
      const u = (x / N) * Math.PI * 2, w = (y / N) * Math.PI * 2;
      const c = 0.5 + 0.2 * Math.sin(u * 7 + 2 * Math.sin(w * 3)) + 0.2 * Math.sin(w * 9 + 2 * Math.sin(u * 4)) + 0.1 * Math.sin((u + w) * 15);
      data.set([h[o] * 255, c * 255, 0, 255], o * 4);
    }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
let strands;

/**
 * A snow leopard's markings, worked out in 3D so they wrap round him without seams. `aCoat.x` is how strong they are,
 * `aCoat.y` goes from solid spots (0) to open rosettes (1). Also frost along his back, and melting into the snow (`uGhost`).
 */
const COAT = /* glsl */ `
  varying vec2 vCoat; uniform float uGhost;
  vec3 h33(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
  vec2 cell3(vec3 p) {
    vec3 i = floor(p - 0.5); float best = 9.0, id = 0.0;
    for (int k = 0; k < 8; k++) {
      vec3 c = i + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), h = h33(c), o = c + 0.5 + (h - 0.5) * 0.62 - p;
      float d = dot(o, o);
      if (d < best) { best = d; id = h.x; }
    }
    return vec2(sqrt(best), id);
  }
  vec3 markings(vec3 base, float clump) {
    vec3 c = base;
    if (vCoat.x > 0.02) {
      float ink = 0.0, open = smoothstep(0.5, 0.75, vCoat.y + (clump - 0.5) * 0.15);
      if (open > 0.0) {
        vec2 r = cell3(vRest * vec3(8.2, 9.0, 7.4) + clump * 0.35);
        ink = smoothstep(0.17, 0.25, r.x) * (1.0 - smoothstep(0.36, 0.45, r.x)) * smoothstep(0.24, 0.42, clump + r.y * 0.35);
        ink = max(ink, (1.0 - smoothstep(0.1, 0.2, r.x)) * step(0.72, r.y));
        c = mix(c, c * vec3(0.8, 0.72, 0.62), (1.0 - smoothstep(0.2, 0.32, r.x)) * 0.7 * vCoat.x * open);
      }
      if (open < 1.0) {
        vec2 s = cell3(vRest * (vCoat.y < 0.3 ? 19.0 : 10.5) + clump * 0.4);
        ink = mix(1.0 - smoothstep(0.27, 0.4, s.x + (clump - 0.5) * 0.1), ink, open);
      }
      c = mix(c, vec3(0.012, 0.01, 0.012), ink * vCoat.x);
    }
    return mix(c, vec3(0.85, 0.92, 1.0), smoothstep(0.8, 1.0, vRestN.y) * smoothstep(0.55, 0.85, clump) * 0.35);
  }`;

/**
 * Skin plus `shells` layers of fur. Returns the materials and a per-character
 * uniform set (flash for hits, rim colour).
 */
export function furMaterials({ shells = 14, length = 0.1, density = 1.6, rim = '#8fd8ff', rimPower = 0.55, root = 0.42, droop = 0.35, coat = false }) {
  strands ??= strandTexture();
  const uniforms = {
    uFlash: { value: 0 }, uRim: { value: new THREE.Color(rim).multiplyScalar(rimPower) }, uLen: { value: length },
    uDensity: { value: density }, uStrands: { value: strands }, uRoot: { value: root }, uDroop: { value: droop }, uGhost: { value: 0 },
    /** Which way the wind of his own movement lays the fur, and how hard it is shaken. */
    uPush: { value: new THREE.Vector3() }, uRuffle: { value: 0 },
  };
  const make = (shell) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms, shared, { uShell: { value: shell } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aFur; uniform float uShell, uLen, uDroop, uTime, uRuffle; uniform vec3 uPush;
          varying vec3 vRest, vRestN; varying float vFur; ${coat ? 'attribute vec2 aCoat; varying vec2 vCoat;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vRest = position; vRestN = normal; vFur = aFur; ${coat ? 'vCoat = aCoat;' : ''}
          float lift = uShell * uLen * aFur;
          transformed += normal * lift;
          float sway = sin(uTime * 2.6 + position.x * 5.0 + position.y * 4.0);
          transformed += vec3(0.16 * sway, -1.0, -0.35 + 0.1 * sway) * uDroop * lift * uShell;
          float ripple = sin(position.y * 11.0 + position.x * 6.0 - uTime * 34.0);
          transformed += (uPush * (0.8 + 0.35 * sin(uTime * 9.0 + position.y * 7.0 + position.x * 5.0)) + vec3(0.5, 0.35, 0.5) * ripple * uRuffle) * lift * uShell;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uShell, uFlash, uDensity, uRoot; uniform vec3 uRim; uniform sampler2D uStrands;
          varying vec3 vRest, vRestN; varying float vFur;
          vec2 triplanar(float k) {
            vec3 w = pow(abs(normalize(vRestN)), vec3(6.0)); w /= w.x + w.y + w.z;
            return texture2D(uStrands, vRest.zy * k).rg * w.x + texture2D(uStrands, vRest.xz * k).rg * w.y + texture2D(uStrands, vRest.xy * k).rg * w.z;
          } ${coat ? COAT : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 strand = triplanar(uDensity);
          float clump = triplanar(uDensity * 0.17).g;
          if (uShell > 0.0 && (vFur < 0.03 || strand.r * (0.72 + 0.56 * clump) < uShell * 0.92 + 0.02)) discard;
          ${coat ? `if (uGhost > 0.0 && fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(0.0671, 0.00584)))) < uGhost) discard;
          diffuseColor.rgb = markings(diffuseColor.rgb, clump);` : ''}
          float depth = mix(uShell, 1.0, 1.0 - smoothstep(0.0, 0.3, vFur));
          diffuseColor.rgb *= mix(uRoot, 1.0, pow(max(depth, 0.0), 0.8)) * (0.88 + 0.24 * clump);`)
        .replace('#include <opaque_fragment>', `
          float fres = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6);
          outgoingLight += uRim * fres * (0.35 + 0.65 * depth) * smoothstep(-0.5, 0.8, normal.y + 0.4)${coat ? ' * (0.12 + 0.88 * smoothstep(0.0, 0.3, diffuseColor.g))' : ''};
          outgoingLight += (uFlash < 0.0 ? vec3(0.3, 0.75, 1.0) * -uFlash : vec3(1.0, 0.7, 0.55) * uFlash);
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `fur${coat}`;
    return m;
  };
  const layers = [];
  for (let i = 0; i <= shells; i++) layers.push(make(i / shells));
  return { layers, uniforms };
}

/** Wet skin for sea animals. */
export function wetMaterial({ rim = '#7fd6ff', rimPower = 0.5, roughness = 0.28 } = {}) {
  const uniforms = { uFlash: { value: 0 }, uRim: { value: new THREE.Color(rim).multiplyScalar(rimPower) } };
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uFlash; uniform vec3 uRim; varying vec3 vRest;
        float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mott = n3(vRest * vec3(5.0, 5.0, 2.2)) * 0.6 + n3(vRest * 17.0) * 0.4;
        float scar = smoothstep(0.93, 1.0, 1.0 - abs(n3(vRest * vec3(2.0, 3.0, 1.1) + 7.0) - 0.5) * 2.0) * step(0.6, n3(vRest * 1.3 + 3.0));
        diffuseColor.rgb = diffuseColor.rgb * (0.8 + 0.4 * mott) + scar * 0.09;`)
      .replace('#include <opaque_fragment>', `
        float fres = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
        outgoingLight += uRim * fres * smoothstep(-0.6, 0.6, normal.y + 0.2) + (uFlash < 0.0 ? vec3(0.3, 0.75, 1.0) * -uFlash : vec3(1.0, 0.5, 0.35) * uFlash);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'wet';
  return { material: m, uniforms };
}

export const glow = (color, k = 3) => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
  return m;
};
/** Battle-worn plate: panel seams, scratches, bright edges and frost on top. */
export function wornMetal() {
  const m = new THREE.MeshStandardMaterial({ color: '#3e434d', roughness: 0.55, metalness: 0.55, envMapIntensity: 0.7 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest, vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest, vRestN;
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `
        vec2 q = abs(vRestN.z) > abs(vRestN.x) ? vRest.xy : vRest.zy;
        vec2 w = vec2(abs(q.x), q.y);
        // Angular hex-ish panels, mirrored down the middle.
        float l1 = abs(fract((w.y + w.x * 0.55) * 2.9 + 0.22) - 0.5), l2 = abs(fract((w.x - w.y * 0.16) * 3.4 + 0.1) - 0.5);
        float cell = max(l1, l2);
        float line = smoothstep(0.468, 0.488, cell);
        float edge = smoothstep(0.43, 0.465, cell) - line;
        float grime = n2(q * 9.0) * 0.6 + n2(q * 31.0) * 0.4;
        float scratch = smoothstep(0.8, 0.9, n2(vec2(q.x * 60.0 + q.y * 38.0, q.y * 5.0))) * step(0.5, n2(q * 6.0 + 4.0));
        float frost = smoothstep(0.3, 0.75, vRestN.y * 0.7 + n2(q * 22.0) * 0.6 - 0.15);
        diffuseColor.rgb *= 0.5 + 0.75 * grime;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), line * 0.9);
        diffuseColor.rgb += edge * 0.1 + scratch * 0.16;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.72, 0.82), frost * 0.4);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(0.38 + grime * 0.35 + frost * 0.4, 0.0, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - frost * 0.8;');
  };
  return m;
}
export const metal = (color = '#3a4150', rough = 0.42) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.75 });

/** Fangs and claws: cones along given points. */
export function spikes(list, material) {
  const g = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  for (const { p, dir, len, r, curve = 0 } of list) {
    const geo = new THREE.ConeGeometry(r, len, 7, 4);
    geo.translate(0, len / 2, 0);
    if (curve) {
      const a = geo.attributes.position;
      for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) - curve * (a.getY(i) / len) ** 2);
      geo.computeVertexNormals();
    }
    const m = new THREE.Mesh(geo, material);
    m.position.set(...p);
    m.quaternion.setFromUnitVectors(up, new THREE.Vector3(...dir).normalize());
    g.add(m);
  }
  return g;
}
export const ivory = () => new THREE.MeshStandardMaterial({ color: '#f3ead2', roughness: 0.35 });
