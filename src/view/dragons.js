// The white dragons: Old Winter and his drakes. One skeleton for both, all neck and tail, with sails of thin skin that the
// light comes through. The body follows the head: every bend runs back along the neck and out through the tail. Old Winter
// is the one with the broken horn, the beard of icicles and the torn wings; the worse he is hurt, the more of the cold
// light inside him shows through the cracks.
import * as THREE from 'three';
import { Kit, assemble, orb, skinMaterial, surface, thorn, tube } from './arctic.js';
import { shared } from './materials.js';
import { ball, both, limb, sculpt } from './sculpt.js';
import { Spring, blinkAt } from './life.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, smoothstep: step } = THREE.MathUtils;
const cache = new Map();
const once = (k, make) => cache.get(k) ?? cache.set(k, make()).get(k);

// The neck is a swan's: up off the shoulders, over, and out along the head.
const NECK = [[0, 0.2, 0.78], [0, 0.52, 1.08], [0, 0.84, 1.32], [0, 1.08, 1.62], [0, 1.17, 1.98]], HEAD = [0, 1.13, 2.34];
const TAIL = [-1.15, -1.7, -2.25, -2.8, -3.35, -3.9, -4.4, -4.85];
const tailY = (i) => 0.04 - i * 0.012;
const SHOULDER = [0.4, 0.34, 0.45], ELBOW = [1.65, 0.62, 0.12], WRIST = [2.95, 0.6, 0.82];
const at = (x, y, z) => [x, HEAD[1] + y, HEAD[2] + z]; // from the joint of the skull
const BONES = [
  { name: 'body', pos: [0, 0, 0] },
  { name: 'chest', parent: 'body', pos: [0, 0.05, 0.35] },
  ...NECK.map((pos, i) => ({ name: `neck${i}`, parent: i ? `neck${i - 1}` : 'chest', pos })),
  { name: 'head', parent: 'neck4', pos: HEAD },
  { name: 'jaw', parent: 'head', pos: at(0, -0.09, 0.1) },
  ...TAIL.map((z, i) => ({ name: `tail${i}`, parent: i ? `tail${i - 1}` : 'body', pos: [0, tailY(i), z] })),
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1, m = ([a, b, c]) => [a * x, b, c];
    return [
      { name: `wing${s}`, parent: 'chest', pos: m(SHOULDER) },
      { name: `fore${s}`, parent: `wing${s}`, pos: m(ELBOW) },
      { name: `tip${s}`, parent: `fore${s}`, pos: m(WRIST) },
      { name: `thigh${s}`, parent: 'body', pos: m([0.32, -0.12, -0.72]) },
      { name: `shin${s}`, parent: `thigh${s}`, pos: m([0.52, -0.5, -1.02]) },
      { name: `foot${s}`, parent: `shin${s}`, pos: m([0.52, -0.78, -1.5]) },
      { name: `arm${s}`, parent: 'chest', pos: m([0.34, -0.2, 0.62]) },
      { name: `paw${s}`, parent: `arm${s}`, pos: m([0.5, -0.6, 0.44]) },
      { name: `frill${s}`, parent: 'head', pos: m(at(0.17, 0.0, -0.02)) },
    ];
  }),
];
// Pearl over slate, with a cream belly. The shader tells belly from back by which is the warmer colour.
const PEARL = '#dfe4ec', BACK = '#8c9fc2', MID = '#bcc9dd', BELLY = '#ead9c0', GUM = '#5a2340', DARK = '#0c1018';

const spine = (bone, a, b, r) => limb(bone, a, b, r, r * 0.9, { color: BACK, k: 0.1 });
const torso = [
  limb('body', [0, 0.02, -0.95], [0, 0.04, 0.15], 0.35, 0.46, { color: PEARL }),
  ball('chest', [0, 0.02, 0.42], [0.47, 0.56, 0.62], { color: PEARL }),
  // A keel to pull the wings down with, and shoulders over it.
  limb('chest', [0, -0.3, 0.02], [0, -0.2, 0.78], 0.24, 0.25, { color: BELLY }),
  ball('body', [0, -0.16, -0.4], [0.29, 0.31, 0.66], { color: BELLY }),
  ...both(limb('chest', [0.2, 0.36, 0.05], [0.44, 0.33, 0.5], 0.2, 0.21, { color: MID })),
  ...both(limb('chest', [0.16, -0.16, 0.72], [0.4, 0.24, 0.46], 0.2, 0.18, { color: PEARL })),
  spine('body', [0, 0.35, -1.0], [0, 0.42, 0.05], 0.13),
  spine('chest', [0, 0.45, 0.05], [0, 0.36, 0.72], 0.15),
  // Neck, throat paler than the back of it.
  ...NECK.map((a, i) => {
    const b = NECK[i + 1] ?? at(0, 0, 0.02), r = [0.35, 0.265, 0.215, 0.185, 0.17, 0.165];
    return limb(`neck${i}`, a, b, r[i], r[i + 1], { color: PEARL });
  }),
  ...NECK.slice(0, 4).map((a, i) => {
    const b = NECK[i + 1], r = [0.24, 0.18, 0.145, 0.125, 0.115], d = [0.17, 0.14, 0.115, 0.1, 0.085], off = (q, k) => [0, q[1] - d[k] * [0.75, 0.6, 0.65, 0.95, 1][k], q[2] + d[k] * [0.8, 0.9, 0.85, 0.4, 0.1][k]];
    return limb(`neck${i}`, off(a, i), off(b, i + 1), r[i], r[i + 1], { color: BELLY });
  }),
  ...NECK.slice(0, 4).map((a, i) => {
    const b = NECK[i + 1], r = [0.24, 0.17, 0.135, 0.115, 0.1], off = (q, k) => [0, q[1] + r[k] * [0.7, 0.6, 0.65, 0.95, 1][k], q[2] - r[k] * [0.7, 0.85, 0.75, 0.3, 0][k]];
    return limb(`neck${i}`, off(a, i), off(b, i + 1), r[i] * 0.55, r[i + 1] * 0.6, { color: BACK, k: 0.07 });
  }),
  // Tail.
  ...TAIL.slice(0, -1).flatMap((z, i) => {
    const r = (n) => 0.31 * (1 - n / 7.6) ** 0.85 + 0.028, a = [0, tailY(i), z + (i ? 0 : 0.3)], b = [0, tailY(i + 1), TAIL[i + 1]];
    return [limb(`tail${i}`, a, b, r(i), r(i + 1), { color: PEARL, k: 0.08 }), limb(`tail${i}`, [0, a[1] + r(i) * 0.6, a[2]], [0, b[1] + r(i + 1) * 0.6, b[2]], r(i) * 0.5, r(i + 1) * 0.5, { color: BACK, k: 0.05 }), limb(`tail${i}`, [0, a[1] - r(i) * 0.5, a[2]], [0, b[1] - r(i + 1) * 0.5, b[2]], r(i) * 0.6, r(i + 1) * 0.6, { color: BELLY, k: 0.05 })];
  }),
  // Legs, trailing in flight: a heavy haunch, a thin shank and three toes.
  ...both(ball('thighL', [0.38, -0.2, -0.78], [0.2, 0.32, 0.36], { color: PEARL, rot: [0.5, 0, 0] })),
  ...both(limb('thighL', [0.34, -0.16, -0.74], [0.52, -0.5, -1.02], 0.24, 0.13, { color: PEARL })),
  ...both(limb('shinL', [0.52, -0.5, -1.02], [0.52, -0.78, -1.5], 0.125, 0.06, { color: MID, k: 0.05 })),
  ...[-1, 0, 1].flatMap((i) => both(limb('footL', [0.52, -0.79, -1.5], [0.52 + i * 0.1, -0.9, -1.74 + Math.abs(i) * 0.03], 0.058, 0.036, { color: BACK, k: 0.03 }))),
  ...both(limb('armL', [0.32, -0.16, 0.6], [0.5, -0.6, 0.44], 0.17, 0.09, { color: PEARL })),
  ...both(limb('pawL', [0.5, -0.6, 0.44], [0.46, -0.78, 0.74], 0.085, 0.05, { color: MID, k: 0.05 })),
  ...[-1, 0, 1].flatMap((i) => both(limb('pawL', [0.46, -0.79, 0.74], [0.46 + i * 0.08, -0.86, 0.93 - Math.abs(i) * 0.03], 0.048, 0.03, { color: BACK, k: 0.03 }))),
  // The arm of the wing, thick where the muscle is.
  ...both(limb('wingL', SHOULDER, [1.0, 0.5, 0.28], 0.22, 0.13, { color: PEARL, k: 0.1 })),
  ...both(limb('wingL', [0.95, 0.49, 0.29], ELBOW, 0.13, 0.085, { color: PEARL, k: 0.06 })),
  ...both(limb('foreL', ELBOW, [2.2, 0.62, 0.36], 0.1, 0.105, { color: MID, k: 0.05 })),
  ...both(limb('foreL', [2.2, 0.62, 0.36], WRIST, 0.105, 0.06, { color: BACK, k: 0.05 })),
];
// The skull: a long wedge with a hard brow, hollow cheeks and a hooked lip.
const skull = [
  limb('head', at(0, -0.02, -0.2), at(0, 0, 0.05), 0.15, 0.16, { color: PEARL }),
  ball('head', at(0, 0.03, 0.12), [0.18, 0.145, 0.25], { color: PEARL }),
  limb('head', at(0, 0.0, 0.28), at(0, -0.055, 0.84), 0.13, 0.07, { color: PEARL, k: 0.05 }),
  ...both(limb('head', at(0.085, -0.055, 0.2), at(0.05, -0.085, 0.84), 0.058, 0.042, { color: MID, k: 0.04 })), // lip
  limb('head', at(0, 0.115, 0.3), at(0, 0.005, 0.82), 0.045, 0.034, { color: BACK, k: 0.035 }), // ridge of the nose
  ball('head', at(0, 0.13, 0.1), [0.1, 0.06, 0.2], { color: BACK, k: 0.05 }),
  ...both(ball('head', at(0.052, -0.01, 0.84), [0.044, 0.04, 0.07], { color: BACK, k: 0.03 })),
  ...both(ball('head', at(0.08, 0.0, 0.885), [0.018, 0.016, 0.034], { color: DARK, sub: true, k: 0.01 })),
  ball('head', at(0, -0.1, 0.9), [0.045, 0.05, 0.04], { color: BACK, k: 0.03 }), // hook
  ...both(ball('head', at(0.15, -0.055, 0.08), [0.08, 0.1, 0.17], { color: PEARL, k: 0.05 })), // jaw muscle
  ...both(ball('head', at(0.155, 0.055, 0.3), [0.058, 0.044, 0.085], { color: DARK, sub: true, k: 0.02 })),
  ...both(limb('head', at(0.06, 0.105, 0.44), at(0.2, 0.165, 0.08), 0.03, 0.032, { color: BACK, k: 0.025 })), // brow
  ...both(limb('head', at(0.12, -0.005, 0.43), at(0.19, 0.005, 0.16), 0.024, 0.036, { color: MID, k: 0.02 })), // cheekbone
  ...both(limb('head', at(0.17, 0.05, 0.06), at(0.24, 0.03, -0.14), 0.05, 0.02, { color: BACK, k: 0.03 })),
];
const palate = limb('head', at(0, -0.085, 0.16), at(0, -0.1, 0.8), 0.062, 0.032, { color: GUM, k: 0.02 });
const mandible = [
  ...both(limb('jaw', at(0.115, -0.13, 0.06), at(0.032, -0.165, 0.76), 0.06, 0.036, { color: PEARL, k: 0.03 })),
  limb('jaw', at(0, -0.175, 0.14), at(0, -0.18, 0.72), 0.06, 0.036, { color: BELLY, k: 0.05 }),
  limb('jaw', at(0, -0.12, 0.2), at(0, -0.135, 0.66), 0.058, 0.032, { color: GUM, k: 0.012 }), // tongue
];

// ── Sails ─────────────────────────────────────────────────────────────────
/** Every fan of thin skin is stretched between spars: `bone` holds its root and `end`, if it differs, its tip. */
const WING = [
  { at: SHOULDER, to: [0.26, 0.1, -1.5], bone: 'chest', end: 'body', thin: true },
  { at: ELBOW, to: [1.75, 0.08, -2.05], bone: 'wing' },
  { at: WRIST, to: [3.75, 0.12, -2.35], bone: 'fore' },
  { at: WRIST, to: [5.45, 0.32, -1.55], bone: 'tip' },
  { at: WRIST, to: [6.35, 0.5, 0.1], bone: 'tip' },
];
/** The web in front of the arm, from the neck to the wrist. */
const APRON = [{ at: SHOULDER, to: ELBOW, bone: 'wing', end: 'fore' }, { at: [0.3, 0.3, 0.86], to: WRIST, bone: 'chest', end: 'tip' }];
const FRILL = [[0.36, 0.36, -0.36], [0.5, 0.17, -0.46], [0.5, -0.08, -0.4], [0.36, -0.27, -0.24]].map((to) => ({ at: at(0.17, 0, -0.02), to: at(...to), bone: 'frill' }));
const FLUKE = [[[0, tailY(6), -4.3], [0.66, 0.0, -4.95]], [[0, tailY(7), -4.7], [0.5, -0.02, -5.7]], [[0, tailY(7), -4.85], [0, -0.05, -6.05]]].map(([a, to], i) => ({ at: a, to, bone: i ? 'tail7' : 'tail6' }));
const boneOf = (name, side) => (/^(wing|fore|tip|frill)$/.test(name) ? name + side : name);

function sails(frill) {
  const index = new Map(BONES.map((b, i) => [b.name, i])), pos = [], idx = [], uv = [], si = [], sw = [], NU = 9, NV = 12;
  const grow = (to, from, k) => to.map((v, i) => from[i] + (v - from[i]) * k);
  const fans = [[WING, 0.2, 0.17], [APRON, 0, 0.05], [FRILL.map((q) => ({ ...q, to: grow(q.to, q.at, frill) })), 0.2, 0.03], [FLUKE, 0.16, 0]];
  fans.forEach(([spars, scallop, sag], fan) => {
    for (const [side, x] of [['L', 1], ['R', -1]])
      for (let k = 0; k < spars.length - 1; k++) {
        const A = spars[k], B = spars[k + 1], base = pos.length / 3, id = (n) => index.get(boneOf(n, side));
        const a0 = V(...A.at), a1 = V(...A.to), b0 = V(...B.at), b1 = V(...B.to);
        for (let i = 0; i <= NU; i++)
          for (let j = 0; j <= NV; j++) {
            const u = i / NU, arc = Math.sin(Math.PI * u), v = (j / NV) * (1 - scallop * arc);
            const p = a0.clone().lerp(a1, v).lerp(b0.clone().lerp(b1, v), u);
            p.y -= arc * Math.sin(Math.PI * Math.min(1, v + 0.1)) * sag;
            pos.push(p.x * x, p.y, p.z);
            uv.push(fan * 10 + k + Math.min(u, 0.999), j / NV);
            const ea = A.end ? v : 0, eb = B.end ? v : 0;
            si.push(id(A.bone), id(A.end ?? A.bone), id(B.bone), id(B.end ?? B.bone));
            sw.push((1 - u) * (1 - ea), (1 - u) * ea, u * (1 - eb), u * eb);
          }
        for (let i = 0; i < NU; i++)
          for (let j = 0; j < NV; j++) {
            const q = base + i * (NV + 1) + j, r = q + NV + 1;
            x > 0 ? idx.push(q, r, q + 1, r, r + 1, q + 1) : idx.push(q, q + 1, r, r, q + 1, r + 1);
          }
      }
  });
  const g = surface(pos, idx);
  g.setAttribute('aSail', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return g;
}
function sailMaterial(u) {
  const m = new THREE.MeshStandardMaterial({ color: '#c9d8ee', roughness: 0.82, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSail; varying vec2 vSail; varying vec3 vSpot; uniform float uTime, uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSail = aSail; vSpot = position;
        // Slack between the bones: it bellies and flutters, most of all at the edge.
        float slack = sin(3.14159 * fract(aSail.x)) * aSail.y;
        if (aSail.x < 10.0) transformed.y += slack * (sin(uTime * 11.0 + position.z * 3.2 + abs(position.x) * 2.1) * 0.035 + sin(uTime * 23.0 + position.x * 7.0) * 0.016 * aSail.y) * uWind;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vSail; varying vec3 vSpot; uniform sampler2D uFbm; uniform float uFlash, uTorn, uRage, uTime;
        float fb(vec2 p) { return texture2D(uFbm, p / 16.0).r; }`)
      .replace('#include <color_fragment>', `
        float k = fract(vSail.x), rim = smoothstep(0.9, 1.0, vSail.y), n = fb(vSpot.xz * 2.2), wing = step(vSail.x, 9.5);
        // Old skin: nicked along the edge, and through in a place or two.
        float rag = fb(vec2(vSail.x * 9.0, 3.0)) * 0.6 + fb(vec2(vSail.x * 31.0, 7.0)) * 0.4;
        float hole = fb(vSpot.xz * 1.7 + 4.0);
        if (uTorn * wing > 0.0 && (vSail.y > 1.0 - max(0.0, rag - 0.5) * 1.5 * uTorn || (hole > 0.79 && vSail.y > 0.45 && k > 0.12 && k < 0.88))) discard;
        // Fine bones run out to the edge; veins branch between them.
        float ray = smoothstep(0.07, 0.0, abs(fract(k * 3.0 + 0.5) - 0.5) / max(0.3, vSail.y) * 0.6) * smoothstep(0.12, 0.5, vSail.y);
        float vein = max(ray * 0.55, smoothstep(0.045, 0.0, abs(fb(vec2(vSail.x * 5.5 + n * 0.8, vSail.y * 1.6)) - 0.5))) * (1.0 - rim);
        vec3 deep = mix(vec3(0.16, 0.24, 0.5), vec3(0.1, 0.22, 0.42), wing), pale = vec3(0.68, 0.78, 0.93);
        diffuseColor.rgb = mix(pale, deep, smoothstep(0.15, 1.0, vSail.y) * mix(0.9, 0.72, wing) + (n - 0.5) * 0.5) * mix(1.0, 0.5, vein);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.9, 1.0), rim * 0.6);`)
      .replace('#include <opaque_fragment>', `
        // Light from behind comes through, warm, except where the veins are.
        vec3 through = vec3(0.0);
        #if NUM_DIR_LIGHTS > 0
          through = directionalLights[0].color * max(-dot(normal, directionalLights[0].direction), 0.0);
        #endif
        outgoingLight += through * mix(vec3(0.1, 0.13, 0.2), vec3(0.2, 0.15, 0.19), 1.0 - smoothstep(0.2, 1.0, vSail.y)) * (1.0 - vein * 0.8);
        outgoingLight += vec3(0.1, 0.5, 1.2) * vein * uRage * (0.55 + 0.25 * sin(uTime * 5.0 - vSail.y * 6.0));
        outgoingLight += uFlash < 0.0 ? vec3(0.3, 0.75, 1.0) * -uFlash : vec3(1.0, 0.5, 0.35) * uFlash * 0.6;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'sail';
  return m;
}

// ── Horn, ice, claws and teeth ────────────────────────────────────────────
const HORN = { c: '#2d3548', m: 0.12, r: 0.38 }, SNAP = { c: '#8ed8f7', m: 0, r: 0.15 }, ICE = { c: '#8fcdf0', m: 0.05, r: 0.14 }, CLAW = { c: '#161c2a', m: 0.15, r: 0.28 }, TOOTH = { c: '#efe6cf', m: 0, r: 0.3 };
/** Rings of growth round a horn that thins to `end`. */
const ringed = (r, end, n = 22) => Array.from({ length: n }, (_, i) => {
  const k = i / (n - 1);
  return THREE.MathUtils.lerp(r, end, k ** 0.85) * (1 + (i % 2 ? 0.13 : -0.05) * (1 - k));
});
function hardParts(boss) {
  const k = new Kit(BONES), blade = [0.32, 1, 1.5];
  for (const x of [-1, 1]) {
    const m = (pts) => pts.map(([a, b, c]) => at(a * x, b, c)), s = x > 0 ? 'L' : 'R';
    // Long horns swept back with a turn-up at the end, and a shorter pair under them. Old Winter lost half of one.
    const horn = boss ? [[0.1, 0.13, 0.03], [0.22, 0.32, -0.2], [0.36, 0.42, -0.56], [0.46, 0.47, -0.95], [0.45, 0.68, -1.3]] : [[0.1, 0.13, 0.03], [0.17, 0.26, -0.2], [0.22, 0.32, -0.5], [0.24, 0.42, -0.8]];
    if (boss && x < 0) {
      k.add('head', tube(m(horn.slice(0, 3)), ringed(0.075, 0.052, 14), { n: 9, seg: 13 }), HORN);
      k.add('head', orb(0.05, 7), SNAP, at(0.36 * x, 0.42, -0.565), [0.4, 0.3, 0], [1, 0.9, 0.7]);
    } else k.add('head', tube(m(horn), ringed(boss ? 0.075 : 0.055, 0.004), { n: 9, seg: 21 }), HORN);
    k.add('head', tube(m([[0.19, 0.04, -0.06], [0.31, 0.07, -0.26], [0.38, 0.17, -0.48]]), ringed(0.042, 0.004, 12), { n: 7, seg: 11 }), HORN);
    // Points along the brow and the hinge of the jaw.
    for (let i = 0; i < 3; i++) k.add('head', thorn(0.02, 0.1 + i * 0.035, [x * 0.7, 0.75, -0.8], 5), HORN, at((0.115 + i * 0.038) * x, 0.15 + i * 0.018, 0.31 - i * 0.1));
    for (let i = 0; i < 3; i++) k.add('jaw', thorn(0.02, 0.13 - i * 0.02, [x * 0.5, -0.7, -0.7], 5), HORN, at((0.13 - i * 0.02) * x, -0.17, 0.08 + i * 0.12));
    // Teeth: the long ones cross outside the lip, the small ones run back behind them.
    const jawX = (z) => THREE.MathUtils.lerp(0.112, 0.05, (z - 0.2) / 0.62);
    for (let i = 0; i < 9; i++) {
      const z = 0.86 - i * 0.068, long = i === 1 || i === 4;
      k.add('head', thorn(long ? 0.021 : 0.013, long ? 0.15 : 0.062, [x * 0.12, -1, -0.12], 6), TOOTH, at((jawX(z) - 0.012 + (long ? 0.01 : 0)) * x, -0.115, z));
      if (i) k.add('jaw', thorn(i === 2 ? 0.018 : 0.012, i === 2 ? 0.12 : 0.055, [x * 0.12, 1, -0.1], 6), TOOTH, at((jawX(z) - 0.032 + (i === 2 ? 0.014 : 0)) * x, -0.145, z - 0.05));
    }
    for (let i = -1; i <= 1; i++) {
      const hook = (a, b, c, d) => tube([[a * x, b, c], [a * x, b - 0.03, c + d * 0.09], [a * x, b - 0.13, c + d * 0.13]], [0.026, 0.02, 0.003], { n: 6, seg: 5 });
      k.add(`foot${s}`, hook(0.52 + i * 0.1, -0.9, -1.75 + Math.abs(i) * 0.03, -1), CLAW);
      k.add(`paw${s}`, hook(0.46 + i * 0.08, -0.86, 0.94 - Math.abs(i) * 0.03, 1), CLAW);
    }
    // The bones of the wing, knuckled at the wrist, with a hooked claw.
    const w = ([a, b, c]) => [a * x, b, c];
    for (const { at: a, to, bone } of WING.slice(1)) {
      const mid = [0, 1, 2].map((i) => a[i] * 0.5 + to[i] * 0.5 + (i === 1 ? 0.1 : 0));
      k.add(bone + s, tube([a, mid, to].map(w), [0.055, 0.03, 0.026, 0.006], { n: 7, seg: 12 }), HORN);
    }
    k.add(`fore${s}`, tube([[2.93, 0.62, 0.84], [3.02, 0.7, 1.04], [3.0, 0.6, 1.2]].map(w), [0.05, 0.035, 0.004], { n: 7, seg: 7 }), CLAW);
    for (const { at: a, to } of FRILL) k.add(`frill${s}`, tube([a, a.map((v, i) => v * 0.5 + to[i] * 0.5 + (i === 0 ? 0.02 : 0)), a.map((v, i) => v + (to[i] - v) * (boss ? 1.12 : 0.82))].map(w), [0.02, 0.013, 0.003], { n: 5, seg: 5 }), HORN);
  }
  for (const { at: a, to } of FLUKE) for (const x of to[0] ? [-1, 1] : [1]) k.add('tail7', tube([a, a.map((v, i) => (v + to[i]) / 2), to].map(([p, q, r]) => [p * x, q, r]), [0.04, 0.024, 0.005], { n: 6, seg: 6 }), HORN);
  // Blades of ice from the crown to the end of the tail, tallest over the shoulders; doubled down Old Winter's neck.
  const row = [];
  const run = (bone, a, b, n, lift) => { for (let i = 0; i < n; i++) row.push([bone, THREE.MathUtils.lerp(a[1], b[1], i / n) + lift, THREE.MathUtils.lerp(a[2], b[2], i / n)]); };
  const up = [0.33, 0.25, 0.2, 0.18, 0.165];
  for (let i = 4; i >= 0; i--) run(`neck${i}`, NECK[i + 1] ?? HEAD, NECK[i], 2, up[i] * 0.85);
  run('chest', [0, 0.3, 0.7], [0, 0.32, 0.1], 3, 0.24);
  run('body', [0, 0.3, 0], [0, 0.22, -1], 5, 0.22);
  TAIL.slice(0, -1).forEach((z, i) => run(`tail${i}`, [0, tailY(i), z], [0, tailY(i + 1), TAIL[i + 1]], 2, 0.3 * (1 - i / 7.6) ** 0.85));
  row.forEach(([bone, y, z], i) => {
    const q = i / row.length, tall = (0.16 + 0.32 * Math.exp(-(((q - 0.32) / 0.2) ** 2)) + (i % 2 ? 0 : 0.05)) * (boss ? 1.15 : 0.7), neck = bone.startsWith('neck');
    const lean = neck ? [0, 0.75, -0.75] : [0, 0.62, -0.9];
    k.add(bone, thorn(0.1, tall, lean, 6), ICE, [0, y - 0.05, z - (neck ? 0.08 : 0)], [0, 0, 0], blade);
    if (boss && (neck || bone === 'chest')) for (const x of [-1, 1]) k.add(bone, thorn(0.05, tall * 0.6, [x * 0.6, 0.5, -0.8], 5), ICE, [0.1 * x, y - 0.09, z - 0.04]);
  });
  // His beard.
  if (boss) for (let i = 0; i < 9; i++) {
    const x = ((i % 3) - 1) * 0.045, z = 0.24 + i * 0.052;
    k.add('jaw', thorn(0.024, 0.13 + 0.17 * Math.sin(((i + 1) / 10) * Math.PI) + (i % 2) * 0.05, [x * 1.5, -1, -0.35], 6), ICE, at(x, -0.2, z));
  }
  return k.build();
}

const geometry = (boss) => once(`dragon-${boss}`, () => ({
  body: once(`dragon-body-${boss}`, () => {
    // The drakes are a third of his size on the screen: coarser will do.
    const fine = { blend: 0.06, soft: 0.05, pad: 0.06, cell: boss ? 0.024 : 0.034 };
    return mergeGeometries([sculpt(torso, BONES, { cell: boss ? 0.052 : 0.072, blend: 0.13, soft: 0.1, pad: 0.12 }), sculpt([...skull, palate], BONES, fine), sculpt(mandible, BONES, fine)]);
  }),
  hard: hardParts(boss),
  sails: sails(boss ? 1.12 : 0.82),
}));

const SKIN = {
  common: `
    // Scales laid like tiles, nose to tail: each row lies over the front of the next. x: height, y: how near an edge, z: which one.
    vec3 tiles(vec2 p) {
      float row = floor(p.y), v = p.y - row;
      vec3 best = vec3(0.0);
      for (int i = 1; i >= 0; i--) {
        float r = row - float(i), a = v + float(i), x = p.x + 0.5 * mod(r, 2.0), u = fract(x) - 0.5;
        float d = length(vec2(u, max(a - 0.75, 0.0) * 0.72));
        if (d < 0.5) { best = vec3(a * 0.5 * (1.0 - d * 0.7), smoothstep(0.5, 0.36, d), h3(vec3(floor(x), r, 3.0))); break; }
      }
      return best;
    }`,
  color: `
    float headed = smoothstep(2.12, 2.2, vRest.z) * step(0.8, vRest.y), warm = smoothstep(0.0, 0.12, vColor.r - vColor.b), seen = smoothstep(40.0, 12.0, length(vViewPosition));
    vec3 tile = tiles(vec2(vRest.y + abs(vRest.x) * 0.85, -vRest.z * 0.72 + abs(vRest.x) * 0.2) * mix(12.0, 24.0, headed));
    // Across the belly they are broad plates instead.
    float band = fract(-(vRest.z + max(vRest.y, -0.1) * 0.9) * 6.0);
    tile = mix(tile, vec3(band * 0.9, smoothstep(0.0, 0.16, band) * smoothstep(1.0, 0.9, band), 0.4), warm * (1.0 - headed));
    diffuseColor.rgb *= mix(1.0, (0.5 + 0.5 * tile.y) * (0.86 + 0.3 * tile.z) * (0.86 + 0.4 * tile.x), seen);
    // Rime in the hollows, and dust of frost where the snow would lie.
    float rimy = n3(vRest * 6.0) * 0.6 + n3(vRest * 15.0) * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.82, 0.93), smoothstep(0.56, 0.72, rimy) * 0.4 * (1.0 - warm));
    float crack = abs(n3(vRest * 2.6 + 11.0) - 0.5) + abs(n3(vRest * 7.0) - 0.5) * 0.12;`,
  height: 'tile.x * tile.y * 0.03 * smoothstep(30.0, 8.0, length(vViewPosition))',
};
const EYE = { drake: '#ffc65a', dragon: '#6fe2ff', angry: '#ff5a3c', faint: '#5f7f9c' };

export class DragonView {
  constructor({ type }) {
    const boss = (this.boss = type === 'dragon');
    const skin = skinMaterial('dragon', { rim: '#9fc0ff', rimPower: 0.42, roughness: 0.44 }, SKIN);
    // When he breathes in, cold light climbs his throat and shows through the skin; when he is hurt it shows through the cracks.
    this.throat = { value: 0 };
    this.rage = { value: 0 };
    this.wind = { value: 1 };
    const base = skin.material.onBeforeCompile;
    skin.material.onBeforeCompile = (s) => {
      base(s);
      Object.assign(s.uniforms, { uThroat: this.throat, uRage: this.rage, uTime: shared.uTime });
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uThroat, uRage, uTime;\nvoid main() {').replace('#include <opaque_fragment>', `
        { float up = smoothstep(0.3, 2.5, vRest.z), lit = smoothstep(uThroat * 1.35 - 1.0, uThroat * 1.35 - 0.3, 1.0 - abs(up - uThroat)) * step(0.35, vRest.z);
          outgoingLight += vec3(0.12, 0.6, 1.4) * lit * uThroat * (0.14 + warm * 0.7 * (0.35 + 0.65 * tile.y)) * step(vRest.z, 2.75);
          // Between the plates and along the cracks, brighter as it runs.
          float open = smoothstep(0.012 + 0.02 * uRage, 0.0, crack) * min(uRage, 1.0), hot = 0.7 + 0.3 * sin(uTime * 4.0 + vRest.z * 5.0);
          outgoingLight = mix(outgoingLight, vec3(0.2, 0.95, 2.1) * hot * (0.8 + uRage), open);
          outgoingLight += vec3(0.1, 0.5, 1.1) * max(0.0, uRage - 1.0) * (0.4 + 0.6 * smoothstep(0.12, 0.0, crack)); }
        #include <opaque_fragment>`);
    };
    const geo = geometry(boss);
    assemble(this, BONES, geo, skin, { hot: 1.6, core: 1, frost: 0 }, boss ? 2.35 : 0.74);
    this.rig.skin(geo.sails, sailMaterial({ uFlash: skin.uniforms.uFlash, uTorn: { value: boss ? 1 : 0 }, uRage: this.rage, uWind: this.wind }));
    // Eyes: a slit in a lamp, under a lid that can close.
    this.eye = new THREE.MeshBasicMaterial();
    const black = new THREE.MeshBasicMaterial({ color: '#020409' }), lidSkin = new THREE.MeshStandardMaterial({ color: '#7f92b8', roughness: 0.5 });
    this.lids = [];
    for (const x of [-1, 1]) {
      const eye = this.rig.attach('head', new THREE.Group(), at(0.142 * x, 0.056, 0.305));
      eye.rotation.set(0, x * 0.18, 0);
      eye.scale.set(0.05, 0.043, 0.07);
      eye.add(new THREE.Mesh(once('eyeball', () => new THREE.SphereGeometry(1, 16, 12)), this.eye));
      const slit = new THREE.Mesh(once('slit', () => new THREE.SphereGeometry(1, 10, 10)), black), lid = new THREE.Mesh(once('lid', () => new THREE.SphereGeometry(1.14, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), lidSkin);
      slit.scale.set(0.5, 0.86, 0.17);
      slit.position.set(0.5 * x, 0, 0.36);
      slit.rotation.y = -0.6 * x;
      eye.add(slit, lid);
      for (const o of [eye, slit, lid, eye.children[0]]) o.userData.keep = true;
      this.lids.push({ lid, slit, x });
    }
    this.mouthGlow = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ember = this.rig.attach('head', new THREE.Mesh(once('ember', () => new THREE.SphereGeometry(0.09, 14, 10)), this.mouthGlow), at(0, -0.12, 0.3));
    this.ember.userData.keep = true;
    this.ph = Math.random() * 6;
    Object.assign(this, { bank: 0, tuck: 0, raise: 0, gape: 0, gulp: 0, limp: 0, reach: 0, cry: 0, flare: 0, lastYaw: null, hp: null, stroke: 0 });
    this.flinch = new Spring(120, 9);
    this.toss = new Spring(70, 8);
    this.wake = Array.from({ length: 34 }, () => [0, 0]);
  }
  mouth(out) {
    return this.rig.bones.head.localToWorld(out.set(0, -0.1, 0.86));
  }
  /** Where a wing ends, for the air it cuts. */
  wingtip(side, out) {
    return this.rig.bones[`tip${side}`].localToWorld(out.set((side === 'L' ? 1 : -1) * 3.35, -0.1, -0.7));
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state, big = this.boss;
    this.group.position.set(e.x, e.y - (big ? 1.05 : 0.35), e.z);
    const turn = this.lastYaw === null || dt <= 0 ? 0 : clamp(Math.atan2(Math.sin(e.yaw - this.lastYaw), Math.cos(e.yaw - this.lastYaw)) / dt, -4, 4);
    this.lastYaw = e.yaw;
    const to = (k, v, rate) => (this[k] = damp(this[k], v, rate, dt));
    // A blow snaps his head round and folds him for a moment.
    if (this.hp !== null && this.hp - e.hp > (big ? 60 : 25)) {
      this.flinch.v += big ? 5 : 8;
      this.toss.v += (Math.random() < 0.5 ? -1 : 1) * (big ? 5 : 8);
    }
    if (this.hp === null || dt > 0) this.hp = e.hp;
    const flinch = clamp(this.flinch.step(dt), -0.6, 0.9), toss = clamp(this.toss.step(dt), -0.7, 0.7);
    to('bank', clamp(-turn * (big ? 0.62 : 0.45), -1.05, 1.05), 4);
    const falling = st === 'fall', crying = st === 'roar' || (st === 'rise' && e.t > 1.5) || (falling && e.t < 2.1);
    const dive = to('tuck', st === 'dive' || st === 'breach' ? 1 : st === 'under' ? 0.9 : st === 'rise' ? 1 - step(e.t, 0.7, 1.5) : 0, 9), cry = to('cry', crying ? 1 : 0, 7);
    const raise = to('raise', st === 'windup' ? 1 : 0, 6), gape = to('gape', ['breath', 'volley'].includes(st) ? 1 : crying ? 1.05 + Math.sin(t * 31) * 0.05 : st === 'dive' || st === 'breach' ? 0.8 : st === 'inhale' ? 0.25 : st === 'tired' ? 0.35 + 0.2 * Math.sin(t * 7) : 0.02, 10);
    const gulp = to('gulp', st === 'inhale' ? Math.min(1, e.t / 1.1) : st === 'breath' ? 1 : st === 'volley' || (!big && raise > 0.3) ? 0.75 : 0, st === 'inhale' ? 7 : 5), limp = to('limp', st === 'tired' || e.shock > 0 ? 1 : 0, 4), reach = to('reach', st === 'breath' || st === 'volley' ? 1 : 0, 9);
    const anger = big && e.hp < e.maxHp * 0.5 ? 1 : 0, bristle = to('flare', cry + raise * 0.8 + reach * 0.8 + gulp * 0.5 + anger * 0.3, 7);
    this.group.rotation.set(-(e.pitch ?? 0) + raise * -0.42 - cry * 0.5 + limp * -0.3 - flinch * 0.12, e.yaw, this.bank + Math.sin(t * 1.9) * 0.07 * limp + toss * 0.1);
    if (falling) this.group.position.add(_v.set(Math.sin(t * 61), Math.sin(t * 53), 0).multiplyScalar(0.05 * Math.min(1, e.t)));

    // Wings: the shoulder leads, elbow and tip come late. Down quick and open, up slower and half folded.
    const rate = (big ? 3.3 : 6.4) * (1 + raise * 0.5 + limp * 0.35 + reach * 0.3 + cry * 0.4);
    this.ph += dt * rate * (1 + 0.28 * Math.cos(this.ph + 0.5) * -1);
    const glide = st === 'circle' ? step(Math.sin(t * 0.55 + e.id), 0.2, 0.8) : 0, amp = (0.66 - glide * 0.52 + limp * 0.1 - cry * 0.3) * (1 - dive);
    const beat = Math.sin(this.ph), lift = Math.max(0, Math.cos(this.ph)) * amp;
    this.stroke = Math.max(0, -Math.cos(this.ph)) * amp;
    this.wind.value = 0.5 + this.stroke * 1.4 + dive * 1.5 + cry;
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      // The wing on the inside of a turn drops its elbow; a hit wing gives.
      const inner = clamp(-x * turn * 0.25, 0, 0.4), hurt = Math.max(0, x * toss) * 0.5;
      b[`wing${s}`].rotation.set(beat * 0.1 - this.stroke * 0.12, x * (dive * 0.95 - raise * 0.24 - cry * 0.22 + lift * 0.22 + inner * 0.3), x * (beat * amp + 0.14 + raise * 0.66 + cry * 0.42 - dive * 0.16 - limp * 0.12 + glide * 0.12 - hurt));
      b[`fore${s}`].rotation.set(0, x * (-dive * 0.75 - lift * 0.5 - inner), x * (Math.sin(this.ph - 0.75) * amp * 0.66 - lift * 0.36 - raise * 0.1 + cry * 0.1 - 0.1 - hurt));
      b[`tip${s}`].rotation.set(0, x * (dive * 1.25 + lift * 0.72 + limp * 0.15 + inner * 0.6 - cry * 0.15), x * (Math.sin(this.ph - 1.45) * amp * 0.8 - 0.05 + raise * 0.25 + cry * 0.18));
      // Legs tucked up behind, reaching out talons first when he strikes.
      const kick = Math.sin(this.ph - 0.6) * 0.09 + Math.sin(t * 1.3 + x) * 0.05;
      b[`thigh${s}`].rotation.set(0.15 + kick - dive * 0.95 - raise * 0.35 - cry * 0.5 + limp * -0.7, 0, x * (0.06 + cry * 0.12));
      b[`shin${s}`].rotation.set(0.2 - dive * 0.7 + limp * 0.3 + kick, 0, 0);
      b[`foot${s}`].rotation.set(0.35 - dive * 0.9 - raise * 0.6 - cry * 0.7 + kick * 1.5, 0, 0);
      b[`arm${s}`].rotation.set(0.65 - dive * 1.5 - raise * 0.5 - cry * 0.7 - limp * 0.4 + kick, 0, x * (0.05 + raise * 0.3 + cry * 0.4));
      b[`paw${s}`].rotation.set(0.5 - dive * 0.7 - raise * 0.4 - cry * 0.5, 0, 0);
      // The frill lies flat till he is roused, then stands out and shivers.
      b[`frill${s}`].rotation.set(0, x * (-0.62 + bristle * 0.95 + Math.sin(t * 38 + x) * 0.05 * cry + Math.sin(t * 2.1) * 0.05), x * bristle * 0.12);
    }
    b.body.position.y = -beat * 0.14 * amp;
    b.body.rotation.x = Math.cos(this.ph) * 0.05 * amp;
    b.chest.rotation.x = -gulp * 0.1 * (1 - reach) + dive * 0.06 - Math.cos(this.ph) * 0.06 * amp;
    const puff = 1 + gulp * 0.13 * (1 - reach) + Math.sin(t * (limp > 0.5 ? 7 : 2.2)) * 0.015 * (1 + limp * 2);
    b.chest.scale.setScalar(puff);
    for (const k of ['neck0', 'wingL', 'wingR', 'armL', 'armR']) b[k].scale.setScalar(1 / puff);

    // Where he turned a moment ago, his tail is turning now.
    this.wake.unshift([turn, (e.vy ?? 0) * 0.02 + (e.pitch ?? 0)]);
    this.wake.length = 34;
    // Neck: an S that straightens to strike, coils back to breathe in, and weaves when he is only flying.
    const near = (a) => Math.atan2(Math.sin(a - e.yaw), Math.cos(a - e.yaw));
    const aim = e.beam ? { yaw: near(e.beam.yaw), pitch: e.beam.pitch } : { yaw: dive > 0.3 ? 0 : clamp(near(this.aim ?? e.yaw), -1, 1) * (st === 'circle' ? 0.75 : 1), pitch: 0 };
    this.lookYaw = damp(this.lookYaw ?? 0, aim.yaw, e.beam ? 9 : 3.5, dt);
    this.lookPitch = damp(this.lookPitch ?? 0, aim.pitch, 9, dt);
    const coil = clamp(gulp * (1 - reach) + raise * 0.9, 0, 1), loose = (1 - reach) * (1 - dive), sway = (i) => Math.sin(t * 1.7 - i * 0.6 + e.id) * 0.055 * loose;
    const lead = clamp(turn * 0.08, -0.17, 0.17) * (1 - reach), shake = cry * Math.sin(t * 9) * 0.07;
    for (let i = 0; i < 5; i++)
      b[`neck${i}`].rotation.set(
        [-0.42, -0.3, -0.1, 0.3, 0.36][i] * coil + [0.3, 0.18, -0.08, -0.2, -0.12][i] * Math.max(dive, reach) + [-0.12, -0.1, 0, 0.12, 0.2][i] * cry + [0.12, 0.12, 0.08, 0.06, 0.1][i] * limp
          + Math.sin(this.ph - 0.4 - i * 0.4) * 0.035 * (1 - dive) - this.lookPitch * 0.15 - flinch * 0.14,
        sway(i) + lead + this.lookYaw * 0.15 + toss * 0.16 + shake * 0.5, 0);
    b.head.rotation.set(0.42 * coil + 0.16 * limp - 0.1 * dive + 0.06 * reach + 0.18 * cry + Math.sin(this.ph - 2.2) * 0.05 * (1 - dive) - this.lookPitch * 0.25 - flinch * 0.35, sway(5) + lead + this.lookYaw * 0.25 + toss * 0.4 + shake + (st === 'breath' ? Math.sin(t * 43) * 0.018 : 0), -this.bank * 0.5 + Math.sin(t * 2.6) * 0.1 * limp + toss * 0.3 + sway(8) * 0.8);
    b.jaw.rotation.x = Math.max(gape, flinch * 0.5) * 0.72 + (st === 'breath' ? Math.sin(t * 57) * 0.04 : 0);
    TAIL.forEach((_, i) => {
      const [y, p] = this.wake[Math.min(33, 3 + i * 4)];
      b[`tail${i}`].rotation.set(Math.sin(this.ph - 0.9 - i * 0.5) * 0.075 * (1 - dive * 0.7) + clamp(p, -0.5, 0.5) * 0.09 - limp * 0.09 - raise * 0.05 + cry * 0.06 + flinch * 0.05, clamp(-y * 0.12, -0.28, 0.28) + Math.sin(t * 1.7 - 2.4 - i * 0.55 + e.id) * 0.075 + raise * Math.sin(t * 9 - i * 0.7) * 0.06, 0);
    });

    this.throat.value = gulp * (st === 'breath' ? 0.92 + 0.08 * Math.sin(t * 40) : 1);
    this.rage.value = damp(this.rage.value, !big ? 0 : falling ? 1 + step(e.t, 0.4, 2.4) * 2.2 : clamp((0.72 - e.hp / e.maxHp) * 1.5, 0, 0.9) + cry * anger * 0.4, 4, dt);
    this.mouthGlow.color.set('#58cbff').multiplyScalar(gulp * (0.4 + gape) * 2);
    this.ember.scale.setScalar(0.6 + gape * 0.9);
    this.eye.color.set(limp > 0.5 ? EYE.faint : anger ? EYE.angry : big ? EYE.dragon : EYE.drake).multiplyScalar(1.3 + raise * 2 + gulp * 1.6 + dive * 1.6);
    // Narrowed when he means it, wide when he's hit, drooping when he's spent.
    const shut = clamp(Math.max(blinkAt(t + e.id * 1.7), 0.22 + raise * 0.22 + gulp * 0.16 + limp * 0.4 + cry * 0.15 - flinch), 0, 1);
    for (const { lid, slit, x } of this.lids) {
      lid.rotation.z = x * (0.95 - shut * 1.75);
      slit.scale.z = 0.17 + limp * 0.25 - raise * 0.06;
    }
  }
}
const _v = new THREE.Vector3();
