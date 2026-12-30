// The team on the lake: penguins in helmets with sticks as long as they are, wolves in shoulder pads, a walrus the size
// of his own goal, and the Ice Grinder: a machine for smoothing ice, with teeth, and another walrus at the wheel.
import * as THREE from 'three';
import { ball, both, limb, sculpt } from './sculpt.js';
import { BLACK, DARK, IVORY, Kit, PenguinView, STEEL, assemble, box, cyl, hardMaterial, orb, ring, thorn, tube } from './arctic.js';
import { WolfView } from './beasts.js';
import { wetMaterial } from './materials.js';
import { Rig } from './rig.js';

const { damp, clamp, lerp, smoothstep: step } = THREE.MathUtils;
const H = Math.PI / 2;
const memo = {};
const once = (k, f) => (memo[k] ??= f());
const RED = { c: '#ff1a0a', e: 1 }, AMBER = { c: '#ffab3a', e: -1 }, WOOD = { c: '#c8995a', r: 0.55 }, TAPE = { c: '#14161c', r: 0.9 }, WHITE = { c: '#eceff4', r: 0.35 }, LEATHER = { c: '#1a1c24', r: 0.5 };
const NAVY = { c: '#1b2f6e', r: 0.55 }, SCARLET = { c: '#c4201c', r: 0.5 }, RUBBER = { c: '#14161b', r: 0.75 };

/** A boot with a blade under it. `y` is the ice; `h` how high the sole stands off it. */
function skate(k, bone, x, z, { w = 0.1, len = 0.3, h = 0.1, y = 0, boot = LEATHER }) {
  k.add(bone, orb(1, 14), boot, [x, y + h + w * 0.75, z], [0, 0, 0], [w, w * 0.95, len * 0.55]);
  k.add(bone, box(w * 1.6, h * 0.16, len), DARK, [x, y + h * 1.02, z]);
  for (const s of [-1, 1]) k.add(bone, box(w * 0.4, h * 0.6, w * 0.55), WHITE, [x, y + h * 0.68, z + s * len * 0.3]);
  k.add(bone, box(w * 0.22, h * 0.42, len * 1.14), STEEL, [x, y + h * 0.2, z]);
}
/** A mesh of hard parts for bones that already have an animal on them. */
function wear(view, kits, look = {}) {
  const h = hardMaterial({ frost: 0.05, hot: 2.4, core: 2, ...look }, view.uniforms.uFlash);
  for (const [bone, geo] of Object.entries(kits)) {
    const m = new THREE.Mesh(geo, h.material);
    m.castShadow = true;
    view.rig.attach(bone, m, [0, 0, 0]);
  }
  return h.uniforms;
}
const kits = (names, f) => {
  const all = Object.fromEntries(names.map((n) => [n, new Kit()]));
  f(all);
  return Object.fromEntries(Object.entries(all).map(([n, k]) => [n, k.build()]));
};
const place = (view, e, lift, roll) => {
  view.group.position.set(e.x, e.y + lift, e.z);
  view.group.rotation.set(0, e.yaw, roll);
};

// ── Winger ────────────────────────────────────────────────────────────────
const WINGER_KIT = () => kits(['head', 'chest', 'footL', 'footR', 'tipR'], (k) => {
  // Helmet with a cage; a stripe over the top.
  k.head.add('', new THREE.SphereGeometry(0.175, 24, 12, 0, Math.PI * 2, 0, 1.75), SCARLET, [0, 1.385, 0.0], [-0.12, 0, 0], [1, 1.02, 1.12]);
  k.head.add('', box(0.05, 0.02, 0.3), WHITE, [0, 1.562, -0.01], [-0.12, 0, 0]);
  k.head.add('', ring(0.172, 0.018, 28, 8), WHITE, [0, 1.36, 0.0], [H - 0.12, 0, 0], [1, 1.12, 1]);
  for (const x of [-1, 1]) k.head.add('', orb(0.045, 10), WHITE, [0.172 * x, 1.35, 0.01], [0, 0, 0], [0.5, 1, 1]);
  // Shoulders, and a number on his back.
  k.chest.add('', new THREE.SphereGeometry(0.36, 28, 12, 0, Math.PI * 2, 0, 1.5), SCARLET, [0, 0.76, -0.01], [0, 0, 0], [1.05, 0.9, 1.06]);
  k.chest.add('', ring(0.362, 0.026, 32, 8), WHITE, [0, 0.79, -0.01], [H, 0, 0], [1.05, 1.06, 1]);
  for (const x of [-1, 1]) k.chest.add('', orb(0.105, 14), WHITE, [0.27 * x, 0.99, -0.01], [0, 0, 0], [1, 0.72, 1.1]);
  k.chest.add('', box(0.045, 0.2, 0.02), WHITE, [-0.06, 0.82, -0.385], [0.1, 0, 0]);
  for (const [w, h, x, y] of [[0.12, 0.035, 0.06, 0.9], [0.035, 0.1, 0.1, 0.86], [0.12, 0.035, 0.06, 0.82], [0.12, 0.035, 0.06, 0.735], [0.035, 0.1, 0.1, 0.78]]) k.chest.add('', box(w, h, 0.02), WHITE, [x, y, -0.385], [0.1, 0, 0]);
  for (const [s, x] of [['L', 1], ['R', -1]]) skate(k[`foot${s}`], '', 0.15 * x, 0.1, { w: 0.085, len: 0.32, h: 0.13, y: -0.12 });
  // The stick runs through the end of his flipper: most of it below.
  const t = k.tipR, q = [-0.51, 0.34, -0.03];
  t.add('', box(0.03, 1.12, 0.045), WOOD, [q[0], q[1] - 0.1, q[2]]);
  t.add('', box(0.042, 0.2, 0.056), TAPE, [q[0], q[1] + 0.38, q[2]]);
  t.add('', box(0.032, 0.085, 0.4), WOOD, [q[0], q[1] - 0.64, q[2] + 0.18]);
  t.add('', box(0.04, 0.09, 0.22), TAPE, [q[0], q[1] - 0.64, q[2] + 0.24]);
});
export class WingerView extends PenguinView {
  constructor(e = {}) {
    super(e);
    this.trim = wear(this, once('winger', WINGER_KIT));
    this.size = e.def?.scale ?? 1;
    this.wind = this.swing = this.down = this.go = 0;
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state, reel = st === 'reel', a = (e.stride ?? 0) * 3.1, x0 = clamp((e.speed ?? 0) / 8, 0, 1);
    this.go = damp(this.go, reel || st === 'windup' ? 0.1 : x0, 7, dt);
    this.wind = damp(this.wind, st === 'windup' ? step(e.t, 0, e.def.windup * 0.75) : 0, st === 'windup' ? 18 : 40, dt);
    this.swing = st === 'follow' ? Math.sin(Math.min(1, e.t / 0.4) * Math.PI) ** 0.6 : damp(this.swing, 0, 9, dt);
    this.down = damp(this.down, reel ? 1 : 0, 9, dt);
    const { go, wind, swing, down } = this, s = Math.sin(a), lean = clamp(e.lean ?? 0, -0.6, 0.6);
    place(this, e, 0.12 * this.size, -lean * 1.1 - s * 0.13 * go + down * Math.sin(t * 9) * 0.25);
    b.body.position.set(s * 0.05 * go, 0.5 - 0.03 * go, 0);
    b.body.rotation.set(0.24 * go + 0.12 + wind * 0.1 - down * 0.3, s * 0.22 * go - wind * 0.55 + swing * 0.7, 0);
    b.chest.rotation.set(0.12 * go + swing * 0.12, -s * 0.16 * go - wind * 0.35 + swing * 0.35, 0);
    b.neck.rotation.set(-0.16 * go - 0.05, wind * 0.42 - swing * 0.45, lean * 0.4);
    b.head.rotation.set(-0.12 * go + down * 0.35, wind * 0.42 - swing * 0.45, lean * 0.4 + down * Math.sin(t * 12) * 0.35);
    b.jaw.rotation.x = Math.max(swing * 0.6, down * 0.5, wind * 0.25);
    // The stick arm: across him as he goes, high behind for the shot, through and up after it.
    b.wingR.rotation.set(0.32 + wind * 1.9 - swing * 1.5 + s * 0.2 * go, 0, -0.32 - wind * 0.5 - down * 0.9);
    b.tipR.rotation.set(0.1 - wind * 0.2, 0, -0.1);
    // The other swings to balance; reeling, both go round like mill sails.
    b.wingL.rotation.set(-s * 1.0 * go - wind * 0.9 + swing * 0.8 + down * Math.sin(t * 13) * 0.8, 0, 0.35 + 0.35 * go + down * 1.0);
    b.tipL.rotation.set(0, 0, 0.15);
    for (const [k, x] of [['L', 1], ['R', -1]]) {
      const push = Math.max(0, s * x) * go;
      b[`foot${k}`].position.set(b[`foot${k}`].userData.home.x + x * push * 0.2, b[`foot${k}`].userData.home.y + Math.max(0, -s * x) * go * 0.06, b[`foot${k}`].userData.home.z - push * 0.24);
      b[`foot${k}`].rotation.set(-0.24 * go - 0.12, x * (0.15 + push * 0.6), -x * push * 0.25);
    }
    b.tail.rotation.set(0, s * 0.3 * go, 0);
    this.snow.visible = false;
    this.lamps.uHot.value = 2.4 + wind * 4 + Math.sin(t * 9 + this.ph) * 0.3;
    this.lamps.uCore.value = 0.6 + go * 0.8;
  }
}

// ── Checker ───────────────────────────────────────────────────────────────
const CHECKER_KIT = () => kits(['head', 'chest', 'fpL', 'fpR', 'hpL', 'hpR'], (k) => {
  k.head.add('', new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, 1.6), NAVY, [0, 1.24, 0.77], [0.25, 0, 0], [0.95, 0.92, 1.08]);
  k.head.add('', box(0.07, 0.022, 0.36), { c: '#f2c230', r: 0.4 }, [0, 1.42, 0.76], [0.3, 0, 0]);
  // A cage over the muzzle.
  for (const y of [1.1, 1.18]) k.head.add('', new THREE.TorusGeometry(0.15, 0.011, 6, 24, Math.PI), STEEL, [0, y, 1.02], [H, 0, 0], [0.9, 1.35, 1]);
  for (const x of [-0.09, 0, 0.09]) k.head.add('', tube([[x, 1.27, 1.03], [x, 1.18, 1.225 - Math.abs(x) * 0.5], [x, 1.06, 1.2 - Math.abs(x) * 0.5]], [0.01, 0.01], { n: 5, seg: 8 }), STEEL);
  // Shoulder pads like a pair of dustbin lids, with a spike on each.
  k.chest.add('', new THREE.SphereGeometry(0.34, 26, 10, 0, Math.PI * 2, 0, 1.25), NAVY, [0, 0.86, 0.27], [0, 0, 0], [1, 0.82, 1.05]);
  k.chest.add('', ring(0.32, 0.022, 32, 8), { c: '#f2c230', r: 0.4 }, [0, 0.95, 0.27], [H, 0, 0], [1.0, 1.06, 1]);
  for (const x of [-1, 1]) {
    k.chest.add('', new THREE.SphereGeometry(0.21, 22, 10, 0, Math.PI * 2, 0, 1.45), WHITE, [0.29 * x, 0.94, 0.3], [0, 0, -0.75 * x], [1, 0.85, 1.25]);
    k.chest.add('', ring(0.2, 0.024, 24, 8), NAVY, [0.31 * x, 0.955, 0.3], [H, 0.75 * x, 0], [1, 1.25, 1]);
    k.chest.add('', thorn(0.05, 0.2, [0.75 * x, 0.7, 0], 8), STEEL, [0.4 * x, 1.06, 0.3]);
    for (const [f, z] of [['fp', 0.41], ['hp', -0.53]]) skate(k[`${f}${x > 0 ? 'L' : 'R'}`], '', 0.15 * x, z, { w: 0.075, len: 0.27, h: 0.1, y: -0.1 });
  }
});
export class CheckerView extends WolfView {
  constructor(e = {}) {
    super({ scale: e.def?.scale ?? 1.5, alpha: false, coat: 'grey' });
    this.group.rotation.order = 'YXZ';
    this.size = e.def?.scale ?? 1.5;
    this.trim = wear(this, once('checker', CHECKER_KIT));
    this.as = {};
    this.down = 0;
  }
  update(e, dt, t) {
    const st = e.state, down = st === 'tired' || st === 'reel', b = this.rig.bones;
    // Long gliding strides, not a gallop.
    Object.assign(this.as, e, { speed: down ? 0 : (e.speed ?? 0) * 0.42, state: st === 'charge' ? 'run' : st, stun: down ? 1 : 0, id: e.id ?? 0 });
    super.update(this.as, down ? dt * 0.3 : dt, t);
    this.down = damp(this.down, down ? 1 : 0, 8, dt);
    this.low = damp(this.low ?? 0, st === 'charge' ? 1 : 0, 9, dt);
    this.group.position.y += 0.1 * this.size - this.low * 0.12;
    this.group.rotation.x = this.down * -0.16 + this.low * 0.1;
    this.group.rotation.z = -clamp(e.lean ?? 0, -0.6, 0.6) * 1.1 + this.down * Math.sin(t * 5.5) * 0.12;
    // Head down like a ram on the charge; going round in circles after it.
    b.neck.rotation.x += this.low * 0.42;
    b.head.rotation.z = this.down * Math.sin(t * 6) * 0.35;
    b.jaw.rotation.x += this.low * 0.2 + this.down * 0.15;
    this.trim.uHot.value = 2;
  }
}

// ── Goalkeeper ────────────────────────────────────────────────────────────
const GOALIE_BONES = [
  { name: 'hips', pos: [0, 0.8, 0] }, { name: 'chest', parent: 'hips', pos: [0, 1.3, 0] }, { name: 'head', parent: 'chest', pos: [0, 2.0, 0.1] }, { name: 'jaw', parent: 'head', pos: [0, 1.98, 0.36] },
  ...['L', 'R'].flatMap((s) => {
    const x = s === 'L' ? 1 : -1;
    return [{ name: `arm${s}`, parent: 'chest', pos: [0.62 * x, 1.72, 0] }, { name: `fore${s}`, parent: `arm${s}`, pos: [1.0 * x, 1.28, 0.2] }, { name: `leg${s}`, parent: 'hips', pos: [0.4 * x, 0.72, 0.02] }];
  }),
];
const goalieGeometry = () => once('goalie', () => {
  const HIDE = '#7a5344', DUN = '#5c3d33', PALE = '#c9a48c';
  const body = sculpt([
    ball('hips', [0, 0.86, 0], [0.72, 0.62, 0.62], { color: HIDE }),
    ball('chest', [0, 1.42, 0], [0.7, 0.6, 0.56], { color: HIDE }),
    limb('head', [0, 1.8, 0.04], [0, 2.14, 0.1], 0.42, 0.36, { color: HIDE }),
    ball('head', [0, 2.2, 0.12], [0.37, 0.34, 0.38], { color: HIDE }),
    ...both(ball('head', [0.15, 2.07, 0.43], [0.19, 0.17, 0.17], { color: PALE, k: 0.05 })),
    ball('head', [0, 2.2, 0.52], [0.08, 0.055, 0.05], { color: '#20130f', k: 0.03 }),
    ball('jaw', [0, 1.92, 0.36], [0.17, 0.09, 0.15], { color: DUN, k: 0.04 }),
    ...both(limb('head', [0.05, 2.36, 0.42], [0.25, 2.42, 0.3], 0.05, 0.06, { color: DUN, k: 0.05 })),
    ...both(limb('armL', [0.55, 1.68, 0], [1.0, 1.28, 0.2], 0.25, 0.19, { color: HIDE })),
    ...both(limb('foreL', [1.0, 1.28, 0.2], [1.12, 1.0, 0.55], 0.19, 0.17, { color: HIDE })),
    ...both(limb('legL', [0.38, 0.72, 0.02], [0.42, 0.24, 0.05], 0.28, 0.2, { color: DUN })),
  ], GOALIE_BONES, { cell: 0.05, blend: 0.12, soft: 0.09, pad: 0.12 });
  const k = new Kit(GOALIE_BONES), shell = (pts, a = 0, len = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 36, a, len);
  // His jersey: scarlet, with a white band and the number one.
  k.add('chest', shell([[0.72, 1.06], [0.745, 1.3], [0.735, 1.5], [0.66, 1.76], [0.5, 1.94]]), SCARLET, [0, 0, 0], [0, 0, 0], [1, 1, 0.84]);
  k.add('chest', shell([[0.755, 1.24], [0.76, 1.3], [0.757, 1.38]]), WHITE, [0, 0, 0], [0, 0, 0], [1, 1, 0.84]);
  k.add('hips', shell([[0.66, 0.55], [0.75, 0.75], [0.76, 0.95], [0.72, 1.14]]), SCARLET, [0, 0, 0], [0, 0, 0], [1, 1, 0.88]);
  k.add('hips', shell([[0.7, 0.58], [0.735, 0.66], [0.752, 0.74]]), WHITE, [0, 0, 0], [0, 0, 0], [1, 1, 0.88]);
  for (const s of [-1, 1]) {
    const z = s * 0.61;
    k.add('chest', box(0.1, 0.42, 0.03), WHITE, [0, 1.55, z], [s * -0.2, 0, 0]);
    k.add('chest', box(0.24, 0.07, 0.03), WHITE, [0, 1.34, z * 1.05], [s * -0.1, 0, 0]);
  }
  // Mask: a white bowl with flames up the sides, a cage, and two red eyes behind it.
  k.add('head', new THREE.SphereGeometry(0.45, 32, 16, 0, Math.PI * 2, 0, 1.45), WHITE, [0, 2.2, 0.06], [-0.28, 0, 0], [0.96, 0.98, 1.05]);
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) k.add('head', thorn(0.07, 0.34 - i * 0.06, [0.05 * x, 0.55 + i * 0.1, -1], 4), i % 2 ? AMBER : SCARLET, [x * (0.395 + i * 0.012), 2.22 + i * 0.11, 0.24 - i * 0.05], [0, 0, 0], [0.35, 1, 1]);
  for (let i = 0; i < 4; i++) k.add('head', new THREE.TorusGeometry(0.385 - Math.abs(i - 1.5) * 0.02, 0.016, 6, 30, Math.PI), STEEL, [0, 2.42 - i * 0.12, 0.14], [H, 0, 0], [1, 1.28, 1]);
  for (const x of [-0.24, -0.08, 0.08, 0.24]) k.add('head', tube([[x, 2.5, 0.46 - Math.abs(x) * 0.35], [x, 2.28, 0.655 - Math.abs(x) * 0.5], [x, 2.04, 0.65 - Math.abs(x) * 0.5]], [0.014, 0.014], { n: 5, seg: 10 }), STEEL);
  k.pair('head', orb(0.045, 12), RED, [0.145, 2.32, 0.45]);
  for (const x of [-1, 1]) {
    k.add('head', tube([[0.13 * x, 1.98, 0.5], [0.15 * x, 1.72, 0.6], [0.13 * x, 1.44, 0.56]], [0.055, 0.045, 0.012], { n: 10, seg: 14 }), IVORY);
    for (let i = 0; i < 4; i++) k.add('head', tube([[(0.12 + i * 0.05) * x, 2.06 - i * 0.03, 0.58 - i * 0.03], [(0.3 + i * 0.07) * x, 2.0 - i * 0.06, 0.68 - i * 0.04], [(0.42 + i * 0.07) * x, 1.86 - i * 0.07, 0.62 - i * 0.05]], [0.012, 0.004], { n: 4, seg: 8 }), IVORY);
  }
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    // Leg pads as wide as doors.
    const b = `leg${s}`;
    k.add(b, box(0.66, 1.12, 0.24), WHITE, [0.44 * x, 0.6, 0.42], [-0.08, x * 0.1, 0]);
    for (const [y, c] of [[0.28, SCARLET], [0.62, NAVY], [0.94, SCARLET]]) k.add(b, box(0.68, 0.13, 0.26), c, [0.44 * x, y, 0.42 + (0.6 - y) * 0.08 + 0.004], [-0.08, x * 0.1, 0]);
    for (const q of [-0.27, 0.27]) k.add(b, box(0.1, 1.14, 0.3), { c: '#d5d9e2', r: 0.4 }, [(0.44 + q) * x, 0.6, 0.43], [-0.08, x * 0.1, 0]);
    skate(k, b, 0.44 * x, 0.12, { w: 0.17, len: 0.62, h: 0.16, y: -0.12 });
    k.add(`arm${s}`, new THREE.SphereGeometry(0.33, 22, 12, 0, Math.PI * 2, 0, 1.6), SCARLET, [0.66 * x, 1.72, 0], [0, 0, -0.7 * x], [1, 0.9, 1]);
    k.add(`arm${s}`, ring(0.27, 0.035, 24, 8), WHITE, [0.86 * x, 1.45, 0.1], [H - 0.35, 0, x * 0.75]);
  }
  // Blocker and a broad stick on the right; a glove like a frying pan on the left.
  k.add('foreR', box(0.44, 0.66, 0.13), WHITE, [-1.16, 1.05, 0.74], [-0.2, 0, 0]);
  k.add('foreR', box(0.46, 0.1, 0.15), SCARLET, [-1.16, 1.18, 0.725], [-0.2, 0, 0]);
  k.add('foreR', box(0.46, 0.1, 0.15), NAVY, [-1.16, 0.92, 0.77], [-0.2, 0, 0]);
  const bar = (a, b, w, d, look) => {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), dir = q.clone().sub(p), n = dir.length();
    k.add('foreR', box(w, n, d).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())), look, p.add(q).multiplyScalar(0.5).toArray());
  };
  bar([-1.12, 1.62, 0.52], [-0.86, 0.72, 0.86], 0.06, 0.085, WOOD);
  bar([-1.13, 1.66, 0.5], [-1.06, 1.42, 0.6], 0.08, 0.1, TAPE);
  bar([-0.88, 0.78, 0.84], [-0.62, 0.0, 1.06], 0.19, 0.06, WOOD);
  bar([-0.66, 0.0, 1.05], [0.22, 0.02, 1.16], 0.2, 0.055, WOOD);
  bar([-0.3, 0.005, 1.095], [0.18, 0.018, 1.155], 0.215, 0.065, TAPE);
  k.add('foreL', new THREE.SphereGeometry(0.34, 22, 12, 0, Math.PI * 2, 0, 1.4), { c: '#7a4a24', r: 0.7 }, [1.16, 1.02, 0.66], [H + 0.15, 0, 0], [1, 0.6, 1.15]);
  k.add('foreL', ring(0.335, 0.045, 26, 8), { c: '#54300f', r: 0.8 }, [1.16, 1.0, 0.72], [0.15, 0, 0], [1, 1.15, 1]);
  return { body, hard: k.build() };
});
export class GoalieView {
  constructor(e = {}) {
    this.size = e.def?.scale ?? 1.35;
    assemble(this, GOALIE_BONES, goalieGeometry(), wetMaterial({ rim: '#ffb0a0', rimPower: 0.35, roughness: 0.5 }), { hot: 3, core: 2, frost: 0.05 }, this.size);
    this.flat = this.wide = this.cock = this.mope = this.pant = this.shot = 0;
    this.roll = 0;
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state, go = (v, on, a = 12, z = 7) => (this[v] = damp(this[v], on ? 1 : 0, on ? a : z, dt));
    go('flat', st === 'sprawl' || st === 'tired', 16, 4);
    go('pant', st === 'tired', 6);
    go('mope', st === 'sulk', 8);
    go('cock', st === 'windup' && e.lunges, 9);
    go('shot', st === 'windup' && !e.lunges && Math.sin(e.t * 22) > -0.2, 22, 22);
    this.roll = damp(this.roll, clamp((e.vx ?? 0) * 0.05, -0.3, 0.3), 8, dt);
    const { flat, pant, mope, cock, shot } = this, side = Math.sin((e.stride ?? 0) * 4), move = clamp((e.speed ?? 0) / 4, 0, 1) * (1 - flat), sway = Math.sin(t * 2.6) * (1 - flat) * (1 - mope);
    place(this, e, 0.14 * this.size * (1 - flat * 0.6), this.roll * Math.cos(e.yaw) * (1 - flat) + sway * 0.03);
    // Down he goes, full length along the ice.
    this.group.rotation.x = flat * 1.32 - cock * 0.12;
    this.group.position.y += flat * 0.62 * this.size;
    b.hips.position.set(sway * 0.05, 0.72 - cock * 0.1 + mope * 0.02 + Math.abs(side) * 0.03 * move, 0);
    b.hips.rotation.set(0.12 * (1 - flat), sway * 0.05, 0);
    b.chest.rotation.set(0.18 - cock * 0.45 + mope * 0.35 - flat * 0.28 + Math.sin(t * (3 + pant * 6)) * (0.015 + pant * 0.03), shot * 0.3, sway * 0.04);
    b.head.rotation.set(-0.24 + mope * 0.7 - flat * 0.7 - cock * 0.2, sway * 0.12 + mope * Math.sin(t * 9) * 0.3 + pant * Math.sin(t * 5) * 0.35, 0);
    b.jaw.rotation.x = 0.08 + Math.max(cock, flat * (1 - pant)) * 0.5 + pant * (0.25 + 0.12 * Math.sin(t * 9)) + mope * 0.3;
    // Glove up, stick down; both flung out when he dives. When they've scored he beats the ice with it.
    const bang = mope * Math.max(0, Math.sin(e.t * 13));
    b.armL.rotation.set(-0.55 - flat * 1.6 + cock * 0.6 + mope * 0.5, -cock * 0.5, 0.45 + flat * 0.5 + cock * 0.55 - mope * 0.3 + pant * Math.sin(t * 8) * 0.15);
    b.foreL.rotation.set(-0.75 * (1 - flat) + 0.2 * mope, 0, 0.15);
    b.armR.rotation.set(-0.05 - flat * 1.9 + cock * 0.8 - bang * 1.9 - shot * 0.5, cock * 0.5 + shot * 0.6, -0.12 - flat * 0.4 - cock * 0.4 - pant * Math.sin(t * 8 + 1) * 0.15);
    b.foreR.rotation.set(0.1 - bang * 0.4, 0, 0.08);
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      const push = Math.max(0, side * x) * move;
      b[`leg${s}`].rotation.set(-0.1 * (1 - flat) + flat * 0.16 + pant * Math.sin(t * 7 + x * 1.5) * 0.18, x * 0.12, x * (0.1 + push * 0.28 + flat * 0.32));
    }
    this.lamps.uHot.value = pant > 0.5 ? 0.6 : 3 + cock * 4 + shot * 3 + Math.sin(t * 9) * 0.3;
  }
  mouth(out) {
    return this.rig.bones.jaw.getWorldPosition(out);
  }
}

// ── The Ice Grinder ───────────────────────────────────────────────────────
const WHEELS = [['FL', 1, 1.25], ['FR', -1, 1.25], ['BL', 1, -1.35], ['BR', -1, -1.35]], TYRE = 0.62;
const GRINDER_BONES = [
  { name: 'base', pos: [0, 0, 0] }, { name: 'body', parent: 'base', pos: [0, 0.7, -1.35] },
  { name: 'jaw', parent: 'body', pos: [0, 1.0, 1.7] }, { name: 'drum', parent: 'body', pos: [0, 0.46, 2.42] }, { name: 'chute', parent: 'body', pos: [0.75, 2.5, 1.0] },
  { name: 'driver', parent: 'body', pos: [0, 2.3, -1.15] }, { name: 'nut', parent: 'driver', pos: [0, 3.0, -1.1] }, { name: 'wheel', parent: 'body', pos: [0, 2.62, -0.55] }, { name: 'beacon', parent: 'body', pos: [-0.95, 2.9, -1.9] },
  ...WHEELS.map(([n, x, z]) => ({ name: `w${n}`, parent: 'base', pos: [1.28 * x, TYRE, z] })),
];
const grinderGeometry = () => once('grinder', () => {
  const k = new Kit(GRINDER_BONES), PAINT = { c: '#2a62b8', m: 0.25, r: 0.32 }, CREAM = { c: '#ece4cf', m: 0.1, r: 0.4 }, RUST = { c: '#6e4028', m: 0.4, r: 0.8 }, IRON = { c: '#3a4150', m: 0.75, r: 0.42 }, HIDE = { c: '#7a5344', r: 0.6 };
  // Chassis and the great snow bin in front: a snub nose, cream above, blue below, a red line between.
  k.add('body', box(1.9, 0.42, 4.5), IRON, [0, 0.82, -0.05]);
  k.add('body', box(2.5, 1.1, 2.5), PAINT, [0, 1.42, 0.72]);
  k.add('body', box(2.56, 0.72, 2.56), CREAM, [0, 2.2, 0.72]);
  k.add('body', box(2.6, 0.12, 2.6), SCARLET, [0, 1.86, 0.72]);
  k.add('body', box(2.66, 0.1, 2.66), STEEL, [0, 2.58, 0.72]);
  k.add('body', new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, H).scale(1.16, 0.34, 1.16), { c: '#e6eef8', r: 0.95 }, [0, 2.6, 0.72]);
  // Behind: engine under slatted covers, the deck he sits on, a tank for the water, a towel to wipe the ice with.
  k.add('body', box(2.2, 0.95, 1.9), PAINT, [0, 1.42, -1.55]);
  k.add('body', box(2.24, 0.1, 1.94), SCARLET, [0, 1.86, -1.55]);
  for (const x of [-1, 1]) for (let i = 0; i < 6; i++) k.add('body', box(0.05, 0.06, 1.2), DARK, [1.115 * x, 1.12 + i * 0.12, -1.55], [0, 0, 0.35 * x]);
  k.add('body', cyl(0.42, 0.42, 1.9, 26), STEEL, [0, 1.95, -2.35], [0, 0, H]);
  for (const x of [-0.7, 0, 0.7]) k.add('body', ring(0.43, 0.035, 26, 8), IRON, [x, 1.95, -2.35], [0, H, 0]);
  k.add('body', box(2.5, 0.2, 0.7), IRON, [0, 0.24, -2.45]);
  k.add('body', box(2.5, 0.16, 0.32), { c: '#a8b6c8', r: 0.95 }, [0, 0.1, -2.85]);
  for (const x of [-1, 1]) k.add('body', cyl(0.05, 0.05, 1.5, 10), STEEL, [0.9 * x, 0.85, -2.55], [0.35, 0, 0]);
  // Rivets, patches, rust: it has been at this a long time.
  for (const x of [-1, 1]) {
    for (let i = 0; i < 8; i++) for (const y of [0.98, 1.74]) k.add('body', orb(0.035, 6), STEEL, [1.27 * x, y, -0.4 + i * 0.32]);
    k.add('body', box(0.03, 0.42, 0.6), RUST, [1.262 * x, 1.34, 0.2 + x * 0.3], [0, 0, 0]);
    k.add('body', box(0.05, 0.34, 0.9), IRON, [1.29 * x, 2.2, 0.95]);
    // Exhausts, with flames in them.
    k.add('body', tube([[0.95 * x, 1.7, -2.3], [1.32 * x, 1.9, -2.35], [1.34 * x, 2.7, -2.35], [1.34 * x, 3.35, -2.5]], [0.13, 0.13, 0.13, 0.15], { n: 14, seg: 22 }), STEEL);
    k.add('body', ring(0.15, 0.035, 18, 8), RUST, [1.34 * x, 3.35, -2.5], [H - 0.2, 0, 0]);
    k.add('body', cyl(0.115, 0.115, 0.03, 16), { c: '#ff6a1a', e: -1 }, [1.34 * x, 3.32, -2.49], [-0.2, 0, 0]);
    // Mudguards.
    for (const z of [1.25, -1.35]) k.add('body', new THREE.CylinderGeometry(TYRE + 0.14, TYRE + 0.14, 0.5, 22, 1, true, 0, Math.PI).rotateZ(H), PAINT, [1.28 * x, 0.66, z]);
  }
  // The face: eyes under a scowl, and a jaw that drops open on rows of steel.
  for (const x of [-1, 1]) {
    k.add('body', cyl(0.3, 0.34, 0.2, 26), STEEL, [0.68 * x, 2.02, 2.02], [H, 0, 0]);
    k.add('body', new THREE.SphereGeometry(0.26, 20, 10, 0, Math.PI * 2, 0, H).rotateX(H).scale(1, 1, 0.5), RED, [0.68 * x, 2.02, 2.1]);
    k.add('body', box(0.8, 0.2, 0.3), PAINT, [0.66 * x, 2.32, 2.12], [0.1, 0, x * 0.34]);
  }
  k.add('body', box(2.3, 0.16, 0.7), IRON, [0, 1.62, 2.2]);
  k.add('body', box(2.2, 0.7, 0.1), BLACK, [0, 1.25, 1.96]);
  for (let i = 0; i < 9; i++) k.add('body', thorn(0.12, 0.38, [0, -1, 0.1], 4), IVORY, [(i - 4) * 0.255, 1.56, 2.46]);
  k.add('jaw', box(2.4, 0.2, 0.95), IRON, [0, 0.86, 2.15]);
  k.add('jaw', box(2.42, 0.08, 0.1), SCARLET, [0, 0.9, 2.62]);
  for (let i = 0; i < 8; i++) k.add('jaw', thorn(0.12, 0.34, [0, 1, 0.1], 4), IVORY, [(i - 3.5) * 0.275, 0.94, 2.48]);
  for (const x of [-1, 1]) k.add('jaw', box(0.14, 0.42, 0.9), IRON, [1.16 * x, 0.72, 2.1]);
  // The drum underneath: a screw of blades that eats the ice.
  k.add('drum', cyl(0.17, 0.17, 2.3, 16), STEEL, [0, 0.46, 2.42], [0, 0, H]);
  for (let i = 0; i < 30; i++) {
    const a = i * 0.72, x = (i / 29 - 0.5) * 2.2;
    k.add('drum', box(0.06, 0.3, 0.13), i % 3 ? STEEL : SCARLET, [x, 0.46 + Math.cos(a) * 0.27, 2.42 + Math.sin(a) * 0.27], [a, 0, 0.3]);
  }
  // The chute the snow comes out of.
  k.add('chute', cyl(0.3, 0.34, 0.3, 20), STEEL, [0.75, 2.7, 1.0]);
  k.add('chute', tube([[0.75, 2.75, 1.0], [0.75, 3.3, 1.0], [0.75, 3.55, 1.45], [0.75, 3.4, 1.85]], [0.23, 0.23, 0.24, 0.28], { n: 16, seg: 24 }), SCARLET);
  k.add('chute', ring(0.28, 0.045, 22, 8), STEEL, [0.75, 3.4, 1.85], [0.36, 0, 0]);
  // His seat, a wheel to wrench at, a row of levers.
  k.add('body', box(1.0, 0.14, 0.8), RUBBER, [0, 2.0, -1.3]);
  k.add('body', box(1.0, 0.95, 0.16), RUBBER, [0, 2.45, -1.72], [-0.15, 0, 0]);
  k.add('body', cyl(0.05, 0.06, 0.85, 10), IRON, [0, 2.3, -0.62], [-0.45, 0, 0]);
  k.add('wheel', ring(0.32, 0.045, 28, 8), RUBBER, [0, 2.68, -0.75], [H - 0.6, 0, 0]);
  for (const a of [0, 2.1, 4.2]) k.add('wheel', cyl(0.022, 0.022, 0.32, 8), STEEL, [Math.sin(a) * 0.16, 2.68 + Math.cos(a) * 0.16 * 0.56, -0.75 - Math.cos(a) * 0.16 * 0.83], [H - 0.6 + 0, 0, 0]);
  for (const x of [0.62, 0.74, 0.86]) k.add('body', cyl(0.018, 0.018, 0.5, 6), STEEL, [x, 2.2, -0.85], [-0.2 + x * 0.3, 0, 0]), k.add('body', orb(0.055, 10), SCARLET, [x, 2.45, -0.88 - x * 0.05]);
  // Him: small, for a walrus, and furious; a flying cap, goggles, a scarf.
  k.add('driver', orb(0.5, 24), HIDE, [0, 2.45, -1.25], [0, 0, 0], [1.05, 1.05, 0.9]);
  k.add('driver', box(1.02, 0.12, 0.5), { c: '#f2c230', r: 0.5 }, [0, 2.4, -1.05], [0.1, 0, 0]);
  for (const x of [-1, 1]) k.add('driver', tube([[0.42 * x, 2.7, -1.2], [0.62 * x, 2.55, -0.95], [0.3 * x, 2.68, -0.72]], [0.14, 0.12, 0.13], { n: 12, seg: 14 }), HIDE);
  k.add('nut', orb(0.38, 24), HIDE, [0, 3.12, -1.12], [0, 0, 0], [1, 0.95, 1]);
  k.add('nut', new THREE.SphereGeometry(0.41, 26, 12, 0, Math.PI * 2, 0, 1.5), { c: '#4a2c18', r: 0.75 }, [0, 3.15, -1.15], [-0.25, 0, 0]);
  k.pair('nut', orb(0.17, 16), { c: '#c9a48c', r: 0.6 }, [0.12, 2.98, -0.78], [0, 0, 0], [1, 0.85, 0.8]);
  k.add('nut', orb(0.06, 10), BLACK, [0, 3.08, -0.66]);
  for (const x of [-1, 1]) {
    k.add('nut', cyl(0.12, 0.12, 0.1, 20), { c: '#c98d3a', m: 0.8, r: 0.3 }, [0.14 * x, 3.22, -0.77], [H, 0, 0]);
    k.add('nut', cyl(0.095, 0.095, 0.03, 20), AMBER, [0.14 * x, 3.22, -0.71], [H, 0, 0]);
    k.add('nut', tube([[0.1 * x, 2.9, -0.72], [0.12 * x, 2.7, -0.64], [0.1 * x, 2.5, -0.68]], [0.045, 0.035, 0.01], { n: 9, seg: 10 }), IVORY);
    k.add('nut', box(0.12, 0.34, 0.05), { c: '#4a2c18', r: 0.75 }, [0.38 * x, 2.98, -1.1], [0, H, 0.12 * x]);
  }
  k.add('nut', ring(0.36, 0.1, 24, 8), SCARLET, [0, 2.8, -1.15], [H, 0, 0]);
  k.add('nut', box(0.2, 0.09, 0.75), SCARLET, [0.24, 2.82, -1.65], [0.2, 0.3, 0]);
  // A light that goes round.
  k.add('beacon', cyl(0.13, 0.16, 0.1, 18), IRON, [-0.95, 2.92, -1.9]);
  k.add('body', cyl(0.035, 0.035, 1.0, 8), IRON, [-0.95, 2.4, -1.9]);
  k.add('beacon', new THREE.SphereGeometry(0.12, 18, 10, 0, Math.PI * 2, 0, H).scale(1, 1.5, 1), { c: '#ff8a1a', e: 1 }, [-0.95, 2.97, -1.9]);
  // Tyres with studs in them.
  for (const [n, x, z] of WHEELS) {
    const b = `w${n}`;
    k.add(b, new THREE.TorusGeometry(TYRE - 0.17, 0.2, 14, 30), RUBBER, [1.28 * x, TYRE, z], [0, H, 0]);
    k.add(b, cyl(0.3, 0.3, 0.3, 22), CREAM, [1.28 * x, TYRE, z], [0, 0, H]);
    k.add(b, cyl(0.12, 0.12, 0.36, 12), SCARLET, [1.28 * x, TYRE, z], [0, 0, H]);
    for (let i = 0; i < 16; i++) for (const q of [-0.09, 0.09]) {
      const a = (i + (q > 0 ? 0.5 : 0)) * (Math.PI / 8);
      k.add(b, thorn(0.035, 0.08, [0, Math.cos(a), Math.sin(a)], 5), STEEL, [1.28 * x + q, TYRE + Math.cos(a) * (TYRE - 0.01), z + Math.sin(a) * (TYRE - 0.01)]);
    }
  }
  return k.build();
});
export class GrinderView {
  constructor(e = {}) {
    const rig = (this.rig = new Rig(GRINDER_BONES));
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    rig.group.scale.setScalar((e.def?.scale ?? 1) * 1.12);
    this.group.add(rig.group);
    this.uniforms = { uFlash: { value: 0 } };
    const h = hardMaterial({ hot: 3, core: 2, frost: 0.3 }, this.uniforms.uFlash);
    this.lamps = h.uniforms;
    rig.skin(grinderGeometry(), h.material, { warm: true });
    this.rear = this.gape = this.shake = this.stuck = this.aim = this.lean = 0;
    this.roll = this.grind = 0;
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state, angry = e.hp < e.maxHp * 0.5, v = e.speed ?? 0, stuck = st === 'tired';
    // Up on its back wheels, hanging there, and down.
    const up = st === 'rear' ? step(e.t, 0, 0.62) * (1 - step(e.t, 0.94, 1.05)) : 0;
    this.rear = st === 'rear' ? up : damp(this.rear, 0, 14, dt);
    this.gape = damp(this.gape, st === 'charge' ? 1 : st === 'rev' ? 0.6 + 0.4 * Math.sin(t * 30) : st === 'rear' ? 0.9 : stuck ? 0.35 : 0.12 + 0.08 * Math.sin(t * 5), 12, dt);
    this.shake = damp(this.shake, st === 'rev' ? 1 : st === 'charge' || st === 'donut' ? 0.5 : stuck ? 0.25 : 0.12, 9, dt);
    this.stuck = damp(this.stuck, stuck ? 1 : 0, 7, dt);
    this.aim = damp(this.aim, st === 'blow' ? 1 : 0, 8, dt);
    this.lean = damp(this.lean, clamp(e.lean ?? 0, -0.6, 0.6) * 0.35 + (st === 'donut' ? 0.12 : 0), 5, dt);
    this.roll += dt * (st === 'rev' ? 30 : stuck ? -9 * Math.max(0, Math.sin(t * 3)) : v / TYRE);
    this.grind += dt * (st === 'charge' || st === 'rev' ? 34 : st === 'donut' ? 26 : 9) * (1 - this.stuck * 0.9);
    const j = this.shake * 0.028;
    place(this, e, 0, this.lean);
    b.base.position.set(Math.sin(t * 71) * j, 0, 0);
    b.base.rotation.set(-this.rear * 0.0, 0, 0);
    // It pivots about the back axle, so only the front leaves the ice.
    b.body.rotation.set(-this.rear * 0.62 + this.stuck * 0.09 + Math.sin(t * 53) * j * 0.35 + Math.sin(t * 6) * 0.012, 0, Math.sin(t * 67 + 1) * j * 0.6);
    b.body.position.copy(b.body.userData.home).y += Math.sin(t * 83) * j;
    for (const n of ['FL', 'FR']) {
      const h = b[`w${n}`].userData.home, a = this.rear * 0.62, dz = 2.6, dy = 0;
      b[`w${n}`].position.set(h.x, h.y + Math.sin(a) * dz + dy, h.z - (1 - Math.cos(a)) * dz);
    }
    for (const [n] of WHEELS) {
      b[`w${n}`].rotation.set(this.roll, 0, 0);
      if (n[0] === 'F') b[`w${n}`].rotation.set(this.roll, clamp((e.lean ?? 0) * 1.4, -0.5, 0.5), 0, 'YXZ');
    }
    b.jaw.rotation.x = this.gape * 0.5;
    b.drum.rotation.x = this.grind;
    b.chute.rotation.y = this.aim * (st === 'blow' ? (e.side ?? 1) * 0.75 * (1 - (2 * (e.shots ?? 0)) / 14) : 0);
    b.wheel.rotation.z = Math.sin(t * 7) * 0.7;
    b.beacon.rotation.y = t * 6;
    // At the wheel: bouncing in his seat, shouting; his head going round when it's all gone wrong.
    b.driver.rotation.set(-0.06 + this.shake * 0.12 * Math.sin(t * 23) + this.rear * 0.4, Math.sin(t * 3) * 0.12, Math.sin(t * 7) * 0.05);
    b.nut.rotation.set(this.rear * 0.25 + this.stuck * 0.2, Math.sin(t * 2.3) * 0.25 * (1 - this.stuck), this.stuck * Math.sin(t * 6) * 0.45);
    this.lamps.uHot.value = stuck ? 0.5 + 0.8 * Math.max(0, Math.sin(t * 25)) : (angry ? 4 : 2.6) + this.gape * 2.4 + Math.sin(t * 20) * 0.6 * this.shake;
    this.lamps.uCore.value = 1.6 + this.shake * 4 + (angry ? 1.5 : 0);
  }
  mouth(out) {
    return this.rig.bones.jaw.getWorldPosition(out);
  }
  /** Where its smoke comes out: the left pipe (1) or the right (-1). */
  pipe(x, out) {
    return this.rig.bones.body.localToWorld(out.set(1.34 * x, 3.4, -2.52).sub(this.rig.rest.body));
  }
  spout(out) {
    return this.rig.bones.chute.localToWorld(out.set(0.75, 3.4, 1.95).sub(this.rig.rest.chute));
  }
}
