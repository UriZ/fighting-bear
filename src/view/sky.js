// The sky level: the sea plane, his flying helmet and scarf, and everything with wings.
import * as THREE from 'three';
import { ball, both, limb, sculpt } from './sculpt.js';
import { Rig } from './rig.js';
import { SwimmerView, spineBones } from './beasts.js';
import { Kit, STEEL, box, cyl, hardMaterial, orb, ring, thorn } from './arctic.js';
import { glow, wetMaterial } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, lerp } = THREE.MathUtils;
const H = Math.PI / 2;
const memo = {};
const once = (k, f) => (memo[k] ??= f());

// ── The sea plane ─────────────────────────────────────────────────────────
/** How far the cockpit floor sits above the bottom of the floats. */
export const PLANE_LIFT = 1.05;
const RED = { c: '#b3141c', m: 0.25, r: 0.3 }, CREAM = { c: '#efe3c4', m: 0.05, r: 0.4 }, CHROME = { c: '#d9dde3', m: 0.95, r: 0.18 };
const LEATHER = { c: '#5a3218', m: 0, r: 0.6 }, INK = { c: '#1a1414', m: 0.2, r: 0.5 };

/** Where the turret's swivel sits on the plane. */
export const TURRET = { y: 1.42, z: 1.2 };

/** Nose at +Z, the cockpit floor at y = 0. `userData.prop` spins; `userData.grips` are where his paws hold on. */
export function createSeaplane() {
  const k = new Kit();
  // The body: round at the cockpit, tapering to the tail.
  const prof = [[0.05, -4.3], [0.2, -4.1], [0.34, -3], [0.5, -1.6], [0.66, -0.3], [0.7, 0.8], [0.68, 1.8], [0.62, 2.4], [0.5, 2.6]];
  const body = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 28).rotateX(H);
  k.add(0, body, RED, [0, 0.6, 0], [0, 0, 0], [1, 0.92, 1]);
  k.add(0, box(0.06, 0.08, 5.5), CREAM, [0.64, 0.66, -1.2]).add(0, box(0.06, 0.08, 5.5), CREAM, [-0.64, 0.66, -1.2]);
  // Cockpit rim, windscreen and a little dashboard.
  k.add(0, ring(0.62, 0.09, 26, 8), LEATHER, [0, 1.2, 0.05], [H, 0, 0], [1, 1.25, 1]);
  k.add(0, box(0.8, 0.2, 0.12), INK, [0, 1.12, 0.62], [-0.4, 0, 0]);
  for (const x of [-0.2, 0, 0.2]) k.add(0, cyl(0.06, 0.06, 0.02, 12), { c: '#ffd36a', e: 1 }, [x, 1.17, 0.57], [H - 0.4, 0, 0]);
  // Engine: a round cowl with chrome stacks.
  k.add(0, cyl(0.66, 0.6, 0.55, 26, true), INK, [0, 0.6, 2.35], [H, 0, 0]);
  k.add(0, ring(0.64, 0.05, 26, 6), CHROME, [0, 0.6, 2.62]);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    k.add(0, cyl(0.07, 0.09, 0.4, 8), STEEL, [Math.cos(a) * 0.42, 0.6 + Math.sin(a) * 0.42, 2.45], [H, 0, 0]);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.add(0, cyl(0.05, 0.06, 0.35, 8), CHROME, [s * 0.68, 0.45 + i * 0.12, 1.9 - i * 0.18], [0, 0, s * 1.2]);
  // Low wings with a little dihedral, red tips and a paw print on top.
  for (const s of [-1, 1]) {
    k.add(0, box(5, 0.14, 1.7), CREAM, [s * 2.9, 0.3 + 0.12, 0.45], [0, 0, s * 0.05]);
    k.add(0, orb(0.85, 14), CREAM, [s * 5.35, 0.54, 0.45], [0, 0, s * 0.05], [0.4, 0.085, 1]);
    k.add(0, box(1.1, 0.15, 1.72), RED, [s * 4.85, 0.53, 0.45], [0, 0, s * 0.05]);
    k.add(0, box(0.5, 0.15, 1.72), RED, [s * 1.2, 0.33, 0.45]);
    // Paw: a big pad and four toes.
    const px = s * 3.2;
    k.add(0, cyl(0.38, 0.38, 0.02, 20), INK, [px, 0.58, 0.32], [0, 0, s * 0.05], [1, 1, 0.85]);
    for (let t = 0; t < 4; t++) k.add(0, cyl(0.15, 0.15, 0.02, 14), INK, [px + (t - 1.5) * 0.3, 0.585, 0.82 + Math.abs(t - 1.5) * -0.08], [0, 0, s * 0.05]);
    // Floats on struts.
    k.add(0, new THREE.CapsuleGeometry(0.3, 3.6, 8, 16), CREAM, [s * 1.55, -0.72, 0.3], [H, 0, 0], [1, 0.85, 1]);
    k.add(0, box(0.08, 0.1, 3.4), RED, [s * 1.55, -0.6, 0.3]);
    k.add(0, cyl(0.12, 0.3, 0.5, 12), CREAM, [s * 1.55, -0.62, 2.25], [H + 0.25, 0, 0]);
    for (const z of [-0.2, 1.0]) k.add(0, cyl(0.045, 0.045, 1.05, 8), STEEL, [s * 1.55, -0.12, z], [0, 0, 0]);
    // Exhaust flames glow at the stacks.
    k.add(0, orb(0.06, 8), { c: '#ff8a3c', e: 1 }, [s * 0.83, 0.47, 1.78]);
  }
  // The turret's ring mount, bolted on top of the nose in front of the cockpit.
  k.add(0, ring(0.36, 0.06, 28, 8), STEEL, [0, TURRET.y - 0.05, TURRET.z], [H, 0, 0]);
  k.add(0, cyl(0.38, 0.42, 0.14, 24), INK, [0, TURRET.y - 0.12, TURRET.z]);
  // Tail: a red fin and the tailplane.
  k.add(0, box(3.2, 0.1, 0.95), CREAM, [0, 0.75, -3.75]);
  k.add(0, box(0.8, 0.11, 0.96), RED, [1.2, 0.75, -3.75]).add(0, box(0.8, 0.11, 0.96), RED, [-1.2, 0.75, -3.75]);
  const fin = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.3, 0), new THREE.Vector2(0.45, 0.95), new THREE.Vector2(0.05, 0.9)]);
  k.add(0, new THREE.ExtrudeGeometry(fin, { depth: 0.1, bevelEnabled: false }).rotateY(-H).translate(0.05, 0, 0), RED, [0, 0.8, -4.25]);
  k.add(0, box(0.12, 0.2, 0.3), CREAM, [0, 1.62, -4.1]);
  const h = hardMaterial({ hot: 2.4, core: 3, frost: 0.04 });
  h.material.side = THREE.DoubleSide;
  const g = new THREE.Group(), m = new THREE.Mesh(k.build(), h.material);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  // The propeller: a spinner, three blades, and a blur once it's up to speed.
  const prop = new THREE.Group();
  prop.position.set(0, 0.6, 2.7);
  const blade = new THREE.MeshStandardMaterial({ color: '#2a2220', roughness: 0.45, metalness: 0.3 });
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 18).rotateX(H), new THREE.MeshStandardMaterial({ color: '#d9dde3', roughness: 0.15, metalness: 1 }));
  spinner.position.z = 0.22;
  prop.add(spinner);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.04), blade);
    b.geometry.translate(0, 0.62, 0);
    b.rotation.set(0, 0.25, (i / 3) * Math.PI * 2);
    prop.add(b);
  }
  const blur = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshBasicMaterial({ color: '#d8d0c4', transparent: true, opacity: 0, depthWrite: false }));
  blur.position.z = 0.05;
  prop.add(blur);
  g.add(prop);
  const turret = createTurret();
  turret.position.set(0, TURRET.y, TURRET.z);
  g.add(turret);
  g.userData = { keep: true, uniforms: h.uniforms, prop, blur, grips: { L: V(0.42, 1.3, 0.5), R: V(-0.42, 1.3, 0.5) }, spin: 0, turret };
  return g;
}

/**
 * The machine gun turret: a yoke that swings round (`yaw`), the gun that tips in it (`gun`),
 * spade grips for his paws at the back and an iron ring sight on top. `userData.muzzle` and `grips` are in the gun's space.
 */
export function createTurret() {
  const k = new Kit(), y = new Kit();
  // The yoke: a turntable and two cheeks holding the gun's trunnions.
  y.add(0, cyl(0.3, 0.3, 0.08, 24), STEEL, [0, 0.02, 0]);
  for (const s of [-1, 1]) y.add(0, box(0.05, 0.3, 0.22), INK, [s * 0.15, 0.18, 0]);
  // The gun, pivoting at its middle: breech, slotted cooling jacket, barrel, flash hider.
  k.add(0, box(0.2, 0.22, 0.62), INK, [0, 0, -0.12]);
  k.add(0, box(0.22, 0.05, 0.5), STEEL, [0, 0.13, -0.12]);
  k.add(0, cyl(0.035, 0.035, 0.26, 8), STEEL, [0, 0, 0], [0, 0, H]);
  k.add(0, cyl(0.1, 0.1, 0.8, 14), STEEL, [0, 0, 0.6], [H, 0, 0]);
  for (let i = 0; i < 6; i++) k.add(0, ring(0.105, 0.018, 14, 4), INK, [0, 0, 0.27 + i * 0.13]);
  k.add(0, cyl(0.04, 0.04, 0.55, 8), STEEL, [0, 0, 1.25], [H, 0, 0]);
  k.add(0, cyl(0.065, 0.05, 0.14, 10), INK, [0, 0, 1.55], [H, 0, 0]);
  // An ammunition drum on the side.
  k.add(0, cyl(0.2, 0.2, 0.1, 20), { c: '#3d4a2f', m: 0.4, r: 0.5 }, [0.17, 0.05, -0.05], [0, 0, H]);
  // Spade grips at the back, one for each paw, with a thumb trigger between.
  for (const s of [-1, 1]) {
    k.add(0, box(0.04, 0.05, 0.24), INK, [s * 0.09, 0, -0.52]);
    k.add(0, cyl(0.035, 0.035, 0.2, 8), LEATHER, [s * 0.13, -0.02, -0.62]);
  }
  k.add(0, box(0.22, 0.04, 0.04), INK, [0, 0.02, -0.62]);
  // The iron ring sight: a big ring with spokes to a little one, on a post above the barrel, and a bead at the muzzle.
  const SY = 0.36, SZ = 0.72;
  k.add(0, box(0.03, SY - 0.1, 0.03), INK, [0, (SY + 0.1) / 2, SZ]);
  k.add(0, ring(0.26, 0.016, 32, 4), INK, [0, SY, SZ]);
  k.add(0, ring(0.09, 0.012, 20, 4), INK, [0, SY, SZ]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    k.add(0, box(0.012, 0.17, 0.012), INK, [Math.cos(a) * 0.175, SY + Math.sin(a) * 0.175, SZ], [0, 0, a + H]);
  }
  k.add(0, box(0.02, 0.2, 0.02), INK, [0, 0.1, 1.5]);
  k.add(0, orb(0.025, 8), { c: '#ffd36a', e: 0.6 }, [0, 0.2, 1.5]);
  const mat = hardMaterial({ hot: 2, core: 2, frost: 0.02 });
  const yaw = new THREE.Group(), gun = new THREE.Group();
  yaw.add(new THREE.Mesh(y.build(), mat.material));
  gun.position.y = 0.26;
  gun.add(new THREE.Mesh(k.build(), mat.material));
  yaw.add(gun);
  // Flame at the muzzle, shown for a moment with each round.
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffc45a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.12 : 0.4;
    star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const flash = new THREE.Group();
  flash.position.z = 1.66;
  flash.add(new THREE.Mesh(new THREE.ShapeGeometry(star), flameMat));
  flash.add(new THREE.Mesh(new THREE.ConeGeometry(0.17, 1, 8, 1, true).rotateX(H).translate(0, 0, 0.45), flameMat));
  flash.visible = false;
  gun.add(flash);
  const t = new THREE.Group();
  t.add(yaw);
  for (const m of [yaw.children[0], gun.children[0]]) m.castShadow = true;
  t.userData = { yaw, gun, flash, flashT: 0, muzzle: V(0, 0, 1.66), grips: { L: V(0.13, -0.02, -0.62), R: V(-0.13, -0.02, -0.62) } };
  return t;
}

/** Turn the propeller: `power` 0 is idling, 1 flat out. */
export function spinProp(plane, power, dt) {
  const u = plane.userData;
  if (u.burn) return u.burn(plane, power, dt);
  u.spin += dt * (8 + power * 70);
  u.prop.rotation.z = u.spin;
  u.blur.material.opacity = Math.min(0.32, power * 0.4);
  u.prop.children.slice(1, 4).forEach((b) => (b.visible = power < 0.7));
}

// ── Flying helmet and scarf ───────────────────────────────────────────────
/** A leather helmet with goggles on top, for the head bone. Placed to fit his head in model space. */
export function createHelmet() {
  const k = new Kit();
  const cap = new THREE.SphereGeometry(0.36, 28, 16, 0, Math.PI * 2, 0, 1.72);
  k.add(0, cap, LEATHER, [0, 2.47, 0.33], [-0.2, 0, 0], [1.0, 0.92, 1.06]);
  // Stitched seam over the top, and a fleece edge.
  k.add(0, ring(0.355, 0.012, 28, 4), { c: '#2c170a', m: 0, r: 0.7 }, [0, 2.47, 0.33], [0, H, 0.2]);
  k.add(0, ring(0.35, 0.035, 30, 6), { c: '#e9dcc0', m: 0, r: 0.95 }, [0, 2.41, 0.34], [H - 0.2, 0, 0], [1.03, 1.1, 1]);
  for (const s of [-1, 1]) {
    // Ear flaps and the chin strap.
    k.add(0, orb(0.15, 14), LEATHER, [s * 0.31, 2.3, 0.33], [0, 0, s * 0.15], [0.35, 1.1, 0.85]);
    k.add(0, box(0.03, 0.26, 0.05), LEATHER, [s * 0.27, 2.12, 0.42], [0.4, 0, s * -0.4]);
    // Goggles pushed up on the forehead.
    k.add(0, cyl(0.1, 0.1, 0.07, 18), { c: '#b08a3a', m: 0.9, r: 0.25 }, [s * 0.12, 2.73, 0.58], [H + 0.75, 0, 0]);
    k.add(0, cyl(0.082, 0.082, 0.075, 18), { c: '#7fd4ff', m: 0.6, r: 0.05 }, [s * 0.12, 2.735, 0.585], [H + 0.75, 0, 0]);
  }
  k.add(0, box(0.06, 0.03, 0.05), { c: '#b08a3a', m: 0.9, r: 0.25 }, [0, 2.73, 0.6], [0.75, 0, 0]);
  k.add(0, ring(0.35, 0.025, 30, 5), { c: '#3a2a1c', m: 0, r: 0.6 }, [0, 2.6, 0.33], [H - 0.75, 0, 0], [1.02, 1.05, 1]);
  const m = new THREE.Mesh(k.build(), hardMaterial({ hot: 1, core: 1, frost: 0 }).material);
  m.castShadow = true;
  return m;
}

/** The scarf: a knot round his neck and two long ends that stream out behind in the wind. */
export class Scarf {
  constructor() {
    this.group = new THREE.Group();
    const wool = new THREE.MeshStandardMaterial({ color: '#d8141e', roughness: 0.85, side: THREE.DoubleSide });
    this.material = wool;
    // Round the neck, tilted with it, so it sits low at the front and high at the back.
    const knot = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.105, 10, 28), wool);
    knot.rotation.x = H + 0.53;
    knot.position.set(0, 2.04, 0.15);
    knot.castShadow = true;
    this.knot = knot;
    this.group.add(knot);
    this.N = 14;
    this.tails = [0, 1].map((i) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.N + 1) * 2 * 3), 3));
      const idx = [];
      for (let j = 0; j < this.N; j++) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, wool);
      m.frustumCulled = false;
      m.castShadow = true;
      m.userData = { len: i ? 1.25 : 1.6, side: i ? -1 : 1, ph: i * 1.9 };
      this.group.add(m);
      return m;
    });
    this.wind = 0;
  }
  /** `wind` 0 hangs down, 1 streams straight back and flaps hard; `flat` how far (in radians) he lies on his front. Positions are in the chest bone's model space. */
  update(dt, t, wind, flat = 0) {
    this.wind = damp(this.wind, wind, 3, dt);
    const w = this.wind;
    for (const m of this.tails) {
      const { len, side, ph } = m.userData, a = m.geometry.attributes.position;
      let x = side * 0.12, y = 2.22, z = -0.2;
      for (let j = 0; j <= this.N; j++) {
        const u = j / this.N, step = len / this.N;
        // From hanging to streaming, with a ripple that grows towards the end.
        const flap = Math.sin(t * (5 + w * 13) - u * 7 + ph) * (0.05 + w * 0.22) * u;
        const b0 = lerp(0.25, 1, w), d0 = lerp(1, 0.12, w), c = Math.cos(flat), q = Math.sin(flat);
        const back = b0 * c - d0 * q * 0.25, down = d0 * c + b0 * q;
        if (j) {
          x += side * step * 0.12 * (1 - w) + Math.sin(t * 3.1 + u * 4 + ph) * 0.02 * w;
          y -= step * down;
          z -= step * back;
        }
        const half = 0.09 + u * 0.025;
        a.setXYZ(j * 2, x - half, y + flap, z);
        a.setXYZ(j * 2 + 1, x + half, y + flap * 1.1, z);
      }
      a.needsUpdate = true;
      m.geometry.computeVertexNormals();
    }
  }
}

// ── Gulls, eagles and the Thunder Eagle ───────────────────────────────────
const BIRD_BONES = [
  { name: 'body', pos: [0, 0, 0] },
  { name: 'head', parent: 'body', pos: [0, 0.12, 0.4] },
  { name: 'tail', parent: 'body', pos: [0, 0.03, -0.32] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [
      { name: `wing${s}`, parent: 'body', pos: [0.14 * x, 0.08, 0.06] },
      { name: `tip${s}`, parent: `wing${s}`, pos: [0.8 * x, 0.12, 0.0] },
      { name: `foot${s}`, parent: 'body', pos: [0.09 * x, -0.12, -0.08] },
    ];
  }),
];
const LOOK = {
  gull: { body: '#eef0f2', back: '#b9c1ca', tip: '#14161a', head: '#f6f7f8', beak: '#f2c21b', brow: '#4b525c', eye: '#ff2a1c', scale: 0.85 },
  eagle: { body: '#3a2314', back: '#2a170c', tip: '#120b06', head: '#f1ece2', beak: '#f0b01a', brow: '#24160c', eye: '#ffb21c', scale: 1.45 },
  roc: { body: '#3b3550', back: '#24203a', tip: '#0b090e', head: '#e8e2ef', beak: '#e7a414', brow: '#121016', eye: '#7fe8ff', scale: 5.6 },
};
function birdShapes(type) {
  const c = LOOK[type], big = type !== 'gull';
  const list = [
    limb('body', [0, -0.01, -0.28], [0, 0.04, 0.28], 0.15, 0.19, { color: c.back }),
    ball('body', [0, -0.05, 0.12], [0.165, 0.16, 0.24], { color: c.body }),
    limb('body', [0, 0.06, 0.3], [0, 0.13, 0.42], 0.15, 0.12, { color: c.head }),
    ball('head', [0, 0.16, 0.47], [0.125, 0.12, 0.15], { color: c.head }),
    // Hooked beak.
    limb('head', [0, 0.15, 0.56], [0, 0.12, big ? 0.74 : 0.76], 0.055, 0.03, { color: c.beak, k: 0.03 }),
    limb('head', [0, 0.12, big ? 0.73 : 0.75], [0, 0.07, big ? 0.77 : 0.78], 0.03, 0.012, { color: c.beak, k: 0.015 }),
    // Angry brows.
    ...both(limb('head', [0.02, 0.24, 0.56], [0.12, 0.2, 0.5], 0.03, 0.02, { color: c.brow, k: 0.02 })),
    // Wings: inner and outer, flat.
    ...both(limb('wingL', [0.1, 0.08, 0.06], [0.82, 0.12, -0.02], 0.2, 0.17, { color: c.back, squash: [1, 0.16, 1], k: 0.05 })),
    ...both(limb('tipL', [0.8, 0.12, -0.02], [1.55, 0.12, -0.22], 0.17, 0.05, { color: c.tip, squash: [1, 0.14, 1], k: 0.04 })),
    limb('tail', [0, 0.03, -0.28], [0, 0.05, -0.66], 0.09, 0.15, { color: c.back, squash: [1, 0.22, 1], k: 0.04 }),
    ...both(limb('footL', [0.08, -0.12, -0.08], [0.09, -0.2, -0.24], 0.04, 0.03, { color: c.beak, k: 0.02 })),
  ];
  // Eagles fan their primaries like fingers.
  if (big) for (let i = 0; i < 5; i++) list.push(...both(limb('tipL', [1.25, 0.12, -0.05 - i * 0.05], [1.72 + Math.sin(i) * 0.05, 0.12, 0.08 - i * 0.12], 0.05, 0.025, { color: c.tip, squash: [1, 0.3, 1], k: 0.02 })));
  return list;
}
const birdGeo = (type) => once(`bird-${type}`, () => sculpt(birdShapes(type), BIRD_BONES, { cell: 0.03, blend: 0.07, soft: 0.06, pad: 0.1 }));

export class BirdView {
  constructor({ type }) {
    this.type = type;
    const c = LOOK[type];
    const rig = (this.rig = new Rig(BIRD_BONES));
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    rig.group.scale.setScalar(c.scale);
    this.group.add(rig.group);
    const wet = wetMaterial({ rim: type === 'roc' ? '#9fd8ff' : '#ffe2c0', rimPower: 0.35, roughness: 0.75 });
    this.uniforms = wet.uniforms;
    rig.skin(birdGeo(type), wet.material, { warm: true });
    this.eye = glow(c.eye, 3);
    for (const x of [-1, 1]) rig.attach('head', new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), this.eye), [0.085 * x, 0.19, 0.55]);
    if (type !== 'gull') {
      // Steel talons.
      for (const x of [-1, 1]) for (let i = 0; i < 3; i++) rig.attach(`foot${x > 0 ? 'L' : 'R'}`, new THREE.Mesh(thorn(0.018, 0.12, [(i - 1) * 0.3, -0.6, 0.8], 5), new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.9, roughness: 0.25 })), [0.09 * x + (i - 1) * 0.02, -0.21, -0.22]);
    }
    if (type === 'roc') {
      // A crown of iron spikes and a storm burning in his chest.
      const iron = new THREE.MeshStandardMaterial({ color: '#3a3f4a', metalness: 0.85, roughness: 0.3 });
      for (let i = 0; i < 5; i++) rig.attach('head', new THREE.Mesh(thorn(0.02, 0.16 - Math.abs(i - 2) * 0.025, [(i - 2) * 0.25, 1, -0.5], 5), iron), [(i - 2) * 0.04, 0.26, 0.44 - Math.abs(i - 2) * 0.02]);
      this.core = glow('#7fe8ff', 4);
      rig.attach('body', new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), this.core), [0, -0.06, 0.34]);
      // Lightning along the leading edge of each wing.
      for (const x of [-1, 1]) {
        const s = x > 0 ? 'L' : 'R';
        rig.attach(`wing${s}`, new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.015, 0.025), this.core), [0.48 * x, 0.12, 0.14]);
        rig.attach(`tip${s}`, new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.015, 0.025), this.core), [1.18 * x, 0.13, 0.07]).rotation.y = x * 0.25;
      }
    }
    rig.compact();
    this.ph = Math.random() * 6;
    this.bank = 0;
    this.tuck = 0;
    this.raise = 0;
    this.lastYaw = null;
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state;
    this.group.position.set(e.x, e.y, e.z);
    const turn = this.lastYaw === null || dt <= 0 ? 0 : Math.atan2(Math.sin(e.yaw - this.lastYaw), Math.cos(e.yaw - this.lastYaw)) / dt;
    this.lastYaw = e.yaw;
    this.bank = damp(this.bank, THREE.MathUtils.clamp(-turn * 0.35, -0.9, 0.9), 5, dt);
    const diving = st === 'dive', winding = st === 'windup' || st === 'feathers' || st === 'gust';
    this.tuck = damp(this.tuck, diving ? 1 : 0, 10, dt);
    this.raise = damp(this.raise, winding ? 1 : 0, 8, dt);
    this.group.rotation.set(-(e.pitch ?? 0), e.yaw, this.bank);
    // Flap, with a glide now and then; faster and bigger when winding up.
    const rate = this.type === 'roc' ? 4.5 : this.type === 'eagle' ? 6 : 9;
    this.ph += dt * rate * (1 + this.raise * 0.8 + (e.shock > 0 ? -0.6 : 0));
    const glide = st === 'circle' ? Math.max(0, Math.sin(t * 0.7 + e.id) - 0.3) : 0;
    const flap = Math.sin(this.ph) * (0.75 - glide * 0.6) * (1 - this.tuck) + this.raise * 0.55;
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      b[`wing${s}`].rotation.set(0, x * this.tuck * 1.1, x * flap);
      b[`tip${s}`].rotation.set(0, x * this.tuck * 0.6, x * (Math.sin(this.ph - 0.7) * 0.4 * (1 - this.tuck) - this.tuck * 0.3));
      b[`foot${s}`].rotation.x = this.tuck * -1.1 + this.raise * -0.4;
    }
    b.tail.rotation.x = -this.raise * 0.3 + Math.sin(this.ph * 0.5) * 0.05;
    b.head.rotation.set(this.tuck * -0.3 + this.raise * 0.25, Math.sin(t * 2 + e.id) * 0.15 * (1 - this.raise), 0);
    this.eye.color.set(LOOK[this.type].eye).multiplyScalar(winding || diving ? 9 : 3);
    if (this.core) this.core.color.set('#7fe8ff').multiplyScalar(3 + this.raise * 6 + Math.sin(t * 9) * 1.2);
  }
}

// ── Flying fish ───────────────────────────────────────────────────────────
const FISH_L = 0.9;
const BLUE = '#1f5fb8', SILVER = '#d9e4ee', FIN = '#4bc0ff';
const fishShapes = [
  limb('body', [0, 0, 0.42], [0, 0, 0.05], 0.1, 0.13, { color: BLUE }),
  limb('mid', [0, 0, 0.05], [0, 0, -0.3], 0.13, 0.08, { color: BLUE }),
  limb('rear', [0, 0, -0.3], [0, 0, -0.62], 0.08, 0.03, { color: BLUE }),
  ball('body', [0, -0.05, 0.2], [0.09, 0.07, 0.25], { color: SILVER }),
  limb('head', [0, 0, 0.42], [0, -0.01, 0.6], 0.1, 0.04, { color: BLUE }),
  ...both(limb('finL', [0.08, 0, 0.28], [0.62, 0.03, 0.02], 0.1, 0.14, { color: FIN, squash: [1, 0.1, 1], k: 0.05 })),
  limb('tail', [0, 0, -0.68], [0, 0.17, -0.9], 0.06, 0.02, { color: FIN, squash: [0.2, 1, 1], k: 0.04 }),
  limb('tail', [0, 0, -0.68], [0, -0.22, -0.92], 0.06, 0.02, { color: FIN, squash: [0.2, 1, 1], k: 0.04 }),
  limb('jaw', [0, -0.05, 0.5], [0, -0.06, 0.58], 0.04, 0.02, { color: SILVER }),
];
export class FlyfishView extends SwimmerView {
  constructor() {
    super('flyfish', FISH_L, fishShapes, { cell: 0.022, blend: 0.05, rim: '#a8e4ff', rimPower: 0.7 });
    this.eyes([0.075, 0.04, 0.5], 0.025);
    this.rig.compact();
    this.group.scale.setScalar(1.3);
    this.spread = 0;
  }
  update(e, dt, t) {
    const leap = e.state === 'leap';
    this.swim(e, dt, t, { vertical: false, gape: leap ? 0.7 : 0.1 });
    // Fins folded in the water, wide open in the air like wings, with a buzzing tail.
    this.spread = damp(this.spread, leap ? 1 : 0, 12, dt);
    const b = this.rig.bones;
    b.finL.rotation.set(0, (1 - this.spread) * 1.1, Math.sin(t * 30) * 0.08 * this.spread);
    b.finR.rotation.set(0, -(1 - this.spread) * 1.1, -Math.sin(t * 30) * 0.08 * this.spread);
    if (leap) b.tail.rotation.y = Math.sin(t * 40) * 0.5;
    this.eye.color.set('#ff2a1c').multiplyScalar(leap ? 8 : 3);
  }
}
