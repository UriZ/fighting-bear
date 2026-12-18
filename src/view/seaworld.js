// Iceberg Alley: a rolling sea at golden hour, lined with icebergs.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';
import { WAVES, courseX, laneHalf, seaHeight } from '../sim/sea.js';
import { buildWorld } from '../sim/world.js';
import { WHALE } from '../sim/tuning.js';
import { Gate, HOLES, NOISE, Shards, bergGeometry, breakage, createDen, createFloes, createTerrain, iceMaterial, syncBlocks } from './environment.js';
import { compact, glow, shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FOG = new THREE.Color('#b58d8c');
const DENSITY = 0.0062;
const SUN = V(0.3, 0.17, -0.94).normalize();
const DROPS = 10; // falling blocks of ice that can be drawn at once
const f = (n) => n.toFixed(4);

const SKY = /* glsl */ `
  const vec3 SUN = vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)});
  vec3 skyColor(vec3 d, float t, bool rich) {
    float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0);
    vec3 c = mix(vec3(0.86, 0.46, 0.27), vec3(0.42, 0.3, 0.42), smoothstep(0.0, 0.2, h));
    c = mix(c, vec3(0.1, 0.2, 0.38), smoothstep(0.12, 0.5, h));
    c = mix(c, vec3(0.03, 0.08, 0.2), smoothstep(0.45, 1.0, h));
    c = mix(c, vec3(0.46, 0.36, 0.45), (1.0 - smoothstep(0.0, 0.3, h)) * smoothstep(0.1, -0.7, dot(normalize(d.xz + 1e-4), normalize(SUN.xz))) * 0.8);
    c += vec3(1.0, 0.45, 0.14) * pow(s, 6.0) * 0.45 + vec3(1.0, 0.72, 0.35) * pow(s, 60.0) * 0.6;
    if (rich) {
      // Long streaks of cloud, lit from underneath.
      vec2 p = d.xz / (d.y + 0.12);
      float n = fbm(p * vec2(0.5, 1.3) + t * 0.006) * 0.65 + fbm(p * vec2(1.6, 3.6) - t * 0.004) * 0.35;
      float m = smoothstep(0.5, 0.72, n) * smoothstep(0.015, 0.1, h);
      vec3 lit = mix(vec3(0.42, 0.27, 0.36), vec3(1.15, 0.55, 0.36), smoothstep(0.75, 0.5, n) * (0.45 + 0.55 * pow(s, 2.0)));
      c = mix(c, lit, m * 0.85);
    }
    c += vec3(1.0, 0.86, 0.6) * smoothstep(0.9986, 0.9992, s) * 4.0;
    return c;
  }`;
/** The same waves as the sim's, with their slope, as GLSL: `vec3(height, d/dx, d/dz)`. */
const seaGLSL = (level) => {
  const s = level.swell;
  return /* glsl */ `uniform float uClock; uniform vec4 uRing;
  float rough(float z) {
    return smoothstep(0.0, 1.0, (${f(s.from)} - z) / 70.0) * smoothstep(0.0, 1.0, (z - ${f(s.to)}) / 60.0)
      * mix(1.0, ${f(s.arena)}, smoothstep(0.0, 1.0, (${f(s.calm + 50)} - z) / 50.0));
  }
  vec3 sea(vec2 p) {
    vec3 o = vec3(0.0); float a;
    ${WAVES.map(([A, kx, kz, w, ph]) => `a = ${f(kx)} * p.x + ${f(kz)} * p.y + ${f(w)} * uClock + ${f(ph)}; o += ${f(A)} * vec3(sin(a), cos(a) * ${f(kx)}, cos(a) * ${f(kz)});`).join('\n    ')}
    o *= rough(p.y);
    // The wall of water running out from where the whale fell.
    if (uRing.w > 0.0) {
      vec2 d = p - uRing.xy; float l = length(d) + 1e-3, k = (l - uRing.z) / 1.25, b = 1.7 * uRing.w * exp(-k * k);
      o += b * vec3(1.0, -2.0 * k / 1.25 * d / l);
    }
    return o;
  }`;
};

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

/** A sheet that follows the camera, fine close by and coarse far off. */
function createWater(level, clock, marks) {
  const N = 150, axis = Array.from({ length: N + 1 }, (_, i) => {
    const k = (i / N) * 2 - 1;
    return Math.sign(k) * (Math.abs(k) * 55 + Math.abs(k) ** 6 * 620);
  });
  const pos = [], idx = [];
  for (const z of axis) for (const x of axis) pos.push(x, 0, z);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const a = i * (N + 1) + j;
      idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const floes = level.floes.map((o) => V(o.x, o.z, o.r));
  if (!floes.length) floes.push(V(0, 0, -50)); // the shader needs at least one
  const m = new THREE.ShaderMaterial({
    uniforms: { ...shared, uClock: clock, uFloes: { value: floes }, uHoles: breakage.uHoles, uFog: { value: FOG }, ...marks },
    vertexShader: `varying vec3 vW; ${seaGLSL(level)} void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.y += sea(w.xz).x; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime; uniform vec3 uFloes[${floes.length}]; uniform vec3 uFog; uniform vec4 uShade, uWarn, uDrops[${DROPS}]; ${NOISE} ${SKY} ${HOLES} ${seaGLSL(level)}
      float chop(vec2 p) { return fbm(p * 0.42 + vec2(uTime * 0.16, uTime * 0.11)) * 0.75 + noise(p * 1.9 - vec2(uTime * 0.5, uTime * 0.3)) * 0.2; }
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW), e = 0.09 + dist * 0.004;
        float h0 = chop(vW.xz);
        vec2 g = vec2(chop(vW.xz + vec2(e, 0.0)) - h0, chop(vW.xz + vec2(0.0, e)) - h0) / e;
        vec3 s = sea(vW.xz);
        vec3 N = normalize(vec3(-g.x * 0.5 - s.y * 1.0, 1.0, -g.y * 0.5 - s.z * 1.0));
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        float F = 0.04 + 0.96 * pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 4.0);
        float edge = 9.0;
        for (int i = 0; i < ${floes.length}; i++) edge = min(edge, length(vW.xz - uFloes[i].xy) - uFloes[i].z);
        float hole = holeEdge(vW.xz); if (hole < 0.0) edge = min(edge, 0.25 - hole);
        // Light shines through the tops of the waves.
        float crest = clamp(s.x * 0.28 + 0.35, 0.0, 1.0);
        vec3 body = mix(vec3(0.004, 0.04, 0.075), vec3(0.02, 0.17, 0.2), h0 * 0.6 + crest * 0.5);
        body += vec3(0.05, 0.42, 0.4) * (exp(-max(edge, 0.0) * 0.95) * 0.7 + pow(crest, 3.0) * 0.28 * rough(vW.z));
        vec3 c = mix(body, skyColor(R, uTime, false), F * 0.85);
        float foam = smoothstep(0.75, 0.0, edge + (h0 - 0.5) * 1.6 + sin(uTime * 1.3) * 0.1) * 0.45;
        foam += smoothstep(0.72, 0.82, h0 + noise(vW.xz * 3.0) * 0.12) * 0.2;
        float cap = fbm(vW.xz * 1.3 + vec2(0.0, uTime * 0.3)) + s.x * 0.09;
        foam += smoothstep(0.68, 0.86, cap) * rough(vW.z) * 0.55;
        // White water breaking along the tops of the big swells.
        foam += smoothstep(1.75, 2.35, s.x + noise(vW.xz * 1.7 + uTime * 0.4) * 0.35) * 0.4;
        if (uRing.w > 0.0) foam += uRing.w * smoothstep(2.2, 0.3, abs(length(vW.xz - uRing.xy) - uRing.z)) * (0.45 + 0.6 * h0);
        // Something enormous underneath.
        float under = 0.0;
        if (uShade.w > 0.0) {
          under = uShade.w * smoothstep(uShade.z * 1.25, uShade.z * 0.45, length(vW.xz - uShade.xy) + (h0 - 0.5) * 3.0);
          c = mix(c, vec3(0.0, 0.008, 0.018), under * 0.88);
          foam *= 1.0 - under * 0.8;
        }
        c = mix(c, vec3(0.92, 0.82, 0.78), clamp(foam, 0.0, 1.0));
        float alarm = 0.0;
        if (uWarn.w > 0.0) {
          float d = length(vW.xz - uWarn.xy) / uWarn.z;
          alarm = smoothstep(0.07, 0.0, abs(d - 0.96)) * 1.5 + step(d, uWarn.w * 0.96) * (0.2 + 0.4 * smoothstep(uWarn.w * 0.6, uWarn.w, d));
        }
        for (int i = 0; i < ${DROPS}; i++) {
          if (uDrops[i].w <= 0.0) continue;
          float d = length(vW.xz - uDrops[i].xy) / uDrops[i].z;
          alarm = max(alarm, smoothstep(0.1, 0.0, abs(d - 0.94)) * 1.2 + step(d, uDrops[i].w * 0.94) * 0.35);
        }
        float glint = max(dot(R, SUN), 0.0);
        c += (pow(glint, 260.0) * 2.6 + pow(glint, 30.0) * 0.28) * vec3(1.0, 0.66, 0.34);
        c += alarm * vec3(1.5, 0.16, 0.06) * (0.8 + 0.2 * sin(uTime * 22.0));
        gl_FragColor = vec4(mix(c, uFog, 1.0 - exp(-pow(dist * ${f(DENSITY)}, 2.0))), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.y = -0.12;
  mesh.frustumCulled = false;
  return mesh;
}

/** Floating ramps: each rides the swell as one piece. Built from the sim's own curve. */
function createRamps(level) {
  const ice = iceMaterial({ flat: true, snowLine: 0.97 }), arrow = glow('#ff9a3c', 1.7), edge = glow('#5fe0ff', 1.8);
  arrow.side = edge.side = THREE.DoubleSide;
  return level.ramps.map((r) => {
    const g = new THREE.Group(), N = 10, pos = [], idx = [];
    const top = (x, t) => [x, r.h * (0.35 * t + 0.65 * t * t) + 0.02, -t * r.len];
    for (let i = 0; i <= N; i++)
      for (const s of [-1, 1]) {
        const p = top((s * r.w) / 2, i / N);
        pos.push(...p, p[0] + s * 0.35, -2, p[2]);
      }
    for (let i = 0; i < N; i++) {
      const a = i * 4, b = a + 4;
      idx.push(a, a + 2, b, a + 2, b + 2, b, a, b, a + 1, b, b + 1, a + 1, a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);
    }
    const e = N * 4;
    idx.push(e, e + 2, e + 1, e + 2, e + 3, e + 1);
    const mesh = (pts, ix, mat) => {
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      q.setIndex(ix);
      q.computeVertexNormals();
      const m = new THREE.Mesh(q, mat);
      m.receiveShadow = true;
      g.add(m);
    };
    mesh(pos, idx, ice);
    const up = ([x, y, z]) => [x, y + 0.05, z];
    const strip = (pts, m) => mesh(pts.flatMap(up), [0, 1, 2, 2, 1, 3], m);
    for (const t of [0.25, 0.5, 0.75])
      for (const s of [-1, 1]) strip([top(0, t + 0.1), top(0, t + 0.17), top(s * r.w * 0.3, t - 0.03), top(s * r.w * 0.3, t + 0.04)], arrow);
    strip([top(-r.w / 2, 0.97), top(-r.w / 2, 1), top(r.w / 2, 0.97), top(r.w / 2, 1)], edge);
    compact(g);
    g.position.set(courseX(level, r.z) + r.x, 0, r.z);
    g.userData.mid = r.z - r.len / 2;
    return g;
  });
}

/** An arch the sea has cut through a berg, hung with icicles. */
function createArch(level, z, rng, ice) {
  const g = new THREE.Group(), x = courseX(level, z), span = laneHalf(level, z) + 4.5, high = 12 + rng() * 3;
  const chunk = (a, r, w, h, d) => {
    const m = new THREE.Mesh(bergGeometry(rng, w, h, d, 0.8), ice);
    m.position.set(Math.cos(a) * span * r, Math.sin(a) * high * r - h * 0.35, (rng() - 0.5) * 1.5);
    m.rotation.set((rng() - 0.5) * 0.4, rng() * 6, (rng() - 0.5) * 0.4);
    g.add(m);
  };
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI, side = Math.abs(Math.cos(a));
    chunk(a, 1, 6 + side * 3, 4.5 + side * 3.5, 7 + rng() * 2);
    chunk(a + 0.08, 1.16, 5 + side * 4, 4 + side * 3, 6);
  }
  for (let i = 0; i < 26; i++) {
    const a = 0.35 + rng() * 2.4, L = 0.8 + rng() ** 2 * 3.4;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.14 + L * 0.06, L, 5), ice);
    m.position.set(Math.cos(a) * span, Math.sin(a) * high - 2.1 - L / 2, (rng() - 0.5) * 6);
    m.rotation.x = Math.PI;
    g.add(m);
  }
  const out = compact(g);
  out.children[0].castShadow = true;
  out.position.set(x, 0, z);
  return out;
}

/** Gulls wheeling over the lane, flapped by the shader. */
function createGulls(level) {
  const pos = [], bend = [], idx = [];
  const tri = (pts) => pts.forEach(([x, y, z, b]) => (idx.push(pos.length / 3), pos.push(x, y, z), bend.push(b)));
  for (const s of [-1, 1]) {
    tri([[0, 0, 0.18, 0], [s * 0.55, 0, 0.2, 0.5], [0, 0, -0.16, 0]]);
    tri([[s * 0.55, 0, 0.2, 0.5], [s * 0.5, 0, -0.06, 0.5], [0, 0, -0.16, 0]]);
    tri([[s * 0.55, 0, 0.2, 0.5], [s * 1.25, 0, -0.12, 1], [s * 0.5, 0, -0.06, 0.5]]);
    tri([[0, 0.05, 0.42, 0], [s * 0.1, 0, 0, 0], [0, 0, -0.5, 0]]);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aB', new THREE.Float32BufferAttribute(bend, 1));
  geo.setIndex(idx);
  const n = 70, seed = new Float32Array(n * 4), rng = createRng(4);
  for (let i = 0; i < n; i++) {
    const z = -20 + rng() * (level.home.z + 40);
    seed.set([courseX(level, z) + (rng() - 0.5) * 24, 9 + rng() * 10, z, rng() * 6.28], i * 4);
  }
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared, uFog: { value: FOG } },
    vertexShader: `attribute float aB; attribute vec4 aS; uniform float uTime; varying float vD, vB;
      void main() {
        float r = 5.0 + 4.0 * fract(aS.w * 3.7), a = aS.w + uTime * 5.5 / r, flap = sin(uTime * 7.0 + aS.w * 20.0) * smoothstep(-0.2, 0.6, sin(uTime * 0.7 + aS.w * 5.0));
        vec3 p = position; p.y += aB * (0.12 + flap * 0.5); p.y += p.x * 0.35;
        vec3 fw = vec3(-sin(a), 0.0, cos(a)), rt = vec3(fw.z, 0.0, -fw.x);
        vec3 w = aS.xyz + vec3(cos(a) * r, sin(uTime * 0.5 + aS.w * 9.0), sin(a) * r) + rt * p.x + vec3(0.0, p.y, 0.0) + fw * p.z;
        vec4 mv = viewMatrix * vec4(w, 1.0); vD = length(mv.xyz); vB = aB; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vD, vB; uniform vec3 uFog; void main() { vec3 c = mix(vec3(0.9, 0.82, 0.78), vec3(0.16, 0.15, 0.2), smoothstep(0.75, 0.95, vB)); gl_FragColor = vec4(mix(c, uFog, 1.0 - exp(-pow(vD * ${f(DENSITY)}, 2.0))), 1.0); }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  return mesh;
}

export function createSea(scene, source) {
  const level = buildWorld(source);
  const root = new THREE.Group();
  scene.add(root);
  const clock = { value: 0 }, rng = createRng(23);
  const dome = createDome(), marks = { uRing: { value: new THREE.Vector4() }, uShade: { value: new THREE.Vector4() }, uWarn: { value: new THREE.Vector4() }, uDrops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4()) } }, water = createWater(level, clock, marks), floes = createFloes(level), shards = new Shards();
  const look = { flat: true, snowLine: 0.58 }, ice = iceMaterial(look);
  root.add(dome, water, createTerrain(level), floes, shards.mesh, createGulls(level));
  const ramps = createRamps(level);
  if (ramps.length) root.add(...ramps);
  for (const a of level.arches) root.add(createArch(level, a.z, rng, ice));

  const blocks = new Map(), bobbing = [];
  for (const o of level.obstacles) {
    const g = new THREE.Group(), cover = o.kind === 'cover';
    const berg = (x, y, z, w, h, d, taper) => {
      const m = new THREE.Mesh(bergGeometry(rng, w, h, d, taper), ice);
      m.position.set(x, y, z);
      m.rotation.y = rng() * 6;
      g.add(m);
    };
    berg(0, 0, 0, o.w, o.h, o.d, cover ? 0.7 : 0.45 + rng() * 0.35);
    if (cover) for (let i = 0; i < 3; i++) berg(Math.cos(i * 2.2) * o.r, 0.1, Math.sin(i * 2.2) * o.r, 0.9, 0.8, 0.8, 0.6);
    else berg(-(Math.sign(o.x) || 1) * 1.2, 0.1, rng() * 4 - 2, o.w * 0.7, o.h * (0.3 + rng() * 0.35), o.d * 0.8, 0.6);
    const m = compact(g).children[0];
    m.position.set(o.x, -1.4, o.z);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    blocks.set(o.id, { mesh: m, x: o.x, z: o.z, shake: 0, hp: o.maxHp });
    if (cover) bobbing.push([m, o]);
  }
  const spear = bergGeometry(createRng(8), 1.5, 5, 1.5, 0.75).rotateX(Math.PI);
  const drops = Array.from({ length: DROPS }, () => {
    const m = new THREE.Mesh(spear, ice);
    m.visible = false;
    m.castShadow = true;
    root.add(m);
    return m;
  });
  let shade = 0;
  // Mountains of ice on the horizon.
  const far = new THREE.Group();
  for (let z = 60; z > level.home.z - 420; z -= 38)
    for (const s of [-1, 1]) {
      const h = 16 + rng() ** 2 * 58, m = new THREE.Mesh(bergGeometry(rng, h * (1 + rng()), h, h, 0.3 + rng() * 0.4), ice);
      m.position.set(s * (75 + h * 0.8 + rng() * 120), -2, z + rng() * 25);
      m.rotation.y = rng() * 6;
      far.add(m);
    }
  root.add(compact(far));
  const den = createDen(level.home, 0.6);
  root.add(den);

  root.add(new THREE.HemisphereLight('#c9b6d8', '#35606e', 1.35));
  const sun = new THREE.DirectionalLight('#ffb978', 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  const fill = new THREE.DirectionalLight('#a9d4ff', 1.5), pink = new THREE.DirectionalLight('#ff7a9a', 0.5);
  root.add(sun, sun.target, fill, fill.target, pink, pink.target);

  const gates = level.encounters.map((e, i) => new Gate(e.gateZ, laneHalf(level, e.gateZ), 90 + i));
  gates.forEach((g) => root.add(g.group));
  const ground = breakage.walls(root), o = V();
  return {
    root, gates, shards, ice, blocks, fog: DENSITY, fogColor: FOG, sea: true,
    warmIce: () => new THREE.Mesh(blocks.get(1).mesh.geometry, iceMaterial(look)),
    syncIce(world, dt) {
      clock.value = world.clock;
      breakage.sync(world, floes, water, ground);
      syncBlocks(world, blocks, ice, dt, look);
      for (const [m, b] of bobbing) {
        m.position.y = seaHeight(world, b.x, b.z) - 0.55;
        m.rotation.z = Math.sin(world.clock * 0.9 + b.z) * 0.07;
      }
      for (const r of ramps) r.position.y = seaHeight(world, r.position.x, r.userData.mid);
      shards.update(dt, world);
    },
    /** The whale's marks on the water, and the ice he has thrown into the sky. */
    syncSim(sim, dt) {
      const e = sim.enemies.find((o) => o.type === 'whale');
      const below = e && (e.state === 'mark' || (e.state === 'dive' && e.t > 0.6));
      shade += ((below ? 1 : 0) - shade) * Math.min(1, dt * (below ? 3 : 9));
      if (below) marks.uShade.value.set(e.x, e.z, 4 + 2.5 * shade, shade);
      else marks.uShade.value.w = shade < 0.02 ? 0 : shade;
      const pace = e && e.hp < e.maxHp * 0.5 ? 0.75 : 1;
      if (e?.state === 'mark' && e.fixed) marks.uWarn.value.set(e.x, e.z, WHALE.burstRadius, Math.min(1, Math.max(0.02, (e.t - WHALE.stalk * pace) / (WHALE.warn * pace))));
      else marks.uWarn.value.w = 0;
      if (e?.wave) marks.uRing.value.set(e.wx, e.wz, e.wave, Math.min(1, (WHALE.waveReach - e.wave) / 8));
      else marks.uRing.value.w = 0;
      drops.forEach((m, i) => {
        const o = sim.falling[i], v = marks.uDrops.value[i];
        m.visible = !!o;
        v.w = 0;
        if (!o) return;
        const k = Math.min(1, o.t / WHALE.bombTime);
        v.set(o.x, o.z, WHALE.bombRadius, Math.max(0.02, k));
        m.position.set(o.x, seaHeight(sim.level, o.x, o.z) + 5 + 34 * (1 - k * k), o.z);
        m.rotation.y = o.id * 2 + k * 3;
      });
    },
    beacon: den.userData.beacon,
    setPixelScale() {},
    update(dt, focus, camera) {
      shared.uTime.value += dt;
      dome.position.copy(camera.position);
      // Whole steps, so the mesh doesn't shimmer as it slides along.
      water.position.x = Math.round(camera.position.x / 2) * 2;
      water.position.z = Math.round((camera.position.z - 12) / 2) * 2;
      sun.position.copy(focus).add(o.set(14, 17, -30));
      sun.target.position.copy(focus);
      fill.position.copy(focus).add(o.set(-9, 14, 18));
      fill.target.position.copy(focus);
      pink.position.copy(focus).add(o.set(-18, 5, -10));
      pink.target.position.copy(focus);
      gates.forEach((g) => g.update(dt));
    },
  };
}
