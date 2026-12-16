// Evil seals: spotted leopard seals with too many teeth, hooded seals that blow up their red noses, and the great bull.
import * as THREE from 'three';
import { ball, both, limb, sculpt } from './sculpt.js';
import { BLACK, DARK, IVORY, Kit, STEEL, assemble, box, cyl, orb, ring, skinMaterial, thorn, tube } from './arctic.js';
import { ENEMY } from '../sim/tuning.js';

const { damp, smoothstep: step } = THREE.MathUtils;
const H = Math.PI / 2;
const memo = {};
const once = (k, f) => (memo[k] ??= f());
const SCALE = { seal: 1.3, hooded: 1.4, bull: 2.15 };

const BONES = [
  { name: 'hips', pos: [0, 0.34, -0.5] },
  { name: 'chest', parent: 'hips', pos: [0, 0.4, 0.05] },
  { name: 'neck', parent: 'chest', pos: [0, 0.56, 0.48] },
  { name: 'head', parent: 'neck', pos: [0, 0.82, 0.74] },
  { name: 'jaw', parent: 'head', pos: [0, 0.76, 0.84] },
  { name: 'nose', parent: 'head', pos: [0, 0.92, 1.0] },
  { name: 'tail', parent: 'hips', pos: [0, 0.24, -1.0] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `arm${s}`, parent: 'chest', pos: [0.28 * x, 0.32, 0.3] },
      { name: `hand${s}`, parent: `arm${s}`, pos: [0.54 * x, 0.1, 0.3] },
      { name: `fin${s}`, parent: 'tail', pos: [0.07 * x, 0.17, -1.3] },
    ];
  }),
];
const LOOK = {
  seal: { back: '#39434e', belly: '#c9d2d4', dark: '#1d242c' },
  hooded: { back: '#8f9aa2', belly: '#b9c2c6', dark: '#1a1f27' },
  bull: { back: '#5d4638', belly: '#a5856a', dark: '#34261e' },
};
const MAW = '#a01c26';

function shapes(type) {
  const { back, belly, dark } = LOOK[type], fat = type === 'bull' ? 1.22 : type === 'hooded' ? 1.08 : 1;
  const list = [
    limb('tail', [0, 0.18, -1.3], [0, 0.26, -0.95], 0.08, 0.17, { color: back }),
    limb('hips', [0, 0.26, -0.95], [0, 0.36, -0.35], 0.18 * fat, 0.33 * fat, { color: back }),
    limb('chest', [0, 0.37, -0.35], [0, 0.44, 0.28], 0.335 * fat, 0.34 * fat, { color: back }),
    limb('neck', [0, 0.48, 0.34], [0, 0.82, 0.7], 0.31 * fat, 0.19 * fat, { color: back }),
    ball('chest', [0, 0.34, 0.36], [0.24 * fat, 0.22 * fat, 0.22], { color: belly }),
    ...both(limb('armL', [0.24, 0.34, 0.3], [0.54, 0.12, 0.3], 0.13, 0.075, { color: back, k: 0.08 })),
    ...both(limb('handL', [0.54, 0.1, 0.3], [0.7, 0.05, 0.5], 0.08, 0.1, { color: dark, squash: [1, 0.36, 1], k: 0.05 })),
    ...both(limb('finL', [0.06, 0.17, -1.3], [0.24, 0.12, -1.68], 0.07, 0.12, { color: dark, squash: [1, 0.35, 1], k: 0.05 })),
    ...both(ball('head', [0.105, 0.935, 0.9], [0.05, 0.04, 0.05], { sub: true, color: '#080a0c', k: 0.02 })),
  ];
  if (type === 'seal')
    // A long flat skull that's nearly all mouth.
    list.push(
      ball('head', [0, 0.9, 0.82], [0.185, 0.15, 0.21], { color: back }),
      limb('head', [0, 0.9, 0.92], [0, 0.85, 1.2], 0.135, 0.095, { color: back, squash: [1.15, 0.8, 1], k: 0.06 }),
      ball('head', [0, 0.885, 1.285], [0.05, 0.03, 0.03], { color: dark, k: 0.02 }),
      ball('head', [0, 0.765, 1.06], [0.135, 0.055, 0.25], { sub: true, color: MAW, k: 0.02 }),
      limb('jaw', [0, 0.75, 0.84], [0, 0.69, 1.17], 0.12, 0.075, { color: belly, squash: [1.15, 0.6, 1], k: 0.02 }),
      ball('jaw', [0, 0.735, 1.06], [0.085, 0.025, 0.17], { color: '#c8515a', k: 0.01 }),
    );
  else {
    const R = type === 'bull' ? 1.15 : 1;
    list.push(
      ball('head', [0, 0.9, 0.83], [0.2 * R, 0.175 * R, 0.22], { color: type === 'hooded' ? dark : back }),
      ball('head', [0, 0.86, 1.0], [0.145 * R, 0.1, 0.14], { color: type === 'hooded' ? dark : back, k: 0.07 }),
      ball('head', [0, 0.775, 1.0], [0.12, 0.05, 0.17], { sub: true, color: MAW, k: 0.02 }),
      limb('jaw', [0, 0.745, 0.84], [0, 0.7, 1.05], 0.125, 0.08, { color: type === 'hooded' ? dark : belly, squash: [1.1, 0.65, 1], k: 0.02 }),
      ball('jaw', [0, 0.745, 0.99], [0.08, 0.025, 0.12], { color: '#c8515a', k: 0.01 }),
    );
    if (type === 'bull')
      // That nose: a fat wrinkled trunk hanging over his mouth.
      list.push(
        limb('nose', [0, 0.98, 0.98], [0, 0.97, 1.2], 0.12, 0.125, { color: back, k: 0.08 }),
        limb('nose', [0, 0.95, 1.2], [0, 0.75, 1.29], 0.125, 0.1, { color: back, k: 0.06 }),
        ...both(ball('nose', [0.045, 0.665, 1.31], [0.03, 0.02, 0.035], { sub: true, color: '#1a0d0b', k: 0.015 })),
      );
  }
  return list;
}

function geometry(type) {
  const { belly } = LOOK[type], white = new THREE.Color(belly), red = type === 'bull' ? 0.5 : 1;
  const bodyGeo = sculpt(shapes(type), BONES, {
    cell: 0.029, blend: 0.1, soft: 0.07,
    post: type === 'bull' ? (d, x, y, z) => (z > 0.95 ? d + 0.008 * Math.sin((z - y * 0.8) * 62) : y < 0.15 || Math.abs(x) > 0.45 ? d : d + 0.01 * Math.sin((z * 0.8 + y * 0.7) * 34)) : undefined,
    paint: (p, out) => {
      const gum = out.color.r > out.color.g * 2.2;
      if (!gum && Math.abs(p.x) < 0.42 && p.z > -1.15) out.color.lerp(white, step(0.36 + Math.max(0, p.z - 0.2) * 0.62 - p.y, 0, 0.14) * 0.9 * (type === 'hooded' && p.z > 0.62 ? 0 : 1));
      out.color.multiplyScalar(0.75 + 0.25 * step(p.y, 0.05, 0.3));
    },
  });
  const k = new Kit(BONES), HOT = { c: '#ff1206', e: 1 }, big = type === 'bull';
  k.pair('head', orb(0.046, 12), HOT, [big ? 0.17 : 0.14, 0.945, big ? 0.96 : 0.94], [0.2, 0.5, 0.45], [1.15, 0.62, 0.9]);
  // Angry brows in steel.
  k.pair('head', box(0.13, 0.026, 0.08), STEEL, [big ? 0.155 : 0.125, 0.995, big ? 0.96 : 0.94], [0.4, 0.45, 0.5]);
  const teeth = type === 'seal' ? 8 : 5, z0 = type === 'seal' ? 1.24 : 1.1, w = type === 'seal' ? 0.078 : 0.085;
  for (let i = 0; i < teeth; i++) {
    const z = z0 - i * 0.036, x = w * (0.45 + Math.min(1, i * 0.4) * 0.65), long = i === 1 ? 2.1 : 1;
    k.pair('head', thorn(0.013, 0.05 * long, [0.1, -1, 0.05], 5), IVORY, [x, type === 'seal' ? 0.81 : 0.805, z]);
    k.pair('jaw', thorn(0.012, 0.045 * long, [0.1, 1, 0.1], 5), IVORY, [x * 0.92, type === 'seal' ? 0.72 : 0.735, z - 0.045]);
  }
  for (let i = 0; i < 5; i++) for (const x of [-1, 1]) k.add('head', tube([[0.09, 0.85 - i * 0.012, 1.1], [0.2, 0.85 - i * 0.03, 1.13], [0.3, 0.8 - i * 0.045, 1.06]], [0.004, 0.003, 0.001], { n: 3, seg: 5, mirrorX: x < 0 }), { c: '#e8e2d0', r: 0.4 });
  // A spiked collar, like everyone who works for the orca.
  const tilt = -0.8, R = big ? 0.325 : type === 'hooded' ? 0.262 : 0.24, at = [0, 0.66, 0.54];
  k.add('neck', ring(R, 0.034, 24, 8), DARK, at, [tilt, 0, 0]);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).applyEuler(new THREE.Euler(tilt, 0, 0));
    if (i % 2) k.add('neck', thorn(0.028, 0.13, d.toArray(), 5), STEEL, [at[0] + d.x * R, at[1] + d.y * R, at[2] + d.z * R]);
    else k.add('neck', orb(0.026, 8), HOT, [at[0] + d.x * (R + 0.025), at[1] + d.y * (R + 0.025), at[2] + d.z * (R + 0.025)]);
  }
  if (type === 'hooded') {
    // The balloon: blown up by scaling its bone.
    k.add('nose', orb(0.1, 18), { c: '#e0142a', r: 0.16 }, [0, 0.965, 1.04], [0, 0, 0], [0.95, 1.05, 0.95]);
    k.add('nose', orb(0.06, 10), { c: '#ff3a3a', e: 0.35 }, [0, 0.97, 1.05]);
  }
  if (big) {
    // Plates down his back, broken horns, and icicles frozen to his hide.
    for (const [bone, y, z, s] of [['chest', 0.82, 0.16, 1], ['chest', 0.8, -0.12, 1.05], ['hips', 0.74, -0.4, 0.95], ['hips', 0.63, -0.66, 0.75]]) {
      k.add(bone, cyl(0.2 * s, 0.26 * s, 0.07, 6), STEEL, [0, y, z], [z * 0.25 + 0.05, 0.5, 0], [1.35, 1, 0.75]);
      k.add(bone, thorn(0.06 * s, 0.26 * s, [0, 1, -0.5], 6), IVORY, [0, y + 0.03, z]);
      k.pair(bone, thorn(0.045 * s, 0.17 * s, [0.7, 1, -0.4], 5), IVORY, [0.17 * s, y, z]);
    }
    for (const x of [-1, 1]) k.add('head', tube([[0.15, 1.03, 0.78], [0.3, 1.12, 0.76], [0.37, 1.25, 0.9], [0.34, 1.3, 1.04]], [0.055, 0.05, 0.03, 0.003], { n: 8, seg: 10, mirrorX: x < 0 }), IVORY);
    k.pair('head', thorn(0.03, 0.2, [0.15, -1, 0.15], 6), IVORY, [0.1, 0.81, 1.07]);
    k.pair('armL', cyl(0.14, 0.16, 0.1, 8), DARK, [0.45, 0.2, 0.3], [0, 0, 0.9]);
  }
  for (const o of [-0.06, 0, 0.06]) k.pair('handL', thorn(0.016, 0.08, [0.4 + o, -0.15, 1], 5), BLACK, [0.7 + o, 0.05, 0.58 - Math.abs(o) * 0.4]);
  return { body: bodyGeo, hard: k.build(), red };
}

const skin = {
  seal: () => skinMaterial('leopardseal', { rim: '#8fe4ff', rimPower: 0.6, roughness: 0.24 }, {
    color: `float sp = n3(vRest * 15.0) * 0.6 + n3(vRest * 31.0) * 0.4;
      float lum = dot(diffuseColor.rgb, vec3(0.33));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.022, 0.03), smoothstep(0.6, 0.67, sp) * smoothstep(0.03, 0.2, lum) * 0.9);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.56, 0.58), smoothstep(0.64, 0.72, n3(vRest * 19.0 + 5.0)) * (1.0 - smoothstep(0.05, 0.2, lum)) * 0.4);`,
  }),
  hooded: () => skinMaterial('hoodedseal', { rim: '#8fe4ff', rimPower: 0.6, roughness: 0.28 }, {
    color: `float pa = n3(vRest * 7.0) * 0.7 + n3(vRest * 17.0) * 0.3;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.015, 0.022), smoothstep(0.52, 0.57, pa) * 0.95 * step(diffuseColor.r, diffuseColor.g * 1.8));`,
  }),
  bull: () => skinMaterial('bullseal', { rim: '#8fe4ff', rimPower: 0.5, roughness: 0.42 }, {
    common: 'float gash(vec3 p) { return smoothstep(0.93, 1.0, 1.0 - abs(n3(p * vec3(4.0, 9.0, 4.0)) * 2.0 - 1.0)) * smoothstep(0.45, 0.6, n3(p * 2.2 + 4.0)); }',
    color: `float cut = gash(vRest), fold = n3(vRest * vec3(8.0, 24.0, 24.0));
      diffuseColor.rgb *= 0.72 + 0.5 * fold;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.3, 0.26), cut * 0.7);`,
    height: '-0.008 * (cut + fold) * smoothstep(12.0, 5.0, length(vViewPosition))',
  }),
};

export class SealView {
  constructor({ type = 'seal' } = {}) {
    this.type = type;
    assemble(this, BONES, once(type, () => geometry(type)), skin[type](), { hot: 3, core: 2 }, SCALE[type]);
    for (const k of ['flat', 'rear', 'gape', 'puff', 'dazed', 'go', 'look']) this[k] = 0;
    this.ph = Math.random() * 6;
  }

  update(e, dt, t) {
    const b = this.rig.bones, rest = this.rig.rest, st = e.state, d = ENEMY[this.type];
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(e.pitch ?? 0, e.yaw, 0);
    this.go = damp(this.go, Math.min(1, (e.speed ?? 0) / 5), 8, dt);
    this.flat = damp(this.flat, st === 'slide' ? 1 : st === 'recover' ? 0.5 : 0, 12, dt);
    const wind = st === 'windup' ? step(e.t, 0, d.windup * 0.8) : 0;
    // The bull goes right up on end, hangs there, and comes down on the beat.
    const up = st === 'rear' ? 1.5 * step(e.t, 0, d.windup * 0.6) * (1 - step(e.t, d.windup * 0.84, d.windup)) : wind * 0.55;
    this.rear = damp(this.rear, up, st === 'rear' ? 30 : 12, dt);
    this.gape = damp(this.gape, st === 'slide' ? 1 : st === 'spit' ? 0.9 : st === 'windup' || st === 'rear' ? 0.8 : st === 'recover' ? 0.35 : 0.06, 12, dt);
    const spit = st === 'spit' ? Math.exp(-((e.t % d.shotGap) / d.shotGap) * 3) : 0;
    this.puff = damp(this.puff, this.type !== 'hooded' ? 0 : st === 'windup' ? wind * 2.1 : st === 'spit' ? 1.4 - Math.min(1, e.t / 0.7) : 0.15, 12, dt);
    this.dazed = damp(this.dazed, st === 'recover' ? 1 : 0, 6, dt);
    this.ph += dt * (1.5 + this.go * 12);
    const { go, flat, rear, gape, dazed, ph } = this, hump = Math.sin(ph) * go * (1 - flat), breath = Math.sin(t * 2.4 + e.id);

    b.hips.position.y = rest.hips.y + hump * 0.05 - flat * 0.04 + rear * 0.02;
    b.hips.rotation.set(-rear * 0.34 + hump * 0.14, 0, flat * Math.sin(t * 24) * 0.02);
    b.chest.rotation.set(-0.16 - rear * 0.5 - hump * 0.26 + flat * 0.22, Math.sin(ph * 0.5) * 0.05 * go, 0);
    b.chest.scale.setScalar(1 + breath * 0.01 + this.puff * 0.04);
    b.neck.rotation.set(-0.12 - rear * 0.1 + hump * 0.16 + flat * 0.5, 0, 0);
    b.head.rotation.set(0.4 + rear * 0.68 - hump * 0.08 - flat * 0.62 - gape * 0.2 + spit * 0.25 + breath * 0.02, dazed * Math.sin(t * 7) * 0.3, dazed * Math.sin(t * 5) * 0.2);
    b.jaw.rotation.x = -0.1 + gape * 0.72 + Math.sin(t * 34) * 0.03 * gape;
    b.nose.scale.setScalar(this.type === 'hooded' ? 0.75 + this.puff + spit * 0.2 + Math.sin(t * 30) * 0.02 * this.puff : 1 + gape * 0.12);
    if (this.type === 'bull') b.nose.rotation.set(-gape * 0.55 + Math.sin(t * 3) * 0.06, dazed * Math.sin(t * 7) * 0.4, Math.sin(ph) * 0.1 * go + gape * Math.sin(t * 21) * 0.08);
    b.tail.rotation.set(-0.1 - hump * 0.3 + rear * 0.3, Math.sin(ph * 0.5) * 0.15, 0);
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      const row = Math.sin(ph + (x > 0 ? 0 : 0.6)) * go * (1 - flat);
      b[`arm${s}`].rotation.set(rear * 0.4, -row * 0.5 * x + flat * 0.9 * x, x * (0.1 + rear * 0.75 + Math.max(0, Math.cos(ph)) * 0.3 * go - flat * 0.05));
      b[`hand${s}`].rotation.set(0, -row * 0.3 * x + flat * 0.4 * x, -x * rear * 0.3);
      b[`fin${s}`].rotation.y = x * (Math.sin(ph * 0.8) * 0.2 + flat * Math.sin(t * 20) * 0.25);
    }
    this.lamps.uHot.value = 2.6 + gape * 3 + Math.sin(t * 9 + e.id) * 0.4 - dazed * 1.5;
  }
}
