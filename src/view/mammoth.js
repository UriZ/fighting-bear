// The woolly mammoth: a mountain of shaggy brown hair on four pillars, a domed head with a hump behind it,
// a trunk that never keeps still, and tusks that curl right round in front, bound in iron. His eyes are embers.
import * as THREE from 'three';
import { ball, both, limb, sculpt } from './sculpt.js';
import { IVORY, Kit, STEEL, hardMaterial, orb, ring, thorn, tube } from './arctic.js';
import { Rig } from './rig.js';
import { furMaterials } from './materials.js';
import { MAMMOTH } from '../sim/tuning.js';

const { damp, clamp, smoothstep: step } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SCALE = 2.3;
const memo = {};
const once = (k, f) => (memo[k] ??= f());

/** The trunk at rest, root to tip, as [y, z]: out from the face and hanging nearly to the ground. */
const TRUNK = [[1.66, 1.5], [1.42, 1.64], [1.18, 1.72], [0.95, 1.75], [0.73, 1.73], [0.53, 1.7], [0.38, 1.76]];
const TRUNK_R = [0.17, 0.14, 0.115, 0.098, 0.084, 0.07, 0.055];
const BONES = [
  { name: 'hips', pos: [0, 1.45, -0.72] },
  { name: 'spine', parent: 'hips', pos: [0, 1.55, -0.12] },
  { name: 'chest', parent: 'spine', pos: [0, 1.62, 0.42] },
  { name: 'neck', parent: 'chest', pos: [0, 1.78, 0.86] },
  { name: 'head', parent: 'neck', pos: [0, 1.86, 1.12] },
  ...TRUNK.slice(0, -1).map(([y, z], i) => ({ name: `k${i + 1}`, parent: i ? `k${i}` : 'head', pos: [0, y, z] })),
  { name: 'tail', parent: 'hips', pos: [0, 1.48, -1.18] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 0.4 : -0.4;
    return [
      { name: `fu${s}`, parent: 'chest', pos: [x, 1.38, 0.5] },
      { name: `fl${s}`, parent: `fu${s}`, pos: [x, 0.74, 0.56] },
      { name: `fp${s}`, parent: `fl${s}`, pos: [x, 0.1, 0.58] },
      { name: `hu${s}`, parent: 'hips', pos: [x, 1.32, -0.74] },
      { name: `hl${s}`, parent: `hu${s}`, pos: [x, 0.72, -0.8] },
      { name: `hp${s}`, parent: `hl${s}`, pos: [x, 0.1, -0.78] },
    ];
  }),
];
const COAT = '#6e4429', SHAG = '#55321e', LIGHT = '#94603c', SKIN = '#3a2c26', TOE = '#d8cbb2';
const shapes = [
  // A high hump over the shoulders, the back sloping away to low hips.
  ball('hips', [0, 1.46, -0.72], [0.54, 0.5, 0.52], { color: COAT, fur: 1.3 }),
  limb('spine', [0, 1.48, -0.6], [0, 1.6, 0.36], 0.54, 0.62, { color: COAT, fur: 1.4 }),
  ball('chest', [0, 1.62, 0.42], [0.6, 0.64, 0.56], { color: COAT, fur: 1.4 }),
  ball('chest', [0, 2.08, 0.34], [0.38, 0.3, 0.46], { color: SHAG, fur: 1.8 }),
  // Long hair hanging off his flanks and belly.
  ball('spine', [0, 1.1, -0.1], [0.5, 0.3, 0.82], { color: SHAG, fur: 2.3 }),
  ...both(ball('chest', [0.42, 1.2, 0.42], [0.2, 0.34, 0.3], { color: SHAG, fur: 2.1 })),
  limb('neck', [0, 1.7, 0.72], [0, 1.82, 1.0], 0.48, 0.42, { color: COAT, fur: 1.5 }),
  // A tall domed head, a brow over the eyes and a broad face where the trunk starts.
  ball('head', [0, 1.86, 1.14], [0.36, 0.44, 0.36], { color: COAT, fur: 1 }),
  ball('head', [0, 2.24, 1.04], [0.26, 0.26, 0.28], { color: SHAG, fur: 1.7 }),
  ball('head', [0, 1.72, 1.38], [0.27, 0.3, 0.17], { color: LIGHT, fur: 0.35 }),
  ...both(ball('head', [0.22, 1.98, 1.36], [0.11, 0.06, 0.08], { color: SHAG, fur: 0.6, k: 0.04 })),
  ...both(ball('head', [0.35, 1.86, 1.0], [0.07, 0.2, 0.17], { color: SHAG, fur: 1.2, rot: [0, 0.4, 0] })),
  ...TRUNK.slice(1).map(([y, z], i) => limb(i ? `k${i}` : 'head', [0, TRUNK[i][0], TRUNK[i][1]], [0, y, z], TRUNK_R[i], TRUNK_R[i + 1], { color: i < 2 ? LIGHT : SKIN, fur: i < 2 ? 0.3 : 0.08, k: 0.05 })),
  // Tall pillar legs, shaggy at the top.
  ...both(limb('fuL', [0.4, 1.42, 0.48], [0.4, 0.74, 0.56], 0.29, 0.23, { color: COAT, fur: 1.7 })),
  ...both(limb('flL', [0.4, 0.74, 0.56], [0.4, 0.14, 0.58], 0.23, 0.21, { color: SHAG, fur: 1.3 })),
  ...both(ball('fpL', [0.4, 0.08, 0.6], [0.24, 0.1, 0.25], { color: SKIN, fur: 0.1, k: 0.04 })),
  ...both(limb('huL', [0.4, 1.38, -0.72], [0.4, 0.72, -0.8], 0.3, 0.23, { color: COAT, fur: 1.7 })),
  ...both(limb('hlL', [0.4, 0.72, -0.8], [0.4, 0.14, -0.78], 0.23, 0.21, { color: SHAG, fur: 1.3 })),
  ...both(ball('hpL', [0.4, 0.08, -0.78], [0.23, 0.1, 0.24], { color: SKIN, fur: 0.1, k: 0.04 })),
  limb('tail', [0, 1.48, -1.18], [0, 1.05, -1.32], 0.07, 0.04, { color: COAT, fur: 0.6 }),
  ball('tail', [0, 0.97, -1.33], [0.09, 0.14, 0.09], { color: SHAG, fur: 1.8 }),
];

function geometry() {
  const fur = sculpt(shapes, BONES, {
    cell: 0.032, blend: 0.14, soft: 0.07,
    paint: (p, out) => {
      // Darker down the legs and along the underside, a little lighter on the brow.
      if (p.y < 1.0) out.color.multiplyScalar(0.82);
      if (p.z > 1.2 && p.y > 1.75) out.color.lerp(new THREE.Color(LIGHT), 0.3);
    },
  });
  const k = new Kit(BONES), IRON = { c: '#3c3f46', m: 0.8, r: 0.35 }, EYE = { c: '#ff6a1a', e: 1, r: 0.2 }, NAIL = { c: TOE, r: 0.5 };
  // The tusks: down, out, forward and up again, with iron bands and a spiked iron tip.
  const T = [[0.17, 1.6, 1.42], [0.29, 1.24, 1.66], [0.33, 1.0, 2.02], [0.22, 1.06, 2.42], [0.05, 1.34, 2.56]];
  for (const x of [-1, 1]) {
    k.add('head', tube(T, [0.08, 0.075, 0.064, 0.048, 0.022], { n: 12, seg: 22, mirrorX: x < 0 }), IVORY);
    for (const [i, s] of [[0.22, 1.04], [0.42, 0.9]]) {
      const p = new THREE.CatmullRomCurve3(T.map((q) => V(q[0] * x, q[1], q[2]))).getPoint(i);
      const t = new THREE.CatmullRomCurve3(T.map((q) => V(q[0] * x, q[1], q[2]))).getTangent(i);
      const rot = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t));
      k.add('head', ring(0.08 * s, 0.022, 16, 5), IRON, [p.x, p.y, p.z], [rot.x, rot.y, rot.z]);
    }
  }
  // An iron plate on his brow with three spikes.
  k.add('head', new THREE.SphereGeometry(0.34, 18, 8, 0, Math.PI * 2, 0, 0.9), IRON, [0, 2.0, 1.2], [1.2, 0, 0], [0.95, 1, 0.6]);
  for (const x of [-0.16, 0, 0.16]) k.add('head', thorn(0.045, x ? 0.16 : 0.22, [x * 2, 1, 0.9], 6), STEEL, [x, 2.2, 1.36]);
  // Ember eyes under heavy brows.
  k.pair('head', orb(0.065, 12), EYE, [0.23, 1.92, 1.47]);
  // Toenails round each foot.
  for (const [b, z] of [['fpL', 0.6], ['hpL', -0.78]])
    for (const a of [-0.6, -0.2, 0.2, 0.6]) k.pair(b, orb(0.06, 8), NAIL, [0.42 + Math.sin(a) * 0.24, 0.06, z + Math.cos(a) * 0.22], [0, 0, 0], [1, 0.8, 0.7]);
  return { fur, hard: k.build() };
}

export class MammothView {
  constructor() {
    const geo = once('mammoth', geometry);
    const rig = (this.rig = new Rig(BONES));
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    rig.group.scale.setScalar(SCALE);
    this.group.add(rig.group);
    const fur = furMaterials({ shells: 14, length: 0.11, density: 1.3, rim: '#ffb07a', rimPower: 0.5, root: 0.35, droop: 0.85 });
    this.uniforms = fur.uniforms;
    fur.layers.forEach((m, i) => rig.skin(geo.fur, m, { cast: i === 0, order: i, warm: i === 0 }));
    const h = hardMaterial({ hot: 2 }, fur.uniforms.uFlash);
    this.lamps = h.uniforms;
    rig.skin(geo.hard, h.material);
    for (const s of ['L', 'R']) {
      rig.defineLimb(`f${s}`, `fu${s}`, `fl${s}`, `fp${s}`);
      rig.defineLimb(`h${s}`, `hu${s}`, `hl${s}`, `hp${s}`);
    }
    for (const k of ['walk', 'low', 'rear', 'daze', 'swing', 'trumpet']) this[k] = 0;
    this.ph = 0;
  }
  /** The end of his trunk, where he trumpets from. */
  mouth(out) {
    return this.rig.bones.k6.localToWorld(out.set(0, -0.05, 0.05));
  }

  update(e, dt, t) {
    const { bones: b, rest } = this.rig;
    const st = e.state;
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(0, e.yaw, 0);
    const charging = st === 'charge';
    this.walk = damp(this.walk, Math.min(1, (e.speed ?? 0) / 6), 6, dt);
    this.low = damp(this.low, st === 'scrape' || charging ? 1 : 0, 6, dt);
    this.rear = damp(this.rear, st === 'rear' ? step(e.t, 0, MAMMOTH.rear * 0.7) : 0, st === 'stomp' ? 22 : 7, dt);
    this.daze = damp(this.daze, st === 'tired' ? 1 : 0, 5, dt);
    this.trumpet = damp(this.trumpet, st === 'rear' || (st === 'scrape' && e.t < 0.5) ? 1 : 0, 6, dt);
    this.swing = st === 'tusk' ? Math.sin(step(e.t, 0.2, MAMMOTH.tusk + 0.15) * Math.PI) * (e.t < MAMMOTH.tusk ? -0.5 : 1) : damp(this.swing, 0, 6, dt);
    // Heavy feet: slow when he walks, quick and long in a charge.
    this.ph += dt * (charging ? 9 : 1.6 + this.walk * 4) * (this.walk > 0.04 || charging ? 1 : 0);
    const { walk: w, low, rear, daze, swing, trumpet, ph } = this;
    const scrape = st === 'scrape' ? Math.sin(t * 9) : 0;
    const breath = Math.sin(t * 1.6);

    b.hips.position.y = rest.hips.y + rear * 0.08 + Math.abs(Math.sin(ph)) * 0.04 * w;
    b.hips.rotation.set(-rear * 0.6 + daze * 0.04, 0, Math.sin(ph) * 0.04 * w + daze * Math.sin(t * 2.2) * 0.05);
    b.spine.rotation.set(-rear * 0.15 + low * 0.04 + breath * 0.01, 0, -Math.sin(ph) * 0.03 * w);
    b.chest.rotation.set(-rear * 0.12 + low * 0.08, swing * 0.15, 0);
    b.neck.rotation.set(low * 0.32 - rear * 0.2 + daze * 0.35 + Math.sin(ph * 2) * 0.03 * w, swing * 0.45 + daze * Math.sin(t * 3) * 0.2, swing * 0.15);
    b.head.rotation.set(low * 0.16 - trumpet * 0.25 + daze * 0.1, swing * 0.3, 0);
    // The trunk: always swinging, curled up high to trumpet, tucked back in a charge.
    for (let i = 1; i <= 6; i++) {
      const k = i / 6;
      b[`k${i}`].rotation.set(
        -trumpet * (0.32 + k * 0.25) + low * 0.1 * k + Math.sin(t * 1.3 - i * 0.6) * 0.06 + (charging ? -0.12 : 0),
        Math.sin(t * 0.9 - i * 0.5) * (0.08 + k * 0.08) * (1 - trumpet * 0.7) + swing * 0.12,
        0,
      );
    }
    b.tail.rotation.set(Math.sin(t * 2.4) * 0.15 + w * 0.3, Math.sin(t * 1.7) * 0.35, 0);

    this.group.updateWorldMatrix(true, false);
    b.hips.updateWorldMatrix(true, true);
    for (const [n, s, x, z, off] of [['f', 'L', 0.42, 0.6, 0], ['f', 'R', -0.42, 0.6, Math.PI], ['h', 'L', 0.42, -0.78, Math.PI * 1.5], ['h', 'R', -0.42, -0.78, Math.PI * 0.5]]) {
      const k = ph + off, front = n === 'f', lift = Math.max(0, Math.cos(k)) * (charging ? 1 : w);
      const stride = charging ? 0.5 : 0.28 * w;
      const foot = V(x, 0.1 + lift * (charging ? 0.32 : 0.18), z + Math.sin(k) * stride);
      // Up on his hind legs, the front feet come off the ground and paw the air.
      if (front) foot.lerp(V(x * 0.95, 1.3 + Math.sin(t * 8 + off) * 0.08, 1.0), rear);
      if (front && s === 'R' && scrape) foot.add(V(0, Math.max(0, scrape) * 0.12, scrape * 0.18));
      this.rig.reach(`${n}${s}`, foot, V(0, 0, front ? -1 : 1));
    }
    this.lamps.uHot.value = 1.6 + low * 2 + rear * 2 + (e.hp < e.maxHp / 2 ? 1.5 : 0) + Math.sin(t * 5) * 0.3;
  }
}
