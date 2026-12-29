// The Moon people, as they were always drawn: little green men with big heads and ray guns, tin robots, chrome flying
// saucers, and the Mother Ship.
import * as THREE from 'three';
import { box, cyl, orb, ring } from './arctic.js';
import { Machine, additive, glassMat, part as build } from './martians.js';
import { MOTHER } from '../sim/tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, smoothstep: step } = THREE.MathUtils;
const H = Math.PI / 2, TAU = Math.PI * 2;
const GREEN = { c: '#5fd13a', m: 0, r: 0.42 }, PALE = { c: '#a6ee6a', m: 0, r: 0.45 }, DARK = { c: '#2f7a22', m: 0, r: 0.5 };
const EYE = { c: '#060709', m: 0.2, r: 0.04 }, SHINE = { c: '#ffffff', e: 0.35 }, SUIT = { c: '#d8dde6', m: 0.85, r: 0.22 }, RED = { c: '#d8262c', m: 0.1, r: 0.35 }, GOLD = { c: '#f0b83a', m: 0.9, r: 0.25 };
const CHROME = { c: '#eef2f6', m: 1, r: 0.09 }, STEEL = { c: '#8f99a6', m: 0.9, r: 0.28 }, INK = { c: '#1a1c22', m: 0.4, r: 0.45 }, TEAL = { c: '#3f8f98', m: 0.75, r: 0.3 };
const GLOW = (c) => ({ c, e: 1 });

/** Shapes are worked out for the first of each kind and shared by the rest, so that nobody's arrival makes the game stumble. */
const shapes = new Map();
let who = '', count = 0;
const start = (name) => ((who = name), (count = 0));
function part(mat, f) {
  const key = `${who}${count++}`, geo = shapes.get(key);
  if (geo) {
    const same = new THREE.Mesh(geo, mat);
    same.castShadow = true;
    return same;
  }
  const m = build(mat, f);
  shapes.set(key, m.geometry);
  return m;
}

/** Head, big eyes, grin and antennae: the pilots and the walkers share it. Chin at y = 0, about 1 high. */
function alienHead(m) {
  const g = new THREE.Group();
  g.add(part(m, (k) => {
    k.add(0, orb(0.42, 26), GREEN, [0, 0.52, 0], [0, 0, 0], [1.08, 1.0, 0.95]);
    k.add(0, orb(0.27, 20), GREEN, [0, 0.2, 0.05], [0, 0, 0], [1, 0.8, 0.95]);
    k.add(0, orb(0.13, 12), PALE, [0, 0.12, 0.2], [0, 0, 0], [1.3, 0.6, 0.6]);
    for (const s of [-1, 1]) {
      // Great black eyes, tilted, with a glint in each.
      k.add(0, orb(0.165, 20), EYE, [s * 0.185, 0.46, 0.3], [0, s * 0.45, s * -0.42], [0.86, 1.22, 0.5]);
      k.add(0, orb(0.038, 10), SHINE, [s * 0.185 + 0.05, 0.555, 0.385]);
      k.add(0, orb(0.06, 10), DARK, [s * 0.3, 0.76, 0.02], [0, 0, 0], [1, 0.5, 1]);
      k.add(0, orb(0.09, 12), GREEN, [s * 0.43, 0.42, -0.02], [0, 0, s * 0.4], [0.45, 1.1, 0.8]);
    }
    k.add(0, orb(0.02, 6), DARK, [-0.035, 0.25, 0.32]).add(0, orb(0.02, 6), DARK, [0.035, 0.25, 0.32]);
    k.add(0, new THREE.TorusGeometry(0.13, 0.016, 6, 16, 2.1), DARK, [0, 0.235, 0.265], [0.25, 0, Math.PI + 0.52]);
  }));
  const feelers = [-1, 1].map((s) => {
    const f = new THREE.Group();
    f.position.set(s * 0.17, 0.88, 0);
    f.add(part(m, (k) => k.add(0, cyl(0.014, 0.024, 0.36, 8), GREEN, [0, 0.18, 0]).add(0, orb(0.065, 12), GLOW('#ffe14a'), [0, 0.4, 0])));
    g.add(f);
    return { f, s, v: 0, a: 0 };
  });
  return { group: g, feelers };
}
/** The feelers are springs with a weight on the end. */
function wobble(feelers, push, dt) {
  for (const q of feelers) {
    q.v += (-q.a * 170 - q.v * 7 - push * 22) * Math.min(dt, 0.03);
    q.a = clamp(q.a + q.v * Math.min(dt, 0.03), -1, 1);
    q.f.rotation.set(q.a, 0, q.s * -0.32);
  }
}

// ── The little green man ──────────────────────────────────────────────────
export class GreenManView extends Machine {
  constructor() {
    super({ hot: 3 });
    start('green');
    const m = this.mat, body = (this.body = new THREE.Group());
    this.group.add(body);
    body.scale.setScalar(1.12);
    const trunk = (this.trunk = new THREE.Group());
    trunk.position.y = 0.42;
    body.add(trunk);
    trunk.add(part(m, (k) => {
      k.add(0, orb(0.25, 20), SUIT, [0, 0.2, 0], [0, 0, 0], [1, 1.1, 0.9]);
      k.add(0, ring(0.245, 0.035, 24, 6), RED, [0, 0.12, 0], [H, 0, 0], [1, 0.9, 1]);
      k.add(0, cyl(0.07, 0.07, 0.04, 14), GOLD, [0, 0.12, 0.225], [H, 0, 0]);
      k.add(0, ring(0.19, 0.045, 24, 8), GOLD, [0, 0.44, 0], [H, 0, 0]);
      k.add(0, new THREE.CapsuleGeometry(0.08, 0.2, 5, 10), CHROME, [0, 0.26, -0.24]);
      for (const y of [0.24, 0.32]) k.add(0, orb(0.025, 8), RED, [0, y, 0.215]);
    }));
    const { group: head, feelers } = alienHead(m);
    Object.assign(this, { head, feelers });
    head.position.y = 0.46;
    trunk.add(head);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 20), glassMat);
    bowl.position.y = 0.47;
    bowl.renderOrder = 3;
    head.add(bowl);
    this.arms = [-1, 1].map((s) => {
      const a = new THREE.Group();
      a.position.set(s * 0.23, 0.33, 0);
      a.add(part(m, (k) => {
        k.add(0, cyl(0.055, 0.045, 0.36, 10), SUIT, [0, -0.17, 0]);
        k.add(0, orb(0.075, 12), GREEN, [0, -0.39, 0]);
        for (let i = 0; i < 3; i++) k.add(0, orb(0.03, 8), GREEN, [(i - 1) * 0.045, -0.46, 0.02], [0, 0, 0], [0.9, 1.6, 0.9]);
      }));
      trunk.add(a);
      return a;
    });
    // A toy of a ray gun: a fat red body, chrome rings and a bulb on the end.
    const gun = (this.gun = new THREE.Group());
    gun.position.set(0, -0.42, 0.04);
    this.arms[0].add(gun);
    gun.add(part(m, (k) => {
      k.add(0, orb(0.1, 14), RED, [0, 0.03, 0.06], [0, 0, 0], [0.8, 0.85, 1.3]);
      k.add(0, cyl(0.05, 0.035, 0.3, 12), CHROME, [0, 0.03, 0.28], [H, 0, 0]);
      for (let i = 0; i < 3; i++) k.add(0, ring(0.085 - i * 0.012, 0.015, 16, 5), GOLD, [0, 0.03, 0.2 + i * 0.07]);
      k.add(0, orb(0.045, 10), GLOW('#8dff5a'), [0, 0.03, 0.45]);
    }));
    this.muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), additive('#8dff5a', 0));
    this.muzzle.position.set(0, 0.03, 0.47);
    gun.add(this.muzzle);
    this.legs = [-1, 1].map((s) => {
      const l = new THREE.Group();
      l.position.set(s * 0.12, 0.42, 0);
      l.add(part(m, (k) => k.add(0, cyl(0.075, 0.06, 0.34, 10), SUIT, [0, -0.17, 0]).add(0, orb(0.11, 12), RED, [0, -0.36, 0.05], [0, 0, 0], [0.9, 0.55, 1.45])));
      body.add(l);
      return l;
    });
    Object.assign(this, { up: 0, aim: 0, zap: 0, squish: 0, was: 0 });
  }
  mouth(out) {
    return this.muzzle.getWorldPosition(out);
  }
  update(e, dt, t) {
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(0, e.yaw, 0);
    const st = e.state, dizzy = e.stun > 0;
    this.up = damp(this.up, e.air ? 1 : 0, 12, dt);
    this.aim = damp(this.aim, st === 'windup' ? 1 : 0, 12, dt);
    if ((e.fired ?? 0) !== this.was) this.zap = 1;
    this.was = e.fired ?? 0;
    this.zap = Math.max(0, this.zap - dt * 4);
    this.squish = Math.max(damp(this.squish, 0, 9, dt), e.squash ?? 0);
    const fall = clamp((e.vy ?? 0) / 5, -1, 1) * this.up, s = 1 - this.squish * 0.3 + this.up * 0.07;
    this.body.scale.set(1.12 / Math.sqrt(s), 1.12 * s, 1.12 / Math.sqrt(s));
    this.trunk.rotation.set(this.up * 0.18 * fall - this.aim * 0.1, this.aim * 0.35, 0);
    this.head.rotation.set(fall * 0.25, dizzy ? Math.sin(t * 9) * 0.5 : Math.sin(t * 1.7 + e.id) * 0.22 * (1 - this.aim) - this.aim * 0.3, Math.sin(t * 2.3 + e.id * 2) * 0.12);
    // Both arms go up when he's in the air; the gun arm comes up to shoot.
    this.arms.forEach((a, i) => {
      const s2 = i ? 1 : -1, gun = i ? 0 : Math.max(this.aim, this.zap);
      a.rotation.set(-gun * (1.5 + this.zap * 0.5) - 0.25 * (1 - gun), 0, s2 * (0.3 + this.up * (1.7 + 0.5 * Math.sin(t * 13 + i * 2))) * (1 - gun));
    });
    this.legs.forEach((l, i) => (l.rotation.x = this.up * (0.5 * (i ? 1 : -1) + Math.sin(t * 9 + i * Math.PI) * 0.4)));
    wobble(this.feelers, (e.vy ?? 0) * 0.3 + this.squish * 6, dt);
    this.muzzle.material.opacity = Math.max(this.zap, this.aim * (0.35 + Math.random() * 0.4));
    this.muzzle.scale.setScalar(0.6 + this.aim * 0.5 + this.zap * 2);
  }
}

// ── The tin robot ─────────────────────────────────────────────────────────
export class RobotView extends Machine {
  constructor() {
    super({ hot: 3 });
    start('robot');
    const m = this.mat, b = (this.body = new THREE.Group());
    this.group.add(b);
    b.position.y = 1.0;
    b.add(part(m, (k) => {
      k.add(0, box(1.1, 1.05, 0.75), TEAL, [0, 0.55, 0]);
      k.add(0, box(1.16, 0.1, 0.81), STEEL, [0, 1.04, 0]).add(0, box(1.16, 0.1, 0.81), STEEL, [0, 0.06, 0]);
      k.add(0, box(0.78, 0.55, 0.05), INK, [0, 0.58, 0.38]);
      // Dials, a row of lamps and a grille on his chest.
      for (const [x, c] of [[-0.24, '#ff5a3a'], [0, '#ffd23a'], [0.24, '#6affb0']]) k.add(0, ring(0.09, 0.02, 18, 5), CHROME, [x, 0.7, 0.42]).add(0, cyl(0.07, 0.07, 0.02, 14), GLOW(c), [x, 0.7, 0.42], [H, 0, 0]);
      for (let i = 0; i < 5; i++) k.add(0, box(0.6, 0.025, 0.03), STEEL, [0, 0.36 + i * 0.045, 0.42]);
      for (const x of [-0.5, 0.5]) for (const y of [0.2, 0.9]) k.add(0, orb(0.04, 8), CHROME, [x, y, 0.385]);
      // A key in his back.
      k.add(0, cyl(0.04, 0.04, 0.3, 8), GOLD, [0, 0.6, -0.5], [H, 0, 0]);
    }));
    this.key = part(m, (k) => k.add(0, ring(0.13, 0.04, 16, 6), GOLD, [0.14, 0, 0]).add(0, ring(0.13, 0.04, 16, 6), GOLD, [-0.14, 0, 0]));
    this.key.position.set(0, 0.6, -0.68);
    b.add(this.key);
    const head = (this.head = new THREE.Group());
    head.position.y = 1.2;
    b.add(head);
    head.add(part(m, (k) => {
      k.add(0, cyl(0.2, 0.26, 0.16, 18), INK, [0, -0.04, 0]);
      k.add(0, cyl(0.36, 0.4, 0.42, 28), STEEL, [0, 0.24, 0]);
      k.add(0, box(0.42, 0.09, 0.1), GLOW('#ff7a2a'), [0, 0.12, 0.36]);
      for (const s of [-1, 1]) k.add(0, ring(0.1, 0.03, 18, 6), CHROME, [s * 0.16, 0.31, 0.36]).add(0, orb(0.075, 12), GLOW('#ffe14a'), [s * 0.16, 0.31, 0.35]).add(0, cyl(0.07, 0.1, 0.12, 12), RED, [s * 0.44, 0.26, 0], [0, 0, s * -H]);
    }));
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 12, 0, TAU, 0, H), glassMat);
    lid.position.y = 0.45;
    lid.renderOrder = 3;
    this.whirl = part(m, (k) => k.add(0, cyl(0.02, 0.02, 0.24, 6), CHROME, [0, 0.12, 0]).add(0, orb(0.06, 10), GLOW('#ff5a3a'), [0.13, 0.22, 0]).add(0, orb(0.06, 10), GLOW('#6ac8ff'), [-0.13, 0.22, 0]).add(0, box(0.26, 0.02, 0.02), CHROME, [0, 0.22, 0]));
    this.whirl.position.y = 0.45;
    head.add(lid, this.whirl);
    const hose = (k, y0, n, r) => {
      for (let i = 0; i < n; i++) k.add(0, ring(r, 0.045, 14, 6), i % 2 ? STEEL : INK, [0, y0 - i * 0.085, 0], [H, 0, 0]);
    };
    this.arms = [-1, 1].map((s) => {
      const a = new THREE.Group();
      a.position.set(s * 0.68, 0.88, 0);
      const claw = [-1, 1].map((q) => {
        const c = part(m, (k) => k.add(0, box(0.07, 0.34, 0.16), RED, [q * 0.05, -0.16, 0], [0, 0, q * -0.35]));
        c.position.set(q * 0.08, -1.0, 0);
        a.add(c);
        return { c, q };
      });
      a.add(part(m, (k) => {
        k.add(0, orb(0.19, 14), STEEL);
        hose(k, -0.15, 8, 0.1);
        k.add(0, cyl(0.15, 0.17, 0.2, 16), TEAL, [0, -0.9, 0]);
      }));
      b.add(a);
      return { a, claw, s };
    });
    this.legs = [-1, 1].map((s) => {
      const l = new THREE.Group();
      l.position.set(s * 0.3, 0.02, 0);
      l.add(part(m, (k) => {
        hose(k, -0.08, 8, 0.12);
        k.add(0, box(0.38, 0.22, 0.62), INK, [0, -0.88, 0.08]).add(0, box(0.4, 0.05, 0.64), RED, [0, -0.78, 0.08]);
      }));
      b.add(l);
      return { l, s };
    });
    Object.assign(this, { run: 0, wind: 0, grab: 0 });
  }
  mouth(out) {
    return this.head.localToWorld(out.set(0, 0.2, 0.4));
  }
  update(e, dt, t) {
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(0, e.yaw, 0);
    this.run = damp(this.run, Math.min(1, (e.speed ?? 0) / 5), 8, dt);
    this.wind = damp(this.wind, e.state === 'windup' ? 1 : 0, 10, dt);
    this.grab = damp(this.grab, e.state === 'lunge' ? 1 : 0, 16, dt);
    this.ph += dt * (1.5 + this.run * 9);
    const r = this.run, w = Math.sin(this.ph);
    // He stamps along, rocking stiffly from side to side.
    this.body.position.y = 1.0 + Math.abs(w) * 0.09 * r - this.wind * 0.12;
    this.body.rotation.set(this.grab * 0.45 - this.wind * 0.15, 0, w * 0.13 * r + (e.stun > 0 ? Math.sin(t * 12) * 0.12 : 0));
    this.head.rotation.y = e.stun > 0 ? t * 9 : Math.sin(t * 0.9 + e.id) * 0.35 * (1 - this.wind);
    this.whirl.rotation.y += dt * (3 + this.wind * 26);
    this.key.rotation.z += dt * (1 + r * 5);
    for (const { a, claw, s } of this.arms) {
      a.rotation.set(-w * s * 0.5 * r - this.wind * 2.3 - this.grab * 1.7 - 0.15, 0, s * (0.12 + this.wind * 0.3));
      const snap = this.wind * (0.3 + 0.3 * Math.sin(t * 28));
      for (const { c, q } of claw) c.rotation.z = q * (0.15 + snap + this.grab * 0.1);
    }
    for (const { l, s } of this.legs) l.rotation.x = w * s * 0.65 * r;
    this.uniforms.uHot.value = 3 + this.wind * 5;
  }
}

// ── The flying saucer ─────────────────────────────────────────────────────
/** The beam under a saucer: a cone of light with rings running up it. */
function lightCone(top, bottom, h, color) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uK: { value: 0 }, uT: { value: 0 }, uColor: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; uniform float uK, uT; uniform vec3 uColor; void main() { float r = pow(0.5 + 0.5 * sin(vU.y * 46.0 - uT * 11.0), 6.0); gl_FragColor = vec4(uColor * (0.2 + 0.35 * vU.y + r * 0.55) * uK * smoothstep(0.0, 0.06, vU.y), 1.0); }',
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, 40, 1, true).translate(0, -h / 2, 0), mat);
  m.renderOrder = 40;
  return m;
}

export class UfoView extends Machine {
  constructor() {
    super({ hot: 3 });
    start('ufo');
    const m = this.mat, d = (this.disc = new THREE.Group());
    this.group.add(d);
    const prof = [[0.01, -0.38], [0.75, -0.36], [1.1, -0.22], [2.0, -0.04], [2.12, 0.02], [2.0, 0.1], [1.25, 0.3], [0.86, 0.46], [0.8, 0.5]];
    d.add(part(m, (k) => {
      k.add(0, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 56), CHROME);
      k.add(0, ring(0.82, 0.06, 36, 8), GOLD, [0, 0.49, 0], [H, 0, 0]);
      k.add(0, cyl(0.62, 0.5, 0.12, 30), INK, [0, -0.42, 0]);
      // Three round feet underneath.
      for (let i = 0; i < 3; i++) k.add(0, orb(0.26, 16), STEEL, [Math.sin((i / 3) * TAU) * 1.0, -0.34, Math.cos((i / 3) * TAU) * 1.0], [0, 0, 0], [1, 0.8, 1]);
    }));
    const { group: head, feelers } = alienHead(m);
    head.scale.setScalar(0.8);
    head.position.y = 0.42;
    d.add(head);
    Object.assign(this, { head, feelers });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 16, 0, TAU, 0, H), glassMat);
    top.position.y = 0.5;
    top.scale.y = 1.12;
    top.renderOrder = 3;
    d.add(top);
    this.lamps = Array.from({ length: 12 }, (_, i) => {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff' }));
      l.position.set(Math.sin((i / 12) * TAU) * 1.62, 0.2, Math.cos((i / 12) * TAU) * 1.62);
      d.add(l);
      return l;
    });
    this.beam = lightCone(0.5, 1.7, 5, '#7dffc0');
    this.beam.position.y = -0.45;
    d.add(this.beam);
    Object.assign(this, { hot: 0, lx: 0, lz: 0, turn: 0 });
  }
  mouth(out) {
    return this.disc.localToWorld(out.set(0, -0.2, 1.6));
  }
  update(e, dt, t) {
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(0, e.yaw, 0);
    const vx = dt > 0 && this.px !== undefined ? (e.x - this.px) / dt : 0, vz = dt > 0 && this.px !== undefined ? (e.z - this.pz) / dt : 0;
    [this.px, this.pz] = [e.x, e.z];
    // It leans the way it slides, and rocks when it stops.
    const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
    this.lx = damp(this.lx, clamp((vx * c - vz * s) * -0.03, -0.5, 0.5), 5, dt);
    this.lz = damp(this.lz, clamp((vx * s + vz * c) * 0.02, -0.45, 0.45), 5, dt);
    const busy = ['windup', 'volley', 'dive'].includes(e.state);
    this.hot = damp(this.hot, busy ? 1 : 0, 9, dt);
    const shake = e.stun > 0 ? 0.35 : 0.05;
    this.disc.rotation.set(this.lz + (e.state === 'dive' ? 0.35 : 0) + Math.sin(t * 2.3 + e.id) * shake, 0, this.lx + Math.sin(t * 2.9 + e.id * 2) * shake);
    this.disc.position.y = Math.sin(t * 2 + e.id) * 0.12;
    this.lamps.forEach((l, i) => {
      const k = Math.pow(0.5 + 0.5 * Math.sin(t * (5 + this.hot * 9) - (i / 12) * TAU * 2), 3);
      l.material.color.set(this.hot > 0.4 ? '#ff4030' : i % 3 === 0 ? '#ffd23a' : i % 3 === 1 ? '#6affb0' : '#6ac0ff').multiplyScalar(0.4 + k * 2.6);
    });
    this.head.rotation.y = Math.sin(t * 1.3 + e.id) * 0.3;
    wobble(this.feelers, this.lz * 6, dt);
    const u = this.beam.material.uniforms;
    u.uT.value = t;
    u.uK.value = this.hot * 0.55;
    this.beam.visible = this.hot > 0.03;
  }
}

// ── The Mother Ship ───────────────────────────────────────────────────────
export class MotherView extends Machine {
  constructor() {
    super({ hot: 3 });
    start('mother');
    const m = this.mat, d = (this.disc = new THREE.Group());
    this.group.add(d);
    const prof = [[0.01, -1.7], [2.2, -1.65], [3.2, -1.2], [6.6, -0.35], [7.4, -0.05], [7.5, 0.15], [7.2, 0.35], [5, 0.95], [4.3, 1.5], [3.4, 1.75], [3.1, 2.6], [2.5, 2.9]];
    d.add(part(m, (k) => {
      k.add(0, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 80), CHROME);
      k.add(0, ring(7.45, 0.16, 80, 8), GOLD, [0, 0.12, 0], [H, 0, 0]);
      k.add(0, ring(4.4, 0.12, 60, 8), STEEL, [0, 1.42, 0], [H, 0, 0]);
      k.add(0, ring(2.6, 0.16, 48, 8), GOLD, [0, 2.88, 0], [H, 0, 0]);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        k.add(0, box(0.14, 0.1, 2.5), STEEL, [Math.sin(a) * 6, 0.68, Math.cos(a) * 6], [0.24, a, 0]);
        k.add(0, box(0.1, 0.08, 3.3), INK, [Math.sin(a) * 4.9, -0.82, Math.cos(a) * 4.9], [-0.24, a, 0]);
        // Windows, warm, all the way round.
        k.add(0, cyl(0.17, 0.17, 0.06, 14), GLOW('#ffdf9a'), [Math.sin(a) * 3.26, 2.15, Math.cos(a) * 3.26], [H, 0, -a, 'YXZ']);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.4;
        k.add(0, orb(0.8, 20), STEEL, [Math.sin(a) * 3.9, -1.2, Math.cos(a) * 3.9], [0, 0, 0], [1, 0.75, 1]);
      }
    }));
    const { group: head, feelers } = alienHead(m);
    head.scale.setScalar(2.3);
    head.position.y = 2.7;
    d.add(head);
    Object.assign(this, { head, feelers });
    const top = new THREE.Mesh(new THREE.SphereGeometry(2.5, 40, 20, 0, TAU, 0, H), glassMat);
    top.position.y = 2.88;
    top.scale.y = 1.1;
    top.renderOrder = 3;
    d.add(top);
    // The eye underneath that everything comes out of.
    this.eye = new THREE.Mesh(new THREE.CircleGeometry(1.9, 40).rotateX(H), new THREE.MeshBasicMaterial({ color: '#8affd0', fog: false }));
    this.eye.position.y = -1.76;
    d.add(this.eye);
    this.wheel = new THREE.Group();
    this.lamps = Array.from({ length: 28 }, (_, i) => {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff' }));
      l.position.set(Math.sin((i / 28) * TAU) * 6.9, 0.52, Math.cos((i / 28) * TAU) * 6.9);
      this.wheel.add(l);
      return l;
    });
    d.add(this.wheel);
    this.beam = lightCone(1.7, MOTHER.beamR, 1, '#8affc8');
    this.beam.position.y = -1.76;
    this.group.add(this.beam);
    Object.assign(this, { on: 0, hot: 0, droop: 0, lx: 0, lz: 0 });
  }
  mouth(out) {
    return this.eye.getWorldPosition(out);
  }
  /** `this.floor` (the ground under her) is set by the Moon view. */
  update(e, dt, t) {
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(0, 0, 0);
    const st = e.state, warn = st === 'windup' || st === 'slam';
    this.on = damp(this.on, st === 'beam' ? 1 : st === 'windup' && e.next === 'beam' ? 0.18 : 0, 8, dt);
    this.hot = damp(this.hot, warn || st === 'beam' || st === 'bombs' ? 1 : 0, 7, dt);
    this.droop = damp(this.droop, st === 'tired' ? 1 : 0, 6, dt);
    this.lx = damp(this.lx, clamp((e.vx ?? 0) * -0.018, -0.25, 0.25), 3, dt);
    this.lz = damp(this.lz, clamp((e.vz ?? 0) * 0.018, -0.25, 0.25), 3, dt);
    const shiver = st === 'windup' && e.next === 'slam' ? 0.03 * step(e.t, 0.2, 1) : 0;
    this.disc.rotation.set(this.lz + this.droop * 0.13 + Math.sin(t * 47) * shiver, this.disc.rotation.y + dt * (0.35 + this.hot * 0.6) * (1 - this.droop), this.lx + this.droop * 0.07 + Math.sin(t * 53) * shiver);
    this.head.rotation.y = -this.disc.rotation.y + (this.aim ?? 0) + (this.droop > 0.5 ? Math.sin(t * 6) * 0.6 : 0);
    wobble(this.feelers, this.lz * 9 + this.droop * Math.sin(t * 9) * 4, dt);
    const angry = e.hp < e.maxHp / 2;
    this.lamps.forEach((l, i) => {
      const k = Math.pow(0.5 + 0.5 * Math.sin(t * (4 + this.hot * 10) - (i / 28) * TAU * 4), 3) * (1 - this.droop * (Math.sin(t * 31 + i) > 0 ? 0.9 : 0.3));
      l.material.color.set(this.hot > 0.4 || angry ? (i % 2 ? '#ff4030' : '#ff9a30') : i % 3 === 0 ? '#ffd23a' : i % 3 === 1 ? '#6affb0' : '#6ac0ff').multiplyScalar(0.35 + k * 2.8);
    });
    this.eye.material.color.set(st === 'bombs' ? '#d08aff' : this.hot > 0.4 && st !== 'beam' ? '#ff7a4a' : '#8affd0').multiplyScalar(0.5 + this.hot * 1.6 - this.droop * 0.4);
    const u = this.beam.material.uniforms, h = Math.max(0.5, e.y - 1.76 - (this.floor ?? e.y - 12));
    this.beam.visible = this.on > 0.02;
    this.beam.scale.set(1, h + 1.2, 1);
    u.uT.value = t;
    u.uK.value = this.on * 0.9;
  }
}

/** Each kind of Moon creature's view. */
export const MOONFOLK = { green: GreenManView, ufo: UfoView, mother: MotherView };
