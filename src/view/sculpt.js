// Sculpts smooth organic meshes from blended shapes ("digital clay").
// Shapes are signed distance fields, each tied to a bone. The surface is
// extracted with surface nets, and skin weights come from shape proximity.
import * as THREE from 'three';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Ellipsoid. `rot` is an optional [x,y,z] euler. */
export const ball = (bone, p, r, opts = {}) => ({ kind: 'ball', bone, p, r: typeof r === 'number' ? [r, r, r] : r, ...opts });
/** Tapered capsule. `squash: [x,y,z]` flattens it, which is how fins are made. */
export const limb = (bone, a, b, ra, rb, opts = {}) => ({ kind: 'limb', bone, a, b, ra, rb, ...opts });
/** Mirror a shape across X, renaming bones that end in L to R. */
export const mirror = (s) => {
  const m = { ...s, bone: s.bone.replace(/L$/, 'R') };
  for (const k of ['p', 'a', 'b']) if (s[k]) m[k] = [-s[k][0], s[k][1], s[k][2]];
  if (s.rot) m.rot = [s.rot[0], -s.rot[1], -s.rot[2]];
  return m;
};
export const both = (s) => [s, mirror(s)];

function compile(s) {
  if (s.kind === 'ball') {
    const [px, py, pz] = s.p;
    const [rx, ry, rz] = s.r;
    const m = s.rot ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...s.rot)).transpose().elements : null;
    return (x, y, z) => {
      x -= px; y -= py; z -= pz;
      if (m) {
        const X = m[0] * x + m[4] * y + m[8] * z;
        const Y = m[1] * x + m[5] * y + m[9] * z;
        z = m[2] * x + m[6] * y + m[10] * z; x = X; y = Y;
      }
      const ax = x / rx, ay = y / ry, az = z / rz;
      const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
      const bx = ax / rx, by = ay / ry, bz = az / rz;
      const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
      return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
    };
  }
  const sq = s.squash ?? [1, 1, 1];
  const mid = s.a.map((v, i) => (v + s.b[i]) / 2);
  const a = s.a.map((v, i) => (v - mid[i]) / sq[i]);
  const ab = s.b.map((v, i) => (v - mid[i]) / sq[i] - a[i]);
  const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
  const scale = Math.min(...sq);
  const { ra, rb } = s;
  return (x, y, z) => {
    x = (x - mid[0]) / sq[0] - a[0];
    y = (y - mid[1]) / sq[1] - a[1];
    z = (z - mid[2]) / sq[2] - a[2];
    const t = clamp01((x * ab[0] + y * ab[1] + z * ab[2]) / len2);
    x -= ab[0] * t; y -= ab[1] * t; z -= ab[2] * t;
    return (Math.sqrt(x * x + y * y + z * z) - (ra + (rb - ra) * t)) * scale;
  };
}

/**
 * @param shapes list of ball()/limb(); `sub: true` carves instead of adding
 * @param bones  [{name, parent, pos}] with positions in model space
 * @param opts.cell   grid size, smaller = finer
 * @param opts.blend  default smooth-union radius
 * @param opts.post   (d, x, y, z) => d, reshapes the field (armour, cuts)
 * @param opts.paint  (p, out) => void, overrides out.color / out.fur
 */
export function sculpt(shapes, bones, { cell = 0.04, blend = 0.08, soft = 0.05, post, paint, pad = 0.15 } = {}) {
  const boneIndex = new Map(bones.map((b, i) => [b.name, i]));
  const fs = shapes.map(compile);
  const ks = shapes.map((s) => s.k ?? blend);
  const n = shapes.length;

  const field = (x, y, z) => {
    let d = 1e3;
    for (let i = 0; i < n; i++) {
      const v = fs[i](x, y, z);
      const k = ks[i];
      if (shapes[i].sub) {
        const h = Math.max(k - Math.abs(-v - d), 0) / k;
        d = Math.max(d, -v) + h * h * k * 0.25;
      } else {
        const h = Math.max(k - Math.abs(v - d), 0) / k;
        d = Math.min(d, v) - h * h * k * 0.25;
      }
    }
    return post ? post(d, x, y, z) : d;
  };

  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  for (const s of shapes) {
    if (s.sub) continue;
    const pts = s.kind === 'ball' ? [[s.p, Math.max(...s.r)]] : [[s.a, s.ra], [s.b, s.rb]];
    for (const [p, r] of pts)
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], p[i] - r - pad);
        hi[i] = Math.max(hi[i], p[i] + r + pad);
      }
  }
  const B = 4;
  const dims = lo.map((l, i) => Math.ceil((hi[i] - l) / cell / B) * B + 1);
  const [nx, ny, nz] = dims;
  const grid = new Float32Array(nx * ny * nz).fill(1);
  const at = (i, j, k) => i + nx * (j + ny * k);

  // Evaluate coarse blocks first and skip the ones far from the surface.
  const reach = B * cell * 0.87 * 2 + blend;
  for (let k = 0; k < nz; k += B)
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const c = field(lo[0] + (i + B / 2) * cell, lo[1] + (j + B / 2) * cell, lo[2] + (k + B / 2) * cell);
        const far = Math.abs(c) > reach;
        for (let c2 = k; c2 < Math.min(k + B, nz); c2++)
          for (let b2 = j; b2 < Math.min(j + B, ny); b2++)
            for (let a2 = i; a2 < Math.min(i + B, nx); a2++)
              grid[at(a2, b2, c2)] = far ? c : field(lo[0] + a2 * cell, lo[1] + b2 * cell, lo[2] + c2 * cell);
      }

  // Surface nets: one vertex per cell that the surface crosses.
  const vertexOf = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const index = [];
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = at(i, j, k);
        let mask = 0;
        for (let c = 0; c < 8; c++) if (grid[o + corner[c]] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let x = 0, y = 0, z = 0, count = 0;
        for (const [a, b] of edges) {
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
          const va = grid[o + corner[a]], vb = grid[o + corner[b]];
          const t = va / (va - vb);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
          count++;
        }
        vertexOf[o] = pos.length / 3;
        pos.push(lo[0] + (i + x / count) * cell, lo[1] + (j + y / count) * cell, lo[2] + (k + z / count) * cell);
      }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  const X = 1, Y = nx, Z = nx * ny;
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = at(i, j, k);
        const s = grid[o] < 0;
        const v = vertexOf;
        if (s !== grid[o + X] < 0) quad(v[o - Y - Z], v[o - Z], v[o], v[o - Y], !s);
        if (s !== grid[o + Y] < 0) quad(v[o - X - Z], v[o - X], v[o], v[o - Z], !s);
        if (s !== grid[o + Z] < 0) quad(v[o - X - Y], v[o - Y], v[o], v[o - X], !s);
      }

  // Normals, colours, fur length and skin weights.
  const count = pos.length / 3;
  const normal = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const fur = new Float32Array(count);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const palette = shapes.map((s) => new THREE.Color(s.color ?? '#ffffff'));
  const boneD = new Float32Array(bones.length);
  const e = cell * 0.6;
  const out = { color: new THREE.Color(), fur: 0 };
  const p = new THREE.Vector3();
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let gx = field(x + e, y, z) - field(x - e, y, z);
    let gy = field(x, y + e, z) - field(x, y - e, z);
    let gz = field(x, y, z + e) - field(x, y, z - e);
    const gl = Math.hypot(gx, gy, gz) || 1;
    normal.set([gx / gl, gy / gl, gz / gl], v * 3);

    boneD.fill(1e3);
    let dmin = 1e3;
    const ds = fs.map((f, i) => {
      const d = shapes[i].sub ? Math.abs(f(x, y, z)) : f(x, y, z);
      if (d < dmin) dmin = d;
      if (!shapes[i].sub) boneD[boneIndex.get(shapes[i].bone)] = Math.min(boneD[boneIndex.get(shapes[i].bone)], d);
      return d;
    });
    let cw = 0;
    out.color.setRGB(0, 0, 0);
    out.fur = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.exp(-(ds[i] - dmin) / (shapes[i].colorSoft ?? cell * 0.6));
      if (w < 0.002) continue;
      cw += w;
      out.color.r += palette[i].r * w;
      out.color.g += palette[i].g * w;
      out.color.b += palette[i].b * w;
      out.fur += (shapes[i].fur ?? 1) * w;
    }
    out.color.multiplyScalar(1 / cw);
    out.fur /= cw;
    if (paint) paint(p.set(x, y, z), out);
    color.set([out.color.r, out.color.g, out.color.b], v * 3);
    fur[v] = out.fur;

    let bmin = 1e3;
    for (const d of boneD) bmin = Math.min(bmin, d);
    const ws = Array.from(boneD, (d, i) => [Math.exp(-(d - bmin) / soft), i]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const total = ws.reduce((t, w) => t + w[0], 0);
    ws.forEach(([w, i], c) => {
      skinIndex[v * 4 + c] = i;
      skinWeight[v * 4 + c] = w / total;
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setAttribute('aFur', new THREE.BufferAttribute(fur, 1));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}
