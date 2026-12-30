// What boards, sliding animals and heavy blows leave in the ground: grooves and dents. Feet are in footprints.js.
import * as THREE from 'three';
import { FLOE_TOP, landHeight } from '../sim/world.js';
import { FOOT, Footprints, PRESSED, lookOf, pressedMaterial, pressedUniforms, soft } from './footprints.js';

const heightOn = (level, s, x, z) => (s.kind === 'floe' ? FLOE_TOP : landHeight(level, x, z));

/** How many pieces of groove there can be at once, how long each is at least (m), and how long they last (s). */
export const GROOVES = 1000, GROOVE_STEP = 0.7, GROOVE_LIFE = 45;
/** Grooves cut by whatever slides over the ground: laid in short pieces, each joined to the last one its maker cut. */
export class Grooves {
  constructor() {
    this.clock = this.next = 0;
    this.last = new Map();
    const geo = (this.geo = new THREE.BufferGeometry()), N = GROOVES * 4;
    const at = (name, n) => geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(N * n), n));
    at('position', 3);
    at('aAcross', 3);
    at('aCut', 3); // which side of the middle, when, how deep
    geo.attributes.aCut.array.fill(-1e6);
    const idx = [];
    for (let i = 0; i < N; i += 4) idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    geo.setIndex(idx);
    this.uniforms = pressedUniforms();
    this.mesh = new THREE.Mesh(geo, pressedMaterial({
      uniforms: this.uniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aAcross, aCut; varying vec3 vCut, vW; varying float vSun, vDist; uniform vec3 uSun;
        void main() {
          vCut = aCut; vW = position; vSun = dot(aAcross, uSun);
          vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCut, vW; varying float vSun, vDist;
        ${PRESSED}
        /** Across it: flat-bottomed, with steep sides and the snow it pushed out heaped along both edges. */
        float cut(float u) { float a = abs(u); return -(1.0 - smoothstep(0.42, 0.62, a)) + 0.45 * exp(-pow((a - 0.74) / 0.11, 2.0)); }
        void main() {
          float left = clamp((${GROOVE_LIFE.toFixed(1)} - uClock + vCut.y) / 15.0, 0.0, 1.0);
          if (left <= 0.0) discard;
          // The edges crumble.
          float u = vCut.x + (noise(vW.xz * 5.0) - 0.5) * 0.16 + (noise(vW.xz * 17.0) - 0.5) * 0.09;
          float e = 0.03, h = cut(u), slope = (cut(u + e) - h) / e;
          float grain = 0.75 + 0.5 * noise(vW.xz * 11.0);
          gl_FragColor = pressed(max(-h, 0.0) * 0.8 * grain, -slope * vSun * 0.32, left * vCut.z * (1.0 - smoothstep(0.86, 1.0, abs(vCut.x))), vDist);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  clear() {
    this.last.clear();
    const cut = this.geo.attributes.aCut;
    cut.array.fill(-1e6);
    cut.needsUpdate = true;
  }
  /** `who` is sliding at (x, z), `half` wide to each side. `depth` 0.5 is a light touch, 1 a deep cut. */
  cut(level, who, x, z, half, depth = 1) {
    const s = soft(level, x, z), was = this.last.get(who);
    if (!s) return this.lift(who);
    const dx = was ? x - was.x : 0, dz = was ? z - was.z : 0, d = Math.hypot(dx, dz);
    if (was && !(d >= GROOVE_STEP)) return;
    // Just set down, or put somewhere else altogether: nothing to join on to.
    if (!was || d > 6) return void this.last.set(who, { x, z });
    const sx = -dz / d, sz = dx / d;
    const edge = (side) => {
      const ex = x + sx * half * side, ez = z + sz * half * side;
      return [ex, heightOn(level, s, ex, ez) + 0.035, ez];
    };
    const now = { x, z, a: edge(-1), b: edge(1), sx, sz, depth };
    if (was.a) {
      const { position, aAcross, aCut } = this.geo.attributes, i = this.next * 4;
      this.next = (this.next + 1) % GROOVES;
      [[was, was.a, -1], [was, was.b, 1], [now, now.a, -1], [now, now.b, 1]].forEach(([o, p, side], n) => {
        position.setXYZ(i + n, ...p);
        aAcross.setXYZ(i + n, o.sx, 0, o.sz);
        aCut.setXYZ(i + n, side, this.clock, o.depth);
      });
      position.needsUpdate = aAcross.needsUpdate = aCut.needsUpdate = true;
    }
    this.last.set(who, now);
  }
  /** `who` has left the ground. */
  lift(who) {
    this.last.delete(who);
  }
  update(dt, ...look) {
    this.clock += dt;
    lookOf(this.uniforms, this.clock, ...look);
  }
}

/** How many dents at once, how finely each is draped over the ground, and how long they last (s). */
export const DENTS = 16, DRAPE = 16, DENT_LIFE = 60;
/** Dents where something heavy hit: a bowl with a thrown-up rim and streaks flung out round it. */
export class Dents {
  constructor() {
    this.clock = this.next = 0;
    this.list = [];
    const side = DRAPE + 1, N = DENTS * side * side, geo = (this.geo = new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    geo.setAttribute('aDent', new THREE.BufferAttribute(new Float32Array(N * 3).fill(-1e6), 3)); // when, which, scorched
    const idx = [];
    for (let k = 0; k < DENTS; k++)
      for (let i = 0; i < DRAPE; i++)
        for (let j = 0; j < DRAPE; j++) {
          const a = k * side * side + i * side + j;
          idx.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
        }
    geo.setIndex(idx);
    this.uniforms = pressedUniforms();
    this.mesh = new THREE.Mesh(geo, pressedMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec2 aP; attribute vec3 aDent; varying vec2 vP; varying vec3 vDent; varying float vDist;
        void main() { vP = aP; vDent = aDent; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vDent; varying float vDist; uniform vec3 uSun;
        ${PRESSED}
        float bowl(vec2 p) {
          float r = length(p), a = atan(p.y, p.x), s = vDent.y * 50.0;
          // (Round the ring in noise, so there's no seam where the angle wraps.)
          vec2 ring = p / max(r, 0.001);
          float edge = 0.52 + (noise(ring * 1.7 + s) - 0.5) * 0.2 + (noise(ring * 5.0 + s) - 0.5) * 0.08;
          float lump = (noise(p * 9.0 + s) - 0.5) * 0.3;
          float rays = smoothstep(0.5, 0.85, noise(ring * 9.0 + s + 7.0)) * smoothstep(0.55, 0.65, r) * (1.0 - smoothstep(0.65, 1.0, r));
          return -(1.0 - smoothstep(edge * 0.35, edge, r)) * (1.0 + lump) + (0.6 + lump) * exp(-pow((r - edge - 0.07) / 0.075, 2.0)) + rays * 0.22;
        }
        void main() {
          float left = clamp((${DENT_LIFE.toFixed(1)} - uClock + vDent.x) / 20.0, 0.0, 1.0);
          if (left <= 0.0) discard;
          float e = 0.02, h = bowl(vP);
          vec2 g = vec2(bowl(vP + vec2(e, 0.0)) - h, bowl(vP + vec2(0.0, e)) - h) / e;
          float r = length(vP), out1 = 1.0 - smoothstep(0.85, 1.0, r);
          vec4 c = pressed(max(-h, 0.0) * 0.75 + 0.001, dot(-g, uSun.xz) * 0.3, left * out1, vDist);
          // Soot, where it was an explosion.
          float soot = vDent.z * (1.0 - smoothstep(0.1, 0.85, r + (noise(vP * 6.0 + vDent.y * 50.0) - 0.5) * 0.4)) * left;
          gl_FragColor = vec4(mix(c.rgb, vec3(0.03, 0.028, 0.03), soot * 0.85), max(c.a, soot * 0.7));
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  clear() {
    this.list = [];
    this.geo.attributes.aDent.array.fill(-1e6);
    this.geo.attributes.aDent.needsUpdate = true;
  }
  /** One `r` metres across to each side, at (x, z). */
  add(level, x, z, r, scorched = 0) {
    const s = soft(level, x, z);
    if (!s) return false;
    const { position, aP, aDent } = this.geo.attributes, side = DRAPE + 1, k = this.next, seed = Math.random();
    this.next = (k + 1) % DENTS;
    for (let i = 0; i < side; i++)
      for (let j = 0; j < side; j++) {
        const o = k * side * side + i * side + j, u = (j / DRAPE) * 2 - 1, v = (i / DRAPE) * 2 - 1, px = x + u * r, pz = z + v * r;
        position.setXYZ(o, px, heightOn(level, s, px, pz) + 0.04, pz);
        aP.setXY(o, u, v);
        aDent.setXYZ(o, this.clock, seed, scorched);
      }
    position.needsUpdate = aP.needsUpdate = aDent.needsUpdate = true;
    this.list[k] = { x, z, kind: s.kind };
    return true;
  }
  update(level, dt, ...look) {
    this.clock += dt;
    lookOf(this.uniforms, this.clock, ...look);
    // The ice has gone from under it.
    this.list.forEach((d, k) => {
      if (d.gone || soft(level, d.x, d.z)?.kind === d.kind) return;
      d.gone = true;
      const side = (DRAPE + 1) ** 2, a = this.geo.attributes.aDent;
      for (let i = 0; i < side; i++) a.setX(k * side + i, -1e6);
      a.needsUpdate = true;
    });
  }
}

/** How each animal walks: whose `foot`, how big next to the bear's, how far each side of it, and how far between steps. `drag` slides on its belly, that wide. */
const boot = (size) => ({ foot: FOOT.boot, size, gap: 0.32 * size, step: 0.9 * size });
export const WALK = {
  wolf: { foot: FOOT.dog, size: 0.5, gap: 0.2, step: 0.55 },
  alpha: { foot: FOOT.dog, size: 0.7, gap: 0.3, step: 0.75 },
  sabre: { foot: FOOT.dog, size: 1.35, gap: 0.6, step: 1.2 },
  mammoth: { foot: FOOT.round, size: 2.3, gap: 1.3, step: 2 },
  lobster: { foot: FOOT.point, size: 0.6, gap: 2.6, spread: 1, step: 0.35 },
  penguin: { foot: FOOT.web, size: 0.5, gap: 0.17, step: 0.4 },
  walrus: { drag: 0.95 }, king: { drag: 1.6 }, seal: { drag: 0.6 }, hooded: { drag: 0.65 }, bull: { drag: 1.2 },
  /** On skates they leave a cut, and the machine a swept road. */
  winger: { drag: 0.05 }, checker: { drag: 0.07 }, goalie: { drag: 0.22 }, grinder: { drag: 1.25 },
  marmot: { foot: FOOT.dog, size: 0.4, gap: 0.16, step: 0.4, digs: 0.85 }, squirrel: { foot: FOOT.dog, size: 0.28, gap: 0.1, step: 0.35 }, chief: { foot: FOOT.dog, size: 1.1, gap: 0.6, step: 1, digs: 2 },
  green: boot(0.5), robot: boot(1), martian: boot(0.7), zapper: boot(0.8), brute: boot(1.2), tripod: { foot: FOOT.round, size: 1.5, gap: 1.6, step: 1.6 },
};
export const walkOf = (e) => WALK[e.skin] ?? WALK[e.type];

/** Everything the ground remembers. */
export class Tracks {
  constructor(scene) {
    this.paws = new Footprints();
    this.feet = new Footprints(420, 40);
    this.grooves = new Grooves();
    this.dents = new Dents();
    this.walkers = new Map();
    this.all = [this.dents, this.grooves, this.feet, this.paws];
    scene.add(...this.all.map((t) => t.mesh));
  }
  clear() {
    for (const t of this.all) t.clear();
    this.walkers.clear();
  }
  /** An animal's steps, or the furrow it slides along in. */
  walk(level, e) {
    const w = walkOf(e);
    if (!w || e.aquatic || e.def.flies) return;
    // A tunnel shows as a furrow in the snow above it.
    if (w.digs) {
      if (e.hidden) return this.grooves.cut(level, e.id, e.x, e.z, w.digs, 0.55);
      this.grooves.lift(e.id);
    }
    const s = soft(level, e.x, e.z), down = s && Math.abs((e.y ?? s.height) - s.height) < 0.5;
    if (w.drag) return down ? this.grooves.cut(level, e.id, e.x, e.z, w.drag, 0.7) : this.grooves.lift(e.id);
    const at = this.walkers.get(e.id), d = at ? Math.hypot(e.x - at.x, e.z - at.z) : 0;
    if (!at || !down || d > 6) return void this.walkers.set(e.id, { x: e.x, z: e.z, side: at?.side ?? 1 });
    if (d < w.step) return;
    const yaw = e.yaw ?? 0, out = w.gap + (w.spread ? Math.random() * w.spread : 0), along = w.spread ? (Math.random() - 0.5) * 2.4 : 0;
    this.feet.add(level, e.x + Math.cos(yaw) * out * at.side + Math.sin(yaw) * along, e.z - Math.sin(yaw) * out * at.side + Math.cos(yaw) * along, yaw, at.side, 0.9, w.foot, w.size);
    this.walkers.set(e.id, { x: e.x, z: e.z, side: -at.side });
  }
  update(level, dt, ...look) {
    this.paws.update(level, dt, ...look);
    this.feet.update(level, dt, ...look);
    this.grooves.update(dt, ...look);
    this.dents.update(level, dt, ...look);
  }
}

/** The dent an event leaves: `[radius, scorched]`, or null. */
export function dentOf(ev, floor) {
  switch (ev.type) {
    case 'slam': return ev.sea ? null : [Math.min(4, 1 + ev.r * 0.4), 0];
    case 'stomp': return [4, 0];
    case 'flip': return [3.4, 0];
    case 'boom': return ev.wet || ev.y - floor > 1.8 ? null : [2.3, 1];
    case 'seracFall': return [ev.r * 1.5, 0];
    default: return null;
  }
}
