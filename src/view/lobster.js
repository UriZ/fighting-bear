// The giant lobster: a barrel of red shell as long as a bus, knobbly and scarred, with ice and barnacles grown on its
// back; two enormous claws, one a crusher and one a cutter; eyes on stalks that never leave the bear; feelers twice
// as long as he is, eight stalking legs, and a tail of overlapping plates that ends in a fan.
import * as THREE from 'three';
import { Kit, cyl, assemble, orb, skinMaterial, thorn, tube } from './arctic.js';
import { ball, both, limb, sculpt } from './sculpt.js';
import { LOBSTER } from '../sim/tuning.js';

const { damp, clamp, lerp, smoothstep: step } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Metres to one unit of the model. */
export const SCALE = 3.2;
const SHELL = '#a81c10', DARK = '#4a0a08', RIM = '#e0541c', PALE = '#e8a06a';

// ── Skeleton ──────────────────────────────────────────────────────────────
const LEGS = [0.42, 0.18, -0.06, -0.3]; // where each pair leaves the shell, front to back
const TAIL = 5, FEELER = 9;
/** The joints of the tail, and of the leg `i`: hip, knee and foot. */
const tailZ = (i) => -0.5 - i * 0.235, tailY = (i) => 0.76 - i * 0.022;
const leg = (i, x) => {
  const z = LEGS[i], fan = (i - 1.3) * -0.3;
  return [[0.27 * x, 0.55, z], [0.72 * x, 0.98 - i * 0.03, z + fan * 0.6], [1.22 * x, 0.02, z + fan * 1.5]];
};
const feeler = (i, x) => [0.13 * x + 0.1 * i * x, 0.92 + Math.sin((i / FEELER) * 2.2) * 0.75, 1.0 + i * 0.16];
export const LOBSTER_BONES = [
  { name: 'body', pos: [0, 0.75, 0.1] },
  { name: 'mouth', parent: 'body', pos: [0, 0.6, 0.95] },
  ...Array.from({ length: TAIL }, (_, i) => ({ name: `t${i + 1}`, parent: i ? `t${i}` : 'body', pos: [0, tailY(i), tailZ(i)] })),
  { name: 'fan', parent: `t${TAIL}`, pos: [0, tailY(TAIL), tailZ(TAIL)] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `eye${s}`, parent: 'body', pos: [0.15 * x, 0.98, 0.98] },
      { name: `au${s}`, parent: 'body', pos: [0.3 * x, 0.66, 0.72] },
      { name: `al${s}`, parent: `au${s}`, pos: [0.76 * x, 0.72, 1.1] },
      { name: `claw${s}`, parent: `al${s}`, pos: [0.66 * x, 0.72, 1.66] },
      { name: `thumb${s}`, parent: `claw${s}`, pos: [0.5 * x, 0.76, 2.14] },
      { name: `out${s}`, parent: 'fan', pos: [0.1 * x, tailY(TAIL), tailZ(TAIL) - 0.06] },
      ...LEGS.flatMap((_, i) => {
        const [a, b, c] = leg(i, x);
        return [
          { name: `u${i}${s}`, parent: 'body', pos: a },
          { name: `l${i}${s}`, parent: `u${i}${s}`, pos: b },
          { name: `f${i}${s}`, parent: `l${i}${s}`, pos: c },
        ];
      }),
      ...Array.from({ length: FEELER }, (_, i) => ({ name: `w${i}${s}`, parent: i ? `w${i - 1}${s}` : 'body', pos: feeler(i, x) })),
    ];
  }),
];

// ── Shell ─────────────────────────────────────────────────────────────────
const crisp = { k: 0.03 };
const bodyShapes = [
  // The carapace: a long barrel, deep at the back, tapering to the beak over his eyes.
  limb('body', [0, 0.76, -0.36], [0, 0.78, 0.6], 0.37, 0.27, { color: SHELL, squash: [1, 1.02, 1] }),
  limb('body', [0, 0.82, 0.55], [0, 0.95, 1.05], 0.2, 0.09, { color: SHELL, k: 0.1 }),
  limb('body', [0, 0.97, 0.95], [0, 1.05, 1.42], 0.07, 0.012, { color: RIM, k: 0.05 }),
  // The groove round his neck, and a keel down the back.
  ball('body', [0, 1.2, 0.16], [0.42, 0.16, 0.035], { color: DARK, sub: true, k: 0.05, rot: [0.35, 0, 0] }),
  limb('body', [0, 1.09, -0.5], [0, 1.03, 0.5], 0.045, 0.03, { color: DARK, k: 0.06 }),
  ...both(limb('body', [0.24, 0.58, -0.45], [0.2, 0.6, 0.66], 0.17, 0.12, { color: PALE, k: 0.05 })),
  ...both(ball('body', [0.17, 0.72, 0.85], [0.11, 0.13, 0.2], { color: SHELL, k: 0.06 })),
  // Mouthparts.
  ...both(limb('mouth', [0.07, 0.62, 0.92], [0.09, 0.5, 1.2], 0.06, 0.03, { color: RIM, ...crisp })),
  ...both(limb('mouth', [0.13, 0.62, 0.9], [0.19, 0.44, 1.12], 0.045, 0.022, { color: PALE, ...crisp })),
  // The tail: each plate overlaps the next, with a paler belly and a point at each side.
  ...Array.from({ length: TAIL }, (_, i) => {
    const r = 0.36 - i * 0.032, y = tailY(i), z = tailZ(i) - 0.1, b = `t${i + 1}`;
    return [
      ball(b, [0, y, z], [r, r * 0.88, 0.185], { color: SHELL, k: 0.02 }),
      ball(b, [0, y - 0.13, z], [r * 0.8, r * 0.6, 0.15], { color: PALE, k: 0.02 }),
      ...both(limb(b, [r * 0.86, y - 0.08, z], [r * 1.06, y - 0.34, z - 0.07], 0.09, 0.02, { color: RIM, k: 0.04, squash: [0.6, 1, 1] })),
    ];
  }).flat(),
  // The fan: a middle blade and two each side.
  ball('fan', [0, tailY(TAIL), tailZ(TAIL) - 0.24], [0.15, 0.045, 0.3], { color: RIM, ...crisp }),
  ...both(ball('outL', [0.23, tailY(TAIL) - 0.01, tailZ(TAIL) - 0.24], [0.13, 0.036, 0.3], { color: SHELL, k: 0.02, rot: [0, -0.5, 0] })),
  ...both(ball('outL', [0.41, tailY(TAIL) - 0.03, tailZ(TAIL) - 0.13], [0.13, 0.034, 0.29], { color: RIM, k: 0.02, rot: [0, -1, 0] })),
];
/** One claw. The left is the crusher, fat and round; the right the cutter, longer and slimmer. */
const clawShapes = (s) => {
  const x = s === 'L' ? 1 : -1, fat = s === 'L' ? 1 : 0.8, long = s === 'L' ? 1 : 1.1;
  const P = (px, py, pz) => [px * x, py, 1.66 + (pz - 1.66) * long];
  return [
    limb(`au${s}`, P(0.3, 0.66, 0.72), P(0.74, 0.72, 1.08), 0.085, 0.13, { color: SHELL, ...crisp }),
    limb(`al${s}`, P(0.77, 0.72, 1.12), P(0.67, 0.72, 1.58), 0.15, 0.12, { color: SHELL, ...crisp }),
    ball(`al${s}`, P(0.82, 0.84, 1.3), [0.07, 0.07, 0.12], { color: RIM, ...crisp }),
    ball(`claw${s}`, P(0.66, 0.73, 1.7), [0.13, 0.13, 0.12], { color: RIM, ...crisp }),
    // The palm, and the finger that doesn't move, curving in at its tip.
    ball(`claw${s}`, P(0.71, 0.75, 2.0), [0.31 * fat, 0.22 * fat, 0.37], { color: SHELL, k: 0.05 }),
    limb(`claw${s}`, P(0.86, 0.75, 2.15), P(0.88, 0.74, 2.56), 0.17 * fat, 0.12 * fat, { color: SHELL, k: 0.08 }),
    limb(`claw${s}`, P(0.88, 0.74, 2.56), P(0.68, 0.72, 2.86), 0.12 * fat, 0.02, { color: DARK, k: 0.06 }),
    // The thumb.
    ball(`thumb${s}`, P(0.5, 0.77, 2.16), [0.12 * fat, 0.13 * fat, 0.12], { color: RIM, ...crisp }),
    limb(`thumb${s}`, P(0.48, 0.77, 2.2), P(0.42, 0.76, 2.52), 0.115 * fat, 0.09 * fat, { color: SHELL, ...crisp }),
    limb(`thumb${s}`, P(0.42, 0.76, 2.52), P(0.58, 0.74, 2.82), 0.09 * fat, 0.016, { color: DARK, k: 0.05 }),
  ];
};

const memo = {};
export function lobsterGeometry() {
  return (memo.geo ??= (() => {
    const paint = (p, out) => {
      // Darker along the top, paler underneath, as a real one is.
      out.color.lerp(new THREE.Color(DARK), 0.55 * step(p.y, 0.92, 1.16) * (p.z < 1 ? 1 : 0));
      if (p.y < 0.62) out.color.lerp(new THREE.Color(PALE), 0.4 * step(0.62 - p.y, 0, 0.2));
    };
    const shapes = [...bodyShapes];
    const body = [sculpt(shapes, LOBSTER_BONES, { cell: 0.03, blend: 0.07, soft: 0.02, paint, pad: 0.1 })];
    for (const s of ['L', 'R']) body.push(sculpt(clawShapes(s), LOBSTER_BONES, { cell: 0.03, blend: 0.05, soft: 0.015, paint, pad: 0.1 }));
    return { body, hard: hardParts() };
  })());
}

function hardParts() {
  const k = new Kit(LOBSTER_BONES);
  const RED = { c: SHELL, r: 0.35 }, TIP = { c: '#2a0605', r: 0.3 }, ORANGE = { c: RIM, r: 0.35 }, BONE = { c: '#f0dfc0', r: 0.4 };
  const ICE = { c: '#a9e4f7', r: 0.08 }, SHELLY = { c: '#d9d3c4', r: 0.85 }, JET = { c: '#050407', r: 0.05 }, EYE = { c: '#ffb21a', e: 1, r: 0.1 };
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    // Eyes: black beads on stalks, with a slit of fire in them.
    k.add(`eye${s}`, tube([[0.13, 0.94, 0.94], [0.17, 1.03, 1.0], [0.2, 1.1, 1.04]], [0.05, 0.036, 0.05], { mirrorX: x < 0 }), RED);
    k.add(`eye${s}`, orb(0.085, 18), JET, [0.21 * x, 1.14, 1.06]);
    k.add(`eye${s}`, orb(0.055, 14), EYE, [0.222 * x, 1.145, 1.118], [0, 0.2 * x, 0], [0.4, 1.05, 0.7]);
    // Legs: a thick thigh, a thin shin banded in orange, and a dark spike of a foot.
    LEGS.forEach((_, i) => {
      const [a, b, c] = leg(i, 1).map((p) => V(...p)), at = (p, q, t) => p.clone().lerp(q, t).toArray();
      const bit = (bone, p, q, r0, r1, fin) => k.add(bone, tube([p, at(V(...p), V(...q), 0.5), q], [r0, (r0 + r1) / 2, r1], { n: 8, seg: 4, mirrorX: x < 0 }), fin);
      bit(`u${i}${s}`, a.toArray(), b.toArray(), 0.075, 0.055, RED);
      k.add(`l${i}${s}`, orb(0.066, 10), ORANGE, [b.x * x, b.y, b.z]);
      bit(`l${i}${s}`, b.toArray(), at(b, c, 0.45), 0.055, 0.045, RED);
      bit(`l${i}${s}`, at(b, c, 0.45), at(b, c, 0.55), 0.052, 0.05, ORANGE);
      bit(`l${i}${s}`, at(b, c, 0.55), at(b, c, 0.82), 0.045, 0.032, RED);
      bit(`l${i}${s}`, at(b, c, 0.82), c.toArray(), 0.032, 0.004, TIP);
    });
    // Feelers: long whips, thinner and thinner.
    for (let i = 0; i < FEELER; i++) {
      const r = lerp(0.034, 0.006, i / FEELER), r1 = lerp(0.034, 0.006, (i + 1) / FEELER), p = feeler(i, 1), q = feeler(i + 1, 1);
      k.add(`w${i}${s}`, tube([p, V(...p).lerp(V(...q), 0.5).toArray(), q], [r, (r + r1) / 2, r1], { n: 6, seg: 2, mirrorX: x < 0 }), i % 2 ? ORANGE : RED);
    }
    // Teeth: a crusher's round knobs down the left claw, a cutter's points down the right.
    const long = x > 0 ? 1 : 1.1, z = (v) => 1.66 + (v - 1.66) * long;
    for (let i = 0; i < 5; i++) {
      const t = i / 4, r = (x > 0 ? 0.05 : 0.036) * (1 - t * 0.45);
      const add = (bone, px, pz, dir) => (x > 0
        ? k.add(bone, orb(r, 8), BONE, [px * x, 0.75, z(pz)])
        : k.add(bone, thorn(r, r * 2.6, [dir * x, 0, 0.25], 6), BONE, [px * x, 0.75, z(pz)]));
      add(`claw${s}`, lerp(0.72, 0.79, Math.sin(t * Math.PI)), lerp(2.3, 2.72, t), -1);
      add(`thumb${s}`, lerp(0.53, 0.5, Math.sin(t * Math.PI)), lerp(2.28, 2.7, t), 1);
    }
    // Spines along the arms and the edge of the claw.
    for (let i = 0; i < 4; i++) k.add(`claw${s}`, thorn(0.04, 0.13, [x, 0.35, 0.2], 6), TIP, [(0.71 + (x > 0 ? 0.29 : 0.24)) * x, 0.8, z(1.86 + i * 0.16)]);
    for (let i = 0; i < 3; i++) k.add(`al${s}`, thorn(0.032, 0.12, [x * 0.7, 1, 0], 6), TIP, [(0.8 - i * 0.03) * x, 0.84, 1.18 + i * 0.14]);
    for (let i = 0; i < 4; i++) k.add('body', thorn(0.026, 0.1, [x, 0.9, 0.8], 6), TIP, [(0.24 - i * 0.012) * x, 0.98 + i * 0.012, 0.28 + i * 0.15]);
    // Swimmerets under the tail.
    for (let i = 0; i < TAIL; i++) k.add(`t${i + 1}`, orb(0.09, 8), ORANGE, [0.17 * x, tailY(i) - 0.32, tailZ(i) - 0.12], [0.5, 0, 0], [0.7, 1.1, 0.25]);
  }
  // Barnacles in patches, and ice grown on his back, with icicles off the edge of the shell.
  let seed = 5;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const a = (rnd() - 0.5) * 2.1, z = -0.5 + rnd() * 0.85, r = 0.36 * (1 - Math.max(0, z) * 0.22), h = 0.035 + rnd() * 0.045;
    if (Math.abs(z - 0.16) < 0.06) continue;
    const g = cyl(h * 0.45, h, h * 1.1, 7, true).translate(0, h * 0.4, 0);
    k.add('body', g, SHELLY, [Math.sin(a) * r, 0.77 + Math.cos(a) * r, z], [0, 0, -a]);
  }
  for (let i = 0; i < 15; i++) {
    const a = (rnd() - 0.5) * 1.2, z = -0.42 + rnd() * 0.5, len = 0.1 + rnd() * 0.2;
    k.add('body', thorn(0.05 + rnd() * 0.035, len, [Math.sin(a) + (rnd() - 0.5) * 0.5, 1, (rnd() - 0.7) * 0.7], 5), ICE, [Math.sin(a) * 0.34, 0.74 + Math.cos(a) * 0.36, z]);
  }
  for (let i = 0; i < 3; i++) k.add(`t${i + 1}`, thorn(0.05, 0.17 - i * 0.03, [0, 1, -0.6], 5), ICE, [0, tailY(i) + 0.28 - i * 0.025, tailZ(i) - 0.1]);
  return k.build();
}

// Mottled shell: dark freckles and pale scars, a wet shine, and a skin of tiny bumps.
const shellSkin = () => skinMaterial('lobster', { rim: '#ff9a5a', rimPower: 0.35, roughness: 0.3 }, {
  color: `{
    float a = n3(vRest * 9.0), b = n3(vRest * 27.0 + 4.0), c = n3(vRest * 70.0);
    diffuseColor.rgb *= 0.62 + 0.75 * a;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.006, 0.008), smoothstep(0.62, 0.8, b * 0.7 + a * 0.35) * 0.75);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.32, 0.1), smoothstep(0.7, 0.85, c * 0.5 + (1.0 - a) * 0.5) * 0.45);
  }`,
  height: 'n3(vRest * 34.0) * 0.012 + n3(vRest * 11.0) * 0.02',
});

/** How high the smashing claw is, 1 overhead and 0 on the sand, `t` of the way through its swing. */
export const smash = (t, len) => {
  const down = clamp((t - (len - 0.16)) / 0.16, 0, 1);
  return step(t, 0, len * 0.45) * (1 - down * down);
};

export class LobsterView {
  constructor() {
    const { body, hard } = lobsterGeometry(), skin = shellSkin();
    assemble(this, LOBSTER_BONES, { body: body[0], hard }, skin, { hot: 2.5, frost: 0 }, SCALE);
    for (const g of body.slice(1)) this.rig.skin(g, skin.material, { warm: true });
    for (const s of ['L', 'R']) {
      this.rig.defineLimb(`arm${s}`, `au${s}`, `al${s}`, `claw${s}`);
      LEGS.forEach((_, i) => this.rig.defineLimb(`leg${i}${s}`, `u${i}${s}`, `l${i}${s}`, `f${i}${s}`));
    }
    Object.assign(this, { ph: 0, walk: 0, open: 0, curl: 0, daze: 0, rage: 0, fast: 0, up: 0, snap: 0, side: 0 });
    this.last = null;
  }
  /** Between his mouthparts. */
  mouth(out) {
    return this.rig.bones.mouth.localToWorld(out.set(0, 0, 0.25));
  }

  update(e, dt, t) {
    const { bones: b, rest } = this.rig, st = e.state, tt = e.t ?? 0;
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(0, e.yaw, 0);
    // Which way he's really going, in his own terms: along (forwards) and across.
    let along = 0, across = 0;
    if (this.last && dt > 0) {
      const dx = (e.x - this.last.x) / dt, dz = (e.z - this.last.z) / dt;
      across = clamp(dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw), -20, 20);
      along = clamp(dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw), -20, 20);
    }
    this.last = { x: e.x, z: e.z };
    const pace = Math.hypot(along, across), angry = e.hp < e.maxHp / 2;
    this.walk = damp(this.walk, Math.min(1, pace / 4), 8, dt);
    this.side = damp(this.side, pace > 0.3 ? across / Math.max(pace, 1) : 0, 6, dt);
    this.fast = damp(this.fast, pace > 0.3 ? along / Math.max(pace, 1) : 0, 6, dt);
    this.open = damp(this.open, st === 'open' || st === 'snap' ? 1 : 0, 9, dt);
    this.snap = st === 'recover' && tt < 0.3 ? 1 : damp(this.snap, 0, 5, dt);
    this.curl = damp(this.curl, st === 'coil' ? 1 : st === 'flip' ? -0.45 * Math.max(0, 1 - tt * 1.6) : 0, st === 'flip' ? 24 : 6, dt);
    this.daze = damp(this.daze, st === 'tired' ? 1 : 0, 6, dt);
    this.rage = damp(this.rage, ['raise', 'open', 'snap', 'coil'].includes(st) ? 1 : angry ? 0.5 : 0, 6, dt);
    this.ph += dt * (3 + pace * 1.5) * Math.min(1, pace);
    const { open, curl, daze, rage, walk, ph, snap } = this, wind = Math.sin(t * 1.7);
    // The claw that's coming down keeps to the sim's clock, so it lands with the blow.
    const len = LOBSTER.raise * (e.quick ? 0.72 : 1) * (angry ? 0.8 : 1);
    const lift = st === 'raise' ? smash(tt, len) : 0;
    this.up = st === 'raise' ? lift : damp(this.up, 0, 8, dt);

    b.body.position.set(0, rest.body.y + wind * 0.012 + Math.abs(Math.sin(ph)) * 0.02 * walk - daze * 0.13 - Math.max(0, curl) * 0.1 + this.up * 0.12, rest.body.z);
    b.body.rotation.set(-this.up * 0.3 - open * 0.1 + Math.max(0, curl) * 0.16 + daze * 0.08, 0, this.side * -0.05 + Math.sin(ph) * 0.025 * walk + daze * Math.sin(t * 9) * 0.02);
    // The tail breathes out behind him; to flip it curls right under, then lashes out straight.
    for (let i = 1; i <= TAIL; i++) b[`t${i}`].rotation.set(-0.05 * i * 0.6 - curl * 0.42 + Math.sin(t * 1.4 - i * 0.6) * 0.025 + this.up * 0.07, Math.sin(ph * 0.7 - i * 0.5) * 0.06 * walk, 0);
    b.fan.rotation.set(0.2 - curl * 0.35 + wind * 0.05, 0, 0);
    const spread = 0.12 + 0.18 * rage + 0.25 * Math.max(0, -curl) - 0.25 * Math.max(0, curl);
    b.outL.rotation.y = -spread;
    b.outR.rotation.y = spread;
    b.mouth.rotation.set(Math.sin(t * 7) * 0.12 * (1 + rage), 0, Math.sin(t * 5.3) * 0.1);
    this.group.updateWorldMatrix(true, false);
    b.body.updateWorldMatrix(true, true);

    for (const [s, x] of [['L', 1], ['R', -1]]) {
      // Eyes swivel on their stalks; stunned, they roll.
      b[`eye${s}`].rotation.set(0.12 * Math.sin(t * 1.9 + x) + daze * Math.sin(t * 6 + x) * 0.5 - rage * 0.15, daze * Math.cos(t * 6 + x) * 0.6, x * (-0.12 + 0.1 * Math.sin(t * 1.3)));
      for (let i = 0; i < FEELER; i++) {
        const k = i / FEELER, r = b[`w${i}${s}`].rotation;
        r.set(Math.sin(t * 1.6 - i * 0.55 + x) * (0.05 + 0.05 * k) - this.fast * 0.05 - rage * 0.05 + (st === 'flip' ? 0.12 : 0), x * (0.05 + Math.sin(t * 1.1 - i * 0.4 + x * 2) * 0.07) - this.side * 0.05, 0);
      }
      // Claws. At rest they're held low in front of him, easing open and shut.
      const mine = (e.claw ?? 1) === x, hit = mine ? this.up : 0;
      const at = V(x * (0.72 + open * 0.34 - snap * 0.3), 0.72 + Math.sin(t * 1.5 + x) * 0.03 + open * 0.16 - daze * 0.2, 1.62 + Math.sin(ph + x) * 0.05 * walk - open * 0.14 + snap * 0.12);
      let pitch = -0.04 + open * -0.1, turn = x * (open * 0.4 - snap * 0.25), gape = 0.16 + Math.sin(t * 1.9 + x * 1.7) * 0.07 + open * 0.55;
      if (mine && (st === 'raise' || st === 'tired')) {
        // Overhead, then down on the mark: out along the line to it, and dug into the sand after.
        const far = clamp(Math.hypot((e.sx ?? e.x) - e.x, (e.sz ?? e.z) - e.z) / SCALE - 1.05, 1.1, 2.05);
        const down = V(x * 0.42, 0.42, e.fixed ? far : 1.7), high = V(x * 0.5, 1.62, 0.95);
        const k = st === 'tired' ? 0 : lift, ease = st === 'tired' ? 1 : step(tt, 0, 0.25);
        at.lerp(down.lerp(high, k), ease);
        if (st === 'tired') at.y += Math.max(0, Math.sin(t * 16)) * 0.04;
        pitch = lerp(pitch, st === 'tired' ? 0.38 : lerp(0.38, -1.15, k), ease);
        turn = lerp(turn, x * -0.12, ease);
        gape = st === 'tired' ? 0.02 : 0.12 + 0.5 * k;
      } else if (st === 'raise' || st === 'tired') at.add(V(x * 0.1, 0.1 * this.up, -0.12));
      if (snap > 0.4) gape = 0;
      this.rig.reach(`arm${s}`, at, V(x * 0.9, 0.55, 0));
      const q = b[`claw${s}`];
      q.quaternion.multiply(_q.setFromEuler(_e.set(pitch, turn, x * (0.12 + hit * 0.25))));
      b[`thumb${s}`].rotation.y = -x * gape;
      // Legs, each pair half a step out from the next, reaching the way he's going.
      LEGS.forEach((_, i) => {
        const f = rest[`f${i}${s}`], k = ph * 1.3 + (i % 2) * Math.PI + (x > 0 ? 0 : Math.PI), swing = Math.sin(k) * 0.2 * walk;
        const foot = V(f.x + this.side * swing + x * daze * 0.12, Math.max(0, Math.cos(k)) * 0.2 * walk + 0.02 + (st === 'flip' ? 0.25 * Math.max(0, 1 - tt * 2) : 0), f.z + this.fast * swing);
        this.rig.reach(`leg${i}${s}`, foot, V(x * 0.55, 1, 0));
      });
    }
    this.lamps.uHot.value = 1.4 + rage * 2.6 + Math.sin(t * 9) * 0.3 * rage - daze;
  }
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
