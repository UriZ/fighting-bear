// Lumps of ice and rock. A hull of a few flat sides gives the shape; time then rounds its edges, scoops its walls and cuts runnels down them.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Freshly broken: sheer walls, a tilted table, sharp corners. */
export function shardGeometry(rng, w, h, d, taper = 0.72) {
  const pts = [];
  const n = 9;
  const tilt = (rng() - 0.5) * 0.5, lean = (rng() - 0.5) * 0.5;
  for (const [y, k] of [[-0.25, 1.06], [0.12, 1.0], [0.55, (1 + taper) / 2], [1, taper]])
    for (let i = 0; i < n; i++) {
      const a = ((i + (rng() - 0.5) * 0.75) / n) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const sq = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.6;
      const r = k * sq * (0.82 + rng() * 0.25);
      pts.push(new THREE.Vector3(c * r * w * 0.5, (y + (y > 0.9 ? c * tilt * 0.4 + s * lean * 0.4 + rng() * 0.1 : rng() * 0.08)) * h, s * r * d * 0.5));
    }
  return new ConvexGeometry(pts);
}

const balls = new Map();
function ball(detail) {
  if (!balls.has(detail)) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    balls.set(detail, mergeVertices(g, 1e-4));
  }
  return balls.get(detail);
}
// Smooth noise in space, 0 to 1, out of a table: there are a lot of points to ask for.
const N = 32, table = new Float32Array(N * N * N);
for (let i = 0, k = 77; i < table.length; i++) table[i] = (k = (k * 48271) % 2147483647) / 2147483647;
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const x0 = X & 31, x1 = (X + 1) & 31, y0 = (Y & 31) << 5, y1 = ((Y + 1) & 31) << 5, z0 = (Z & 31) << 10, z1 = ((Z + 1) & 31) << 10;
  const a = table[x0 | y0 | z0], b = table[x0 | y1 | z0], c = table[x0 | y0 | z1], d = table[x0 | y1 | z1];
  const e = a + (table[x1 | y0 | z0] - a) * u, f = b + (table[x1 | y1 | z0] - b) * u, g = c + (table[x1 | y0 | z1] - c) * u, h = d + (table[x1 | y1 | z1] - d) * u;
  const m = e + (f - e) * v;
  return m + (g + (h - g) * v - m) * w;
}

/** The same lump, weathered: a fine skin of points, each as far out as the hull reaches that way, with its corners melted round. As big as the hull, near enough. */
export function bergGeometry(rng, w, h, d, taper = 0.72) {
  const hull = shardGeometry(rng, w, h, d, taper), q = hull.attributes.position, planes = [];
  const size = Math.max(w, h, d), s = Math.cbrt(w * h * d), mid = new THREE.Vector3(0, h * 0.4, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < q.count; i += 3) {
    a.fromBufferAttribute(q, i); b.fromBufferAttribute(q, i + 1); c.fromBufferAttribute(q, i + 2);
    n.crossVectors(b.sub(a), c.sub(a));
    const far = n.length();
    if (far < 1e-9) continue;
    n.divideScalar(far);
    const away = n.dot(a.sub(mid));
    // Slivers of one flat side share a plane; count it once.
    if (away > 1e-6 && !planes.some((p) => p.x * n.x + p.y * n.y + p.z * n.z > 0.9995 && Math.abs(p.w - away) < size * 1e-3)) planes.push(new THREE.Vector4(n.x, n.y, n.z, away));
  }
  const g = ball(size < 1.2 ? 3 : size < 3 ? 6 : size < 14 ? 11 : 13).clone(), p = g.attributes.position, seed = q.getX(0) * 7.3 + q.getZ(1) * 3.1;
  const flat = Float64Array.from(planes.flatMap((o) => [(o.x * s) / o.w, (o.y * s) / o.w, (o.z * s) / o.w]));
  for (let i = 0; i < p.count; i++) {
    a.set(p.getX(i) * w * 0.5, p.getY(i) * h * 0.6, p.getZ(i) * d * 0.5).normalize();
    let sum = 0;
    // The nearest side counts for nearly everything; where two are as near, a little of both rounds the corner off.
    for (let k = 0; k < flat.length; k += 3) {
      let v = flat[k] * a.x + flat[k + 1] * a.y + flat[k + 2] * a.z;
      if (v <= 0) continue;
      v *= v; v *= v; v *= v; v *= v; v *= v;
      sum += v;
    }
    // A little over, to make up for what is worn off: it should look as big as it is to bump into.
    let out = s * sum ** (-1 / 32) * 1.06;
    const x = mid.x + a.x * out, y = mid.y + a.y * out, z = mid.z + a.z * out, f = 1 / s, wall = 1 - a.y * a.y;
    const scoop = 1 - Math.abs(2 * noise(x * f * 3.2 + seed, y * f * 3.2, z * f * 3.2) - 1), lump = noise(x * f * 1.7 + 9, y * f * 1.7 + seed, z * f * 1.7);
    const flute = Math.abs(2 * noise(x * f * 7 + seed, y * f * 0.9, z * f * 7) - 1), rough = noise(x * f * 13, y * f * 13 + seed, z * f * 13);
    out -= s * (0.075 * lump + 0.05 * scoop * scoop + 0.035 * wall * (1 - flute) ** 2 + 0.016 * rough);
    p.setXYZ(i, mid.x + a.x * out, mid.y + a.y * out, mid.z + a.z * out);
  }
  g.computeVertexNormals();
  return g;
}
