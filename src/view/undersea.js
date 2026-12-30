// What is down there when he dives in from above: the sea floor with kelp and rocks, fish, bubbles, the great
// undersides of the icebergs, and the surface seen from below. One of these serves every level with open water,
// and it goes with the camera: things stand where they stand, but only those near him are ever drawn.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { bedHeight, onShelf, shelfBed } from '../sim/plunge.js';
import { surfaceAt } from '../sim/world.js';
import { SWAY, createMotes, createShoals, fogged, kelpGeometry, litMaterial, rockMaterial, sandMaterial, shaftMaterial } from './deepworld.js';
import { HOLES, NOISE, breakage, iceMaterial } from './environment.js';
import { bergGeometry } from './berg.js';
import { shared } from './materials.js';
import { RIPPLES } from './water.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The colour of the water, of the sky through it, and of the low sun: a moonlit strait, a sunset, a bright day. */
const LOOKS = {
  night: { water: '#0b4560', sky: [0.35, 1.0, 0.95], sun: [0.5, 0.75, 0.8] },
  sunset: { water: '#1a5468', sky: [1.0, 0.8, 0.66], sun: [1.6, 0.9, 0.45] },
  day: { water: '#1b7384', sky: [0.85, 1.05, 1.1], sun: [1.3, 1.2, 1.0] },
};
export const DENSE = 0.021;
const HALF = 72, N = 80, CELL = 9, REACH = 7; // the sea floor drawn, and how many cells of plants round him
const KEELS = 36;

/** A number from 0 to 1 that is always the same for the same place. */
const hash = (i, j, k) => {
  const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

function surfaceMaterial(look) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared, ...fogged, uSky: { value: V() }, uSun: { value: V() }, uToSun: { value: V(0.3, 0.8, -0.5).normalize() }, uHoles: breakage.uHoles },
    vertexShader: 'attribute float aIce; varying float vIce; varying vec3 vW; void main() { vIce = aIce; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying float vIce; varying vec3 vW; uniform float uTime, uDense; uniform vec3 uFog, uSky, uSun, uToSun; ${NOISE} ${RIPPLES} ${HOLES}
      void main() {
        vec3 d = vW - cameraPosition; float far = length(d); vec3 dir = d / max(far, 0.01);
        vec3 r = ripples(vW.xz, dFdx(vW.xz), dFdy(vW.xz));
        // Straight up you see out; at a slant the surface is a mirror of the deep, broken up by the ripples.
        float up = dir.y + (r.y * dir.x + r.z * dir.z) * 0.55;
        float through = smoothstep(0.42, 0.74, up);
        vec3 deep = uFog * (0.75 + 1.1 * r.x) + uFog * caustic(vW.xz * 0.5) * 2.2;
        vec3 sky = uSky * (0.62 + 0.5 * r.x);
        vec3 bent = normalize(dir + vec3(r.y, 0.0, r.z) * 0.3);
        sky += uSun * (pow(clamp(dot(bent, uToSun), 0.0, 1.0), 60.0) * 2.4 + pow(clamp(dot(dir, uToSun), 0.0, 1.0), 6.0) * 0.35);
        vec3 c = mix(deep, sky, through);
        if (vIce > 0.01) {
          // The thick ice from below: scalloped, veined with old cracks, glowing where the snow on top is thin; and the
          // holes in it, bright as windows.
          vec2 q = vW.xz; float edge = holeEdge(q);
          float lumps = fbm(q * 0.35), fine = fbm(q * 1.3 + 7.0);
          float vein = 1.0 - smoothstep(0.0, 0.05, abs(noise(q * 0.45 + fine * 1.4) - 0.5)), hair = 1.0 - smoothstep(0.0, 0.035, abs(noise(q * 1.1 + lumps * 2.0 + 30.0) - 0.5));
          vec3 ice = mix(uFog * 1.1, uFog * 1.3 + uSky * 0.26, smoothstep(0.3, 0.7, lumps)) * (0.8 + 0.45 * fine) + uSky * (vein * 0.26 + hair * 0.1);
          ice += uSky * (0.75 * exp(-max(edge, 0.0) * 1.1) + 0.12 * exp(-max(edge, 0.0) * 0.25));
          vec3 day = uSky * (0.95 + 0.7 * r.x) + 0.1;
          c = mix(c, mix(day, ice, smoothstep(-0.12, 0.08, edge)), smoothstep(0.2, 0.7, vIce));
        }
        gl_FragColor = vec4(mix(uFog, c, exp(-pow(far * uDense * 0.8, 2.0))), 1.0);
      }`,
  });
}

/** Flat grid of (n + 1)² points, `half` to each side, its heights filled in later. */
function grid(n, half) {
  const g = new THREE.PlaneGeometry(half * 2, half * 2, n, n).rotateX(-Math.PI / 2);
  g.attributes.position.setUsage(THREE.DynamicDrawUsage);
  return g;
}

export class Undersea {
  constructor(scene) {
    const rng = createRng(77), root = (this.root = new THREE.Group());
    root.visible = false;
    scene.add(root);
    this.bed = new THREE.Mesh(grid(N, HALF), sandMaterial());
    this.bed.receiveShadow = true;
    this.top = new THREE.Mesh(grid(40, HALF), surfaceMaterial());
    this.top.geometry.setAttribute('aIce', new THREE.BufferAttribute(new Float32Array(this.top.geometry.attributes.position.count), 1).setUsage(THREE.DynamicDrawUsage));
    const dome = (this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(300, 20, 14),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: fogged,
        vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec3 vD; uniform vec3 uFog; void main() { float h = normalize(vD).y; gl_FragColor = vec4(uFog * (1.0 + 0.6 * smoothstep(0.0, 0.8, h) - 0.75 * smoothstep(0.0, -0.6, h)), 1.0); }',
      }),
    ));
    dome.renderOrder = -10;
    const cells = (REACH * 2 + 1) ** 2, many = (geo, mat, n) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return m;
    };
    const kelp = litMaterial('kelp', { side: THREE.DoubleSide, color: '#ffffff', emissive: '#0c3a24', emissiveIntensity: 0.6 },
      'diffuseColor.rgb = mix(vec3(0.05, 0.16, 0.07), vec3(0.42, 0.62, 0.16), vH) * (0.7 + 0.6 * noise(vW.xz * 2.0));', { vertex: SWAY, light: 1.4 });
    this.kelp = many(kelpGeometry(), kelp, cells * 4);
    this.rocks = many(bergGeometry(rng, 1.6, 1, 1.3, 0.6), rockMaterial(), cells);
    this.keels = many(bergGeometry(rng, 1, 1, 1, 0.42), iceMaterial({ flat: true, snowLine: 9, tint: 0.9 }), KEELS);
    this.shafts = many(new THREE.CylinderGeometry(1.1, 2.6, 16, 18, 1, true), shaftMaterial('#9ff5f0', 0.3), 9);
    this.shafts.renderOrder = 40;
    this.shoals = createShoals([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]);
    this.motes = createMotes({ halfWidth: 1, ceiling: 1, home: { z: 0 } }, { vents: 0 });
    root.add(dome, this.bed, this.top, this.rocks, this.kelp, this.keels, this.shafts, this.shoals, this.motes);
    for (const m of root.children) m.frustumCulled = false;
    this.fogColor = new THREE.Color();
    this.at = '';
  }
  /** For a new level: which sea it is. */
  setLevel(env, kind) {
    const look = (this.look = LOOKS[env.surf ? 'day' : env.sea ? 'sunset' : 'night']);
    this.fogColor.set(look.water);
    const u = this.top.material.uniforms;
    u.uSky.value.set(...look.sky);
    u.uSun.value.set(...look.sun);
    this.iced = '';
    this.flat = kind === 'slope'; // the wave rolls over a floor of its own
    this.at = '';
  }
  setPixelScale(h) {
    this.motes.material.uniforms.uScale.value = h;
  }
  /** `below`: is he under the ice he walks on, where what looks like land has water beneath it? */
  floorAt(level, x, z, below = false) {
    if (below && onShelf(level, x, z)) return shelfBed(level, x, z);
    return this.flat ? -13 + Math.sin(x * 0.16) * Math.cos(z * 0.13) * 0.8 : bedHeight(level, x, z);
  }
  show(on) {
    if (on === this.root.visible) return;
    this.root.visible = on;
    this.at = '';
    // These colours are shared with the level under the ice, which sets its own back.
    if (on) {
      fogged.uFog.value = this.fogColor;
      fogged.uDense.value = DENSE;
    }
  }
  /** Lay out whatever is near `x`, `z`: called again each time he has moved on a cell. */
  stock(level, x, z, seaY, below) {
    const ci = Math.round(x / CELL), cj = Math.round(z / CELL), key = `${ci},${cj},${level.obstacles.length},${below && level.holes.map((h) => h.id)}`;
    if (key === this.at) return;
    this.at = key;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = V(), s = V();
    const put = (mesh, i, px, py, pz, rx, ry, rz, sx, sy, sz) => mesh.setMatrixAt(i, m.compose(at.set(px, py, pz), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz)));
    // The floor, moved in whole steps of its own mesh so it doesn't shimmer.
    const step = (HALF * 2) / N, ox = Math.round(x / step) * step, oz = Math.round(z / step) * step, bed = this.bed.geometry, p = bed.attributes.position;
    this.bed.position.set(ox, 0, oz);
    for (let i = 0; i < p.count; i++) p.setY(i, this.floorAt(level, ox + p.getX(i), oz + p.getZ(i), below));
    p.needsUpdate = true;
    bed.computeVertexNormals();
    let k = 0, r = 0;
    for (let i = ci - REACH; i <= ci + REACH; i++)
      for (let j = cj - REACH; j <= cj + REACH; j++) {
        const h = (n) => hash(i, j, n);
        const rx = (i + h(1) - 0.5) * CELL, rz = (j + h(2) - 0.5) * CELL, ry = this.floorAt(level, rx, rz, below), size = ry > -3.5 ? 0 : 0.8 + h(3) ** 3 * 4;
        put(this.rocks, r++, rx, ry - size * 0.3, rz, h(4) * 0.5, h(5) * 6.3, h(6) * 0.5, size, size * (0.6 + h(7) * 0.9), size);
        // Kelp grows in clumps, here and there.
        const clump = h(8) < 0.42;
        for (let n = 0; n < 4; n++) {
          const kx = (i + h(9) - 0.5) * CELL + (h(10 + n) - 0.5) * 3, kz = (j + h(14) - 0.5) * CELL + (h(20 + n) - 0.5) * 3, ky = this.floorAt(level, kx, kz, below);
          const tall = clump && ky < -4 ? Math.min((4 + h(30) * 5) * (0.6 + h(40 + n) * 0.6), -ky - 2) : 0;
          put(this.kelp, k++, kx, ky - 0.2, kz, 0, h(50 + n) * 6.3, 0, tall, tall, tall);
        }
      }
    // Ice is mostly under water: a keel below every berg that floats, deeper the bigger it is.
    const near = level.obstacles.filter((o) => o.kind !== 'case' && surfaceAt(level, o.x, o.z).kind === 'water').map((o) => [Math.hypot(o.x - x, o.z - z), o]).filter((o) => o[0] < 70).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < KEELS; i++) {
      const o = this.flat ? null : near[i]?.[1], wide = o ? o.r * 2.35 : 0;
      const deep = o ? (o.kind === 'cover' ? 1.2 : Math.min(9, 2.5 + o.r * 0.9)) : 0;
      put(this.keels, i, o?.x ?? 0, (o ? seaY(o.x, o.z) : 0) - 0.7, o?.z ?? 0, Math.PI, (o?.x ?? 0) * 3, 0, wide, deep, wide);
    }
    for (let i = 0; i < 9; i++) {
      if (below) {
        // Under the thick ice, light only comes in by the holes.
        const h = level.holes.at(-1 - i), wide = h ? h.r * 0.85 : 0;
        put(this.shafts, i, h?.x ?? 0, -7.5, h?.z ?? 0, 0.06, 0, 0.08, wide, h ? 1 : 0, wide);
        continue;
      }
      const a = Math.floor(i / 3) - 1, b = (i % 3) - 1, gx = Math.round(x / 22) + a, gz = Math.round(z / 22) + b;
      put(this.shafts, i, (gx + hash(gx, gz, 1) * 0.7) * 22, -7.5, (gz + hash(gx, gz, 2) * 0.7) * 22, 0.12, 0, 0.18, 1, 1, 1);
    }
    this.shoals.children.forEach((f, i) => {
      const a = i & 1, b = i >> 1, gx = Math.floor(x / 34) + a, gz = Math.floor(z / 34) + b, fx = (gx + hash(gx, gz, 3) * 0.6) * 34, fz = (gz + hash(gx, gz, 4) * 0.6) * 34;
      f.material.uniforms.uAt.value.set(fx, Math.min(-3.4, this.floorAt(level, fx, fz, below) + 3.5), fz);
    });
    for (const o of [this.kelp, this.rocks, this.keels, this.shafts]) o.instanceMatrix.needsUpdate = true;
  }
  /** `seaY` gives the height of the water, `focus` is him. */
  update(level, camera, focus, seaY, below = false) {
    if (!this.root.visible) return;
    const { x, z } = camera.position;
    this.stock(level, x, z, seaY, below);
    this.dome.position.copy(camera.position);
    const step = (HALF * 2) / 40, ox = Math.round(x / step) * step, oz = Math.round(z / step) * step, p = this.top.geometry.attributes.position;
    this.top.position.set(ox, 0, oz);
    const ice = this.top.geometry.attributes.aIce, moved = `${ox},${oz},${below}`;
    for (let i = 0; i < p.count; i++) p.setY(i, seaY(ox + p.getX(i), oz + p.getZ(i)));
    p.needsUpdate = true;
    if (moved !== this.iced) {
      this.iced = moved;
      for (let i = 0; i < ice.count; i++) ice.setX(i, below && onShelf(level, ox + p.getX(i), oz + p.getZ(i)) ? 1 : 0);
      ice.needsUpdate = true;
    }
    this.shoals.userData.bear.value.copy(focus);
  }
}
