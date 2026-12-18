// The light sword: a steel hilt with a blade of pure light, and the bright arc it leaves through the air.
import * as THREE from 'three';
import { DARK, Kit, STEEL, cyl, hardMaterial, ring, box } from './arctic.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const BLADE = 2.1;
export const SWORD_COLOR = new THREE.Color('#2f9bff');
/** Along +z from the bear's grip: the hilt, then the blade. */
const HILT = [-0.2, 0.32], START = 0.38;

function hilt() {
  const k = new Kit(), Z = [Math.PI / 2, 0, 0], GRIP = { c: '#1d2128', r: 0.8 }, GOLD = { c: '#c9a560', m: 0.9, r: 0.3 }, LAMP = { c: '#ff4a2a', e: 1 };
  k.add('', cyl(0.05, 0.05, HILT[1] - HILT[0], 14), STEEL, [0, 0, (HILT[0] + HILT[1]) / 2], Z);
  // Ridged grip, a pommel, an emitter shroud, and a small red lamp.
  for (let z = -0.15; z < 0.2; z += 0.045) k.add('', ring(0.052, 0.012, 14, 5), GRIP, [0, 0, z]);
  k.add('', cyl(0.06, 0.045, 0.07, 14), DARK, [0, 0, HILT[0] - 0.02], Z);
  k.add('', cyl(0.07, 0.058, 0.1, 14), STEEL, [0, 0, 0.32], Z);
  k.add('', ring(0.068, 0.012, 16, 5), GOLD, [0, 0, 0.27]);
  k.add('', box(0.03, 0.05, 0.08), DARK, [0, 0.055, 0.18]);
  k.add('', box(0.02, 0.02, 0.02), LAMP, [0, 0.083, 0.2]);
  return k.build();
}

/** The blade: a white-hot core inside a coloured glow, brighter than anything else on screen. */
function blade() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.035, BLADE, 4, 10).rotateX(Math.PI / 2).translate(0, 0, START + BLADE / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.4, 3.2), toneMapped: false }),
  );
  const glow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.085, BLADE + 0.04, 4, 12).rotateX(Math.PI / 2).translate(0, 0, START + BLADE / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.45, 1.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  const haze = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, BLADE + 0.1, 4, 12).rotateX(Math.PI / 2).translate(0, 0, START + BLADE / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.12, 0.5), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  glow.renderOrder = haze.renderOrder = 30;
  g.add(core, glow, haze);
  return g;
}

export function createSword() {
  const h = hardMaterial({ hot: 4 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(hilt(), h.material));
  const b = blade();
  g.add(b);
  for (const m of g.children) if (m.isMesh) m.castShadow = true;
  // `spin` is there because the bear turns the barrels of whatever he holds.
  const spin = new THREE.Object3D();
  g.add(spin);
  Object.assign(g.userData, {
    sword: true, blade: b, spin, muzzle: V(0, 0, START + BLADE * 0.6),
    grips: { R: V(0, -0.06, -0.08), L: V(0, -0.06, 0.12) },
  });
  return g;
}

/** A sheet of light the blade sweeps through, fading behind it. Sits in the bear's space round his shoulder. */
export class SwordTrail {
  constructor() {
    this.uniforms = { uA: { value: 0 }, uFrom: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color(0.12, 0.5, 1.5) } };
    const inner = START + 0.1, outer = START + BLADE + 0.05;
    this.mesh = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 64, 1),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: this.uniforms,
        vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vP; uniform float uA, uFrom, uAlpha; uniform vec3 uColor;
          void main() {
            // Angles measured from straight ahead (+y in the ring's own plane), as the holder turns about y.
            float a = atan(vP.x, vP.y);
            float lo = min(uA, uFrom), hi = max(uA, uFrom);
            if (a < lo || a > hi || hi - lo < 0.01) discard;
            float k = abs(a - uFrom) / max(abs(uA - uFrom), 0.01);
            float r = length(vP);
            float edge = smoothstep(${(START + 0.1).toFixed(2)}, ${(START + BLADE).toFixed(2)}, r);
            gl_FragColor = vec4(uColor * pow(k, 2.5) * (0.25 + 0.75 * edge) * uAlpha, 1.0);
          }`,
      }),
    );
    this.mesh.renderOrder = 31;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
}

const smooth = (x, a, b) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const _pl = new THREE.Quaternion(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), X = new THREE.Vector3(1, 0, 0);
const flat = (tilt) => _pl.setFromEuler(_e.set(tilt, 0, 0));
/**
 * Each move draws its blade through a plane of its own: flat for the sweeps and spins, upright for the
 * chop and the somersault, slanted for the rising cut, facing forward for the twirl. `plane` turns the
 * flat fan into that plane; inside it the blade sits at angle `a`, having started at `from`, and turns
 * about its own length by `roll`. `reach` pushes the hands forward, `lift` raises them.
 * @param k how far through the swing, 0 to 1
 * @param d which way this swing goes, 1 or -1
 */
export function swordPose(move, k, d) {
  const u = smooth(k, 0.04, 0.64);
  switch (move) {
    case 'chop': {
      // Raised high behind his head, then brought straight down in front of him.
      _pl.setFromEuler(_e.set(0, -0.15, Math.PI / 2, 'YXZ'));
      const from = 2.1;
      return { plane: _pl, from, a: from - 2.9 * smooth(k, 0.05, 0.55), roll: 0, lift: 0.25, reach: 0 };
    }
    case 'leap': {
      // Held high through the somersault, then hammered down as he lands.
      _pl.setFromEuler(_e.set(0, -0.1, Math.PI / 2, 'YXZ'));
      const from = 2.3, cut = smooth(k, 0.8, 0.95);
      return { plane: _pl, from, a: from - 3.1 * cut, roll: 0, lift: 0.35 * (1 - cut), reach: 0, trail: cut > 0 };
    }
    case 'rise': {
      // From low on one side up and across to high on the other.
      _pl.setFromEuler(_e.set(-0.1, 0, -d * 0.8, 'XYZ'));
      const from = -d * 1.5;
      return { plane: _pl, from, a: from + d * 3.1 * u, roll: d * 0.5, lift: 0, reach: 0 };
    }
    case 'twirl': {
      // The blade spun like a propeller in front of him, two and a half times round.
      _pl.setFromEuler(_e.set(-Math.PI / 2, 0, 0));
      const a = d * Math.PI * 5 * smooth(k, 0.03, 0.95);
      return { plane: _pl, from: a - d * 2.8, a, roll: 0, lift: 0.1, reach: 0.25 };
    }
    case 'thrust': {
      // Drawn back, then stabbed straight out ahead.
      flat(0.08);
      const out = smooth(k, 0.15, 0.4) * (1 - smooth(k, 0.7, 1));
      return { plane: _pl, from: 0, a: 0, roll: 0, lift: 0.05, reach: -0.25 + out * 1.05 };
    }
    case 'spin': {
      // The blade held out wide while he turns right round; the trail is everywhere it has just been.
      flat(-0.12);
      const a = d * (0.5 + 0.4 * u), turned = Math.abs(swordSpin(move, k, d));
      return { plane: _pl, from: a - d * Math.min(turned, 2.8), a, roll: -d * 0.5, lift: -0.1, reach: 0 };
    }
    default: {
      flat(-0.18);
      const from = d * 1.5;
      return { plane: _pl, from, a: from - d * 3 * u, roll: -d * 0.5, lift: 0, reach: 0 };
    }
  }
}
/** How far he has turned his whole body in a spin, in radians. */
export const swordSpin = (move, k, d) => (move === 'spin' && k > 0 ? d * Math.PI * 4 * smooth(k, 0.04, 0.9) : 0);
/** How far round he is in a somersault, head over heels, in radians. */
export const swordFlip = (move, k) => (move === 'leap' && k > 0 ? Math.PI * 2 * smooth(k, 0.1, 0.78) : 0);
/** Point the holder along the blade: the move's plane, the angle within it, the roll about the blade. */
export function bladeQuaternion(pose, out) {
  return out.copy(pose.plane).multiply(_q.setFromEuler(_e.set(0, pose.a, pose.roll, 'YZX')));
}
/**
 * The trail's ring lies in the xy plane; stand it in the move's plane, turned so the blade is at its
 * zero. Then the arc behind the blade never crosses the shader's ±π seam, however often it goes round.
 */
export function trailQuaternion(pose, out) {
  return out.copy(pose.plane).multiply(_q.setFromEuler(_e.set(0, pose.a, 0))).multiply(new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2));
}
/** The trail's arc relative to the blade: from `uFrom` up to 0. */
export const trailFrom = (pose) => Math.max(-3, Math.min(3, pose.from - pose.a));
