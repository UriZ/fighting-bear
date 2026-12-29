// Everything that makes a beach Hawaii: coconut palms, ferns, a thatched hut, bamboo, driftwood and a sandbar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../sim/math.js';
import { createBeacon } from './environment.js';
import { glow, shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, { lerp, smoothstep } = THREE.MathUtils;
/** Paint a whole shape one colour, and say how much the wind moves it. */
const tint = (geo, color, sway = 0) => {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(color);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(n).fill(sway), 1));
  g.deleteAttribute('uv');
  return g;
};
/**
 * Fronds bursting from one point: each a rib that climbs, arches over and hangs, with long narrow leaflets down both
 * sides that droop from it. Real leaflets, not a picture of them.
 */
export function crownGeometry(rng, { fronds = 14, long = 3.6, pairs = 19 } = {}) {
  const pos = [], col = [], sway = [], dark = new THREE.Color('#2c5a1c'), pale = new THREE.Color('#8fb53a'), dry = new THREE.Color('#a98a45'), c = new THREE.Color();
  const tri = (a, b, d, color, k) => {
    for (const p of [a, b, d]) { pos.push(p.x, p.y, p.z); col.push(color.r, color.g, color.b); sway.push(k); }
  };
  for (let f = 0; f < fronds; f++) {
    // The young ones stand up in the middle; the old hang, and the oldest have gone brown.
    const age = f / (fronds - 1), a = f * 2.39996 + rng() * 0.4, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x), len = long * (0.8 + rng() * 0.35);
    const lift = lerp(1.25, -0.1, age), droop = lerp(0.9, 2.1, age), at = (t) => out.clone().multiplyScalar(len * (t - 0.22 * t * t * (1 - age * 0.3))).setY(len * (lift * t - droop * 0.55 * t * t));
    c.copy(dark).lerp(pale, 0.2 + rng() * 0.35 + (1 - age) * 0.25);
    if (age > 0.93) c.lerp(dry, 0.75);
    for (let i = 0; i < 7; i++) {
      const t0 = i / 7, t1 = (i + 1) / 7, p = at(t0), q = at(t1), w = 0.035 * (1 - t0) + 0.008, rib = c.clone().lerp(pale, 0.5);
      tri(p.clone().addScaledVector(side, -w), p.clone().addScaledVector(side, w), q, rib, t0);
    }
    for (let i = 1; i <= pairs; i++) {
      const t = 0.12 + (i / pairs) * 0.88, p = at(t), dir = at(Math.min(1, t + 0.03)).sub(at(t - 0.03)).normalize(), l = len * 0.3 * Math.sin(Math.PI * (0.16 + t * 0.78)) * (0.85 + rng() * 0.3);
      for (const s of [-1, 1]) {
        const tip = p.clone().addScaledVector(side, s * l * 0.78).addScaledVector(dir, l * 0.55).add(V(0, -l * (0.32 + age * 0.3 + rng() * 0.12), 0));
        const mid = p.clone().lerp(tip, 0.45).add(V(0, l * 0.09, 0)), w = 0.045 + l * 0.018, shade = c.clone().multiplyScalar(0.8 + rng() * 0.45);
        const a0 = p.clone().addScaledVector(dir, -w * 0.4), b0 = p.clone().addScaledVector(dir, w * 0.4), a1 = mid.clone().addScaledVector(dir, -w), b1 = mid.clone().addScaledVector(dir, w);
        tri(a0, a1, b0, shade, t); tri(b0, a1, b1, shade, t); tri(a1, tip, b1, shade, t);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  g.computeVertexNormals();
  return g;
}
/** A coconut palm: a thin ringed trunk that leans out and curves back up, with nuts under the crown. `h` metres tall. */
export function palmGeometry(seed, h = 9) {
  const rng = createRng(seed), lean = 0.16 + rng() * 0.2, at = (t) => V(h * lean * (1.6 * t - 0.6 * t * t), h * t * (1 - lean * 0.14 * t), Math.sin(t * 2.4) * h * 0.03);
  const pos = [], col = [], sway = [], N = 26, R = 8, bark = new THREE.Color('#8b7a63'), ring = new THREE.Color('#54463a');
  const point = (i, j) => {
    const t = i / N, p = at(t), a = (j / R) * TAU, r = 0.13 + 0.17 * (1 - t) ** 3 + 0.05 * (1 - t) + (i % 2 ? 0.018 : 0);
    return V(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r);
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
    const p = point(i + u, j + v), c = (i + u) % 2 ? bark : ring;
    pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); sway.push(0);
  }
  const trunk = new THREE.BufferGeometry();
  trunk.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  trunk.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  trunk.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  trunk.computeVertexNormals();
  const top = at(1), nuts = [0, 1, 2, 3, 4].map((i) => tint(new THREE.SphereGeometry(0.17, 8, 6), i % 2 ? '#5d6b26' : '#6d4a26').translate(top.x + Math.cos(i * 1.26) * 0.27, top.y - 0.16 - (i % 2) * 0.1, top.z + Math.sin(i * 1.26) * 0.27));
  return mergeGeometries([trunk, crownGeometry(rng).translate(top.x, top.y, top.z), ...nuts]);
}
/** Leaves that toss in the trade wind and let the sun through. */
export function leafMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway; uniform float uTime; varying float vLeaf;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = step(0.001, aSway);
        float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.4 + instanceMatrix[3].z * 0.3;
        #endif
        float gust = 0.6 + 0.4 * sin(uTime * 0.5 + ph * 0.3);
        transformed += vec3(sin(uTime * 1.7 + ph + position.x * 0.7), 0.55 * sin(uTime * 2.6 + ph + position.z * 1.1), cos(uTime * 1.4 + ph + position.z * 0.6)) * aSway * aSway * 0.32 * gust;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeaf;')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.42, 0.5, 0.16) * vLeaf;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'leaf';
  return m;
}
/** Many copies of one shape: `list` is `{ x, y, z, s, turn }`. */
export function scatter(geo, mat, list, shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
  list.forEach((q, i) => {
    o.position.set(q.x, q.y, q.z);
    o.rotation.set(0, q.turn, 0);
    o.scale.setScalar(q.s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.castShadow = m.receiveShadow = shadow;
  m.frustumCulled = false;
  return m;
}

/** Wood, bamboo or thatch: grain along the piece, from its own paint. Cracks open as `damage` goes up. */
export function woodMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  m.damage = { value: 0 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNoise: shared.uNoise, uDamage: m.damage });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; uniform float uDamage; varying vec3 vAt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = texture2D(uNoise, vec2(vAt.x * 0.012, (vAt.y + vAt.z) * 0.16)).r, knot = texture2D(uNoise, vAt.xz * 0.02 + vAt.y * 0.03).r;
        diffuseColor.rgb *= 0.68 + 0.5 * grain + 0.2 * knot;
        float split = smoothstep(0.62 - uDamage * 0.3, 0.7 - uDamage * 0.3, texture2D(uNoise, vec2(vAt.x * 0.03, (vAt.y - vAt.z) * 0.1) + 0.3).r) * step(0.01, uDamage);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.03, 0.02), split * 0.85);`);
  };
  m.customProgramCacheKey = () => 'wood';
  return m;
}
const rod = (r0, r1, l, color, n = 9) => tint(new THREE.CylinderGeometry(r1, r0, l, n), color);
/** A tangle of driftwood that has come a long way: logs lashed in a heap with old rope, and a coconut sprouting on top. About `r` metres from the middle to the edge. */
export function driftwood(rng, r) {
  const parts = [], shades = ['#a58c70', '#8f7459', '#b8a287', '#7c634a'];
  const log = (y, z, l) => {
    const c = shades[(rng() * 4) | 0], k = r * (0.27 + rng() * 0.06);
    parts.push(rod(k, k * 0.9, l, c, 11).rotateZ(Math.PI / 2).rotateY((rng() - 0.5) * 0.24).translate((rng() - 0.5) * 0.3, y, z));
    for (const s of [-1, 1]) parts.push(rod(k * 0.86, k * 0.86, 0.03, '#d8c197', 11).rotateZ(Math.PI / 2).translate(s * (l / 2 + 0.015), y, z).rotateY(0));
    parts.push(rod(k * 0.3, k * 0.18, r * 0.5, c, 7).rotateX((rng() - 0.5) * 1.4).translate((rng() - 0.5) * l * 0.7, y + k, z));
  };
  for (const z of [-0.6, 0, 0.6]) log(r * 0.3, z * r, r * (2 + rng() * 0.5));
  for (const z of [-0.3, 0.3]) log(r * 0.8, z * r, r * (1.8 + rng() * 0.4));
  log(r * 1.26, 0, r * 1.7);
  for (const x of [-0.55, 0.55]) parts.push(tint(new THREE.TorusGeometry(r * 0.95, 0.07, 6, 18), '#d9c08a').rotateY(Math.PI / 2).scale(1, 0.82, 0.95).translate(x * r, r * 0.72, 0));
  parts.push(tint(new THREE.SphereGeometry(r * 0.24, 12, 9), '#6d4a26').translate(0, r * 1.62, 0));
  return mergeGeometries(parts);
}
/** A bundle of bamboo stakes, cut to a point: one post of a stockade. */
export function bamboo(rng) {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.43 + (rng() - 0.5) * 0.12, z = (rng() - 0.5) * 0.3, h = 4.4 + rng() * 1.8, r = 0.17 + rng() * 0.05, c = ['#c9b25a', '#a9a648', '#d6bd72'][(rng() * 3) | 0];
    parts.push(rod(r, r * 0.92, h, c, 8).translate(x, h / 2, z), rod(r * 0.92, 0.01, 0.6, '#ead9a0', 8).translate(x, h + 0.3, z));
    for (let y = 0.7; y < h; y += 0.85) parts.push(rod(r * 1.13, r * 1.13, 0.07, '#7d7433', 8).translate(x, y, z));
  }
  for (const y of [1.3, 3.2]) parts.push(rod(0.1, 0.1, 2.3, '#e0c88c', 6).rotateZ(Math.PI / 2).translate(0, y, 0.24));
  return mergeGeometries(parts);
}

/** Straw: thousands of dry blades, laid in rows down the roof. */
function strawTexture() {
  const c = document.createElement('canvas'), rng = createRng(4), n = 512;
  c.width = c.height = n;
  const q = c.getContext('2d');
  q.fillStyle = '#8a6a34';
  q.fillRect(0, 0, n, n);
  for (let row = 0; row < 7; row++)
    for (let i = 0; i < 900; i++) {
      const x = rng() * n, y = (row / 7) * n + rng() * 16, v = rng();
      q.strokeStyle = `rgba(${150 + v * 85},${115 + v * 75},${55 + v * 50},0.75)`;
      q.lineWidth = 1 + rng() * 1.6;
      q.beginPath();
      q.moveTo(x, y);
      q.lineTo(x + (rng() - 0.5) * 12, y + 50 + rng() * 38);
      q.stroke();
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 1);
  t.anisotropy = 4;
  return t;
}
/** The cubs' hut: a shaggy thatched roof on palm posts, open to the beach, with a fire inside and torches at the door. */
export function createHut(home, ground) {
  const g = new THREE.Group(), rng = createRng(8), straw = new THREE.MeshStandardMaterial({ map: strawTexture(), roughness: 1, side: THREE.DoubleSide }), wood = woodMaterial(), parts = [];
  for (const [r0, r1, y, h] of [[6.6, 4.3, 3.5, 1.9], [5.0, 2.5, 4.8, 1.9], [3.1, 0.12, 6.2, 2.2]]) {
    const roof = new THREE.CylinderGeometry(r1, r0, h, 60, 3, true), p = roof.attributes.position;
    // Its hem hangs ragged.
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -h / 2 + 0.01) p.setY(i, p.getY(i) - 0.12 - rng() * 0.32);
    roof.computeVertexNormals();
    const m = new THREE.Mesh(roof, straw);
    m.position.y = y;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, x = Math.sin(a) * 5, z = Math.cos(a) * 5;
    if (z > 4) continue;
    parts.push(rod(0.2, 0.16, 4, '#8f7350').translate(x, 1.6, z));
    if (z > 1) continue;
    // Woven walls behind.
    for (let k = 0; k < 9; k++) parts.push(rod(0.1, 0.1, 2.7, k % 2 ? '#c9ac68' : '#a98a4c', 6).rotateZ(Math.PI / 2).rotateY(a).translate(x * 0.98, 0.1 + k * 0.32, z * 0.98));
  }
  for (const s of [-1, 1]) {
    parts.push(rod(0.09, 0.07, 3.4, '#6f5434').translate(s * 4.4, 1.5, 6.4), rod(0.12, 0.2, 0.5, '#4a3824').translate(s * 4.4, 3.3, 6.4));
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10).scale(1, 1.9, 1), glow('#ff9a3c', 3));
    flame.position.set(s * 4.4, 3.8, 6.4);
    g.add(flame);
  }
  const frame = new THREE.Mesh(mergeGeometries(parts), wood);
  frame.castShadow = frame.receiveShadow = true;
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), glow('#ff9a3c', 2.5));
  ember.position.set(0, 0.35, -2.1);
  const light = new THREE.PointLight('#ff9d4a', 45, 30, 1.6);
  light.position.set(0, 1.8, 0.4);
  const beam = createBeacon();
  beam.position.set(0, 66, -1);
  g.add(frame, ember, light, beam);
  g.position.set(home.x, ground - 0.2, home.z - 8);
  g.userData.beacon = beam;
  return g;
}
/** Sand just clear of the water, `rx` by `rz`, darker where it's wet and shelving away under the sea. Its top is y = 0. */
export function sandbarGeometry(rx, rz) {
  const g = new THREE.PlaneGeometry(2, 2, 44, 44).rotateX(-Math.PI / 2), p = g.attributes.position, col = [], wet = new THREE.Color('#a48a5e'), dry = new THREE.Color('#f0dcab'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 1.4, z = p.getZ(i) * 1.4, a = Math.atan2(z, x), r = Math.hypot(x, z) / (1 + 0.1 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5));
    p.setXYZ(i, x * rx, -1.9 * smoothstep(r, 0.82, 1.35), z * rz);
    c.copy(dry).lerp(wet, smoothstep(r, 0.74, 0.92));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
