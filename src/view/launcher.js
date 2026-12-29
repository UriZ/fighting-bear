// The grenade launcher: a fat barrel on a walnut stock that breaks open like an old shotgun, the belt of rounds
// across his chest, and everything that flies out of either end.
import * as THREE from 'three';
import { Kit, box, cyl, hardMaterial, orb, ring } from './arctic.js';
import { GRENADE } from '../sim/tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { smoothstep: step, lerp } = THREE.MathUtils;
const H = Math.PI / 2;
const GUNMETAL = { c: '#4a515f', m: 0.85, r: 0.3 }, BLUED = { c: '#232833', m: 0.8, r: 0.34 }, WALNUT = { c: '#6b3417', m: 0, r: 0.36 }, WALNUT2 = { c: '#4b220e', m: 0, r: 0.45 };
const BRASS = { c: '#d9a03a', m: 0.9, r: 0.26 }, GOLD = { c: '#ffb52e', m: 0.35, r: 0.28 }, OLIVE = { c: '#4d5a34', m: 0.1, r: 0.55 }, LEATHER = { c: '#2c1a10', m: 0, r: 0.7 }, HOLE = { c: '#050507', m: 0, r: 0.9 };
const BLINK = { c: '#ff2a08', e: 1 };
const memo = {};
const once = (k, f) => (memo[k] ??= f());
const S = GRENADE.steps;

/** One round, nose along +Z: brass case, olive body, a fat gold nose. */
function round(k, at = [0, 0, 0], rot = [0, 0, 0], s = 1) {
  const g = new Kit();
  g.add(0, cyl(0.072, 0.072, 0.13, 14), BRASS, [0, 0, -0.1], [H, 0, 0]);
  g.add(0, cyl(0.08, 0.08, 0.018, 14), BRASS, [0, 0, -0.165], [H, 0, 0]);
  g.add(0, cyl(0.074, 0.074, 0.07, 14), OLIVE, [0, 0, 0], [H, 0, 0]);
  g.add(0, cyl(0.077, 0.077, 0.018, 14), BLINK, [0, 0, 0.04], [H, 0, 0]);
  g.add(0, orb(0.074, 14), GOLD, [0, 0, 0.05], [0, 0, 0], [1, 1, 1.35]);
  if (!k) return g.build();
  const geo = g.build().applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), V(s, s, s)));
  k.list.push(geo);
}

const B = 0.13, HINGE = [0, 0.045, 0.2], BIG = 1.5;
function geometry() {
  const k = new Kit();
  // Stock: a deep curve of walnut with a rubber pad, and a brass plate let into it.
  for (const [z, y, h, a] of [[-0.18, 0.05, 0.12, 0.28], [-0.27, 0.02, 0.15, 0.24], [-0.36, -0.005, 0.18, 0.2], [-0.45, -0.025, 0.2, 0.16]]) k.add(0, box(0.1, h, 0.13), WALNUT, [0, y, z], [-a, 0, 0]);
  k.add(0, box(0.105, 0.23, 0.035), { c: '#121216', r: 0.8 }, [0, -0.03, -0.53], [-0.12, 0, 0]);
  k.pair('', cyl(0.035, 0.035, 0.012, 14), BRASS, [0.053, 0, -0.4], [0, 0, H]);
  // Grip and the loop his paw goes through.
  k.add(0, box(0.085, 0.24, 0.11), WALNUT2, [0, -0.09, -0.04], [0.42, 0, 0]);
  k.add(0, new THREE.TorusGeometry(0.115, 0.017, 7, 24), GUNMETAL, [0, -0.09, 0.03], [0, H, 0], [1.25, 1, 1]);
  k.add(0, new THREE.TorusGeometry(0.03, 0.008, 5, 10, Math.PI), BRASS, [0, -0.01, 0.06], [0, H, Math.PI]);
  // Receiver, engraved in brass.
  k.add(0, box(0.13, 0.17, 0.28), GUNMETAL, [0, 0.075, 0.04]);
  k.add(0, box(0.1, 0.05, 0.3), BLUED, [0, 0.165, 0.02]);
  k.pair('', box(0.008, 0.1, 0.19), BRASS, [0.067, 0.08, 0.03]);
  k.pair('', box(0.01, 0.07, 0.15), GUNMETAL, [0.069, 0.08, 0.03]);
  for (const z of [-0.05, 0.11]) k.pair('', cyl(0.013, 0.013, 0.014, 6), BRASS, [0.072, 0.115, z], [0, 0, H]);
  k.add(0, box(0.03, 0.035, 0.1), BRASS, [0, 0.2, -0.04], [0.25, 0, 0]);
  k.add(0, cyl(0.032, 0.032, 0.16, 12), BRASS, HINGE, [0, 0, H]);
  // The barrel turns about the hinge, so it is built from there.
  const d = new Kit(), y = B - HINGE[1], z0 = -0.03;
  d.add(0, cyl(0.1, 0.1, 0.6, 22, true), GUNMETAL, [0, y, z0 + 0.3], [H, 0, 0]);
  d.add(0, cyl(0.084, 0.084, 0.6, 22, true).scale(-1, 1, 1), HOLE, [0, y, z0 + 0.3], [H, 0, 0]);
  d.add(0, new THREE.RingGeometry(0.083, 0.1, 22), BLUED, [0, y, z0 + 0.6]);
  d.add(0, new THREE.RingGeometry(0.083, 0.1, 22), BRASS, [0, y, z0], [0, Math.PI, 0]);
  for (const [z, r, t, c] of [[0.6, 0.1, 0.018, BLUED], [0.53, 0.1, 0.01, BRASS], [0.03, 0.1, 0.014, BLUED]]) d.add(0, ring(r, t, 24, 8), c, [0, y, z0 + z]);
  // Walnut under the barrel, grooved for his claws.
  d.add(0, box(0.14, 0.09, 0.32), WALNUT, [0, y - 0.09, 0.25]);
  d.add(0, cyl(0.07, 0.07, 0.32, 14), WALNUT, [0, y - 0.13, 0.25], [H, 0, 0]);
  for (let i = 0; i < 6; i++) d.add(0, box(0.148, 0.055, 0.014), WALNUT2, [0, y - 0.1, 0.14 + i * 0.044]);
  // Flip-up sight.
  d.add(0, box(0.05, 0.016, 0.09), BLUED, [0, y + 0.105, 0.3]);
  for (const x of [-1, 1]) d.add(0, box(0.008, 0.09, 0.01), BLUED, [0.022 * x, y + 0.15, 0.27]);
  d.add(0, box(0.05, 0.01, 0.01), BRASS, [0, y + 0.17, 0.27]);
  d.add(0, box(0.012, 0.04, 0.02), BRASS, [0, y + 0.12, z0 + 0.56]);
  return { body: k.build(), barrel: d.build() };
}

/** Barrel along +Z, origin at the rear grip. `userData.spin` is the barrel: turn it about X to break it open. */
export function createLauncher() {
  const geo = once('launcher', geometry), g = new THREE.Group(), h = hardMaterial({ hot: 2.6, core: 1, frost: 0.06 });
  const mesh = (geometry, to) => {
    const m = new THREE.Mesh(geometry, h.material);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  mesh(geo.body, g);
  const spin = new THREE.Object3D();
  spin.position.set(...HINGE);
  spin.userData.keep = true;
  mesh(geo.barrel, spin);
  const shell = mesh(once('round', () => round()), spin);
  shell.position.set(0, B - HINGE[1], 0.12);
  g.add(spin);
  g.scale.setScalar(BIG);
  g.userData = {
    keep: true, uniforms: h.uniforms, spin, shell, launcher: true,
    muzzle: V(0, B, 0.8).multiplyScalar(BIG), breech: V(0, B + 0.05, 0.1).multiplyScalar(BIG),
    grips: { R: V(0, -0.09, 0).multiplyScalar(BIG), L: V(0, -0.02, 0.44).multiplyScalar(BIG) },
  };
  return g;
}

/** A single round, as big as it looks in the barrel. */
export function createRound() {
  const m = new THREE.Mesh(once('round', () => round()), hardMaterial({ hot: 2.6, core: 1, frost: 0 }).material);
  m.scale.setScalar(BIG);
  m.castShadow = true;
  return m;
}

/**
 * What he is doing `k` of the way through a reload (0: just fired, 1: ready).
 * `open`: the barrel, 0 to 1. `paw`: his left paw, 0 on the gun, 1 at the belt of rounds, 2 at the breech.
 * `carry`: a round in that paw. `full`: one in the barrel. `flip`: turns about his right paw. `out`: gun held out to swing it.
 */
export function loadPose(k) {
  const open = step(k, S.open - 0.07, S.open + 0.03) * (1 - step(k, S.shut - 0.1, S.shut));
  const paw = step(k, 0.1, 0.24) + step(k, 0.3, S.load - 0.02);
  const turn = THREE.MathUtils.clamp((k - S.flip + 0.02) / (S.shut - S.flip), 0, 1);
  return {
    open, carry: k > 0.25 && k < S.load, full: k >= S.load, paw: k > S.load ? lerp(2, 0, step(k, S.load, S.load + 0.1)) : paw,
    free: step(k, S.load, S.flip) * (1 - step(k, S.shut, 1)),
    // Slow off the mark, whipping through, and stopped dead.
    flip: turn * turn * (3 - 2 * turn), out: step(k, S.load, S.flip + 0.04) * (1 - step(k, S.shut - 0.04, 1)),
  };
}

/** The belt of rounds he wears over one shoulder, in his own space: laid just outside `skin`, the meshes under it. */
export function createBandolier(skin) {
  const k = new Kit(), path = new THREE.CatmullRomCurve3([[-0.6, 1.36, 0.12], [-0.42, 1.38, 0.5], [-0.12, 1.53, 0.68], [0.16, 1.74, 0.64], [0.36, 1.98, 0.42], [0.42, 2.16, 0.08], [0.34, 2.04, -0.3], [0.05, 1.74, -0.6], [-0.3, 1.5, -0.56], [-0.56, 1.38, -0.22]].map((p) => V(...p)), true);
  const ray = new THREE.Raycaster(), N = 44, pts = [];
  for (let i = 0; i < N; i++) {
    const p = path.getPointAt(i / N), mid = V(p.x * 0.35, p.y > 1.9 ? 1.75 : p.y, 0.03), out = p.clone().sub(mid).normalize();
    ray.set(mid.clone().addScaledVector(out, 2), out.clone().negate());
    const hit = ray.intersectObjects(skin, false).map((h) => h.point).filter((q) => q.distanceTo(p) < 0.3)[0];
    pts.push((hit ?? p).clone().addScaledVector(out, 0.035));
  }
  // Pulled tight it runs smoothly over the bumps, not into every dip.
  for (let n = 0; n < 3; n++) for (let i = 0; i < N; i++) pts[i].lerp(pts[(i + 1) % N].clone().add(pts[(i + N - 1) % N]).multiplyScalar(0.5), 0.5);
  const m = new THREE.Matrix4();
  const each = (i, f) => {
    const p = pts[i], along = pts[(i + 1) % N].clone().sub(pts[(i + N - 1) % N]).normalize(), out = p.clone().sub(V(0, p.y > 1.9 ? 1.75 : p.y, 0.03)).normalize(), across = V().crossVectors(along, out).normalize();
    out.crossVectors(across, along);
    f(p, m.makeBasis(across, out, along).clone());
  };
  const put = (geo, fin, p, basis) => {
    const one = new Kit().add(0, geo, fin).build().applyMatrix4(basis.clone().setPosition(p));
    k.list.push(one);
  };
  for (let i = 0; i < N; i++) each(i, (p, b) => put(box(0.15, 0.035, 0.125), LEATHER, p, b));
  for (let i = 0; i < N; i += 2) each(i, (p, b) => {
    // Rounds lie across the strap, noses up, on his front and back but not on top of his shoulder.
    if (p.y > 2.06 || (p.x < -0.5 && Math.abs(p.z) < 0.3)) return;
    const e = new Kit();
    round(e, [0, 0.075, 0], [0, -H, 0], 0.78);
    e.add(0, box(0.05, 0.03, 0.135), LEATHER, [0.035, 0.145, 0]);
    k.list.push(e.build().applyMatrix4(b.clone().setPosition(p)));
  });
  const mesh = new THREE.Mesh(k.build(), hardMaterial({ hot: 1.2, core: 1, frost: 0.05 }).material);
  mesh.castShadow = true;
  mesh.userData.keep = true;
  return mesh;
}

const SHELLS = 6, SCORCH = 14, FORWARD = V(0, 0, 1), _d = V(), _p = V(), _q = new THREE.Quaternion();
/** Rounds in the air, spent cases tumbling away, and the black marks left on the ground. */
export class Grenades {
  constructor(scene) {
    const paint = hardMaterial({ hot: 5, core: 1, frost: 0 }), geo = once('round', () => round());
    this.lamp = paint.uniforms.uHot;
    this.rounds = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(geo, paint.material);
      m.scale.setScalar(2);
      m.castShadow = true;
      m.visible = false;
      scene.add(m);
      return { m, id: 0, last: V() };
    });
    const brass = new Kit().add(0, cyl(0.072, 0.072, 0.17, 14, true), BRASS, [0, 0, 0], [H, 0, 0]).add(0, cyl(0.08, 0.08, 0.02, 14), BRASS, [0, 0, -0.085], [H, 0, 0]).add(0, cyl(0.066, 0.066, 0.01, 14), HOLE, [0, 0, 0.05], [H, 0, 0]).build();
    this.cases = Array.from({ length: SHELLS }, () => {
      const m = new THREE.Mesh(brass, paint.material);
      m.scale.setScalar(1.5);
      m.castShadow = true;
      m.visible = false;
      scene.add(m);
      return { m, t: 9, v: V(), w: V() };
    });
    const mark = new THREE.PlaneGeometry(2, 2).rotateX(-H);
    this.marks = Array.from({ length: SCORCH }, () => {
      const m = new THREE.Mesh(mark, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { uA: { value: 0 }, uSeed: { value: 0 } },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vP; uniform float uA, uSeed; void main() {
          float d = length(vP), a = atan(vP.y, vP.x) + uSeed;
          float ray = 0.62 + 0.16 * sin(a * 7.0) + 0.12 * sin(a * 13.0 + uSeed * 3.0) + 0.08 * sin(a * 29.0);
          gl_FragColor = vec4(0.035, 0.03, 0.04, smoothstep(ray, ray * 0.25, d) * uA); }`,
      }));
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
      return { m, t: 99 };
    });
    this.n = this.k = 0;
  }
  clear() {
    for (const r of this.rounds) { r.m.visible = false; r.id = 0; }
    for (const c of [...this.cases, ...this.marks]) { c.m.visible = false; c.t = 99; }
  }
  /** The empty case jumps out over his shoulder. */
  eject(at, side, up, floor) {
    const c = this.cases[(this.n = (this.n + 1) % SHELLS)];
    Object.assign(c, { t: 0, floor, bounced: 0 });
    c.m.position.copy(at);
    c.v.copy(side).multiplyScalar(2.2 + Math.random()).addScaledVector(up, 5.2);
    c.w.set(9 + Math.random() * 6, 4, 7);
    c.m.visible = true;
    return c.m.position;
  }
  scorch(x, y, z, r) {
    const s = this.marks[(this.k = (this.k + 1) % SCORCH)];
    s.t = 0;
    s.m.position.set(x, y + 0.03, z);
    s.m.scale.setScalar(r);
    s.m.material.uniforms.uSeed.value = Math.random() * 6;
    s.m.visible = true;
  }
  update(sim, dt, t, sparks, puffs) {
    this.lamp.value = Math.sin(t * 38) > 0 ? 7 : 1.5;
    for (const r of this.rounds) if (r.id && !sim.grenades.some((g) => g.id === r.id)) { r.id = 0; r.m.visible = false; }
    for (const g of sim.grenades) {
      let r = this.rounds.find((o) => o.id === g.id);
      if (!r) {
        r = this.rounds.find((o) => !o.id);
        if (!r) continue;
        r.id = g.id;
        r.last.set(g.x, g.y, g.z);
      }
      r.m.visible = true;
      r.m.position.set(g.x, g.y, g.z);
      // Nose along its path in the air, tumbling once it has bounced.
      if (g.bounces) r.m.rotateX(dt * 14).rotateZ(dt * 5);
      else r.m.quaternion.setFromUnitVectors(FORWARD, _d.set(g.vx, g.vy, g.vz).normalize()).multiply(_q.setFromAxisAngle(FORWARD, t * 9));
      if (dt <= 0) continue;
      const gone = r.last.distanceTo(r.m.position);
      for (let d = 0.3; d <= gone; d += 0.3) puffs.burst(_p.copy(r.last).lerp(r.m.position, d / gone), 1, { color: g.wet ? '#d8f2fb' : '#c9cdd4', speed: 0.2, up: 0.2, size: 0.26, life: 0.7, gravity: g.wet ? -3 : -0.3, alpha: 0.4, grow: 1.7, spread: 0.03 });
      if (gone >= 0.3) r.last.copy(r.m.position);
      if (!g.wet) sparks.burst(r.m.position, 1, { color: '#ff7a2c', power: 3.5, speed: 1, size: 0.08, life: 0.25, spread: 0.05 });
    }
    for (const c of this.cases) {
      if (!c.m.visible) continue;
      c.t += dt;
      c.v.y -= 16 * dt;
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += c.w.x * dt;
      c.m.rotation.z += c.w.z * dt;
      if (c.m.position.y < c.floor + 0.1 && c.v.y < 0) {
        c.m.position.y = c.floor + 0.1;
        c.v.multiplyScalar(0.45).y *= -0.9;
        c.w.multiplyScalar(0.4);
        c.bounced++;
      }
      if (c.t < 0.7 && Math.random() < dt * 30) puffs.burst(c.m.position, 1, { color: '#d9dde2', speed: 0.15, up: 0.5, size: 0.12, life: 0.6, gravity: -0.8, alpha: 0.35, grow: 2 });
      if (c.t > 4) c.m.visible = false;
    }
    for (const s of this.marks) {
      if (!s.m.visible) continue;
      s.t += dt;
      s.m.material.uniforms.uA.value = Math.min(1, (12 - s.t) / 4) * 0.82;
      if (s.t > 12) s.m.visible = false;
    }
  }
}
