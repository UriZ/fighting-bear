// The jet suit: a gauntlet with a turbine for each arm, a boot with a jet under the sole for each leg, a pack on his
// back with two flaps that work the air, and a helmet. Every piece is built where he wears it, so the empty suit can
// stand by itself and each piece knows where to fly to.
import * as THREE from 'three';
import { Kit, box, cyl, hardMaterial, orb, ring, tube } from './arctic.js';
import { glow, shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const H = Math.PI / 2;
const WHITE = { c: '#e9edf1', m: 0.12, r: 0.3 }, ORANGE = { c: '#ff5a0a', m: 0.1, r: 0.32 }, CARBON = { c: '#15181f', m: 0.35, r: 0.5 };
const STEEL = { c: '#8b95a4', m: 0.95, r: 0.28 }, BURNT = { c: '#5b4a58', m: 0.95, r: 0.34 }, BRASS = { c: '#c98d3a', m: 0.95, r: 0.25 };
const LAMP = { c: '#59e2ff', e: 1 }, AMBER = { c: '#ffb04a', e: 1 };

/** A Kit that builds along a limb: y runs from `a` to `b`, and z points `out` from it. */
function sleeve(kit, a, b, out) {
  const A = V(...a), y = V(...b).sub(A), len = y.length();
  y.normalize();
  const z = V(...out).addScaledVector(y, -V(...out).dot(y)).normalize(), x = y.clone().cross(z);
  const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(A);
  return {
    len, m,
    add(geo, fin, p, rot, s) {
      kit.add(0, geo, fin, p, rot, s);
      kit.list.at(-1).applyMatrix4(m);
      return this;
    },
    at: (p) => V(...p).applyMatrix4(m),
    along: y,
  };
}

/** A small jet engine along y: intake at the bottom, nozzle at the top. */
function turbine(add, x, z, y0, len, r) {
  const at = (y) => [x, y0 + y, z];
  add(cyl(r, r * 1.02, len * 0.5, 22), WHITE, at(len * 0.42));
  add(cyl(r * 1.02, r * 1.2, len * 0.14, 22, true), ORANGE, at(len * 0.12));
  add(ring(r * 1.16, r * 0.13, 24, 8), STEEL, at(len * 0.045), [H, 0, 0]);
  add(cyl(r * 1.05, r * 1.05, 0.02, 22), CARBON, at(len * 0.1));
  // Fan blades and spinner in the mouth of it.
  for (let i = 0; i < 9; i++) add(box(r * 0.95, 0.012, r * 0.24), STEEL, [x + Math.cos(i * 0.698) * r * 0.55, y0 + len * 0.07, z + Math.sin(i * 0.698) * r * 0.55], [0.5, -i * 0.698, 0]);
  add(orb(r * 0.3, 12), ORANGE, at(len * 0.05), [0, 0, 0], [1, 1.5, 1]);
  // Hot end: ribs, then a petalled nozzle gone blue and purple with heat.
  for (let i = 0; i < 3; i++) add(ring(r * 1.01, r * 0.07, 22, 6), CARBON, at(len * (0.56 + i * 0.06)), [H, 0, 0]);
  add(cyl(r * 0.72, r * 0.98, len * 0.26, 22, true), BURNT, at(len * 0.83));
  for (let i = 0; i < 10; i++) add(box(r * 0.3, len * 0.24, 0.016), STEEL, [x + Math.sin(i * 0.628) * r * 0.86, y0 + len * 0.83, z + Math.cos(i * 0.628) * r * 0.86], [0, i * 0.628, 0]);
  add(cyl(r * 0.6, r * 0.6, 0.02, 20), CARBON, at(len * 0.78));
}

function gauntlet(x) {
  const k = new Kit(), s = sleeve(k, [0.88 * x, 1.5, 0.16], [1.2 * x, 1.18, 0.42], [0.2 * x, 0.55, 0.45]);
  const add = (...a) => s.add(...a);
  // Shell round the forearm, open at both ends, with a dark cuff and orange hoops.
  add(cyl(0.275, 0.315, 0.3, 28, true), WHITE, [0, 0.25, 0]);
  add(cyl(0.262, 0.262, 0.3, 28, true), CARBON, [0, 0.25, 0]);
  add(ring(0.312, 0.03, 30, 8), ORANGE, [0, 0.1, 0], [H, 0, 0]);
  add(ring(0.276, 0.026, 30, 8), CARBON, [0, 0.4, 0], [H, 0, 0]);
  add(ring(0.296, 0.012, 30, 6), LAMP, [0, 0.31, 0], [H, 0, 0]);
  for (const a of [-0.9, 0.9]) add(box(0.07, 0.2, 0.05), CARBON, [Math.sin(a) * 0.3, 0.22, Math.cos(a) * 0.3], [0, a, 0]);
  // The engine hangs on two struts behind the arm, out of the way of the paw and the cannon.
  for (const y of [0.13, 0.33]) add(box(0.1, 0.05, 0.16), STEEL, [0, y, -0.34]);
  turbine(add, 0, -0.46, -0.12, 0.66, 0.15);
  add(box(0.035, 0.34, 0.12), ORANGE, [0, 0.2, -0.66]);
  add(box(0.012, 0.16, 0.02), AMBER, [0.155, 0.17, -0.46]);
  return { bone: `fore${x > 0 ? 'L' : 'R'}`, kit: k, nozzle: s.at([0, 0.5, -0.46]), out: s.along, r: 0.12 };
}

function boot(x) {
  const k = new Kit(), s = sleeve(k, [0.37 * x, 0.52, 0.1], [0.38 * x, 0.1, 0.0], [0, 0.2, -1]);
  const add = (...a) => s.add(...a);
  add(cyl(0.29, 0.32, 0.26, 28, true), WHITE, [0, 0.17, 0]);
  add(cyl(0.28, 0.28, 0.26, 28, true), CARBON, [0, 0.17, 0]);
  add(ring(0.318, 0.03, 30, 8), ORANGE, [0, 0.05, 0], [H, 0, 0]);
  add(ring(0.292, 0.028, 30, 8), CARBON, [0, 0.3, 0], [H, 0, 0]);
  add(ring(0.31, 0.012, 30, 6), LAMP, [0, 0.12, 0], [H, 0, 0]);
  // A fin down the outside of each calf.
  add(box(0.05, 0.36, 0.2), ORANGE, [-0.36 * x, 0.2, 0.05], [0, 0, 0.12 * x]);
  add(box(0.055, 0.05, 0.21), WHITE, [-0.375 * x, 0.34, 0.05], [0, 0, 0.12 * x]);
  return { bone: `shin${x > 0 ? 'L' : 'R'}`, kit: k };
}

/** Under his foot: a sole plate, and the biggest jets of the four. Built as he stands, pointing down. */
function sole(x) {
  const k = new Kit(), X = 0.39 * x;
  k.add(0, box(0.36, 0.05, 0.62), CARBON, [X, -0.045, 0.12]);
  k.add(0, box(0.4, 0.035, 0.3), ORANGE, [X, -0.03, 0.3]);
  k.add(0, cyl(0.2, 0.235, 0.12, 26), WHITE, [X, -0.1, -0.02], [Math.PI, 0, 0]);
  for (let i = 0; i < 2; i++) k.add(0, ring(0.215 - i * 0.01, 0.018, 26, 6), i ? STEEL : ORANGE, [X, -0.1 - i * 0.045, -0.02], [H, 0, 0]);
  k.add(0, cyl(0.2, 0.155, 0.15, 24, true), BURNT, [X, -0.22, -0.02], [Math.PI, 0, 0]);
  for (let i = 0; i < 12; i++) k.add(0, box(0.055, 0.14, 0.016), STEEL, [X + Math.sin(i * 0.5236) * 0.182, -0.22, -0.02 + Math.cos(i * 0.5236) * 0.182], [0, i * 0.5236, 0]);
  k.add(0, cyl(0.15, 0.15, 0.02, 20), CARBON, [X, -0.17, -0.02]);
  for (const a of [-1, 1]) k.add(0, box(0.05, 0.2, 0.09), STEEL, [X + a * 0.22, 0.03, 0.0]);
  return { bone: `foot${x > 0 ? 'L' : 'R'}`, kit: k, nozzle: V(X, -0.29, -0.02), out: V(0, -1, 0), r: 0.17 };
}

function pack() {
  const k = new Kit(), B = -0.62;
  // A housing shaped to his back, a lamp in a ring, and a tank each side.
  k.add(0, orb(0.4, 26), WHITE, [0, 1.72, B + 0.08], [0.12, 0, 0], [0.85, 1.05, 0.42]);
  k.add(0, orb(0.3, 22), CARBON, [0, 1.7, B - 0.02], [0.12, 0, 0], [0.82, 1.06, 0.42]);
  k.add(0, ring(0.135, 0.032, 28, 8), STEEL, [0, 1.76, B - 0.135], [0.12, 0, 0]);
  k.add(0, box(0.24, 0.05, 0.03), ORANGE, [0, 1.5, B - 0.11], [0.1, 0, 0]);
  k.add(0, box(0.18, 0.02, 0.03), AMBER, [0, 1.95, B - 0.09], [0.1, 0, 0]);
  for (const x of [-1, 1]) {
    k.add(0, new THREE.CapsuleGeometry(0.14, 0.44, 8, 20), ORANGE, [x * 0.38, 1.68, B + 0.05], [0.12, 0, x * -0.06]);
    for (const y of [-0.17, 0.17]) k.add(0, ring(0.143, 0.018, 24, 6), WHITE, [x * 0.38, 1.68 + y, B + 0.05 + y * 0.12], [H + 0.12, 0, 0]);
    k.add(0, cyl(0.05, 0.07, 0.09, 14), STEEL, [x * 0.395, 2.05, B + 0.1], [0.12, 0, 0]);
    // Fuel lines over his shoulders, down to the arms.
    const line = [[x * 0.4, 2.06, B + 0.12], [x * 0.52, 2.2, -0.3], [x * 0.66, 2.16, 0.0], [x * 0.78, 1.96, 0.06]];
    k.add(0, tube(line, [0.032, 0.032], { n: 8, seg: 16 }), CARBON);
    k.add(0, ring(0.045, 0.014, 12, 6), BRASS, [x * 0.52, 2.2, -0.3], [0.9, 0, 0]);
  }
  return { bone: 'chest', kit: k };
}
/** A cap of enamel on each shoulder. */
function pauldron(x) {
  const k = new Kit();
  k.add(0, new THREE.SphereGeometry(0.35, 26, 12, 0, Math.PI * 2, 0, 1.25), WHITE, [0.57 * x, 1.84, 0.07], [0, 0, -0.62 * x], [0.95, 0.9, 1.02]);
  k.add(0, ring(0.332, 0.024, 30, 6), ORANGE, [0.63 * x, 1.93, 0.07], [H, 0.62 * x, 0], [1, 1.02, 1]);
  k.add(0, cyl(0.07, 0.07, 0.05, 16), STEEL, [0.745 * x, 2.09, 0.07], [0, 0, -0.62 * x]);
  return { bone: `arm${x > 0 ? 'L' : 'R'}`, kit: k };
}

function helmet() {
  const k = new Kit(), C = [0, 2.47, 0.33];
  k.add(0, new THREE.SphereGeometry(0.375, 32, 18, 0, Math.PI * 2, 0, 1.62), WHITE, C, [-0.22, 0, 0], [1.0, 0.93, 1.06]);
  // A broad orange stripe over the top with a dark ridge down the middle of it.
  k.add(0, new THREE.TorusGeometry(0.372, 0.03, 8, 30, 2.5), ORANGE, [0, 2.475, 0.33], [0, H, 0.35], [1.05, 0.94, 3.2]);
  k.add(0, new THREE.TorusGeometry(0.392, 0.022, 8, 30, 2.3), CARBON, [0, 2.475, 0.33], [0, H, 0.45], [1.04, 0.94, 1]);
  k.add(0, ring(0.365, 0.03, 32, 8), CARBON, [0, 2.44, 0.34], [H - 0.22, 0, 0], [1.02, 1.08, 1]);
  for (const s of [-1, 1]) {
    // Round ear cups with a lamp, a little fin, and an aerial on the left.
    k.add(0, cyl(0.135, 0.15, 0.09, 24), CARBON, [s * 0.36, 2.36, 0.33], [0, 0, H]);
    k.add(0, cyl(0.1, 0.12, 0.05, 24), ORANGE, [s * 0.41, 2.36, 0.33], [0, 0, H * -s]);
    k.add(0, cyl(0.035, 0.035, 0.03, 14), LAMP, [s * 0.44, 2.36, 0.33], [0, 0, H]);
    k.add(0, box(0.03, 0.26, 0.05), CARBON, [s * 0.29, 2.13, 0.42], [0.4, 0, s * -0.4]);
  }
  k.add(0, cyl(0.008, 0.014, 0.34, 8), STEEL, [0.4, 2.62, 0.24], [-0.35, 0, -0.1]);
  k.add(0, orb(0.022, 10), AMBER, [0.418, 2.78, 0.18]);
  // Visor, pushed up on the forehead so you can still see his eyes.
  k.add(0, new THREE.SphereGeometry(0.39, 30, 8, H - 0.95, 1.9, 0.62, 0.5), { c: '#ff9a2e', m: 0.75, r: 0.06 }, [0, 2.5, 0.34], [-0.1, 0, 0], [1.02, 0.98, 1.1]);
  return { bone: 'head', kit: k };
}

/** An air brake: hinged at the top edge of the pack, it opens when he slows down or turns. */
function flap(x) {
  const k = new Kit();
  k.add(0, box(0.2, 0.4, 0.028), WHITE, [0.02 * x, -0.2, 0]);
  k.add(0, box(0.2, 0.07, 0.032), ORANGE, [0.02 * x, -0.37, 0]);
  k.add(0, cyl(0.022, 0.022, 0.22, 10), STEEL, [0.02 * x, 0, 0], [0, 0, H]);
  return k;
}

/** The glow inside a nozzle: red from idling, white when it's roaring. */
function heart(r) {
  return new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...shared, uBurn: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uBurn, uTime;
      void main() {
        float d = length(vP), hot = clamp(uBurn, 0.0, 1.6), spokes = 0.8 + 0.2 * sin(atan(vP.y, vP.x) * 12.0 + uTime * 40.0);
        vec3 c = mix(vec3(1.0, 0.22, 0.04), vec3(0.55, 0.85, 1.0), smoothstep(0.2, 0.9, hot));
        c = mix(c, vec3(1.0), smoothstep(0.75, 0.1, d) * smoothstep(0.3, 1.0, hot));
        gl_FragColor = vec4(c * smoothstep(1.0, 0.72, d) * hot * spokes * 3.2, 1.0);
      }`,
  }));
}

/** Which clamp puts on which pieces, in the order he feels them. */
const ORDER = [['shinL', 'shinR', 'footL', 'footR'], ['chest', 'armL', 'armR'], ['foreL', 'foreR'], ['head']];

export class JetSuit {
  constructor(bear) {
    this.bear = bear;
    const { material, uniforms } = hardMaterial({ hot: 2.6, core: 3, frost: 0.12 });
    this.uniforms = uniforms;
    const parts = [gauntlet(1), gauntlet(-1), boot(1), boot(-1), sole(1), sole(-1), pack(), pauldron(1), pauldron(-1), helmet()];
    this.parts = parts.map(({ bone, kit, nozzle, out, r }) => {
      const mesh = new THREE.Mesh(kit.build(), material);
      mesh.castShadow = true;
      mesh.userData.keep = true;
      bear.rig.attach(bone, mesh, [0, 0, 0]);
      const part = { bone, mesh, clamp: ORDER.findIndex((l) => l.includes(bone)) };
      if (nozzle) {
        part.heart = heart(r);
        part.heart.position.copy(nozzle).addScaledVector(out, -0.07);
        part.heart.quaternion.setFromUnitVectors(V(0, 0, 1), out);
        mesh.add(part.heart);
        Object.assign(part, { nozzle, out, r });
      }
      return part;
    });
    const by = (b) => this.parts.find((p) => p.bone === b && p.nozzle);
    this.jets = { armL: by('foreL'), armR: by('foreR'), legL: by('footL'), legR: by('footR') };
    this.flaps = [1, -1].map((x) => {
      const m = new THREE.Mesh(flap(x).build(), material);
      m.castShadow = true;
      m.position.set(0.14 * x, 1.97, -0.79);
      this.parts.find((p) => p.bone === 'chest').mesh.add(m);
      return m;
    });
    this.lamp = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), glow('#59e2ff', 2.4));
    this.lamp.position.set(0, 1.755, -0.768);
    this.lamp.rotation.set(0.12, Math.PI, 0);
    this.parts.find((p) => p.bone === 'chest').mesh.add(this.lamp);
    // The same pieces again, for the empty suit on its stand and on their way to him.
    this.spare = new THREE.Group();
    for (const p of this.parts) {
      p.ghost = p.mesh.clone();
      p.ghost.position.set(0, 0, 0);
      this.spare.add(p.ghost);
    }
    this.show(false);
  }
  /** On him or not, all of it or only the pieces clamped on so far. */
  show(on, upTo = 99) {
    for (const p of this.parts) p.mesh.visible = on && p.clamp <= upTo;
    // What he wears underneath would stick through.
    for (const o of this.bear.packs ?? []) o.visible = !(on && upTo >= 1);
  }
  /** Where a jet blows from, and which way, in the world. */
  blow(name, at, dir) {
    const { mesh, nozzle, out } = this.jets[name];
    mesh.localToWorld(at.copy(nozzle));
    return dir.copy(out).transformDirection(mesh.matrixWorld);
  }
  burn(jet) {
    for (const k in this.jets) this.jets[k].heart.material.uniforms.uBurn.value = jet[k];
  }
  /** `brake` 0..1 opens both flaps, `turn` works them against each other. */
  work(brake, turn, lamp) {
    this.flaps.forEach((f, i) => (f.rotation.x = 0.12 + 0.95 * Math.max(0, Math.min(1, brake + (i ? -1 : 1) * -turn * 0.7))));
    this.lamp.material.color.set('#59e2ff').multiplyScalar(lamp);
  }
}
