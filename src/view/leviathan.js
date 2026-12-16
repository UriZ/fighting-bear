// Level 4: Leviathan, a scarred white whale in stolen armour, and the bear's jet ski.
import * as THREE from 'three';
import { ball, both, limb } from './sculpt.js';
import { SwimmerView } from './beasts.js';
import { DARK, IVORY, Kit, STEEL, box, cyl, hardMaterial, orb, ring, surface, thorn } from './arctic.js';
import { createRng } from '../sim/math.js';
import { seaHeight } from '../sim/sea.js';
import { NOISE } from './environment.js';
import { shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, lerp, smoothstep: step } = THREE.MathUtils;
const H = Math.PI / 2;
const CYAN = '#0fb4ff', MAGENTA = '#ff129c', RED = '#ff1206', ORANGE = '#ff4a06';

// ── Leviathan ─────────────────────────────────────────────────────────────
const PALE = '#b9c4c8', BELLY = '#e6e8e2', GUM = '#8c2a30';
const whaleShapes = [
  limb('body', [0, 0.08, 2.1], [0, 0.08, 0.4], 1.1, 1.2, { color: PALE }),
  limb('mid', [0, 0.08, 0.4], [0, 0.1, -1.4], 1.2, 0.8, { color: PALE }),
  limb('rear', [0, 0.1, -1.4], [0, 0.06, -3.4], 0.8, 0.22, { color: PALE }),
  // A great blunt battering ram of a head.
  limb('head', [0, 0.24, 1.9], [0, 0.36, 3.5], 1.1, 0.95, { color: PALE, squash: [0.88, 1, 1], k: 0.4 }),
  ball('head', [0, 0.46, 3.95], [0.78, 0.84, 0.5], { color: PALE, k: 0.3 }),
  ...both(limb('head', [0.74, 0.95, 2.5], [0.74, 0.86, 3.4], 0.17, 0.13, { color: PALE, k: 0.15 })), // brows
  // Hump and the knuckles down his back.
  ball('mid', [0, 1.12, -0.55], [0.22, 0.34, 0.55], { color: PALE, k: 0.25 }),
  ...[[-1.15, 0.94, 0.2], [-1.55, 0.8, 0.17], [-1.95, 0.66, 0.15], [-2.3, 0.53, 0.12]].map(([z, y, r]) => ball('rear', [0, y, z], [r * 0.8, r, r * 1.1], { color: PALE, k: 0.1 })),
  ...both(limb('finL', [0.85, -0.5, 1.45], [1.9, -1.05, 0.85], 0.44, 0.3, { color: PALE, squash: [1, 0.2, 1], k: 0.15 })),
  ...both(limb('tail', [0.1, 0.05, -3.3], [2.0, 0.12, -4.25], 0.58, 0.1, { color: PALE, squash: [1, 0.16, 1], k: 0.12 })),
  // Long narrow jaw under it.
  ball('head', [0, -0.66, 3.2], [0.4, 0.2, 1.15], { sub: true, color: GUM, k: 0.05 }),
  limb('jaw', [0, -0.72, 2.0], [0, -0.86, 4.0], 0.34, 0.15, { color: BELLY, squash: [1, 0.75, 1], k: 0.08 }),
  ball('jaw', [0, -0.62, 3.1], [0.2, 0.08, 0.95], { color: GUM, k: 0.03, rot: [0.07, 0, 0] }),
];

export class WhaleView extends SwimmerView {
  constructor() {
    const dark = new THREE.Color('#4c5b66'), belly = new THREE.Color(BELLY), scar = new THREE.Color('#f7f1ea'), raw = new THREE.Color('#7d5a5e');
    // Old fights: [side, y, z, length, tilt].
    const cuts = [[1, 0.75, 2.7, 0.95, 0.5], [1, 0.55, 2.85, 0.85, 0.5], [1, 0.95, 2.55, 0.8, 0.5], [-1, 0.5, 3.3, 0.9, -0.7], [-1, 0.7, 1.0, 1.0, 0.35], [1, 0.4, -0.7, 0.9, -0.4], [-1, 0.2, 2.4, 0.7, 1.1], [-1, 0.5, -1.4, 0.6, 0.2]];
    super('whale', 4, whaleShapes, {
      cell: 0.06, blend: 0.4, rim: '#ffc79a', rimPower: 0.5, roughness: 0.46,
      paint: (p, out) => {
        if (out.color.r > out.color.g * 1.6) return;
        const n = Math.sin(p.x * 3.1 + p.z * 1.7) * Math.sin(p.y * 3.7 - p.z * 2.3 + 1) + 0.5 * Math.sin(p.z * 7.1 + p.y * 6.3) * Math.sin(p.x * 6.7 + 2);
        out.color.lerp(dark, step(p.y + n * 0.35, 0.35, 1.5) * 0.72);
        out.color.lerp(dark, step(n, 0.55, 0.9) * 0.35);
        out.color.lerp(belly, 1 - step(p.y + n * 0.1, -0.75, -0.35));
        // A battered, stained snout, and dark hollows round the eyes.
        if (p.z > 2.6) out.color.lerp(dark, step(Math.sin(p.x * 5 + p.y * 2.2) * Math.sin(p.y * 5.5 + p.x * 1.4 + 0.6) + (p.y - 0.4) * 0.5, 0.0, 1.1) * 0.5);
        out.color.lerp(dark, (1 - step(Math.hypot((p.z - 3.0) / 0.5, (p.y - 0.66) / 0.3), 0.5, 1.15)) * 0.8);
        // Wrinkles behind the head.
        if (p.z < 1.7 && p.z > -2.6) out.color.multiplyScalar(0.94 + 0.06 * Math.sin(p.z * 26 + Math.sin(p.y * 4) * 1.5));
        for (const [s, y, z, L, tilt] of cuts) {
          if (Math.sign(p.x) !== s && Math.abs(p.x) > 0.1) continue;
          const u = (p.z - z) * Math.cos(tilt) + (p.y - y) * Math.sin(tilt), v = (p.y - y) * Math.cos(tilt) - (p.z - z) * Math.sin(tilt) ;
          const w = 0.1 * Math.max(0, 1 - (u / L / 0.6) ** 2);
          if (w <= 0) continue;
          out.color.lerp(raw, step(Math.abs(v), w * 2.2, w * 1.2) * 0.7);
          out.color.lerp(scar, step(Math.abs(v), w * 1.2, w * 0.4));
        }
      },
    });
    this.eyes([0.84, 0.66, 3.0], 0.15);
    this.teeth('jaw', { w: 0.21, y: -0.66, z0: 2.4, z1: 4.0, n: 22, len: 0.27, r: 0.06, dir: 1 });
    this.teeth('head', { w: 0.26, y: -0.5, z0: 2.5, z1: 4.0, n: 14, len: 0.14, r: 0.05, dir: -1 });
    this.armour();
    this.rig.compact();
    this.group.scale.setScalar(2.1);
  }

  /** Iron bands, reactors and the harpoons of everyone who tried before. */
  armour() {
    const lamps = hardMaterial({ hot: 3, core: 2.4, frost: 0.1 });
    this.lamps = lamps.uniforms;
    const put = (bone, k) => {
      const m = new THREE.Mesh(k.build(), lamps.material);
      m.castShadow = true;
      m.userData.keep = true;
      this.rig.attach(bone, m, [0, 0, 0]);
    };
    const rng = createRng(12);
    const body = new Kit(), head = new Kit();
    const band = (k, z, r, y, plates) => {
      k.add(0, ring(r, 0.07, 44, 8), DARK, [0, y, z], [0, 0, 0], [1, 1, 2.6]);
      for (let i = 0; i < plates; i++) {
        const a = (i / plates) * Math.PI * 2;
        k.add(0, box(0.12, 0.42, 0.4), STEEL, [Math.cos(a) * (r + 0.02), y + Math.sin(a) * (r + 0.02), z], [0, 0, a]);
        if (a > 0.2 && a < 2.95) k.add(0, thorn(0.09, 0.42, [Math.cos(a), Math.sin(a), 0], 6), IVORY, [Math.cos(a) * (r + 0.06), y + Math.sin(a) * (r + 0.06), z]);
      }
    };
    band(body, 1.55, 1.15, 0.1, 14);
    band(body, 0.15, 1.22, 0.1, 14);
    for (const s of [-1, 1]) {
      // A chain of plates along each flank, with a furnace burning in the middle.
      body.add(0, box(0.16, 0.62, 1.5), STEEL, [s * 1.16, 0.2, 0.85], [0, 0, s * 0.12]);
      body.add(0, cyl(0.46, 0.52, 0.24, 10), DARK, [s * 1.26, 0.24, 0.85], [0, 0, H]);
      body.add(0, orb(0.3, 16), { c: ORANGE, e: -1 }, [s * 1.34, 0.24, 0.85], [0, 0, 0], [0.55, 1, 1]);
      body.add(0, ring(0.35, 0.055, 22, 8), STEEL, [s * 1.4, 0.24, 0.85], [0, H, 0]);
      for (let i = 0; i < 3; i++) body.add(0, box(0.05, 0.3, 0.07), { c: RED, e: 1 }, [s * 1.27, 0.2, 0.28 - i * 0.14]);
      for (const z of [1.12, 0.58]) body.add(0, cyl(0.05, 0.07, 0.62, 8), DARK, [s * 1.12, 0.78, z], [0.25 * (z - 0.85), 0, s * 0.75]);
    }
    // Iron brow, riveted on.
    head.add(0, box(1.0, 0.1, 0.75), STEEL, [0, 1.28, 3.05], [0.04, 0, 0]);
    for (const s of [-1, 1]) {
      head.add(0, box(0.1, 0.36, 0.6), STEEL, [s * 0.84, 0.95, 2.2], [0, 0, s * 0.32]);
      for (let i = 0; i < 4; i++) head.add(0, thorn(0.07, 0.3 + i * 0.03, [s * 0.5, 1, 0.1], 6), IVORY, [s * 0.42, 1.3, 3.32 - i * 0.2]);
    }
    const spear = (k, x, y, z, dir) => {
      const d = V(...dir).normalize(), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d));
      const at = (n) => [x + d.x * n, y + d.y * n, z + d.z * n], L = 0.9 + rng() * 0.5;
      k.add(0, cyl(0.028, 0.028, L, 7), { c: '#6b4a30', r: 0.9 }, at(L / 2), [q.x, q.y, q.z]);
      k.add(0, cyl(0.045, 0.045, 0.2, 7), STEEL, at(0.12), [q.x, q.y, q.z]);
      k.add(0, ring(0.06, 0.018, 10, 5), { c: '#d8c9a2', r: 0.95 }, at(L * 0.7), [q.x + H, q.y, q.z]);
    };
    for (const [x, y, z, dir] of [[0.4, 1.18, 0.9, [0.3, 1, -0.5]], [-0.5, 1.12, 0.6, [-0.5, 1, -0.2]], [-0.2, 1.25, -0.2, [-0.15, 1, -0.7]], [0.7, 0.95, -0.35, [0.8, 1, -0.5]]]) spear(body, x, y, z, dir);
    spear(head, -0.62, 0.98, 2.4, [-0.7, 1, -0.4]);
    // Barnacles in clumps.
    for (const [k, x, y, z, n, w] of [[head, 0.35, 1.24, 3.75, 15, 0.3], [head, -0.4, 1.2, 3.75, 12, 0.25], [head, 0.72, 0.1, 3.7, 9, 0.25], [body, 0.35, 1.2, 1.1, 8, 0.25]])
      for (let i = 0; i < n; i++) {
        const r = 0.05 + rng() * 0.07, bx = x + (rng() - 0.5) * w * 2, bz = z + (rng() - 0.5) * w * 2;
        k.add(0, cyl(r * 0.5, r, r * 1.2, 6, true), { c: rng() < 0.5 ? '#d8d2bf' : '#a9a391', r: 0.9 }, [bx, y - Math.abs(bx) * 0.14 + 0.03, bz], [(rng() - 0.5) * 0.4, 0, -bx * 0.7]);
      }
    put('body', body);
    put('head', head);
  }

  update(e, dt, t) {
    const b = this.rig.bones, s = e.state;
    const gape = s === 'ram' ? 1 : s === 'windup' ? 0.7 + Math.sin(t * 16) * 0.08 : s === 'leap' ? 0.9 : s === 'tired' ? 0.35 + Math.sin(t * 3.2) * 0.2 : s === 'spout' ? 0.25 : 0.06;
    this.swim(e, dt * (s === 'ram' ? 1 : 0.55), t, { vertical: true, gape });
    b.jaw.rotation.x = lerp(-0.12, 0.5, this.open);
    b.head.rotation.x -= this.open * 0.1;
    // Rolling as he falls, wallowing while he gets his breath back.
    const roll = s === 'leap' ? Math.sin(Math.min(1, e.t / 1.9) * Math.PI) * 0.55 : s === 'tired' ? Math.sin(t * 1.7) * 0.2 : Math.sin(t * 0.8) * 0.05;
    this.roll = damp(this.roll, roll, 5, dt);
    this.group.rotation.z = this.roll;
    const spread = s === 'leap' ? 0.7 : 0;
    this.spread = damp(this.spread ?? 0, spread, 6, dt);
    b.finL.rotation.z += this.spread;
    b.finR.rotation.z -= this.spread;
    const rage = e.hp < e.maxHp * 0.5 ? 1 : 0, hot = s === 'windup' || s === 'ram' || s === 'leap' ? 1 : 0;
    this.eye.color.set('#ff2a1c').multiplyScalar(s === 'tired' ? 1 : 3 + hot * 5);
    this.lamps.uCore.value = (1.8 + rage * 1.2 + hot * 1.6 + Math.sin(t * (4 + rage * 5)) * 0.5) * (s === 'tired' ? 0.4 : 1);
    this.lamps.uHot.value = s === 'tired' ? 0.6 : 3;
  }
}

// ── The jet ski ───────────────────────────────────────────────────────────
/** 3.9 m along Z, nose at +Z, footwells at y = 0. `userData.grips` are the handlebar ends. */
export function createJetski() {
  const N = 26, Z0 = -1.75, Z1 = 2.15;
  const cut = (i) => {
    const t = i / N, z = lerp(Z0, Z1, t), nose = step(t, 0.45, 1);
    const w = 0.72 * Math.sqrt(Math.max(0.0005, 1 - Math.max(0, (t - 0.42) / 0.58) ** 2.3)) * (0.93 + 0.07 * step(t, 0, 0.2));
    const chine = -0.16 + nose ** 2 * 0.5, keel = -0.6 + nose ** 2.4 * 0.95;
    return { z, w, chine, keel: Math.min(keel, chine - 0.02 * (1 - nose)), deck: 0.1 + nose ** 1.6 * 0.42, crown: 0.06 + step(t, 0.42, 0.66) * 0.62 - step(t, 0.72, 1) * 0.14 };
  };
  const band = (pts) => {
    const pos = [], idx = [], M = pts(cut(0)).length;
    for (let i = 0; i <= N; i++) for (const [x, y] of pts(cut(i))) pos.push(x, y, cut(i).z);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M - 1; j++) {
        const a = i * M + j, b = a + M;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    return surface(pos, idx);
  };
  const k = new Kit();
  const NAVY = { c: '#0c1626', m: 0.35, r: 0.24 }, WHITE = { c: '#e9eef2', m: 0.1, r: 0.25 }, RUBBER = { c: '#10131a', m: 0, r: 0.85 };
  for (const s of [-1, 1]) {
    const side = (f) => band((c) => (s > 0 ? f(c) : f(c).map(([x, y]) => [-x, y]).reverse()));
    k.add(0, side((c) => [[0, c.keel], [c.w * 0.55, lerp(c.keel, c.chine, 0.5)], [c.w, c.chine]]), NAVY);
    k.add(0, side((c) => [[c.w, c.chine], [c.w * 1.05, c.chine + 0.05], [c.w * 1.05, c.chine + 0.1], [c.w, c.chine + 0.13]]), { c: CYAN, e: 1 });
    k.add(0, side((c) => [[c.w, c.chine + 0.13], [c.w * 0.97, lerp(c.chine, c.deck, 0.7)], [c.w * 0.88, c.deck + 0.05]]), WHITE);
    k.add(0, side((c) => [[c.w * 0.88, c.deck + 0.05], [c.w * 0.7, lerp(c.deck, c.crown, 0.35)], [c.w * 0.4, lerp(c.deck, c.crown, 0.85)], [0, c.crown]]), NAVY);
    // Claw slashes down the flank.
    for (let i = 0; i < 3; i++) k.add(0, box(0.02, 0.05, 0.55), { c: MAGENTA, e: 1 }, [s * 0.715, 0.0 + i * 0.015, -0.85 + i * 0.2], [0.62, 0, 0]);
    // Eyes and teeth: it bites.
    k.add(0, box(0.2, 0.07, 0.3), { c: CYAN, e: -1 }, [s * 0.36, 0.545, 1.5], [0.1, s * 0.55, s * 0.5]);
    k.add(0, box(0.26, 0.05, 0.38), NAVY, [s * 0.36, 0.6, 1.49], [0.2, s * 0.55, s * 0.62]);
    for (let i = 0; i < 6; i++) {
      const c = cut(N * (0.985 - i * 0.045));
      k.add(0, thorn(0.05, 0.2 - i * 0.012, [s * 0.25, -1, 0.25], 6), IVORY, [s * c.w * 1.0, c.chine + 0.03, c.z + 0.01]);
    }
    // Footwells, sponsons and the rear wing.
    k.add(0, box(0.26, 0.03, 1.35), RUBBER, [s * 0.46, 0.11, -0.65]);
    k.add(0, box(0.16, 0.16, 1.3), NAVY, [s * 0.75, -0.16, -0.95]);
    k.add(0, box(0.05, 0.5, 0.26), NAVY, [s * 0.5, 0.36, -1.62], [-0.35, 0, s * -0.15]);
    k.add(0, cyl(0.045, 0.045, 0.2, 12), RUBBER, [s * 0.52, 1.32, 0.72], [0, 0, H]);
    k.add(0, orb(0.04, 8), { c: CYAN, e: 1 }, [s * 0.64, 1.32, 0.72]);
    k.add(0, cyl(0.03, 0.03, 0.46, 10), STEEL, [s * 0.22, 1.28, 0.76], [0, s * 0.2, H + s * 0.18]);
    k.add(0, cyl(0.085, 0.105, 0.5, 14), STEEL, [s * 0.24, -0.2, -1.82], [H, 0, 0]);
    k.add(0, orb(0.075, 10), { c: ORANGE, e: -1 }, [s * 0.24, -0.2, -2.04]);
  }
  // The stern, closed off with a panel and a step.
  k.add(0, box(1.3, 0.34, 0.06), NAVY, [0, -0.02, -1.74]);
  k.add(0, box(0.84, 0.34, 0.06), NAVY, [0, -0.34, -1.74]);
  k.add(0, box(1.2, 0.07, 0.34), RUBBER, [0, 0.1, -1.66]);
  for (let i = 0; i < 3; i++) k.add(0, box(0.04, 0.22, 0.02), { c: MAGENTA, e: 1 }, [-0.12 + i * 0.12, 0.0, -1.78], [0, 0, 0.35]);
  k.add(0, box(1.2, 0.04, 0.3), WHITE, [0, 0.62, -1.7], [-0.15, 0, 0]);
  k.add(0, box(1.1, 0.02, 0.03), { c: RED, e: 1 }, [0, 0.62, -1.86]);
  // Saddle and the steering post.
  k.add(0, new THREE.CapsuleGeometry(0.22, 1.1, 6, 14), RUBBER, [0, 0.28, -0.62], [H, 0, 0], [1.05, 1, 1.1]);
  k.add(0, cyl(0.08, 0.15, 0.82, 10), DARK, [0, 0.95, 0.86], [-0.35, 0, 0]);
  k.add(0, box(0.3, 0.12, 0.14), DARK, [0, 1.32, 0.76]);
  k.add(0, box(0.2, 0.015, 0.12), { c: CYAN, e: 1 }, [0, 1.39, 0.75], [-0.35, 0, 0]);
  // Smoked windscreen.
  const glass = new THREE.SphereGeometry(0.46, 18, 8, 0, Math.PI, 0.35, 1.1);
  k.add(0, glass, { c: '#16324a', m: 0.6, r: 0.08 }, [0, 0.55, 0.82], [0.5, 0, 0], [1, 1, 0.75]);
  const h = hardMaterial({ hot: 2.4, core: 3.2, frost: 0.08 });
  h.material.side = THREE.DoubleSide;
  const g = new THREE.Group(), m = new THREE.Mesh(k.build(), h.material);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  g.userData = { keep: true, uniforms: h.uniforms, grips: { L: V(0.5, 1.2, 0.5), R: V(-0.5, 1.2, 0.5) } };
  return g;
}

/** The white road he leaves behind him, laid on the waves. */
export class Wake {
  constructor(scene) {
    this.max = 46;
    this.list = [];
    const idx = [];
    for (let i = 0; i < this.max - 1; i++) for (let j = 0; j < 4; j++) {
      const a = i * 5 + j;
      idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 15), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(this.max * 10), 2).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared },
      vertexShader: 'attribute vec2 aF; varying vec2 vF; varying vec3 vW; void main() { vF = aF; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vF; varying vec3 vW; uniform float uTime; ${NOISE} void main() {
        float s = abs(vF.x + (fbm(vW.xz * 1.1) - 0.5) * 0.5), n = fbm(vW.xz * 2.6) * 0.5 + noise(vW.xz * 7.0 + uTime * 0.4) * 0.3 + noise(vW.xz * 17.0) * 0.2;
        float edge = smoothstep(0.3, 0.0, abs(s - 0.7)), mid = smoothstep(0.6, 0.0, s) * (1.0 - vF.y * 0.7);
        float a = (edge * 0.9 + mid) * smoothstep(0.42 + vF.y * 0.2, 0.62 + vF.y * 0.15, n + 0.1 * (1.0 - vF.y)) * (1.0 - vF.y) * smoothstep(1.0, 0.85, abs(vF.x));
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.88), clamp(a, 0.0, 0.85)); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }
  update(level, p, dt) {
    const LIFE = 2.4;
    for (const o of this.list) o.t += dt;
    this.list = this.list.filter((o) => o.t < LIFE);
    const last = this.list[0];
    if (p && (!last || Math.hypot(p.x - last.x, p.z - last.z) > 0.9)) {
      const s = Math.hypot(p.vx, p.vz) || 1;
      // `cut` breaks the trail where he was in the air.
      this.list.unshift({ x: p.x, z: p.z, nx: -p.vz / s, nz: p.vx / s, t: 0, off: p.grounded ? 0 : 1 });
      this.list.length = Math.min(this.list.length, this.max);
    }
    this.mesh.visible = this.list.length > 1;
    if (!this.mesh.visible) return;
    const pos = this.geo.attributes.position, f = this.geo.attributes.aF;
    this.list.forEach((o, i) => {
      const k = o.t / LIFE, w = 0.75 + k * 3.4;
      for (let j = 0; j < 5; j++) {
        const u = j / 2 - 1, x = o.x + o.nx * u * w, z = o.z + o.nz * u * w;
        pos.setXYZ(i * 5 + j, x, seaHeight(level, x, z) - 0.05, z);
        f.setXY(i * 5 + j, u, o.off ? 1 : k);
      }
    });
    pos.needsUpdate = f.needsUpdate = true;
    this.geo.setDrawRange(0, (this.list.length - 1) * 24);
  }
}
