// The icicle gun's spikes: in flight, and standing in whatever they hit.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const MAX = 48, STUCK = 60;

export class Spikes {
  constructor(scene) {
    const geo = new THREE.ConeGeometry(0.1, 1.15, 6, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#c9f3ff', emissive: '#1fb6e0', emissiveIntensity: 0.9, roughness: 0.05, flatShading: true, userData: { ice: true } });
    const pool = (n) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = true;
      scene.add(m);
      return m;
    };
    this.fly = pool(MAX);
    this.stuck = pool(STUCK);
    this.list = [];
  }
  /** A spike stays where it hit. On an animal it moves with him, held in his own space. */
  stick(ev, view) {
    _d.set(ev.vx, ev.vy, ev.vz).normalize();
    const p = new THREE.Vector3(ev.x, ev.y, ev.z).addScaledVector(_d, view ? 0.25 : -0.1), q = new THREE.Quaternion().setFromUnitVectors(UP, _d);
    if (view) {
      view.group.updateWorldMatrix(true, false);
      view.group.worldToLocal(p);
      q.premultiply(view.group.getWorldQuaternion(_q).invert());
    }
    this.list.push({ p, q, view, id: ev.id, t: 0 });
    if (this.list.length > STUCK) this.list.shift();
  }
  /** Gone from this animal: they burst, or he did. */
  drop(id) {
    this.list = this.list.filter((s) => s.id !== id);
  }
  clear() {
    this.list = [];
    this.fly.count = this.stuck.count = 0;
  }
  update(sim, dt) {
    const { fly, stuck } = this;
    fly.count = Math.min(MAX, sim.spikes.length);
    for (let i = 0; i < fly.count; i++) {
      const s = sim.spikes[i];
      _d.set(s.vx, s.vy, s.vz).normalize();
      fly.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q.setFromUnitVectors(UP, _d), _s.set(1, 1.5, 1)));
    }
    fly.instanceMatrix.needsUpdate = true;
    const held = new Map(sim.enemies.map((e) => [e.id, e.spikes ?? 0]));
    this.list = this.list.filter((s) => (s.t += dt) < (s.id ? 4 : 2.5) && (!s.id || held.get(s.id) > 0));
    stuck.count = this.list.length;
    this.list.forEach((s, i) => {
      _m.compose(s.p, s.q, _s.setScalar(Math.min(1, ((s.id ? 4 : 2.5) - s.t) * 3)));
      if (s.view) _m.premultiply(s.view.group.matrixWorld);
      stuck.setMatrixAt(i, _m);
    });
    stuck.instanceMatrix.needsUpdate = true;
  }
}
