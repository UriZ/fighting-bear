import * as THREE from 'three';
import { compact } from './materials.js';
import { HEAT, heatMaterial } from './shades.js';

/** Point on a cubic Bezier. */
export const bezier = ([a, b, c, d], k, out) => {
  const m = 1 - k;
  return out.set(0, 0, 0).addScaledVector(a, m * m * m).addScaledVector(b, 3 * m * m * k).addScaledVector(c, 3 * m * k * k).addScaledVector(d, k * k * k);
};

/** Builds a skeleton from model-space joint positions. Bones have no bind rotation. */
export class Rig {
  constructor(boneDefs) {
    this.bones = {};
    this.rest = {};
    const list = [];
    for (const { name, parent, pos } of boneDefs) {
      const b = new THREE.Bone();
      b.name = name;
      const p = new THREE.Vector3(...pos);
      this.rest[name] = p;
      if (parent) {
        b.position.copy(p).sub(this.rest[parent]);
        this.bones[parent].add(b);
      } else {
        b.position.copy(p);
        this.root = b;
      }
      b.userData.home = b.position.clone();
      this.bones[name] = b;
      list.push(b);
    }
    this.group = new THREE.Group();
    this.group.add(this.root);
    this.group.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(list);
    this.ik = {};
    /** How warm he looks through infrared shades: 0 is ice, 1 is hot. */
    this.warmth = { value: 1 };
  }

  /** Adds a skinned mesh driven by this skeleton. `warm` also shows it to infrared. */
  skin(geometry, material, { cast = true, order = 0, warm = false } = {}) {
    const m = new THREE.SkinnedMesh(geometry, material);
    m.bind(this.skeleton, new THREE.Matrix4());
    m.castShadow = cast;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.renderOrder = order;
    this.group.add(m);
    if (warm) {
      const h = new THREE.SkinnedMesh(geometry, heatMaterial(this.warmth));
      h.bind(this.skeleton, new THREE.Matrix4());
      h.frustumCulled = false;
      h.layers.set(HEAT);
      this.group.add(h);
    }
    return m;
  }

  /** Attaches a rigid object to a bone at a model-space position. */
  attach(bone, obj, pos) {
    obj.position.set(...pos).sub(this.rest[bone]);
    this.bones[bone].add(obj);
    return obj;
  }

  /** Merge rigid details per bone. Call once everything is attached. */
  compact() {
    for (const b of Object.values(this.bones)) compact(b);
  }

  defineLimb(name, upper, lower, end) {
    const a = this.rest[upper], b = this.rest[lower], c = this.rest[end];
    this.ik[name] = {
      upper: this.bones[upper], lower: this.bones[lower], end: this.bones[end],
      u: b.clone().sub(a), l: c.clone().sub(b), la: a.distanceTo(b), lb: b.distanceTo(c),
    };
  }

  /**
   * Two-bone IK. `target` and `pole` are in the group's space.
   * Assumes ancestors have already been posed this frame.
   */
  reach(name, target, pole) {
    const k = this.ik[name];
    const inv = _m.copy(this.group.matrixWorld).invert();
    k.upper.parent.updateWorldMatrix(true, false);
    _pm.multiplyMatrices(inv, k.upper.parent.matrixWorld);
    _pm.decompose(_v, _pq, _s);
    const a = _a.copy(k.upper.position).applyMatrix4(_pm);
    const dir = _d.copy(target).sub(a);
    const dist = THREE.MathUtils.clamp(dir.length(), Math.abs(k.la - k.lb) + 0.02, (k.la + k.lb) * 0.995);
    dir.normalize();
    const cos = THREE.MathUtils.clamp((k.la ** 2 + dist ** 2 - k.lb ** 2) / (2 * k.la * dist), -1, 1);
    const side = _p.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
    const mid = _mid.copy(a).addScaledVector(dir, k.la * cos).addScaledVector(side, k.la * Math.sqrt(1 - cos * cos));
    const pinv = _pq.clone().invert();
    const u = _u.copy(mid).sub(a).normalize().applyQuaternion(pinv);
    k.upper.quaternion.setFromUnitVectors(_n.copy(k.u).normalize(), u);
    const upW = _pq.clone().multiply(k.upper.quaternion);
    const end = _v.copy(a).addScaledVector(dir, dist);
    const l = end.sub(mid).normalize().applyQuaternion(upW.clone().invert());
    k.lower.quaternion.setFromUnitVectors(_n.copy(k.l).normalize(), l);
    // Leave the end joint aligned with the group (flat feet); callers may rotate it further.
    k.end.quaternion.copy(upW.multiply(k.lower.quaternion)).invert();
  }
}
const _m = new THREE.Matrix4(), _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion();
const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _d = new THREE.Vector3();
const _p = new THREE.Vector3(), _mid = new THREE.Vector3(), _u = new THREE.Vector3(), _n = new THREE.Vector3();
