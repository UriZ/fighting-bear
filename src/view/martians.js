// The martians and their machines. Each one fights like an animal from the other levels (see level8.js), so it
// takes that animal's moves, `e.state` and all, and shows them its own way:
//   drone (a gull)    a chrome eye on whirring rotors
//   saucer (an eagle) a flying saucer, a martian at the controls under the glass, and a tractor beam
//   martian (a wolf)  a little green man in a silver suit and a goldfish-bowl helmet, with a ray gun
//   zapper (a seal)   a martian in a red cape with a ray gun
//   brute (an alpha)  a big four-armed martian with a ray gun
//   tripod (the mammoth) a war machine on three long legs with a heat-ray eye
import * as THREE from 'three';
import { Kit, box, cyl, hardMaterial, orb, ring } from './arctic.js';
import { MAMMOTH } from '../sim/tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, lerp } = THREE.MathUtils;
const H = Math.PI / 2;
const step = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);

const SKIN = { c: '#4a9e3a', m: 0, r: 0.6 }, SKIN_DK = { c: '#24561f', m: 0, r: 0.65 };
const MAW = { c: '#2a0508', m: 0, r: 0.6 }, TOOTH = { c: '#f2ecd0', m: 0.1, r: 0.3 }, CLAW = { c: '#141016', m: 0.4, r: 0.25 };
const SUIT = { c: '#cfd6de', m: 0.75, r: 0.25 }, GOLD = { c: '#e8b44a', m: 0.9, r: 0.25 }, RED = { c: '#d0202a', m: 0.2, r: 0.4 };
const EYE = { c: '#07070b', m: 0.3, r: 0.05 }, INK = { c: '#1c1d24', m: 0.4, r: 0.4 }, CHROME = { c: '#e2e6ec', m: 1, r: 0.12 };
const PURPLE = { c: '#7b3fb0', m: 0, r: 0.5 }, HULL = { c: '#7d8794', m: 0.85, r: 0.3 }, HULL_DK = { c: '#454c57', m: 0.8, r: 0.35 };
const GLOW = (c) => ({ c, e: 1 });

/** A mesh made of Kit parts. */
export function part(mat, f) {
  const k = new Kit();
  f(k);
  const m = new THREE.Mesh(k.build(), mat);
  m.castShadow = true;
  return m;
}
export const glassMat = new THREE.MeshPhysicalMaterial({ color: '#d8f8ff', roughness: 0.02, transparent: true, opacity: 0.2, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
export const additive = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

/** What every enemy view has: a group, a flash for hits, and the warmth the game view sets. */
export class Machine {
  constructor(look = {}) {
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    const h = hardMaterial({ hot: 3, core: 3, frost: 0.05, ...look });
    this.mat = h.material;
    this.uniforms = h.uniforms;
    this.rig = { warmth: { value: 0 } };
    this.ph = Math.random() * 6;
  }
}

// ── Walkers ───────────────────────────────────────────────────────────────
/**
 * A martian on two legs. `s` scales him; `arms` is 2 or 4; `gun` puts a ray gun in his right hand; `cape` a cape on his back.
 * Built from groups that turn at the joints: hips → chest → head and shoulders, and hips → thighs → shins.
 */
class Walker extends Machine {
  constructor({ s = 1, arms = 2, gun = false, cape = false, skin = SKIN, suit = SUIT, eye = '#b6ff4a', glare = '#ff2418' }) {
    super();
    this.s = s;
    const m = this.mat, body = new THREE.Group();
    body.scale.setScalar(s);
    this.group.add(body);
    const hips = (this.hips = new THREE.Group());
    hips.position.y = 0.8;
    body.add(hips);
    hips.add(part(m, (k) => k.add(0, orb(0.2, 14), suit, [0, 0, 0], [0, 0, 0], [1.1, 0.8, 0.9]).add(0, ring(0.2, 0.04, 20, 6), GOLD, [0, 0.06, 0], [H, 0, 0], [1.1, 0.95, 1])));
    const chest = (this.chest = new THREE.Group());
    chest.position.y = 0.1;
    hips.add(chest);
    chest.add(part(m, (k) => {
      k.add(0, cyl(0.17, 0.2, 0.42, 16), suit, [0, 0.22, 0]);
      k.add(0, orb(0.21, 14), suit, [0, 0.42, 0], [0, 0, 0], [1.15, 0.7, 0.95]);
      // A ray-gun badge on the chest and a gold collar.
      k.add(0, cyl(0.07, 0.07, 0.02, 14), GOLD, [0, 0.36, 0.19], [H, 0, 0]);
      k.add(0, cyl(0.035, 0.035, 0.03, 10), GLOW(eye), [0, 0.36, 0.2], [H, 0, 0]);
      k.add(0, ring(0.13, 0.035, 18, 6), GOLD, [0, 0.55, 0], [H, 0, 0]);
      // The air tank on his back.
      k.add(0, new THREE.CapsuleGeometry(0.08, 0.26, 4, 10), CHROME, [0, 0.33, -0.2]);
    }));
    // The head: a big green skull of a head under a heavy, frowning brow; slanted black eyes with burning red
    // pupils; a wide mouth full of jagged teeth; and two feelers with glowing bobbles.
    const head = (this.head = new THREE.Group());
    head.position.y = 0.6;
    chest.add(head);
    head.add(part(m, (k) => {
      k.add(0, cyl(0.06, 0.07, 0.12, 10), skin, [0, 0.03, 0]);
      k.add(0, orb(0.25, 20), skin, [0, 0.29, 0.0], [0, 0, 0], [1, 1.18, 0.95]);
      // Bumps and ridges over the top of the skull.
      for (const a of [-0.5, 0, 0.5]) k.add(0, orb(0.05, 8), SKIN_DK, [Math.sin(a) * 0.12, 0.5, Math.cos(a) * 0.02 - 0.04], [0, 0, 0], [0.7, 1.5, 2.6]);
      // Cheeks and a long jaw.
      k.add(0, orb(0.14, 14), skin, [0, 0.15, 0.08], [0, 0, 0], [1.1, 0.75, 1]);
      for (const x of [-1, 1]) {
        // The brow comes down hard over each eye, in a scowl.
        k.add(0, orb(0.07, 10), SKIN_DK, [x * 0.1, 0.355, 0.19], [0, 0, x * 0.55], [1.7, 0.42, 0.7]);
        // A long eye slanting up at the outside, and a red slit glowing in it.
        k.add(0, orb(0.085, 14), EYE, [x * 0.105, 0.29, 0.19], [0, x * 0.35, x * 0.5], [1.35, 0.5, 0.6]);
        k.add(0, orb(0.03, 8), GLOW(glare), [x * 0.11, 0.29, 0.235], [0, 0, x * 0.5], [1.4, 0.55, 0.5]);
        k.add(0, cyl(0.012, 0.016, 0.26, 6), skin, [x * 0.09, 0.6, -0.04], [0, 0, x * -0.35]);
        k.add(0, orb(0.045, 10), GLOW(eye), [x * 0.135, 0.73, -0.04]);
      }
      // The top row of teeth, and the dark of the mouth behind them.
      k.add(0, orb(0.1, 12), MAW, [0, 0.11, 0.15], [0, 0, 0], [1, 0.45, 0.6]);
      for (let i = 0; i < 7; i++) {
        const u = (i - 3) / 3;
        k.add(0, cyl(0.016, 0, 0.055 - Math.abs(u) * 0.015, 5), TOOTH, [u * 0.085, 0.105, 0.205 - u * u * 0.04]);
      }
    }));
    // The bottom jaw, with its own teeth: it drops open in a shriek when he winds up and lunges.
    const jaw = (this.jaw = new THREE.Group());
    jaw.position.set(0, 0.13, 0.06);
    head.add(jaw);
    jaw.add(part(m, (k) => {
      k.add(0, orb(0.11, 12), skin, [0, -0.04, 0.07], [0, 0, 0], [1, 0.5, 1]);
      for (let i = 0; i < 6; i++) {
        const u = (i - 2.5) / 2.5;
        k.add(0, cyl(0, 0.014, 0.045, 5), TOOTH, [u * 0.075, -0.005, 0.145 - u * u * 0.035]);
      }
    }));
    // A red glow round the eyes that flares when he's about to strike, so you see them coming in the dark.
    this.glares = [-1, 1].map((x) => {
      const g = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), additive(glare, 0.3));
      g.position.set(x * 0.11, 0.29, 0.24);
      g.rotation.z = x * 0.5;
      g.scale.set(1.4, 0.5, 0.3);
      head.add(g);
      return g;
    });
    // The goldfish bowl.
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), glassMat);
    bowl.position.y = 0.33;
    bowl.renderOrder = 3;
    head.add(bowl);
    // Arms: shoulder → upper arm → elbow → forearm and a three-fingered hand.
    this.arms = [];
    const pairs = arms === 4 ? [0.5, 0.3] : [0.5];
    for (const y of pairs)
      for (const x of [-1, 1]) {
        const sh = new THREE.Group();
        sh.position.set(x * 0.25, y, 0);
        chest.add(sh);
        sh.add(part(m, (k) => k.add(0, orb(0.075, 10), suit, [0, 0, 0]).add(0, cyl(0.055, 0.045, 0.3, 10), suit, [0, -0.15, 0])));
        const el = new THREE.Group();
        el.position.y = -0.3;
        sh.add(el);
        el.add(part(m, (k) => {
          k.add(0, cyl(0.045, 0.04, 0.27, 10), suit, [0, -0.13, 0]);
          k.add(0, ring(0.05, 0.02, 12, 4), GOLD, [0, -0.25, 0], [H, 0, 0]);
          k.add(0, orb(0.055, 10), skin, [0, -0.3, 0.01]);
          // Three long fingers, each ending in a black hooked claw.
          for (let i = 0; i < 3; i++) {
            k.add(0, cyl(0.014, 0.01, 0.1, 6), skin, [(i - 1) * 0.028, -0.37, 0.02], [0.25, 0, (i - 1) * 0.3]);
            k.add(0, cyl(0.011, 0, 0.07, 5), CLAW, [(i - 1) * 0.045, -0.445, 0.05], [0.6, 0, (i - 1) * 0.3]);
          }
        }));
        this.arms.push({ sh, el, x, low: y < 0.4 });
      }
    if (gun) {
      // The ray gun: a fat chrome barrel with fins and rings, and a glowing tip.
      const g = (this.gun = new THREE.Group());
      g.position.set(0, -0.31, 0.04);
      this.arms[1].el.add(g);
      g.add(part(m, (k) => {
        k.add(0, box(0.05, 0.12, 0.06), INK, [0, -0.03, 0]);
        k.add(0, cyl(0.06, 0.04, 0.3, 14), CHROME, [0, 0.04, 0.12], [H, 0, 0]);
        for (let i = 0; i < 3; i++) k.add(0, ring(0.06, 0.016, 14, 4), RED, [0, 0.04, 0.05 + i * 0.07]);
        for (const a of [0, 2.1, 4.2]) k.add(0, box(0.01, 0.07, 0.12), RED, [Math.sin(a) * 0.07, 0.04 + Math.cos(a) * 0.07, -0.01], [0, 0, -a]);
        k.add(0, orb(0.035, 10), GLOW('#7dff4a'), [0, 0.04, 0.29]);
      }));
      this.muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), additive('#8dff5a', 0));
      this.muzzle.position.set(0, 0.04, 0.32);
      g.add(this.muzzle);
    }
    if (cape) {
      const c = (this.cape = part(m, (k) => {
        const g = new THREE.CylinderGeometry(0.2, 0.42, 0.95, 16, 4, true, Math.PI * 0.6, Math.PI * 0.8);
        k.add(0, g, RED, [0, -0.42, 0]);
        k.add(0, ring(0.15, 0.03, 16, 4), GOLD, [0, 0.02, 0], [H, 0, 0]);
      }));
      c.material = this.mat;
      c.position.y = 0.55;
      chest.add(c);
    }
    // Legs.
    this.legs = [-1, 1].map((x) => {
      const th = new THREE.Group();
      th.position.set(x * 0.11, -0.04, 0);
      hips.add(th);
      th.add(part(m, (k) => k.add(0, cyl(0.075, 0.06, 0.38, 10), suit, [0, -0.19, 0])));
      const kn = new THREE.Group();
      kn.position.y = -0.38;
      th.add(kn);
      kn.add(part(m, (k) => {
        k.add(0, orb(0.065, 10), GOLD, [0, 0, 0]);
        k.add(0, cyl(0.06, 0.05, 0.34, 10), suit, [0, -0.17, 0]);
        k.add(0, box(0.12, 0.07, 0.22), INK, [0, -0.36, 0.04]);
        k.add(0, box(0.13, 0.02, 0.23), RED, [0, -0.32, 0.04]);
      }));
      return { th, kn, x };
    });
    this.run = this.crouch = this.pounce = this.aim = this.zap = 0;
    this.eyes = this.head.children[0];
  }

  mouth(out) {
    return (this.gun ?? this.head).localToWorld(out.set(0, this.gun ? 0.04 : 0.15, this.gun ? 0.32 : 0.25));
  }

  update(e, dt, t) {
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(0, e.yaw, 0);
    const st = e.state, still = e.stun > 0;
    this.run = damp(this.run, Math.min(1, (e.speed ?? 0) / 6), 8, dt);
    this.crouch = damp(this.crouch, st === 'windup' || still ? 1 : 0, 10, dt);
    this.pounce = damp(this.pounce, st === 'lunge' || st === 'slide' ? 1 : 0, 16, dt);
    // Gun up to shoot: a zapper's volley, or a martian's pot shot as it circles (its gun comes up just before).
    const potShot = st === 'chase' && (e.gunT ?? 9) < 0.45;
    this.aim = damp(this.aim, this.gun && (st === 'windup' || st === 'spit' || potShot) ? 1 : 0, 12, dt);
    this.zap = Math.max(0, this.zap - dt * 5);
    if ((st === 'spit' && e.t < 0.05) || (e.fired ?? 0) !== (this.fired ?? 0)) this.zap = 1;
    this.fired = e.fired ?? 0;
    if (this.zap === 1) this.aim = 1;
    this.ph += dt * (2 + this.run * 11);
    const r = this.run * (1 - this.pounce), c = this.crouch * (1 - this.aim * 0.6), po = this.pounce, ph = this.ph;
    // Bob and lean into the run; crouch to spring; dive with arms out to grab.
    this.hips.position.y = 0.8 - c * 0.18 + Math.abs(Math.sin(ph)) * 0.06 * r - po * 0.1;
    this.hips.rotation.set(r * 0.12 + c * 0.25 + po * 0.7, Math.sin(ph) * 0.15 * r, 0);
    this.chest.rotation.set(r * 0.1 + c * 0.2 - this.aim * 0.2, -Math.sin(ph) * 0.25 * r + this.aim * 0.35, 0);
    this.head.rotation.set(-c * 0.3 - po * 0.6 + this.aim * 0.1, still ? Math.sin(t * 9) * 0.4 : Math.sin(t * 1.3 + e.id) * 0.2 * (1 - r), Math.sin(t * 2 + e.id) * 0.08);
    for (const { sh, el, x, low } of this.arms) {
      const swing = Math.sin(ph + (x > 0 ? Math.PI : 0) + (low ? 0.8 : 0)) * 0.9 * r;
      const aiming = this.gun && x < 0 ? this.aim : 0;
      sh.rotation.set(swing - po * 2.6 - aiming * (1.55 - this.zap * 0.4) - c * 0.4, 0, x * (0.15 + (low ? 0.25 : 0) + c * 0.3 + po * 0.1) - aiming * 0.1);
      el.rotation.set(-0.3 - r * 0.6 - c * 0.5 + po * 0.2 + aiming * 0.25, 0, 0);
    }
    for (const { th, kn, x } of this.legs) {
      const k = ph + (x > 0 ? 0 : Math.PI);
      th.rotation.set(-Math.sin(k) * 0.85 * r - c * 0.7 + po * 0.9, 0, x * c * 0.08);
      kn.rotation.set(Math.max(0, -Math.cos(k)) * 1.3 * r + c * 1.3 + po * 0.3, 0, 0);
    }
    if (this.cape) this.cape.rotation.x = 0.15 + r * 0.6 + po * 0.9 + Math.sin(t * 3 + e.id) * 0.05;
    if (this.muzzle) {
      this.muzzle.material.opacity = Math.max(this.zap, this.aim * step(e.t ?? 0, 0, 0.8) * (0.4 + Math.random() * 0.3) * (st === 'windup' ? 1 : 0));
      this.muzzle.scale.setScalar(0.6 + this.zap * 2.4);
    }
    this.uniforms.uHot.value = 3 + c * 4 + this.aim * 3;
    // Mouth wide in a shriek to strike, chattering while it hunts; eyes blazing.
    const rage = Math.max(this.crouch, po);
    this.jaw.rotation.x = rage * 0.75 + (1 - rage) * Math.max(0, Math.sin(t * 13 + e.id)) * 0.12 * r;
    for (const g of this.glares) {
      g.material.opacity = 0.2 + rage * 0.45 + Math.sin(t * 7 + e.id) * 0.05;
      g.scale.set(1.4 + rage * 0.6, 0.5 + rage * 0.15, 0.3);
    }
  }
}
export class MartianView extends Walker {
  constructor() {
    super({ s: 1.05, gun: true });
  }
}
export class ZapperView extends Walker {
  constructor() {
    super({ s: 1.12, gun: true, cape: true, eye: '#ff5ab8' });
  }
}
export class BruteView extends Walker {
  constructor() {
    super({ s: 1.75, arms: 4, gun: true, skin: { c: '#59b8a0', m: 0, r: 0.5 }, suit: PURPLE, eye: '#ffb03a' });
  }
}

// ── Fliers ────────────────────────────────────────────────────────────────
/** Shared by the fliers: bank into turns, and point where the sim says. */
class Flier extends Machine {
  constructor() {
    super();
    this.bank = 0;
    this.tuck = 0;
    this.lastYaw = null;
  }
  fly(e, dt) {
    this.group.position.set(e.x, e.y, e.z);
    const turn = this.lastYaw === null || dt <= 0 ? 0 : Math.atan2(Math.sin(e.yaw - this.lastYaw), Math.cos(e.yaw - this.lastYaw)) / dt;
    this.lastYaw = e.yaw;
    this.bank = damp(this.bank, clamp(-turn * 0.35, -0.8, 0.8), 5, dt);
    this.tuck = damp(this.tuck, e.state === 'dive' ? 1 : 0, 10, dt);
    this.wind = damp(this.wind ?? 0, e.state === 'windup' ? 1 : 0, 8, dt);
    this.group.rotation.set(-(e.pitch ?? 0), e.yaw, this.bank);
  }
}

export class DroneView extends Flier {
  constructor() {
    super();
    const m = this.mat;
    this.body = part(m, (k) => {
      k.add(0, orb(0.55, 22), CHROME, [0, 0, 0]);
      k.add(0, ring(0.56, 0.06, 28, 6), INK, [0, 0, 0], [H, 0, 0]);
      k.add(0, ring(0.36, 0.08, 22, 8), INK, [0, 0, 0.42]);
      k.add(0, cyl(0.3, 0.3, 0.06, 22), EYE, [0, 0, 0.46], [H, 0, 0]);
      k.add(0, cyl(0.06, 0.1, 0.4, 8), INK, [0, -0.62, 0]);
      for (const a of [0, H, Math.PI, -H]) k.add(0, box(0.9, 0.06, 0.1), HULL_DK, [Math.cos(a) * 0.85, 0.12, Math.sin(a) * 0.85], [0, -a, 0]);
      for (const x of [-1, 1]) k.add(0, cyl(0.015, 0.015, 0.45, 6), INK, [x * 0.2, 0.7, -0.1], [0, 0, x * -0.3]);
    });
    this.group.add(this.body);
    // The eye: a red lens that flares when it dives.
    this.eye = new THREE.Mesh(new THREE.CircleGeometry(0.2, 22), new THREE.MeshBasicMaterial({ color: '#ff2a1a' }));
    this.eye.position.z = 0.5;
    this.body.add(this.eye);
    this.flare = new THREE.Mesh(new THREE.CircleGeometry(0.7, 22), additive('#ff4a2a', 0.4));
    this.flare.position.z = 0.52;
    this.body.add(this.flare);
    this.rotors = [0, H, Math.PI, -H].map((a) => {
      const r = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24).rotateX(-H), additive('#bfe8ff', 0.25));
      r.position.set(Math.cos(a) * 1.25, 0.2, Math.sin(a) * 1.25);
      this.body.add(r);
      const hub = part(m, (k) => k.add(0, cyl(0.1, 0.1, 0.12, 10), CHROME, [0, 0, 0]).add(0, box(0.86, 0.02, 0.06), INK, [0, 0.06, 0]));
      hub.position.copy(r.position);
      this.body.add(hub);
      return hub;
    });
  }
  update(e, dt, t) {
    this.fly(e, dt);
    this.body.position.y = Math.sin(t * 3 + e.id) * 0.12;
    this.body.rotation.x = this.tuck * 0.5 - this.wind * 0.3;
    for (const r of this.rotors) r.rotation.y += dt * 40;
    const hot = this.tuck || this.wind;
    this.flare.material.opacity = 0.25 + hot * 0.75 + Math.sin(t * 20) * 0.05;
    this.flare.scale.setScalar(1 + hot * 0.8);
    this.eye.material.color.set('#ff2a1a').multiplyScalar(1 + hot * 3);
  }
}

export class SaucerView extends Flier {
  constructor() {
    super();
    const m = this.mat;
    this.disc = new THREE.Group();
    this.group.add(this.disc);
    const prof = [[0.01, -0.42], [0.7, -0.4], [1.25, -0.25], [2.05, -0.05], [2.1, 0], [2.05, 0.07], [1.3, 0.24], [0.8, 0.34]];
    this.disc.add(part(m, (k) => {
      k.add(0, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40), HULL, [0, 0, 0]);
      k.add(0, ring(2.08, 0.05, 48, 6), CHROME, [0, 0, 0], [H, 0, 0]);
      k.add(0, ring(1.3, 0.04, 40, 6), HULL_DK, [0, 0.24, 0], [H, 0, 0]);
      k.add(0, cyl(0.55, 0.7, 0.16, 28), HULL_DK, [0, -0.46, 0]);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        k.add(0, cyl(0.03, 0.05, 0.6, 6), INK, [Math.cos(a) * 1.05, -0.55, Math.sin(a) * 1.05], [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]);
        k.add(0, cyl(0.12, 0.14, 0.05, 10), INK, [Math.cos(a) * 1.2, -0.85, Math.sin(a) * 1.2]);
      }
    }));
    // A martian at the wheel under a glass dome.
    const pilot = part(m, (k) => {
      k.add(0, orb(0.3, 18), SKIN, [0, 0.62, 0], [0, 0, 0], [1, 1.15, 0.95]);
      for (const x of [-1, 1]) {
        k.add(0, orb(0.1, 12), EYE, [x * 0.13, 0.65, 0.23], [0, x * 0.35, x * -0.45], [1.25, 0.75, 0.6]);
        k.add(0, orb(0.05, 8), GLOW('#b6ff4a'), [x * 0.15, 1.08, 0]);
        k.add(0, cyl(0.014, 0.014, 0.25, 6), SKIN, [x * 0.1, 0.95, 0], [0, 0, x * -0.3]);
      }
      k.add(0, cyl(0.25, 0.3, 0.3, 14), SUIT, [0, 0.36, 0]);
    });
    this.disc.add(pilot);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.82, 28, 14, 0, Math.PI * 2, 0, H), glassMat);
    dome.position.y = 0.3;
    dome.scale.y = 1.05;
    dome.renderOrder = 3;
    this.disc.add(dome);
    // Running lights round the rim, turning; they all go red when he's about to dive.
    this.lights = new THREE.Group();
    this.lamp = new THREE.MeshBasicMaterial({ color: '#7dffb0' });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), i % 2 ? this.lamp : new THREE.MeshBasicMaterial({ color: '#ffd84a' }));
      l.position.set(Math.cos(a) * 1.7, 0.1, Math.sin(a) * 1.7);
      this.lights.add(l);
    }
    this.disc.add(this.lights);
    this.under = new THREE.Mesh(new THREE.CircleGeometry(0.6, 24).rotateX(H), additive('#8affc8', 0.8));
    this.under.position.y = -0.55;
    this.disc.add(this.under);
    // The tractor beam.
    this.beam = new THREE.Mesh(new THREE.ConeGeometry(1.6, 6, 28, 1, true).translate(0, -3, 0), additive('#8affc8', 0));
    this.beam.position.y = -0.5;
    this.disc.add(this.beam);
  }
  update(e, dt, t) {
    this.fly(e, dt);
    this.disc.position.y = Math.sin(t * 1.8 + e.id) * 0.15;
    // Saucers don't bank like birds: a wobble, and a tilt toward where it's going.
    this.disc.rotation.set(Math.sin(t * 2.2 + e.id) * 0.06 + this.tuck * 0.35, 0, Math.sin(t * 1.7) * 0.06);
    this.lights.rotation.y += dt * (2 + this.wind * 6);
    const hot = Math.max(this.wind, this.tuck);
    this.lamp.color.set(hot > 0.3 ? '#ff3a2a' : '#7dffb0');
    this.beam.material.opacity = hot * (0.22 + Math.sin(t * 25) * 0.05);
    this.beam.scale.set(1, 0.4 + hot * 0.6, 1);
    this.under.material.opacity = 0.6 + hot * 0.4;
  }
}

// ── The Tripod ────────────────────────────────────────────────────────────
const TRI = { hip: 1.5, reach: 3.9, thigh: 3.1, shin: 3.6, body: 4.4 };
const _a = V(), _b = V(), _c = V(), _u = V(), _w = V(), _up = V(0, 1, 0);
/** A rod from p to q (in its parent's space); the geometry is 1 long along y, centred. */
function rod(m, p, q) {
  m.position.copy(p).add(q).multiplyScalar(0.5);
  _u.subVectors(q, p);
  const len = _u.length();
  m.quaternion.setFromUnitVectors(_up, _u.divideScalar(len || 1));
  m.scale.set(1, len, 1);
}

export class TripodView extends Machine {
  constructor() {
    super({ hot: 3.5 });
    const m = this.mat;
    this.body = new THREE.Group();
    this.group.add(this.body);
    // The hood: a heavy dome, ribbed, with plates and vents, and a skirt of plating underneath.
    const hood = [[0.01, 1.35], [0.9, 1.25], [1.6, 0.95], [2.15, 0.45], [2.35, 0], [2.2, -0.35], [1.6, -0.7], [0.7, -0.9], [0.01, -0.95]];
    this.body.add(part(m, (k) => {
      k.add(0, new THREE.LatheGeometry(hood.map(([r, y]) => new THREE.Vector2(r, y)), 48), HULL, [0, 0, 0]);
      k.add(0, ring(2.34, 0.09, 48, 6), HULL_DK, [0, 0, 0], [H, 0, 0]);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        k.add(0, box(0.12, 1.25, 0.12), HULL_DK, [Math.sin(a) * 1.75, 0.7, Math.cos(a) * 1.75], [Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55]);
      }
      // Vents glowing red down the back.
      for (let i = 0; i < 4; i++) k.add(0, box(0.7, 0.07, 0.1), GLOW('#ff3a1a'), [0, 0.55 - i * 0.18, -2.05 + i * 0.05], [-0.45, 0, 0]);
      // The heat-ray housing at the front: a cowl and a big lens.
      k.add(0, cyl(0.55, 0.7, 0.8, 22), HULL_DK, [0, -0.05, 2.15], [H, 0, 0]);
      k.add(0, ring(0.5, 0.08, 24, 6), CHROME, [0, -0.05, 2.56]);
      // Smaller eyes either side.
      for (const x of [-1, 1]) k.add(0, orb(0.16, 10), GLOW('#ff4a2a'), [x * 1.05, 0.25, 1.95]);
      // Hip sockets underneath.
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
        k.add(0, orb(0.45, 14), HULL_DK, [Math.sin(a) * TRI.hip, -0.8, Math.cos(a) * TRI.hip]);
      }
    }));
    this.lens = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), new THREE.MeshBasicMaterial({ color: '#ff3a1a' }));
    this.lens.position.set(0, -0.05, 2.57);
    this.body.add(this.lens);
    this.glare = new THREE.Mesh(new THREE.CircleGeometry(0.9, 28), additive('#ff5a2a', 0.3));
    this.glare.position.set(0, -0.05, 2.6);
    this.body.add(this.glare);
    // Legs: thigh and shin rods with knee balls and pointed feet, placed each frame.
    const legPart = (r0, r1, mat) => {
      const g = new THREE.CylinderGeometry(r1, r0, 1, 12).translate(0, 0, 0);
      const mesh = part(mat, (k) => k.add(0, g, HULL, [0, 0, 0]));
      this.group.add(mesh);
      return mesh;
    };
    this.legs = [0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
      const knee = part(m, (k) => k.add(0, orb(0.38, 14), HULL_DK, [0, 0, 0]).add(0, ring(0.38, 0.06, 18, 6), CHROME, [0, 0, 0]));
      const foot = part(m, (k) => k.add(0, new THREE.ConeGeometry(0.4, 0.9, 10), HULL_DK, [0, 0.45, 0], [Math.PI, 0, 0]).add(0, ring(0.42, 0.08, 16, 6), CHROME, [0, 0.85, 0], [H, 0, 0]));
      this.group.add(knee, foot);
      return { a, thigh: legPart(0.26, 0.2, m), shin: legPart(0.22, 0.13, m), knee, foot, at: null, from: V(), to: V(), t: 1 };
    });
    // Two whip-like tentacles hanging under the hood.
    this.arms = [-1, 1].map((x) => {
      const root = new THREE.Group();
      root.position.set(x * 0.9, -0.85, 1.2);
      this.body.add(root);
      const links = [];
      let parent = root;
      for (let i = 0; i < 8; i++) {
        const l = new THREE.Group();
        l.position.y = i ? -0.42 : 0;
        l.add(part(m, (k) => k.add(0, cyl(0.12 - i * 0.011, 0.13 - i * 0.011, 0.42, 8), i % 2 ? HULL : HULL_DK, [0, -0.21, 0])));
        parent.add(l);
        links.push(l);
        parent = l;
      }
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff5a2a' }));
      tip.position.y = -0.45;
      parent.add(tip);
      return { root, links, x };
    });
    this.lift = TRI.body;
    this.low = this.rear = this.daze = this.swing = 0;
  }
  /** The heat-ray lens: the trumpet and the stomp come from here. */
  mouth(out) {
    return this.lens.localToWorld(out.set(0, 0, 0.2));
  }
  update(e, dt, t) {
    const st = e.state, g = this.group;
    g.position.set(e.x, e.y, e.z);
    g.rotation.set(0, e.yaw, 0);
    const charging = st === 'charge';
    this.low = damp(this.low, st === 'scrape' || charging ? 1 : 0, 6, dt);
    this.rear = damp(this.rear, st === 'rear' ? step(e.t, 0, MAMMOTH.rear * 0.7) : 0, st === 'stomp' ? 22 : 7, dt);
    this.daze = damp(this.daze, st === 'tired' ? 1 : 0, 5, dt);
    this.swing = st === 'tusk' ? Math.sin(step(e.t, 0.2, MAMMOTH.tusk + 0.15) * Math.PI) * (e.t < MAMMOTH.tusk ? -0.6 : 1) : damp(this.swing, 0, 6, dt);
    const { low, rear, daze, swing } = this;
    // Up high to rear, crouched to charge, slumped when it's worn out.
    this.lift = TRI.body + rear * 2.6 - low * 0.9 - daze * 1.3 + Math.sin(t * 1.4) * 0.08;
    this.body.position.y = this.lift;
    this.body.rotation.set(-rear * 0.35 + low * 0.18 + daze * 0.15, swing * 0.5, daze * Math.sin(t * 2.3) * 0.12);
    this.body.updateWorldMatrix(true, false);
    // Feet: each stays put on the ground until the body has gone too far from it, then steps.
    const sx = Math.sin(e.yaw), cz = Math.cos(e.yaw);
    const stride = charging ? 1.3 : 2.4, quick = charging ? 0.22 : 0.42;
    const stepping = this.legs.some((l) => l.t < 1);
    for (const l of this.legs) {
      const ox = Math.sin(l.a) * TRI.reach, oz = Math.cos(l.a) * TRI.reach;
      const want = _a.set(e.x + ox * cz + oz * sx, e.y, e.z - ox * sx + oz * cz);
      if (!l.at) l.at = want.clone();
      if (l.t >= 1 && !stepping && l.at.distanceTo(want) > stride) {
        l.from.copy(l.at);
        l.to.copy(want).addScaledVector(_b.set(want.x - l.at.x, 0, want.z - l.at.z).normalize(), stride * 0.4);
        l.t = 0;
      }
      if (l.t < 1) {
        l.t = Math.min(1, l.t + dt / quick);
        l.at.lerpVectors(l.from, l.to, step(l.t, 0, 1));
        l.at.y = e.y + Math.sin(l.t * Math.PI) * (charging ? 0.9 : 1.6);
        if (l.t === 1) this.landed = (this.landed ?? 0) + 1;
      }
      // In the group's space: hip on the body, foot on the ground, knee up and out between them.
      const hip = this.body.localToWorld(_a.set(Math.sin(l.a) * TRI.hip, -0.8, Math.cos(l.a) * TRI.hip));
      g.worldToLocal(hip);
      const foot = g.worldToLocal(_b.copy(l.at));
      const d = Math.min(hip.distanceTo(foot), TRI.thigh + TRI.shin - 0.01);
      _u.subVectors(foot, hip).normalize();
      _w.set(Math.sin(l.a), 1.4, Math.cos(l.a)).normalize();
      _w.addScaledVector(_u, -_w.dot(_u)).normalize();
      const along = (TRI.thigh ** 2 - TRI.shin ** 2 + d * d) / (2 * d), up = Math.sqrt(Math.max(0, TRI.thigh ** 2 - along ** 2));
      const knee = _c.copy(hip).addScaledVector(_u, along).addScaledVector(_w, up);
      rod(l.thigh, hip, knee);
      l.knee.position.copy(knee);
      rod(l.shin, knee, foot);
      l.foot.position.copy(foot);
    }
    // Tentacles sway, curl up to rear, and lash out in a swing.
    for (const { links, x } of this.arms) {
      links.forEach((l, i) => {
        const k = i / links.length;
        const lash = swing * x > 0 ? swing * x : 0;
        l.rotation.set(Math.sin(t * 1.8 - i * 0.5 + x) * 0.18 + rear * 0.25 - lash * 0.35 - low * 0.1, 0, x * (0.08 + Math.sin(t * 1.3 - i * 0.6) * 0.1 * (1 - k) + lash * 0.3));
      });
    }
    // The eye burns brighter as it gets angry, and when it charges.
    const anger = 0.5 + low + rear + (e.hp < e.maxHp / 2 ? 0.6 : 0);
    this.lens.material.color.set('#ff3a1a').multiplyScalar(1 + anger * 1.5 + Math.sin(t * 12) * 0.2);
    this.glare.material.opacity = 0.08 + anger * 0.1 * (1 - daze);
    this.glare.scale.setScalar(0.7 + anger * 0.4);
    this.uniforms.uHot.value = 2 + anger * 2;
  }
}

export const SKINS = { drone: DroneView, saucer: SaucerView, martian: MartianView, zapper: ZapperView, brute: BruteView, tripod: TripodView };
