// The rocket to Mars: a red and cream space rocket of the old kind, three fins, an open cockpit under a glass bubble,
// the same machine gun turret on the nose as the sea plane, and a roaring flame out of the back.
// It keeps the sea plane's interface, so it flies and lands in the same way: nose at +Z, the cockpit floor at y = 0.
import * as THREE from 'three';
import { Kit, STEEL, box, cyl, hardMaterial, orb, ring } from './arctic.js';
import { TURRET, createTurret } from './sky.js';


const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const H = Math.PI / 2;
const RED = { c: '#c4161e', m: 0.3, r: 0.26 }, CREAM = { c: '#f1e6cc', m: 0.1, r: 0.3 }, CHROME = { c: '#dfe3e8', m: 0.95, r: 0.14 };
const INK = { c: '#1a1616', m: 0.3, r: 0.45 }, LEATHER = { c: '#5a3218', m: 0, r: 0.6 };
/** How far the tail is behind the cockpit: where it stands on the pad. */
export const ROCKET_TAIL = 4.9;

export function createRocket() {
  const k = new Kit();
  // The hull: round and fat round the cockpit, a long pointed nose and a tail that narrows to the engine.
  const prof = [[0.42, -4.55], [0.62, -4.2], [0.8, -3.2], [0.9, -1.8], [0.92, -0.2], [0.88, 1.2], [0.74, 2.6], [0.5, 3.7], [0.22, 4.5], [0.02, 4.85]];
  const hull = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 32).rotateX(H);
  k.add(0, hull, RED, [0, 0.6, 0]);
  // Cream bands, and a chrome stripe down each side.
  for (const z of [-3.2, 2.6]) k.add(0, ring(z < 0 ? 0.81 : 0.75, 0.05, 32, 6), CREAM, [0, 0.6, z]);
  for (const s of [-1, 1]) k.add(0, box(0.05, 0.08, 6.2), CHROME, [s * 0.9, 0.6, -0.4]);
  // Chrome tip and portholes along the nose.
  k.add(0, new THREE.ConeGeometry(0.2, 0.7, 20).rotateX(H), CHROME, [0, 0.6, 4.7]);
  for (const s of [-1, 1])
    for (const z of [1.8, 2.5]) {
      k.add(0, ring(0.15, 0.035, 16, 6), CHROME, [s * 0.86, 0.7, z], [0, H, 0]);
      k.add(0, cyl(0.13, 0.13, 0.02, 16), { c: '#9ee9ff', e: 0.8 }, [s * 0.87, 0.7, z], [0, 0, H]);
    }
  // The cockpit: a leather rim and a dashboard, all lit up.
  k.add(0, ring(0.66, 0.1, 28, 8), LEATHER, [0, 1.22, 0.05], [H, 0, 0], [1, 1.25, 1]);
  k.add(0, box(0.86, 0.22, 0.12), INK, [0, 1.15, 0.66], [-0.4, 0, 0]);
  for (const [x, c] of [[-0.26, '#7dff8a'], [-0.09, '#ffd36a'], [0.09, '#ff5a4a'], [0.26, '#6ac8ff']]) k.add(0, cyl(0.055, 0.055, 0.02, 12), { c, e: 1 }, [x, 1.2, 0.61], [H - 0.4, 0, 0]);
  // Three swept fins at the tail, the low two the legs it stands on. Each has a red tip and a chrome foot.
  const fin = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(2.4, 0), new THREE.Vector2(2.0, 1.55), new THREE.Vector2(0.6, 1.55), new THREE.Vector2(-0.2, 0.9)]);
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).translate(0, 0, -0.06);
  // Fin plane: x along the hull (to -z), y out from it.
  finGeo.rotateY(H);
  for (const a of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
    const rot = [0, 0, a], cx = Math.sin(-a) * 0.7, cy = 0.6 + Math.cos(a) * 0.7;
    k.add(0, finGeo, a === 0 ? CREAM : RED, [cx, cy, -2.3], rot);
    k.add(0, orb(0.14, 10), CHROME, [Math.sin(-a) * 2.25, 0.6 + Math.cos(a) * 2.25, -4.55], [0, 0, 0], [1, 1, 1.6]);
  }
  // The engine: a chrome collar and a dark bell.
  k.add(0, cyl(0.46, 0.42, 0.3, 24), CHROME, [0, 0.6, -4.7], [H, 0, 0]);
  k.add(0, cyl(0.36, 0.62, 0.7, 24, true), INK, [0, 0.6, -5.15], [H, 0, 0]);
  for (const s of [-1, 1]) k.add(0, cyl(0.1, 0.14, 0.5, 12, true), INK, [s * 0.62, 0.3, -4.7], [H, 0, 0]);
  // The turret's ring mount, on top in front of the cockpit.
  k.add(0, ring(0.36, 0.06, 28, 8), STEEL, [0, TURRET.y - 0.05, TURRET.z], [H, 0, 0]);
  k.add(0, cyl(0.38, 0.42, 0.14, 24), INK, [0, TURRET.y - 0.12, TURRET.z]);
  const h = hardMaterial({ hot: 2.4, core: 3, frost: 0.04 });
  h.material.side = THREE.DoubleSide;
  const g = new THREE.Group(), m = new THREE.Mesh(k.build(), h.material);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  // A glass bubble over the cockpit, so he can breathe out there.
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: '#d8f4ff', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
  );
  glass.scale.set(0.82, 1.35, 1.05);
  glass.position.set(0, 1.2, -0.05);
  glass.renderOrder = 3;
  g.add(glass);

  // The flame: a white-hot core in a long orange plume and a blue shock ring, all glowing, pointing out the back.
  const prop = new THREE.Group();
  prop.position.set(0, 0.6, -5.45);
  const add = (geo, color, opacity) => {
    const f = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    prop.add(f);
    return f;
  };
  const plume = add(new THREE.ConeGeometry(0.55, 1, 20, 1, true).rotateX(-H).translate(0, 0, -0.5), '#ff7a2a', 0.85);
  const core = add(new THREE.ConeGeometry(0.32, 1, 16, 1, true).rotateX(-H).translate(0, 0, -0.5), '#ffe2a8', 0.7);
  const shock = add(new THREE.TorusGeometry(0.3, 0.08, 8, 20), '#7ab8ff', 0.8);
  const glow = add(new THREE.CircleGeometry(0.7, 24).rotateY(Math.PI), '#ffb060', 0.3);
  const light = new THREE.PointLight('#ff9a4a', 0, 18, 1.6);
  light.position.z = -1.2;
  // On the hull, not among the flames: they come and go, and a lamp that does has everything rebuilt.
  light.position.add(prop.position);
  g.add(light);
  g.add(prop);
  // Coming down through the Martian air: a glowing shell of fire round the nose, and a sheath down the sides.
  const heat = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.3, 24, 16), new THREE.MeshBasicMaterial({ color: '#ff7a2a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  shell.scale.set(1, 1, 1.5);
  shell.position.set(0, 0.6, 3.6);
  const sheath = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.6, 9, 24, 1, true).rotateX(H), new THREE.MeshBasicMaterial({ color: '#ff4a1a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  sheath.position.set(0, 0.6, -0.8);
  heat.add(shell, sheath);
  heat.visible = false;
  g.add(heat);
  const blur = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  blur.visible = false;
  const turret = createTurret();
  turret.position.set(0, TURRET.y, TURRET.z);
  g.add(turret);
  g.userData = { keep: true, uniforms: h.uniforms, prop, blur, flame: { plume, core, shock, glow, light }, heat, grips: { L: V(0.42, 1.3, 0.5), R: V(-0.42, 1.3, 0.5) }, spin: 0, turret, burn };
  return g;
}

/** Light the engine: `power` 0 is out, 0.25 ticking over on the pad, 1 flat out. Flickers. */
export function burn(rocket, power, dt) {
  const u = rocket.userData, f = u.flame;
  u.spin += dt;
  const flick = 0.85 + Math.random() * 0.3;
  const len = (0.4 + power * 5.5) * flick;
  f.plume.scale.set(0.6 + power * 0.5, 0.6 + power * 0.5, len);
  f.core.scale.set(0.7 + power * 0.3, 0.7 + power * 0.3, len * 0.55);
  f.shock.position.z = -len * 0.32;
  f.shock.scale.setScalar(0.6 + power * 0.6);
  f.shock.material.opacity = power > 0.5 ? 0.8 * flick : 0;
  f.plume.material.opacity = 0.3 + power * 0.35;
  f.glow.material.opacity = 0.12 + power * 0.18;
  f.light.intensity = power * 18 * flick;
  u.prop.visible = power > 0.02;
}
