import * as THREE from 'three';
import { compact, glow, metal } from './materials.js';
import { Beam } from './effects.js';
import { HEAT } from './shades.js';

const H = Math.PI / 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let kit;
/** Paint shared by every missile and pod. */
const paint = () => (kit ??= {
  white: new THREE.MeshPhysicalMaterial({ color: '#eef1f4', roughness: 0.32, clearcoat: 0.7 }),
  red: new THREE.MeshPhysicalMaterial({ color: '#d81c12', roughness: 0.3, clearcoat: 1, emissive: '#5a0400', emissiveIntensity: 0.6 }),
  dark: metal('#20242e', 0.5), steel: metal('#454c5c', 0.38),
  eye: glow('#ff3a1c', 2.6), hot: glow('#ffb054', 3), strip: glow('#ff7a2c', 2.2), ember: glow('#c22a08', 0.9),
});
const part = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, rz = 0) => {
  const m = new THREE.Mesh(geo.index ? geo.toNonIndexed() : geo, mat); // merging wants them all alike
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  m.castShadow = true;
  g.add(m);
  return m;
};

let missileProto;
/** One heat seeker, nose towards +Z: white body, red nose and fins, a glowing eye. */
export function createMissile() {
  if (!missileProto) {
    const p = paint();
    const g = new THREE.Group();
    part(g, new THREE.CylinderGeometry(0.1, 0.1, 0.62, 18), p.white, 0, 0, 0, H);
    part(g, new THREE.CylinderGeometry(0.103, 0.103, 0.07, 18), p.red, 0, 0, 0.12, H);
    part(g, new THREE.CylinderGeometry(0.103, 0.103, 0.05, 18), p.dark, 0, 0, -0.2, H);
    part(g, new THREE.LatheGeometry([[0.1, 0], [0.095, 0.08], [0.076, 0.17], [0.045, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)), 18), p.red, 0, 0, 0.31, H);
    part(g, new THREE.SphereGeometry(0.048, 12, 8), p.eye, 0, 0, 0.555);
    part(g, new THREE.CylinderGeometry(0.085, 0.07, 0.1, 16), p.dark, 0, 0, -0.35, H);
    part(g, new THREE.CircleGeometry(0.068, 16).rotateY(Math.PI), p.hot, 0, 0, -0.402);
    const fin = (len, span, sweep) => {
      const s = new THREE.Shape([[0, 0], [0, len], [span, len * (1 - sweep) - 0.04], [span, -0.04]].map(([x, y]) => new THREE.Vector2(x, y)));
      return new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: false }).translate(0.09, 0, -0.008).rotateX(H);
    };
    for (let i = 0; i < 4; i++) {
      part(g, fin(0.24, 0.17, 0.6), p.red, 0, 0, -0.32, 0, i * H + H / 2);
      part(g, fin(0.12, 0.08, 0.6), p.dark, 0, 0, 0.16, 0, i * H + H / 2);
    }
    missileProto = compact(g);
  }
  return missileProto.clone();
}

/** Shoulder launcher with two missiles showing, one above the other. Also what lies on the snow to be found. */
export function createPod() {
  const p = paint();
  const g = new THREE.Group(), body = new THREE.Group();
  const shell = (x, y, r, n = 6) => new THREE.CylinderGeometry(r, r, 0.74, n, 1, true);
  for (const y of [0.15, -0.15]) {
    part(body, shell(0, 0, 0.165, 18), p.steel, 0, y, 0, H).material.side = THREE.DoubleSide;
    part(body, new THREE.TorusGeometry(0.163, 0.022, 8, 26), p.strip, 0, y, 0.37);
    part(body, new THREE.TorusGeometry(0.163, 0.026, 8, 26), p.dark, 0, y, -0.37);
    part(body, new THREE.CircleGeometry(0.145, 20).rotateY(Math.PI), p.dark, 0, y, -0.34);
    part(body, new THREE.CylinderGeometry(0.05, 0.1, 0.07, 18), p.steel, 0, y, -0.36, H);
    part(body, new THREE.CircleGeometry(0.05, 16).rotateY(Math.PI), p.ember, 0, y, -0.4);
  }
  part(body, new THREE.BoxGeometry(0.37, 0.3, 0.44), p.dark, 0, 0, -0.02);
  part(body, new THREE.BoxGeometry(0.4, 0.07, 0.5), p.red, 0, 0, -0.02);
  for (const x of [-1, 1]) part(body, new THREE.BoxGeometry(0.02, 0.03, 0.4), p.strip, 0.205 * x, 0, -0.02);
  part(body, new THREE.CylinderGeometry(0.07, 0.1, 0.24, 14), p.steel, 0, -0.4, -0.02);
  compact(body);
  g.add(body);
  g.userData.loaded = [0.15, -0.15].map((y) => {
    const m = createMissile();
    m.position.set(0, y, 0.02);
    g.add(m);
    return m;
  });
  g.userData.keep = true;
  return g;
}

const SIZE = 1.55; // bigger than in the pods, or they'd be specks by the time they arrive
const SMOKE_GAP = 0.34;

/** Draws the missiles in flight: model, flame, and a trail of smoke laid by distance so it has no gaps. */
export class MissileFlight {
  constructor(scene, count = 12) {
    this.free = Array.from({ length: count }, () => {
      const model = createMissile();
      model.scale.setScalar(SIZE);
      model.visible = false;
      model.traverse((o) => o.layers.enable(HEAT));
      const flame = new Beam('#ff7a1e', 0.85);
      flame.mesh.layers.enable(HEAT);
      scene.add(model, flame.mesh);
      return { model, flame, at: V(), last: V(), dir: V() };
    });
    this.live = new Map();
  }
  clear() {
    for (const v of this.live.values()) this.retire(v);
    this.live.clear();
  }
  retire(v) {
    v.model.visible = false;
    v.flame.hide();
    this.free.push(v);
  }
  update(missiles, dt, t, camera, sparks, puffs) {
    for (const [id, v] of this.live)
      if (!missiles.some((m) => m.id === id)) {
        this.retire(v);
        this.live.delete(id);
      }
    for (const m of missiles) {
      let v = this.live.get(m.id);
      const fresh = !v;
      if (fresh) {
        v = this.free.pop();
        if (!v) continue;
        this.live.set(m.id, v);
      }
      v.dir.set(m.dx, m.dy, m.dz);
      // A corkscrew, so that four of them weave around each other.
      const a = m.t * 9 + m.n * H, r = 0.34 * Math.min(1, m.t * 2.5);
      _side.set(m.dz, 0, -m.dx).normalize();
      _up.crossVectors(v.dir, _side);
      v.at.set(m.x, m.y, m.z).addScaledVector(_side, Math.cos(a) * r).addScaledVector(_up, Math.sin(a) * r);
      if (fresh) v.last.copy(v.at);
      v.model.visible = true;
      v.model.position.copy(v.at);
      v.model.quaternion.setFromUnitVectors(FORWARD, v.dir);
      v.model.rotateZ(m.t * 5);
      _tail.copy(v.at).addScaledVector(v.dir, -0.6 * SIZE);
      v.flame.set(_tail, _end.copy(_tail).addScaledVector(v.dir, -(1.3 + Math.sin(t * 70 + m.n) * 0.25)), camera, 1.25);
      if (dt <= 0) continue;
      const gone = v.last.distanceTo(_tail);
      const wet = m.y < -0.2;
      for (let d = SMOKE_GAP; d <= gone; d += SMOKE_GAP) {
        _puff.copy(v.last).lerp(_tail, d / gone);
        if (wet) puffs.burst(_puff, 2, { color: '#d8f2fb', speed: 0.6, up: 2, size: 0.12, life: 0.5, gravity: -3 });
        else puffs.burst(_puff, 1, { color: SMOKE[(Math.random() * 3) | 0], speed: 0.35, up: 0.25, size: 0.42, life: 1.35, gravity: -0.25, drag: 1.5, alpha: 0.5, grow: 1.6, spread: 0.05 });
      }
      if (gone >= SMOKE_GAP) v.last.lerp(_tail, Math.floor(gone / SMOKE_GAP) * SMOKE_GAP / gone);
      if (!wet) sparks.burst(_end, 1, { color: '#ffa040', power: 4, speed: 2.5, up: 0.5, size: 0.1, life: 0.35, gravity: 3, spread: 0.06 });
    }
  }
}
const SMOKE = ['#f3f4f6', '#e2e5ea', '#cfd4dc'];
const FORWARD = V(0, 0, 1), _side = V(), _up = V(), _tail = V(), _end = V(), _puff = V();
