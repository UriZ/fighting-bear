// The white dragons: Old Winter and his drakes. One sculpt for both, all neck and tail, with sails of thin skin that the
// light comes through. The body follows the head: every bend runs back along the neck and out through the tail.
import * as THREE from 'three';
import { Kit, assemble, orb, skinMaterial, surface, thorn, tube } from './arctic.js';
import { shared } from './materials.js';
import { ball, both, limb, sculpt } from './sculpt.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, smoothstep: step } = THREE.MathUtils;
const cache = new Map();
const once = (k, make) => cache.get(k) ?? cache.set(k, make()).get(k);

const NECK = [[0, 0.22, 0.85], [0, 0.5, 1.28], [0, 0.72, 1.72]], TAIL = [-1.15, -1.75, -2.35, -2.95, -3.5, -4.0];
const SHOULDER = [0.4, 0.34, 0.45], ELBOW = [1.65, 0.62, 0.12], WRIST = [2.95, 0.6, 0.82];
const BONES = [
  { name: 'body', pos: [0, 0, 0] },
  { name: 'chest', parent: 'body', pos: [0, 0.05, 0.35] },
  ...NECK.map((pos, i) => ({ name: `neck${i}`, parent: i ? `neck${i - 1}` : 'chest', pos })),
  { name: 'head', parent: 'neck2', pos: [0, 0.86, 2.14] },
  { name: 'jaw', parent: 'head', pos: [0, 0.78, 2.26] },
  ...TAIL.map((z, i) => ({ name: `tail${i}`, parent: i ? `tail${i - 1}` : 'body', pos: [0, 0.04 - i * 0.01, z] })),
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1, m = ([a, b, c]) => [a * x, b, c];
    return [
      { name: `wing${s}`, parent: 'chest', pos: m(SHOULDER) },
      { name: `fore${s}`, parent: `wing${s}`, pos: m(ELBOW) },
      { name: `tip${s}`, parent: `fore${s}`, pos: m(WRIST) },
      { name: `thigh${s}`, parent: 'body', pos: m([0.32, -0.12, -0.72]) },
      { name: `shin${s}`, parent: `thigh${s}`, pos: m([0.5, -0.55, -0.98]) },
      { name: `arm${s}`, parent: 'chest', pos: m([0.34, -0.2, 0.62]) },
      { name: `paw${s}`, parent: `arm${s}`, pos: m([0.5, -0.6, 0.44]) },
    ];
  }),
];
const PEARL = '#e4ebf3', BACK = '#7f93bf', BELLY = '#fbf6ee', INK = '#39465f', GUM = '#6d2f4c';

const shapes = [
  limb('body', [0, 0.02, -0.95], [0, 0.04, 0.15], 0.36, 0.5, { color: PEARL }),
  ball('chest', [0, 0.02, 0.45], [0.5, 0.56, 0.66], { color: PEARL }),
  ball('chest', [0, -0.16, 0.5], [0.4, 0.45, 0.55], { color: BELLY }),
  ball('body', [0, -0.14, -0.3], [0.36, 0.36, 0.7], { color: BELLY }),
  limb('body', [0, 0.34, -0.8], [0, 0.44, 0.35], 0.16, 0.2, { color: BACK, k: 0.12 }),
  ...both(ball('chest', [0.34, 0.28, 0.42], [0.26, 0.24, 0.4], { color: PEARL })),
  // Neck, throat paler than the back of it.
  limb('neck0', [0, 0.14, 0.72], [0, 0.5, 1.28], 0.4, 0.27, { color: PEARL }),
  limb('neck1', [0, 0.5, 1.28], [0, 0.72, 1.72], 0.27, 0.215, { color: PEARL }),
  limb('neck2', [0, 0.72, 1.72], [0, 0.86, 2.14], 0.215, 0.19, { color: PEARL }),
  limb('neck0', [0, 0.0, 0.85], [0, 0.36, 1.36], 0.28, 0.19, { color: BELLY }),
  limb('neck1', [0, 0.36, 1.36], [0, 0.6, 1.8], 0.19, 0.15, { color: BELLY }),
  // Head: a long wedge, heavy over the eyes, narrow at the nose.
  ball('head', [0, 0.91, 2.3], [0.25, 0.22, 0.31], { color: PEARL }),
  limb('head', [0, 0.89, 2.44], [0, 0.83, 2.98], 0.175, 0.105, { color: PEARL, k: 0.06 }),
  limb('head', [0, 0.99, 2.42], [0, 0.93, 2.92], 0.075, 0.05, { color: BACK, k: 0.05 }),
  ...both(limb('head', [0.07, 1.03, 2.62], [0.2, 1.08, 2.28], 0.05, 0.075, { color: BACK, k: 0.04 })),
  ...both(ball('head', [0.165, 0.975, 2.53], [0.06, 0.045, 0.085], { color: '#10131c', sub: true, k: 0.02 })),
  ...both(ball('head', [0.06, 0.915, 3.05], [0.028, 0.022, 0.04], { color: '#10131c', sub: true, k: 0.015 })),
  ...both(ball('head', [0.18, 0.84, 2.3], [0.12, 0.13, 0.19], { color: PEARL })),
  ball('head', [0, 0.74, 2.62], [0.11, 0.05, 0.36], { color: GUM, k: 0.02 }),
  limb('jaw', [0, 0.72, 2.28], [0, 0.69, 2.86], 0.12, 0.075, { color: BELLY, k: 0.05 }),
  limb('jaw', [0, 0.765, 2.4], [0, 0.735, 2.82], 0.075, 0.05, { color: GUM, k: 0.015 }),
  // Tail.
  ...TAIL.slice(0, -1).map((z, i) => limb(`tail${i}`, [0, 0.04 - i * 0.01, z + (i ? 0 : 0.3)], [0, 0.03 - i * 0.01, TAIL[i + 1]], 0.33 - i * 0.055, 0.275 - i * 0.055, { color: i % 2 ? PEARL : '#d8e1ec', k: 0.1 })),
  // Legs, trailing in flight.
  ...both(limb('thighL', [0.3, -0.1, -0.66], [0.5, -0.55, -0.98], 0.27, 0.15, { color: PEARL })),
  ...both(limb('shinL', [0.5, -0.55, -0.98], [0.5, -0.78, -1.45], 0.14, 0.075, { color: PEARL, k: 0.06 })),
  ...both(ball('shinL', [0.5, -0.8, -1.55], [0.1, 0.07, 0.17], { color: BACK, k: 0.05 })),
  ...both(limb('armL', [0.32, -0.16, 0.6], [0.5, -0.6, 0.44], 0.19, 0.11, { color: PEARL })),
  ...both(limb('pawL', [0.5, -0.6, 0.44], [0.46, -0.78, 0.76], 0.1, 0.06, { color: PEARL, k: 0.06 })),
  ...both(ball('pawL', [0.46, -0.8, 0.84], [0.085, 0.06, 0.13], { color: BACK, k: 0.05 })),
  // The arm of the wing.
  ...both(limb('wingL', SHOULDER, ELBOW, 0.2, 0.1, { color: PEARL, k: 0.1 })),
  ...both(limb('foreL', ELBOW, WRIST, 0.105, 0.075, { color: PEARL, k: 0.06 })),
];

/** The sails: four panels a side between five spars, thin at the edge and scalloped between the bones. */
const SPARS = [
  { at: SHOULDER, to: [0.3, 0.12, -1.35], bone: 'chest' },
  { at: ELBOW, to: [1.75, 0.08, -2.05], bone: 'wing' },
  { at: WRIST, to: [3.75, 0.12, -2.35], bone: 'fore' },
  { at: WRIST, to: [5.45, 0.32, -1.55], bone: 'tip' },
  { at: WRIST, to: [6.35, 0.5, 0.1], bone: 'tip' },
];
function sails() {
  const index = new Map(BONES.map((b, i) => [b.name, i])), pos = [], idx = [], uv = [], si = [], sw = [], NU = 9, NV = 12;
  for (const [side, x] of [['L', 1], ['R', -1]])
    for (let k = 0; k < SPARS.length - 1; k++) {
      const A = SPARS[k], B = SPARS[k + 1], base = pos.length / 3, id = (s) => index.get(s.bone === 'chest' ? 'chest' : s.bone + side);
      const a0 = V(...A.at), a1 = V(...A.to), b0 = V(...B.at), b1 = V(...B.to);
      for (let i = 0; i <= NU; i++)
        for (let j = 0; j <= NV; j++) {
          const u = i / NU, arc = Math.sin(Math.PI * u), v = (j / NV) * (1 - 0.2 * arc);
          const p = a0.clone().lerp(a1, v).lerp(b0.clone().lerp(b1, v), u);
          p.y -= arc * Math.sin(Math.PI * Math.min(1, v + 0.1)) * 0.17;
          pos.push(p.x * x, p.y, p.z);
          uv.push(k + u, j / NV);
          si.push(id(A), id(B), 0, 0);
          sw.push(1 - u, u, 0, 0);
        }
      for (let i = 0; i < NU; i++)
        for (let j = 0; j < NV; j++) {
          const q = base + i * (NV + 1) + j, r = q + NV + 1;
          x > 0 ? idx.push(q, r, q + 1, r, r + 1, q + 1) : idx.push(q, q + 1, r, r, q + 1, r + 1);
        }
    }
  const g = surface(pos, idx);
  g.setAttribute('aSail', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return g;
}
function sailMaterial(flash) {
  const m = new THREE.MeshStandardMaterial({ color: '#c9d8ee', roughness: 0.55, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uFlash: flash });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSail; varying vec2 vSail; varying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSail = aSail; vSpot = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vSail; varying vec3 vSpot; uniform sampler2D uFbm; uniform float uFlash;
        float fb(vec2 p) { return texture2D(uFbm, p / 16.0).r; }`)
      .replace('#include <color_fragment>', `
        float across = fract(vSail.x), rim = smoothstep(0.86, 1.0, vSail.y), n = fb(vSpot.xz * 2.2);
        // Veins branch back from the leading edge.
        float vein = smoothstep(0.05, 0.0, abs(fb(vec2(vSail.x * 5.5 + n * 0.8, vSail.y * 1.6)) - 0.5)) * (1.0 - rim);
        diffuseColor.rgb = mix(vec3(0.5, 0.62, 0.86), vec3(0.86, 0.9, 0.98), smoothstep(0.25, 0.7, n)) * mix(1.0, 0.5, vein);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.42, 0.72), smoothstep(0.45, 1.0, vSail.y) * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.98, 1.0), rim * 0.7);`)
      .replace('#include <opaque_fragment>', `
        // Light from behind comes through, warm, except where the veins are.
        vec3 through = vec3(0.0);
        #if NUM_DIR_LIGHTS > 0
          through = directionalLights[0].color * max(-dot(normal, directionalLights[0].direction), 0.0);
        #endif
        outgoingLight += through * vec3(0.2, 0.17, 0.21) * (1.0 - vein * 0.6);
        outgoingLight += uFlash < 0.0 ? vec3(0.3, 0.75, 1.0) * -uFlash : vec3(1.0, 0.5, 0.35) * uFlash;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'sail';
  return m;
}

const HORN = { c: '#3c4660', m: 0.15, r: 0.35 }, ICE = { c: '#a9e6ff', m: 0.1, r: 0.12 }, CLAW = { c: '#20283a', m: 0.2, r: 0.3 }, TOOTH = { c: '#f6f1e2', m: 0, r: 0.3 };
function hardParts(boss) {
  const k = new Kit(BONES);
  // Long horns swept back, a shorter pair under them, and spikes along the cheeks.
  for (const x of [-1, 1]) {
    const m = (pts) => pts.map(([a, b, c]) => [a * x, b, c]);
    k.add('head', tube(m([[0.13, 1.07, 2.26], [0.24, 1.26, 2.02], [0.36, 1.35, 1.66], [0.42, 1.52, boss ? 1.22 : 1.4]]), [0.07, 0.055, 0.035, 0.004], { n: 8, seg: 14 }), HORN);
    k.add('head', tube(m([[0.22, 0.95, 2.2], [0.36, 0.98, 1.98], [0.44, 1.08, 1.76]]), [0.045, 0.03, 0.004], { n: 7, seg: 8 }), HORN);
    for (let i = 0; i < 3; i++) k.add('head', thorn(0.028, 0.2 - i * 0.03, [x * 0.8, -0.25 + i * 0.1, -0.9], 6), ICE, [0.24 * x, 0.78 + i * 0.05, 2.24 + i * 0.1]);
    k.add('jaw', thorn(0.022, 0.17, [x * 0.3, -1, -0.5], 6), ICE, [0.05 * x, 0.62, 2.6]);
    // Teeth: two long ones each side in front, small ones behind.
    for (let i = 0; i < 6; i++) k.add('head', thorn(i ? 0.017 : 0.024, i === 0 ? 0.15 : i === 1 ? 0.11 : 0.07, [x * 0.12, -1, 0.05], 6), TOOTH, [(0.066 + i * 0.013) * x, 0.775, 2.96 - i * 0.085]);
    for (let i = 0; i < 5; i++) k.add('jaw', thorn(i ? 0.015 : 0.02, i ? 0.06 : 0.11, [x * 0.1, 1, 0.05], 6), TOOTH, [(0.052 + i * 0.012) * x, 0.75, 2.83 - i * 0.085]);
    for (const [bone, a, b, c, d] of [['shin', 0.5, -0.83, -1.66, -0.75], ['paw', 0.46, -0.83, 0.92, 0.75]])
      for (let i = -1; i <= 1; i++) k.add(`${bone}${x > 0 ? 'L' : 'R'}`, thorn(0.024, 0.17, [i * 0.45, -0.6, d], 6), CLAW, [(a + i * 0.055) * x, b, c]);
    // The bones of the wing, and a hooked claw at the wrist.
    const s = x > 0 ? 'L' : 'R';
    for (const { at, to, bone } of SPARS.slice(1)) {
      const mid = [0, 1, 2].map((i) => at[i] * 0.5 + to[i] * 0.5 + (i === 1 ? 0.1 : 0));
      k.add(bone + s, tube(m([at, mid, to]), [0.06, 0.036, 0.008], { n: 7, seg: 12 }), HORN);
    }
    k.add(`fore${s}`, thorn(0.045, 0.34, [x * 0.2, 0.2, 1], 7), CLAW, [WRIST[0] * x, WRIST[1] + 0.03, WRIST[2] + 0.02]);
  }
  // A mane of ice from the crown to the end of the tail, tallest behind the head.
  const spine = [['head', 1.12, 2.16, 0.32], ['neck2', 1.05, 1.96, 0.4], ['neck2', 0.95, 1.76, 0.42], ['neck1', 0.86, 1.56, 0.42], ['neck1', 0.76, 1.36, 0.4], ['neck0', 0.68, 1.14, 0.38], ['neck0', 0.6, 0.92, 0.36], ['chest', 0.58, 0.66, 0.34], ['chest', 0.6, 0.38, 0.32],
    ['body', 0.58, 0.08, 0.32], ['body', 0.54, -0.22, 0.32], ['body', 0.48, -0.52, 0.3], ['body', 0.41, -0.82, 0.28], ...TAIL.slice(0, -1).flatMap((z, i) => [[`tail${i}`, 0.34 - i * 0.056, z, 0.26 - i * 0.02], [`tail${i}`, 0.31 - i * 0.056, z - 0.29, 0.24 - i * 0.02]])];
  spine.forEach(([bone, y, z, len], i) => {
    const L = len * (boss ? 1.2 : 0.8);
    k.add(bone, thorn(0.06, L, [0, 0.72, -0.8], 5), ICE, [0, y - 0.05, z], [0, 0, 0], [0.55, 1, 1.25]);
    if (boss && i < 9) for (const x of [-1, 1]) k.add(bone, thorn(0.035, L * 0.6, [x * 0.55, 0.6, -0.85], 5), ICE, [0.09 * x, y - 0.07, z + 0.06]);
  });
  // The end of the tail is a blade of ice.
  k.add('tail5', orb(0.2, 12), ICE, [0, -0.02, -4.12], [0, 0, 0], [0.16, 1.15, 2]);
  for (const s of [-1, 1]) k.add('tail4', thorn(0.05, 0.42, [s * 0.9, 0.1, -0.8], 5), ICE, [0, 0, -3.85]);
  return k.build();
}

const geometry = (boss) => once(`dragon-${boss}`, () => ({
  body: once('dragon-body', () => sculpt(shapes, BONES, { cell: 0.043, blend: 0.13, soft: 0.1, pad: 0.12 })),
  hard: hardParts(boss),
}));

export class DragonView {
  constructor({ type }) {
    const boss = (this.boss = type === 'dragon');
    const skin = skinMaterial('dragon', { rim: '#b9d2ff', rimPower: 0.55, roughness: 0.42 }, {
      common: `float scaleRow(vec3 r) { vec2 p = vec2(r.y + abs(r.x) * 0.85, r.z) * 17.0; p.x += 0.5 * mod(floor(p.y), 2.0); vec2 f = fract(p) - 0.5; return smoothstep(0.62, 0.15, length(f * vec2(1.0, 0.85) + vec2(0.0, 0.22))); }`,
      color: `float near = smoothstep(34.0, 9.0, length(vViewPosition)); diffuseColor.rgb *= mix(1.0, 0.7 + 0.42 * scaleRow(vRest), near);`,
      height: 'scaleRow(vRest) * 0.013 * smoothstep(22.0, 6.0, length(vViewPosition))',
    });
    // When he breathes in, cold light climbs his throat and shows through the skin.
    this.throat = { value: 0 };
    const base = skin.material.onBeforeCompile;
    skin.material.onBeforeCompile = (s) => {
      base(s);
      s.uniforms.uThroat = this.throat;
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uThroat;\nvoid main() {').replace('#include <opaque_fragment>', `
        { float up = smoothstep(0.3, 2.5, vRest.z), lit = smoothstep(uThroat * 1.35 - 1.0, uThroat * 1.35 - 0.3, 1.0 - abs(up - uThroat)) * smoothstep(0.35, -0.2, vRest.y - vRest.z * 0.42 + 0.02);
          outgoingLight += vec3(0.16, 0.7, 1.5) * lit * uThroat * 0.75 * step(0.35, vRest.z); }
        #include <opaque_fragment>`);
    };
    assemble(this, BONES, geometry(boss), skin, { hot: 1.6, core: 1, frost: 0 }, boss ? 2.35 : 0.68);
    this.rig.skin(once('dragon-sails', sails), sailMaterial(skin.uniforms.uFlash));
    this.eye = new THREE.MeshBasicMaterial();
    this.mouthGlow = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const x of [-1, 1]) this.rig.attach('head', new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), this.eye), [0.165 * x, 0.978, 2.53]).scale.set(0.6, 0.62, 1.05);
    this.ember = this.rig.attach('head', new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), this.mouthGlow), [0, 0.76, 2.5]);
    this.ember.userData.keep = true;
    this.rig.compact();
    this.ph = Math.random() * 6;
    Object.assign(this, { bank: 0, tuck: 0, raise: 0, gape: 0, gulp: 0, limp: 0, reach: 0, dip: 0, lastYaw: null });
    this.wake = Array.from({ length: 26 }, () => [0, 0]);
  }
  mouth(out) {
    return this.rig.bones.head.localToWorld(out.set(0, -0.08, 0.86));
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state, big = this.boss;
    this.group.position.set(e.x, e.y - (big ? 0.7 : 0.2), e.z);
    const turn = this.lastYaw === null || dt <= 0 ? 0 : Math.atan2(Math.sin(e.yaw - this.lastYaw), Math.cos(e.yaw - this.lastYaw)) / dt;
    this.lastYaw = e.yaw;
    const to = (k, v, rate) => (this[k] = damp(this[k], v, rate, dt));
    to('bank', clamp(-turn * (big ? 0.5 : 0.4), -0.95, 0.95), 4);
    const dive = to('tuck', st === 'dive' ? 1 : 0, 9), raise = to('raise', st === 'windup' ? 1 : 0, 6), gape = to('gape', ['breath', 'volley'].includes(st) ? 1 : st === 'dive' ? 0.8 : st === 'inhale' ? 0.25 : st === 'tired' ? 0.35 + 0.2 * Math.sin(t * 7) : 0.06, 10);
    const gulp = to('gulp', st === 'inhale' ? Math.min(1, e.t / 1.1) : st === 'breath' ? 1 : st === 'volley' || (!big && raise > 0.3) ? 0.75 : 0, st === 'inhale' ? 7 : 5), limp = to('limp', st === 'tired' || e.shock > 0 ? 1 : 0, 4), reach = to('reach', st === 'breath' || st === 'volley' ? 1 : 0, 9);
    this.group.rotation.set(-(e.pitch ?? 0) + raise * -0.3 + limp * -0.22, e.yaw, this.bank + Math.sin(t * 1.9) * 0.05 * limp);

    // Wings: the shoulder leads, elbow and tip come late. Down hard and open, up soft and half folded.
    const rate = (big ? 3.3 : 6.4) * (1 + raise * 0.5 + limp * 0.35 + reach * 0.3);
    this.ph += dt * rate;
    const glide = st === 'circle' ? step(Math.sin(t * 0.55 + e.id), 0.2, 0.8) : 0, amp = (0.62 - glide * 0.48 + limp * 0.12) * (1 - dive);
    const beat = Math.sin(this.ph), lift = Math.max(0, Math.cos(this.ph)) * amp;
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      b[`wing${s}`].rotation.set(beat * 0.08, x * (dive * 0.95 - raise * 0.2 + lift * 0.18), x * (beat * amp + 0.14 + raise * 0.62 - dive * 0.16 - limp * 0.12 + glide * 0.1));
      b[`fore${s}`].rotation.set(0, x * (-dive * 0.75 - lift * 0.35), x * (Math.sin(this.ph - 0.75) * amp * 0.62 - lift * 0.3 - raise * 0.1 - 0.1));
      b[`tip${s}`].rotation.set(0, x * (dive * 1.25 + lift * 0.5 + limp * 0.15), x * (Math.sin(this.ph - 1.45) * amp * 0.75 - 0.05 + raise * 0.25));
      // Legs tucked up behind, reaching out talons first when he strikes.
      const kick = Math.sin(this.ph - 0.6) * 0.08;
      b[`thigh${s}`].rotation.set(0.15 + kick - dive * 0.95 - raise * 0.25 + limp * -0.7, 0, x * 0.06);
      b[`shin${s}`].rotation.set(0.2 - dive * 0.7 + limp * 0.3, 0, 0);
      b[`arm${s}`].rotation.set(0.65 - dive * 1.5 - raise * 0.4 - limp * 0.4 + kick, 0, x * (0.05 + raise * 0.25));
      b[`paw${s}`].rotation.set(0.5 - dive * 0.7, 0, 0);
    }
    b.body.position.y = -beat * 0.1 * amp;
    b.chest.rotation.x = -gulp * 0.1 * (1 - reach) + dive * 0.06;
    const puff = 1 + gulp * 0.13 * (1 - reach) + Math.sin(t * (limp > 0.5 ? 7 : 2.2)) * 0.015 * (1 + limp * 2);
    b.chest.scale.setScalar(puff);
    for (const k of ['neck0', 'wingL', 'wingR', 'armL', 'armR']) b[k].scale.setScalar(1 / puff);

    // Where he turned a moment ago, his tail is turning now.
    this.wake.unshift([turn, (e.vy ?? 0) * 0.02 + (e.pitch ?? 0)]);
    this.wake.length = 26;
    // Neck: an S that straightens to strike, coils back to breathe in, and weaves when he is only flying.
    const aim = e.beam ? { yaw: Math.atan2(Math.sin(e.beam.yaw - e.yaw), Math.cos(e.beam.yaw - e.yaw)), pitch: e.beam.pitch } : { yaw: st === 'circle' || dive > 0.3 ? 0 : clamp(Math.atan2(Math.sin((this.aim ?? e.yaw) - e.yaw), Math.cos((this.aim ?? e.yaw) - e.yaw)), -0.9, 0.9), pitch: 0 };
    this.lookYaw = damp(this.lookYaw ?? 0, aim.yaw, 9, dt);
    this.lookPitch = damp(this.lookPitch ?? 0, aim.pitch, 9, dt);
    const coil = clamp(gulp * (1 - reach) + raise * 0.9, 0, 1), sway = (i) => Math.sin(t * 1.7 - i * 0.85 + e.id) * 0.07 * (1 - reach) * (1 - dive);
    const lead = clamp(turn * 0.12, -0.24, 0.24) * (1 - reach);
    for (let i = 0; i < 3; i++)
      b[`neck${i}`].rotation.set([-0.55, -0.35, 0.35][i] * coil + [0.18, 0.12, 0.06][i] * dive + 0.16 * limp + Math.sin(this.ph - 0.4 - i * 0.5) * 0.045 * (1 - dive) + [0.14, 0.03, -0.1][i] * reach - this.lookPitch * 0.25, sway(i) + lead + this.lookYaw * 0.25, 0);
    b.head.rotation.set(0.5 * coil * 1.15 + 0.16 * limp - 0.32 * dive - 0.02 * reach + Math.sin(this.ph - 1.9) * 0.05 * (1 - dive) - this.lookPitch * 0.25, sway(3) + lead + this.lookYaw * 0.25 + (st === 'breath' ? Math.sin(t * 43) * 0.018 : 0), -this.bank * 0.45 + Math.sin(t * 2.6) * 0.1 * limp);
    b.jaw.rotation.x = gape * 0.78 + (st === 'breath' ? Math.sin(t * 57) * 0.04 : 0);
    TAIL.forEach((_, i) => {
      const [y, p] = this.wake[Math.min(25, 3 + i * 4)];
      b[`tail${i}`].rotation.set(Math.sin(this.ph - 0.9 - i * 0.62) * 0.085 * (1 - dive * 0.7) + clamp(p, -0.5, 0.5) * 0.12 - limp * 0.11 - raise * 0.06, clamp(-y * 0.15, -0.34, 0.34) + Math.sin(t * 1.7 - 2.4 - i * 0.7 + e.id) * 0.085, 0);
    });

    this.throat.value = gulp * (st === 'breath' ? 0.92 + 0.08 * Math.sin(t * 40) : 1);
    const hot = gulp * (0.4 + gape);
    this.mouthGlow.color.set('#58cbff').multiplyScalar(hot * 3);
    this.ember.scale.setScalar(0.6 + gape * 0.9);
    this.eye.color.set(limp > 0.5 ? '#6f8fb0' : '#7fe4ff').multiplyScalar(2 + raise * 6 + gulp * 5 + dive * 4);
  }
}
