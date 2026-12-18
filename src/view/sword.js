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
