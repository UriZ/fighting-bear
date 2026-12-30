// The way down to the lake, as it looks: long blue swells of glacier ice with the evening in them, rings of fire to fly
// through, stars to catch, flags and pines along the edges. Its shape is in sim/glacier.js; the ice itself in lakeworld.js.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { glacierHalf } from '../sim/glacier.js';
import { landHeight } from '../sim/world.js';
import { Kit, cyl, hardMaterial, orb } from './arctic.js';
import { shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), o3 = new THREE.Object3D(), NONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** The ice, bank to bank, in lengths that can be left out when they're out of sight. */
export function glacierIce(level, material) {
  const g = new THREE.Group(), xs = [];
  for (let x = 0; x <= 46; x += 2) xs.push(x);
  xs.push(49, 53, 58, 65, 74, 86, 102, 124, 150);
  const cols = [...xs.slice(1).reverse().map((x) => -x), ...xs], N = cols.length, STEP = 1.75, LEN = 105, at = (x, z) => landHeight(level, x, z);
  for (let top = level.run.top + 70; top > 0; top -= LEN) {
    const pos = [], nor = [], idx = [], rows = Math.round(LEN / STEP), n = V();
    for (let i = 0; i <= rows; i++) {
      // Where the banks of the lake begin it goes on a little way, underneath them.
      const z = top - i * STEP, low = Math.max(0, 0.5 - z) * 0.35;
      for (const x of cols) {
        const zz = Math.max(z, level.shore + 1), h = at(x, zz);
        pos.push(x, h - low, zz);
        n.set(at(x - 0.4, zz) - at(x + 0.4, zz), 0.8, at(x, zz - 0.4) - at(x, zz + 0.4)).normalize();
        nor.push(n.x, n.y, n.z);
      }
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < N - 1; j++) {
      const a = i * N + j;
      idx.push(a, a + 1, a + N, a + 1, a + N + 1, a + N);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Pines in clumps, well back from the ice: it's the open plain that matters. */
export function glacierTrees(level) {
  const rng = createRng(23), out = [];
  for (let z = level.run.top + 40; z > 6; z -= 2.3)
    for (const s of [-1, 1]) {
      if (rng() > 0.3 + 0.75 * Math.max(0, Math.sin(z * 0.031 + s * 1.7))) continue;
      const x = s * (glacierHalf(level, z) + 6 + rng() ** 1.3 * 42), h = 6 + rng() ** 1.4 * 12;
      out.push({ x, y: landHeight(level, x, z) - 0.2, z, h, r: 0.07 + h * 0.021, seed: rng() });
    }
  return out;
}

const HOOP = new THREE.ShaderMaterial({
  fog: false, uniforms: { ...shared },
  vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vU; uniform float uTime; void main() { float run = smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(vU.x * 18.85 - uTime * 7.0)); gl_FragColor = vec4(mix(vec3(0.02, 0.4, 1.3), vec3(1.5, 0.32, 0.03), run), 1.0); }',
});
/** Rings of blue fire, the stars, and a line of flags down each side. */
export function createCourse(level) {
  const group = new THREE.Group(), { rings, stars } = level;
  const hoops = rings.map((r) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uK: { value: 1 } },
      vertexShader: 'varying vec2 vU; varying vec3 vN, vV; varying float vD; uniform float uK; void main() { vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec2 vU; varying vec3 vN, vV; varying float vD; uniform sampler2D uNoise; uniform float uTime, uK;
        void main() {
          float a = vU.x * 6.28318, f = pow(abs(dot(vN, vV)), 1.6);
          float n = texture2D(uNoise, vec2(vU.x * 0.5 + uTime * 0.02, vU.y * 0.12 - uTime * 0.03)).r, run = 0.5 + 0.5 * sin(a * 3.0 - uTime * 7.0);
          vec3 c = mix(vec3(0.1, 0.45, 1.0), vec3(1.0, 0.45, 0.12), run * 0.75) * (0.5 + n * 0.7) * f * 0.62;
          gl_FragColor = vec4(c * uK * smoothstep(2.0, 12.0, vD), 1.0);
        }`,
    });
    const g = new THREE.Group(), R = 3.7, hoop = new THREE.Mesh(new THREE.TorusGeometry(R, 0.15, 12, 72), mat), halo = new THREE.Mesh(new THREE.TorusGeometry(R, 0.42, 10, 72), mat);
    // Inside the glow, a solid hoop you can see against any sky.
    hoop.material = HOOP;
    g.add(hoop, halo);
    g.position.set(r.x, r.y, r.z);
    g.userData = { id: r.id, mat, gone: -1 };
    group.add(g);
    return g;
  });
  // Five points, a little fat, turning.
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.2 : 0.42;
    shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 2 }).translate(0, 0, -0.05);
  const star = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffc23a', emissive: '#ff9a1a', emissiveIntensity: 1.5, metalness: 0.5, roughness: 0.25 }), Math.max(1, stars.length));
  star.frustumCulled = false;
  const place = (t) => {
    stars.forEach((s, i) => {
      if (star.userData.got.has(s.id)) return star.setMatrixAt(i, NONE);
      o3.position.set(s.x, s.y + Math.sin(t * 2.4 + i) * 0.12, s.z);
      o3.rotation.set(0, t * 2.6 + i * 0.5, 0);
      o3.scale.setScalar(1.15);
      o3.updateMatrix();
      star.setMatrixAt(i, o3.matrix);
    });
    star.instanceMatrix.needsUpdate = true;
  };
  star.userData.got = new Set();
  group.add(star);
  // Flags, to see the speed by.
  const k = new Kit(), WOOD = { c: '#5b4030', r: 0.85 };
  for (let z = level.run.top - 30, i = 0; z > 30; z -= 24, i++) for (const s of [-1, 1]) {
    const x = s * (glacierHalf(level, z) - 1.5), y = landHeight(level, x, z), c = ['#e0342a', '#f3b02c', '#2f86d8'][i % 3];
    k.add('', cyl(0.05, 0.07, 3.4, 8), WOOD, [x, y + 1.6, z]);
    k.add('', orb(0.1, 10), { c: '#ffd27a', e: 1 }, [x, y + 3.36, z]);
    const cloth = new THREE.BufferGeometry(), p = [0, 0, 0, 0, -0.8, 0, -s * 1.35, -0.4, 0.2];
    cloth.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...p.slice(0, 3), ...p.slice(6), ...p.slice(3, 6)], 3));
    cloth.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
    cloth.setIndex([0, 1, 2, 3, 4, 5]);
    cloth.computeVertexNormals();
    k.add('', cloth, { c, r: 0.8 }, [x, y + 3.2, z]);
  }
  const flags = new THREE.Mesh(k.build(), hardMaterial({ frost: 0.05, hot: 2 }).material);
  flags.castShadow = true;
  group.add(flags);
  return {
    group,
    take(kind, id) { if (kind === 'star') star.userData.got.add(id); else { const h = hoops.find((g) => g.userData.id === id); if (h) h.userData.gone = 0; } },
    fill() { star.userData.got.clear(); for (const h of hoops) (h.userData.gone = -1), (h.visible = true), h.scale.setScalar(1), (h.userData.mat.uniforms.uK.value = 1); },
    update(dt, t) {
      place(t);
      hoops.forEach((h, i) => {
        const u = h.userData;
        if (u.gone >= 0) {
          // Flown through: it bursts outwards.
          u.gone += dt;
          h.scale.setScalar(1 + u.gone * 5);
          u.mat.uniforms.uK.value = Math.max(0, 1 - u.gone * 2.6);
          h.visible = u.gone < 0.4;
        } else h.scale.setScalar(1 + 0.03 * Math.sin(t * 5 + i));
      });
    },
  };
}
