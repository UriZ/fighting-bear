// What makes water look like water, shared by every sea in the game: ripples, foam, light in the depths, and a map of
// where the ice stands, so waves wash against it and it is mirrored in the water.
import * as THREE from 'three';

/** GLSL: `ripples`, `froth` and `caustic`. Needs `uTime` and the NOISE functions. */
export const RIPPLES = /* glsl */ `
/**
 * The surface's own ripples: many small waves, long to short, each running its own way at its own speed, with sharp
 * tops and wide hollows as water has, each one bunching up the next. Returns how high, and which way it slopes.
 * Any too fine for the pixels here to show fade out (each measured along its own way), or they'd shimmer and speckle.
 */
vec3 ripples(vec2 p, vec2 px, vec2 py) {
  float k = 0.32, amp = 1.0, sum = 0.0, h = 0.0, a = 0.7;
  vec2 g = vec2(0.0);
  // The wind comes in gusts: ruffled here, glassy there.
  float gust = 0.35 + 0.9 * smoothstep(0.3, 0.7, fbm(p * 0.05 + uTime * vec2(0.012, 0.02)));
  // Bent this way and that, so they never line up like scales.
  p += (vec2(noise(p * 0.21 + 9.0), noise(p * 0.21 + 47.0)) - 0.5) * 4.0 + (vec2(noise(p * 0.7 + 21.0), noise(p * 0.7 + 63.0)) - 0.5) * 1.1;
  for (int i = 0; i < 12; i++) {
    vec2 d = vec2(sin(a), cos(a));
    float fade = smoothstep(1.5, 0.3, k * (abs(dot(d, px)) + abs(dot(d, py)))) * (i > 3 ? gust : 1.0);
    float x = dot(d, p) * k + uTime * sqrt(9.8 * k) * 0.55 + a * 3.7;
    float w = exp(sin(x) - 1.0), dw = w * cos(x);
    h += w * amp;
    g += d * (k * dw * amp * fade);
    p -= d * (dw * amp * 0.38);
    sum += amp;
    k *= 1.41; amp *= 0.66; a += 2.39;
  }
  return vec3(h / sum, g * 1.5);
}
/** Sea foam: a net of bubbles, thick white where there's much of it, thinning to a lace of threads round clear holes. */
float froth(vec2 p, float much) {
  vec2 i = floor(p), q = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y)), o = vec2(hash(i + c + 17.0), hash(i + c + 53.0));
    float d = length(c + 0.5 + 0.42 * sin(uTime * 0.7 + 6.28 * o) - q);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return 1.0 - smoothstep(much * 1.05 - 0.16, much * 1.05 + 0.1, d2 - d1);
}
/** Bright webs of light, as on the bottom of a pool: where two moving nets of ridges cross. */
float caustic(vec2 p) {
  vec2 q = p + (fbm(p * 0.6 + uTime * 0.05) - 0.5) * 2.4;
  float a = 1.0 - abs(noise(q + uTime * 0.35) * 2.0 - 1.0), b = 1.0 - abs(noise(q * 1.37 + 7.0 - uTime * 0.28) * 2.0 - 1.0);
  return pow(clamp(min(a, b) * 1.08, 0.0, 1.0), 7.0);
}
`;

const { clamp } = THREE.MathUtils;
/** The map: metres to a square, how far from the ice it knows (m), and the tallest ice it can hold (m). */
export const SHORE = { cell: 1, far: 6, top: 60 };

/**
 * A map of the ice standing in the sea, seen from above: in red how far it is to where the nearest ice meets the
 * water, in green how high the ice is there. Made from the very meshes on show, so the foam is where they are.
 */
export class Shore {
  constructor({ x0, x1, z0, z1 }) {
    const c = SHORE.cell;
    Object.assign(this, { x0, z0, w: Math.ceil((x1 - x0) / c), d: Math.ceil((z1 - z0) / c), pieces: new Map() });
    this.data = new Uint8Array(this.w * this.d * 2);
    for (let i = 0; i < this.data.length; i += 2) this.data[i] = 255;
    const t = (this.texture = new THREE.DataTexture(this.data, this.w, this.d, THREE.RGFormat));
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.uniforms = { uShore: { value: t }, uShoreBox: { value: new THREE.Vector4(x0, z0, this.w * c, this.d * c) } };
  }
  /** Note `mesh`, under the name `id`, to go on the map when it's drawn. The water it stands in is at height 0. */
  add(id, mesh) {
    mesh.updateWorldMatrix(true, false);
    const p = mesh.geometry.attributes.position, idx = mesh.geometry.index, n = idx ? idx.count : p.count;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], cuts = [], tris = [];
    const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, idx ? idx.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld);
      if (Math.max(v[0].y, v[1].y, v[2].y) <= 0) continue;
      for (const { x, z } of v) {
        box.x0 = Math.min(box.x0, x);
        box.x1 = Math.max(box.x1, x);
        box.z0 = Math.min(box.z0, z);
        box.z1 = Math.max(box.z1, z);
      }
      tris.push(v.flatMap((o) => [o.x, o.y, o.z]));
      const ends = [];
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3];
        if (a.y > 0 === b.y > 0) continue;
        const t = a.y / (a.y - b.y);
        ends.push(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      }
      if (ends.length === 4) cuts.push(ends);
    }
    this.pieces.set(id, { cuts, tris, box, on: true });
  }
  /** Draw all of it, with the land from its `height(x, z)`. */
  drawAll(height) {
    const { w, d } = this, c = SHORE.cell;
    this.land = new Float32Array(w * d);
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) this.land[j * w + i] = height(this.x0 + (i + 0.5) * c, this.z0 + (j + 0.5) * c);
    this.draw({ x0: this.x0, x1: this.x0 + w * c, z0: this.z0, z1: this.z0 + d * c });
  }
  /** A block has gone, or is back. */
  set(id, on) {
    const o = this.pieces.get(id);
    if (!o || o.on === on) return;
    o.on = on;
    if (o.tris.length) this.draw(o.box);
  }
  /** Draw the map afresh in and just around `box`, from every piece that reaches into it. */
  draw(box) {
    const c = SHORE.cell, far = SHORE.far + c, { w, d, data } = this;
    const col = (x) => (x - this.x0) / c - 0.5, row = (z) => (z - this.z0) / c - 0.5;
    const i0 = clamp(Math.floor(col(box.x0 - far)), 0, w - 1), i1 = clamp(Math.ceil(col(box.x1 + far)), 0, w - 1);
    const j0 = clamp(Math.floor(row(box.z0 - far)), 0, d - 1), j1 = clamp(Math.ceil(row(box.z1 + far)), 0, d - 1);
    const W = i1 - i0 + 1, near = new Float32Array(W * (j1 - j0 + 1)).fill(SHORE.far), high = new Float32Array(near.length);
    const cells = (x0, x1, z0, z1, fn) => {
      const a = Math.max(i0, Math.ceil(col(x0))), b = Math.min(i1, Math.floor(col(x1))), e = Math.max(j0, Math.ceil(row(z0))), g = Math.min(j1, Math.floor(row(z1)));
      for (let j = e; j <= g; j++) for (let i = a; i <= b; i++) fn((j - j0) * W + i - i0, this.x0 + (i + 0.5) * c, this.z0 + (j + 0.5) * c);
    };
    const cut = ([ax, az, bx, bz]) => {
      const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1e-9;
      cells(Math.min(ax, bx) - far, Math.max(ax, bx) + far, Math.min(az, bz) - far, Math.max(az, bz) + far, (o, x, z) => {
        const t = clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1);
        near[o] = Math.min(near[o], Math.hypot(x - ax - dx * t, z - az - dz * t));
      });
    };
    for (const { cuts, tris, box: b, on } of this.pieces.values()) {
      if (!on || b.x0 > box.x1 + far * 2 || b.x1 < box.x0 - far * 2 || b.z0 > box.z1 + far * 2 || b.z1 < box.z0 - far * 2) continue;
      cuts.forEach(cut);
      for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of tris) {
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(det) < 1e-6) continue;
        cells(Math.min(ax, bx, cx), Math.max(ax, bx, cx), Math.min(az, bz, cz), Math.max(az, bz, cz), (o, x, z) => {
          const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
          if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) high[o] = Math.max(high[o], u * ay + v * by + (1 - u - v) * cy);
        });
      }
    }
    if (this.land)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const o = (j - j0) * W + i - i0, y = this.land[j * w + i], x = this.x0 + (i + 0.5) * c, z = this.z0 + (j + 0.5) * c;
          if (y > high[o]) high[o] = y;
          // Where the land comes up out of the water between this square and the next.
          const shoreline = (b, sx, sz) => {
            if (y > 0 === b > 0) return;
            const t = y / (y - b), px = x + sx * t, pz = z + sz * t;
            cut([px, pz, px, pz]);
          };
          if (i < w - 1) shoreline(this.land[j * w + i + 1], c, 0);
          if (j < d - 1) shoreline(this.land[(j + 1) * w + i], 0, c);
        }
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const o = (j - j0) * W + i - i0, k = (j * w + i) * 2;
        data[k] = Math.round((near[o] / SHORE.far) * 255);
        data[k + 1] = Math.round(Math.sqrt(clamp(high[o] / SHORE.top, 0, 1)) * 255);
      }
    this.texture.needsUpdate = true;
  }
}

/**
 * GLSL for a sea: `seaLook(p, n, crest, wild, edge, extra, under)`, where `p` is the point on the water, `n` which way
 * the swell there faces, `crest` how near the top of a swell it is (0 to 1), `wild` how rough the sea, `edge` how far to
 * the nearest ice the map doesn't know (floes), `extra` more foam, and `under` how dark a shape lies below.
 * Needs `skyColor` and `SUN`. The colours are GLSL: `deep` looking straight down, `glow` light through a wave,
 * `ice` of the ice under water and in the mirror, `foam`, and `sun`, whose path over the water is as bright as `path`.
 */
export const seaLook = ({ deep, glow, ice, foam, sun, path = '0.16', rich = false }) => /* glsl */ `
  ${RIPPLES}
  uniform sampler2D uShore; uniform vec4 uShoreBox;
  /** How far to the ice, and how high it stands here. */
  vec2 shore(vec2 p) {
    vec2 q = (p - uShoreBox.xy) / uShoreBox.zw;
    if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec2(${SHORE.far.toFixed(1)}, 0.0);
    vec2 t = textureLod(uShore, q, 0.0).rg;
    return vec2(t.r * ${SHORE.far.toFixed(1)}, t.g * t.g * ${SHORE.top.toFixed(1)});
  }
  vec3 seaLook(vec3 w, vec3 N0, float crest, float wild, float edge, float extra, float under) {
    vec3 V = normalize(cameraPosition - w);
    float dist = length(cameraPosition - w);
    vec2 p = w.xz;
    vec3 rip = ripples(p, dFdx(p), dFdy(p));
    float r0 = 0.3 + rip.x;
    vec3 N = normalize(N0 - vec3(rip.y, 0.0, rip.z) * (0.3 + 0.12 * wild));
    float nv = max(dot(N, V), 0.0), F = 0.02 + 0.98 * pow(clamp(1.0 - nv, 0.0, 1.0), 5.0);
    // Far off only the near sides of the ripples show, so the sea there never mirrors as squarely as a pond.
    F *= mix(1.0, 0.72, smoothstep(20.0, 160.0, dist));
    vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02;
    vec3 T = refract(-V, N, 0.75);
    edge = min(edge, shore(p).x);

    // Into the water: dark and clear, with webs of light drifting under the surface close by.
    float near = exp(-dist * 0.03);
    vec3 body = ${deep} * (0.75 + 0.6 * r0);
    vec2 q1 = p + T.xz * 1.4, q2 = p + T.xz * 4.0;
    body += ${glow} * (caustic(q1 * 0.42) * 0.5 + caustic(q2 * 0.2 + 3.0) * 0.6) * 0.16 * near;
    // The ice goes on down under the water, wide and pale: red is lost first on the way to it and back, then green.
    float down = max(edge, 0.0) * 1.5 + 0.25;
    float lumps = 0.72 + 0.5 * noise(q1 * 0.8 + 4.0);
    body += ${ice} * lumps * exp(-down * vec3(1.05, 0.42, 0.34));
    // Light from the low sun comes through the thin tops of the waves, most when they stand between him and it.
    float facing = pow(max(dot(-V, normalize(vec3(SUN.x, 0.0, SUN.z))), 0.0), 2.0);
    float thin = clamp(crest * 0.8 + (r0 - 0.62) * 0.9, 0.0, 1.0);
    body += ${glow} * thin * thin * (0.22 + 0.6 * facing) * (0.35 + 0.65 * wild) * (0.5 + 0.8 * (1.0 - nv));
    body = mix(body, vec3(0.0, 0.008, 0.018), under * 0.88);

    // The mirror: the sky, and the ice standing round it.
    vec3 seen = skyColor(R, uTime, ${rich});
    float t = 0.5 + hash(p * 7.0) * 0.4, hit = 0.0, up = 0.0;
    for (int i = 0; i < 13; i++) {
      vec3 q = w + R * t;
      float h = shore(q.xz).y;
      float y = R.y * t;
      if (h > y + 0.1) { hit = smoothstep(0.0, 1.2, h - y); up = y; break; }
      t *= 1.42;
    }
    vec3 berg = ${ice} * (0.34 + 0.3 * noise(vec2(w.x + R.x * t, up * 1.3) * 0.35) + 0.018 * min(up, 14.0));
    seen = mix(seen, berg, hit * 0.85);
    vec3 c = mix(body, seen, F * 0.92);

    // Foam: washing in and out along the ice, torn off the tops of the waves, and trailing over the sea in lacy streaks.
    float wash = 0.5 + 0.5 * sin(uTime * 1.1 + fbm(p * 0.12) * 14.0);
    float much = (1.0 - smoothstep(0.0, 0.3 + 0.6 * wash, edge + (r0 - 0.7) * 0.8)) * 0.7 + (1.0 - smoothstep(0.3, 2.6, edge)) * 0.2;
    float streaks = smoothstep(0.52, 0.76, fbm(vec2(p.x * 0.16 + p.y * 0.05, p.y * 0.05) + 5.0) + (r0 - 0.75) * 0.2);
    much += streaks * (0.07 + 0.11 * wild);
    much += wild * smoothstep(0.98, 1.4, crest + (fbm(p * 0.45 + uTime * vec2(0.03, 0.05)) - 0.5) * 1.3 + (r0 - 0.7) * 0.4) * 0.8;
    much = min(much + extra, 1.15) * (1.0 - under * 0.8);
    float froths = 0.0;
    if (much > 0.03) {
      vec2 drift = p + vec2(0.0, uTime * 0.12) + rip.yz * 0.3 + (vec2(noise(p * 0.8 + 3.0), noise(p * 0.8 + 31.0)) - 0.5) * 1.6 + (vec2(noise(p * 2.7), noise(p * 2.7 + 19.0)) - 0.5) * 0.5;
      float big = froth(drift * 1.6, much), small = froth(drift * 4.2 + 9.0, min(much * 1.25, 1.15));
      froths = clamp(big * (0.5 + 0.5 * small) + small * smoothstep(0.35, 0.9, much), 0.0, 1.0) * smoothstep(0.03, 0.2, much);
      // Too far off to see its bubbles: just how white it is overall.
      froths = mix(froths, min(much, 1.0) * 0.6, smoothstep(0.15, 0.7, length(fwidth(drift))));
    }
    c = mix(c, ${foam} * (0.66 + 0.5 * r0), froths * 0.9);

    // The sun on it: a broad path, and sparks where a ripple catches it just so.
    float glint = clamp(dot(normalize(R), SUN), 0.0, 1.0);
    c += (pow(glint, 420.0) * 1.8 + pow(glint, 50.0) * ${path}) * ${sun} * (1.0 - froths);
    c += smoothstep(0.9, 0.98, noise(p * 12.0 + vec2(uTime * 1.7, -uTime * 1.3))) * pow(glint, 26.0) * 1.6 * ${sun} * (1.0 - froths) * exp(-dist * 0.03);
    return c;
  }`;
