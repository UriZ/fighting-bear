import * as THREE from 'three';
import { ball, both, limb, sculpt } from './sculpt.js';
import { Rig } from './rig.js';
import { compact, furMaterials, glow, ivory, metal, spikes, wetMaterial } from './materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const damp = THREE.MathUtils.damp;
const RED = '#ff2a1c';
const memo = {};
const once = (k, f) => (memo[k] ??= f());

// ── Wolf ──────────────────────────────────────────────────────────────────
const WOLF_BONES = [
  { name: 'hips', pos: [0, 0.86, -0.45] },
  { name: 'spine', parent: 'hips', pos: [0, 0.88, -0.1] },
  { name: 'chest', parent: 'spine', pos: [0, 0.88, 0.22] },
  { name: 'neck', parent: 'chest', pos: [0, 0.98, 0.45] },
  { name: 'head', parent: 'neck', pos: [0, 1.16, 0.72] },
  { name: 'jaw', parent: 'head', pos: [0, 1.1, 0.84] },
  { name: 'tail', parent: 'hips', pos: [0, 0.92, -0.66] },
  { name: 'tail2', parent: 'tail', pos: [0, 0.76, -1.0] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `fu${s}`, parent: 'chest', pos: [0.14 * x, 0.78, 0.36] },
      { name: `fl${s}`, parent: `fu${s}`, pos: [0.15 * x, 0.46, 0.26] },
      { name: `fp${s}`, parent: `fl${s}`, pos: [0.15 * x, 0.07, 0.36] },
      { name: `hu${s}`, parent: 'hips', pos: [0.14 * x, 0.82, -0.48] },
      { name: `hl${s}`, parent: `hu${s}`, pos: [0.15 * x, 0.46, -0.38] },
      { name: `hp${s}`, parent: `hl${s}`, pos: [0.15 * x, 0.07, -0.58] },
    ];
  }),
];
/** Coats: `body`, `dark` (ears, muzzle, mane, tail tip), `light` (throat, belly, feet) and `back`, the saddle along the spine. */
export const COATS = {
  grey: { body: '#3b4152', dark: '#1e212c', light: '#7c8496', back: '#12141c' },
  // White, for the snow: shaded cool and creamy so he's still a shape against it, not a hole in it.
  white: { body: '#f1f5fa', dark: '#b3bfcc', light: '#ffffff', back: '#e2e9f1' },
};
const wolfShapes = ({ body: G1, dark: G2, light: G3 }) => [
  ball('hips', [0, 0.86, -0.48], [0.19, 0.2, 0.26], { color: G1 }),
  limb('spine', [0, 0.86, -0.35], [0, 0.86, 0.15], 0.17, 0.22, { color: G1 }),
  ball('chest', [0, 0.84, 0.28], [0.22, 0.3, 0.32], { color: G1 }),
  ball('chest', [0, 1.06, 0.2], [0.14, 0.12, 0.28], { color: G2, fur: 1.5 }),
  limb('neck', [0, 0.94, 0.42], [0, 1.16, 0.68], 0.24, 0.16, { color: G2, fur: 1.5 }),
  ball('chest', [0, 0.78, 0.5], [0.13, 0.2, 0.12], { color: G3, fur: 1.4 }),
  ball('head', [0, 1.22, 0.8], [0.145, 0.125, 0.16], { color: G1, fur: 0.6 }),
  ...both(ball('head', [0.09, 1.16, 0.78], [0.08, 0.09, 0.1], { color: G3, fur: 1.1 })),
  limb('head', [0, 1.19, 0.9], [0, 1.16, 1.16], 0.082, 0.052, { color: G2, fur: 0.2, k: 0.05 }),
  ball('head', [0, 1.185, 1.215], [0.032, 0.026, 0.025], { color: '#050507', fur: 0, k: 0.01 }),
  ...both(limb('head', [0.03, 1.28, 0.93], [0.1, 1.31, 0.86], 0.022, 0.03, { color: G2, fur: 0.3, k: 0.03 })),
  ...both(limb('head', [0.085, 1.3, 0.74], [0.115, 1.48, 0.69], 0.058, 0.014, { color: G2, fur: 0.35, k: 0.03, squash: [1, 1, 0.6] })),
  ball('head', [0, 1.1, 0.92], [0.05, 0.035, 0.1], { color: '#4d0f14', fur: 0, k: 0.015 }),
  limb('jaw', [0, 1.07, 0.86], [0, 0.99, 1.09], 0.05, 0.032, { color: G3, fur: 0.2, k: 0.02 }),
  limb('tail', [0, 0.92, -0.66], [0, 0.76, -1.0], 0.07, 0.11, { color: G1, fur: 1.5 }),
  limb('tail2', [0, 0.76, -1.0], [0, 0.58, -1.3], 0.11, 0.03, { color: G2, fur: 1.5 }),
  ...both(limb('fuL', [0.14, 0.8, 0.34], [0.15, 0.46, 0.26], 0.13, 0.075, { color: G1, fur: 0.7 })),
  ...both(limb('flL', [0.15, 0.46, 0.26], [0.15, 0.08, 0.36], 0.065, 0.045, { color: G3, fur: 0.35, k: 0.04 })),
  ...both(ball('fpL', [0.15, 0.05, 0.41], [0.062, 0.05, 0.1], { color: G3, fur: 0.25, k: 0.03 })),
  ...both(limb('huL', [0.14, 0.8, -0.48], [0.15, 0.46, -0.38], 0.17, 0.085, { color: G1, fur: 0.8 })),
  ...both(limb('hlL', [0.15, 0.46, -0.38], [0.15, 0.08, -0.58], 0.07, 0.045, { color: G3, fur: 0.4, k: 0.04 })),
  ...both(ball('hpL', [0.15, 0.05, -0.53], [0.062, 0.05, 0.1], { color: G3, fur: 0.25, k: 0.03 })),
];

export class WolfView {
  constructor({ scale, alpha, coat = 'grey' }) {
    const c = COATS[coat];
    const geo = once(`wolf-${coat}`, () => sculpt(wolfShapes(c), WOLF_BONES, {
      cell: 0.023, blend: 0.1, soft: 0.04,
      paint: (p, out) => {
        if (p.y < 0.72 && p.y > 0.5 && Math.abs(p.x) < 0.12) out.color.lerp(new THREE.Color(c.light), 0.6);
        if (p.y > 0.98 && p.z < 0.6) out.color.lerp(new THREE.Color(c.back), 0.6);
      },
    }));
    const rig = (this.rig = new Rig(WOLF_BONES));
    this.group = new THREE.Group();
    rig.group.scale.setScalar(scale);
    this.group.add(rig.group);
    const fur = furMaterials({ shells: 7, length: 0.085, density: 2.1, rim: alpha ? '#ff6a5a' : '#79c8ff', rimPower: alpha ? 0.3 : 0.6, root: coat === 'white' ? 0.68 : 0.35, droop: 0.5 });
    this.uniforms = fur.uniforms;
    fur.layers.forEach((m, i) => rig.skin(geo, m, { cast: i === 0, order: i, warm: i === 0 }));
    for (const s of ['L', 'R']) {
      rig.defineLimb(`f${s}`, `fu${s}`, `fl${s}`, `fp${s}`);
      rig.defineLimb(`h${s}`, `hu${s}`, `hl${s}`, `hp${s}`);
    }
    this.eye = glow(RED, 3);
    for (const x of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), this.eye);
      e.scale.set(1.3, 0.65, 0.7);
      e.rotation.z = 0.35 * x;
      rig.attach('head', e, [0.068 * x, 1.245, 0.935]);
    }
    const up = [], low = [];
    for (const x of [-1, 1]) {
      up.push({ p: [0.036 * x, 1.125, 1.13], dir: [0, -1, 0], len: 0.075, r: 0.012 });
      low.push({ p: [0.025 * x, 1.02, 1.08], dir: [0, 1, 0.1], len: 0.06, r: 0.01 });
      for (let i = 0; i < 4; i++) {
        up.push({ p: [0.045 * x, 1.125, 1.07 - i * 0.04], dir: [0, -1, 0], len: 0.032, r: 0.009 });
        low.push({ p: [0.03 * x, 1.045 + i * 0.012, 1.04 - i * 0.04], dir: [0, 1, 0], len: 0.028, r: 0.008 });
      }
    }
    rig.attach('head', spikes(up, ivory()), [0, 0, 0]);
    rig.attach('jaw', spikes(low, ivory()), [0, 0, 0]);
    // Spiked control collar, the thing that made them wicked.
    const collar = new THREE.Group();
    const steel = metal('#2c303b', 0.4);
    collar.add(new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.035, 10, 26), steel));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.026, alpha ? 0.16 : 0.09, 6), steel);
      c.position.set(Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0);
      c.rotation.z = a - Math.PI / 2;
      collar.add(c);
      if (i % 3 === 0) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), this.eye);
        l.position.set(Math.cos(a + 0.35) * 0.29, Math.sin(a + 0.35) * 0.29, 0);
        collar.add(l);
      }
    }
    collar.rotation.x = -0.75;
    rig.attach('neck', collar, [0, 1.03, 0.53]);
    rig.compact();
    this.ph = Math.random() * 6;
    this.run = 0;
    this.crouch = 0;
    this.pounce = 0;
  }

  update(e, dt, t) {
    const { bones: b, rest } = this.rig;
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.y = e.yaw;
    const still = e.stun > 0;
    this.run = damp(this.run, Math.min(1, e.speed / 6), 8, dt);
    this.crouch = damp(this.crouch, e.state === 'windup' || still ? 1 : 0, 12, dt);
    this.pounce = damp(this.pounce, e.state === 'lunge' ? 1 : 0, 18, dt);
    this.ph += dt * (3 + this.run * 10);
    const r = this.run * (1 - this.pounce), c = this.crouch, ph = this.ph, po = this.pounce;
    b.hips.position.y = rest.hips.y - c * 0.16 + Math.sin(ph * 2) * 0.04 * r - 0.03;
    b.hips.rotation.set(c * 0.22 + Math.sin(ph) * 0.1 * r - po * 0.25, 0, 0);
    b.spine.rotation.x = -Math.sin(ph) * 0.14 * r + c * 0.08;
    b.chest.rotation.x = -Math.sin(ph) * 0.08 * r;
    b.neck.rotation.set(c * 0.1 + r * 0.2 - 0.05, 0, 0);
    b.head.rotation.set(-c * 0.35 - r * 0.12 + po * -0.1, still ? Math.sin(t * 9) * 0.35 : Math.sin(t * 1.4 + e.id) * 0.06, 0);
    b.jaw.rotation.x = po * 0.35 + c * (0.1 + Math.sin(t * 40) * 0.03) - (1 - Math.max(po, c)) * 0.24;
    b.tail.rotation.set(-0.3 * r + c * 0.2 - po * 0.6, Math.sin(t * 5 + e.id) * 0.25, 0);
    b.tail2.rotation.y = Math.sin(t * 5 + e.id - 0.8) * 0.3;
    this.group.updateWorldMatrix(true, false);
    b.hips.updateWorldMatrix(true, true);
    for (const [n, s, x, z, off, pole] of [['f', 'L', 0.15, 0.38, 0, -1], ['f', 'R', -0.15, 0.38, 0.7, -1], ['h', 'L', 0.15, -0.56, Math.PI, 1], ['h', 'R', -0.15, -0.56, Math.PI + 0.7, 1]]) {
      const k = ph + off;
      const foot = V(x * (1 + c * 0.5), 0.07 + Math.max(0, Math.cos(k)) * 0.2 * r, z + Math.sin(k) * 0.34 * r + (n === 'f' ? c * 0.16 : 0));
      foot.lerp(n === 'f' ? V(x, 0.5, 0.95) : V(x, 0.25, -1.05), po);
      this.rig.reach(`${n}${s}`, foot, V(0, 0, pole));
      if (po > 0.05) b[`${n}p${s}`].rotateX(po * (n === 'f' ? -0.3 : 1));
    }
    this.eye.color.set(RED).multiplyScalar(2.5 + c * 7 + Math.sin(t * 9 + e.id) * 0.5);
  }
}

// ── Sea beasts ────────────────────────────────────────────────────────────
export const spineBones = (L) => [
  { name: 'body', pos: [0, 0, 0.25 * L] },
  { name: 'head', parent: 'body', pos: [0, 0, 0.5 * L] },
  { name: 'jaw', parent: 'head', pos: [0, -0.06 * L, 0.55 * L] },
  { name: 'finL', parent: 'body', pos: [0.1 * L, -0.06 * L, 0.3 * L] },
  { name: 'finR', parent: 'body', pos: [-0.1 * L, -0.06 * L, 0.3 * L] },
  { name: 'mid', parent: 'body', pos: [0, 0, -0.1 * L] },
  { name: 'rear', parent: 'mid', pos: [0, 0, -0.4 * L] },
  { name: 'tail', parent: 'rear', pos: [0, 0, -0.78 * L] },
];
const SK = '#50606f', SKIN_DK = '#33404c', BELLY = '#dfe6e6', GUM = '#8c2029';
const sharkShapes = [
  limb('body', [0, 0, 1.15], [0, 0.02, 0.25], 0.43, 0.52, { color: SK, squash: [0.92, 1, 1] }),
  limb('mid', [0, 0.02, 0.25], [0, 0.03, -0.7], 0.52, 0.36, { color: SK }),
  limb('rear', [0, 0.03, -0.7], [0, 0.04, -1.7], 0.36, 0.12, { color: SK }),
  limb('head', [0, 0.06, 1.2], [0, 0.1, 2.0], 0.42, 0.1, { color: SK }),
  limb('body', [0, 0.42, 0.35], [0, 1.18, -0.25], 0.42, 0.06, { color: SKIN_DK, squash: [0.13, 1, 1], k: 0.1 }),
  limb('rear', [0, 0.2, -1.15], [0, 0.4, -1.35], 0.12, 0.03, { color: SKIN_DK, squash: [0.2, 1, 1], k: 0.04 }),
  ...both(limb('finL', [0.36, -0.2, 0.8], [1.35, -0.48, 0.2], 0.32, 0.07, { color: SKIN_DK, squash: [1, 0.16, 1], k: 0.08 })),
  limb('tail', [0, 0.1, -1.72], [0, 1.0, -2.35], 0.2, 0.05, { color: SKIN_DK, squash: [0.2, 1, 1], k: 0.06 }),
  limb('tail', [0, 0, -1.72], [0, -0.55, -2.1], 0.17, 0.05, { color: SKIN_DK, squash: [0.2, 1, 1], k: 0.06 }),
  // Gaping mouth.
  ball('head', [0, -0.2, 1.5], [0.27, 0.16, 0.36], { sub: true, color: GUM, k: 0.03, rot: [-0.25, 0, 0] }),
  limb('jaw', [0, -0.3, 1.1], [0, -0.47, 1.52], 0.24, 0.15, { color: BELLY, squash: [1.15, 0.75, 1], k: 0.05 }),
  ball('jaw', [0, -0.25, 1.4], [0.17, 0.07, 0.26], { color: GUM, k: 0.02, rot: [0.35, 0, 0] }),
];
const BLK = '#0e1118', WHT = '#eef3f5';
const orcaShapes = [
  limb('body', [0, 0.1, 2.0], [0, 0.12, 0.4], 1.0, 1.22, { color: BLK }),
  limb('mid', [0, 0.12, 0.4], [0, 0.1, -1.3], 1.22, 0.84, { color: BLK }),
  limb('rear', [0, 0.1, -1.3], [0, 0.05, -3.2], 0.84, 0.24, { color: BLK }),
  limb('head', [0, 0.14, 2.1], [0, 0.12, 3.2], 0.97, 0.56, { color: BLK, k: 0.4 }),
  ball('head', [0, 0.1, 3.5], [0.48, 0.34, 0.5], { color: BLK, k: 0.4 }),
  limb('body', [0, 1.1, 0.55], [0, 3.0, -0.35], 0.72, 0.1, { color: BLK, squash: [0.14, 1, 1], k: 0.25 }),
  ...both(limb('finL', [0.8, -0.5, 1.6], [2.3, -1.15, 0.85], 0.5, 0.42, { color: BLK, squash: [1, 0.2, 1], k: 0.15 })),
  ...both(limb('tail', [0.1, 0.05, -3.2], [1.55, 0.1, -3.95], 0.46, 0.1, { color: BLK, squash: [1, 0.17, 1], k: 0.12 })),
  ball('head', [0, -0.32, 3.15], [0.5, 0.2, 0.95], { sub: true, color: GUM, k: 0.05, rot: [-0.12, 0, 0] }),
  limb('jaw', [0, -0.55, 2.2], [0, -0.82, 3.35], 0.46, 0.27, { color: WHT, squash: [1.1, 0.7, 1], k: 0.1 }),
  ball('jaw', [0, -0.5, 2.95], [0.33, 0.1, 0.7], { color: GUM, k: 0.03, rot: [0.24, 0, 0] }),
];

export class SwimmerView {
  constructor(key, L, shapes, { cell, blend, paint, rim, rimPower, roughness }) {
    const bones = once(`${key}Bones`, () => spineBones(L));
    const geo = once(key, () => sculpt(shapes, bones, { cell, blend, soft: blend * 0.9, paint }));
    const rig = (this.rig = new Rig(bones));
    this.L = L;
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.group.add(rig.group);
    const wet = wetMaterial({ rim, rimPower, roughness });
    this.uniforms = wet.uniforms;
    rig.skin(geo, wet.material, { warm: true });
    this.eye = glow(RED, 3);
    this.ph = Math.random() * 6;
    this.open = 0;
    this.roll = 0;
  }
  eyes(pos, r) {
    for (const x of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(r * 1.5, 14, 10), new THREE.MeshStandardMaterial({ color: '#07080b', roughness: 0.5 }));
      socket.scale.set(0.6, 0.8, 1.2);
      const e = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), this.eye);
      e.scale.set(0.8, 0.62, 1.3);
      e.rotation.x = 0.4;
      this.rig.attach('head', socket, [(pos[0] - r * 0.35) * x, pos[1], pos[2]]);
      this.rig.attach('head', e, [(pos[0] + r * 0.25) * x, pos[1], pos[2]]);
    }
  }
  /** A row of teeth along a U-shaped jaw line. */
  teeth(bone, { w, y, z0, z1, n, len, r, dir, rise = 0 }) {
    const list = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * Math.PI;
      const k = Math.cos(a);
      list.push({ p: [Math.sin(a) * w, y + rise * (1 - k), z0 + (z1 - z0) * k], dir: [Math.sin(a) * 0.15, dir, 0.12], len: len * (0.8 + 0.35 * (i % 2)), r });
    }
    this.rig.attach(bone, spikes(list, ivory()), [0, 0, 0]);
  }
  swim(e, dt, t, { vertical, gape }) {
    const b = this.rig.bones;
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(-e.pitch, e.yaw, 0);
    this.ph += dt * (2 + e.speed * 0.55);
    this.open = damp(this.open, gape, 9, dt);
    const ax = vertical ? 'x' : 'y';
    const amp = (e.state === 'leap' ? 0.22 : 0.13) + Math.min(0.08, e.speed * 0.008);
    b.mid.rotation[ax] = Math.sin(this.ph) * amp;
    b.rear.rotation[ax] = Math.sin(this.ph - 0.9) * amp * 1.5;
    b.tail.rotation[ax] = Math.sin(this.ph - 1.8) * amp * 2.2;
    b.head.rotation[ax] = -Math.sin(this.ph) * amp * 0.35;
    if (!vertical) b.head.rotation.x = -this.open * 0.22;
    b.jaw.rotation.x = (1 - this.open) * -0.32 + this.open * 0.2;
    b.finL.rotation.z = Math.sin(t * 2) * 0.1 - this.open * 0.25;
    b.finR.rotation.z = -b.finL.rotation.z;
  }
}

export class SharkView extends SwimmerView {
  constructor() {
    super('shark', 2, sharkShapes, {
      cell: 0.034, blend: 0.16, rim: '#8fd8ff', rimPower: 0.55,
      paint: (p, out) => {
        const gum = out.color.r > out.color.g * 1.6;
        if (gum) return;
        const line = -0.1 + Math.sin(p.z * 7) * 0.035 - Math.max(0, p.z - 1.2) * 0.02;
        if (p.y < line && p.z > -1.7 && Math.abs(p.x) < 0.55) out.color.lerp(new THREE.Color(BELLY), THREE.MathUtils.smoothstep(line - p.y, 0, 0.06));
        for (let g = 0; g < 5; g++) {
          const gz = 0.72 + g * 0.085;
          if (Math.abs(p.z - gz - Math.abs(p.y) * 0.1) < 0.02 && Math.abs(p.y + 0.02) < 0.24 && Math.abs(p.x) > 0.3) out.color.multiplyScalar(0.25);
        }
      },
    });
    this.eyes([0.275, 0.13, 1.52], 0.05);
    this.teeth('head', { w: 0.22, y: -0.08, z0: 1.28, z1: 1.78, n: 16, len: 0.13, r: 0.032, dir: -1 });
    this.teeth('head', { w: 0.18, y: -0.06, z0: 1.24, z1: 1.68, n: 12, len: 0.1, r: 0.028, dir: -1 });
    this.teeth('jaw', { w: 0.19, y: -0.37, z0: 1.2, z1: 1.6, n: 14, len: 0.12, r: 0.03, dir: 1, rise: 0.12 });
    this.rig.compact();
    this.group.scale.setScalar(1.25);
  }
  update(e, dt, t) {
    const hot = e.state === 'windup' || e.state === 'leap';
    this.swim(e, dt, t, { vertical: false, gape: e.state === 'leap' ? 1 : hot ? 0.6 : 0.15 });
    this.roll = damp(this.roll, e.state === 'leap' ? Math.sin(e.t * 5) * 0.4 : 0, 6, dt);
    this.group.rotation.z = this.roll;
    this.eye.color.set(RED).multiplyScalar(hot ? 8 : 3);
  }
}

export class OrcaView extends SwimmerView {
  constructor({ boss = true } = {}) {
    const patch = (p, c, r, tilt) => {
      const x = Math.abs(p.x) - c[0], y = p.y - c[1] - (p.z - c[2]) * tilt, z = p.z - c[2];
      return Math.hypot(x / r[0], y / r[1], z / r[2]);
    };
    const white = new THREE.Color(WHT), grey = new THREE.Color('#59636f');
    super('orca', 4, orcaShapes, {
      cell: 0.062, blend: 0.4, rim: '#8fe6ff', rimPower: 0.75,
      paint: (p, out) => {
        if (out.color.r > out.color.g * 1.6) return;
        const s = THREE.MathUtils.smoothstep;
        // Eye patch, belly, flank sweep and saddle.
        let w = 1 - s(patch(p, [0.8, 0.5, 2.35], [0.7, 0.21, 0.6], -0.18), 0.88, 1.05);
        if (Math.abs(p.x) < 1.15) w = Math.max(w, s(-0.5 - p.y + Math.sin(p.z * 1.4 + 0.5) * 0.12, -0.03, 0.05));
        w = Math.max(w, 1 - s(patch(p, [0.75, -0.2, -1.1], [0.8, 0.28, 1.0], -0.42), 0.9, 1.05));
        if (Math.abs(p.x) > 1.2 && p.y < 0 && p.z > 0) w = 0;
        out.color.lerp(white, w);
        const sad = 1 - s(patch(p, [0.3, 1.0, -0.75], [0.6, 0.3, 0.62], 0.1), 0.6, 1.1);
        if (p.y > 0.6 && p.y < 1.4) out.color.lerp(grey, sad * 0.8 * (1 - w));
      },
    });
    this.eyes([0.83, 0.2, 2.8], 0.1);
    this.teeth('head', { w: 0.42, y: -0.18, z0: 2.6, z1: 3.75, n: 20, len: 0.24, r: 0.06, dir: -1 });
    this.teeth('jaw', { w: 0.36, y: -0.66, z0: 2.4, z1: 3.45, n: 18, len: 0.22, r: 0.055, dir: 1, rise: 0.18 });
    this.addHarness();
    this.scale = boss ? 1.25 : 0.52;
    this.group.scale.setScalar(this.scale);
  }

  /** Back turret, saddle plates and glowing reactor pods, as in the key art. */
  addHarness() {
    const steel = metal('#3a404c', 0.42), dark = metal('#1c2028', 0.5);
    const core = (this.lamp = glow('#ff7a1e', 3));
    const red = (this.redLamp = glow(RED, 2.5));
    const H = Math.PI / 2;
    const add = (g, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    const band = (z, r, y) => {
      const g = new THREE.Group();
      add(g, new THREE.TorusGeometry(r, 0.07, 8, 48), dark, 0, 0, 0).scale.z = 2.4;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        add(g, new THREE.BoxGeometry(0.13, 0.4, 0.36), steel, Math.cos(a) * (r + 0.03), Math.sin(a) * (r + 0.03), 0, 0, 0, a);
      }
      this.rig.attach('body', g, [0, y, z]);
    };
    band(1.45, 1.13, 0.11);
    band(0.0, 1.22, 0.12);
    for (const x of [-1, 1]) {
      const pod = new THREE.Group();
      add(pod, new THREE.CylinderGeometry(0.62, 0.7, 0.3, 8), steel, 0, 0, 0, 0, 0.39, H);
      add(pod, new THREE.CylinderGeometry(0.46, 0.5, 0.2, 24), dark, 0.14 * x, 0, 0, 0, 0, H);
      add(pod, new THREE.SphereGeometry(0.33, 24, 16), core, 0.17 * x, 0, 0).scale.x = 0.5;
      add(pod, new THREE.TorusGeometry(0.38, 0.05, 10, 28), steel, 0.25 * x, 0, 0, 0, H, 0);
      add(pod, new THREE.BoxGeometry(0.3, 0.5, 1.5), steel, -0.06 * x, 0.2, -0.95);
      for (let i = 0; i < 3; i++) add(pod, new THREE.BoxGeometry(0.06, 0.3, 0.08), red, 0.1 * x, 0.2, -0.6 - i * 0.3);
      pod.rotation.z = 0.18 * x;
      this.rig.attach('body', pod, [1.16 * x, 0.32, 0.8]);
    }
    const gun = (this.turret = new THREE.Group());
    add(gun, new THREE.CylinderGeometry(0.34, 0.46, 0.3, 12), dark, 0, -0.16, 0);
    add(gun, new THREE.BoxGeometry(0.52, 0.4, 0.95), steel, 0, 0.16, -0.05);
    add(gun, new THREE.BoxGeometry(0.34, 0.14, 0.7), dark, 0, 0.42, -0.1);
    for (const x of [-0.15, 0.15]) {
      add(gun, new THREE.CylinderGeometry(0.085, 0.11, 1.2, 14), dark, x, 0.16, 0.95, H);
      add(gun, new THREE.CylinderGeometry(0.125, 0.125, 0.22, 14), steel, x, 0.16, 1.5, H);
      add(gun, new THREE.CylinderGeometry(0.075, 0.075, 0.24, 14), red, x, 0.16, 1.51, H);
      add(gun, new THREE.BoxGeometry(0.02, 0.06, 0.5), red, x * 1.8, 0.2, -0.05);
    }
    this.throat = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), glow(RED, 1));
    this.throat.position.set(0, 0.16, 1.75);
    gun.add(this.throat);
    this.rig.attach('body', gun, [0, 1.55, 1.75]);
    this.throat.userData.keep = gun.userData.keep = true;
    compact(gun);
    this.rig.compact();
  }

  update(e, dt, t) {
    const laser = e.state === 'laser', charge = e.state === 'laserCharge', aim = e.state === 'aim', leap = e.state === 'leap' || e.state === 'ram';
    const gape = laser || charge || leap || aim || e.state === 'windup' ? 1 : e.state === 'beached' ? 0.5 + Math.sin(t * 9) * 0.3 : 0.35;
    this.swim(e, dt, t, { vertical: true, gape });
    if (e.state === 'beached') this.group.rotation.z = Math.sin(t * 8) * 0.09;
    const k = laser ? 1 : charge ? Math.min(1, e.t / e.def.laserCharge) : aim ? Math.min(1, e.t / e.def.aim) : 0;
    this.throat.visible = k > 0;
    this.throat.scale.setScalar(0.3 + k * 1.3 + (k ? Math.sin(t * 50) * 0.1 : 0));
    this.throat.material.color.set('#ff5a3a').multiplyScalar(2 + k * 7);
    this.eye.color.set(RED).multiplyScalar(3 + k * 5);
    this.lamp.color.set('#ff7a1e').multiplyScalar(2.2 + Math.sin(t * 4 + e.id) * 0.8 + k * 3);
  }
  mouth(out) {
    return this.throat.getWorldPosition(out);
  }
}

export function createBeast(e) {
  if (['orca', 'raider', 'hunter'].includes(e.type)) return new OrcaView({ boss: e.type === 'orca' });
  if (e.type === 'shark') return new SharkView();
  return new WolfView({ scale: e.def.scale, alpha: e.type === 'alpha', coat: e.skin });
}
