import * as THREE from 'three';
import { compact, glow, metal, shared } from './materials.js';

const H = Math.PI / 2;
export const SHOCK = '#ffe04a';
const LIGHTS = 12;

/** The shock belt: a heavy band with a big red button on the buckle, and lights that fill up as it recharges. */
export function createBelt() {
  const g = new THREE.Group(), body = new THREE.Group();
  const black = metal('#17181e', 0.5), steel = metal('#8f98a8', 0.3);
  const yellow = new THREE.MeshPhysicalMaterial({ color: '#f5b800', roughness: 0.35, clearcoat: 0.8 });
  const add = (to, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0) => {
    const m = new THREE.Mesh(geo.index ? geo.toNonIndexed() : geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0, 'YXZ');
    m.castShadow = true;
    to.add(m);
    return m;
  };
  const A = 0.65, B = 0.65; // half width and half depth, outside the fur
  const band = (out, h, y) => {
    const s = new THREE.Shape();
    s.absellipse(0, 0, A + out, B + out, 0, Math.PI * 2);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, A - 0.04, B - 0.04, 0, Math.PI * 2);
    s.holes.push(hole);
    return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 40 }).rotateX(H).translate(0, y + h / 2, 0);
  };
  add(body, band(0, 0.2, 0), black);
  for (const y of [0.105, -0.105]) add(body, band(0.018, 0.035, y), yellow);
  // Buckle and the collar the button sits in.
  add(body, new THREE.BoxGeometry(0.46, 0.34, 0.1), yellow, 0, 0, B + 0.02);
  add(body, new THREE.BoxGeometry(0.38, 0.27, 0.12), black, 0, 0, B + 0.025);
  add(body, new THREE.CylinderGeometry(0.125, 0.14, 0.08, 28), steel, 0, 0, B + 0.1, H);
  compact(body);
  g.add(body);
  const button = new THREE.Group();
  const red = new THREE.MeshPhysicalMaterial({ color: '#ff1a10', roughness: 0.2, clearcoat: 1, emissive: '#ff1200', emissiveIntensity: 0.7 });
  add(button, new THREE.CylinderGeometry(0.095, 0.1, 0.1, 28), red, 0, 0, 0, H);
  const cap = add(button, new THREE.SphereGeometry(0.095, 24, 10, 0, Math.PI * 2, 0, H), red, 0, 0, 0.05, H);
  cap.scale.y = 0.35;
  button.position.z = B + 0.16;
  g.add(button);
  // Cells all the way round, so the charge shows from behind.
  const on = glow(SHOCK, 2), off = new THREE.MeshStandardMaterial({ color: '#3a3420', roughness: 0.6 });
  const cells = Array.from({ length: LIGHTS }, (_, i) => {
    const a = ((i + 0.5) / LIGHTS) * 1.72 * Math.PI - 0.36 * Math.PI - H; // leaves the front to the buckle
    const x = Math.cos(a), z = Math.sin(a);
    return add(g, new THREE.BoxGeometry(0.13, 0.085, 0.035), on, x * (A + 0.012), 0, z * (B + 0.012), 0, Math.atan2(x / A, z / B));
  });
  // Light both sides evenly, finishing at the back.
  const order = cells.map((c) => c.position.z).map((z, i) => [z, i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
  /** @param charge 0 to 1  @param press 0 to 1, how far the button is down */
  g.userData.show = (charge, press = 0) => {
    order.forEach((c, i) => (cells[c].material = charge >= (i + 1) / LIGHTS - 1e-3 ? on : off));
    button.position.z = B + 0.16 - press * 0.065;
    red.emissiveIntensity = charge >= 1 ? 1 + Math.sin(shared.uTime.value * 5) * 0.5 : 0.15 + press * 3;
  };
  g.userData.button = button;
  g.userData.keep = true;
  return g;
}

/** The wave: a crackling dome of electricity that runs out from him, with a bright front along the ground. */
export class ShockWave {
  /** `shape` 'ring' is the Storm Eel's: a wall of it at one depth, with open water above and below. */
  constructor(scene, shape = 'dome') {
    this.ring = shape === 'ring';
    const common = `varying vec3 vP; varying float vRim; uniform float uTime, uFade, uRing;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...shared, uFade: { value: 1 }, uRing: { value: this.ring ? 1 : 0 } },
      vertexShader: `varying vec3 vP; varying float vRim;
        void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vRim = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${common}
        void main() {
          float a = atan(vP.z, vP.x) * 5.0, y = vP.y * mix(7.0, 60.0, uRing), t = floor(uTime * 24.0);
          // Lightning is where two drifting noises cross.
          float w = n(vec2(a, y + t * 0.7)) + 0.5 * n(vec2(a * 2.3 + t, y * 2.3)) - 0.75;
          float bolt = smoothstep(0.07, 0.0, abs(w));
          float foot = pow(clamp(1.0 - vP.y * 1.6, 0.0, 1.0), 4.0) * (1.0 - uRing);
          float rim = pow(clamp(vRim, 0.0, 1.0), 3.0);
          vec3 yellow = vec3(1.0, 0.76, 0.12), blue = vec3(0.25, 0.62, 1.0);
          vec3 c = blue * (rim * 0.5 + 0.06) + mix(blue, vec3(1.0), 0.6) * bolt * (0.5 + foot + uRing * 0.9) + yellow * foot * 1.5;
          float cover = clamp(rim * 0.35 + bolt * 0.5 + foot * 0.75, 0.0, 0.9);
          gl_FragColor = vec4(c * uFade, cover * uFade);
        }`,
    });
    this.mesh = new THREE.Mesh(this.ring ? new THREE.TorusGeometry(1, 0.055, 10, 90).rotateX(H) : new THREE.SphereGeometry(1, 72, 20, 0, Math.PI * 2, 0, H * 1.06), this.mat);
    this.mesh.renderOrder = 58;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  update(at, r, reach) {
    this.mesh.visible = r > 0;
    if (!this.mesh.visible) return;
    this.mesh.position.copy(at);
    this.mesh.scale.set(r, this.ring ? 18 : Math.min(r, 2.4 + r * 0.22), r);
    this.mat.uniforms.uFade.value = Math.min(1, (1 - r / reach) * 2.2 + 0.12);
  }
}

let starGeo;
/** Stars going round a dizzy head. */
export class Stars {
  constructor(scene) {
    this.scene = scene;
    if (!starGeo) {
      const s = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin(i * Math.PI / 5), Math.cos(i * Math.PI / 5)).multiplyScalar(i % 2 ? 0.075 : 0.18)));
      starGeo = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).center();
    }
    this.mat = glow('#ffae00', 1.7);
    this.live = new Map();
    this.free = [];
  }
  make() {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) g.add(new THREE.Mesh(starGeo, this.mat));
    return g;
  }
  clear() {
    for (const g of this.live.values()) this.scene.remove(g);
    this.free.push(...this.live.values());
    this.live.clear();
  }
  update(dizzy, t) {
    for (const [id, g] of this.live)
      if (!dizzy.some((e) => e.id === id)) {
        this.scene.remove(g);
        this.live.delete(id);
        this.free.push(g);
      }
    for (const e of dizzy) {
      let g = this.live.get(e.id);
      if (!g) {
        this.live.set(e.id, (g = this.free.pop() ?? this.make()));
        this.scene.add(g);
      }
      const r = Math.min(1.7, 0.45 + e.r * 0.45);
      g.position.set(e.x + Math.sin(e.yaw) * e.r * 0.8, e.y + e.def.center * 1.5 + 0.6 + e.r * 0.3, e.z + Math.cos(e.yaw) * e.r * 0.8);
      g.scale.setScalar(Math.min(1, e.shock * 2.5)); // they shrink away as he comes round
      g.children.forEach((s, i) => {
        const a = t * 3.6 + (i * Math.PI * 2) / 5;
        s.position.set(Math.cos(a) * r, Math.sin(t * 5 + i) * 0.08, Math.sin(a) * r * 0.8);
        s.scale.setScalar(0.8 + r * 0.45);
        s.rotation.set(0, Math.sin(t * 2 + i) * 0.6, t * 2 + i);
      });
    }
  }
}
