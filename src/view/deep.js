// Animals and kit for the underwater level.
import * as THREE from 'three';
import { ball, both, limb, sculpt } from './sculpt.js';
import { DARK, Kit, PenguinView, STEEL, assemble, box, cyl, hardMaterial, orb, ring, skinMaterial, tube } from './arctic.js';
import { compact, glow, metal } from './materials.js';
import { bevelBox } from './wear.js';

const { damp, clamp } = THREE.MathUtils;
const H = Math.PI / 2;
const memo = {};
const once = (k, f) => (memo[k] ??= f());

// ── Eel ───────────────────────────────────────────────────────────────────
const SEGS = 10, GAP = 0.44, FRONT = 0.7;
const segZ = (i) => FRONT - i * GAP;
const EEL_BONES = [
  { name: 's0', pos: [0, 0, FRONT] },
  { name: 'head', parent: 's0', pos: [0, 0, 1.1] },
  { name: 'jaw', parent: 'head', pos: [0, -0.1, 1.24] },
  ...Array.from({ length: SEGS }, (_, i) => ({ name: `s${i + 1}`, parent: `s${i}`, pos: [0, 0, segZ(i + 1)] })),
];
const BACK = '#1b2433', BELLY = '#e07a24', GUM = '#8c2029';
const girth = (i) => 0.3 - 0.022 * i + (i < 3 ? 0.012 * i : 0) - (i > 7 ? (i - 7) * 0.018 : 0);

function eelGeometry(boss) {
  const shapes = [
    ball('head', [0, 0.02, 1.36], [0.31, 0.22, 0.44], { color: BACK }),
    ball('head', [0, 0.03, 1.72], [0.23, 0.12, 0.22], { color: BACK }),
    ...both(ball('head', [0.17, 0.15, 1.5], [0.09, 0.07, 0.12], { color: BACK, k: 0.06 })),
    ...both(ball('head', [0.26, -0.02, 1.12], [0.1, 0.16, 0.2], { color: BACK })),
    ball('head', [0, -0.1, 1.66], [0.22, 0.09, 0.34], { sub: true, color: GUM, k: 0.03 }),
    limb('jaw', [0, -0.17, 1.2], [0, -0.23, 1.76], 0.19, 0.11, { color: BELLY, squash: [1.25, 0.55, 1], k: 0.06 }),
    ball('jaw', [0, -0.155, 1.6], [0.15, 0.04, 0.24], { color: GUM, k: 0.02 }),
    limb('s0', [0, 0, 1.15], [0, 0, FRONT], 0.29, 0.3, { color: BACK }),
    ...both(limb('s0', [0.2, -0.06, 0.95], [0.62, -0.02, 0.62], 0.16, 0.06, { color: BACK, squash: [1, 0.2, 1], k: 0.06 })),
  ];
  for (let i = 0; i < SEGS; i++) {
    shapes.push(limb(`s${i + 1}`, [0, 0, segZ(i)], [0, 0, segZ(i + 1)], girth(i), girth(i + 1), { color: BACK, squash: [0.9, 1, 1] }));
    // One long fin runs along the belly; the boss has a crest as well.
    const fin = (j) => 0.17 * Math.min(1, (SEGS - j) * 0.3 + 0.12);
    shapes.push(limb(`s${i + 1}`, [0, -girth(i) - fin(i) * 0.6, segZ(i)], [0, -girth(i + 1) - fin(i + 1) * 0.6, segZ(i + 1)], fin(i), fin(i + 1), { color: '#c2501a', squash: [0.16, 1, 1], k: 0.06 }));
    if (boss || i > 5) shapes.push(limb(`s${i + 1}`, [0, girth(i) + fin(i) * 0.5, segZ(i)], [0, girth(i + 1) + fin(i + 1) * (boss ? 1 : 0.6), segZ(i + 1) - 0.05], fin(i) * 0.9, fin(i + 1) * 0.8, { color: '#c2501a', squash: [0.16, 1, 1], k: 0.06 }));
  }
  const belly = new THREE.Color(BELLY);
  const skin = sculpt(shapes, EEL_BONES, {
    cell: 0.036, blend: 0.14, soft: 0.16,
    paint: (p, out) => {
      if (out.color.r > out.color.g * 1.8) return;
      out.color.lerp(belly, THREE.MathUtils.smoothstep(-p.y, 0.06, 0.2) * 0.9);
    },
  });
  const k = new Kit(EEL_BONES);
  const IV = { c: '#f0e4c6', r: 0.32 };
  const teeth = (bone, w, y, z0, z1, n, len, up) => {
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * Math.PI;
      const g = new THREE.ConeGeometry(0.016, len * (0.75 + 0.5 * (i % 2)), 5).rotateX(up ? 0 : Math.PI);
      k.add(bone, g, IV, [Math.sin(a) * w, y, z0 + (z1 - z0) * Math.cos(a)]);
    }
  };
  teeth('head', 0.18, -0.07, 1.42, 1.87, 15, 0.13, false);
  teeth('jaw', 0.14, -0.14, 1.4, 1.8, 13, 0.11, true);
  k.pair('head', orb(0.052, 12), { c: '#ffd21a', e: 1 }, [0.215, 0.17, 1.56], [0, 0, 0], [0.8, 1, 1.2]);
  k.pair('head', box(0.02, 0.075, 0.022), { c: '#08090c', r: 0.3 }, [0.256, 0.17, 1.565]);
  // Electrodes down the back, like the armour the sea's other hunters wear.
  for (let i = 1; i < (boss ? 8 : 5); i++) {
    const y = girth(i) * 0.95, z = segZ(i) + GAP / 2, b = `s${i}`;
    if (boss) {
      k.add(b, new THREE.TorusGeometry(girth(i) + 0.03, 0.035, 6, 22), STEEL, [0, 0, z], [0, 0, 0], [0.92, 1, 2]);
      k.pair(b, cyl(0.025, 0.05, 0.24, 8), STEEL, [0.15, y + 0.06, z], [0, 0, -0.5]);
      k.pair(b, orb(0.07, 10), { c: '#2aa8ff', e: -1 }, [0.215, y + 0.18, z]);
      for (const q of [0.02, 0.08]) k.pair(b, ring(0.05, 0.013, 12, 5), STEEL, [0.15 + q * 0.5, y + 0.02 + q, z], [H, 0, 0]);
    } else {
      k.add(b, cyl(0.07, 0.1, 0.06, 8), STEEL, [0, y, z]);
      k.add(b, orb(0.055, 10), { c: '#2aa8ff', e: -1 }, [0, y + 0.06, z]);
    }
  }
  return { body: skin, hard: k.build() };
}

/** Wet skin whose nerves light up: two lines along each flank, spots between them, and arcs when he's charged. */
function eelSkin(boss) {
  const volt = { value: 0 };
  const wet = skinMaterial(`eel${boss}`, { rim: boss ? '#b08cff' : '#7fe0ff', rimPower: 0.7, roughness: 0.22 }, {
    common: `uniform float uVolt, uClock;
      float lines(vec3 p) {
        float w = 0.025 * sin(p.z * 5.0), on = step(0.1, abs(p.x));
        float l = smoothstep(0.02, 0.006, abs(p.y - 0.075 - w)) + smoothstep(0.016, 0.005, abs(p.y + 0.05 + w));
        vec2 c = vec2(fract(p.z * 4.2) - 0.5, (p.y - 0.012) * 4.2);
        return (l + smoothstep(0.17, 0.09, length(c))) * on;
      }`,
    color: boss ? 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.75, 0.6, 1.9) + vec3(0.02, 0.0, 0.05), 0.75);' : '',
  });
  const base = wet.material.onBeforeCompile;
  wet.material.onBeforeCompile = (s) => {
    base(s);
    s.uniforms.uVolt = volt;
    s.uniforms.uClock = wet.clock;
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float run = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(vRest.z * 4.0 + uClock * (5.0 + uVolt * 16.0)), 3.0);
      float arc = smoothstep(0.06, 0.0, abs(n3(vec3(vRest.xy * 6.0, vRest.z * 4.0 + floor(uClock * 22.0) * 3.7)) - 0.5));
      outgoingLight += vec3(0.15, 0.75, 1.0) * lines(vRest) * run * (0.9 + uVolt * 3.5) + vec3(0.55, 0.85, 1.0) * arc * uVolt * 1.8;
      #include <opaque_fragment>`);
  };
  wet.clock = { value: 0 };
  wet.volt = volt;
  return wet;
}

export class EelView {
  constructor(e = {}) {
    const boss = (this.boss = e.type === 'storm');
    const skin = eelSkin(boss);
    assemble(this, EEL_BONES, once(`eel${boss}`, () => eelGeometry(boss)), skin, { hot: 2.5, core: 2 }, e.def?.scale ?? 1);
    this.skin = skin;
    this.ph = Math.random() * 6;
    this.volt = this.open = this.coil = 0;
  }
  update(e, dt, t) {
    const b = this.rig.bones, st = e.state;
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(-(e.pitch ?? 0), e.yaw, 0);
    const wait = e.def.charge ?? 1.2;
    const charged = st === 'charge' ? Math.min(1, (e.t ?? 0) / wait) : st === 'zap' || st === 'storm' ? 1.4 : st === 'coil' ? Math.min(1.2, e.t) : st === 'ram' ? 0.5 : 0;
    this.volt = damp(this.volt, charged, 12, dt);
    this.open = damp(this.open, st === 'charge' || st === 'zap' ? 0.8 : st === 'ram' || st === 'windup' ? 1 : 0.22, 9, dt);
    this.coil = damp(this.coil, st === 'coil' || st === 'storm' ? 1 : 0, 4, dt);
    this.ph += dt * (2.2 + (e.speed ?? 0) * 0.55);
    const still = st === 'charge' || st === 'zap';
    for (let i = 0; i <= SEGS; i++) {
      // A wave runs down him, growing towards the tail; when he gathers a storm he curls into a ring.
      const wave = Math.sin(this.ph - i * 0.72) * (0.1 + i * 0.026) * (still ? 0.6 : 1);
      b[`s${i}`].rotation.y = wave * (1 - this.coil) + this.coil * (i ? 0.56 : 0);
      b[`s${i}`].rotation.x = Math.sin(this.ph * 0.6 - i * 0.5) * 0.04 + (still && i < 4 ? -0.05 : 0);
    }
    b.head.rotation.y = -Math.sin(this.ph) * 0.16 * (1 - this.coil);
    b.head.rotation.x = -this.open * 0.16 + (still ? Math.sin(t * 45) * 0.02 : 0);
    b.jaw.rotation.x = this.open * 0.55 - 0.08;
    this.skin.volt.value = this.volt;
    this.skin.clock.value = t;
    this.lamps.uHot.value = 2 + this.volt * 2;
    this.lamps.uCore.value = 1.4 + this.volt * 5 + Math.sin(t * 7 + this.ph) * 0.3;
  }
  mouth(out) {
    return this.rig.bones.head.localToWorld(out.set(0, -0.05, 0.75));
  }
}

/** The toboggan penguin again, belly down and flying through the water. */
export class DiverView extends PenguinView {
  update(e, dt, t) {
    const dart = e.state === 'dart';
    this.twist = dart ? (this.twist ?? 0) + dt * 11 : 0;
    super.update({ ...e, state: 'slide', pitch: -(e.pitch ?? 0), roll: this.twist, speed: e.speed * 0.6 }, dt, t);
    // Wings row: both together, swept right back for the dash.
    const row = Math.sin(this.ph * 1.6) * (dart ? 0.1 : 0.5);
    for (const [s, x] of [['L', 1], ['R', -1]]) this.rig.bones[`wing${s}`].rotation.set(0.1, 0, x * (dart ? 0.2 : 0.75 + row));
    this.lamps.uHot.value = e.state === 'windup' ? 6 + Math.sin(t * 40) * 2 : dart ? 5 : 2.5;
  }
}

// ── Mini sub ──────────────────────────────────────────────────────────────
/**
 * A one-bear tow: he holds the two handles and it pulls him along. Nose along +Z, origin between the handles.
 * userData: grips {R, L}, muzzle, screw (turn it about Z), uniforms for its lamps.
 */
export function createSub() {
  const YELLOW = { c: '#ffae00', m: 0.1, r: 0.28 }, RUBBER = { c: '#14181f', r: 0.6 }, LAMP = { c: '#ffe9b0', e: 1 }, TEAL = { c: '#22c8ff', e: -1 }, RED = { c: '#ff2a12', e: -1 };
  const ORANGE = { c: '#ff5a1c', m: 0.1, r: 0.3 }, WHITE = { c: '#f3f1e8', m: 0.05, r: 0.3 }, BRASS = { c: '#e0a24a', m: 0.8, r: 0.28 };
  const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n).rotateX(H);
  const PX = 0.66; // how far out the thrusters sit
  const body = once('sub', () => {
    const k = new Kit();
    // Yellow hull with a white belly band and an orange tail, open at the front for the cockpit.
    k.add(0, lathe([[0, -0.52], [0.13, -0.5], [0.22, -0.36]]), ORANGE, [0, 0, 0.55]);
    k.add(0, lathe([[0.22, -0.36], [0.33, -0.08], [0.375, 0.22], [0.375, 0.5]]), YELLOW, [0, 0, 0.55]);
    k.add(0, lathe([[0.378, 0.36], [0.378, 0.44]]), WHITE, [0, 0, 0.55]);
    k.add(0, ring(0.365, 0.035, 34, 8), BRASS, [0, 0, 1.06]);
    for (let i = 0; i < 12; i++) k.add(0, orb(0.018, 6), STEEL, [Math.sin((i * Math.PI) / 6) * 0.372, Math.cos((i * Math.PI) / 6) * 0.372, 1.085]);
    k.add(0, ring(0.335, 0.02, 30, 6), STEEL, [0, 0, 0.44]);
    // Inside the cockpit: a glowing dashboard, dials and a little wheel.
    k.add(0, cyl(0.34, 0.34, 0.02, 26), RUBBER, [0, 0, 1.03], [H, 0, 0]);
    k.add(0, box(0.42, 0.15, 0.05), DARK, [0, -0.12, 1.1], [-0.5, 0, 0]);
    for (const [x, fin] of [[-0.13, TEAL], [0, RED], [0.13, TEAL]]) k.add(0, cyl(0.045, 0.045, 0.02, 14), fin, [x, -0.1, 1.135], [H - 0.5, 0, 0]);
    k.add(0, ring(0.085, 0.014, 18, 6), BRASS, [0, 0.06, 1.16]);
    // Tower, hatch, rail and periscope.
    k.add(0, cyl(0.14, 0.2, 0.26, 20), YELLOW, [0, 0.44, 0.62], [0, 0, 0], [1, 1, 1.45]);
    k.add(0, cyl(0.15, 0.15, 0.035, 20), ORANGE, [0, 0.58, 0.62], [0, 0, 0], [1, 1, 1.4]);
    k.add(0, ring(0.07, 0.014, 16, 6), BRASS, [0, 0.61, 0.64], [H, 0, 0]);
    k.add(0, tube([[0, 0.55, 0.48], [0, 0.88, 0.48], [0, 0.94, 0.53], [0, 0.94, 0.65]], [0.028, 0.028], { n: 8, seg: 12 }), BRASS);
    k.add(0, cyl(0.04, 0.04, 0.02, 12), TEAL, [0, 0.94, 0.66], [H, 0, 0]);
    for (const x of [-1, 1]) {
      // Portholes, lit from inside.
      for (const z of [0.6, 0.83]) {
        k.add(0, cyl(0.07, 0.07, 0.03, 18), TEAL, [0.365 * x, 0.08, z], [0, 0, H]);
        k.add(0, ring(0.076, 0.02, 20, 6), BRASS, [0.375 * x, 0.08, z], [0, H, 0]);
      }
      // A wing out to each thruster: a fat duct with a glowing ring that faces the camera.
      k.add(0, box(0.46, 0.05, 0.3), ORANGE, [0.46 * x, 0.02, 0.42], [0, 0, 0.06 * x]);
      k.add(0, lathe([[0.17, -0.2], [0.215, -0.16], [0.235, 0.02], [0.215, 0.18], [0.175, 0.22], [0.16, 0.16], [0.165, -0.14], [0.17, -0.2]], 26), YELLOW, [PX * x, 0.04, 0.4]);
      k.add(0, ring(0.195, 0.022, 28, 8), { c: '#22c8ff', e: 1 }, [PX * x, 0.04, 0.2]);
      k.add(0, ring(0.2, 0.02, 28, 6), STEEL, [PX * x, 0.04, 0.6]);
      // Headlamps on stalks under the nose.
      k.add(0, cyl(0.1, 0.07, 0.17, 16), STEEL, [0.24 * x, -0.3, 1.08], [H, 0, 0]);
      k.add(0, orb(0.085, 14), LAMP, [0.24 * x, -0.3, 1.16], [0, 0, 0], [1, 1, 0.45]);
      k.add(0, cyl(0.035, 0.045, 0.34, 10), STEEL, [0.08 * x, -0.36, 1.05], [H, 0, 0]);
      k.add(0, ring(0.036, 0.01, 12, 5), TEAL, [0.08 * x, -0.36, 1.22]);
      // The tow bar he hangs from, with rubber grips.
      k.add(0, tube([[0.16 * x, -0.14, 0.32], [0.2 * x, -0.24, 0.05], [0.22 * x, -0.27, -0.14]], [0.028, 0.028, 0.028], { n: 8, seg: 12 }), STEEL);
      k.add(0, cyl(0.046, 0.046, 0.2, 12), RUBBER, [0.32 * x, -0.27, -0.15], [0, 0, H]);
      k.add(0, box(0.06, 0.03, 0.03), RED, [0.19 * x, -0.24, -0.16]);
    }
    k.add(0, cyl(0.026, 0.026, 0.8, 10), STEEL, [0, -0.27, -0.15], [0, 0, H]);
    // Tail fins: one up, two raked out.
    k.add(0, box(0.035, 0.34, 0.24), ORANGE, [0, 0.3, 0.12], [-0.45, 0, 0]);
    for (const x of [-1, 1]) k.add(0, box(0.3, 0.035, 0.2), ORANGE, [0.24 * x, 0.06, 0.1], [0, 0.4 * x, 0.35 * x]);
    return k.build();
  });
  const blades = once('screw', () => {
    const k = new Kit();
    k.add(0, orb(0.045, 12), BRASS);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      k.add(0, box(0.07, 0.14, 0.012), BRASS, [Math.sin(a) * 0.09, Math.cos(a) * 0.09, 0], [0, 0.6, -a]);
    }
    return k.build();
  });
  const { material, uniforms } = hardMaterial({ hot: 3, core: 1.6, frost: 0 });
  const g = new THREE.Group();
  const add = (geo, parent = g) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  add(body);
  const screws = [-1, 1].map((x) => {
    const o = new THREE.Object3D();
    o.position.set(PX * x, 0.04, 0.36);
    add(blades, o);
    g.add(o);
    return o;
  });
  // The glass nose.
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.36, 28, 14, 0, Math.PI * 2, 0, H).rotateX(H), new THREE.MeshStandardMaterial({ color: '#9fe6ff', roughness: 0.04, metalness: 0.3, emissive: '#1b8fc0', emissiveIntensity: 0.35, transparent: true, opacity: 0.38, depthWrite: false }));
  glass.position.z = 1.06;
  glass.scale.z = 1.05;
  glass.renderOrder = 41;
  g.add(glass);
  // Two soft cones of light through the murk.
  const cone = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'varying float vK; varying vec3 vN, vV; void main() { vK = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vK; varying vec3 vN, vV; void main() { gl_FragColor = vec4(vec3(1.0, 0.9, 0.62) * 0.2 * pow(abs(dot(vN, vV)), 1.5) * pow(clamp(vK, 0.0, 1.0), 2.2), 1.0); }',
  });
  for (const x of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 1.5, 9, 20, 1, true).translate(0, -4.5, 0).rotateX(-H), cone);
    c.position.set(0.24 * x, -0.3, 1.18);
    c.rotation.set(0.06, 0.05 * x, 0);
    c.renderOrder = 42;
    g.add(c);
  }
  g.userData = { keep: true, screws, uniforms, muzzle: new THREE.Vector3(0, -0.36, 1.3), grips: { R: new THREE.Vector3(-0.32, -0.27, -0.2), L: new THREE.Vector3(0.32, -0.27, -0.2) } };
  return g;
}

// ── Diving gear ───────────────────────────────────────────────────────────
/** Mask, air tanks and flippers. Each piece is placed by the bear. */
export function createDiveGear() {
  const rubber = new THREE.MeshPhysicalMaterial({ color: '#14181f', roughness: 0.4, clearcoat: 0.6, side: THREE.DoubleSide });
  const orange = new THREE.MeshPhysicalMaterial({ color: '#ff5a12', roughness: 0.4, clearcoat: 0.5, side: THREE.DoubleSide });
  const yellow = new THREE.MeshPhysicalMaterial({ color: '#ffb300', roughness: 0.3, clearcoat: 0.9 });
  const steel = metal('#9aa6b5', 0.3);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#7fe8ff', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.28, emissive: '#1aa0c8', emissiveIntensity: 0.25, depthWrite: false });
  const mesh = (g, geo, mat, p = [0, 0, 0], r = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p);
    m.rotation.set(...r);
    m.castShadow = mat !== glass;
    g.add(m);
    return m;
  };

  const mask = new THREE.Group();
  const outline = (k) => {
    const pts = [[0, 0.125], [0.2, 0.14], [0.31, 0.06], [0.3, -0.07], [0.17, -0.125], [0.07, -0.03], [0, -0.005]];
    const all = [...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
    return new THREE.CatmullRomCurve3(all.map(([x, y]) => new THREE.Vector3(x * k, (y - 0.02) * k + 0.02, 0)), true, 'catmullrom', 0.4).getPoints(60).map((v) => new THREE.Vector2(v.x, v.y));
  };
  const wrap = (geo) => {
    const a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) + 0.45 - a.getX(i) ** 2 * 1.5);
    geo.computeVertexNormals();
    return geo;
  };
  const frame = new THREE.Shape(outline(1.16));
  frame.holes.push(new THREE.Path(outline(0.97)));
  mesh(mask, wrap(new THREE.ExtrudeGeometry(frame, { depth: 0.09, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 2 })), orange);
  const pane = mesh(mask, wrap(new THREE.ShapeGeometry(new THREE.Shape(outline(1)), 4).translate(0, 0, 0.06)), glass);
  const strap = new THREE.Shape();
  strap.absellipse(0, 0, 0.415, 0.445, Math.PI * -1.2, Math.PI * 0.2, false);
  strap.absellipse(0, 0, 0.395, 0.425, Math.PI * 0.2, Math.PI * -1.2, true);
  mesh(mask, new THREE.ExtrudeGeometry(strap, { depth: 0.07, bevelEnabled: false, curveSegments: 36 }).rotateX(H).translate(0, 0.05, 0), rubber);
  pane.userData.keep = true;
  compact(mask);
  mask.userData.keep = true;
  mask.userData.glass = glass;

  const tanks = new THREE.Group();
  for (const x of [-0.17, 0.17]) {
    mesh(tanks, new THREE.CapsuleGeometry(0.15, 0.62, 6, 18), yellow, [x, 0, 0]);
    for (const y of [-0.2, 0.2]) mesh(tanks, new THREE.CylinderGeometry(0.158, 0.158, 0.06, 20), rubber, [x, y, 0]);
    mesh(tanks, new THREE.CylinderGeometry(0.045, 0.06, 0.12, 10), steel, [x, 0.5, 0]);
  }
  mesh(tanks, new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), steel, [0, 0.55, 0], [0, 0, H]);
  mesh(tanks, new THREE.SphereGeometry(0.065, 12, 8), steel, [0, 0.56, 0]);
  mesh(tanks, bevelBox(0.4, 0.5, 0.06), rubber, [0, 0, 0.14]);
  mesh(tanks, tube([[0, 0.56, 0], [0.3, 0.72, 0.1], [0.52, 0.62, 0.5], [0.4, 0.3, 0.95], [0.22, 0.1, 1.06]], [0.032, 0.032], { n: 7, seg: 22 }), rubber);
  mesh(tanks, new THREE.CylinderGeometry(0.07, 0.07, 0.05, 14), steel, [0.22, 0.08, 1.07], [H, 0, 0]);
  compact(tanks);
  tanks.userData.keep = true;

  const blade = new THREE.Shape([[-0.13, 0], [-0.17, 0.2], [-0.3, 0.85], [-0.2, 0.98], [0, 0.9], [0.2, 0.98], [0.3, 0.85], [0.17, 0.2], [0.13, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  const fins = [1, -1].map(() => {
    const g = new THREE.Group();
    mesh(g, new THREE.ExtrudeGeometry(blade, { depth: 0.03, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }).rotateX(H), orange, [0, 0.02, 0.3]);
    for (const x of [-0.14, 0, 0.14]) mesh(g, bevelBox(0.035, 0.05, 0.75), rubber, [x * 1.2, 0.02, 0.72], [0, x * 0.9, 0]);
    mesh(g, new THREE.SphereGeometry(1, 16, 10).scale(0.22, 0.15, 0.33), rubber, [0, 0.04, 0.12]);
    compact(g);
    g.userData.keep = true;
    return g;
  });
  return { mask, tanks, fins };
}
