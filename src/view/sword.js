// The light sword: a steel hilt with a blade of pure light, and the bright arc it leaves through the air.
import * as THREE from 'three';
import { DARK, Kit, STEEL, cyl, hardMaterial, ring, box } from './arctic.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const BLADE = 2.1;
export const SWORD_COLOR = new THREE.Color('#2f9bff');
/** Along +z from the bear's grip: the hilt, then the blade. */
const HILT = [-0.2, 0.32], START = 0.38;
/** From his paw to the tip. */
export const REACH = START + BLADE;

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
 *
 * In the one-handed moves the left paw lets go: `one` is how far, 0 at both ends so that he always
 * comes back to a two-handed grip. `arm` and `free` are then where the sword paw and the empty paw go,
 * each measured from its own shoulder in arm's lengths, so the arm can always reach.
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
      const from = -d * 1.5, over = Math.sin(Math.PI * smooth(k, 0.5, 0.85)) * 0.2;
      return { plane: _pl, from, a: from + d * 3.1 * u + d * over, roll: d * 0.5, lift: -0.15 * (1 - u), reach: 0.1 * Math.sin(Math.PI * u) };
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
    case 'slash': {
      // From high on one side down across to the other, the sword at the full length of his arm.
      _pl.setFromEuler(_e.set(-0.02, 0, d * 0.3, 'XYZ'));
      const from = d * 1.8, a = from - d * 3.4 * u - d * Math.sin(Math.PI * smooth(k, 0.5, 0.85)) * 0.2;
      // The arm turns less than the blade, and stays out to his right, clear of his chest.
      const arm = along(a * 0.6 - 0.35, 0.93);
      return { plane: _pl, from, a, roll: -d * 0.5, lift: 0, reach: 0, one: oneHand(k), arm, free: [0.85, 0.2 + 0.15 * u, 0.2 - 0.6 * u], wide: true };
    }
    case 'wheel': {
      // Arm straight up, the blade whirling round over his head and dipping in front of him.
      flat(0.42);
      const a = d * Math.PI * 6 * smooth(k, 0.02, 0.95);
      return { plane: _pl, from: a - d * Math.min(2.8, Math.abs(a)), a, roll: 0, lift: 0.4, reach: 0, one: oneHand(k), arm: [-0.2, 0.9, 0.28], free: [0.35, -0.05, 0.85] };
    }
    case 'fence': {
      // Two quick stabs like a fencer, side-on, the empty paw up behind him.
      flat(0.03);
      const out = stab(k);
      return { plane: _pl, from: 0, a: 0, roll: 0, lift: 0.05, reach: 0.2 * out, one: oneHand(k), arm: [lerp(-0.4, 0.12, out), lerp(-0.25, 0, out), lerp(0.3, 0.96, out)], free: [0.5, 0.6, -0.5] };
    }
    case 'reel': {
      // Once right round with the sword held out to his right, the other arm out wide to balance it.
      flat(0.05);
      const turned = Math.abs(swordSpin(move, k, d)), a = -1.15;
      return { plane: _pl, from: a - d * Math.min(turned, 2.8), a, roll: -d * 0.5, lift: 0, reach: 0, one: oneHand(k), arm: along(-1, 0.95), free: [0.9, 0.3, 0.05], wide: true };
    }
    case 'spin': {
      // The blade held out wide while he turns right round; the trail is everywhere it has just been.
      flat(-0.12);
      const a = d * (0.5 + 0.4 * u), turned = Math.abs(swordSpin(move, k, d));
      return { plane: _pl, from: a - d * Math.min(turned, 2.8), a, roll: -d * 0.5, lift: -0.1, reach: 0 };
    }
    default: {
      // Drawn back a touch before the cut, carried a touch past the end, then eased home.
      flat(-0.18);
      const from = d * 1.5, wind = Math.sin(Math.PI * smooth(k, 0, 0.14)) * 0.3;
      const over = Math.sin(Math.PI * smooth(k, 0.5, 0.85)) * 0.25;
      return { plane: _pl, from, a: from + d * wind - d * 3 * u - d * over, roll: -d * (0.5 - 0.25 * smooth(k, 0.6, 1)), lift: 0.06 * Math.sin(Math.PI * u), reach: 0.12 * Math.sin(Math.PI * u) };
    }
  }
}
/** How far the left paw has let go of the hilt: off it early, and back on before the move ends. */
const oneHand = (k) => smooth(k, 0, 0.16) * (1 - smooth(k, 0.82, 1));
/** How far out the sword is in the double stab: out, half back, out again, home. */
const stab = (k) => smooth(k, 0.1, 0.28) - 0.65 * smooth(k, 0.34, 0.46) + 0.65 * smooth(k, 0.48, 0.62) - smooth(k, 0.74, 1);
/** A paw `len` arm's lengths out from the shoulder at angle `a`, in the move's own plane. */
const along = (a, len) => V(Math.sin(a), 0, Math.cos(a)).multiplyScalar(len).applyQuaternion(_pl).toArray();
/** Whole turns of his body in a move. */
const TURNS = { spin: 2, reel: 1 };
/** How far he has turned his whole body in a spin, in radians. */
export const swordSpin = (move, k, d) => (TURNS[move] && k > 0 ? d * Math.PI * 2 * TURNS[move] * smooth(k, 0.04, 0.9) : 0);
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

/**
 * Footwork and body for the sword, in the bear's own space (+z ahead, +x his left). On guard he stands
 * like a fencer: right foot leading, left foot back and turned out, knees bent. Each move then steps:
 * the sweeps shift his weight across, the chop and the stab lunge forward, the rising cut comes up out
 * of a crouch, the twirl patters on his toes, and the somersault tucks his feet up and lands deep.
 * One-handed, he turns side-on to put his sword arm out in front.
 * `drop` lowers the hips, `fwd` carries them forward, `twist` turns the shoulders (the hips go half as
 * far), `pitch` bows the chest. `k` is 0 on guard.
 */
export function swordBody(move, k, d = 1) {
  const lead = [-0.34, 0.14, 0.5], back = [0.5, 0.14, -0.48];
  let drop = 0.14, fwd = 0, twist = 0.25, pitch = 0.05;
  if (k <= 0) return { lead, back, drop, fwd, twist, pitch };
  const wind = smooth(k, 0, 0.12) * (1 - smooth(k, 0.12, 0.4)); // the coil before the cut
  const hit = smooth(k, 0.08, 0.45);
  const home = smooth(k, 0.72, 1); // and back on guard at the end
  const out = hit * (1 - home);
  const ease = smooth(k, 0, 0.1); // from guard into the move without a jump
  switch (move) {
    case 'chop':
    case 'thrust': {
      // A lunge: the front foot reaches out, the back leg straightens behind, and he goes low.
      const far = move === 'thrust' ? 1 : 0.65;
      lead[2] += 0.75 * far * out;
      lead[1] += 0.18 * Math.sin(Math.PI * smooth(k, 0.05, 0.35)) * (1 - home);
      back[2] -= 0.4 * far * out;
      drop += 0.32 * far * out - 0.06 * wind;
      fwd = 0.4 * far * out - 0.15 * wind;
      pitch += (move === 'chop' ? 0.4 : 0.2) * out - 0.3 * wind;
      twist = lerp(0.25, move === 'thrust' ? 0.55 : 0.05, out) - 0.2 * wind;
      break;
    }
    case 'fence': {
      // Side-on and low, the front foot stamping out again with the second stab.
      const far = stab(k), on = ease * (1 - home);
      lead[2] += 0.75 * out;
      lead[1] += 0.14 * (Math.sin(Math.PI * smooth(k, 0.05, 0.28)) + Math.sin(Math.PI * smooth(k, 0.44, 0.62)));
      back[2] -= 0.35 * out;
      drop += 0.28 * out;
      fwd = 0.2 * out + 0.2 * far;
      pitch += 0.12 * out;
      twist = 0.25 + 0.6 * on;
      break;
    }
    case 'wheel': {
      // Up tall with his feet planted, his weight circling with the blade.
      const p = k * Math.PI * 6;
      lead[2] += 0.15 * out;
      back[0] += 0.12 * out;
      drop -= 0.08 * out;
      pitch -= 0.08 * out;
      twist = 0.25 - 0.3 * out + Math.sin(p) * 0.1 * out;
      break;
    }
    case 'rise': {
      // Up out of a crouch, the back foot pushing off.
      const low = (1 - smooth(k, 0.1, 0.5)) * ease;
      drop += 0.28 * low * (1 - home) - 0.06 * out;
      back[2] -= 0.15 * low;
      back[1] += 0.12 * Math.sin(Math.PI * smooth(k, 0.3, 0.7));
      twist = 0.25 + d * (0.7 * hit - 0.45 * (1 - hit)) * (1 - home) * ease;
      pitch += 0.25 * low - 0.15 * out;
      break;
    }
    case 'twirl': {
      // Light quick steps, first one foot then the other, while the blade spins in front.
      const p = k * Math.PI * 6;
      lead[1] += Math.max(0, Math.sin(p)) * 0.16 * (1 - home);
      back[1] += Math.max(0, -Math.sin(p)) * 0.16 * (1 - home);
      lead[2] += 0.12 * out;
      drop -= 0.04 * out;
      twist = 0.25 + Math.sin(p * 0.5) * 0.2 * out;
      break;
    }
    case 'reel':
    case 'spin': {
      // Feet in close under him for the turn, rising onto the balls of the feet, then a wide stance to stop.
      const turning = smooth(k, 0.04, 0.2) * (1 - smooth(k, 0.8, 0.95));
      lead[0] = lerp(lead[0], -0.2, turning); lead[2] = lerp(lead[2], 0.08, turning);
      back[0] = lerp(back[0], 0.24, turning); back[2] = lerp(back[2], -0.06, turning);
      lead[1] += 0.08 * turning * Math.max(0, Math.sin(k * Math.PI * 8));
      back[1] += 0.08 * turning * Math.max(0, -Math.sin(k * Math.PI * 8));
      drop += 0.12 * turning + 0.12 * smooth(k, 0.85, 0.95) * (1 - home);
      twist = 0.25 * (1 - turning);
      break;
    }
    case 'leap': {
      // Knees to chest over the top, then down into a deep landing.
      const tuck = smooth(k, 0.12, 0.3) * (1 - smooth(k, 0.7, 0.82));
      const land = smooth(k, 0.8, 0.88) * (1 - smooth(k, 0.9, 1));
      lead[1] += 0.5 * tuck; lead[2] -= 0.1 * tuck;
      back[1] += 0.5 * tuck; back[2] += 0.25 * tuck;
      drop += 0.35 * land + 0.15 * Math.sin(Math.PI * smooth(k, 0, 0.14)); // a crouch to spring from
      pitch += 0.35 * land;
      twist = 0.25 * (1 - tuck);
      break;
    }
    default: {
      // The sweeps: the weight goes over to the side the blade is heading for, the shoulders coil and unwind.
      const shift = d * (hit - 0.5) * (1 - home) * ease;
      lead[0] -= 0.12 * shift; back[0] -= 0.12 * shift;
      lead[2] += 0.2 * out;
      const step = Math.sin(Math.PI * smooth(k, 0.05, 0.4));
      (d > 0 ? back : lead)[1] += 0.2 * step;
      drop += 0.12 * out;
      twist = 0.25 + d * (0.75 * hit - 0.6 * (1 - hit) - 0.15 * wind) * (1 - home) * ease;
      pitch += 0.1 * out;
    }
  }
  return { lead, back, drop, fwd, twist, pitch };
}
const lerp = (a, b, k) => a + (b - a) * k;
