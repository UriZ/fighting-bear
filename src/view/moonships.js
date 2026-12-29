// Everything he goes to the Moon in: the tall rocket, the ship with the gold lander on its nose, and the buggy.
// Ships and buggy point along +Z with the floor he stands on at y = 0 (the lander: its feet). `userData.grips` are where his paws hold on.
import * as THREE from 'three';
import { Kit, box, cyl, hardMaterial, orb, ring } from './arctic.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { additive, glassMat, part } from './martians.js';
import { fabrics, shipSkins } from './fabric.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const H = Math.PI / 2, TAU = Math.PI * 2, { lerp } = THREE.MathUtils;
const WHITE = { c: '#eef0f2', m: 0.05, r: 0.45 }, BLACK = { c: '#17181c', m: 0.2, r: 0.5 }, SILVER = { c: '#c3cad2', m: 0.85, r: 0.3 }, GREY = { c: '#6d747e', m: 0.6, r: 0.45 };
const GOLD = { c: '#e0a63a', m: 0.9, r: 0.32 }, GOLD_DK = { c: '#a8701c', m: 0.9, r: 0.4 }, RED = { c: '#c8262a', m: 0.15, r: 0.4 }, INK = { c: '#1b1c20', m: 0.4, r: 0.5 }, SEAT = { c: '#a3683a', m: 0, r: 0.75 };
const lamp = (c) => ({ c, e: 1 });
const metal = () => {
  const h = hardMaterial({ hot: 2.4, core: 3, frost: 0 });
  h.material.side = THREE.DoubleSide;
  return h;
};
const dome = (r, s, at) => {
  const g = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 18, 0, TAU, 0, H), glassMat);
  g.scale.set(...s);
  g.position.set(...at);
  g.renderOrder = 3;
  return g;
};

/** Several shapes in one painted material: each is [geometry, place, turn]. */
function wrap(mat, list) {
  const m = new THREE.Mesh(mergeGeometries(list.map(([geo, at = [0, 0, 0], rot = [0, 0, 0]]) => (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1))))), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const tube = (r, ...at) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at.map((q) => V(...q))), 20, r, 6);
class Coil extends THREE.Curve {
  constructor(r, h, n) {
    super();
    Object.assign(this, { r, h, n });
  }
  getPoint(t, o = V()) {
    const a = t * this.n * TAU;
    return o.set(Math.cos(a) * this.r, (t - 0.5) * this.h, Math.sin(a) * this.r);
  }
}

/** How high up the rocket his cabin is. */
export const CABIN = 27.2;
/** Height of the lander's cabin floor above its feet. */
export const LANDER_FLOOR = 2.35;

// ── The lander ────────────────────────────────────────────────────────────
/** Four legs, a gold belly, and a glass cabin on top with him in it. `legs(k)` folds (0) and opens (1) them. */
export function createLander() {
  const { material: m } = metal(), g = new THREE.Group(), F = fabrics(), S = shipSkins(), oct = Math.PI / 8;
  // Foil round the belly, each side tucked in and taped; foil and plates round the cabin, with no way through between them.
  g.add(wrap(F.gold, [
    [new THREE.CylinderGeometry(1.75, 1.95, 1.05, 8, 3, true), [0, 1.65, 0], [0, oct, 0]],
    [new THREE.CylinderGeometry(1.95, 1.3, 0.34, 8, 1, true), [0, 0.96, 0], [0, oct, 0]],
    ...[-1, 1].map((s) => [new THREE.SphereGeometry(0.42, 24, 16), [s * 1.2, 2.7, -1.05]]),
    [new THREE.BoxGeometry(0.62, 0.42, 0.5, 2, 2, 2), [0.95, 2.45, 1.02], [0, 0.72, 0]],
  ]));
  g.add(wrap(F.silver, [
    [new THREE.CylinderGeometry(1.46, 1.56, 0.8, 24, 2, true), [0, 2.64, 0]],
    [new THREE.BoxGeometry(1.7, 0.6, 0.35, 5, 2, 1), [0, 2.6, -1.42]],
    [new THREE.BoxGeometry(0.62, 0.42, 0.5, 2, 2, 2), [-0.95, 2.45, 1.02], [0, -0.72, 0]],
  ]));
  g.add(wrap(F.panel, [-1, 1].map((s) => [new THREE.PlaneGeometry(1.42, 0.5), [s * 1.605, 2.68, 0], [0, s * H, 0]])));
  g.add(wrap(S.console, [[new THREE.PlaneGeometry(1.24, 0.39), [0, 3.32, 0.86], [-0.5, Math.PI, 0]]]));
  g.add(part(m, (k) => {
    // Quilting tape down the corners, and thermal plates set into every other side.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      for (const y of [1.3, 1.65, 2]) k.add(0, box(1.42, 0.025, 0.02), GOLD_DK, [Math.sin(a) * (1.79 - (y - 1.3) * 0.18), y, Math.cos(a) * (1.79 - (y - 1.3) * 0.18)], [-0.18, a, 0]);
      for (let j = 0; j < 4; j++) k.add(0, cyl(0.022, 0.022, 0.03, 6), SILVER, [Math.sin(a) * 1.83 + Math.cos(a) * (j - 1.5) * 0.3, 1.18, Math.cos(a) * 1.83 - Math.sin(a) * (j - 1.5) * 0.3], [H, a, 0]);
    }
    // A hatch in front with a handle, over a porch and a ladder down the leg.
    k.add(0, box(0.72, 0.62, 0.06), WHITE, [0, 2.62, 1.51]).add(0, ring(0.2, 0.025, 20, 6), SILVER, [0, 2.68, 1.55]).add(0, box(0.03, 0.2, 0.05), RED, [0.24, 2.6, 1.56]);
    k.add(0, box(0.85, 0.05, 0.5), GREY, [0, 2.24, 1.78]);
    for (const s of [-1, 1]) {
      k.add(0, tube(0.02, [s * 0.4, 2.26, 1.55], [s * 0.42, 2.62, 1.62], [s * 0.42, 2.6, 1.95], [s * 0.4, 2.26, 2.02]), SILVER);
      // Handrails, pipes, and lamps that light the ground.
      k.add(0, tube(0.018, [s * 1.62, 2.95, -0.7], [s * 1.7, 3.0, -0.6], [s * 1.7, 3.0, 0.6], [s * 1.62, 2.95, 0.7]), SILVER);
      k.add(0, tube(0.03, [s * 0.9, 2.45, -1.5], [s * 1.35, 2.3, -1.45], [s * 1.62, 2.1, -1.0], [s * 1.75, 1.7, -0.6]), s > 0 ? RED : INK);
      k.add(0, ring(0.43, 0.02, 24, 6), SILVER, [s * 1.2, 2.7, -1.05], [H, 0, 0]).add(0, cyl(0.05, 0.05, 0.12, 10), SILVER, [s * 1.2, 3.14, -1.05]);
      k.add(0, cyl(0.12, 0.08, 0.14, 16), INK, [s * 1.0, 2.16, 1.62], [H + 0.5, 0, 0]).add(0, cyl(0.1, 0.1, 0.02, 16), lamp('#fff2cc'), [s * 1.0, 2.125, 1.69], [H + 0.5, 0, 0]);
    }
    // Whips, a radar on the roof rim, and stiffening rings on the bell.
    for (const [x, z, h] of [[1.3, -0.75, 1.5], [1.42, -0.55, 1.0]]) k.add(0, cyl(0.008, 0.016, h, 5), SILVER, [x, 3.05 + h / 2, z]).add(0, orb(0.03, 6), RED, [x, 3.05 + h, z]);
    for (let i = 0; i < 4; i++) k.add(0, ring(0.4 + i * 0.09, 0.016, 28, 5), GREY, [0, 0.98 - i * 0.13, 0], [H, 0, 0]);
  }));
  g.add(part(m, (k) => {
    k.add(0, cyl(1.78, 1.78, 0.1, 8), INK, [0, 2.2, 0], [0, Math.PI / 8, 0]);
    k.add(0, cyl(1.97, 1.97, 0.08, 8), GOLD_DK, [0, 1.16, 0], [0, Math.PI / 8, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 8;
      k.add(0, box(0.06, 1.0, 0.06), GOLD_DK, [Math.sin(a) * 1.86, 1.65, Math.cos(a) * 1.86], [0, a, 0]);
      if (i % 2) k.add(0, box(0.7, 0.55, 0.05), i % 4 === 1 ? BLACK : SILVER, [Math.sin(a + 0.39) * 1.75, 1.7, Math.cos(a + 0.39) * 1.75], [-0.18, a + 0.39, 0]);
    }
    // The engine underneath.
    k.add(0, cyl(0.3, 0.72, 0.7, 24, true), INK, [0, 0.82, 0]);
    k.add(0, ring(0.72, 0.03, 24, 6), SILVER, [0, 0.48, 0], [H, 0, 0]);
    // The cabin: silver boxes and tanks up to his waist, and a hatch rim.
    k.add(0, cyl(1.42, 1.5, 0.12, 24), GREY, [0, 2.3, 0]);
    k.add(0, ring(1.38, 0.07, 36, 8), SILVER, [0, 3.05, 0], [H, 0, 0]);
    for (const s of [-1, 1]) {
      k.add(0, box(0.3, 0.6, 1.5), GREY, [s * 1.45, 2.68, 0]);
      // Little steering jets on each corner.
      for (const z of [-0.95, 0.95]) {
        k.add(0, box(0.14, 0.14, 0.14), INK, [s * 1.72, 2.95, z]).add(0, cyl(0.03, 0.03, 0.3, 6), SILVER, [s * 1.6, 2.88, z], [0, 0, H - 0.4]);
        for (const [x, y, zz] of [[1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]]) k.add(0, cyl(0.03, 0.07, 0.14, 8, true), SILVER, [s * (1.72 + x * 0.13), 2.95 + y * 0.13, z + zz * 0.13 * Math.sign(z)], [zz ? H * Math.sign(z) : y > 0 ? Math.PI : 0, 0, x ? s * H : 0]);
      }
    }
    // The dashboard, all lit up.
    k.add(0, box(1.32, 0.46, 0.12), INK, [0, 3.29, 0.93], [0.5, 0, 0]);
    // A dish, and a flag on the side.
    k.add(0, cyl(0.03, 0.03, 1.3, 6), SILVER, [-1.5, 3.7, -0.6]);
    k.add(0, new THREE.SphereGeometry(0.42, 18, 8, 0, TAU, 0, 0.9), WHITE, [-1.5, 4.7, -0.6], [2.5, 0, 0]);
  }));
  g.add(dome(1.36, [1, 1.72, 1], [0, 3.05, 0]));
  const legs = [0, 1, 2, 3].map((i) => {
    const hip = new THREE.Group(), arm = new THREE.Group();
    hip.rotation.y = i * H + H / 2;
    arm.position.set(0, 1.9, 1.75);
    arm.add(part(m, (k) => {
      k.add(0, cyl(0.09, 0.07, 2.25, 10), GOLD, [0, -0.92, 0.6], [-0.6, 0, 0]);
      for (const s of [-1, 1]) k.add(0, cyl(0.04, 0.04, 1.55, 8), GOLD_DK, [s * 0.3, -0.95, 0.42], [-0.95, 0, s * 0.35]);
      // Joints wrapped in tape, a dished pad, and the ladder on the one in front.
      for (const t of [0.12, 0.5, 0.86]) k.add(0, cyl(0.105, 0.105, 0.12, 10), t === 0.5 ? RED : SILVER, [0, -t * 1.9, t * 1.27 - 0.03], [-0.6, 0, 0]);
      k.add(0, cyl(0.5, 0.36, 0.1, 24), GOLD, [0, -1.85, 1.24]).add(0, ring(0.5, 0.025, 24, 6), SILVER, [0, -1.8, 1.24], [H, 0, 0]).add(0, orb(0.13, 12), SILVER, [0, -1.77, 1.24]);
      if (i === 0) for (const s of [-1, 1]) {
        k.add(0, cyl(0.018, 0.018, 1.75, 6), SILVER, [s * 0.18, -0.78, 0.66], [-0.6, 0, 0]);
        if (s > 0) for (let q = 0; q < 6; q++) k.add(0, cyl(0.016, 0.016, 0.36, 6), SILVER, [0, -0.18 - q * 0.24, 0.24 + q * 0.165], [0, 0, H]);
      }
    }));
    hip.add(arm);
    g.add(hip);
    return arm;
  });
  g.userData = {
    keep: true, grips: { L: V(0.42, 1.3, 0.55), R: V(-0.42, 1.3, 0.55) }, bell: V(0, 0.48, 0),
    legs: (k) => legs.forEach((l) => (l.rotation.x = -(1 - k) * 1.9)),
  };
  return g;
}

// ── The ship ──────────────────────────────────────────────────────────────
/** The silver ship: his cabin under glass, tanks behind him, an engine at the back. `hurt(on)` blows the panel off its side. */
export function createShip() {
  const { material: m } = metal(), g = new THREE.Group(), y = 0.6, F = fabrics(), S = shipSkins();
  const prof = [[1.18, -4.62], [1.18, -1.25], [1.12, -1.15], [1.0, 0.2], [0.78, 1.5], [0.6, 2.1], [0.42, 2.2]], wide = (z) => { const i = Math.max(1, prof.findIndex((q) => q[1] >= z)), [r0, z0] = prof[i - 1], [r1, z1] = prof[i]; return lerp(r0, r1, (z - z0) / (z1 - z0)); };
  // Points evenly along her, so the paint isn't stretched.
  const shell = new THREE.LatheGeometry(Array.from({ length: 70 }, (_, i) => -4.62 + (i / 69) * 6.82).map((z) => new THREE.Vector2(wide(z), z)), 64).rotateX(H);
  g.add(wrap(S.hull, [[shell, [0, y, 0]]]));
  // Closed off at the back by a foil bulkhead, with tanks and plumbing round the engine.
  g.add(wrap(F.gold, [[new THREE.SphereGeometry(1.17, 40, 10, 0, TAU, 0, H).scale(1, 0.3, 1), [0, y, -4.6], [-H, 0, 0]], ...[0, 1, 2, 3].map((i) => [new THREE.SphereGeometry(0.24, 18, 12), [Math.sin(i * H) * 0.78, y + Math.cos(i * H) * 0.78, -4.86]])]));
  g.add(wrap(F.silver, [0, 1, 2, 3].map((i) => [new THREE.SphereGeometry(0.17, 16, 10), [Math.sin(i * H + H / 2) * 0.84, y + Math.cos(i * H + H / 2) * 0.84, -4.8]])));
  g.add(wrap(S.console, [[new THREE.PlaneGeometry(1.0, 0.31), [0, 1.3, 0.7], [-0.45, Math.PI, 0]]]));
  g.add(part(m, (k) => {
    k.add(0, ring(1.16, 0.06, 48, 8), SILVER, [0, y, -4.62]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; k.add(0, tube(0.035, [Math.sin(a) * 0.98, y + Math.cos(a) * 0.98, -4.66], [Math.sin(a) * 0.74, y + Math.cos(a) * 0.74, -5.02], [Math.sin(a) * 0.4, y + Math.cos(a) * 0.4, -4.98]), i % 3 ? SILVER : RED); }
    // Ribs round the bell, and a hot throat inside it.
    for (let i = 0; i < 6; i++) k.add(0, ring(0.44 + i * 0.088, 0.02, 32, 5), GREY, [0, y, -4.8 - i * 0.2]);
    k.add(0, cyl(0.3, 0.3, 0.03, 20), lamp('#ff7a2a'), [0, y, -4.78], [H, 0, 0]);
    // The nose: a docking collar with its latches, and a probe.
    k.add(0, ring(0.46, 0.06, 32, 8), SILVER, [0, y, 2.16]).add(0, cyl(0.4, 0.4, 0.05, 24), INK, [0, y, 2.18], [H, 0, 0]).add(0, new THREE.ConeGeometry(0.16, 0.3, 16), GOLD, [0, y, 2.32], [H, 0, 0]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.add(0, box(0.06, 0.05, 0.1), i % 3 ? SILVER : RED, [Math.sin(a) * 0.46, y + Math.cos(a) * 0.46, 2.2], [0, 0, -a]); }
    for (const s of [-1, 1]) {
      // Handrails for walks outside, a pipe along her flank, cooling fins, and lamps red and green.
      k.add(0, tube(0.02, [s * 0.83, y + 0.72, -1.4], [s * 0.9, y + 0.8, -1.5], [s * 0.9, y + 0.8, -3.9], [s * 0.83, y + 0.72, -4.0]), SILVER);
      k.add(0, tube(0.045, [s * 0.82, y - 0.84, -1.3], [s * 0.88, y - 0.88, -1.5], [s * 0.88, y - 0.88, -4.2], [s * 0.8, y - 0.8, -4.5]), WHITE);
      for (let i = 0; i < 9; i++) k.add(0, box(0.1, 0.44, 0.03), SILVER, [s * 1.2, y - 0.42, -4.35 + i * 0.12], [0, 0, s * 0.36]);
      k.add(0, orb(0.055, 10), lamp(s > 0 ? '#ff3a2a' : '#4aff7a'), [s * 1.12, y + 0.1, -0.95]);
      k.add(0, ring(0.25, 0.03, 24, 6), RED, [s * 0.885, 0.75, 1.0], [0, s * 1.4, 0]);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.add(0, orb(0.018, 5), SILVER, [s * (0.9 - Math.sin(a) * 0.0), 0.75 + Math.cos(a) * 0.21, 1.0 + Math.sin(a) * 0.21]); }
    }
    for (const [x, l] of [[0.25, 0.9], [-0.2, 0.6]]) k.add(0, cyl(0.008, 0.016, l, 5), SILVER, [x, y + 1.15 + l / 2, -3.4]).add(0, orb(0.03, 6), RED, [x, y + 1.15 + l, -3.4]);
    for (const z of [-4.5, -3, -1.3]) k.add(0, ring(1.19, 0.035, 40, 6), GREY, [0, y, z]);
    // Four clusters of steering jets.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + H / 2, cx = Math.sin(a) * 1.28, cy = y + Math.cos(a) * 1.28;
      k.add(0, box(0.24, 0.16, 0.24), SILVER, [cx, cy, -1.9], [0, 0, -a]);
      for (const s of [-1, 1]) k.add(0, cyl(0.03, 0.08, 0.18, 8, true), INK, [cx, cy, -1.9 + s * 0.2], [s * -H, 0, 0]), k.add(0, cyl(0.03, 0.08, 0.18, 8, true), INK, [cx + Math.cos(a) * s * 0.2, cy - Math.sin(a) * s * 0.2, -1.9], [0, 0, s * H - a]);
    }
    // The big engine, and a dish on a boom.
    k.add(0, cyl(0.35, 0.92, 1.3, 28, true), INK, [0, y, -5.3], [H, 0, 0]);
    k.add(0, ring(0.92, 0.04, 28, 6), SILVER, [0, y, -5.95]);
    k.add(0, cyl(0.04, 0.04, 1.2, 6), SILVER, [-1.5, y - 0.6, -4.2], [0, 0, H - 0.6]);
    for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) k.add(0, new THREE.SphereGeometry(0.42, 20, 8, 0, TAU, 0, 0.75), WHITE, [-2 + a, y - 1 + b, -4.0], [-H, 0, 0]).add(0, ring(0.286, 0.015, 24, 5), SILVER, [-2 + a, y - 1 + b, -4.308]).add(0, cyl(0.012, 0.012, 0.26, 5), SILVER, [-2 + a, y - 1 + b, -4.4], [H, 0, 0]).add(0, orb(0.035, 8), RED, [-2 + a, y - 1 + b, -4.54]);
    // His cabin: a leather rim, a dashboard, and two windows on each side.
    k.add(0, ring(0.8, 0.09, 32, 8), SEAT, [0, 1.3, 0], [H, 0, 0], [1, 1.2, 1]);
    k.add(0, box(1.06, 0.36, 0.1), INK, [0, 1.27, 0.76], [0.45, 0, 0]);
    for (const s of [-1, 1]) k.add(0, ring(0.17, 0.04, 16, 6), SILVER, [s * 0.86, 0.75, 1.0], [0, s * 1.4, 0]), k.add(0, cyl(0.15, 0.15, 0.02, 16), lamp('#ffd9a0'), [s * 0.86, 0.75, 1.0], [0, s * -0.17, H]);
  }));
  g.add(dome(1.02, [0.9, 1.42, 1.12], [0, 1.28, 0]));
  // The panel that blows off, and what is behind it: a scorched hole with torn pipes, and fire inside.
  const turn = new THREE.Group();
  turn.position.set(0, y, -2.7);
  turn.rotation.z = -0.95;
  const lid = part(m, (k) => k.add(0, new THREE.CylinderGeometry(1.205, 1.205, 1.9, 14, 1, true, -0.42, 0.84).rotateX(H).rotateZ(Math.PI), SILVER, [0, 0, 0]));
  const hole = new THREE.Group(), ember = additive('#ff6a2a', 0.8);
  hole.add(part(m, (k) => {
    k.add(0, new THREE.CylinderGeometry(1.2, 1.2, 1.85, 14, 1, true, -0.42, 0.84).rotateX(H).rotateZ(Math.PI), { c: '#060607', m: 0, r: 1 }, [0, 0, 0]);
    for (let i = 0; i < 9; i++) k.add(0, new THREE.ConeGeometry(0.09, 0.4 + (i % 3) * 0.16, 4), GREY, [(i % 2 ? 1 : -1) * (0.46 + (i % 3) * 0.03), 1.18, -0.9 + i * 0.22], [(i % 3) * 0.3 - 0.3, i, (i % 2 ? -1 : 1) * 0.9]);
    for (const [x, z, c] of [[-0.2, -0.4, GOLD], [0.15, 0.1, SILVER], [-0.1, 0.5, RED]]) k.add(0, cyl(0.05, 0.05, 0.75, 8), c, [x, 1.22, z], [H - 0.3, x, 0.2]);
    k.add(0, orb(0.24, 12), GREY, [0.12, 1.14, -0.45]);
  }));
  const fire = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), ember);
  fire.position.set(-0.05, 1.12, 0.1);
  hole.add(fire);
  turn.add(lid, hole);
  g.add(turn);
  g.userData = {
    keep: true, grips: { L: V(0.42, 1.36, 0.6), R: V(-0.42, 1.36, 0.6) }, bell: V(0, y, -5.95), nose: V(0, y, 2.2), fire,
    hurt: (on) => ((lid.visible = !on), (hole.visible = on)),
    vent: (out) => turn.localToWorld(out.set(0, 1.25, 0)),
  };
  g.userData.hurt(false);
  return g;
}

// ── The rocket ────────────────────────────────────────────────────────────
/** The rocket under the ship, standing on y = 0: `booster` drops off half way up. The ship sits on top, at CABIN. */
export function createMoonRocket() {
  const { material: m } = metal(), g = new THREE.Group(), booster = new THREE.Group(), upper = new THREE.Group(), S = shipSkins(), F = fabrics();
  booster.add(wrap(S.rocket, [[new THREE.CylinderGeometry(1.9, 1.9, 10.4, 56, 1, true), [0, 6.6, 0]]]));
  upper.add(wrap(S.rocket, [[new THREE.CylinderGeometry(1.5, 1.5, 5.6, 48, 1, true), [0, 15.6, 0], [0, 0.5, 0]], [new THREE.CylinderGeometry(1.19, 1.5, 3.4, 48, 1, true), [0, 20.1, 0], [0, 1.4, 0]]]));
  booster.add(wrap(F.silver, [[new THREE.CylinderGeometry(1.93, 1.93, 0.34, 56, 1, true), [0, 5.1, 0]]]));
  const checks = (k, r, y, h, n = 8) => {
    for (let i = 0; i < n; i += 2) k.add(0, new THREE.CylinderGeometry(r + 0.012, r + 0.012, h, 6, 1, true, (i / n) * TAU, TAU / n), BLACK, [0, y, 0]);
  };
  booster.add(part(m, (k) => {
    // Fuel lines down her sides, ribs round the engine bells, and rungs up to the top.
    for (let i = 0; i < 4; i++) { const a = i * H + H / 2; k.add(0, cyl(0.12, 0.12, 9.6, 12), WHITE, [Math.sin(a) * 1.95, 6.5, Math.cos(a) * 1.95]); for (let j = 0; j < 6; j++) k.add(0, ring(0.14, 0.025, 14, 5), SILVER, [Math.sin(a) * 1.95, 2.4 + j * 1.6, Math.cos(a) * 1.95], [H, 0, 0]); }
    for (const [x, z] of [[0, 0], [1.15, 1.15], [-1.15, 1.15], [1.15, -1.15], [-1.15, -1.15]]) for (let i = 0; i < 4; i++) k.add(0, ring(0.35 + i * 0.085, 0.02, 20, 5), SILVER, [x, 0.92 - i * 0.27, z], [H, 0, 0]);
    for (let i = 0; i < 26; i++) k.add(0, box(0.3, 0.025, 0.05), SILVER, [0.95, 1.8 + i * 0.38, 1.68], [0, 0.51, 0]);
    checks(k, 1.9, 3.2, 2.4);
    checks(k, 1.9, 10.6, 1.8);
    for (const y of [1.5, 4.6, 9.4, 11.8]) k.add(0, ring(1.91, 0.05, 40, 6), GREY, [0, y, 0], [H, 0, 0]);
    k.add(0, cyl(1.9, 2.15, 0.7, 40), INK, [0, 1.3, 0]);
    // Five engines, and four fins.
    for (const [x, z] of [[0, 0], [1.15, 1.15], [-1.15, 1.15], [1.15, -1.15], [-1.15, -1.15]]) k.add(0, cyl(0.28, 0.62, 1.1, 20, true), GREY, [x, 0.55, z]);
    for (let i = 0; i < 4; i++) {
      const a = i * H;
      k.add(0, cyl(0.1, 0.75, 2.4, 3), RED, [Math.sin(a) * 2.1, 2.1, Math.cos(a) * 2.1], [0, a, 0], [0.35, 1, 1]);
    }
    k.add(0, cyl(1.5, 1.9, 0.8, 40), BLACK, [0, 12.2, 0]);
  }));
  upper.add(part(m, (k) => {
    checks(k, 1.5, 17.2, 1.4);
    for (const y of [13, 16.2, 18.3]) k.add(0, ring(1.51, 0.045, 36, 6), GREY, [0, y, 0], [H, 0, 0]);
    k.add(0, cyl(0.4, 1.0, 1.1, 24, true), INK, [0, 12.5, 0]);
    // The shroud with the lander folded up inside.
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.add(0, box(0.05, 0.5, 0.05), GREY, [Math.sin(a) * 1.5, 13.3, Math.cos(a) * 1.5], [0, a, 0]); }
    k.add(0, ring(1.2, 0.05, 36, 6), RED, [0, 21.7, 0], [H, 0, 0]);
    k.add(0, cyl(1.19, 1.19, 0.7, 36), GREY, [0, 22.1, 0]);
  }));
  // The little tower on the ship's nose.
  const spike = part(m, (k) => {
    for (const a of [0, 2.09, 4.19]) k.add(0, cyl(0.03, 0.03, 1.5, 6), RED, [Math.sin(a) * 0.24, 0.75, Math.cos(a) * 0.24]);
    k.add(0, cyl(0.17, 0.22, 1.9, 14), WHITE, [0, 2.3, 0]);
    k.add(0, new THREE.ConeGeometry(0.17, 0.5, 14), RED, [0, 3.5, 0]);
  });
  spike.position.y = CABIN + 2.2;
  g.add(booster, upper, spike);
  g.userData = { keep: true, booster, upper, spike };
  return g;
}

// ── The buggy ─────────────────────────────────────────────────────────────
export const WHEEL = 0.62, TRACK = [1.35, 1.5];
/**
 * A folding Moon buggy: a gold frame on four wire wheels, each on its own spring, a seat, a dish, a flag and a rocket
 * on the back. `wheels` are [{hub, spin, x, z}]: hub moves up and down on its spring, spin turns.
 */
/** `screen` is the material of the live instruments. `userData.alive(t)` keeps what blinks and turns going, `dusty(k)` cakes her in dust. */
export function createBuggy(screen) {
  const { material: m, uniforms: paint } = hardMaterial({ hot: 2.4, core: 3, frost: 0, rime: '#8a867f' }), F = fabrics(), g = new THREE.Group(), body = new THREE.Group();
  m.side = THREE.DoubleSide;
  g.add(body);
  body.add(part(m, (k) => {
    // The frame: two long rails, cross-pieces and a floor.
    for (const s of [-1, 1]) {
      k.add(0, box(0.1, 0.12, 3.7), SILVER, [s * 0.62, 0.06, 0]);
      k.add(0, box(0.07, 0.07, 1.7), SILVER, [s * 0.86, 0.5, -0.05]);
      k.add(0, cyl(0.03, 0.03, 0.5, 8), SILVER, [s * 0.86, 0.28, 0.7]);
      k.add(0, cyl(0.03, 0.03, 0.5, 8), SILVER, [s * 0.86, 0.28, -0.8]);
      // Stays for the mudguards, a hoop along each edge.
      for (const z of [-1, 1]) for (const e of [-0.3, 0.3]) k.add(0, new THREE.TorusGeometry(0.845, 0.018, 6, 20, 2.1).rotateZ(H - 1.05).rotateY(H), SILVER, [s * TRACK[0] + e, 0.18, z * TRACK[1]]);
    }
    for (const z of [-1.8, -0.6, 0.6, 1.8]) k.add(0, box(1.3, 0.1, 0.12), SILVER, [0, 0.06, z]);
    k.add(0, box(1.16, 0.05, 2.3), GREY, [0, 0.1, 0.1]);
    // The seat behind him, webbed in orange, and a roll bar.
    for (const s of [-1, 1]) k.add(0, cyl(0.035, 0.035, 0.8, 8), SILVER, [s * 0.57, 0.98, -0.98], [0.2, 0, 0]).add(0, cyl(0.035, 0.035, 0.62, 8), SILVER, [s * 0.57, 0.62, -0.62], [H, 0, 0]);
    for (const s of [-1, 1]) k.add(0, cyl(0.045, 0.045, 1.5, 8), SILVER, [s * 0.62, 0.8, -1.12], [-0.08, 0, 0]);
    k.add(0, cyl(0.045, 0.045, 1.24, 8), SILVER, [0, 1.55, -1.18], [0, 0, H]);
    // Handlebars on a post, with a little screen that glows.
    k.add(0, cyl(0.05, 0.06, 1.05, 10), INK, [0, 0.62, 0.82], [-0.3, 0, 0]);
    k.add(0, cyl(0.035, 0.035, 1.02, 8), INK, [0, 1.18, 0.6], [0, 0, H]);
    k.add(0, box(0.98, 0.46, 0.14), INK, [0, 1.06, 0.98], [0.5, 0, 0]);
    k.add(0, box(1.06, 0.05, 0.3), WHITE, [0, 1.3, 1.02], [0.5, 0, 0]);
    for (const s of [-1, 1]) {
      // Rubber grips, a row of switches with their guards, and lights over them.
      k.add(0, cyl(0.055, 0.055, 0.22, 10), RED, [s * 0.46, 1.18, 0.6], [0, 0, H]);
      for (let i = 0; i < 3; i++) k.add(0, cyl(0.012, 0.018, 0.09, 6), SILVER, [s * (0.56 + i * 0.07), 1.1, 0.9], [-0.6, 0, 0]).add(0, orb(0.02, 6), lamp(['#ff5a4a', '#ffd36a', '#7dff8a'][i]), [s * (0.56 + i * 0.07), 1.2, 0.95]);
      k.add(0, box(0.26, 0.24, 0.1), GREY, [s * 0.63, 1.08, 0.97], [0.5, 0, 0]);
      // Somewhere to put his feet.
      k.add(0, box(0.34, 0.04, 0.42), INK, [s * 0.32, 0.24, 1.0], [-0.5, 0, 0]);
      for (let i = 0; i < 4; i++) k.add(0, box(0.32, 0.02, 0.025), SILVER, [s * 0.32, 0.2 + i * 0.05, 0.86 + i * 0.092], [-0.5, 0, 0]);
    }
    // The nose: a cooler on top of the batteries, a bumper, and two big headlamps in cages.
    for (let i = 0; i < 11; i++) k.add(0, box(0.03, 0.09, 0.62), WHITE, [-0.5 + i * 0.1, 0.55, 1.55]);
    k.add(0, cyl(0.045, 0.045, 1.5, 10), SILVER, [0, 0.12, 2.06], [0, 0, H]);
    for (const s of [-1, 1]) {
      k.add(0, ring(0.18, 0.02, 20, 6), SILVER, [s * 0.44, 0.4, 2.13]);
      for (const a of [0, H]) k.add(0, box(0.34, 0.014, 0.014), SILVER, [s * 0.44, 0.4, 2.14], [0, 0, a]);
      k.add(0, cyl(0.03, 0.03, 0.3, 8), SILVER, [s * 0.5, 0.18, 1.94], [0.9, 0, 0]);
    }
    for (const s of [-1, 1]) k.add(0, cyl(0.17, 0.14, 0.2, 18), SILVER, [s * 0.44, 0.4, 1.98], [H, 0, 0]), k.add(0, cyl(0.14, 0.14, 0.02, 18), lamp('#fff2cc'), [s * 0.44, 0.4, 2.09], [H, 0, 0]);
    // The tool rack and the rocket on the back.
    k.add(0, box(1.3, 0.4, 0.48), GREY, [0, 0.4, -1.65]);
    // The frame the instruments hang in, with a hood, and a row of tell-tales under it.
    k.add(0, box(1.24, 0.56, 0.08), INK, [0, 1.56, -1.24], [0.12, 0, 0]);
    k.add(0, box(1.3, 0.04, 0.13), WHITE, [0, 1.87, -1.27], [0.12, 0, 0]);
    for (const s of [-1, 1]) k.add(0, box(0.05, 0.58, 0.12), WHITE, [s * 0.63, 1.56, -1.29], [0.12, 0, 0]);
    // Tools in clips down one side: a scoop, tongs and a hammer. A gas bottle and a pressure gauge down the other.
    k.add(0, cyl(0.022, 0.022, 1.5, 6), SILVER, [-0.76, 0.98, -1.5], [0.1, 0, 0.05]).add(0, box(0.17, 0.2, 0.06), SILVER, [-0.8, 1.78, -1.58], [0.4, 0, 0]);
    k.add(0, cyl(0.02, 0.02, 1.2, 6), RED, [-0.78, 0.86, -1.72], [0, 0, 0.04]).add(0, box(0.09, 0.09, 0.26), INK, [-0.8, 1.48, -1.72]);
    for (const e of [-0.03, 0.03]) k.add(0, cyl(0.014, 0.014, 1.3, 6), GOLD, [-0.77 + e, 0.9, -1.34], [e * 3, 0, 0]);
    k.add(0, box(0.1, 0.05, 0.6), INK, [-0.76, 0.62, -1.54]);
    k.add(0, new THREE.CapsuleGeometry(0.11, 0.62, 6, 14), { c: '#2a7ac0', m: 0.4, r: 0.35 }, [0.79, 0.82, -1.5]).add(0, cyl(0.04, 0.06, 0.12, 8), SILVER, [0.79, 1.27, -1.5]);
    k.add(0, cyl(0.07, 0.07, 0.04, 16), WHITE, [0.79, 1.27, -1.6], [H, 0, 0]).add(0, box(0.012, 0.06, 0.01), RED, [0.8, 1.285, -1.625], [0, 0, 0.7]);
    // Hoses and cables, clipped along the frame.
    for (const s of [-1, 1]) {
      k.add(0, tube(0.028, [s * 0.32, 0.85, -1.15], [s * 0.5, 0.7, -1.05], [s * 0.68, 0.3, -0.7], [s * 0.7, 0.18, 0.4], [s * 0.5, 0.3, 1.25]), s > 0 ? RED : INK);
      k.add(0, tube(0.018, [s * 0.55, 1.4, -1.22], [s * 0.72, 1.1, -1.1], [s * 0.84, 0.56, -0.7], [s * 0.86, 0.56, 0.6], [s * 0.6, 0.95, 0.98]), s > 0 ? GOLD : SILVER);
      k.add(0, ring(0.2, 0.022, 20, 6), SILVER, [s * 0.32, 0.85, -1.85]).add(0, ring(0.2, 0.022, 20, 6), SILVER, [s * 0.32, 0.85, -1.3]);
      k.add(0, ring(0.2, 0.025, 20, 6), SILVER, [s * 0.32, 0.85, -2.43]);
    }
    for (const s of [-1, 1]) {
      k.add(0, new THREE.CapsuleGeometry(0.2, 0.75, 6, 16), WHITE, [s * 0.32, 0.85, -1.6], [H, 0, 0]);
      k.add(0, cyl(0.205, 0.205, 0.14, 18), RED, [s * 0.32, 0.85, -1.5], [H, 0, 0]);
      k.add(0, cyl(0.1, 0.2, 0.3, 16, true), INK, [s * 0.32, 0.85, -2.28], [H, 0, 0]);
    }
    // A pole for the flag.
    k.add(0, cyl(0.02, 0.02, 2.0, 6), SILVER, [-0.6, 1.5, -1.85]);
  }));
  // Mudguards, batteries and a parcel in crinkled foil, a woven seat, a riveted plate, and bags of Moon rock.
  const guards = [];
  for (const s of [-1, 1]) for (const z of [-1, 1]) guards.push([new THREE.CylinderGeometry(0.84, 0.84, 0.6, 18, 3, true, -1.05, 2.1).rotateZ(H), [s * TRACK[0], 0.18, z * TRACK[1]], [-H, 0, 0]]);
  body.add(wrap(F.gold, [...guards, [new THREE.BoxGeometry(1.2, 0.36, 0.7, 6, 2, 3), [0, 0.32, 1.55]], [new THREE.BoxGeometry(0.3, 0.26, 0.34, 2, 2, 2), [-0.78, 0.5, 1.45]]]));
  body.add(wrap(F.silver, [[new THREE.BoxGeometry(0.44, 0.24, 0.4), [0.36, 0.74, 0.28 - 0.62 * 2.1]], [new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1.15, 0.9), [0.86, 0.72, -0.62]], [new THREE.SphereGeometry(0.15, 14, 10).scale(1, 1.2, 0.9), [0.87, 0.7, -0.28]]]));
  body.add(wrap(F.strap, [[new THREE.BoxGeometry(1.1, 0.07, 0.6), [0, 0.63, -0.62]], [new THREE.BoxGeometry(1.1, 0.75, 0.06), [0, 0.98, -0.98], [0.2, 0, 0]]]));
  body.add(wrap(F.panel, [[new THREE.PlaneGeometry(1.29, 0.4), [0, 0.4, -1.895], [0, Math.PI, 0]]]));
  // The same screen twice: one for him and one, on the back of his seat, for whoever is following.
  if (screen) for (const [w, at, rot] of [[1.18, [0, 1.56, -1.286], [-0.12, Math.PI, 0]], [0.94, [0, 1.06, 0.905], [-0.5, Math.PI, 0]]]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.4375), screen);
    s.position.set(...at);
    s.rotation.set(rot[0], rot[1], 0, 'YXZ');
    body.add(s);
  }
  // Things with a life of their own: a camera that looks about, a scanner going round, and lights that blink.
  const eye = new THREE.Group(), scan = new THREE.Group(), blinks = ['#ff3a2a', '#6affc0'].map((c) => new THREE.MeshBasicMaterial({ color: c }));
  eye.add(wrap(F.gold, [[new THREE.BoxGeometry(0.2, 0.18, 0.34)]]), part(m, (k) => k.add(0, cyl(0.07, 0.06, 0.14, 14), INK, [0, 0, 0.23], [H, 0, 0]).add(0, cyl(0.05, 0.05, 0.01, 14), lamp('#5fb8ff'), [0, 0, 0.305], [H, 0, 0])));
  eye.position.set(-0.72, 1.42, 1.5);
  scan.add(part(m, (k) => k.add(0, box(0.52, 0.12, 0.04), WHITE, [0, 0.1, 0]).add(0, box(0.46, 0.03, 0.05), RED, [0, 0.1, 0.01]).add(0, cyl(0.03, 0.03, 0.14, 8), SILVER)));
  scan.position.set(0.55, 1.98, -1.3);
  body.add(eye, scan, part(m, (k) => k.add(0, cyl(0.025, 0.025, 0.85, 8), SILVER, [-0.72, 0.95, 1.5])));
  for (const [x, y, z, i] of [[-0.6, 2.54, -1.85, 0], [-0.84, 0.52, -2.0, 0], [0.84, 0.52, -2.0, 0], [-0.55, 1.93, -1.36, 1]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), blinks[i]);
    b.position.set(x, y, z);
    body.add(b);
  }
  // The dish on the front corner, always looking up at the Earth.
  const dish = part(m, (k) => {
    k.add(0, new THREE.SphereGeometry(0.62, 24, 8, 0, TAU, 0, 0.95), GOLD, [0, -0.5, 0]);
    k.add(0, cyl(0.02, 0.02, 0.5, 6), SILVER, [0, -0.15, 0]);
    k.add(0, orb(0.05, 8), RED, [0, -0.4, 0]);
  });
  dish.position.set(0.72, 1.75, 1.5);
  dish.rotation.set(-2.2, 0, 0.35);
  body.add(dish, part(m, (k) => k.add(0, cyl(0.03, 0.03, 1.3, 8), SILVER, [0.72, 1.1, 1.5])));
  // The flag: a white paw on red. It waves as he goes, having nothing but its own spring to stop it.
  const cloth = new THREE.PlaneGeometry(0.85, 0.52, 10, 1).translate(0.43, 0, 0);
  const flag = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: pawFlag(), side: THREE.DoubleSide, roughness: 0.8 }));
  flag.position.set(-0.6, 2.22, -1.85);
  flag.rotation.y = H;
  body.add(flag);
  // Wheels: a mesh of wire with a black tread, spokes and a gold hub.
  // (Woven, a little fatter in the middle, as they are with her weight on them.)
  const tyre = new THREE.LatheGeometry([[-0.2, -0.05], [-0.12, -0.015], [0, 0], [0.12, -0.015], [0.2, -0.05]].map(([y, x]) => new THREE.Vector2(WHEEL - 0.03 + x, y)), 36).rotateZ(H);
  const wheels = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => {
    const hub = new THREE.Group(), spin = new THREE.Group();
    const woven = new THREE.Mesh(tyre, F.wire);
    woven.castShadow = true;
    spin.add(woven, part(m, (k) => {
      for (const x of [-0.2, 0.2]) k.add(0, ring(WHEEL - 0.03, 0.035, 30, 6), SILVER, [x, 0, 0], [0, H, 0]);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        k.add(0, box(0.42, 0.03, 0.13), INK, [0, Math.cos(a) * (WHEEL - 0.015), Math.sin(a) * (WHEEL - 0.015)], [a, 0, i % 2 ? 0.3 : -0.3]);
        if (i % 2) k.add(0, cyl(0.014, 0.014, WHEEL - 0.05, 5), SILVER, [0, (Math.cos(a) * WHEEL) / 2, (Math.sin(a) * WHEEL) / 2], [a, 0, 0]);
      }
      k.add(0, cyl(0.17, 0.17, 0.3, 18), GOLD, [0, 0, 0], [0, 0, H]);
      k.add(0, cyl(0.24, 0.24, 0.05, 20), SILVER, [sx * 0.1, 0, 0], [0, 0, H]).add(0, cyl(0.08, 0.1, 0.08, 12), RED, [sx * 0.19, 0, 0], [0, 0, H]);
      for (let i = 0; i < 6; i++) k.add(0, cyl(0.02, 0.02, 0.04, 6), INK, [sx * 0.16, Math.cos((i / 6) * TAU) * 0.13, Math.sin((i / 6) * TAU) * 0.13], [0, 0, H]);
    }));
    hub.add(spin);
    hub.position.set(sx * TRACK[0], 0, sz * TRACK[1]);
    // The arm that carries it.
    const arm = part(m, (k) => k.add(0, box(0.75, 0.07, 0.22), SILVER, [-sx * 0.4, 0, 0]).add(0, cyl(0.035, 0.035, 0.56, 8), SILVER, [-sx * 0.42, 0.2, 0], [0, 0, sx * 0.5]).add(0, new THREE.TubeGeometry(new Coil(0.075, 0.42, 6), 72, 0.018, 5), RED, [-sx * 0.42, 0.2, 0], [0, 0, sx * 0.5]).add(0, tube(0.016, [-sx * 0.75, 0.08, 0.08], [-sx * 0.4, 0.16, 0.12], [-sx * 0.1, 0.02, 0.06]), INK));
    hub.add(arm);
    g.add(hub);
    return { hub, spin, x: sx * TRACK[0], z: sz * TRACK[1], y: 0 };
  });
  const glow = [-1, 1].map((s) => V(s * 0.32, 0.85, -2.4));
  g.userData = { keep: true, body, wheels, dish, flag, glow, grips: { L: V(0.46, 1.32, 0.45), R: V(-0.46, 1.32, 0.45) },
    alive(t) {
      scan.rotation.y = t * 3.2;
      eye.rotation.set(Math.sin(t * 0.7) * 0.12, Math.sin(t * 0.9) * 0.5 + Math.sin(t * 2.3) * 0.15, 0);
      blinks[0].color.set('#ff3a2a').multiplyScalar(t % 1.1 < 0.16 ? 6 : 0.35);
      blinks[1].color.set('#6affc0').multiplyScalar(t % 0.6 < 0.3 ? 3.5 : 0.3);
    },
    dusty(k) {
      paint.uFrost.value = k * 1.25;
      F.dusty(k);
    },
  };
  return g;
}
function pawFlag() {
  const c = document.createElement('canvas');
  [c.width, c.height] = [192, 120];
  const q = c.getContext('2d');
  q.fillStyle = '#c8202a';
  q.fillRect(0, 0, 192, 120);
  q.fillStyle = '#fff';
  for (const [x, y, a, b] of [[96, 78, 25, 19], [62, 50, 10, 13], [84, 34, 10, 14], [108, 34, 10, 14], [130, 50, 10, 13]]) {
    q.beginPath();
    q.ellipse(x, y, a, b, 0, 0, TAU);
    q.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ── What he wears ─────────────────────────────────────────────────────────
/** A goldfish bowl for his head, with a red collar. */
export function createBubble() {
  const g = new THREE.Group(), { material: m } = metal();
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.66, 36, 24), glassMat);
  glass.position.set(0, 2.42, 0.5);
  glass.renderOrder = 4;
  g.add(glass);
  g.userData = { keep: true, glass, mat: m };
  return g;
}
/** His air: two tanks and a box, with a light that blinks. */
export function createPack() {
  const g = new THREE.Group(), { material: m } = metal();
  g.add(part(m, (k) => {
    k.add(0, box(0.74, 0.8, 0.3), WHITE, [0, 0, 0]);
    k.add(0, box(0.76, 0.12, 0.32), RED, [0, 0.22, 0]);
    for (const s of [-1, 1]) k.add(0, new THREE.CapsuleGeometry(0.13, 0.62, 5, 14), GOLD, [s * 0.2, -0.02, -0.2]);
    k.add(0, cyl(0.02, 0.02, 0.5, 6), INK, [0.28, 0.6, 0]);
    k.add(0, orb(0.05, 8), lamp('#ff5a4a'), [0.28, 0.87, 0]);
  }));
  g.userData.keep = true;
  return g;
}
