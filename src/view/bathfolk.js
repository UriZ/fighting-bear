// Who lives down the drain: shrimps in armour, puffer fish, wind-up tin divers, bath bombs, and a very large rubber duck.
import * as THREE from 'three';
import { ball, both, limb, sculpt } from './sculpt.js';
import { BLACK, DARK, IVORY, Kit, STEEL, assemble, box, cyl, hardMaterial, orb, ring, skinMaterial, thorn, tube } from './arctic.js';
import { Rig } from './rig.js';

const { damp, clamp, smoothstep } = THREE.MathUtils;
const H = Math.PI / 2, TAU = Math.PI * 2;
const memo = {};
const once = (k, f) => (memo[k] ??= f());
const RED = { c: '#ff2a12', e: 1 }, AMBER = { c: '#ff9a2e', e: -1 }, BRASS = { c: '#d9a04a', m: 0.85, r: 0.3 }, RUBBER = { c: '#15181f', r: 0.62 };

const settle = (view, e, roll = 0) => {
  view.group.position.set(e.x, e.y, e.z);
  view.group.rotation.set(-(e.pitch ?? 0), e.yaw, roll);
};
/** For what has no skin at all, only painted tin. */
function toy(view, bones, geo, lamps, scale, look = {}) {
  const rig = (view.rig = new Rig(bones));
  view.group = new THREE.Group();
  view.group.rotation.order = 'YXZ';
  rig.group.scale.setScalar(scale);
  view.group.add(rig.group);
  view.uniforms = { uFlash: { value: 0 } };
  const h = hardMaterial({ frost: 0, ...lamps, ...look }, view.uniforms.uFlash);
  view.lamps = h.uniforms;
  rig.skin(geo, h.material, { warm: true });
}
/** A little pushed spring: `x` follows `to`, and wobbles past it. */
class Wobble {
  constructor(k = 160, d = 9) { Object.assign(this, { k, d, x: 0, v: 0 }); }
  step(to, dt) {
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.v += ((to - this.x) * this.k - this.v * this.d) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

// ── Shrimp ────────────────────────────────────────────────────────────────
const TAIL = 5, arc = (i) => [0, 0.02 - 0.022 * i * i, -0.08 - 0.2 * i];
const SHRIMP_BONES = [
  { name: 'body', pos: [0, 0, 0.2] },
  ...Array.from({ length: TAIL }, (_, i) => ({ name: `t${i}`, parent: i ? `t${i - 1}` : 'body', pos: arc(i) })),
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `arm${s}`, parent: 'body', pos: [0.13 * x, -0.12, 0.5] }, { name: `claw${s}`, parent: `arm${s}`, pos: [0.3 * x, -0.16, 0.78] }, { name: `nip${s}`, parent: `claw${s}`, pos: [0.3 * x, -0.1, 0.92] },
      { name: `legs${s}`, parent: 'body', pos: [0.13 * x, -0.18, 0.2] }, { name: `feel${s}`, parent: 'body', pos: [0.06 * x, 0.08, 0.72] },
    ];
  }),
];
function shrimpGeometry() {
  const P = '#e8603a', D = '#b83420';
  const shapes = [
    ball('body', [0, 0.02, 0.28], [0.19, 0.2, 0.42], { color: P }),
    limb('body', [0, 0.1, 0.45], [0, 0.17, 0.98], 0.07, 0.012, { color: D, squash: [0.5, 1, 1], k: 0.06 }),
    ...Array.from({ length: TAIL }, (_, i) => {
      const [, y, z] = arc(i), [, y1, z1] = arc(i + 1), r = 0.185 - i * 0.022;
      return limb(`t${i}`, [0, y, z], [0, y1, z1], r, r - 0.018, { color: P, k: 0.045 });
    }),
  ];
  const [, ty, tz] = arc(TAIL);
  for (const [a, l] of [[0, 0.32], [0.55, 0.3], [-0.55, 0.3], [1.05, 0.24], [-1.05, 0.24]]) shapes.push(limb(`t${TAIL - 1}`, [0, ty, tz], [Math.sin(a) * l, ty - 0.03, tz - Math.cos(a) * l], 0.05, 0.085, { color: D, squash: [1, 0.22, 1], k: 0.03 }));
  for (const s of both(limb('clawL', [0.3, -0.16, 0.78], [0.31, -0.16, 1.0], 0.075, 0.1, { color: D, squash: [0.75, 1, 1] }))) shapes.push(s);
  for (const s of both(limb('clawL', [0.31, -0.19, 1.0], [0.27, -0.15, 1.26], 0.075, 0.02, { color: D, k: 0.03 }))) shapes.push(s);
  for (const s of both(limb('nipL', [0.3, -0.09, 0.98], [0.27, -0.11, 1.22], 0.055, 0.016, { color: '#f0a070', k: 0.015 }))) shapes.push(s);
  for (const s of both(limb('armL', [0.13, -0.12, 0.5], [0.3, -0.17, 0.78], 0.045, 0.05, { color: P, k: 0.04 }))) shapes.push(s);
  const pale = new THREE.Color('#ffd2ae');
  const body = sculpt(shapes, SHRIMP_BONES, { cell: 0.026, blend: 0.07, soft: 0.07, paint: (p, out) => out.color.lerp(pale, smoothstep(-p.y, 0.05, 0.3) * 0.75) });
  const k = new Kit(SHRIMP_BONES);
  // Eyes on stalks, long feelers, ten thin legs.
  k.pair('body', cyl(0.018, 0.026, 0.1, 8), { c: D, r: 0.4 }, [0.1, 0.17, 0.62], [0.2, 0, -0.5]);
  k.pair('body', orb(0.055, 14), BLACK, [0.135, 0.225, 0.63]);
  k.pair('body', orb(0.016, 8), { c: '#ff5a2a', e: 1 }, [0.158, 0.24, 0.674]);
  for (const x of [1, -1]) {
    const b = x > 0 ? 'L' : 'R';
    k.add(`feel${b}`, tube([[0.06 * x, 0.08, 0.72], [0.2 * x, 0.34, 1.05], [0.42 * x, 0.42, 0.7], [0.62 * x, 0.2, -0.3]], [0.014, 0.01, 0.007, 0.003], { n: 5, seg: 18 }), { c: '#f08a5a', r: 0.4 });
    k.add(`feel${b}`, tube([[0.05 * x, 0.06, 0.72], [0.12 * x, 0.14, 1.02], [0.2 * x, 0.08, 1.24]], [0.012, 0.008, 0.003], { n: 5, seg: 10 }), { c: '#f08a5a', r: 0.4 });
    for (let i = 0; i < 4; i++) k.add(`legs${b}`, tube([[0.1 * x, -0.13, 0.42 - i * 0.13], [0.24 * x, -0.2, 0.44 - i * 0.14], [0.27 * x, -0.42, 0.38 - i * 0.17]], [0.022, 0.017, 0.005], { n: 5, seg: 8 }), { c: '#e07a52', r: 0.4 });
  }
  for (let i = 0; i < TAIL - 1; i++) {
    const [, y, z] = arc(i), r = 0.2 - i * 0.022;
    // Every joint of the tail wears a band of steel; there's a red light down his back.
    k.add(`t${i}`, new THREE.CylinderGeometry(r, r * 1.05, 0.1, 18, 1, true, -1.9, 3.8).rotateX(H), i % 2 ? DARK : STEEL, [0, y, z - 0.09]);
    k.add(`t${i}`, box(0.035, 0.025, 0.09), RED, [0, y + r * 0.98, z - 0.09]);
    for (const x of [-1, 1]) k.add(`t${i}`, thorn(0.02, 0.13, [0.3 * x, -1, 0.1], 5), { c: '#f08a5a', r: 0.4 }, [0.1 * x, y - r * 0.8, z - 0.08]);
  }
  k.add('body', new THREE.CylinderGeometry(0.205, 0.2, 0.34, 20, 1, true, -1.35, 2.7).rotateX(H), STEEL, [0, 0.025, 0.24]);
  k.add('body', box(0.05, 0.03, 0.3), RED, [0, 0.232, 0.24]);
  k.pair('body', orb(0.02, 8), DARK, [0.17, 0.13, 0.36]);
  k.pair('clawL', ring(0.088, 0.02, 18, 7), STEEL, [0.305, -0.16, 0.86]);
  return { body, hard: k.build() };
}
export class ShrimpView {
  constructor(e = {}) {
    assemble(this, SHRIMP_BONES, once('shrimp', shrimpGeometry), skinMaterial('shrimp', { rim: '#ffd0a8', rimPower: 0.6, roughness: 0.25 }, {
      color: 'float band = smoothstep(0.25, 0.75, sin(vRest.z * 31.0) * 0.5 + 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.0, 0.6, 0.5), band * 0.55 * step(vRest.z, 0.1));',
    }), { hot: 2.6, core: 2, frost: 0 }, (e.def?.scale ?? 1) * 1.35);
    this.ph = Math.random() * 6;
    this.curl = new Wobble(420, 22);
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state, tt = e.t ?? 0;
    settle(this, e, Math.sin(this.ph * 0.4) * 0.12);
    // Curled tight, then the whole tail snaps straight and he is gone.
    const want = st === 'windup' ? 0.42 : st === 'dart' ? (tt < 0.12 ? 0.62 : -0.06) : st === 'tired' ? 0.5 : 0.1 + Math.sin(this.ph * 0.7) * 0.07;
    const c = this.curl.step(want, dt);
    this.ph += dt * (5 + (e.speed ?? 0) * 0.5);
    for (let i = 0; i < TAIL; i++) b[`t${i}`].rotation.set(-c + Math.sin(this.ph - i * 0.6) * 0.05, 0, 0);
    const aim = (this.aim2 = damp(this.aim2 ?? 0, st === 'aim' ? 1 : 0, 10, dt)), cock = st === 'aim' ? clamp(tt / (e.def.aim ?? 0.55), 0, 1) : 0;
    b.body.rotation.x = -aim * 0.18 + (st === 'windup' ? Math.sin(t * 40) * 0.03 : 0);
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      b[`arm${s}`].rotation.set(-aim * 0.35 + Math.sin(t * 2.3 + x) * 0.12, x * (-0.15 * aim + Math.sin(t * 1.7 + x) * 0.1), 0);
      b[`claw${s}`].rotation.set(0, x * -0.15 * aim, 0);
      b[`nip${s}`].rotation.x = -(0.12 + 0.1 * Math.sin(t * 3 + x * 2) + (x < 0 ? cock : st === 'windup' ? 0.7 : 0) * 0.9);
      b[`legs${s}`].rotation.x = Math.sin(this.ph * 1.6 + x) * 0.35;
      b[`feel${s}`].rotation.set(Math.sin(t * 1.9 + x) * 0.12 - (st === 'dart' ? 0.4 : 0), x * Math.sin(t * 1.3 + x) * 0.16, 0);
    }
    this.lamps.uHot.value = st === 'windup' || st === 'aim' ? 5 + Math.sin(t * 45) * 2 : 2.4;
  }
}

// ── Puffer fish ───────────────────────────────────────────────────────────
const PUFFER_BONES = [
  { name: 'body', pos: [0, 0, 0] }, { name: 'spines', parent: 'body', pos: [0, 0, 0] }, { name: 'face', parent: 'body', pos: [0, 0, 0.5] }, { name: 'jaw', parent: 'face', pos: [0, -0.08, 0.68] },
  { name: 'tail', parent: 'body', pos: [0, 0.02, -0.62] }, { name: 'finL', parent: 'body', pos: [0.5, 0, 0.1] }, { name: 'finR', parent: 'body', pos: [-0.5, 0, 0.1] }, { name: 'top', parent: 'body', pos: [0, 0.45, -0.3] },
];
function pufferGeometry() {
  const Y = '#e8b83a', W = new THREE.Color('#f4f0dd'), B = new THREE.Color('#5a3414'), F = '#f0913a';
  const shapes = [
    ball('body', [0, 0, 0], [0.56, 0.52, 0.64], { color: Y }),
    limb('tail', [0, 0.02, -0.5], [0, 0.03, -0.84], 0.17, 0.07, { color: Y }),
    limb('tail', [0, 0.03, -0.84], [0, 0.05, -1.14], 0.1, 0.24, { color: F, squash: [0.2, 1, 1], k: 0.04 }),
    ...both(limb('finL', [0.5, 0, 0.1], [0.86, 0.04, -0.12], 0.08, 0.2, { color: F, squash: [1, 1, 0.22], k: 0.04 })),
    limb('top', [0, 0.45, -0.3], [0, 0.72, -0.52], 0.12, 0.14, { color: F, squash: [0.22, 1, 1], k: 0.04 }),
    ball('face', [0, -0.03, 0.58], [0.2, 0.15, 0.16], { color: '#f0d8a0', k: 0.1 }),
    ball('face', [0, -0.05, 0.75], [0.12, 0.045, 0.1], { sub: true, color: '#7a1f22', k: 0.03 }),
    ball('jaw', [0, -0.13, 0.66], [0.14, 0.06, 0.1], { color: '#f0d8a0', k: 0.04 }),
    ...both(ball('face', [0.29, 0.2, 0.4], [0.17, 0.17, 0.14], { color: Y, k: 0.05 })),
  ];
  const body = sculpt(shapes, PUFFER_BONES, {
    cell: 0.036, blend: 0.1, soft: 0.1,
    paint: (p, out) => {
      if (Math.abs(p.x) > 0.6 || p.z < -0.68 || p.y > 0.55) return;
      const spot = Math.sin(p.x * 13 + Math.sin(p.z * 7) * 1.4) * Math.sin(p.z * 12 + 1 + Math.sin(p.x * 9)) * Math.sin(p.y * 9 + 2);
      out.color.lerp(B, smoothstep(spot, 0.18, 0.34) * smoothstep(p.y, -0.05, 0.15) * 0.85);
      out.color.lerp(W, smoothstep(-p.y, 0.02, 0.24));
    },
  });
  const k = new Kit(PUFFER_BONES), n = 74;
  for (let i = 0; i < n; i++) {
    // Evenly over a ball, but not on his face or where his fins grow.
    const y = 1 - ((i + 0.5) / n) * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y), d = [Math.cos(a) * r, y, Math.sin(a) * r];
    if (d[2] > 0.72 || d[2] < -0.86 || Math.abs(d[0]) > 0.93) continue;
    k.add('spines', thorn(0.03, 0.3, d, 6), IVORY, [d[0] * 0.5, d[1] * 0.46, d[2] * 0.57]);
  }
  k.pair('face', orb(0.125, 18), { c: '#fff8e6', r: 0.15 }, [0.33, 0.22, 0.46]);
  k.pair('face', orb(0.07, 14), BLACK, [0.375, 0.235, 0.545]);
  k.pair('face', orb(0.02, 8), { c: '#ffffff', r: 0.1 }, [0.39, 0.275, 0.6]);
  k.pair('face', box(0.2, 0.05, 0.08), { c: '#a8701a', r: 0.5 }, [0.32, 0.36, 0.47], [0, 0, 0.42]);
  for (const x of [-0.045, 0.045]) for (const y of [0, 1]) k.add(y ? 'face' : 'jaw', box(0.075, 0.06, 0.03), IVORY, [x, y ? 0.0 : -0.095, 0.745]);
  // A steel collar with a warning light either side: it blinks as he fills.
  k.add('tail', ring(0.185, 0.035, 24, 8), STEEL, [0, 0.02, -0.56]);
  k.pair('tail', orb(0.045, 10), RED, [0.2, 0.04, -0.56]);
  k.add('tail', orb(0.045, 10), RED, [0, 0.22, -0.56]);
  return { body, hard: k.build() };
}
export class PufferView {
  constructor(e = {}) {
    assemble(this, PUFFER_BONES, once('puffer', pufferGeometry), skinMaterial('puffer', { rim: '#ffe9b0', rimPower: 0.5, roughness: 0.3 }, {}), { hot: 2.5, core: 2, frost: 0 }, (e.def?.scale ?? 1) * 1.1);
    this.fat = new Wobble(210, 10);
    this.ph = Math.random() * 6;
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state, full = st === 'swell', limp = st === 'tired';
    settle(this, e, limp ? Math.sin(t * 2.2 + this.ph) * 0.35 : Math.sin(t * 1.4 + this.ph) * 0.07);
    const f = this.fat.step(e.size ?? 0, dt), shiver = full ? Math.sin(t * 60) * 0.02 * f : 0;
    this.ph += dt * (3 + (e.speed ?? 0));
    b.body.scale.setScalar(0.92 + f * 0.62 + shiver);
    // The spines lie in his skin until he swells.
    b.spines.scale.setScalar(clamp(0.66 + f * 0.46, 0.5, 1.2));
    b.face.scale.setScalar(1 / (1 + Math.max(0, f) * 0.34));
    b.face.position.z = b.face.userData.home.z * (1 + Math.max(0, f) * 0.12);
    b.jaw.rotation.x = 0.1 + Math.max(0, f) * 0.35 + (limp ? 0.5 : 0) + Math.sin(t * 3) * 0.06;
    b.tail.rotation.y = Math.sin(this.ph * 1.5) * (limp ? 0.1 : 0.5);
    for (const [s, x] of [['L', 1], ['R', -1]]) b[`fin${s}`].rotation.set(0, x * (Math.sin(t * (full ? 38 : 15) + x) * 0.5 - 0.1), limp ? -x * 0.6 : 0);
    this.lamps.uHot.value = full ? (Math.sin(t * (18 + f * 40)) > 0 ? 9 : 0.4) : 1.8;
  }
}

// ── Tin diver ─────────────────────────────────────────────────────────────
const TIN_BONES = [
  { name: 'body', pos: [0, 0.8, 0] }, { name: 'head', parent: 'body', pos: [0, 1.22, 0] }, { name: 'key', parent: 'body', pos: [0, 1.0, -0.45] }, { name: 'crank', parent: 'body', pos: [0.36, 0.72, 0] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [{ name: `arm${s}`, parent: 'body', pos: [0.4 * x, 1.08, 0] }, { name: `leg${s}`, parent: 'body', pos: [0.17 * x, 0.52, 0] }, { name: `flip${s}`, parent: `leg${s}`, pos: [0.18 * x, 0.06, 0.02] }];
  }),
];
const PAINTS = [{ a: '#c9281e', b: '#f0dfb4' }, { a: '#1f6fae', b: '#f3d14a' }];
function tinGeometry(n) {
  const k = new Kit(TIN_BONES), A = { c: PAINTS[n].a, m: 0.25, r: 0.32 }, B = { c: PAINTS[n].b, m: 0.2, r: 0.34 };
  const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  k.add('body', lathe([[0, 0.44], [0.25, 0.45], [0.33, 0.54], [0.37, 0.72], [0.385, 0.92], [0.36, 1.08], [0.27, 1.16], [0, 1.17]]), A, [0, 0, 0], [0, 0, 0], [1, 1, 0.86]);
  k.add('body', lathe([[0.392, 0.76], [0.396, 0.8], [0.396, 0.88], [0.392, 0.92]]), B, [0, 0, 0], [0, 0, 0], [1, 1, 0.87]);
  // Pressed out of two halves, folded together down the sides with little tabs.
  for (const x of [-1, 1]) for (let i = 0; i < 6; i++) k.add('body', box(0.02, 0.05, 0.06), STEEL, [(0.345 + 0.05 * Math.sin(((i + 0.5) / 6) * 3)) * x, 0.55 + i * 0.1, 0]);
  k.add('body', cyl(0.3, 0.33, 0.08, 24), BRASS, [0, 1.16, 0]);
  for (let i = 0; i < 8; i++) k.add('body', orb(0.026, 8), STEEL, [Math.sin(i * TAU / 8) * 0.295, 1.2, Math.cos(i * TAU / 8) * 0.295]);
  k.add('body', box(0.24, 0.17, 0.05), { c: '#7d8896', m: 0.7, r: 0.5 }, [0, 0.99, 0.3], [-0.1, 0, 0]);
  k.add('body', cyl(0.055, 0.055, 0.03, 16), { c: '#ffd24a', e: -1 }, [0, 0.99, 0.335], [H - 0.1, 0, 0]);
  // The helmet: brass, with four round windows, and somebody's light on inside.
  k.add('head', orb(0.36, 26), BRASS, [0, 1.5, 0]);
  for (const [x, y, z, ry, rx, s] of [[0, 1.5, 0.33, 0, 0, 1], [0.32, 1.5, 0.06, H * 0.88, 0, 0.75], [-0.32, 1.5, 0.06, -H * 0.88, 0, 0.75], [0, 1.77, 0.2, 0, -0.95, 0.62]]) {
    k.add('head', new THREE.CylinderGeometry(0.17 * s, 0.17 * s, 0.05, 22).rotateX(H), { c: s === 1 ? '#ff3a1c' : '#ffb24a', e: s === 1 ? 1 : -1 }, [x, y, z], [rx, ry, 0]);
    k.add('head', ring(0.175 * s, 0.035 * s, 24, 8), { ...BRASS, c: '#b57a2e' }, [x * 1.07, y + (y > 1.6 ? 0.02 : 0), z * 1.07], [rx, ry, 0]);
    for (const q of [-0.075, 0, 0.075]) k.add('head', box(0.018, 0.33 * s, 0.02), DARK, [x * 1.08 + q * s * Math.cos(ry), y + (y > 1.6 ? 0.02 : 0), z * 1.1 - q * s * Math.sin(ry)], [rx, ry, 0]);
  }
  k.add('head', cyl(0.05, 0.06, 0.1, 12), STEEL, [0, 1.86, -0.08]);
  k.add('head', tube([[0.16, 1.62, -0.28], [0.3, 1.7, -0.5], [0.24, 1.35, -0.55], [0.16, 1.1, -0.36]], [0.04, 0.04], { n: 8, seg: 16 }), RUBBER);
  // The key in his back: a great brass butterfly, so big that its wings go round past his shoulders and he can't hide it.
  k.add('body', cyl(0.13, 0.15, 0.06, 20), BRASS, [0, 1.0, -0.33], [H, 0, 0]);
  k.add('key', cyl(0.05, 0.05, 0.42, 14), BRASS, [0, 1.0, -0.52], [H, 0, 0]);
  k.add('key', cyl(0.085, 0.085, 0.1, 16), BRASS, [0, 1.0, -0.7], [H, 0, 0]);
  for (const x of [-1, 1]) {
    k.add('key', ring(0.235, 0.062, 30, 10), BRASS, [0.36 * x, 1.0, -0.7], [0, 0, 0], [1.15, 1, 0.8]);
    k.add('key', box(0.16, 0.13, 0.07), BRASS, [0.12 * x, 1.0, -0.7]);
  }
  // And a little one at his side, for his legs.
  k.add('body', cyl(0.07, 0.08, 0.05, 16), STEEL, [0.37, 0.72, 0], [0, 0, H]);
  k.add('crank', cyl(0.024, 0.024, 0.2, 10), STEEL, [0.45, 0.72, 0], [0, 0, H]);
  for (const z of [-1, 1]) k.add('crank', ring(0.07, 0.022, 20, 8), STEEL, [0.55, 0.72, 0.09 * z], [0, H, 0]);
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    k.add(`arm${s}`, orb(0.12, 14), B, [0.4 * x, 1.08, 0]);
    k.add(`arm${s}`, tube([[0.42 * x, 1.07, 0], [0.54 * x, 0.9, 0.16], [0.46 * x, 0.88, 0.42]], [0.095, 0.085, 0.08], { n: 12, seg: 12 }), A);
    k.add(`arm${s}`, cyl(0.1, 0.1, 0.06, 16), B, [0.47 * x, 0.88, 0.4], [H, 0.2 * x, 0]);
    k.add(`arm${s}`, orb(0.09, 12), BRASS, [0.45 * x, 0.88, 0.5]);
    k.add(`leg${s}`, orb(0.13, 14), B, [0.17 * x, 0.52, 0]);
    k.add(`leg${s}`, tube([[0.17 * x, 0.5, 0], [0.19 * x, 0.3, 0.02], [0.18 * x, 0.1, 0]], [0.115, 0.1, 0.095], { n: 12, seg: 8 }), A);
    k.add(`flip${s}`, cyl(0.12, 0.13, 0.08, 14), STEEL, [0.18 * x, 0.06, 0.02]);
    k.add(`flip${s}`, box(0.26, 0.035, 0.42), RUBBER, [0.19 * x, 0.02, 0.26]);
    for (const q of [-0.08, 0, 0.08]) k.add(`flip${s}`, box(0.02, 0.05, 0.36), DARK, [0.19 * x + q, 0.03, 0.26]);
  }
  // The harpoon gun: a barrel, a spool of cord, and a wicked point.
  k.add('armR', cyl(0.055, 0.065, 0.72, 14), STEEL, [-0.4, 0.95, 0.72], [H, 0, 0]);
  k.add('armR', box(0.1, 0.13, 0.26), DARK, [-0.4, 0.88, 0.5]);
  k.add('armR', cyl(0.09, 0.09, 0.09, 16), { c: '#d8b070', r: 0.8 }, [-0.4, 0.8, 0.68], [0, 0, H]);
  k.add('armR', cyl(0.02, 0.02, 0.24, 8), IVORY, [-0.4, 0.95, 1.18], [H, 0, 0]);
  k.add('armR', thorn(0.05, 0.2, [0, 0, 1], 4), STEEL, [-0.4, 0.95, 1.28]);
  k.add('armR', ring(0.066, 0.014, 16, 6), RED, [-0.4, 0.95, 1.06]);
  return k.build();
}
export class TinDiverView {
  constructor(e = {}) {
    const n = (e.id ?? 0) % PAINTS.length;
    toy(this, TIN_BONES, once(`tin${n}`, () => tinGeometry(n)), { hot: 2.6, core: 2.4 }, (e.def?.scale ?? 1) * 1.12);
    this.ph = Math.random() * 6;
    this.on = 1;
    this.turn = 0;
  }
  update(e, dt, t) {
    const b = this.rig.bones, down = e.state === 'tired', aim = e.state === 'aim';
    // Clockwork: he moves in little steps, and slows as the spring runs out.
    const left = down ? 0 : clamp((e.wound ?? 3) / (e.def.winds ?? 3), 0.35, 1), rewind = down ? smoothstep(e.t, e.def.tired - 1.1, e.def.tired) : 0;
    this.on = damp(this.on, down ? 0 : left, 5, dt);
    this.turn += dt * (down ? -14 * rewind : 5 * this.on);
    this.ph += dt * 7 * this.on;
    const tick = (Math.round(this.ph * 2.2) / 2.2 + this.ph) / 2, slump = 1 - Math.min(1, this.on * 3);
    settle(this, e, Math.sin(t * 1.3 + this.ph * 0.1) * 0.06 + slump * 0.22);
    this.level = damp(this.level ?? 0, aim ? 1 : 0, 9, dt);
    b.key.rotation.z = this.turn;
    b.crank.rotation.x = this.turn * 1.7;
    b.head.rotation.set(slump * 0.45, Math.sin(tick * 0.5) * 0.12 * (1 - this.level), rewind * Math.sin(t * 50) * 0.05);
    b.body.rotation.set(0.12 * (1 - this.level), 0, rewind * Math.sin(t * 46) * 0.03);
    b.armR.rotation.set(-0.02 - (1 - this.level) * 0.35 * Math.sin(tick) * 0.3 + slump * 0.75, -0.16 * this.level, 0);
    b.armL.rotation.set(Math.sin(tick + 2) * 0.35 * (1 - slump) + slump * 0.8 - this.level * 0.15, this.level * -0.5, 0);
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      b[`leg${s}`].rotation.x = 0.35 + Math.sin(tick + (x > 0 ? 0 : Math.PI)) * 0.5 * (1 - slump) - slump * 0.3;
      b[`flip${s}`].rotation.x = 0.9 + Math.cos(tick + (x > 0 ? 0 : Math.PI)) * 0.4 * (1 - slump);
    }
    this.lamps.uHot.value = down ? 0.15 + rewind * 2 : aim ? 4 + Math.sin(t * 40) * 1.5 : 2.4;
    this.lamps.uCore.value = down ? 0.3 + rewind : 2.2;
  }
}

// ── Bath bomb ─────────────────────────────────────────────────────────────
/** The colours they come in: two halves, and the cloud when they go. */
export const FIZZES = [
  { a: '#ff5fa8', b: '#ffd0e6', cloud: '#ff8cc6' }, { a: '#36c6c0', b: '#c8fff2', cloud: '#6ff0e0' },
  { a: '#8a5cf0', b: '#ffcf5a', cloud: '#b795ff' }, { a: '#ff9a2e', b: '#fff0b8', cloud: '#ffc46a' },
];
const BOMB_BONES = [{ name: 'ball', pos: [0, 0, 0] }];
function bombGeometry(n) {
  const { a, b } = FIZZES[n], k = new Kit(BOMB_BONES), dome = (c, flip) => k.add('ball', new THREE.SphereGeometry(0.5, 36, 14, 0, TAU, 0, H), { c, r: 0.95 }, [0, flip ? -0.01 : 0.01, 0], [flip ? Math.PI : 0, 0, 0]);
  dome(a, false);
  dome(b, true);
  k.add('ball', new THREE.TorusGeometry(0.5, 0.03, 8, 44).rotateX(H), { c: b, r: 0.95 });
  // Pressed into it: crumbs of salt, petals and sugar stars.
  for (let i = 0; i < 58; i++) {
    const y = 1 - ((i + 0.5) / 58) * 2, q = i * 2.39996, r = Math.sqrt(1 - y * y), d = [Math.cos(q) * r, y, Math.sin(q) * r];
    if (d[2] > 0.72 && Math.abs(d[1]) < 0.5) continue;
    const c = ['#ffffff', a, b, '#ffe27a', FIZZES[(n + 1) % 4].a][i % 5];
    k.add('ball', i % 3 ? new THREE.IcosahedronGeometry(0.028 + (i % 4) * 0.009, 0) : new THREE.SphereGeometry(0.06, 8, 5).scale(1, 0.28, 0.6), { c, r: 0.7 }, d.map((v) => v * 0.495), [q, i, 0]);
  }
  // Cross eyes and a mouth full of light: whoever made them was in a bad mood.
  for (const x of [-1, 1]) {
    k.add('ball', new THREE.SphereGeometry(0.115, 16, 10).scale(1, 0.8, 0.5), BLACK, [0.17 * x, 0.1, 0.45], [-0.15, 0.32 * x, 0]);
    k.add('ball', new THREE.SphereGeometry(0.062, 12, 8).scale(1, 0.7, 0.5), RED, [0.165 * x, 0.09, 0.493], [-0.15, 0.32 * x, 0]);
    k.add('ball', box(0.21, 0.055, 0.07), { c: a, r: 0.9 }, [0.17 * x, 0.205, 0.455], [0, 0.3 * x, 0.45 * x]);
  }
  for (let i = -2; i <= 2; i++) k.add('ball', box(0.075, 0.05, 0.05), i % 2 ? RED : BLACK, [i * 0.07, -0.15 + (i % 2 ? 0.03 : 0), 0.468 - Math.abs(i) * 0.018], [0.25, i * 0.14, i % 2 ? 0.5 : -0.5]);
  return k.build();
}
export class FizzerView {
  constructor(e = {}) {
    this.hue = (e.id ?? 0) % 4;
    toy(this, BOMB_BONES, once(`bomb${this.hue}`, () => bombGeometry(this.hue)), { hot: 2.5, core: 2 }, (e.def?.scale ?? 1) * 1.25);
    this.ph = Math.random() * 6;
  }
  update(e, dt, t) {
    const lit = e.state === 'fuse' ? clamp((e.t ?? 0) / (e.def.fuse ?? 0.7), 0, 1) : 0, b = this.rig.bones.ball;
    settle(this, e, Math.sin(t * 2.1 + this.ph) * 0.25);
    if (e.fly) b.rotation.x += dt * 14;
    else b.rotation.x = damp(Math.atan2(Math.sin(b.rotation.x), Math.cos(b.rotation.x)), Math.sin(t * 1.7 + this.ph) * 0.12, 8, dt);
    b.scale.setScalar(1 + lit * lit * 0.42 + Math.sin(t * (4 + lit * 60)) * (0.02 + lit * 0.05));
    this.lamps.uHot.value = 2.4 + lit * 9;
    this.burn = lit ? 0.35 + 0.4 * Math.max(0, Math.sin(t * (20 + lit * 50))) : 0;
    this.flash = Math.max(this.flash ?? 0, this.burn);
  }
}

// ── Rubber duck ───────────────────────────────────────────────────────────
const DUCK_BONES = [
  { name: 'body', pos: [0, 0.45, 0] }, { name: 'tail', parent: 'body', pos: [0, 0.62, -0.72] }, { name: 'neck', parent: 'body', pos: [0, 0.85, 0.4] }, { name: 'head', parent: 'neck', pos: [0, 1.18, 0.48] },
  { name: 'beak', parent: 'head', pos: [0, 1.2, 0.84] }, { name: 'wingL', parent: 'body', pos: [0.56, 0.66, 0.2] }, { name: 'wingR', parent: 'body', pos: [-0.56, 0.66, 0.2] },
];
function duckGeometry(boss) {
  const Y = '#ffb000', O = '#ff5a0a';
  const shapes = [
    ball('body', [0, 0.42, 0], [0.68, 0.48, 0.88], { color: Y }),
    ball('body', [0, 0.52, 0.34], [0.52, 0.46, 0.48], { color: Y, k: 0.2 }),
    limb('tail', [0, 0.55, -0.6], [0, 0.98, -1.08], 0.3, 0.05, { color: Y, k: 0.22 }),
    limb('neck', [0, 0.78, 0.38], [0, 1.1, 0.46], 0.33, 0.32, { color: Y, k: 0.12 }),
    ball('head', [0, 1.35, 0.5], [0.45, 0.43, 0.45], { color: Y, k: 0.1 }),
    ...(boss ? [] : [limb('head', [0, 1.74, 0.46], [0.02, 1.9, 0.36], 0.06, 0.03, { color: Y, k: 0.06 })]),
    ...both(limb('wingL', [0.58, 0.62, 0.3], [0.7, 0.72, -0.46], 0.24, 0.07, { color: Y, squash: [0.42, 1, 1], k: 0.07 })),
    ...both(limb('wingL', [0.63, 0.5, 0.1], [0.7, 0.56, -0.34], 0.14, 0.05, { color: Y, squash: [0.42, 1, 1], k: 0.05 })),
    // The bill: one lip on the head and one that opens.
    limb('head', [0, 1.29, 0.82], [0, 1.31, 1.18], 0.23, 0.16, { color: O, squash: [1.15, 0.34, 1], k: 0.04 }),
    ball('head', [0, 1.36, 1.16], [0.19, 0.05, 0.12], { color: O, k: 0.05 }),
    limb('beak', [0, 1.18, 0.8], [0, 1.17, 1.08], 0.19, 0.13, { color: '#e8540a', squash: [1.15, 0.3, 1], k: 0.02 }),
  ];
  const body = sculpt(shapes, DUCK_BONES, { cell: boss ? 0.036 : 0.05, blend: 0.1, soft: 0.1 });
  const k = new Kit(DUCK_BONES);
  // Painted eyes, gone a bit wrong: with something red behind them.
  k.pair('head', new THREE.SphereGeometry(0.135, 20, 14).scale(1, 1.2, 0.5), { c: '#fdfbf2', r: 0.2 }, [0.215, 1.5, 0.855], [-0.32, 0.5, 0]);
  k.pair('head', new THREE.SphereGeometry(0.088, 18, 12).scale(1, 1.2, 0.5), BLACK, [0.21, 1.49, 0.905], [-0.3, 0.45, 0]);
  k.pair('head', new THREE.SphereGeometry(0.047, 12, 8).scale(1, 1.2, 0.5), RED, [0.205, 1.49, 0.945], [-0.3, 0.45, 0]);
  k.pair('head', orb(0.018, 8), { c: '#ffffff', r: 0.1 }, [0.235, 1.555, 0.947]);
  k.pair('head', box(0.3, 0.075, 0.1), { c: '#c98a00', r: 0.35 }, [0.225, 1.67, 0.82], [-0.35, 0.45, 0.5]);
  // Stamped into the bottom, the hole he squeaks through.
  k.add('body', cyl(0.12, 0.12, 0.04, 20), { c: '#e8e4d4', r: 0.4 }, [0, -0.055, 0]);
  k.add('body', cyl(0.04, 0.04, 0.05, 12), BLACK, [0, -0.06, 0]);
  if (!boss) return { body, hard: k.build() };

  // An admiral's hat: navy felt, gold braid, a cockade and a plume.
  const NAVY = { c: '#142a55', r: 0.8 }, GOLD = { c: '#ffb92e', m: 0.55, r: 0.3 };
  const line = [[-0.78, 0.2], [-0.5, 0.06], [-0.2, 0], [0.2, 0], [0.5, 0.06], [0.78, 0.2], [0.52, 0.36], [0.27, 0.6], [0, 0.7], [-0.27, 0.6], [-0.52, 0.36]], shape = new THREE.Shape();
  shape.moveTo(...line[0]);
  shape.splineThru(line.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
  shape.closePath();
  const hat = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.09, bevelSegments: 4, curveSegments: 20 }).translate(0, 0, -0.13);
  const on = (p) => [p[0], p[1] + 1.7, 0.47 + (p[2] ?? 0) - p[1] * 0.1];
  k.add('head', hat, NAVY, [0, 1.7, 0.47], [-0.1, 0, 0]);
  k.add('head', cyl(0.4, 0.43, 0.14, 28), NAVY, [0, 1.7, 0.48], [-0.1, 0, 0]);
  for (const z of [0.2, -0.2]) k.add('head', tube([5, 6, 7, 8, 9, 10, 0].map((i) => on([line[i][0] * 1.03, line[i][1] * 1.03, z])), [0.036, 0.036], { n: 8, seg: 40 }), GOLD);
  k.add('head', cyl(0.1, 0.1, 0.04, 20), { c: '#d8202a', r: 0.5 }, [0, 2.06, 0.66], [H - 0.1, 0, 0]);
  k.add('head', cyl(0.05, 0.05, 0.05, 14), GOLD, [0, 2.062, 0.68], [H - 0.1, 0, 0]);
  k.pair('head', orb(0.075, 12), GOLD, [0.82, 1.9, 0.46]);
  k.add('head', tube([[0, 2.2, 0.6], [0.02, 2.62, 0.5], [0, 2.7, 0.2], [0, 2.5, -0.06]], [0.05, 0.12, 0.11, 0.02], { n: 8, seg: 16 }), { c: '#f6f3ea', r: 0.9 });
  // Epaulettes, and a harness of steel with a torpedo tube down each side.
  k.pair('body', orb(0.19, 20), GOLD, [0.47, 0.86, 0.34], [0.1, 0, -0.62], [1, 0.34, 1.05]);
  for (let i = 0; i < 15; i++) {
    const a = (i / 14 - 0.5) * 3.3, x = 0.47 + Math.cos(a) * 0.15, z = 0.34 + Math.sin(a) * 0.2;
    k.pair('body', tube([[x, 0.87 - Math.cos(a) * 0.1, z], [x + Math.cos(a) * 0.06, 0.8 - Math.cos(a) * 0.12, z + Math.sin(a) * 0.03], [x + Math.cos(a) * 0.06, 0.7 - Math.cos(a) * 0.12, z + Math.sin(a) * 0.03]], [0.02, 0.018], { n: 5, seg: 5 }), GOLD, [0, 0, 0]);
  }
  const strap = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TAU; return [Math.sin(a) * 0.71, 0.42 - Math.cos(a) * 0.505, -0.32]; });
  k.add('body', tube(strap, [0.05, 0.05], { n: 6, seg: 44 }), DARK);
  for (let i = 0; i < 10; i++) k.add('body', orb(0.03, 8), STEEL, [Math.sin((i / 10) * TAU) * 0.755, 0.42 - Math.cos((i / 10) * TAU) * 0.55, -0.32]);
  k.pair('body', cyl(0.13, 0.13, 0.95, 18), STEEL, [0.78, 0.3, -0.06], [H, 0, 0]);
  k.pair('body', ring(0.135, 0.03, 22, 8), DARK, [0.78, 0.3, 0.42]);
  k.pair('body', cyl(0.1, 0.1, 0.03, 18), RED, [0.78, 0.3, 0.41], [H, 0, 0]);
  k.pair('body', cyl(0.07, 0.13, 0.16, 16), DARK, [0.78, 0.3, -0.6], [-H, 0, 0]);
  k.pair('body', box(0.1, 0.2, 0.2), DARK, [0.72, 0.36, -0.32]);
  k.pair('body', cyl(0.045, 0.045, 0.03, 12), AMBER, [0.93, 0.32, 0.1], [0, 0, H]);
  // A medal. Nobody knows what for.
  k.add('body', box(0.09, 0.13, 0.02), { c: '#c8202a', r: 0.7 }, [0.2, 0.76, 0.86], [-0.3, 0.3, 0]);
  k.add('body', cyl(0.07, 0.07, 0.025, 18), GOLD, [0.205, 0.64, 0.9], [H - 0.15, 0, -0.3]);
  return { body, hard: k.build() };
}
/** Soft vinyl: the seam where the two halves met, scuffs, and grey bathwater dried on in lines. */
const duckSkin = () => skinMaterial('duck', { rim: '#fff2b0', rimPower: 0.55, roughness: 0.2 }, {
  color: `float seam = smoothstep(0.016, 0.004, abs(vRest.x + 0.004 * sin(vRest.y * 40.0)));
    diffuseColor.rgb *= 1.0 - seam * 0.35;
    float line = smoothstep(0.03, 0.0, abs(vRest.y - 0.36 - 0.02 * n3(vRest * 4.0))) + 0.6 * smoothstep(0.02, 0.0, abs(vRest.y - 0.27 - 0.02 * n3(vRest * 5.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.28, 0.16), clamp(line * n3(vRest * 9.0), 0.0, 1.0) * 0.55);
    float rub = smoothstep(0.62, 0.8, n3(vRest * vec3(7.0, 24.0, 7.0))) * n3(vRest * 2.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6 + 0.18, rub * 0.35);`,
});
export class DuckView {
  constructor(e = {}) {
    const boss = (this.boss = e.type !== 'duckling');
    this.size = (e.def?.scale ?? 1) * (boss ? 3.1 : 0.72);
    assemble(this, DUCK_BONES, once(`duck${boss}`, () => duckGeometry(boss)), duckSkin(), { hot: 1.2, core: 2, frost: 0 }, this.size);
    this.soft = new Wobble(190, 7.5);
    this.nod = new Wobble(120, 8);
    this.ph = Math.random() * 6;
    this.open = this.fury = this.droop = 0;
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state, tt = e.t ?? 0, wild = this.boss && e.hp < e.maxHp * 0.5;
    this.fury = damp(this.fury, wild ? 1 : 0, 2, dt);
    this.droop = damp(this.droop, st === 'tired' ? 1 : 0, 5, dt);
    this.ph += dt * (3 + (e.speed ?? 0) * 0.6);
    const go = st === 'ram' || st === 'dart', back = st === 'windup' ? smoothstep(tt, 0, 0.5) : 0;
    settle(this, e, Math.sin(this.ph * 0.55) * (go ? 0.05 : 0.09) + this.droop * Math.sin(t * 2.6) * 0.32);
    // He's a squeaky toy: he gives, and springs back. Below zero is squashed, above is stretched.
    if (e.boing > 0.95 && !this.bumped) this.soft.v -= 11;
    this.bumped = e.boing > 0.6;
    const press = st === 'squeeze' ? -0.42 * smoothstep(tt, 0, 0.5) - Math.sin(t * 34) * 0.02 : st === 'squeak' && tt < 0.25 ? 0.3 : go ? 0.08 : 0;
    const s = clamp(this.soft.step(press, dt), -0.5, 0.45), wide = 1 / Math.sqrt(1 + s), g = this.rig.group.scale;
    if (go) g.set(this.size * wide, this.size * wide, this.size * (1 + s));
    else g.set(this.size * wide, this.size * (1 + s), this.size * wide);
    // Quacking, spitting, or gasping for breath.
    const spitting = st === 'spit' ? Math.max(0, Math.sin(clamp((tt - 0.3) / 0.32, 0, 9) * Math.PI)) ** 0.7 : 0;
    const gape = st === 'ram' ? 0.75 + Math.sin(t * 30) * 0.2 : st === 'dart' ? 0.8 : st === 'squeak' ? 1 : st === 'whirl' ? 0.6 : spitting || (st === 'tired' ? 0.45 + 0.15 * Math.sin(t * 5) : 0.06);
    this.open = damp(this.open, gape, 18, dt);
    const nod = this.nod.step(back * -0.45 + spitting * 0.35 + (go ? 0.32 : 0) + this.droop * 0.4, dt);
    b.body.rotation.x = -back * 0.2 + (go ? 0.12 : 0);
    b.neck.rotation.set(nod * 0.5, Math.sin(this.ph * 0.4) * 0.08, 0);
    b.head.rotation.set(nod * 0.6 - this.open * 0.16, Math.sin(this.ph * 0.4 + 0.5) * 0.12 * (1 - back), this.droop * Math.sin(t * 2.6 + 1) * 0.35);
    b.beak.rotation.x = this.open * 0.62;
    b.tail.rotation.set(0, Math.sin(t * (back ? 34 : 7)) * (0.15 + back * 0.4), 0);
    for (const [k, x] of [['L', 1], ['R', -1]]) {
      const flap = go ? Math.sin(t * 26) * 0.35 + 0.5 : st === 'whirl' ? 1.1 : st === 'squeak' ? 0.9 : back * (0.4 + Math.sin(t * 30) * 0.2) + 0.06 * Math.sin(this.ph);
      b[`wing${k}`].rotation.set(0, x * -flap * 0.35, x * flap);
    }
    this.lamps.uHot.value = this.boss ? (st === 'tired' ? 0.4 : 1.2 + this.fury * 5 + back * 4 + Math.sin(t * 9) * this.fury) : 1.4 + back * 5;
  }
  /** Where his bill is, for what comes out of it. */
  mouth(out) {
    return this.rig.bones.head.localToWorld(out.set(0, 0.08, 0.72));
  }
  /** Beaten, he does what a burst toy does: off he goes, round and round, getting smaller. `k` 0..1. */
  deflate(k, dt, t) {
    const g = this.rig.group.scale, s = this.size * (1 - 0.86 * k);
    g.set(s * (1 + 0.15 * Math.sin(t * 43)), s * (1 - 0.35 * k + 0.12 * Math.sin(t * 57)), s);
    const b = this.rig.bones;
    b.head.rotation.x = -0.5 + Math.sin(t * 37) * 0.2;
    b.beak.rotation.x = 0.7;
    for (const [q, x] of [['L', 1], ['R', -1]]) b[`wing${q}`].rotation.set(0, 0, x * (0.9 + Math.sin(t * 48) * 0.4));
    this.lamps.uHot.value = 0;
  }
}
