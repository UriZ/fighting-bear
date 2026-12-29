// Big Wave: Hawaii. A wall of clear, warm water as tall as a building, lit from behind so its upper face glows like glass,
// bending in round him at both ends, with thin webs of foam on it, spray feathering off its crest, and its lip curling over and crashing down
// behind him in an explosion of white water. Built from the sim's own wave (`snowHeight`), so what he rides is
// what you see.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { SURF, alongCrest, chop, churn, crestRise, crestZ, faceShape, heapHeight, rampLift, rollHeight, sectionAt, waveHeight, wavePoint, waveSize } from '../sim/slope.js';
import { buildWorld } from '../sim/world.js';
import { Gate, NOISE, Shards, syncBlocks } from './environment.js';
import { shared } from './materials.js';
import { Island, mountainMaterial, mountains } from './mountains.js';
import { bamboo, createHut, crownGeometry, driftwood, leafMaterial, palmGeometry, sandbarGeometry, scatter, woodMaterial } from './tropics.js';
import { RIPPLES } from './water.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { smoothstep, lerp, clamp } = THREE.MathUtils;
const FOG = new THREE.Color('#bfe4ea');
const DENSITY = 0.0023;
/** Low, and behind the wave: the light comes through its face. */
const SUN = V(0.72, 0.4, 0.62).normalize();
const SEA = 1.75;
const f = (n) => n.toFixed(4);

const SKY = /* glsl */ `
  const vec3 SUN = vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)});
  vec3 skyColor(vec3 d, float t, bool rich) {
    float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0);
    vec3 c = mix(vec3(0.74, 0.90, 0.93), vec3(0.20, 0.62, 0.88), smoothstep(0.0, 0.24, h));
    c = mix(c, vec3(0.02, 0.24, 0.66), smoothstep(0.18, 0.95, h));
    c += vec3(1.0, 0.86, 0.62) * pow(s, 8.0) * 0.26 + vec3(1.0, 0.95, 0.82) * pow(s, 260.0) * 0.6;
    if (rich) {
      // Trade-wind clouds: heaps of white cotton with flat grey bottoms, in rows down to the horizon.
      vec2 p = d.xz / (d.y + 0.13);
      vec2 q = p * vec2(0.75, 1.05) + vec2(t * 0.006, 3.0);
      float n = fbm(q) * 0.62 + fbm(q * 2.3 + 4.0) * 0.27 + fbm(q * 6.1) * 0.11, lit = fbm(q + normalize(SUN.xz) * 0.12) * 0.62 + fbm((q + normalize(SUN.xz) * 0.12) * 2.3 + 4.0) * 0.27 + 0.055;
      float m = smoothstep(0.52, 0.62, n) * smoothstep(0.015, 0.1, h);
      c = mix(c, mix(vec3(0.66, 0.77, 0.88), vec3(1.12, 1.08, 1.02), clamp(0.55 + (n - lit) * 6.0, 0.0, 1.0)), m * 0.92);
      // A shower has just gone by: a rainbow, opposite the sun as it always is.
      float bow = (acos(clamp(dot(d, -SUN), -1.0, 1.0)) - 0.70) / 0.045;
      vec3 band = clamp(vec3(1.0 - abs(bow - 0.72) * 2.4, 1.0 - abs(bow - 0.46) * 2.6, 1.0 - abs(bow - 0.18) * 2.6), 0.0, 1.0);
      c += band * 0.26 * smoothstep(0.0, 0.05, h) * (0.5 + 0.5 * smoothstep(-0.2, -0.8, d.x + d.z * 0.2));
    }
    c += vec3(1.0, 0.95, 0.8) * smoothstep(0.9994, 0.9998, s) * 4.0;
    return c;
  }`;

/**
 * The look of water, shared by the face, the lip and the flat sea: clear warm water, like glass you can see
 * into. What makes it look like water and not paint is that its colour isn't painted on: light comes through the
 * wave from behind, and the more water it has come through the bluer it gets (red goes first, then green). So the
 * thin top is pale green glass, and it deepens to turquoise and blue down the face.
 * `vFace` is how far up the wave, 0 to 1; `vFoam` extra foam; `vAhead` how far ahead of the crest.
 */
const WATER = /* glsl */ `
  varying vec3 vW; varying vec3 vN; varying float vFace; varying float vFoam; varying float vAhead;
  uniform float uTime, uBreak, uSize, uBeach; uniform vec3 uFog;
  ${NOISE} ${SKY}
  const vec3 ALONG = vec3(${f(Math.cos(SURF.angle))}, 0.0, ${f(-Math.sin(SURF.angle))});
  const vec3 ACROSS = vec3(${f(Math.sin(SURF.angle))}, 0.0, ${f(Math.cos(SURF.angle))});
  ${RIPPLES}
  vec3 water(bool back) {
    vec3 V = normalize(cameraPosition - vW);
    float dist = length(cameraPosition - vW);
    // Along the crest, and up the face, so nothing is stretched where it's steep.
    vec2 p = vec2(dot(vW, ALONG), dot(vW, ACROSS) + vW.y);
    // (Drawn out up the face, as the wave stretches the water it lifts.)
    vec2 rp = p * vec2(1.0, mix(1.0, 0.6, clamp(vFace * 2.0, 0.0, 1.0)));
    vec3 rip = ripples(rp, dFdx(rp), dFdy(rp));
    float r0 = 0.3 + rip.x;
    vec3 N0 = normalize(vN), B = normalize(cross(ALONG, N0));
    if (dot(B, ACROSS) < 0.0) B = -B;
    vec3 N = normalize(N0 - (ALONG * rip.y + B * rip.z) * 0.34);
    if (back) N = -N;
    float nv = max(dot(N, V), 0.0);
    float F = 0.02 + 0.98 * pow(clamp(1.0 - nv, 0.0, 1.0), 5.0);
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    vec3 T = refract(-V, N, 0.75);
    float face = clamp(vFace, 0.0, 1.0);
    // How many metres of water the light from behind has come through at this height: none at the crest.
    float thick = ${f(SURF.face)} * (1.0 - pow(max(face, 0.0), ${f(1 / 2.2)})) + ${f(SURF.back)} * sqrt(-log(clamp(face, 0.02, 0.999)));
    // Drawn up the face in long folds, thicker and thinner, racing upward: bright and dark lines of clear water.
    float fold = noise(vec2(p.x * 0.34 + r0 * 0.5, p.y * 0.045 - uTime * 0.35)) * 0.65 + noise(vec2(p.x * 1.1 + r0 * 0.4, p.y * 0.09 - uTime * 0.6)) * 0.35;
    thick = min(thick, 90.0) * mix(1.0, 0.35 + 1.3 * smoothstep(0.2, 0.8, fold), smoothstep(0.03, 0.3, face)) * (0.8 + 0.28 * r0);
    vec3 pass = exp(-thick * vec3(0.15, 0.021, 0.026));
    float sunward = max(dot(T, SUN), 0.0);
    vec3 behind = vec3(0.60, 0.95, 0.90) * (0.75 + 0.5 * pow(sunward, 3.0)) + vec3(1.0, 0.93, 0.78) * pow(sunward, 10.0) * 0.9;
    // The water's own blue, lit from above: what you see where nothing comes through.
    // (Cobalt out at sea, turquoise over the reefs, and the palest of all over the sand by the beach.)
    float reef = smoothstep(0.42, 0.66, fbm(vW.xz * vec2(0.05, 0.075) + 2.0) + (r0 - 0.7) * 0.1), shoal = smoothstep(uBeach + 330.0, uBeach + 25.0, vW.z);
    vec3 flatSea = mix(mix(vec3(0.002, 0.085, 0.19), vec3(0.0, 0.25, 0.32), reef * 0.75), vec3(0.05, 0.56, 0.56), shoal * (0.65 + 0.35 * reef));
    vec3 deep = mix(flatSea, vec3(0.0, 0.30, 0.33), smoothstep(0.0, 0.6, face));
    vec3 body = behind * pass + deep * (1.0 - pass);
    // Looking down into it: webs of light and dark coral, sliding past slower the deeper they are.
    float near = exp(-dist * 0.022);
    vec3 in1 = vW + T * 1.3, in2 = vW + T * 4.5;
    vec2 q1 = vec2(dot(in1, ALONG), dot(in1, ACROSS) + in1.y), q2 = vec2(dot(in2, ALONG), dot(in2, ACROSS) + in2.y);
    float web = caustic(q1 * 0.42) * 0.55 + caustic(q2 * 0.2 + 3.0) * 0.6;
    body += vec3(0.35, 0.85, 0.9) * web * (0.2 + 0.35 * face) * near;
    // Coral heads down below, dark and soft-edged.
    float coral = smoothstep(0.55, 0.75, fbm(q2 * 0.16 + 11.0) + noise(q2 * 0.8) * 0.12) * (0.35 + 0.65 * reef) * (1.0 - smoothstep(0.1, 0.4, face));
    body = mix(body, vec3(0.03, 0.17, 0.17), coral * 0.42 * near);
    float bubbles = smoothstep(0.86, 0.97, noise(q1 * 6.0 + vec2(0.0, -uTime * 0.5))) * smoothstep(0.45, 0.7, noise(q1 * 0.5));
    body += vec3(0.6, 0.85, 0.9) * bubbles * 0.35 * exp(-dist * 0.07);
    if (back) body *= 0.7;
    // What it reflects: the sky, but near the wave the flat water has the wave itself standing over it.
    vec3 seen = skyColor(R, uTime, true);
    float towards = dot(R, ACROSS), wall = ${f(SURF.height)} * uSize * (1.0 - face) / max(vAhead, 6.0);
    float over = smoothstep(0.05, 0.25, towards) * smoothstep(wall * 1.15, wall * 0.75, R.y / max(towards, 0.05)) * step(0.0, vAhead) * smoothstep(400.0, 90.0, vAhead);
    seen = mix(seen, mix(vec3(0.01, 0.13, 0.18), vec3(0.1, 0.48, 0.52), clamp(R.y / max(towards * wall, 0.02), 0.0, 1.0)), over);
    vec3 c = mix(body, seen, F * mix(0.8, 0.45, face));
    // Foam: threads of it left on the face and torn off the crest, and white water behind the break and in the heap at its foot.
    vec2 drift = p * vec2(1.0, 0.55) + vec2(0.0, uTime * 0.5) + rip.yz * 0.25;
    drift += (vec2(noise(p * 0.8 + 3.0), noise(p * 0.8 + 31.0)) - 0.5) * 1.6 + (vec2(noise(p * 2.7), noise(p * 2.7 + 19.0)) - 0.5) * 0.5;
    float patches = smoothstep(0.5, 0.74, fbm(p * vec2(0.1, 0.045) + 5.0) + (r0 - 0.75) * 0.25);
    float much = patches * smoothstep(0.02, 0.2, face) * 0.3;
    much += smoothstep(0.86, 1.0, face + (noise(p * vec2(0.9, 0.5) + uTime) - 0.5) * 0.14) * 0.5 * uBreak;
    much += uBreak * smoothstep(1.0, -6.0, vAhead);
    // White water is torn: streaks of foam pouring down over blue water, thickest on the lumps.
    float torn = fbm(vec2(p.x * 0.5, p.y * 0.22 + uTime * 0.55)) * 0.7 + noise(p * vec2(1.9, 0.8) + vec2(0.0, uTime * 1.6)) * 0.4;
    much += vFoam * mix(0.4, 1.25, smoothstep(0.28, 0.75, torn));
    float foam = 0.0;
    if (much > 0.03) {
      much = min(much, 1.15);
      float big = froth(drift * 0.85, much), small = froth(drift * 2.6 + 9.0, min(much * 1.25, 1.15));
      foam = clamp(big * (0.55 + 0.45 * small) + small * smoothstep(0.35, 0.9, much), 0.0, 1.0) * smoothstep(0.03, 0.2, much);
      // Too far off to see its bubbles: just how white it is overall.
      foam = mix(foam, min(much, 1.0) * 0.7, smoothstep(0.15, 0.7, length(fwidth(drift))));
    }
    // White water is heaped and churning: lit on its sunny sides, blue in the hollows between.
    vec2 lp = p * 0.55 + vec2(uTime * 0.12, uTime * 0.5);
    float l0 = fbm(lp) + noise(p * 2.1 + uTime * 0.6) * 0.18, lx = fbm(lp + vec2(0.14, 0.0)) + noise(p * 2.1 + uTime * 0.6 + vec2(0.5, 0.0)) * 0.18, ly = fbm(lp + vec2(0.0, 0.14)) + noise(p * 2.1 + uTime * 0.6 + vec2(0.0, 0.5)) * 0.18;
    vec3 NF = normalize(N0 * (back ? -1.0 : 1.0) - (ALONG * (lx - l0) + B * (ly - l0)) * 6.0);
    float lit = clamp(dot(NF, normalize(SUN + vec3(0.0, 0.7, 0.0))) * 0.75 + 0.2, 0.0, 1.0) * mix(0.55, 1.12, smoothstep(0.35, 0.75, l0));
    c = mix(c, mix(vec3(0.34, 0.62, 0.74), vec3(0.97, 1.0, 1.0), smoothstep(0.05, 0.75, lit)) * (back ? 0.75 : 1.0), foam);
    float glint = max(dot(R, SUN), 0.0);
    c += (pow(glint, 420.0) * 3.0 + pow(glint, 40.0) * 0.14) * vec3(1.0, 0.95, 0.84) * (1.0 - foam);
    // Glitter: sun caught on tiny facets of the chop.
    float spark = smoothstep(0.9, 0.98, noise(p * 13.0 + vec2(uTime * 1.7, -uTime * 1.3)));
    c += spark * pow(glint, 12.0) * 1.3 * vec3(1.0, 0.97, 0.9) * (1.0 - foam) * exp(-dist * 0.03);
    return mix(c, uFog, 1.0 - exp(-pow(dist * ${f(DENSITY)}, 2.0)));
  }`;
const waterMaterial = (uniforms) =>
  new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aFace; attribute float aFoam; attribute float aAhead;
      varying vec3 vW; varying vec3 vN; varying float vFace; varying float vFoam; varying float vAhead;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vFace = aFace; vFoam = aFoam; vAhead = aAhead;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${WATER} void main() { gl_FragColor = vec4(water(!gl_FrontFacing), 1.0); }`,
  });

function createDome() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uTime; ${NOISE} ${SKY} void main() { gl_FragColor = vec4(skyColor(normalize(vD), uTime, true), 1.0); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 32), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

/** The water's height: the sea, the wave on it, and the boils. Unlike the sim's, it stays down when the beach rises. */
export const waterHeight = (level, x, z) => SEA + waveHeight(level, x, z) + rampLift(level, x, z);

/** Columns along the crest: fine round him, coarse out to the sides, and out past where the fog hides it. */
const ACROSS = (() => {
  const xs = [];
  for (let u = -420; u < -50; u += 14) xs.push(u);
  for (let u = -50; u < 50; u += 1.1) xs.push(u);
  for (let u = 50; u <= 420; u += 14) xs.push(u);
  return xs;
})();
/** Rows from the back of the wave, over the crest and down the face, to the flat in front: `d` ahead of the crest. */
const ALONG = (() => {
  const ds = [];
  for (let d = -90; d < -12; d += 4) ds.push(d);
  for (let d = -12; d < SURF.face + 6; d += 0.9) ds.push(d);
  for (let d = SURF.face + 6; d <= SURF.face + 30; d += 4) ds.push(d);
  return ds;
})();

/** A sheet of water from a grid of points: `fill(i, j, out)` places each. */
function sheet(rows, cols, uniforms) {
  const idx = [];
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(rows * cols * 3), 3));
  geo.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(rows * cols), 1));
  geo.setAttribute('aFoam', new THREE.Float32BufferAttribute(new Float32Array(rows * cols), 1));
  geo.setAttribute('aAhead', new THREE.Float32BufferAttribute(new Float32Array(rows * cols), 1));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, waterMaterial(uniforms));
  mesh.frustumCulled = false;
  return mesh;
}

/** Normals for a sheet, straight from its grid: much quicker than working them out triangle by triangle. */
export function gridNormals(geo, rows, cols) {
  const p = geo.attributes.position.array;
  if (!geo.attributes.normal) geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3));
  const n = geo.attributes.normal.array;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const o = (i * cols + j) * 3;
      const a = j ? o - 3 : o, b = j < cols - 1 ? o + 3 : o, c = i ? o - cols * 3 : o, d = i < rows - 1 ? o + cols * 3 : o;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = 1 / (Math.hypot(x, y, z) || 1);
      n[o] = x * l;
      n[o + 1] = y * l;
      n[o + 2] = z * l;
    }
  geo.attributes.normal.needsUpdate = true;
}

/** The wave: a sheet that rolls in with the crest, shaped afresh each frame, and the flat sea all round it. */
export class Face {
  constructor(level, uniforms) {
    this.level = level;
    this.mesh = sheet(ALONG.length, ACROSS.length, uniforms);
    this.mesh.receiveShadow = true;
    const sea = new THREE.PlaneGeometry(4000, 4000, 1, 1).rotateX(-Math.PI / 2);
    sea.setAttribute('aFace', new THREE.Float32BufferAttribute(new Float32Array(4), 1));
    sea.setAttribute('aFoam', new THREE.Float32BufferAttribute(new Float32Array(4), 1));
    sea.setAttribute('aAhead', new THREE.Float32BufferAttribute(new Float32Array(4).fill(1e3), 1));
    this.sea = new THREE.Mesh(sea, waterMaterial(uniforms));
    this.sea.frustumCulled = false;
    this.sea.receiveShadow = true;
  }
  /** Shape it round the crest, its columns centred on (x, z) as near as a whole column, and the sea round the camera. */
  place(x, z, cam) {
    const L = this.level, g = this.mesh.geometry, pos = g.attributes.position.array, face = g.attributes.aFace.array, foam = g.attributes.aFoam.array, ahead = g.attributes.aAhead.array;
    const size = waveSize(L, crestZ(L)), w0 = Math.round(alongCrest(L, x, z) / 14) * 14;
    // The sea goes under the wave, so where the wave is flat the two meet without a seam.
    this.sea.position.set(cam.x, SEA - 0.03, cam.z);
    let i = 0;
    // Each column's bend and height, once; then it's the same slice of wave all the way up it.
    const cols = ACROSS.map((u) => {
      const w = w0 + u, [bx, bz] = wavePoint(L, w, 0);
      return { bx, bz, rise: crestRise(L, w), sec: sectionAt(L, w) };
    });
    // One metre ahead of the crest, wherever along it you are.
    const [ox, oz] = wavePoint(L, 0, 0), [px, pz] = wavePoint(L, 0, 1), dx = px - ox, dz = pz - oz;
    for (const d of ALONG) {
      const k = faceShape(d);
      for (const { bx, bz, rise, sec } of cols) {
        // The same as waterHeight there.
        const wx = bx + dx * d, wz = bz + dz * d, lift = rampLift(L, wx, wz);
        const heap = size > 0 ? (heapHeight(sec, d) * churn(wx, wz) * size) / SURF.height : 0;
        const roll = size > 0 ? rollHeight(sec, d, size) * churn(wx, wz) : 0;
        const y = SEA + size * rise * k + (size > 0 ? chop(wx, wz, k) : 0) + heap + roll + lift;
        pos[i * 3] = wx;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = wz;
        face[i] = (y - SEA - heap - roll) / (SURF.height * rise);
        ahead[i] = d;
        // A little white water churning on the crest of each boil.
        // The heap at the foot of the wave is white all through.
        foam[i] = size > 1 ? Math.max(clamp((lift / 2.6) ** 4 * 0.45, 0, 0.45), smoothstep(heap, 0.3, 2.4) * 0.95) : 0;
        // Where the lip crashes down it's solid white, streaming away down the face and thinning to threads.
        if (size > SURF.breaks) {
          const u = d - sec.lip;
          foam[i] = Math.max(foam[i], smoothstep(u, -7, -2.5) * Math.max(1 - smoothstep(u, 0, 4), 0.36 * (1 - smoothstep(u, 2, 9))) * smoothstep(size, SURF.breaks, SURF.breaks + 4));
        }
        i++;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.aFace.needsUpdate = g.attributes.aFoam.needsUpdate = g.attributes.aAhead.needsUpdate = true;
    gridNormals(g, ALONG.length, ACROSS.length);
  }
}

/**
 * The lip, `t` of the way from the crest (0) to its tip (1), on a wave `size` tall, thrown `k` (1 all the way):
 * `x` is how far ahead of the crest, `y` how high. It rolls over level with the top of the wave, pitches out over the
 * face and comes down on to it at `far`.
 */
export function lipCurve(k, t, size, out, far = SURF.lip) {
  const s = size / SURF.height, reach = far * (0.75 + 0.25 * k);
  const a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t;
  const x1 = reach * 0.78, y1 = size + (0.8 + (far - SURF.lip) * 0.1) * s;
  const x2 = reach, y2 = size * faceShape(reach) - 0.5 * s;
  return out.set(b * x1 + c * x2, a * size + b * y1 + c * y2);
}
/** `LIP_ROOT` of its columns lie along the back of the wave, `ROOT` metres of it, so the lip grows out of the water with no edge. */
const LIP_ROWS = 110, LIP_COLS = 32, LIP_ROOT = 7, ROOT = 8;
/** The lip: pitching out all along the crest and crashing down on to the face, its throw coming and going in sections. */
export class Lip {
  constructor(level, uniforms) {
    this.level = level;
    this.mesh = sheet(LIP_ROWS, LIP_COLS, uniforms);
    this.mesh.castShadow = true;
    this.mesh.visible = false;
  }
  place(x, z, time) {
    const L = this.level, g = this.mesh.geometry, pos = g.attributes.position.array, face = g.attributes.aFace.array, foam = g.attributes.aFoam.array, ahead = g.attributes.aAhead.array;
    const size = waveSize(L, crestZ(L)), q = new THREE.Vector2(), w0 = Math.round(alongCrest(L, x, z) / 10) * 10;
    let i = 0;
    for (let r = 0; r < LIP_ROWS; r++) {
      // Fine over the course, spread wide to the sides.
      const u = (r / (LIP_ROWS - 1)) * 2 - 1, w = w0 + Math.sign(u) * Math.abs(u) ** 1.8 * 420;
      const k = 0.8 + 0.2 * Math.sin(w * 0.045 + time * 1.3) * Math.sin(w * 0.017 - time * 0.6), tall = size * crestRise(L, w);
      // Where it's shutting down on him it throws right out, all of it: he can trust where it lands.
      const { lip } = sectionAt(L, w), far = (lip - SURF.lip) / 15;
      for (let j = 0; j < LIP_COLS; j++) {
        const t = Math.max(0, (j - LIP_ROOT) / (LIP_COLS - 1 - LIP_ROOT)), root = Math.max(0, 1 - j / LIP_ROOT);
        // Behind the crest it lies just under the water, coming up through it as it gets there.
        if (root > 0) q.set(-ROOT * root, tall * faceShape(-ROOT * root) - 0.25 * root);
        else lipCurve(lerp(k, 1, Math.min(1, far)), t, tall, q, lip);
        const [wx, wz] = wavePoint(L, w, q.x);
        pos[i * 3] = wx;
        // It carries the wave's own chop out with it, and frays towards its tip.
        pos[i * 3 + 1] = SEA + q.y + chop(wx, wz, 1 - t) + 0.02 + smoothstep(t, 0.7, 1) * Math.sin(w * 1.3 + j + time * 4) * 0.3;
        pos[i * 3 + 2] = wz;
        ahead[i] = q.x;
        // Thin and glowing out along the lip; it tears into white as it falls, and is all white where it lands.
        face[i] = root > 0 ? faceShape(-ROOT * root) : 1 - t * 0.25;
        foam[i] = smoothstep(t, 0.45, 0.92) ** 1.5;
        i++;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.aFace.needsUpdate = g.attributes.aFoam.needsUpdate = g.attributes.aAhead.needsUpdate = true;
    gridNormals(g, LIP_ROWS, LIP_COLS);
    this.mesh.visible = true;
  }
}

/** The white line his board cuts in the face: laid down under him, spreading and breaking up as it fades. */
export const TRAIL = 120, TRAIL_LIFE = 3.2;
export class Trail {
  constructor(level) {
    this.level = level;
    this.pts = [];
    this.gap = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
    geo.setAttribute('aAge', new THREE.Float32BufferAttribute(new Float32Array(TRAIL * 2), 1));
    geo.setAttribute('aSide', new THREE.Float32BufferAttribute(new Float32Array(TRAIL * 2), 1));
    const idx = [];
    for (let i = 0; i < TRAIL - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false,
      uniforms: { ...shared, uFog: { value: FOG } },
      vertexShader: /* glsl */ `
        attribute float aAge; attribute float aSide; varying float vAge; varying float vSide; varying vec3 vW;
        void main() { vAge = aAge; vSide = aSide; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying float vAge; varying float vSide; varying vec3 vW; uniform float uTime; uniform vec3 uFog;
        ${NOISE}
        void main() {
          float k = clamp(vAge / ${f(TRAIL_LIFE)}, 0.0, 1.0);
          // Dense white at the board; lacy, with holes opening up, as it spreads.
          float lace = noise(vW.xz * 2.4 + vec2(0.0, uTime * 0.3)) * 0.55 + noise(vW.xz * 6.5 - uTime * 0.2) * 0.45;
          // A bright seam down the middle where the rail cut, and froth either side of it.
          float seam = (1.0 - smoothstep(0.0, 0.22 + k * 0.3, abs(vSide))) * (1.0 - k) * 0.6;
          float edge = 1.0 - smoothstep(0.45, 1.0, abs(vSide));
          float a = max(seam, edge * pow(max(1.0 - k, 0.0), 1.3) * smoothstep(0.42 + k * 0.2, 0.62 + k * 0.2, lace + (1.0 - k) * 0.12));
          if (a < 0.01) discard;
          float dist = length(cameraPosition - vW);
          vec3 c = mix(vec3(0.95, 0.99, 1.0), uFog, 1.0 - exp(-pow(dist * ${f(DENSITY)}, 2.0)));
          gl_FragColor = vec4(c, a * 0.9);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  update(p, dt) {
    for (const q of this.pts) q.age += dt;
    while (this.pts.length && this.pts[0].age > TRAIL_LIFE) this.pts.shift();
    this.gap -= dt;
    // Only a real jump cuts the line, not a hop off the chop.
    const on = p.riding && !p.flying && (p.grounded || (p.airT ?? 0) < 0.2) && p.z > this.level.surf.to - 6; // on the sand he cuts a groove instead
    if (on && this.gap <= 0) {
      this.gap = 1 / 40;
      const v = Math.hypot(p.vx, p.vz) || 1;
      this.pts.push({ x: p.x, z: p.z, sx: -p.vz / v, sz: p.vx / v, age: 0 });
      if (this.pts.length > TRAIL) this.pts.shift();
    }
    // A cut where he left the water: start a fresh line when he lands.
    if (!on && this.pts.length) this.pts.at(-1).end = true;
    const g = this.mesh.geometry, pos = g.attributes.position.array, age = g.attributes.aAge.array, side = g.attributes.aSide.array;
    const n = this.pts.length;
    for (let i = 0; i < TRAIL; i++) {
      const q = this.pts[Math.min(i, n - 1)];
      for (const s of [0, 1]) {
        const o = i * 2 + s;
        if (!q || i >= n) { pos[o * 3] = pos[o * 3 + 1] = pos[o * 3 + 2] = 0; age[o] = 99; continue; }
        const w = (0.35 + q.age * 0.9) * (s ? 1 : -1), x = q.x + q.sx * w, z = q.z + q.sz * w;
        pos[o * 3] = x;
        pos[o * 3 + 1] = waterHeight(this.level, x, z) + 0.06;
        pos[o * 3 + 2] = z;
        age[o] = q.end && i < n - 1 ? 99 : q.age;
        side[o] = s ? 1 : -1;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.aAge.needsUpdate = g.attributes.aSide.needsUpdate = true;
  }
}

/** Sand as the wind leaves it: long ripples that wander, damp patches, scattered shell, and grains that catch the sun. */
function sandMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNoise: shared.uNoise, uFbm: shared.uFbm });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uNoise, uFbm; varying vec3 vSand;
        // How high the ripples stand: rows across the wind, bent and broken up by the lie of the beach.
        float ripples(vec2 p) {
          float bend = texture2D(uFbm, p * 0.013).r * 34.0 + texture2D(uFbm, p * 0.06).r * 5.0, w = sin(p.y * 7.5 + p.x * 1.6 + bend);
          return (w * 0.5 + 0.5) * (1.0 - 0.45 * max(w, 0.0)) * smoothstep(0.34, 0.62, texture2D(uFbm, p * 0.021 + 0.4).r);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float away = length(vViewPosition), near = 1.0 - smoothstep(14.0, 60.0, away), close = 1.0 - smoothstep(4.0, 16.0, away);
        float damp = smoothstep(0.46, 0.66, texture2D(uFbm, vSand.xz * 0.009).r), broad = texture2D(uFbm, vSand.xz * 0.004 + 0.2).r;
        float grit = texture2D(uNoise, vSand.xz * 0.9).r, fine = texture2D(uNoise, vSand.xz * 0.23).r;
        diffuseColor.rgb *= vec3(1.08, 0.98, 0.86) * (0.84 + 0.34 * broad) * mix(vec3(1.0), vec3(0.8, 0.79, 0.8), damp * 0.8) * (1.0 + (grit - 0.5) * 0.16 * close + (fine - 0.5) * 0.07 * near);
        // Bits of shell.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.9, 0.84), step(0.988, texture2D(uNoise, floor(vSand.xz * 9.0) / 256.0).r) * smoothstep(0.42, 0.2, length(fract(vSand.xz * 9.0) - 0.5)) * near);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float e = 0.035, r0 = ripples(vSand.xz);
        vec2 tilt = (vec2(ripples(vSand.xz + vec2(e, 0.0)), ripples(vSand.xz + vec2(0.0, e))) - r0) / e;
        normal = normalize(normal - (viewMatrix * vec4(tilt.x, 0.0, tilt.y, 0.0)).xyz * 0.055 * near);`)
      .replace('#include <opaque_fragment>', `
        float spark = step(0.982, texture2D(uNoise, floor(vSand.xz * 28.0 + normalize(vViewPosition).xy * 6.0) / 256.0).r);
        outgoingLight += vec3(1.0, 0.94, 0.8) * spark * close * 0.5;
        #include <opaque_fragment>`);
  };
  return m;
}
/** Golden sand from the water's edge to the hut, with palms along it, and a headland with a lighthouse on it. */
function createBeach(level) {
  const g = new THREE.Group();
  const z0 = level.surf.to + 20, z1 = level.home.z - 220;
  const geo = new THREE.PlaneGeometry(420, z0 - z1, 84, 90).rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = [], wet = new THREE.Color('#a68a5a'), dry = new THREE.Color('#f2dcaa'), grass = new THREE.Color('#5c7f2c'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) + (z0 + z1) / 2;
    const ground = z > level.surf.to + 6 ? SEA - 1.2 - (z - level.surf.to) * 0.08 : profile(level, z);
    p.setXYZ(i, x, ground + Math.max(0, Math.abs(x) - 60) * 0.06, z);
    c.copy(wet).lerp(dry, smoothstep(level.surf.to + 2, level.surf.to - 40, z));
    // Up behind the beach it's all green.
    const inland = Math.max(Math.abs(x) - 44, level.home.z - 26 - z) + Math.sin(x * 0.21) * 3 + Math.sin(z * 0.17 + x * 0.05) * 4;
    c.lerp(grass, smoothstep(inland, 0, 12) * smoothstep(level.surf.to - 14 - z, 0, 14) * 0.9);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const sand = new THREE.Mesh(geo, sandMaterial());
  sand.receiveShadow = true;
  g.add(sand);
  const rng = createRng(17), high = (x, z) => profile(level, z) + Math.max(0, Math.abs(x) - 60) * 0.06;
  // Palms: thick up behind the beach, leaning out over the sand along its edges, none where he fights.
  const palms = [[], [], []], ferns = [];
  for (let i = 0; i < 900 && palms[0].length + palms[1].length + palms[2].length < 84; i++) {
    const x = (rng() - 0.5) * 190, z = level.surf.to - 22 - rng() * (level.surf.to - level.home.z + 60), edge = Math.max(Math.abs(x) - 25, level.home.z - 20 - z);
    if (edge < 0 || rng() > 0.35 + edge * 0.03) continue;
    palms[i % 3].push({ x, z, y: high(x, z) - 0.15, s: 0.75 + rng() * 0.55, turn: x > 0 ? Math.PI + (rng() - 0.5) * 2.2 : (rng() - 0.5) * 2.2 });
  }
  for (let i = 0; i < 260; i++) {
    const x = (rng() - 0.5) * 200, z = level.surf.to - 30 - rng() * (level.surf.to - level.home.z + 70);
    if (Math.max(Math.abs(x) - 34, level.home.z - 22 - z) > rng() * 14) ferns.push({ x, z, y: high(x, z) - 0.1, s: 0.3 + rng() * 0.45, turn: rng() * 6 });
  }
  const leaf = leafMaterial();
  palms.forEach((list, i) => g.add(scatter(palmGeometry(5 + i * 11, 8 + i * 1.6), leaf, list)));
  g.add(scatter(crownGeometry(createRng(3), { fronds: 11, pairs: 11 }), leaf, ferns, false));
  // The headland: an old lava flow run out to sea, green on top, and a red-roofed lighthouse looking out at the wave.
  const shape = { w: 190, h: 44, d: 300, flutes: 0.38, ribs: 9, sharp: 0.5 }, cliff = mountains(rng, [{ x: 172, y: -3, z: level.surf.to - 40, turn: 0, ...shape }], mountainMaterial('jungle'));
  cliff.receiveShadow = true;
  g.add(cliff);
  const tower = new THREE.Group();
  tower.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.1, 12, 18), new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.6 })));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.6, 18), new THREE.MeshStandardMaterial({ color: '#c0352b', roughness: 0.5 }));
  roof.position.y = 8.2;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.6, 14), new THREE.MeshBasicMaterial({ color: '#ffe9a8' }));
  lamp.position.y = 6.4;
  tower.add(roof, lamp);
  tower.position.set(150, 40, level.surf.to - 30);
  g.add(tower);
  return g;
}
const profile = (level, z) => {
  const pts = level.profile;
  let i = 0;
  while (i < pts.length - 2 && z < pts[i + 1][0]) i++;
  const [z0, h0] = pts[i], [z1, h1] = pts[i + 1];
  return lerp(h0, h1, smoothstep(z, z0, z1));
};

/** The island: steep green mountains, cut into ribs by the rain, that he sees from far out and rides in to; with an old crater at one end. */
function createIsland(level) {
  const rng = createRng(41), z = level.home.z, list = [];
  for (const [x, back, h, w, d, gap] of [[-60, 420, 400, 1500, 300, 44], [430, 300, 260, 900, 230, 34], [-420, 270, 230, 760, 200, 30], [60, 170, 95, 620, 130, 26]])
    list.push({ range: true, x, y: -4, z: z - back, h, w, d, gap, turn: 0 });
  // The old crater, out at the point.
  list.push({ x: -470, y: -4, z: z - 60, h: 95, w: 420, d: 300, turn: 0, flutes: 0.42, ribs: 15, sharp: 0.62, around: 130, up: 22 });
  return new Island(mountains(rng, list, mountainMaterial('jungle', { haze: '#a4d4ea', fade: 0.26 })), V(0, 0, z - 330));
}

export function createSurf(scene, source) {
  const level = buildWorld(source);
  const root = new THREE.Group();
  scene.add(root);
  const uniforms = { ...shared, uBreak: { value: 0 }, uSize: { value: 0 }, uBeach: { value: level.surf.to }, uFog: { value: FOG } };
  const dome = createDome(), face = new Face(level, uniforms), lip = new Lip(level, uniforms), shards = new Shards(340, { color: '#a07a4e', roughness: 0.9 }), trail = new Trail(level);
  const look = woodMaterial, ice = woodMaterial(), rng = createRng(29), island = createIsland(level);
  root.add(dome, face.mesh, face.sea, lip.mesh, trail.mesh, shards.mesh, createBeach(level), island.mesh);
  // The sandbar he starts on, with a couple of palms, before the wave comes.
  const floe = new THREE.Group(), bar = new THREE.Mesh(sandbarGeometry(9, 14), sandMaterial()), leaf = leafMaterial();
  bar.receiveShadow = true;
  floe.add(bar, scatter(palmGeometry(5, 7.5), leaf, [{ x: -6.2, y: -0.1, z: -4, s: 1, turn: 2.6 }, { x: -7, y: -0.1, z: -1.6, s: 0.72, turn: 4 }, { x: 6.8, y: -0.1, z: -5.5, s: 0.85, turn: 0.3 }]));
  floe.position.set(0, SEA + 0.02, 1);
  root.add(floe);

  // Driftwood riding the face.
  const blocks = new Map();
  for (const o of level.obstacles) {
    const m = new THREE.Mesh(driftwood(rng, o.r), ice);
    m.castShadow = true;
    root.add(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp });
  }
  const den = createHut(level.home, profile(level, level.home.z));
  root.add(den);

  root.add(new THREE.HemisphereLight('#d3eef8', '#5b8f78', 1.3));
  const sun = new THREE.DirectionalLight('#ffedc8', 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 120 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  const fill = new THREE.DirectionalLight('#9fd8e8', 1.1);
  root.add(sun, sun.target, fill, fill.target);

  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, level.halfWidth, 120 + i, { post: bamboo, material: woodMaterial() }));
  gates.forEach((g) => {
    g.group.position.y = profile(level, g.z) - 0.6;
    root.add(g.group);
  });
  const o = V(), cam = V();
  let clock = 0;
  return {
    root, gates, shards, ice, blocks, fog: DENSITY, fogColor: FOG, surf: true, above: [dome, face.mesh, face.sea, lip.mesh, trail.mesh, floe, island.mesh],
    warmIce: () => new THREE.Mesh(blocks.values().next().value.mesh.geometry, woodMaterial()),
    syncIce(world, dt) {
      clock += dt;
      syncBlocks(world, blocks, ice, dt, look);
      // Bobbing on the face, tipped with it.
      for (const b of blocks.values()) {
        if (!b.mesh.visible) continue;
        b.mesh.position.y = waterHeight(level, b.x, b.z) - 0.5 + Math.sin(clock * 1.3 + b.z) * 0.15;
        // Tipped with the face.
        b.mesh.rotation.x = Math.atan(waterHeight(level, b.x, b.z + 1) - waterHeight(level, b.x, b.z - 1)) * 0.5;
      }
      shards.update(dt, world);
    },
    /** The wave rolls in where the sim has it; where it's breaking is the sim's avalanche, which is what the break is. */
    syncSim(sim, dt = 1 / 60) {
      const a = sim.avalanche;
      level.crest = sim.level.crest;
      trail.update(sim.player, dt);
      uniforms.uBreak.value = a && waveSize(level, crestZ(level)) > SURF.breaks ? 1 : 0;
      uniforms.uSize.value = waveSize(level, crestZ(level)) / SURF.height;
      // Only a big wave throws a lip; a small one just spills.
      if (waveSize(level, crestZ(level)) > SURF.breaks) lip.place(sim.player.x, sim.player.z, clock);
      else lip.mesh.visible = false;
      face.place(sim.player.x, sim.player.z, cam);
    },
    beacon: den.userData.beacon,
    setPixelScale() {},
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      dome.position.copy(camera.position);
      cam.copy(camera.position);
      island.update(cam);
      sun.position.copy(focus).add(o.copy(SUN).multiplyScalar(60));
      sun.target.position.copy(focus);
      fill.position.copy(focus).add(o.set(-20, 12, 16));
      fill.target.position.copy(focus);
      gates.forEach((g) => g.update(dt));
    },
  };
}
