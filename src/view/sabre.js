// The sabre-tooth: a snow leopard the size of a truck, with teeth to match.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, both, limb, sculpt } from './sculpt.js';
import { BLACK, IVORY, Kit, hardMaterial, orb, thorn, tube } from './arctic.js';
import { Rig } from './rig.js';
import { furMaterials } from './materials.js';
import { SABRE } from '../sim/tuning.js';

const { damp, clamp, smoothstep: step } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SCALE = 2.05;
const memo = {};
const once = (k, f) => (memo[k] ??= f());

/** The tail at rest, root to tip, as [y, z]: down from the rump, along, and up again at the end. Each point but the last is a joint. */
const TAIL = [[0.96, -0.88], [0.86, -1.1], [0.73, -1.32], [0.61, -1.55], [0.52, -1.79], [0.46, -2.04], [0.44, -2.29], [0.47, -2.54], [0.55, -2.77], [0.67, -2.97]];
const TAIL_R = [0.115, 0.112, 0.118, 0.127, 0.134, 0.138, 0.138, 0.132, 0.118, 0.07];
const JOINTS = TAIL.length - 1;
/** Height of the middle of the tail at `z`. */
const tailY = (z) => {
  for (let i = 1; i < TAIL.length; i++) if (z > TAIL[i][1]) return TAIL[i - 1][0] + ((TAIL[i][0] - TAIL[i - 1][0]) * (z - TAIL[i - 1][1])) / (TAIL[i][1] - TAIL[i - 1][1]);
  return TAIL.at(-1)[0];
};

const BONES = [
  { name: 'hips', pos: [0, 0.94, -0.62] },
  { name: 'spine', parent: 'hips', pos: [0, 0.97, -0.15] },
  { name: 'chest', parent: 'spine', pos: [0, 0.96, 0.3] },
  { name: 'neck', parent: 'chest', pos: [0, 1.06, 0.6] },
  { name: 'head', parent: 'neck', pos: [0, 1.22, 0.9] },
  { name: 'jaw', parent: 'head', pos: [0, 1.13, 0.98] },
  ...TAIL.map(([y, z], i) => ({ name: `t${i + 1}`, parent: i ? `t${i}` : 'hips', pos: [0, y, z] })).slice(0, -1),
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `fu${s}`, parent: 'chest', pos: [0.2 * x, 0.86, 0.4] },
      { name: `fl${s}`, parent: `fu${s}`, pos: [0.23 * x, 0.48, 0.32] },
      { name: `fp${s}`, parent: `fl${s}`, pos: [0.23 * x, 0.11, 0.42] },
      { name: `hu${s}`, parent: 'hips', pos: [0.19 * x, 0.88, -0.62] },
      { name: `hl${s}`, parent: `hu${s}`, pos: [0.22 * x, 0.5, -0.48] },
      { name: `hp${s}`, parent: `hl${s}`, pos: [0.22 * x, 0.11, -0.72] },
    ];
  }),
];
const COAT = '#c6ae8a', BACK = '#a3917c', PALE = '#efe9df', TAN = '#c4a883', GUM = '#8a2430', NOSE = '#a8706c', INK = '#141013';
const body = [
  ball('hips', [0, 0.94, -0.64], [0.29, 0.3, 0.36], { color: COAT }),
  limb('spine', [0, 0.95, -0.5], [0, 0.95, 0.12], 0.285, 0.31, { color: COAT }),
  ball('spine', [0, 0.78, -0.2], [0.24, 0.2, 0.42], { color: PALE, fur: 1.5 }),
  ball('chest', [0, 0.93, 0.3], [0.32, 0.36, 0.36], { color: COAT }),
  ball('chest', [0, 1.14, 0.24], [0.21, 0.14, 0.26], { color: BACK }),
  ball('chest', [0, 0.82, 0.56], [0.2, 0.26, 0.16], { color: PALE, fur: 1.7 }),
  limb('neck', [0, 1.0, 0.5], [0, 1.2, 0.84], 0.28, 0.22, { color: COAT, fur: 1.3 }),
  ball('neck', [0, 0.98, 0.76], [0.17, 0.17, 0.14], { color: PALE, fur: 1.6 }),
  ...TAIL.slice(1).map(([y, z], i) => limb(`t${i + 1}`, [0, TAIL[i][0], TAIL[i][1]], [0, y, z], TAIL_R[i], TAIL_R[i + 1], { color: i === JOINTS - 1 ? INK : COAT, fur: i < 2 ? 1.3 : 1.1 })),
  ...both(limb('fuL', [0.2, 0.86, 0.38], [0.235, 0.48, 0.32], 0.2, 0.135, { color: COAT, fur: 0.9 })),
  ...both(limb('flL', [0.235, 0.48, 0.32], [0.235, 0.13, 0.42], 0.128, 0.1, { color: TAN, fur: 0.6, k: 0.06 })),
  ...both(ball('fpL', [0.235, 0.085, 0.49], [0.142, 0.09, 0.18], { color: PALE, fur: 0.45, k: 0.05 })),
  ...both(limb('huL', [0.18, 0.88, -0.62], [0.225, 0.5, -0.48], 0.26, 0.155, { color: COAT, fur: 1 })),
  ...both(limb('hlL', [0.225, 0.5, -0.48], [0.225, 0.13, -0.72], 0.125, 0.092, { color: TAN, fur: 0.6, k: 0.06 })),
  ...both(ball('hpL', [0.225, 0.08, -0.64], [0.13, 0.085, 0.18], { color: PALE, fur: 0.45, k: 0.05 })),
  // Toes.
  ...[-0.09, -0.03, 0.03, 0.09].flatMap((o) => [
    ...both(ball('fpL', [0.235 + o, 0.065, 0.645 - Math.abs(o) * 0.5], [0.037, 0.05, 0.06], { color: PALE, fur: 0.35, k: 0.018 })),
    ...both(ball('hpL', [0.225 + o * 0.95, 0.06, -0.485 - Math.abs(o) * 0.5], [0.034, 0.046, 0.055], { color: PALE, fur: 0.35, k: 0.018 })),
  ]),
];
const head = [
  limb('neck', [0, 1.12, 0.72], [0, 1.22, 0.88], 0.235, 0.21, { color: COAT, fur: 1.2 }),
  ball('head', [0, 1.28, 0.96], [0.205, 0.175, 0.2], { color: COAT, fur: 0.55 }),
  ball('head', [0, 1.34, 1.02], [0.14, 0.09, 0.13], { color: COAT, fur: 0.4 }),
  ...both(ball('head', [0.14, 1.2, 0.98], [0.09, 0.115, 0.13], { color: PALE, fur: 1.2 })),
  ...both(ball('head', [0.1, 1.245, 1.09], [0.07, 0.05, 0.07], { color: COAT, fur: 0.35, k: 0.05 })),
  // Broad nose and a deep square muzzle.
  limb('head', [0, 1.31, 1.08], [0, 1.245, 1.225], 0.066, 0.054, { color: COAT, fur: 0.18, k: 0.05 }),
  ...both(ball('head', [0.06, 1.18, 1.195], [0.077, 0.063, 0.082], { color: PALE, fur: 0.22, k: 0.03 })),
  ball('head', [0, 1.244, 1.27], [0.046, 0.03, 0.028], { color: NOSE, fur: 0, k: 0.012 }),
  ball('head', [0, 1.208, 1.272], [0.009, 0.03, 0.02], { sub: true, color: INK, fur: 0, k: 0.01 }),
  ...both(ball('head', [0.088, 1.318, 1.128], [0.036, 0.028, 0.04], { sub: true, color: INK, fur: 0, k: 0.014 })),
  ...both(limb('head', [0.035, 1.365, 1.135], [0.13, 1.385, 1.07], 0.026, 0.03, { color: PALE, fur: 0.3, k: 0.03 })),
  // Small round ears, dark at the back.
  ...both(ball('head', [0.165, 1.44, 0.93], [0.07, 0.075, 0.038], { color: BACK, fur: 0.4, k: 0.04, rot: [-0.1, 0.35, -0.35] })),
  ...both(ball('head', [0.168, 1.445, 0.972], [0.045, 0.05, 0.03], { sub: true, color: PALE, fur: 0.5, k: 0.02, rot: [-0.1, 0.35, -0.35] })),
  ball('head', [0, 1.125, 1.12], [0.095, 0.05, 0.14], { sub: true, color: GUM, fur: 0, k: 0.02 }),
  limb('jaw', [0, 1.1, 0.98], [0, 1.05, 1.16], 0.105, 0.062, { color: PALE, fur: 0.4, squash: [1.1, 0.75, 1], k: 0.02 }),
  ball('jaw', [0, 1.045, 1.175], [0.055, 0.05, 0.045], { color: PALE, fur: 0.7, k: 0.03 }),
  ball('jaw', [0, 1.1, 1.1], [0.06, 0.025, 0.1], { color: '#c4525c', fur: 0, k: 0.01 }),
];

/** Where the markings go: rosettes on the back and flanks, spots on legs and head, nothing on white fur or bare skin. */
function coat(geo) {
  const p = geo.attributes.position, f = geo.attributes.aFur, c = geo.attributes.color, a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
    const onHead = z > 0.8, leg = y < 0.8 && z > -1, tail = z < -1;
    const white = step(c.getX(i), 0.6, 0.84), bare = 1 - step(f.getX(i), 0.02, 0.12);
    let k = (1 - white) * (1 - bare);
    if (onHead) k *= 1 - step(z, 1.1, 1.16) * (1 - step(x, 0.05, 0.12));
    if (leg) k = Math.max(k, (1 - bare) * step(y, 0.1, 0.24) * 0.95);
    a.set([tail ? 0 : k, onHead ? 0.12 : leg ? 0.4 + 0.6 * step(y, 0.6, 0.78) : 1], i * 2);
  }
  geo.setAttribute('aCoat', new THREE.BufferAttribute(a, 2));
  return geo;
}

function geometry() {
  const ink = new THREE.Color(INK), white = new THREE.Color(PALE), back = new THREE.Color(BACK);
  const torso = coat(sculpt(body, BONES, {
    cell: 0.026, blend: 0.13, soft: 0.06,
    paint: (p, out) => {
      if (p.z < -1) {
        // Rings round the tail, closing up towards the tip; white underneath.
        out.color.lerp(white, (1 - step(p.y - tailY(p.z), -0.07, 0.01)) * 0.7);
        out.color.lerp(ink, step(Math.sin((-p.z - 1) * 15), 0.05, 0.35) * step(-p.z, 1.12, 1.3));
      } else if (p.y > 1.05) out.color.lerp(back, step(p.y, 1.05, 1.2) * 0.8);
      else if (p.y < 0.78 && Math.abs(p.x) < 0.12 && p.z > -0.7 && p.z < 0.5) out.color.lerp(white, 0.8);
      // Cream on the inside of each leg.
      if (p.y < 0.75 && Math.abs(p.x) < 0.17 && Math.abs(p.x) > 0.03) out.color.lerp(white, 0.5);
    },
  }));
  const face = coat(sculpt(head, BONES, {
    cell: 0.0145, blend: 0.07, soft: 0.03,
    paint: (p, out) => {
      const x = Math.abs(p.x);
      // Dark rims that run down from the eyes, whisker rows, and white below them.
      const eye = Math.hypot((x - 0.088) / 1.25, p.y - 1.318, (p.z - 1.13) * 0.7);
      if (p.z > 1.0) out.color.lerp(white, (1 - step(Math.abs(eye - 0.062), 0, 0.02)) * 0.5);
      if (p.z > 1.03) out.color.lerp(ink, 1 - step(eye, 0.036, 0.05));
      if (p.z > 1.1 && Math.abs(x - 0.06 + (p.y - 1.27) * 0.35) < 0.009 && p.y < 1.3 && p.y > 1.235) out.color.lerp(ink, 0.75);
      if (p.z > 1.13 && x > 0.03 && p.y < 1.215 && p.y > 1.13) out.color.lerp(ink, step(Math.sin(p.y * 260) * Math.sin(p.z * 150 + x * 90), 0.45, 0.7) * 0.8);
      if (p.z > 1.16 && p.y < 1.14 && p.y > 1.1) out.color.lerp(ink, 0.5);
    },
  }));
  const k = new Kit(BONES), FANG = { c: '#f3e2bd', r: 0.26 }, EYE = { c: '#8fe6d6', e: 0.26, r: 0.05 }, WHISKER = { c: '#f4f6f6', r: 0.4 };
  // The sabres.
  for (const x of [-1, 1]) {
    k.add('head', tube([[0.072, 1.17, 1.215], [0.088, 1.06, 1.262], [0.094, 0.93, 1.262], [0.084, 0.795, 1.215]], [0.034, 0.033, 0.024, 0.002], { n: 10, seg: 14, mirrorX: x < 0 }), FANG);
    k.add('head', orb(0.039, 10), { c: GUM, r: 0.25 }, [0.072 * x, 1.163, 1.212], [0, 0, 0], [1, 0.6, 1]);
    for (let i = 0; i < 7; i++) {
      const y = 1.2 - (i % 3) * 0.022, L = 0.26 + (i % 3) * 0.05, up = (i - 3) * 0.035;
      k.add('head', tube([[0.1, y, 1.2 - i * 0.008], [0.1 + L * 0.5, y + up * 0.7 + 0.012, 1.18], [0.1 + L, y + up - 0.03, 1.1]], [0.003, 0.0022, 0.0006], { n: 3, seg: 6, mirrorX: x < 0 }), WHISKER);
    }
  }
  // Round pupils in pale eyes, under heavy lids.
  k.pair('head', orb(0.034, 18), EYE, [0.083, 1.316, 1.117]);
  k.pair('head', orb(0.0165, 12), BLACK, [0.088, 1.315, 1.142], [0, 0.2, 0], [1, 1, 0.65]);
  k.pair('head', new THREE.SphereGeometry(0.0385, 16, 8, 0, Math.PI * 2, 0, 1.15), { c: '#1b1512', r: 0.7 }, [0.083, 1.316, 1.117], [0.42, 0, 0.34]);
  k.pair('head', new THREE.SphereGeometry(0.037, 16, 6, 0, Math.PI * 2, 0, 0.95), { c: '#1b1512', r: 0.7 }, [0.083, 1.316, 1.117], [Math.PI - 0.35, 0, 0.1]);
  for (const x of [-0.03, -0.01, 0.01, 0.03]) k.add('head', thorn(0.008, 0.026, [0, -1, 0.1], 5), IVORY, [x, 1.142, 1.232]);
  k.pair('jaw', thorn(0.014, 0.06, [0.1, 1, 0.1], 6), IVORY, [0.045, 1.085, 1.175]);
  for (let i = 0; i < 3; i++) k.pair('head', thorn(0.014, 0.034, [0, -1, 0], 4), IVORY, [0.082, 1.135, 1.14 - i * 0.035]).pair('jaw', thorn(0.013, 0.032, [0, 1, 0], 4), IVORY, [0.072, 1.085, 1.11 - i * 0.035]);
  // Claws.
  const CLAW = { c: '#2a2420', r: 0.25 };
  for (const o of [-0.09, -0.03, 0.03, 0.09]) {
    k.pair('fpL', thorn(0.013, 0.085, [0, -0.5, 1], 5), CLAW, [0.235 + o, 0.062, 0.685 - Math.abs(o) * 0.5]);
    k.pair('hpL', thorn(0.011, 0.06, [0, -0.5, 1], 5), CLAW, [0.225 + o * 0.95, 0.055, -0.445 - Math.abs(o) * 0.5]);
  }
  return { fur: mergeGeometries([torso, face]), hard: k.build() };
}

export class SabreView {
  constructor() {
    const geo = once('sabre', geometry);
    const rig = (this.rig = new Rig(BONES));
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    rig.group.scale.setScalar(SCALE);
    this.group.add(rig.group);
    const fur = furMaterials({ shells: 13, length: 0.058, density: 2.5, rim: '#9fe4ff', rimPower: 0.4, root: 0.5, droop: 0.4, coat: true });
    this.uniforms = fur.uniforms;
    fur.layers.forEach((m, i) => rig.skin(geo.fur, m, { cast: i === 0, order: i, warm: i === 0 }));
    const h = hardMaterial({ hot: 1 }, fur.uniforms.uFlash);
    this.lamps = h.uniforms;
    rig.skin(geo.hard, h.material);
    for (const s of ['L', 'R']) {
      rig.defineLimb(`f${s}`, `fu${s}`, `fl${s}`, `fp${s}`);
      rig.defineLimb(`h${s}`, `hu${s}`, `hl${s}`, `hp${s}`);
    }
    for (const k of ['run', 'low', 'fly', 'roar', 'stuck', 'cling', 'swat', 'look', 'side']) this[k] = 0;
    this.ph = 0;
    this.tail = Array.from({ length: JOINTS }, () => ({ yaw: 0, pitch: 0, vy: 0, vp: 0 }));
    this.beat = this.flick = 0;
    this.was = null;
    this.yaw = null;
  }
  /** The tip of his nose, where his breath comes out. */
  mouth(out) {
    return this.rig.bones.jaw.localToWorld(out.set(0, 0, 0.25));
  }

  /**
   * The tail: a chain of springs, stiff at the root and loose at the tip. The rump leads and the rest follows,
   * so it swings wide in a turn, streams out in a leap, and the end is always last to arrive.
   */
  swish(e, dt, t, turn) {
    if (dt <= 0) return;
    const { run: r, low, fly, roar, stuck, cling, tail } = this;
    // A cat's tail is never regular: it sweeps, hangs a moment, then sweeps again. A crouch or a roar speeds it up.
    const mood = 0.5 + 0.5 * Math.sin(t * 0.9 + Math.sin(t * 0.37) * 2);
    this.beat += dt * (0.7 + mood * 1.5 + low * 1.1 + roar * 3.2) * (1 - stuck * 0.6);
    const sweep = (0.6 + mood * 0.4) * (1 - r * 0.55) * (1 - fly * 0.8) * (1 - stuck * 0.75) * (1 - low * 0.4);
    // Every so often the tip twitches on its own; constantly when he is about to spring.
    this.flick = Math.max(0, this.flick - dt * 2.6);
    if (this.flick === 0 && Math.sin(t * 1.7) + Math.sin(t * 2.9) > 1.5 - low * 1.6) this.flick = 1;
    const twitch = Math.sin(this.flick * Math.PI * 2) * this.flick * (0.3 + low * 0.3);
    const vy = this.was === null ? 0 : clamp((e.y - this.was) / dt, -16, 16);
    this.was = e.y;
    const h = Math.min(dt, 1 / 30) / 2, spin = clamp(turn, -7, 7);
    for (let i = 0; i < JOINTS; i++) {
      const q = tail[i], k = i / (JOINTS - 1), end = step(k, 0.55, 1);
      const yaw = Math.sin(this.beat * 1.9 - i * 0.48) * (0.07 + k * 0.17) * sweep + Math.sin(this.ph - i * 0.55) * 0.07 * r + twitch * end;
      const pitch =
        Math.sin(this.beat * 1.15 - i * 0.6 + 1) * 0.045 * sweep // a little rise and fall, so the tip draws a figure of eight
        + r * [0.2, 0.1, 0.06, 0.02, -0.03, -0.06, -0.06, -0.05, -0.04][i] // carried out behind him at a run
        - low * (i < 2 ? 0.03 : 0) + roar * (i < 4 ? 0.13 : 0.05)
        - stuck * (i < 3 ? 0.06 : -0.03) + fly * [0.16, 0.1, 0.06, 0, -0.04, -0.08, -0.1, -0.1, -0.1][i]
        - cling * (i < 5 ? 0.2 : -0.1) - clamp(vy * 0.012, -0.12, 0.12) * (0.4 + k);
      const stiff = 130 - 85 * k, drag = 12 - 6 * k;
      for (let n = 0; n < 2; n++) {
        q.vy += ((yaw - q.yaw) * stiff - q.vy * drag - spin * (5 + k * 4)) * h;
        q.vp += ((pitch - q.pitch) * stiff - q.vp * drag) * h;
        q.yaw = clamp(q.yaw + q.vy * h, -0.5, 0.5);
        q.pitch = clamp(q.pitch + q.vp * h, -0.45, 0.45);
      }
      this.rig.bones[`t${i + 1}`].rotation.set(q.pitch, q.yaw, 0);
    }
  }

  update(e, dt, t) {
    const { bones: b, rest } = this.rig;
    const st = e.state, air = ['leap', 'climb', 'drop'].includes(st);
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(-(e.pitch ?? 0), e.yaw, 0);
    const turn = this.yaw === null ? 0 : Math.atan2(Math.sin(e.yaw - this.yaw), Math.cos(e.yaw - this.yaw)) / Math.max(dt, 1e-3);
    this.yaw = e.yaw;
    this.side = damp(this.side, clamp(turn * 0.12, -0.4, 0.4), 5, dt);
    this.run = damp(this.run, air ? 0 : Math.min(1, (e.speed ?? 0) / 8), 7, dt);
    this.low = damp(this.low, st === 'windup' ? 1 : st === 'perch' ? 0.8 : st === 'circle' || st === 'ghost' ? 0.35 : 0, 8, dt);
    this.fly = damp(this.fly, air ? 1 : 0, 14, dt);
    this.roar = damp(this.roar, st === 'roar' ? step(e.t, 0.1, 0.35) * (1 - step(e.t, SABRE.roar + 0.4, SABRE.roar + 0.8)) : st === 'perch' ? 0.5 : st === 'drop' || st === 'leap' ? 0.8 : st === 'slash' ? 0.6 : 0, 11, dt);
    this.stuck = damp(this.stuck, st === 'tired' ? 1 : 0, 10, dt);
    this.cling = damp(this.cling, st === 'perch' ? 1 : 0, 10, dt);
    this.swat = st === 'slash' ? step(e.t, 0, SABRE.slash * 0.6) - 2 * step(e.t, SABRE.slash * 0.75, SABRE.slash + 0.06) + step(e.t, SABRE.slash + 0.15, SABRE.slash + 0.45) : damp(this.swat, 0, 10, dt);
    this.ph += dt * (2.2 + this.run * 7.5) * (this.run > 0.05 ? 1 : 0);
    const { run: r, low, fly, roar, stuck, ph, side, cling, swat } = this;
    const breath = Math.sin(t * (2 + stuck * 5)), tug = stuck * Math.sin(t * 17) * step(Math.sin(t * 3.2), 0, 0.5);
    const wiggle = st === 'windup' ? Math.sin(t * 21) * 0.05 * step(e.t, 0.1, 0.3) : 0;

    b.hips.position.y = rest.hips.y - low * 0.13 + Math.abs(Math.sin(ph)) * 0.03 * r + stuck * 0.04;
    b.hips.position.x = wiggle + Math.sin(ph) * 0.02 * r;
    b.hips.rotation.set(low * 0.12 + stuck * 0.42 - roar * 0.06 + fly * 0.12 + tug * 0.04, side * 0.5, Math.sin(ph) * 0.05 * r);
    b.spine.rotation.set(low * 0.08 - fly * 0.16 - roar * 0.03 + stuck * 0.08 + breath * 0.008, -side * 0.6, -Math.sin(ph) * 0.06 * r);
    b.chest.rotation.set(-low * 0.04 - fly * 0.05 - roar * 0.05 + stuck * 0.1, -side * 0.6 + swat * 0.12, Math.sin(ph) * 0.04 * r);
    b.chest.scale.setScalar(1 + breath * 0.008);
    // His eyes stay on the bear whatever the rest of him does.
    const gaze = st === 'circle' || st === 'ghost' ? clamp(Math.atan2(Math.sin(this.aim - e.yaw), Math.cos(this.aim - e.yaw)), -1.15, 1.15) : 0;
    this.look = damp(this.look, Number.isFinite(gaze) ? gaze : 0, 6, dt);
    const look = this.look;
    b.neck.rotation.set(low * 0.34 + r * 0.16 + stuck * 0.5 - roar * 0.1 + tug * 0.1, look * 0.5, 0);
    b.head.rotation.set(-low * 0.42 - r * 0.14 + stuck * 0.3 - roar * 0.16 + tug * 0.12 + Math.sin(ph * 2) * 0.02 * r, look * 0.5 + stuck * Math.sin(t * 13) * 0.08, roar * Math.sin(t * 15) * 0.03);
    b.jaw.rotation.x = 0.04 + roar * (0.75 + Math.sin(t * 38) * 0.03) + low * 0.16 + stuck * 0.3 + breath * 0.015;
    this.swish(e, dt, t, turn);

    this.group.updateWorldMatrix(true, false);
    b.hips.updateWorldMatrix(true, true);
    for (const [n, s, x, z, off, pole] of [['f', 'L', 0.2, 0.44, 0, -1], ['f', 'R', -0.2, 0.44, Math.PI, -1], ['h', 'L', 0.2, -0.7, Math.PI * 1.55, 1], ['h', 'R', -0.2, -0.7, Math.PI * 0.55, 1]]) {
      const k = ph + off, front = n === 'f', lift = Math.max(0, Math.cos(k)) * r;
      // Cats put their feet down nearly in line.
      const foot = V(x * (1.12 - r * 0.45 + low * 0.25 + stuck * 0.5), 0.105 + lift * 0.2, z + Math.sin(k) * 0.4 * r + (front ? low * 0.16 + stuck * 0.2 - roar * 0.04 : -low * 0.05));
      if (cling > 0.01) foot.lerp(V(x * 1.4, 0.11, front ? 0.72 : -0.5), cling);
      foot.lerp(front ? V(x * 1.3, 0.72, 1.28) : V(x, 0.42, -1.4), fly);
      if (front && s === 'R' && swat) foot.add(V(-0.2 * Math.max(0, swat) + 0.55 * Math.max(0, -swat), 0.55 * Math.abs(swat), 0.3 * Math.abs(swat) + 0.3 * Math.max(0, -swat)));
      this.rig.reach(`${n}${s}`, foot, V(0, 0, pole));
      const toe = lift * 0.7 + fly * (front ? -0.5 : 1.1) + (front && s === 'R' ? Math.abs(swat) * -0.6 : 0);
      if (toe) b[`${n}p${s}`].rotateX(toe);
    }
    this.uniforms.uGhost.value = (e.ghost ?? 0) * 0.93;
    this.lamps.uGhost.value = e.ghost ?? 0;
    this.lamps.uHot.value = 1 + low * 1.4 + (e.ghost ?? 0) * 5 + roar * 1.5 + (e.hp < e.maxHp / 2 ? 1 : 0);
  }
}
