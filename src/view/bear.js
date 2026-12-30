import { footfalls } from './footprints.js';
import * as THREE from 'three';
import { Lungs, ROAR, roarShape } from './breath.js';
import { Glances, Spring, blinkAt } from './life.js';
import { ball, both, limb, sculpt } from './sculpt.js';
import { Rig, bezier } from './rig.js';
import { compact, furMaterials, glow, ivory, metal, spikes, wornMetal } from './materials.js';
import { createShades } from './shades.js';
import { createPod } from './missiles.js';
import { createBelt } from './belt.js';
import { createBandolier, createRound, loadPose } from './launcher.js';
import { REACH, bladeQuaternion, swordBody, swordPose, trailFrom, trailQuaternion } from './sword.js';
import { createDiveGear, createSub } from './deep.js';
import { Follow } from './jetpose.js';
import { bevelBox } from './wear.js';

const BONES = [
  { name: 'hips', pos: [0, 1.0, 0] },
  { name: 'spine', parent: 'hips', pos: [0, 1.25, 0] },
  { name: 'chest', parent: 'spine', pos: [0, 1.6, 0.04] },
  { name: 'neck', parent: 'chest', pos: [0, 2.0, 0.14] },
  { name: 'head', parent: 'neck', pos: [0, 2.26, 0.32] },
  { name: 'jaw', parent: 'head', pos: [0, 2.2, 0.46] },
  { name: 'earL', parent: 'head', pos: [0.235, 2.6, 0.27] },
  { name: 'earR', parent: 'head', pos: [-0.235, 2.6, 0.27] },
  { name: 'tail', parent: 'hips', pos: [0, 1.04, -0.5] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `arm${s}`, parent: 'chest', pos: [0.5 * x, 1.86, 0.08] },
      { name: `fore${s}`, parent: `arm${s}`, pos: [0.88 * x, 1.5, 0.16] },
      { name: `hand${s}`, parent: `fore${s}`, pos: [1.2 * x, 1.18, 0.42] },
      { name: `thigh${s}`, parent: 'hips', pos: [0.32 * x, 0.95, 0] },
      { name: `shin${s}`, parent: `thigh${s}`, pos: [0.37 * x, 0.52, 0.1] },
      { name: `foot${s}`, parent: `shin${s}`, pos: [0.38 * x, 0.14, 0.0] },
    ];
  }),
];

const SHADES = [0, 2.535, 0.34];
const BELT = [0, 0.98, -0.09];
const POD = [0.66, 2.46, -0.08];
const WHITE = '#ece8df';
const CREAM = '#e4dccb';
const GUM = '#7a1c28';

const torso = [
  ball('hips', [0, 1.0, -0.06], [0.54, 0.46, 0.5], { color: CREAM }),
  ball('spine', [0, 1.28, 0.03], [0.57, 0.48, 0.54], { color: CREAM }),
  ball('chest', [0, 1.7, 0.05], [0.58, 0.46, 0.47], { color: WHITE }),
  ...both(ball('chest', [0.4, 1.88, 0.04], [0.27, 0.27, 0.28], { color: WHITE })),
  ball('chest', [0, 2.0, -0.12], [0.36, 0.26, 0.3], { color: WHITE }),
];
const body = [
  ...torso,
  limb('neck', [0, 1.96, 0.1], [0, 2.3, 0.3], 0.39, 0.3, { color: WHITE, k: 0.16 }),
  // Head: broad skull, long muzzle, heavy brow.
  ball('head', [0, 2.45, 0.36], [0.32, 0.285, 0.34], { color: WHITE, fur: 0.75 }),
  ...both(ball('head', [0.18, 2.34, 0.4], [0.17, 0.2, 0.2], { color: WHITE, fur: 0.9 })),
  limb('head', [0, 2.42, 0.6], [0, 2.375, 0.92], 0.175, 0.12, { color: WHITE, fur: 0.22, k: 0.1 }),
  ...both(limb('head', [0.085, 2.34, 0.66], [0.06, 2.325, 0.92], 0.085, 0.07, { color: '#e6dfd4', fur: 0.12, k: 0.05 })),
  ...both(limb('head', [0.05, 2.555, 0.7], [0.235, 2.665, 0.56], 0.052, 0.07, { color: WHITE, fur: 0.35, k: 0.035 })),
  ball('head', [0, 2.43, 0.99], [0.1, 0.07, 0.06], { color: '#0b0a0f', fur: 0, k: 0.02, colorSoft: 0.006 }),
  ...both(ball('earL', [0.27, 2.68, 0.27], [0.125, 0.135, 0.06], { color: WHITE, fur: 0.45, k: 0.05, rot: [0, 0.35, -0.5] })),
  ...both(ball('earL', [0.28, 2.685, 0.325], [0.07, 0.08, 0.035], { color: '#8d7f86', fur: 0.15, k: 0.02, rot: [0, 0.35, -0.5] })),
  // Open mouth.
  ball('head', [0, 2.21, 0.6], [0.13, 0.09, 0.17], { color: GUM, fur: 0, k: 0.03 }),
  limb('jaw', [0, 2.12, 0.5], [0, 2.0, 0.8], 0.125, 0.08, { color: WHITE, fur: 0.16, k: 0.05 }),
  limb('jaw', [0, 2.175, 0.56], [0, 2.065, 0.8], 0.08, 0.062, { color: GUM, fur: 0, k: 0.015 }),
  // Arms.
  ...both(limb('armL', [0.5, 1.86, 0.08], [0.88, 1.5, 0.16], 0.26, 0.215, { color: WHITE, k: 0.12 })),
  ...both(limb('foreL', [0.88, 1.5, 0.16], [1.18, 1.2, 0.4], 0.225, 0.17, { color: WHITE, k: 0.1 })),
  ...both(ball('handL', [1.25, 1.12, 0.48], [0.175, 0.15, 0.2], { color: WHITE, fur: 0.5, k: 0.08 })),
  ...[-0.11, -0.04, 0.035, 0.105].flatMap((o) =>
    both(ball('handL', [1.3 + o * 0.75, 1.07 + Math.abs(o) * 0.1, 0.64 - Math.abs(o) * 0.3 + o * -0.3], [0.056, 0.055, 0.09], { color: WHITE, fur: 0.3, k: 0.03 }))),
  // Legs.
  ...both(limb('thighL', [0.3, 0.94, -0.02], [0.37, 0.52, 0.1], 0.35, 0.235, { color: CREAM, k: 0.12 })),
  ...both(limb('shinL', [0.37, 0.52, 0.1], [0.38, 0.18, 0.0], 0.23, 0.175, { color: CREAM, k: 0.1 })),
  ...both(ball('footL', [0.39, 0.1, 0.12], [0.185, 0.115, 0.3], { color: CREAM, fur: 0.45, k: 0.08 })),
  ...[-0.12, -0.042, 0.038, 0.115].flatMap((o) =>
    both(ball('footL', [0.39 + o, 0.085, 0.38 - Math.abs(o) * 0.35], [0.055, 0.06, 0.085], { color: CREAM, fur: 0.25, k: 0.03 }))),
  ball('tail', [0, 1.0, -0.6], [0.115, 0.12, 0.17], { color: CREAM, k: 0.1 }),
];

// Armour regions, shared by the plate sculpt and the fur mask.
const slab = (x, y, z, c, n, w) => Math.abs((x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) - w;
function armourRegion(x, y, z) {
  const ax = Math.abs(x);
  const belt = slab(x, y, z, [0, 1.2, 0], [0, 0.985, 0.17], 0.1);
  const strap = Math.max(Math.abs(ax - 0.36 + Math.max(0, 1.75 - y) * 0.35) - 0.1, 1.3 - y);
  const plate = Math.max(ax * 0.8 + Math.abs(y - 1.62) * 0.75 - 0.36, Math.abs(y - 1.62) - 0.3, 0.1 - z);
  const ribs = Math.max(slab(x, y, z, [0, 1.48, 0], [0, 1, 0], 0.065), ax - 0.6);
  const back = Math.max(Math.hypot(ax, (y - 1.72) * 0.8) - 0.36, z + 0.1);
  return Math.max(Math.min(belt, strap, plate, back, ribs), y - 2.3);
}

const DARK = new THREE.Color('#17131a');
let cache;
function geometry() {
  if (cache) return cache;
  const mask = new THREE.Vector3();
  const geo = (armoured) =>
    sculpt(body, BONES, {
      cell: 0.032, blend: 0.14, soft: 0.06,
      paint: (p, out) => {
        mask.copy(p);
        // Where the armour sits, the fur is flat; but not on his jowls, which hang in front of the straps.
        if (armoured && Math.abs(p.x) < 0.66 && p.y > 1.0 && p.y < 2.3 && !(p.y > 2.0 && p.z > 0.2)) {
          const r = armourRegion(p.x, p.y, p.z);
          if (r < 0.05) out.fur *= Math.max(0.12, r / 0.05);
        }
        // Bare skin around the eyes, dark lips.
        const eye = Math.hypot(Math.abs(p.x) - 0.135, p.y - 2.545, p.z - 0.66);
        if (eye < 0.1) {
          out.fur *= THREE.MathUtils.smoothstep(eye, 0.05, 0.1);
          out.color.lerp(DARK, 1 - THREE.MathUtils.smoothstep(eye, 0.045, 0.075));
        }
        if (p.y < 1.07 && Math.abs(p.x) > 1.1 && p.y > 0.8) out.fur *= 0.2;
        if (p.y < 0.05) out.fur *= 0.2;
        // Shaggier ruff, belly and haunches.
        if (p.y > 1.85 && p.y < 2.3 && p.z < 0.45) out.fur *= 1.35;
        if (p.y < 1.1 && p.y > 0.5) out.fur *= 1.2;
        const lip = p.z > 0.55 && p.y > 2.0 && p.y < 2.3 && Math.abs(p.x) < 0.17 && out.fur < 0.14;
        if (lip) out.color.lerp(DARK, 0.5);
        // Dirtier, warmer fur low down, as in the key art.
        if (p.y < 0.5) out.color.multiplyScalar(0.86 + p.y * 0.28);
      },
    });
  const groove = (v, size) => Math.abs(((((v / size) % 1) + 1) % 1) - 0.5) * size;
  const plates = sculpt(torso, BONES, {
    cell: 0.026, blend: 0.14, soft: 0.06,
    post: (d, x, y, z) => {
      const region = armourRegion(x, y, z);
      // Panel seams cut into the plates.
      const seam = Math.min(groove(x + 0.065, 0.26), groove(y + 0.05, 0.3));
      const thick = 0.095 - Math.max(0, 0.022 - seam) * 1.4 - Math.max(0, 0.03 + region) * 0.5;
      return Math.max(d - thick, region, -(d - 0.0));
    },
  });
  plates.deleteAttribute('color');
  cache = { armoured: geo(true), plain: null, plainMake: () => geo(false), plates };
  return cache;
}

function cannon(color) {
  const g = new THREE.Group();
  const dark = metal('#454c5c', 0.38);
  const darker = metal('#20242e', 0.5);
  const light = glow(color, 2.2);
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const H = Math.PI / 2;
  add(bevelBox(0.22, 0.17, 0.36, 2, 2, 2), dark, 0, 0, 0);
  add(bevelBox(0.15, 0.07, 0.3), darker, 0, 0.11, -0.02);
  add(new THREE.CylinderGeometry(0.095, 0.11, 0.2, 18), darker, 0, 0, 0.25, H);
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 18), dark, 0, 0, 0.2, H);
  add(new THREE.CylinderGeometry(0.088, 0.088, 0.14, 18), dark, 0, 0, 0.4, H);
  add(new THREE.TorusGeometry(0.086, 0.02, 10, 24), light, 0, 0, 0.47);
  add(new THREE.CylinderGeometry(0.067, 0.067, 0.02, 18), glow(color, 1.4), 0, 0, 0.46, H);
  for (const x of [-0.113, 0.113]) {
    add(bevelBox(0.012, 0.028, 0.2), light, x, 0.03, 0);
    add(bevelBox(0.03, 0.12, 0.2), darker, x * 1.1, -0.05, -0.04);
  }
  add(bevelBox(0.06, 0.012, 0.16), light, 0, 0.148, -0.02);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 0.5);
  g.add(muzzle);
  g.muzzle = muzzle;
  muzzle.userData.keep = true;
  compact(g);
  g.userData.keep = true;
  return g;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { damp, lerp, smoothstep: step, clamp } = THREE.MathUtils;

/** Seconds for the whole claw attack. The paws meet their target at CLAW.windup (0.13). */
const CLAW_TIME = 0.56;
/** The belt: his paw reaches the button at BELT.windup (0.2), then he throws himself wide open. */
const PRESS_TIME = 0.95;
// Left paw's path: up and wide, over the top, then down and across. Mirrored for the right.
const RAKE = [V(1.25, 2.95, 0.05), V(1.25, 2.7, 1.5), V(0.25, 1.35, 2.0), V(-0.42, 0.62, 1.0)];

export class BearView {
  constructor({ armour = true, shells = 18, length = 0.15 } = {}) {
    const geo = geometry();
    const rig = (this.rig = new Rig(BONES));
    this.group = rig.group;
    const fur = furMaterials({ shells, length, density: 1.3, rim: '#a8dcff', rimPower: 0.42, root: 0.5, droop: 0.6 });
    this.uniforms = fur.uniforms;
    const g = armour ? geo.armoured : (geo.plain ??= geo.plainMake());
    this.shells = fur.layers.map((m, i) => rig.skin(g, m, { cast: i === 0, order: i, warm: i === 0 }));
    for (const s of ['L', 'R']) {
      rig.defineLimb(`arm${s}`, `arm${s}`, `fore${s}`, `hand${s}`);
      rig.defineLimb(`leg${s}`, `thigh${s}`, `shin${s}`, `foot${s}`);
    }
    this.addDetails();
    if (armour) this.addArmour(geo.plates);
    rig.compact();
    this.phase = 0;
    if (armour) {
      this.shades = createShades();
      this.shades.visible = false;
      rig.attach('head', this.shades, SHADES);
      // Missile pods, one on each shoulder. They rise from behind his back when drawn.
      this.pods = [1, -1].map((x) => {
        const pod = createPod();
        pod.visible = false;
        pod.userData.x = x;
        return rig.attach('chest', pod, [POD[0] * x, POD[1], POD[2]]);
      });
      this.podUp = 0;
      this.belt = createBelt();
      this.belt.visible = false;
      rig.attach('hips', this.belt, BELT);
      // His spare grenades, on a belt over the shoulder, and the one in his paw while he loads it.
      this.skin = [g, geo.plates].map((o) => new THREE.Mesh(o, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
      this.round = createRound();
      this.round.visible = false;
      this.group.add(this.round);
      const gear = (this.gear = createDiveGear());
      this.fitMask(gear.mask);
      rig.attach('chest', gear.tanks, [0, 1.8, -0.84]);
      gear.fins.forEach((f, i) => rig.attach(i ? 'footR' : 'footL', f, [i ? -0.39 : 0.39, 0.08, 0.06]));
      this.sub = createSub();
      this.sub.visible = false;
      this.sub.scale.setScalar(1.65);
      this.group.add(this.sub);
      this.dive(false);
    }
    this.s = { gallop: 0, fireR: 0, fireL: 0, claw: 0, roar: 0, hurt: 0, press: 0, toss: 0, air: 0, swim: 0, speed: 0, mouth: 0.5, vx: 0, vz: 0, cruise: 0, turn: 0, hold: 0, ride: 0, front: -1, grab: 0, kick: 0 };
    this.guns = {};
    this.holder = new THREE.Group();
    this.group.add(this.holder);
    // What keeps him alive between moves: lungs, weight that settles late, eyes that wander.
    this.lungs = new Lungs(Math.random());
    this.sink2 = new Spring(210, 15);
    this.lean = new Spring(95, 11);
    this.tip = new Spring(95, 11);
    this.ears = new Spring(260, 13);
    this.glances = new Glances(Math.random() * 100);
    this.turnRate = 0;
    this.airT = 0;
    this.stroke = 0;
    /** Height to add to the group so that the waterline crosses him in the right place. */
    this.sink = 0;
    /** 'L' or 'R' on the frame that paw enters the water. */
    this.paddle = null;
    this.lead = 1;
  }

  /** Close-ups get every fur layer; the gameplay camera can't tell half of them apart. */
  setCloseUp(on) {
    this.shells.forEach((m, i) => (m.visible = on || i % 2 === 0));
  }

  addDetails() {
    const { rig } = this;
    const ivo = ivory();
    const eyeM = new THREE.MeshPhysicalMaterial({ color: '#2a1208', roughness: 0.1, clearcoat: 1 });
    const lid = new THREE.MeshStandardMaterial({ color: '#1b1518', roughness: 0.8 }), skin = new THREE.MeshStandardMaterial({ color: '#3a3238', roughness: 0.75 });
    this.lids = [];
    for (const x of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 12), lid);
      rim.scale.set(1.15, 0.8, 0.7);
      rim.rotation.z = x * 0.25;
      rig.attach('head', rim, [0.128 * x, 2.517, 0.672]);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), eyeM);
      rig.attach('head', eye, [0.13 * x, 2.517, 0.7]);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), glow('#e8f6ff', 1.6));
      rig.attach('head', glint, [0.13 * x + 0.01, 2.526, 0.735]);
      // An eyelid: half a shell, tucked up under the brow until he blinks.
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), skin);
      cap.userData.keep = true;
      cap.visible = false;
      this.lids.push(rig.attach('head', cap, [0.13 * x, 2.517, 0.698]));
    }
    const noseM = new THREE.MeshPhysicalMaterial({ color: '#08070a', roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 0.6 });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), noseM);
    nose.scale.set(0.108, 0.078, 0.07);
    nose.rotation.x = -0.25;
    rig.attach('head', nose, [0, 2.435, 1.01]);
    const hole = new THREE.MeshBasicMaterial({ color: '#000' });
    for (const x of [-1, 1]) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), hole);
      n.scale.set(0.028, 0.02, 0.02);
      n.rotation.z = 0.5 * x;
      rig.attach('head', n, [0.05 * x, 2.418, 1.067]);
    }
    const padM = new THREE.MeshStandardMaterial({ color: '#2b262d', roughness: 0.7 });
    const pad = (bone, p, s) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), padM);
      m.scale.set(...s);
      rig.attach(bone, m, p);
    };
    const upper = [], lower = [];
    for (const x of [-1, 1]) {
      upper.push({ p: [0.078 * x, 2.275, 0.9], dir: [0.05 * x, -1, 0.1], len: 0.15, r: 0.026, curve: 0.02 });
      for (let i = 0; i < 4; i++) upper.push({ p: [(0.095 + i * 0.008) * x, 2.275, 0.84 - i * 0.055], dir: [0, -1, 0], len: 0.05, r: 0.018 });
      lower.push({ p: [0.06 * x, 2.1, 0.84], dir: [0.1 * x, 1, 0.2], len: 0.12, r: 0.022, curve: 0.015 });
      for (let i = 0; i < 4; i++) lower.push({ p: [(0.072 + i * 0.008) * x, 2.125 + i * 0.02, 0.78 - i * 0.055], dir: [0, 1, 0.2], len: 0.045, r: 0.016 });
    }
    for (let i = -1.5; i <= 1.5; i++) {
      upper.push({ p: [i * 0.03, 2.27, 0.955], dir: [0, -1, 0], len: 0.042, r: 0.013 });
      lower.push({ p: [i * 0.026, 2.095, 0.865], dir: [0, 1, 0.1], len: 0.036, r: 0.012 });
    }
    this.teeth = [spikes(upper, ivo), spikes(lower, ivo)];
    for (const f of this.teeth) f.userData.keep = true;
    rig.attach('head', this.teeth[0], [0, 0, 0]);
    rig.attach('jaw', this.teeth[1], [0, 0, 0]);
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshStandardMaterial({ color: '#b04a5c', roughness: 0.35 }));
    tongue.scale.set(0.05, 0.02, 0.15);
    tongue.rotation.x = 0.35;
    rig.attach('jaw', tongue, [0, 2.15, 0.7]);

    const clawM = new THREE.MeshStandardMaterial({ color: '#191820', roughness: 0.3 });
    const toes = [-0.11, -0.04, 0.035, 0.105];
    const feet = [-0.12, -0.042, 0.038, 0.115];
    for (const x of [-1, 1]) {
      const s = x > 0 ? 'L' : 'R';
      pad(`hand${s}`, [1.265 * x, 0.965, 0.46], [0.125, 0.035, 0.085]);
      for (const o of toes) pad(`hand${s}`, [(1.3 + o * 0.85) * x, 1.0 + Math.abs(o) * 0.1, 0.64 - Math.abs(o) * 0.3 - o * 0.3], [0.04, 0.035, 0.05]);
      pad(`foot${s}`, [0.39 * x, -0.005, 0.14], [0.135, 0.035, 0.14]);
      for (const o of feet) pad(`foot${s}`, [(0.39 + o) * x, 0.022, 0.39 - Math.abs(o) * 0.35], [0.042, 0.032, 0.05]);
      rig.attach(`hand${s}`, spikes(toes.map((o) => ({
        p: [(1.3 + o * 0.8) * x, 1.08, 0.7 - Math.abs(o) * 0.35 - o * 0.3], dir: [o * 1.2 * x, -0.15, 1], len: 0.15, r: 0.026, curve: 0.05,
      })), clawM), [0, 0, 0]);
      rig.attach(`foot${s}`, spikes(feet.map((o) => ({
        p: [(0.39 + o) * x, 0.085, 0.43 - Math.abs(o) * 0.35], dir: [o * x, -0.2, 1], len: 0.12, r: 0.024, curve: 0.03,
      })), clawM), [0, 0, 0]);
    }
  }

  addArmour(plates) {
    const { rig } = this;
    rig.skin(plates, wornMetal());
    const cyan = glow('#4fdcff', 2.2);
    const strip = (bone, w, h, pos, rot) => {
      const mesh = new THREE.Mesh(bevelBox(w, h, 0.02), cyan);
      mesh.rotation.set(...rot);
      rig.attach(bone, mesh, pos);
    };
    strip('chest', 0.16, 0.03, [0, 1.6, 0.615], [0, 0, 0]);
    strip('chest', 0.1, 0.025, [0.2, 1.75, 0.565], [-0.2, 0.35, 0.9]);
    strip('chest', 0.1, 0.025, [-0.2, 1.75, 0.565], [-0.2, -0.35, -0.9]);
    // Power pack: what you look at for the whole game, so it earns some detail.
    const pack = new THREE.Group();
    const dark = metal('#343b49', 0.42);
    const deep = metal('#1b1f29', 0.5);
    const box = (w, h, d, mat, x, y, z) => {
      const b = new THREE.Mesh(bevelBox(w, h, d), mat);
      b.position.set(x, y, z);
      b.castShadow = true;
      pack.add(b);
      return b;
    };
    box(0.46, 0.42, 0.14, dark, 0, 0, 0);
    box(0.3, 0.3, 0.06, deep, 0, 0, -0.09);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 24), glow('#4fdcff', 2.4));
    core.rotation.x = Math.PI / 2;
    core.position.z = -0.115;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.026, 10, 28), dark);
    ring.position.z = -0.12;
    core.userData.keep = true;
    pack.add(core, ring);
    for (const x of [-1, 1]) {
      box(0.1, 0.5, 0.17, deep, 0.28 * x, 0.02, 0);
      box(0.03, 0.3, 0.02, x > 0 ? glow('#ff5fe0', 2) : cyan, 0.28 * x, 0.04, -0.092);
    }
    pack.rotation.x = 0.12;
    rig.attach('chest', pack, [0, 1.74, -0.53]);
    /** What the jet suit goes on instead of. */
    this.packs = [pack];
    compact(pack);
    pack.userData.keep = true;
    this.core = core;

    this.cannonR = cannon('#4fdcff');
    this.cannonL = cannon('#ff5fe0');
    // Mounts sit on the outside-top of each forearm.
    for (const [s, x, c] of [['R', -1, this.cannonR], ['L', 1, this.cannonL]]) {
      rig.attach(`fore${s}`, c, [1.1 * x, 1.52, 0.36]);
      // Orientation for when the arm is busy: barrel along the forearm, base towards it.
      const along = rig.rest[`hand${s}`].clone().sub(rig.rest[`fore${s}`]).normalize();
      const out = c.position.clone().addScaledVector(along, -c.position.dot(along)).normalize();
      c.userData.along = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(out.clone().cross(along), out, along));
      const cuff = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.232, 0.232, 0.13, 28, 1, true).rotateX(Math.PI / 2), deep);
      base.material.side = THREE.DoubleSide;
      cuff.add(base);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const seg = new THREE.Mesh(bevelBox(0.045, 0.104, 0.17), dark);
        seg.position.set(Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0);
        seg.rotation.z = a;
        seg.castShadow = true;
        cuff.add(seg);
      }
      cuff.quaternion.setFromUnitVectors(V(0, 0, 1), rig.rest[`hand${s}`].clone().sub(rig.rest[`fore${s}`]).normalize());
      rig.attach(`fore${s}`, compact(cuff), [1.04 * x, 1.34, 0.29]);
      cuff.userData.keep = true;
      this.packs.push(cuff);
    }
    this.muzzleLight = { R: 0, L: 0 };
  }

  fitMask(mask) {
    this.rig.attach('head', mask, [SHADES[0], SHADES[1] - 0.01, SHADES[2] + 0.02]);
    mask.scale.setScalar(1.06);
  }

  /** Put on the mask, tanks and flippers, or take them off. */
  dive(on) {
    this.diving = on;
    for (const o of [this.gear.mask, this.gear.tanks, ...this.gear.fins]) o.visible = on;
  }

  /** Infrared shades: over his eyes when `on`, pushed up on his forehead when not. */
  wear(owned, on, dt) {
    const g = this.shades;
    // The mask leaves no room for them, so its glass turns red instead.
    g.visible = owned && !this.diving && !this.helmeted; // the flying helmet has its own goggles
    const { glass } = this.gear.mask.userData;
    glass.color.set(on ? '#ff3a24' : '#7fe8ff');
    glass.emissive.set(on ? '#ff1c0c' : '#1aa0c8');
    this.worn = damp(this.worn ?? 0, on ? 1 : 0, 14, dt);
    g.rotation.x = -0.5 * (1 - this.worn);
    g.userData.lens.emissiveIntensity = 0.12 + this.worn * 0.4;
  }

  addGun(name, gun) {
    gun.visible = false;
    this.guns[name] = gun;
    this.holder.add(gun);
  }
  /** Put a two-handed gun in his paws, or null to go back to the arm cannons. */
  wield(name) {
    this.gun = this.guns[name] ?? null;
    this.armed = name === 'missile';
    // With his paws on the sub's handles, it does the shooting.
    for (const g of Object.values(this.guns)) g.visible = g === this.gun && !this.towed;
    for (const s of ['L', 'R']) this[`cannon${s}`].visible = !this.gun && !this.towed;
    if (this.towed) this.gun = null;
  }
  /** The belt of grenades goes on with the launcher, and is only made when he first has one. */
  bandolier(on) {
    if (on && !this.rounds) this.rounds = this.rig.attach('chest', createBandolier(this.skin), [0, 0, 0]);
    if (this.rounds) this.rounds.visible = on;
  }
  /** Reloading the grenade launcher: `k` runs 0 to 1. The holder swings the gun; the left paw follows `loadPaw`. */
  poseLoad(k) {
    const q = (this.loading = loadPose(k)), h = this.holder, u = this.gun.userData;
    u.spin.rotation.x = q.open * 0.95;
    u.shell.visible = q.full;
    // Broken open he tips it up to see into it; then it swings right round his paw, out clear of his side.
    h.position.x -= q.out * 0.62;
    h.position.y += q.out * 0.22 + q.open * (1 - q.out) * 0.12;
    h.position.z += q.out * 0.28;
    h.rotation.x += -q.open * (1 - q.out) * 0.3 + q.flip * Math.PI * 2;
    h.rotation.y -= q.out * 0.12;
    h.updateMatrix();
  }
  /** The light sword, and the arc of light it leaves. */
  addSword(sword, trail) {
    Object.assign(this, { one: 0, freePaw: V(0, 0, 0), wasAt: V(0, 0, 0), lastAt: V(0, 0, 0), wasTurned: new THREE.Quaternion(), lastTurned: new THREE.Quaternion() });
    this.addGun('sword', sword);
    this.trail = trail;
    this.group.add(trail.mesh);
  }
  /**
   * On guard, the blade up and forward; in a swing it follows the move's own plane (see `swordPose`),
   * so its tip draws a fan that the trail fills in.
   */
  poseSword(o, dt, breathe, sw) {
    // Each move picks up from where the last one left the blade, rather than jumping to its own start.
    if ((o.swing ?? 0) > 0 && (o.swing < (this.swung ?? 0) || !this.swung)) {
      this.wasAt.copy(this.lastAt);
      this.wasTurned.copy(this.lastTurned);
      this.joinT = this.swung ? 1 : 0;
    }
    this.swung = o.swing ?? 0;
    this.joinT = Math.max(0, (this.joinT ?? 0) - dt / 0.07);
    const h = this.holder, k = o.swing ?? 0, d = o.swingDir ?? 1;
    this.cut = damp(this.cut ?? 0, k > 0 ? 1 : 0, k > 0 ? 30 : 8, dt);
    const c = this.cut, pose = swordPose(o.move, k, d);
    h.position.set(lerp(-0.3, o.move === 'chop' || o.move === 'leap' ? -0.15 : 0, c), lerp(1.3 + breathe * 0.012, 1.32 + pose.lift, c) + sw * 0.35, lerp(0.52, 0.42 + pose.reach, c));
    h.quaternion.copy(GUARD).slerp(bladeQuaternion(pose, _g), c);
    // One-handed: the sword goes where his right arm holds it, out from the shoulder, and the left lets go.
    const one = (this.one = (pose.one ?? 0) * c);
    if (one) {
      h.position.lerp(this.fromShoulder('R', pose.arm, _a), one);
      this.fromShoulder('L', pose.free, this.freePaw);
    }
    if (this.joinT > 0) {
      const j = this.joinT * this.joinT * (3 - 2 * this.joinT);
      h.position.lerp(this.wasAt, j);
      h.quaternion.slerp(this.wasTurned, j);
    }
    this.lastAt.copy(h.position);
    this.lastTurned.copy(h.quaternion);
    h.updateMatrix();
    const t = this.trail;
    if (!t) return;
    t.mesh.position.copy(h.position);
    trailQuaternion(pose, t.mesh.quaternion);
    // With his whole arm in it the blade sweeps round his shoulder, not his paw: a bigger arc.
    const arm = pose.wide ? one * this.armLength : 0;
    t.mesh.scale.setScalar(1 + arm / REACH);
    if (arm) t.mesh.position.addScaledVector(_a.set(0, 0, 1).applyQuaternion(bladeQuaternion(pose, _g)), -arm);
    t.uniforms.uFrom.value = trailFrom(pose);
    t.uniforms.uA.value = 0;
    t.uniforms.uAlpha.value = k > 0 && pose.trail !== false ? c * (1 - step(k, 0.7, 1)) : damp(t.uniforms.uAlpha.value, 0, 14, dt);
  }
  /** A point `v` arm's lengths from a shoulder, wherever the body has carried it, in the bear's own space. */
  fromShoulder(side, v, out) {
    this.rig.ik[`arm${side}`].upper.getWorldPosition(out);
    this.group.worldToLocal(out);
    const l = this.armLength;
    return out.set(out.x + v[0] * l, out.y + v[1] * l, out.z + v[2] * l);
  }
  get armLength() {
    return this.rig.ik.armR.la + this.rig.ik.armR.lb;
  }
  /** Hold on to the mini sub, or let it go. */
  tow(on) {
    this.towed = on;
    this.sub.visible = on;
  }
  muzzle(side, out) {
    if (this.towed) return this.sub.localToWorld(out.copy(this.sub.userData.muzzle));
    if (this.gun) return this.holder.localToWorld(out.copy(this.gun.userData.muzzle));
    return this[`cannon${side}`].muzzle.getWorldPosition(out);
  }

  /** Raise the pods, level them with the ground however he leans, and show which missiles are left. */
  updatePods(dt, pitch) {
    this.podUp = damp(this.podUp, this.armed ? 1 : 0, 11, dt);
    for (const pod of this.pods) {
      const { x, loaded } = pod.userData;
      pod.visible = this.podUp > 0.04;
      if (!pod.visible) continue;
      const k = this.podUp;
      pod.position.set(POD[0] * x, POD[1] - (1 - k) * 0.75, POD[2] - (1 - k) * 0.4).sub(this.rig.rest.chest);
      pod.scale.setScalar(0.4 + 0.6 * k);
      pod.parent.updateWorldMatrix(true, false);
      _q.setFromRotationMatrix(_m.extractRotation(pod.parent.matrixWorld)).invert();
      _g.setFromRotationMatrix(_m.extractRotation(this.group.matrixWorld));
      pod.quaternion.copy(_q.multiply(_g).multiply(_h.setFromEuler(_e.set(-0.2 - pitch + (1 - k) * 1.2, 0, 0))));
      // The left pod holds the first and third.
      loaded.forEach((m, i) => (m.visible = (this.ammo ?? 4) < 4 ? 4 - (this.ammo ?? 4) <= i * 2 + (x > 0 ? 0 : 1) : true));
    }
  }

  trigger(name) {
    this.s[name] = 1;
    if (name === 'claw' || name === 'toss') this.lead *= -1;
    // A blow goes right through him.
    if (name === 'hurt') {
      this.sink2.v -= 2.2;
      this.tip.v -= 4;
      this.lean.v += this.lead * 2.6;
      this.ears.v += 6;
    }
  }

  /** Seconds into a roar, or -1. */
  get roarTime() {
    return this.s.roar > 0 ? (1 - this.s.roar) * ROAR.time : -1;
  }
  /** Where his breath comes out, and which way. */
  mouth(out, dir) {
    const head = this.rig.bones.head;
    head.localToWorld(out.set(0, -0.07, 0.72));
    if (dir) dir.set(0, -0.07 + this.s.mouth * 0.05, 1).transformDirection(head.matrixWorld);
    return out;
  }

  /** Seconds into the claw attack, or -1. */
  get clawTime() {
    return this.s.claw > 0 ? (1 - this.s.claw) * CLAW_TIME : -1;
  }

  /** Weight and wind: how his body lags behind what he does. */
  settle(dt, o, speed, run) {
    const s = this.s;
    // Landing: the longer he was up, the deeper he sinks.
    if (o.air) {
      if (!this.airT) this.sink2.v += 1.3;
      this.airT += dt;
    } else if (this.airT) {
      if (this.airT > 0.12 && !o.swim) {
        const hard = Math.min(1, this.airT * 1.3);
        this.sink2.v -= 1.6 + hard * 3.6;
        this.ears.v += 4 * hard;
      }
      this.airT = 0;
    }
    if (o.dash && !this.dashed) this.sink2.v -= 1.5;
    this.dashed = !!o.dash;
    // Pushing off and pulling up tip him back and forward.
    const ax = clamp((o.vx - (this.oldX ?? 0)) / Math.max(dt, 1e-3), -40, 40), az = clamp((o.vz - (this.oldZ ?? 0)) / Math.max(dt, 1e-3), -40, 40);
    this.oldX = o.vx;
    this.oldZ = o.vz;
    s.ax = damp(s.ax ?? 0, ax, 9, dt);
    s.az = damp(s.az ?? 0, az, 9, dt);
    const yaw = this.group.rotation.y;
    let d = yaw - (this.oldYaw ?? yaw);
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    this.oldYaw = yaw;
    const cut = (o.swing ?? 0) > 0 || Math.abs(d) > 0.8;
    this.turnRate = damp(this.turnRate, cut ? 0 : clamp(d / Math.max(dt, 1e-3), -7, 7), 9, dt);
    const steady = (1 - s.swim) * (1 - s.ride);
    this.sink2.step(dt, 0);
    this.lean.step(dt, (clamp(-s.ax * 0.007, -0.16, 0.16) - clamp(this.turnRate * 0.035, -0.17, 0.17) * run) * steady);
    this.tip.step(dt, clamp(s.az * 0.008, -0.16, 0.18) * steady);
    // The air he runs through lays his fur back.
    const u = this.uniforms, wind = o.hug ? 0 : 1;
    u.uPush.value.set(damp(u.uPush.value.x, clamp(-o.vx * 0.05, -0.6, 0.6) * wind, 6, dt), damp(u.uPush.value.y, clamp(-this.sink2.v * 0.12, -0.3, 0.5), 9, dt), damp(u.uPush.value.z, clamp(-(o.vz + (o.ride ? 11 : 0)) * 0.05, -0.75, 0.5) * wind, 6, dt));
    u.uRuffle.value = damp(u.uRuffle.value, s.roar > 0.35 ? 0.5 : o.ride ? 0.12 : 0.02 + Math.min(0.1, speed * 0.008), 10, dt);
  }
  /** The small things: ears, eyelids and tail. */
  twitch(dt, t, { blast, shook, look, run, ph, happy, hero }) {
    const b = this.rig.bones, s = this.s;
    // Ears flat for a fight, pricked when he listens, and bouncing late behind the rest of him.
    const flat = Math.max(blast, s.hurt, s.gallop * 0.7, s.claw > 0 ? 0.7 : 0);
    this.ears.step(dt, flat + Math.sin(ph * 2) * 0.16 * run);
    for (const [side, x] of [['L', 1], ['R', -1]]) {
      const flick = look.flick * (look.side === x ? 1 : 0.15);
      b[`ear${side}`].rotation.set(-this.ears.x * 0.75 + look.yaw * x * 0.25, x * (flick * 0.5 - this.ears.x * 0.35), x * (-flick * 0.35 + shook * Math.sin(t * 30) * 0.3 - this.ears.x * 0.25));
    }
    const wag = happy ? Math.sin(t * 15) * 0.75 : Math.sin(ph) * 0.35 * run + look.flick * Math.sin(t * 22) * 0.4;
    b.tail.rotation.set(happy ? 0.35 : -s.hurt * 0.4 + blast * 0.35, wag, 0);
    const shut = Math.max(blinkAt(this.glances.t), s.hurt > 0.3 ? 1 : 0, blast * 0.55, shook * 0.9);
    for (const l of this.lids) {
      l.visible = shut > 0.05 && !hero;
      l.rotation.x = lerp(-0.9, 1.15, shut);
    }
  }

  /**
   * @param o.vx,o.vz velocity in bear space, o.fire beam on, o.air, o.swim, o.dash
   * @param o.hug the reunion: `open`, `wrap`, `sit` and `lift` for him, `hold` and `turn` (which cheek) for a cub
   * @param o.aimPitch up/down aim, o.pose 'hero' for the title shot
   * @param o.jets in the jet suit: `{ pose, weight, fire, blast, aim, aimL }`, see `jetPose`; laid over the rest by `weight`
   */
  update(dt, o) {
    const j = o.jets;
    if (!j) {
      this.limbs = null;
      return this.move(dt, o);
    }
    if (j.weight >= 0.999) return this.fly(dt, o);
    // Between flying and standing: both, and every joint part of the way.
    const { bones } = this.rig, hips = bones.hips.position;
    this.move(dt, { ...o, jets: null });
    const was = Object.values(bones).map((b) => [b, b.quaternion.clone()]), at = hips.clone();
    this.fly(0, { ...o, still: dt });
    for (const [b, q] of was) b.quaternion.copy(q.slerp(b.quaternion, j.weight));
    hips.copy(at.lerp(hips, j.weight));
  }

  /** In the air on four jets. The limbs hang on springs, so they swing past where they're sent and settle. */
  fly(dt, o) {
    const { bones: b, rest } = this.rig, s = this.s, { pose: q, fire, blast, aim, aimL } = o.jets, t = o.time;
    for (const k of ['claw', 'roar', 'hurt', 'fireL', 'press', 'toss']) s[k] = Math.max(0, s[k] - dt / { claw: CLAW_TIME, roar: ROAR.time, hurt: 0.35, fireL: 0.5, press: PRESS_TIME, toss: 0.34 }[k]);
    s.fireR = damp(s.fireR, o.fire ? 1 : 0, 18, dt);
    s.kick = Math.max(0, s.kick - dt * 14);
    this.lungs.update(dt, 0.5);
    this.steps = [];
    this.paddle = null;
    this.sink = 0;
    const fill = this.lungs.fill, { inhale, blast: roar, shake } = roarShape(this.roarTime), pt = s.press > 0 ? (1 - s.press) * PRESS_TIME : 9;
    const burst = Math.max(roar, step(pt, 0.23, 0.34) * (1 - step(pt, 0.6, PRESS_TIME)));
    this.pressed = step(pt, 0, 0.13) * (1 - step(pt, 0.22, 0.32));
    const [curl, lean, twist] = q.bend, buzz = Math.sin(t * 61) * 0.006 * (o.jets.burn ?? 0);

    b.hips.position.set(0, rest.hips.y - q.sink, 0);
    b.hips.rotation.set(curl * 0.4, -lean * 0.3 + q.twist * 0.2, twist * 0.5);
    b.spine.rotation.set(curl * 0.4 - s.hurt * 0.25, -lean * 0.4 + q.twist * 0.4, twist * 0.5 + buzz);
    b.chest.rotation.set(curl * 0.5 - inhale * 0.2 + roar * 0.08, -lean * 0.3 + q.twist * 0.4, twist * 0.4 - buzz);
    const ribs = 1 + fill * 0.012 + inhale * 0.05;
    b.chest.scale.setScalar(ribs);
    for (const k of ['neck', 'armL', 'armR']) b[k].scale.setScalar(1 / ribs);
    // His eyes stay on where he's going, however he lies and however far he tips.
    const lift = clamp(q.lift + curl, -0.5, 1.3), look = this.glances.update(dt, 0), turn = this.eyes ??= new Spring(120, 14);
    turn.step(dt, lean);
    b.neck.rotation.set(-lift * 0.52 - inhale * 0.1 + roar * 0.12, -turn.x * 0.9 - q.twist * 0.5, 0);
    b.head.rotation.set(-lift * 0.5 + inhale * 0.25 - roar * 0.15 + Math.sin(t * 1.7) * 0.02, -turn.x * 0.9 - q.twist * 0.5 + roar * Math.sin(t * 46) * 0.045 + shake * Math.sin(this.roarTime * 25) * 0.2, -q.level);
    this.twitch(dt, t, { blast: Math.max(roar, 0.6 * (1 - o.jets.hover)), shook: 0, look, run: 0, ph: t * 9, happy: false, hero: false });
    b.tail.rotation.set(-0.3 + Math.sin(t * 19) * 0.12, lean * 0.8 + Math.sin(t * 13) * 0.1, 0);
    s.mouth = damp(s.mouth, Math.max(roar, s.hurt, o.jets.shout ?? 0, 0.2 * (1 - (o.jets.calm ?? 0)) + fill * 0.08 - inhale * 0.2), 14, dt);
    b.jaw.rotation.x = (1 - s.mouth) * -0.36 + roar * 0.2;
    for (const f of this.teeth) f.visible = true;
    // Fur pressed flat by the wind, and shaken by the jets.
    const wind = (1 - o.jets.hover) * 0.7, u = this.uniforms;
    u.uPush.value.set(-lean * 0.8, -Math.sin(q.pitch) * wind, -Math.cos(q.pitch) * wind);
    u.uRuffle.value = 0.1 + 0.12 * (o.jets.burn ?? 0);

    this.group.updateWorldMatrix(true, false);
    b.hips.updateWorldMatrix(false, true);
    this.limbs ??= { handL: new Follow(120, 13), handR: new Follow(120, 13), footL: new Follow(80, 11), footR: new Follow(80, 11) };
    const time = dt || (o.still ?? 0);
    for (const side of ['L', 'R']) {
      const x = side === 'L' ? 1 : -1, foot = this.limbs[`foot${side}`].step(q.foot[side], time);
      this.rig.reach(`leg${side}`, _b.set(...foot), _a.set(x * 0.35, 0.1, 1));
      // Toes pointed, soles to the wind: that's where the jets are.
      // (On skates it's the blade that counts: `flat` on the ice, turned `out` to push.)
      const flat = q.flat?.[side] ?? (q.kneel > 0.5 ? 1 : 0);
      b[`foot${side}`].quaternion.slerp(_q.identity(), 1 - flat);
      if (q.out) b[`foot${side}`].rotateY(q.out[side] * flat);
      b[`foot${side}`].rotateX(q.kneel > 0.5 && !q.flat ? (x < 0 ? 0.9 : 0) : 0.22 * (1 - flat));
    }
    for (const side of ['L', 'R']) {
      const x = side === 'L' ? 1 : -1, k = side === 'R' ? fire : blast, dir = side === 'R' ? aim : aimL;
      const hand = _b.set(...this.limbs[`hand${side}`].step(q.hand[side], time, 1 + (o.jets.sharp ?? 0) * 3));
      if (k > 0.01) {
        // Out at whoever he's shooting at.
        const from = this.group.worldToLocal(b[`arm${side}`].getWorldPosition(_a));
        const to = _g.setFromRotationMatrix(_m.extractRotation(this.group.matrixWorld)).invert();
        _c.copy(dir).applyQuaternion(to).multiplyScalar(1.0 - (side === 'R' ? s.fireR * 0.03 * (1 + Math.sin(t * 60)) : s.fireL ** 2 * 0.3)).add(from);
        hand.lerp(_c, k);
      }
      if (burst > 0) hand.lerp(_a.set(1.36 * x + Math.sin(t * 41 + x) * 0.02, 2.1, 0.25), burst * 0.85);
      this.rig.reach(`arm${side}`, hand, _a.set(...q.pole[side]));
      b[`hand${side}`].quaternion.slerp(_q.identity(), 0.75 * (1 - q.kneel));
      const c = this[`cannon${side}`];
      c.position.copy(c.userData.home ??= c.position.clone());
      c.scale.setScalar(1);
      c.quaternion.copy(c.userData.along);
      if (k > 0.01) {
        c.parent.updateWorldMatrix(true, false);
        _m.lookAt(_a.copy(dir), _c.set(0, 0, 0), _u.set(0, 1, 0).applyQuaternion(this.group.quaternion).addScaledVector(dir, 0.01));
        _h.setFromRotationMatrix(_m);
        _q.setFromRotationMatrix(_m.extractRotation(c.parent.matrixWorld)).invert();
        c.quaternion.slerp(_q.multiply(_h), k);
        c.translateZ(side === 'R' ? -s.kick * 0.06 : -(s.fireL ** 2) * 0.3);
      }
    }
    if (this.pods) this.updatePods(dt, q.pitch);
    this.uniforms.uFlash.value = s.hurt * 0.5;
    if (this.core) this.core.material.color.set('#4fdcff').multiplyScalar(1.8 + Math.sin(t * 5) * 0.4 + s.fireR * 1.5);
  }

  move(dt, o) {
    const { bones: b, rest } = this.rig;
    const s = this.s;
    for (const k of ['claw', 'roar', 'hurt', 'fireL', 'press', 'toss']) s[k] = Math.max(0, s[k] - dt / { claw: CLAW_TIME, roar: ROAR.time, hurt: 0.35, fireL: 0.5, press: PRESS_TIME, toss: 0.34 }[k]);
    s.fireR = damp(s.fireR, o.fire ? 1 : 0, 18, dt);
    s.vx = damp(s.vx, o.vx, 12, dt);
    s.vz = damp(s.vz, o.vz, 12, dt);
    const speed = Math.hypot(s.vx, s.vz);
    s.speed = speed;
    s.ride = damp(s.ride, o.ride ? 1 : 0, 8, dt);
    s.grab = damp(s.grab, o.ride?.grab ? 1 : 0, 14, dt);
    // Low over the board in a tuck or a hard turn, and `drag` a paw through the snow on the inside of it: 1 his left, -1 his right.
    s.low = damp(s.low ?? 0, o.ride?.low ?? 0, 7, dt);
    s.drag = damp(s.drag ?? 0, o.ride && !o.fire && !(s.kick > 0.2) ? o.ride.drag ?? 0 : 0, 8, dt);
    s.kick = Math.max(0, s.kick - dt * 14);
    s.air = damp(s.air, o.air ? 1 : 0, 14, dt);
    s.swim = damp(s.swim, o.swim ? 1 : 0, 8, dt);
    s.gallop = damp(s.gallop, o.dash && !o.swim ? 1 : 0, 16, dt);
    const before = this.phase;
    this.phase += dt * (2.2 + speed * 1.15);
    const run = Math.min(1, speed / 6);
    const ph = this.phase;
    const t = o.time;
    const hero = o.pose === 'hero';
    this.lungs.update(dt, o.swim || o.ride ? 0.45 : Math.max(run * 0.75, s.gallop, s.claw > 0 ? 0.8 : 0));
    const breathe = this.lungs.fill * (1 + this.lungs.effort * 1.3);
    const { inhale, blast, shake: shook } = roarShape(this.roarTime);
    this.settle(dt, o, speed, run);
    const calmly = (s.idle = damp(s.idle ?? 0, speed < 0.6 && !hero && !o.air && !o.swim && !o.ride && !o.fire && !o.hug && !(s.claw > 0) && !(s.roar > 0) && !((o.swing ?? 0) > 0) ? 1 : 0, 3, dt));

    // Claw attack: rear up, slam, recover.
    const ct = s.claw > 0 ? this.clawTime : 9;
    const rear = step(ct, 0, 0.07) * (1 - step(ct, 0.085, 0.14));
    const slam = step(ct, 0.085, 0.15) * (1 - step(ct, 0.3, CLAW_TIME));
    const rake = step(ct, 0, 0.06) * (1 - step(ct, 0.32, CLAW_TIME));

    // Belt: curl over the button, then burst open with the wave.
    const pt = s.press > 0 ? (1 - s.press) * PRESS_TIME : 9;
    const curl = step(pt, 0, 0.13) * (1 - step(pt, 0.22, 0.32));
    const burst = step(pt, 0.23, 0.34) * (1 - step(pt, 0.6, PRESS_TIME));
    this.pressed = curl;

    // Swimming: `cruise` goes from treading water to a full stroke, `turn` points the body along the travel.
    const back = s.vz < -0.4 * speed ? -1 : 1;
    s.cruise = damp(s.cruise, this.towed ? 1 : o.swim ? Math.min(1, speed / 4) * (back < 0 ? 0.35 : 1) : 0, 5, dt);
    s.turn = damp(s.turn, clamp(s.vx / 4.8, -1, 1) * 0.6 * back, 6, dt);
    const was = this.stroke;
    this.stroke += dt * back * (2.4 + Math.min(speed, 9) * 1.05);
    const st = this.stroke;
    this.paddle = null;
    // A paw goes in as its circle passes the front: every whole turn for the left, half turns for the right.
    if (o.swim && Math.floor(st / Math.PI) !== Math.floor(was / Math.PI)) this.paddle = Math.floor(Math.max(st, was) / Math.PI) % 2 ? 'R' : 'L';
    const { open = 0, wrap = 0, sit = 0, lift = 0, hold = 0, turn = 1 } = o.hug ?? NO_HUG;
    const calm = Math.min(1, open + wrap); // weapons away, upright even in the water
    const sw = s.swim * (1 - rear * 0.75 - slam * 0.3) * (1 - calm) * (1 - hold);
    const cr = s.cruise;
    this.sink = s.swim * (lerp(-0.42, -0.12, cr) + Math.sin(st * 2) * lerp(0.035, 0.06, cr) + rear * 0.45 + slam * 0.12);

    // With the sword out he stands like a fencer, and every cut has its own steps (see `swordBody`).
    const cutting = (o.swing ?? 0) > 0;
    const fencer = !!this.gun?.userData.sword && !o.ride && !calm && !this.towed;
    s.fence = damp(s.fence ?? 0, fencer ? (cutting ? 1 : 1 - run * 0.85) * (1 - s.swim) * (1 - s.gallop) : 0, cutting ? 18 : 7, dt);
    const fb = swordBody(o.move, o.swing ?? 0, o.swingDir ?? 1), fe = s.fence;

    // Torso.
    const bob = Math.abs(Math.sin(ph)) * 0.09 * run;
    b.hips.position.y = rest.hips.y - 0.07 + bob * (1 - sw) - s.gallop * 0.22 - s.hurt * 0.08 + s.air * 0.05 + breathe * 0.008 + rear * 0.12 - slam * 0.14;
    // Weight: he sinks into a landing and comes back up, sways over the leg he stands on, and shifts about when he waits.
    const sag = this.sink2.x, loose = 1 - s.swim, walk = run * loose * (1 - s.gallop) * (1 - s.ride), rest2 = Math.sin(t * 0.55) * calmly;
    b.hips.position.y += clamp(sag, -0.42, 0.14) + inhale * 0.05 - blast * 0.13 - Math.abs(rest2) * 0.025;
    b.hips.position.x = -Math.cos(ph) * 0.05 * walk + rest2 * 0.065;
    b.hips.position.z = slam * 0.3 - rear * 0.14 - inhale * 0.1 + blast * 0.16;
    b.hips.rotation.set(0.1 + run * 0.16 * Math.sign(s.vz || 1) + s.gallop * 0.75 - inhale * 0.16 + blast * 0.2 + this.tip.x * 0.5 - sag * 0.35, Math.sin(ph) * 0.17 * run, Math.cos(ph) * 0.085 * run - s.vx * 0.012 + this.lean.x + rest2 * 0.035);
    b.spine.rotation.set(0.05 + s.gallop * 0.2 + breathe * 0.012 - inhale * 0.12 + blast * 0.1 + this.tip.x * 0.5 - sag * 0.5, -Math.sin(ph) * 0.12 * run, -Math.cos(ph) * 0.05 * walk - rest2 * 0.05);
    b.chest.rotation.set(0.02 - s.fireR * 0.02 + s.fireL * -0.1 - inhale * 0.16 + blast * 0.06 + Math.sin(ph * 2 + 0.6) * 0.025 * walk, -Math.sin(ph) * 0.11 * run + s.fireL * 0.12, 0);
    // His ribs open and close; what hangs from them keeps its size.
    const ribs = 1 + breathe * 0.011 + inhale * 0.055 - blast * 0.02;
    b.chest.scale.setScalar(ribs);
    for (const k of ['neck', 'armL', 'armR']) b[k].scale.setScalar(1 / ribs);
    // His head looks where he is about to go, stays level over the swing of his shoulders, and looks round when nothing is happening.
    const look = this.glances.update(dt, calmly * (o.alert ? 0.25 : 1)), ahead = clamp(this.turnRate * 0.07, -0.32, 0.32) * (1 - s.ride);
    b.neck.rotation.set(-0.12 - s.gallop * 0.5 + inhale * 0.12 - blast * 0.26 + sag * 0.25, ahead * 0.5 + look.yaw * 0.4, 0);
    const shake = blast * Math.sin(t * 46) * 0.045 + shook * Math.sin(this.roarTime * 25) * 0.26;
    b.head.rotation.set(-0.02 - s.gallop * 0.45 + inhale * 0.3 - blast * 0.2 - run * 0.12 + sag * 0.4 + look.pitch - Math.sin(ph * 2 + 0.9) * 0.03 * walk, shake + ahead * 0.5 + look.yaw * 0.6, Math.sin(t * 0.9) * 0.03 - this.lean.x * 0.7 - Math.cos(ph) * 0.05 * walk + shook * Math.sin(this.roarTime * 25 + 1) * 0.14 + look.tilt);
    this.twitch(dt, t, { blast, shook, look, run, ph, happy: o.hug?.open || o.hug?.wrap || o.happy, hero });
    if (fe > 0.001) {
      // Low and coiled: the hips half as far round as the shoulders, the head still on the enemy.
      b.hips.position.y -= fb.drop * fe;
      b.hips.position.z += fb.fwd * fe;
      b.hips.rotation.y += fb.twist * 0.45 * fe;
      b.spine.rotation.y += fb.twist * 0.25 * fe;
      b.chest.rotation.y += fb.twist * 0.3 * fe;
      b.chest.rotation.x += fb.pitch * fe;
      b.head.rotation.y -= fb.twist * 0.6 * fe;
      b.head.rotation.x -= fb.pitch * 0.6 * fe;
    }
    const pant = this.lungs.effort * (0.16 + 0.12 * this.lungs.fill);
    const mouth = Math.max(blast, s.hurt, hero ? 1 : 0, (o.fire ? 0.75 : 0) + Math.sin(t * 23) * 0.04 * s.fireR, 0.3 + this.lungs.fill * 0.06 + pant - inhale * 0.2);
    s.mouth = damp(s.mouth, mouth, 14, dt);
    b.jaw.rotation.x = (1 - Math.max(s.mouth, rake)) * -0.36 + blast * (0.2 + Math.sin(t * 53) * 0.03) + rake * 0.22;
    if (sw > 0.001) {
      // Lying on the water, rolling towards the pulling paw; the neck holds the head up and level.
      const lie = lerp(0.5, 1.2, cr);
      const roll = Math.sin(st) * lerp(0.05, 0.24, cr);
      const mix = (r, x, y, z) => r.set(lerp(r.x, x, sw), lerp(r.y, y, sw), lerp(r.z, z, sw));
      mix(b.hips.rotation, lie * 0.8, roll * 0.6, 0);
      mix(b.spine.rotation, lie * 0.12, roll * 0.4, 0);
      mix(b.chest.rotation, lie * 0.08, roll * 0.3, 0);
      mix(b.neck.rotation, lie * -0.5, roll * -0.6, 0);
      mix(b.head.rotation, lie * -0.48, shake - s.turn * 0.8, roll * 0.5);
      b.hips.quaternion.premultiply(_q.setFromAxisAngle(UP, s.turn * sw));
    }
    if (rake) {
      const twist = this.lead * (rear * 0.16 - slam * 0.3);
      const drive = slam * (1 - s.swim * 0.85); // already lying down when swimming
      b.hips.rotation.x += drive * 0.34 - rear * 0.3;
      b.spine.rotation.x += drive * 0.26 - rear * 0.16;
      b.chest.rotation.x += drive * 0.26 - rear * 0.28;
      b.chest.rotation.y += twist;
      b.neck.rotation.x -= drive * 0.36 - rear * 0.12;
      b.head.rotation.x -= drive * 0.3 - rear * 0.16;
      b.head.rotation.y -= twist * 0.7;
    }
    if (s.toss > 0) {
      const q = 1 - s.toss, w = step(q, 0, 0.15) * (1 - step(q, 0.7, 1));
      b.chest.rotation.y += this.lead * lerp(0.5, -0.45, step(q, 0.12, 0.5)) * w * -1;
      b.chest.rotation.x += lerp(-0.2, 0.25, step(q, 0.12, 0.5)) * w;
    }
    if (curl || burst) {
      b.spine.rotation.x += curl * 0.2 - burst * 0.16;
      b.chest.rotation.x += curl * 0.22 - burst * 0.26;
      b.head.rotation.x += curl * 0.35 - burst * 0.3;
      b.hips.position.y -= curl * 0.08;
      b.jaw.rotation.x += burst * 0.16;
    }
    if (hero) {
      b.hips.rotation.set(0.16, -0.06, -0.03);
      b.spine.rotation.set(0.08, 0.05, 0.02);
      b.neck.rotation.set(-0.08, 0.1, 0);
      b.head.rotation.set(0.0 + breathe * 0.02, -0.12, -0.07 + shake);
      b.jaw.rotation.x = 0.16 + Math.sin(t * 3.1) * 0.03;
    }
    for (const f of this.teeth) f.visible = Math.max(wrap, hold) < 0.4;
    if (calm || sit || hold) {
      // Down on his haunches with his head bent over them, rocking a little. A cub leans in with one cheek against him.
      const rock = Math.sin(t * 1.9) * wrap;
      b.hips.position.y -= sit * 0.5;
      b.hips.rotation.x -= sit * 0.1 * (1 - wrap) - hold * 0.12;
      b.hips.rotation.z += rock * 0.05;
      b.chest.rotation.x += wrap * 0.1 - open * 0.12;
      b.neck.rotation.x += wrap * (0.34 - lift * 0.32);
      b.neck.rotation.z += rock * 0.08;
      b.head.rotation.x += wrap * (0.3 - lift * 0.3) + open * 0.12 - hold * 0.2;
      b.head.rotation.y += hold * turn * 0.95;
      b.head.rotation.z += lift * 0.14 * Math.sin(t * 0.95);
      b.jaw.rotation.x = lerp(b.jaw.rotation.x, -0.5, Math.max(wrap, hold)); // no teeth for this
    }
    // On the board: crouched side-on, shoulders low, leaning into the turn.
    const rd = s.ride;
    const along = o.ride ? o.ride.along : (this.alongWas ?? 0);
    this.alongWas = along;
    if (o.ride) this.jet = o.ride.jet;
    if (rd > 0.01 && this.jet) {
      b.hips.position.y -= rd * (0.22 - s.air * 0.16) - Math.sin(t * 17) * 0.008 * rd;
      b.hips.position.z -= rd * 0.32;
      b.hips.rotation.x += rd * 0.3;
      b.hips.rotation.z -= rd * (o.ride?.lean ?? 0) * 0.22;
      b.spine.rotation.x += rd * 0.1;
      b.neck.rotation.x -= rd * 0.22;
      b.head.rotation.x -= rd * 0.12;
    } else if (rd > 0.01) {
      const air = s.air, tuck = s.grab;
      s.front = damp(s.front, Math.sin(along) >= 0 ? 1 : -1, 9, dt);
      b.hips.position.y -= rd * (0.3 + tuck * 0.16 + s.low * 0.2 - air * 0.06) - Math.sin(t * 9) * 0.012 * rd;
      b.hips.rotation.x += rd * 0.16;
      b.hips.rotation.z -= rd * (o.ride?.lean ?? 0) * 0.2;
      b.spine.rotation.x += rd * (0.14 + tuck * 0.3 + s.low * 0.24);
      b.chest.rotation.x += rd * 0.06;
      b.neck.rotation.x -= rd * 0.2;
      b.neck.rotation.y += rd * along * 0.4;
      b.head.rotation.y += rd * along * 0.4;
    }
    this.group.updateWorldMatrix(true, false);
    b.hips.updateWorldMatrix(false, true);

    // Legs: the stride follows the direction of travel, even when strafing.
    const ux = speed > 0.1 ? s.vx / speed : 0;
    const uz = speed > 0.1 ? s.vz / speed : 0;
    // Where his feet came down this frame, in his own space: `side` 1 is his left.
    const down = speed > 1 && !o.air && !o.swim && !o.ride && !hero ? footfalls(before, ph) : [];
    this.steps = [];
    for (const [side, x, off] of [['L', 1, 0], ['R', -1, Math.PI]]) {
      const c = ph + off;
      const stride = Math.sin(c) * 0.46 * run;
      const lift = Math.max(0, Math.cos(c)) * 0.34 * run;
      const foot = V(0.39 * x + ux * stride, 0.14 + lift, uz * stride - 0.02);
      if (!run) foot.z += x * 0.08;
      if (fe > 0.001) {
        // Feet planted for the cut; walking on guard, the stance still shows through the stride.
        const [fx, fy, fz] = x < 0 ? fb.lead : fb.back;
        foot.lerp(_a.set(fx, fy + lift * (1 - (cutting ? 1 : 0)), fz + (cutting ? 0 : stride * uz)), fe);
      }
      foot.lerp(V(0.36 * x, 0.42 + x * 0.1, -0.25 * x + 0.05), s.air * (o.move === 'leap' && cutting ? 0 : 1));
      // Braced for the slam: lead foot forward, the other dug in behind.
      foot.z += slam * (x === this.lead ? 0.42 : -0.3) * (1 - s.swim);
      const kick = Math.sin(st * 2 + off);
      _a.set(0.33 * x, 0.32 + kick * 0.12, -0.3 + Math.cos(st * 2 + off) * 0.2).lerp(_b.set(0.28 * x, 0.96 + kick * 0.3, -0.8), cr);
      foot.lerp(_a.applyAxisAngle(UP, s.turn), sw);
      if (rd > 0.01 && this.jet) {
        // Feet stay in the footwells while he turns to shoot.
        const a = clamp(along, -0.8, 0.8);
        foot.lerp(_a.set(0.46 * x * Math.cos(a) - 0.5 * Math.sin(a), 0.24, -0.46 * x * Math.sin(a) - 0.5 * Math.cos(a)), rd);
      } else if (rd > 0.01) foot.lerp(_a.set(Math.sin(along) * 0.62 * x * s.front + Math.cos(along) * 0.04, 0.15, Math.cos(along) * 0.62 * x * s.front), rd);
      if (sit) foot.lerp(_a.set(0.74 * x, 0.2, 0.62), sit);
      if (hero) foot.set(x > 0 ? 0.55 : -0.42, x > 0 ? 0.42 + breathe * 0.015 : 0.14, x > 0 ? 0.62 : -0.45);
      if (down.includes(x)) this.steps.push({ side: x, x: foot.x, z: foot.z });
      this.rig.reach(`leg${side}`, foot, _a.set(x * 0.25, 0.1, 1).lerp(_b.set(x * 0.3, -1, 0.1), sw * cr));
      b[`foot${side}`].rotateX(hero && x > 0 ? -0.55 : lift * 1.3 + s.air * 0.5 * (1 - sw) + sw * lerp(1, 2.1, cr) - (rd > 0.5 ? s.air * 0.5 : 0) - sit * 0.6);
    }

    // A two-handed gun rides at his chest; the paws go to it.
    s.hold = damp(s.hold, this.gun && !calm && !(s.grab > 0.4) && !(Math.abs(s.drag) > 0.35) ? 1 : 0, 12, dt);
    this.holder.scale.setScalar(Math.max(0.001, 1 - calm));
    const held = this.gun ? s.hold * (1 - rake) * (1 - sw * (1 - s.fireR)) * (1 - blast * 0.8) : 0;
    if (this.gun) {
      const sway = Math.sin(ph) * 0.05 * run * (1 - rd);
      const jolt = s.kick * 0.07 + s.fireL ** 2 * 0.3;
      this.holder.position.set(-0.2 + sway, 1.2 + s.fireR * 0.14 + Math.sin(o.aimPitch ?? 0) * 0.35 - rd * 0.22 + breathe * 0.012 + sw * 0.35, 0.5 - jolt + slam * 0.1 + sw * 0.4);
      this.holder.rotation.set(-(o.aimPitch ?? 0) + (1 - s.fireR) * 0.1 - jolt * 0.35, (1 - s.fireR) * 0.16, 0);
      this.holder.updateMatrix();
      if (this.gun.userData.launcher) this.poseLoad(o.load ?? 1);
      else if (o.fire) this.gun.userData.spin.rotation.z += dt * 26;
      const { barrels, uniforms } = this.gun.userData;
      if (barrels) {
        // The barrels take a moment to run down, and glow hotter the faster they go.
        const u = barrels.userData;
        u.rev = damp(u.rev ?? 0, o.fire ? 1 : 0, o.fire ? 9 : 2.2, dt);
        barrels.rotation.z -= dt * 34 * u.rev;
        uniforms.uHot.value = (u.hot ??= uniforms.uHot.value) * (1 + u.rev * 0.9);
      }
      this.gun.visible = sw < 0.6 || s.fireR > 0.3;
      if (this.gun.userData.sword) this.poseSword(o, dt, breathe, sw);
    }
    if (this.trail) this.trail.mesh.visible = !!this.gun?.userData.sword && this.trail.uniforms.uAlpha.value > 0.01;

    // Arms: cannons forward, with recoil, claw swipe and gallop overrides.
    const aimY = Math.sin(o.aimPitch ?? 0);
    // At home he lets go of it, and it sinks away beside him.
    s.free = this.towed && o.free ? Math.min(1, (s.free ?? 0) + dt * 0.8) : 0;
    const tow = this.towed ? (1 - s.free) * (1 - rake * 0.9 - blast * 0.5) : 0;
    if (this.towed) {
      const g = this.sub;
      g.position.set(Math.sin(t * 1.7) * 0.03, 1.95 + Math.sin(t * 2.3) * 0.03, 2.25 + s.fireL ** 2 * -0.2 - s.fireR * 0.03);
      g.position.x -= s.free * 2.4;
      g.position.y -= s.free * 1.6;
      g.rotation.set(-(o.aimPitch ?? 0) * 0.6 + s.free * 0.3, 0, -s.turn * 0.5);
      g.userData.screws.forEach((o, i) => (o.rotation.z += dt * (9 + speed * 5) * (i ? 1 : -1)));
      g.updateMatrix();
    }
    for (const [side, x] of [['R', -1], ['L', 1]]) {
      const recoil = side === 'R' ? s.fireR * (0.05 + Math.sin(t * 60) * 0.012) : s.fireL ** 2 * 0.34;
      const up = side === 'R' ? s.fireR : Math.min(1, s.fireL * 2);
      const hand = V(
        (0.8 + up * 0.14) * x,
        1.36 + up * 0.24 + aimY * 0.75 + Math.sin(ph + (x > 0 ? Math.PI : 0)) * 0.1 * run * (1 - up) + breathe * 0.012,
        0.66 + up * 0.24 - recoil + Math.sin(ph + (x > 0 ? Math.PI : 0)) * 0.16 * run * (1 - up),
      );
      hand.lerp(V(0.42 * x, 0.25 + Math.abs(Math.sin(ph)) * 0.2, 1.0 + Math.sin(ph * 1.2 + x) * 0.35), s.gallop);
      if (sw > 0.001) {
        // Reach, pull down and under, then recover wide over the water.
        const a = st + (x > 0 ? 0 : Math.PI);
        const pull = Math.sin(a), reach = Math.cos(a);
        _a.set((0.5 - pull * 0.1) * x, 1.05 - pull * 0.2, 1.05 + reach * 0.28);
        _b.set((0.52 - pull * (pull < 0 ? 0.5 : 0.2)) * x, 1.12 - pull * (pull < 0 ? 0.78 : 0.75), 1.12 + reach * 0.75);
        hand.lerp(_a.lerp(_b, cr).applyAxisAngle(UP, s.turn), sw * (1 - up));
        hand.lerp(_b.set(0.62 * x, 1.62 + aimY * 0.75, 1.6 - recoil), sw * up);
      }
      // Drawing breath the arms gather in; then they are thrown wide, paws shaking.
      if (inhale > 0) hand.lerp(_a.set(0.62 * x, 1.5, 0.62), inhale * 0.7);
      if (blast > 0) hand.lerp(_a.set(1.08 * x + Math.sin(t * 41 + x) * 0.015, 1.72, 0.2), blast * 0.88);
      const k = step(ct, 0.075, 0.185);
      if (rake) {
        bezier(RAKE, k, _a);
        // The lead paw crosses above and ahead of the other.
        const over = x === this.lead ? k : -k;
        hand.lerp(_a.set(_a.x * x, _a.y + over * 0.14, _a.z + over * 0.14), rake);
      }
      if (s.toss > 0 && x === this.lead) {
        // A snowball: back over his shoulder, and away.
        const q = 1 - s.toss, w = step(q, 0, 0.12) * (1 - step(q, 0.7, 1));
        hand.lerp(_a.set(0.8 * x, 2.5, -0.3).lerp(_b.set(0.1 * x, 1.75, 1.75), step(q, 0.12, 0.5)), w);
      }
      // On the jet ski a paw holds on until it's needed.
      const bar = this.jet && o.ride ? rd * (1 - up) * (1 - rake) * (1 - step(Math.abs(along), 0.6, 1.1)) * (1 - blast * 0.6) * (x < 0 && this.gun ? 0 : 1) : 0;
      if (rd > 0.01 && held < 1 && !this.jet) {
        // Arms out for balance; in a grab the lead paw takes the edge of the board.
        _a.set(1.02 * x, 1.12 + Math.sin(t * 3 + x) * 0.08 + s.air * 0.35, 0.25);
        if (x > 0) _a.lerp(_b.set(0.35, 0.22, 0.42), s.grab);
        const reach = Math.max(0, s.drag * x);
        if (reach > 0.01) _a.lerp(_b.set(1.35 * x, 0.3, 0.15), reach);
        hand.lerp(_a, rd * (1 - up) * (1 - rake));
      }
      if (held > 0.01) {
        _b.copy(this.gun.userData.grips[side]).applyMatrix4(this.holder.matrix);
        if (x > 0 && this.gun.userData.launcher) {
          // To the belt for a round, up to the breech with it, then out of the way while the gun goes round.
          const q = this.loading;
          _b.lerp(POUCH, Math.min(1, q.paw) - Math.max(0, q.paw - 1));
          if (q.paw > 1) _b.lerp(_c.copy(this.gun.userData.breech).applyMatrix4(this.holder.matrix), q.paw - 1);
          _b.lerp(ASIDE, q.free);
        }
        hand.lerp(_b, held);
      }
      // In a one-handed move the left paw is out for balance instead.
      if (x > 0 && this.gun?.userData.sword && this.one > 0) hand.lerp(this.freePaw, held * this.one);
      if (bar > 0.01) {
        const q = this.jet[side];
        _b.set(q.x * Math.cos(along) + q.z * Math.sin(along), q.y, q.z * Math.cos(along) - q.x * Math.sin(along));
        hand.lerp(_b, bar);
      }
      if (tow > 0.01) hand.lerp(_b.copy(this.sub.userData.grips[side]).applyMatrix4(this.sub.matrix), tow);
      if (curl || burst) {
        // Right paw on the button, the other out wide; then both arms flung open.
        _a.copy(BUTTON).applyQuaternion(b.hips.quaternion).add(b.hips.position);
        if (x > 0) _a.set(1.0, 1.3, 0.35);
        hand.lerp(_a, curl);
        hand.lerp(_b.set(1.25 * x, 2.05, 0.2), burst);
      }
      if (calm) {
        // Arms flung wide, then closed round their backs. Measured from his shoulders, which drop as he sits.
        const top = 1.86 - sit * 0.5;
        hand.lerp(_a.set(1.08 * x, top + 0.12, 0.72).lerp(_b.set(0.34 * x, top - 0.52 + x * 0.07, 1.2).lerp(_c.set(x > 0 ? 0.3 : -0.3, x > 0 ? 1.12 : 1.34, x > 0 ? 1.08 : 1.02), lift), wrap / calm), calm);
      }
      if (hold) hand.lerp(_a.set(0.74 * x, 1.62, 0.95), hold);
      if (hero) hand.copy(side === 'R' ? V(-0.86, 1.22, 0.78) : V(0.98, 1.78, 0.78));
      this.rig.reach(`arm${side}`, hand, _a.set(x, -0.55 + sw * (1 - up) * 0.75, -0.35));
      b[`hand${side}`].rotateX(-0.25 - up * 0.2 + rake * (k * 1.7 - 0.9) + sw * (1 - up) * cr * 0.6);
      if (hero && side === 'L') b.handL.rotation.set(-1.5, -0.75, 0.1, 'YXZ');
      const c = this[`cannon${side}`];
      if (c) {
        // Cannons stay level with the aim regardless of the arm, unless it is swinging.
        c.parent.updateWorldMatrix(true, false);
        _q.setFromRotationMatrix(_m.extractRotation(c.parent.matrixWorld)).invert();
        _g.setFromRotationMatrix(_m.extractRotation(this.group.matrixWorld));
        _e.set(-(o.aimPitch ?? 0), 0, 0);
        if (hero) _e.set(side === 'R' ? 0.24 : -0.2, side === 'R' ? 0.62 : 0.72, 0, 'YXZ');
        c.quaternion.copy(_q.multiply(_g).multiply(_h.setFromEuler(_e)));
        c.quaternion.slerp(c.userData.along, Math.max(rake, sw) * (1 - up));
        c.position.copy(c.userData.home ??= c.position.clone());
        c.translateZ(-recoil);
        c.scale.setScalar(Math.max(0.001, 1 - calm));
      }
    }
    if (this.round) {
      this.round.visible = held > 0.5 && !!this.gun.userData.launcher && this.loading.carry;
      if (this.round.visible) this.group.worldToLocal(b.handL.localToWorld(this.round.position.set(0.02, -0.06, 0.32)));
    }
    if (this.pods) this.updatePods(dt, o.aimPitch ?? 0);
    this.uniforms.uFlash.value = s.hurt * 0.5;
    if (this.core) this.core.material.color.set('#4fdcff').multiplyScalar(1.8 + Math.sin(t * 5) * 0.4 + s.fireR * 1.5);
  }
}
const _q = new THREE.Quaternion(), _g = new THREE.Quaternion(), _h = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const NO_HUG = {};
/** The light sword on guard: blade up and forward. */
const GUARD = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1, 0.25, 0));
/** Where his left paw finds the next grenade, and where it waits while the launcher swings. */
const POUCH = V(0.16, 1.62, 0.92), ASIDE = V(0.82, 1.25, 0.72);
const BUTTON = V(-0.06, BELT[1] - 1.0 + 0.04, 0.86);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _u = V(0, 0, 0), UP = V(0, 1, 0);
