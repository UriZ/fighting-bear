// Everything you see of the bath level that isn't scenery or an animal: him in the tub, down the pipe and out of it, the
// shots his enemies fire, the bath bombs going off, the duck's tricks and his end, and the cameras for the ride.
// One of these belongs to the GameView and does nothing outside the bath level.
import { roofAt } from '../sim/dive.js';
import * as THREE from 'three';
import { onWall, pipeMid } from '../sim/drain.js';
import { DRAIN } from '../sim/tuning.js';
import { DuckView, FIZZES } from './bathfolk.js';
import { shared } from './materials.js';
import { hardMaterial, IVORY, Kit, STEEL, cyl, orb, ring, thorn } from './arctic.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, lerp, smoothstep: step } = THREE.MathUtils;
const H = Math.PI / 2, TAU = Math.PI * 2, HOT = '#ff5a2a', SOAP = ['#ffd6ec', '#d0fbff', '#fff3c4', '#e2d4ff'];
/** How big he still is, halfway down the plughole and in the pipe. */
const SMALL = 0.16, PIPE_SIZE = 0.82;
const _a = V(), _b = V(), _c = V(), _m = new THREE.Matrix4();

export class BathTrip {
  constructor(view) {
    this.view = view;
    this.on = false;
    this.built = false;
  }
  build() {
    this.built = true;
    const { scene } = this.view;
    const lit = (f, look) => { const k = new Kit(); f((g, fin, p, r, s) => k.add('', g, fin, p, r, s)); return [k.build(), hardMaterial({ frost: 0, hot: 3.2, core: 2, ...look }).material]; };
    const red = { c: HOT, e: 1 };
    this.shots = {
      // Everything that hurts has something red-hot about it.
      bubble: lit((add) => { add(orb(0.17, 14), red); add(ring(0.3, 0.035, 24, 6), { c: '#ffd0b0', e: 1 }); add(ring(0.3, 0.035, 24, 6), { c: '#ffd0b0', e: 1 }, [0, 0, 0], [0, H, 0]); }, { hot: 2.4 }),
      spine: lit((add) => { add(thorn(0.07, 0.75, [0, 0, 1], 7), IVORY, [0, 0, -0.35]); add(orb(0.09, 10), red, [0, 0, -0.35]); }),
      harpoon: lit((add) => { add(cyl(0.035, 0.035, 1.3, 10), STEEL, [0, 0, 0], [H, 0, 0]); add(thorn(0.11, 0.34, [0, 0, 1], 4), STEEL, [0, 0, 0.6]); add(cyl(0.07, 0.07, 0.3, 10), red, [0, 0, -0.55], [H, 0, 0]); for (const a of [0, H]) add(thorn(0.05, 0.22, [Math.cos(a), Math.sin(a), 0.2], 4), STEEL, [0, 0, -0.5]); }),
    };
    this.pool = {};
    for (const [k, [geo, mat]] of Object.entries(this.shots)) this.pool[k] = Array.from({ length: k === 'spine' ? 40 : 10 }, () => { const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m); return m; });
    // The whirlpool: a funnel of racing water round the duck, open above.
    const funnel = new THREE.CylinderGeometry(1, 0.16, 1, 48, 14, true);
    this.funnel = new THREE.Mesh(funnel, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...shared, uK: { value: 0 } },
      vertexShader: `varying vec2 vU; varying float vF; uniform float uTime, uK; void main() { vU = uv; vec3 p = position; float h = uv.y;
        p.xz *= 1.0 + 0.12 * sin(uTime * 6.0 + h * 9.0 + atan(p.z, p.x) * 3.0); p.x += sin(uTime * 2.3 + h * 4.0) * 0.12 * h; p.z += cos(uTime * 1.9 + h * 4.0) * 0.12 * h;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vU; varying float vF; uniform float uTime, uK; uniform sampler2D uFbm;
        void main() { float a = vU.x * 4.0 - uTime * 1.5 - (1.0 - vU.y) * 1.6, s = texture2D(uFbm, vec2(a * 0.25, vU.y * 0.09 + a * 0.02)).r, f = texture2D(uFbm, vec2(a * 0.75, vU.y * 0.35)).r;
          float line = smoothstep(0.5, 0.72, s * 0.6 + f * 0.4), ends = smoothstep(0.0, 0.12, vU.y) * smoothstep(1.0, 0.7, vU.y);
          float k = uK * ends; gl_FragColor = vec4((vec3(0.1, 0.42, 0.46) * 0.4 + vec3(0.8, 1.0, 0.98) * line) * k * (0.45 + 0.55 * (1.0 - vF)), (0.16 + line * 0.5) * k); }`,
    }));
    this.funnel.visible = false;
    this.funnel.renderOrder = 47;
    this.funnel.frustumCulled = false;
    scene.add(this.funnel);
    // His own little duck. It knows more than it lets on.
    this.toy = new DuckView({ type: 'duckling', def: { scale: 0.42 } });
    this.view.env.tub.add(this.toy.group);
  }
  set(level) {
    const was = this.on;
    this.on = !!level.bath;
    if (was && !this.on) this.view.bear.group.scale.setScalar(1);
    if (this.on && !this.built) this.build();
    if (this.built) this.hide();
    this.place = null;
  }
  hide() {
    for (const list of Object.values(this.pool)) for (const m of list) m.visible = false;
    this.funnel.visible = false;
  }
  reset() {
    if (!this.on) return;
    this.hide();
    this.view.env.pipe.fill();
    this.place = null;
    this.flow = this.sway = this.spinA = 0;
    this.whirlK = 0;
    this.dropped = 0;
  }
  /** Whichever of the three places he is in: its scenery, light, water and sound, and what he has on. */
  sync(sim) {
    const phase = sim.player.voyage?.phase, place = phase === 'tub' || phase === 'pipe' ? phase : 'sea';
    if (this.place === place) return;
    const { view } = this;
    this.place = place;
    view.env.show(place);
    view.bear.dive(place === 'sea');
    view.bear.group.scale.setScalar(1);
    view.stage.grade.uniforms.uWater.value = place === 'sea' ? 1 : 0;
    view.audio.submerge(place === 'sea');
    view.bear.limbs = null;
    this.cut = true;
  }

  // ── Him ─────────────────────────────────────────────────────────────────
  /** How he lies, sits, flails or slides, as bear.fly wants it. Null once he's swimming. */
  pose(sim, dt) {
    const v = sim.player.voyage;
    if (!this.on || !v || v.phase === 'drop') return null;
    const { bear } = this.view, t = shared.uTime.value, g = bear.group;
    const free = { fire: 0, blast: 0, burn: 0, hover: 1, sharp: 0, weight: 1, aim: V(0, 0, 1), aimL: V(0, 0, 1) };
    if (v.phase === 'tub') {
      const { bath } = sim.level, wake = step(v.t, DRAIN.gurgle, DRAIN.gurgle + 0.35), k = v.pull ?? 0, panic = step(v.t, DRAIN.plug, DRAIN.plug + 0.3);
      const size = lerp(1, SMALL, step(k, 0.35, 0.97)), out = (1 - step(k, 0.1, 0.8)) * 0.62, a = v.spin;
      // From where he leans, round and round, in towards the hole.
      const lean = lerp(-0.52, -0.12, wake) * (1 - panic) + panic * 0.12 * Math.sin(t * 9);
      g.scale.setScalar(size);
      g.rotation.set(lean, a, panic * 0.16 * Math.sin(t * 7.3), 'YXZ');
      const hips = _a.set(bath.x - Math.sin(a) * out, lerp(0.7, 0.86, panic) + Math.sin(t * 1.3) * 0.012 - step(k, 0.45, 1) * 1.15 + panic * 0.06 * Math.sin(t * 11), bath.z + 0.35 * step(k, 0, 0.8) - Math.cos(a) * out);
      g.position.copy(hips).sub(_b.set(0, 1.0 * size, 0).applyEuler(g.rotation));
      g.updateMatrixWorld(true);
      // Elbows on the rim; then hands on it; then anywhere at all.
      const to = (x, y, z) => { const p = g.worldToLocal(_c.set(bath.x + x, y, bath.z + z)); return [p.x, p.y, p.z]; };
      const hand = {}, foot = {}, pole = {};
      for (const [s, x] of [['L', 1], ['R', -1]]) {
        const rest = to(x * 1.02, 1.5 + (x > 0 ? 0.03 * Math.sin(t * 3.2) * (1 - wake) : 0), lerp(-0.42, 0.02, wake)), wild = [x * (1.05 + 0.25 * Math.sin(t * 13 + x)), 2.35 + 0.4 * Math.sin(t * 15 + x * 1.4), 0.3 + 0.5 * Math.cos(t * 12 + x)];
        hand[s] = rest.map((q, i) => lerp(q, wild[i], panic));
        pole[s] = [x, -0.3, -0.7];
        // Toes out of the suds, tapping.
        const toes = to(x * 0.27, 1.17 + 0.05 * Math.max(0, Math.sin(t * 4.2 + (x > 0 ? 0 : 1.2))) * (1 - wake) - wake * 0.12, 0.5 - wake * 0.1), kick = [x * (0.4 + 0.1 * Math.sin(t * 14)), 0.45 + 0.25 * Math.sin(t * 17 + x * 1.6), 0.55 + 0.2 * Math.cos(t * 15 + x)];
        foot[s] = toes.map((q, i) => lerp(q, kick[i], panic));
      }
      return { ...free, sharp: panic, shout: panic * 0.95 + wake * (1 - panic) * 0.3, pose: { hand, foot, pole, pitch: 0, bank: 0, bend: [0.12 - wake * 0.1, 0, 0], twist: 0, lift: lerp(-0.42, -0.62, wake * (1 - panic)) - lean * 0.4, level: 0, sink: 0, kneel: 0 } };
    }
    // On his back down the pipe, feet first, paws in the air.
    this.frame(v.s, v.a);
    const { up, along } = this, side = clamp(v.va / DRAIN.swing, -1, 1), hurt = Math.max(0, bear.s.hurt);
    this.sway = damp(this.sway, side, 6, dt);
    const back = 0.92, y = _a.copy(up).multiplyScalar(Math.cos(back)).addScaledVector(along, -Math.sin(back)), z = _b.copy(along).multiplyScalar(Math.cos(back)).addScaledVector(up, Math.sin(back)), x = _c.crossVectors(y, z);
    g.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z));
    g.rotateZ(-this.sway * 0.34);
    g.scale.setScalar(PIPE_SIZE);
    const p = sim.player;
    g.position.set(p.x, p.y, p.z).addScaledVector(up, 0.12 + 0.03 * Math.sin(t * 23)).addScaledVector(y, -1.0 * PIPE_SIZE);
    const hand = {}, foot = {}, pole = {};
    for (const [s, x1] of [['L', 1], ['R', -1]]) {
      const w = Math.sin(t * 8.5 + x1 * 1.3), lead = this.sway * x1;
      hand[s] = [x1 * (0.95 + 0.16 * w + Math.max(0, lead) * 0.35), 2.55 + 0.16 * Math.cos(t * 7.1 + x1) - Math.max(0, -lead) * 0.5 - hurt * 0.6, 0.35 + 0.22 * w];
      pole[s] = [x1, -0.2, -0.6];
      foot[s] = [x1 * (0.4 + 0.05 * w), 0.72 + 0.12 * Math.sin(t * 9.7 + x1 * 1.7), 0.78 + 0.06 * w];
    }
    return { ...free, shout: 0.7 + 0.25 * Math.sin(t * 5), pose: { hand, foot, pole, pitch: 0, bank: 0, bend: [0.16, this.sway * 0.25, -this.sway * 0.2], twist: 0, lift: 0.25, level: 0, sink: 0, kneel: 0 } };
  }
  /** Which way the pipe runs at `s` (`on`), and which way is up for someone sitting on its wall at `a`. */
  frame(s, a) {
    const p = pipeMid(s - 0.5), q = pipeMid(s + 0.5), w = onWall(s, a, 0), m = pipeMid(s);
    this.along ??= V();
    this.up ??= V();
    this.along.set(q.x - p.x, q.y - p.y, q.z - p.z).normalize();
    this.up.set(m.x - w.x, m.y - w.y, m.z - w.z).normalize();
    this.up.addScaledVector(this.along, -this.up.dot(this.along)).normalize();
  }

  // ── Cameras ─────────────────────────────────────────────────────────────
  shot(sim) {
    if (!this.on) return null;
    this.sync(sim);
    const p = sim.player, v = p.voyage, first = this.cut;
    this.cut = false;
    if (!v) return null;
    if (v.phase === 'tub') {
      const { x, z } = sim.level.bath, t = v.t;
      if (t < DRAIN.gurgle) {
        // A slow push in on somebody having a nice evening.
        const k = step(t, -0.6, DRAIN.gurgle);
        return { pos: V(x + lerp(4.7, 2.9, k), lerp(1.5, 1.72, k), z + lerp(6.4, 4.5, k)), look: V(x + 0.05, lerp(1.95, 1.5, k), z), snap: true };
      }
      const k = v.pull ?? 0, up = step(k, 0, 0.45), into = step(k, 0.62, 1);
      if (!v.popped) return { pos: V(x + 2.15, 2.1, z + 2.15), look: V(x - 0.1, 1.45, z - 0.2), snap: first || t < DRAIN.gurgle + 0.1 };
      const pos = V(x + lerp(2.6, 1.0, up), lerp(2.8, 5.0, up), z + lerp(3.8, 3.0, up)).lerp(V(x, 0.72, z + 0.36), into * into);
      return { pos, look: V(x, lerp(1.1, 0.4, up), z + 0.34 - 0.1 * into), snap: k > 0.4 };
    }
    if (v.phase === 'pipe') {
      const m = pipeMid(v.s - 5.6), q = pipeMid(v.s + 7), at = onWall(v.s - 5.6, v.a, DRAIN.bore * 1.42);
      this.frame(v.s, v.a);
      // Behind his head, up the other side of the pipe from him, looking where he's going.
      return { pos: V(lerp(m.x, at.x, 0.8), lerp(m.y, at.y, 0.8) + 0.35, m.z), look: V(q.x * 0.72 + p.x * 0.28, q.y * 0.72 + p.y * 0.28 + 0.2, q.z), snap: true };
    }
    // Under the plughole, looking up as he comes out of it.
    const k = step(v.t, 0.35, DRAIN.drop + 0.1), s = sim.level.start;
    return { pos: V(s.x + lerp(4.4, 0.6, k), lerp(4.6, 7.4, k), s.z + lerp(4.6, 7.4, k)), look: V(p.x, p.y + 1.4, p.z - lerp(0, 4.5, k)), snap: first };
  }

  // ── Every frame ─────────────────────────────────────────────────────────
  tick(sim, dt) {
    if (!this.on) return;
    this.sync(sim);
    const { view } = this, { env } = view, p = sim.player, v = p.voyage, t = shared.uTime.value;
    if (v?.phase === 'tub') this.tub(sim, v, dt, t);
    if (v?.phase === 'pipe') this.pipe(sim, v, dt, t);
    if (v?.phase === 'drop' && Math.random() < 0.9) view.fizz(V(p.x, p.y + 1.6, p.z), 7, { speed: 2.5, size: 0.3, spread: 0.9 });
    if (env.place !== 'sea') return this.hide();
    this.bolts(sim, dt, t);
    this.duck(sim, dt, t);
    for (const e of sim.enemies) {
      if (e.frozen > 0) continue;
      const at = _a.set(e.x, e.y + (e.def.center ?? 0), e.z);
      if (e.type === 'fizzer') {
        // Always fizzing, and furiously once it's lit.
        const lit = e.state === 'fuse';
        if (Math.random() < (lit ? 1 : 0.35)) view.fizz(at, lit ? 4 : 1, { speed: lit ? 3 : 0.7, size: 0.16, spread: e.r * 0.8 });
        if (lit && Math.random() < 0.7) view.puffs.burst(at, 1, { wisp: true, color: FIZZES[e.id % 4].cloud, speed: 1.5, up: 0.6, size: 0.5, life: 0.8, gravity: -1, drag: 1.5, alpha: 0.5, grow: 1.6, spread: 0.5 });
      } else if (e.type === 'tindiver' && e.state !== 'tired' && Math.random() < 0.09) view.fizz(_b.set(e.x, e.y + 2.3, e.z), 2, { speed: 0.6, size: 0.16, spread: 0.15 });
      else if (e.type === 'puffer' && e.state === 'tired' && e.t < 1 && Math.random() < 0.7) view.fizz(at, 2, { speed: 3, size: 0.18, spread: 0.2 });
    }
  }
  tub(sim, v, dt, t) {
    const { view } = this, { env } = view, { x, z } = sim.level.bath, k = v.pull ?? 0, water = env.water.userData.u, wake = v.t > DRAIN.gurgle;
    water.uPull.value = k;
    water.uSpin.value = v.spin * 0.5 + (wake ? (v.t - DRAIN.gurgle) * 0.2 : 0);
    const high = 1.16 - k * 0.5;
    env.foam.userData.drift(high - 0.02, k, water.uSpin.value);
    // The tray goes over the side with a clatter.
    const { tray } = env.tub.userData, slip = step(k, 0.06, 0.3);
    tray.position.set(slip * 2.2, Math.sin(slip * Math.PI) * 0.7 - slip * slip * 1.35, slip * 1.7);
    tray.rotation.set(slip * 0.3, slip * 1.1, -Math.sin(slip * Math.PI) * 0.5);
    if (slip > 0.95 && this.dropped < 1) (this.dropped = 1), view.audio.play('knock');
    // Steam, and a few loose bubbles going off into the night.
    if (Math.random() < dt * 26 * (1 - k)) view.puffs.burst(V(x + (Math.random() - 0.5) * 1.3, 1.35, z + (Math.random() - 0.5) * 2), 1, { wisp: true, color: '#dfeaf6', speed: 0.15, up: 0.75, size: 0.45, life: 2.4, gravity: -0.12, drag: 0.4, alpha: 0.2, grow: 2.6, spread: 0.2 });
    if (Math.random() < dt * (wake ? 24 : 5)) view.bubbles.burst(V(x + (Math.random() - 0.5) * 1.2, high + 0.2, z + (Math.random() - 0.5) * 1.8), 1, { color: SOAP[Math.floor(Math.random() * 4)], speed: 0.4, up: 0.8, size: 0.12, life: 2.4, gravity: -0.35, drag: 0.6 });
    if (v.popped && k < 0.95) {
      // Foam flung off the whirlpool.
      const a = Math.random() * TAU, r = 0.85 * (1 - k * 0.5);
      view.puffs.burst(V(x + Math.cos(a) * r, high + 0.2, z + Math.sin(a) * r * 1.4), 2, { wet: true, color: '#f4f8ff', speed: 1.2 + k * 2, up: 1.6 + k * 1.8, size: 0.13, life: 0.6, gravity: 9, spread: 0.1, dir: V(-Math.sin(a), 0.4, Math.cos(a)), cone: 0.4 });
      view.shake = Math.max(view.shake, 0.12 + k * 0.4);
    }
    // The duck: bobbing about, and first to go.
    const down = step(k, 0.02, 0.6), a = 2.4 + t * 0.12 + v.spin * 1.25, r = 0.62 * (1 - step(k, 0, 0.55));
    const e = (this.toyE ??= { type: 'duckling', def: { scale: 0.42 }, state: 'circle', hp: 1, maxHp: 1, t: 0, speed: 0, yaw: 0 });
    e.x = Math.cos(a) * r * 0.85 + 0.06;
    e.z = 0.35 + Math.sin(a) * r * 0.55;
    e.y = high - 0.02 + 0.03 * Math.sin(t * 2.1) - down * 0.55;
    e.yaw = wake ? (v.popped ? -a : 0.4) : 0.4 + 0.3 * Math.sin(t * 0.5);
    this.toy.update(e, dt, t);
    this.toy.uniforms.uFlash.value = 0;
    this.toy.lamps.uHot.value = wake ? 3.6 + 1.2 * Math.sin(t * 20) : 0;
    this.toy.group.visible = down < 1;
  }
  pipe(sim, v, dt, t) {
    const { view } = this, u = view.env.pipe.uniforms, p = sim.player, q = this.q ??= {};
    this.flow += dt * 36;
    u.uFlow.value = this.flow % 1024;
    u.uS.value = v.s;
    pipeMid(v.s + 1.2, q);
    u.uHim.value.set(q.x, q.y, q.z);
    this.frame(v.s, v.a);
    // A bow wave off each side of him, and drops tearing past the lens.
    const { up, along } = this, side = _a.crossVectors(along, up);
    for (const x of [-1, 1]) view.puffs.burst(V(p.x + side.x * x * 0.55, p.y + side.y * x * 0.55, p.z + side.z * x * 0.55).addScaledVector(up, -0.3), 2, { wet: true, color: '#d6f4f6', dir: _b.copy(side).multiplyScalar(x * (1 + Math.max(0, x * v.va) * 0.5)).addScaledVector(up, 0.7).addScaledVector(along, 1.4), cone: 0.35, speed: 7, up: 0, size: 0.16, life: 0.4, gravity: 6, spread: 0.12 });
    onWall(v.s + 14 + Math.random() * 10, Math.random() * TAU, 0.3 + Math.random() * 1.6, q);
    view.bubbles.burst(V(q.x, q.y, q.z), 2, { color: '#c8f4ff', speed: 1, up: 0, size: 0.1, life: 1, gravity: 2, spread: 0.6 });
    view.shake = Math.max(view.shake, 0.16);
    this.rush = (this.rush ?? 0) - dt;
    if (this.rush <= 0) {
      this.rush = 0.3;
      view.audio.play('sluice', { k: Math.min(1, v.t / 2) });
    }
  }
  bolts(sim, dt, t) {
    for (const [kind, list] of Object.entries(this.pool)) {
      const live = sim.bolts.filter((b) => b.kind === kind);
      list.forEach((m, i) => {
        const b = live[i];
        m.visible = !!b;
        if (!b) return;
        m.position.set(b.x, b.y, b.z);
        m.quaternion.setFromUnitVectors(_a.set(0, 0, 1), _b.set(b.vx, b.vy, b.vz).normalize());
        if (kind === 'bubble') m.rotateZ(t * 5), m.scale.setScalar(1.15 + 0.12 * Math.sin(t * 17 + b.id));
        if (Math.random() < 0.4) this.view.fizz(m.position, 1, { speed: 0.4, size: 0.12, spread: 0.1, life: 0.8 });
      });
    }
  }
  duck(sim, dt, t) {
    const { view } = this, e = sim.enemies.find((o) => o.type === 'duck'), whirl = e?.state === 'whirl' && !(e.frozen > 0);
    this.whirlK = damp(this.whirlK, whirl ? 1 : 0, whirl ? 2.5 : 5, dt);
    this.funnel.visible = this.whirlK > 0.02;
    if (whirl) {
      const roof = roofAt(sim.level, e.z);
      this.funnel.position.set(e.x, roof / 2, e.z);
      this.funnel.scale.set(8.5 * this.whirlK, roof, 8.5 * this.whirlK);
      // Bubbles and grit drawn in towards him from all round.
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * TAU, r = 5 + Math.random() * 9, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r;
        view.fizz(V(x, 1 + Math.random() * 9, z), 1, { dir: V(-Math.cos(a) - Math.sin(a) * 1.4, 0, -Math.sin(a) + Math.cos(a) * 1.4), cone: 0.1, speed: 9, up: 0, gravity: 0, size: 0.2, life: 0.9 });
      }
      view.shake = Math.max(view.shake, 0.2);
      this.rush = (this.rush ?? 0) - dt;
      if (this.rush <= 0) (this.rush = 0.4), view.audio.play('sluice', { k: 0.8 });
    }
    this.funnel.material.uniforms.uK.value = this.whirlK;
    if (e?.state === 'ram' && Math.random() < 0.8) view.fizz(V(e.x - e.dx * 2.4, e.y + e.def.center, e.z - e.dz * 2.4), 4, { speed: 2, size: 0.32, spread: 1.2 });
  }
  /** Beaten: the squeaker blows out, and he goes round the arena like a balloon, shrinking. True while this is how he dies. */
  dying(d, dt, t) {
    if (!(d.view instanceof DuckView) || !d.boss) return false;
    const { view } = this, k = Math.min(1, d.t / d.life), g = d.view.group;
    d.a ??= Math.atan2(g.position.x, 1);
    d.from ??= g.position.clone();
    const r = 9 * Math.sin(k * Math.PI) ** 0.7 * (1 - 0.3 * Math.sin(d.t * 9)), a = d.t * 6.5 + Math.sin(d.t * 5) * 0.8, was = g.position.clone();
    g.position.set(d.from.x * (1 - k) + Math.sin(a) * r, d.from.y + 1.5 * Math.sin(d.t * 7) + (k > 0.8 ? -(k - 0.8) * 14 : k * 2), d.from.z + Math.cos(a) * r * 0.7 - r * 0.2);
    const go = g.position.clone().sub(was);
    if (go.lengthSq() > 1e-5) g.rotation.set(-Math.asin(clamp(go.y / go.length(), -0.9, 0.9)), Math.atan2(go.x, go.z), d.t * 11, 'YXZ');
    d.view.deflate(k, dt, t);
    view.fizz(g.position, 6, { speed: 5, size: 0.3 * (1.2 - k), spread: 0.5 });
    this.raspT = (this.raspT ?? 0) - dt;
    if (this.raspT <= 0 && k < 0.85) (this.raspT = 0.3), view.audio.play('raspberry', { k });
    return true;
  }

  // ── What happens ────────────────────────────────────────────────────────
  handle(ev, sim, hud) {
    if (!this.on) return false;
    const { view } = this, a = view.audio, p = sim.player, bump = (k) => (view.shake = Math.max(view.shake, k)), at = V(ev.x ?? p.x, ev.y ?? p.y + 1, ev.z ?? p.z), who = view.beasts.get(ev.id);
    switch (ev.type) {
      case 'gurgle': a.play('gurgle'); a.play('squeakToy', { small: true }); bump(0.3); hud.banner('', ''); return true;
      case 'plug': {
        const { x, z } = sim.level.bath;
        a.play('plugPop');
        a.play('gurgle', { long: true });
        view.puffs.burst(V(x, 1.3, z + 0.3), 50, { wet: true, color: '#f4f8ff', speed: 3.5, up: 5, size: 0.17, life: 0.9, gravity: 10, spread: 0.5 });
        hud.banner('Uh-oh', 'Somebody pulled the plug');
        bump(0.8);
        view.bear.trigger('hurt');
        return true;
      }
      case 'pipe': {
        const touch = document.body.classList.contains('touch');
        a.play('whoosh');
        hud.banner('Down the drain!', touch ? 'Steer round the pipe. Catch the pearls!' : 'Left and right to slide round. Catch the pearls!');
        return true;
      }
      case 'pearl':
        view.env.pipe.take(ev.n);
        view.sparks.burst(at, 16, { color: SOAP[ev.count % 4], power: 3, speed: 6, up: 1, size: 0.09, life: 0.5, gravity: 0 });
        view.bubbles.burst(at, 8, { color: '#fff', speed: 3, up: 1, size: 0.16, life: 0.7, gravity: 0 });
        a.play('pearl', { n: ev.count });
        return true;
      case 'lime':
        view.puffs.burst(at, 26, { color: '#dfe2cf', speed: 7, up: 2, size: 0.22, life: 0.8, gravity: 8 });
        view.bear.trigger('hurt');
        view.hurt = 0.5;
        bump(0.9);
        a.play('thud');
        a.play('hurt');
        return true;
      case 'splashIn':
        this.sync(sim);
        view.fizz(at, 160, { speed: 9, size: 0.4, spread: 1.6 });
        view.fizz(at, 60, { speed: 3, up: -6, size: 0.55, spread: 1.2, life: 2.4 });
        view.boom(at, 40, '#c8fff6');
        view.freeze = Math.max(view.freeze, 0.05);
        bump(1);
        a.play('splash');
        if (ev.pearls === ev.all) hud.trick('Every single pearl!', 500);
        else if (ev.pearls) hud.trick(`${ev.pearls} pearls`, ev.pearls * DRAIN.points);
        return true;
      case 'dived': hud.banner('Where did THIS come from?', 'Something lives down the drain'); return true;

      case 'flick':
        view.fizz(at, 14, { speed: 5, size: 0.2, spread: 0.3 });
        a.play('snap');
        return true;
      case 'swell': a.play('inflate'); return true;
      case 'spines':
        view.sparks.burst(at, 40, { color: '#ffd9a0', power: 4, speed: 11, up: 1, size: 0.08, life: 0.35, gravity: 0 });
        view.fizz(at, 40, { speed: 8, size: 0.24, spread: 0.5 });
        view.rings.add(ev.x, ev.y, ev.z, 5, 0.4, '#ffe0a0');
        bump(0.35);
        a.play('spines');
        return true;
      case 'rundown': a.play('rundown'); view.sparks.burst(at, 14, { color: '#ffd27a', power: 3, speed: 3, up: 2, size: 0.07, life: 0.5 }); return true;
      case 'fuse': a.play('fizz'); return true;
      case 'fizzBoom': {
        const { cloud, a: strong } = FIZZES[ev.hue];
        // A great soft ball of colour, with glitter in it, and all the bubbles in the box.
        view.puffs.burst(at, 34, { wisp: true, color: cloud, speed: ev.r * 2.6, up: 0, size: 1.5, life: 1.7, gravity: -0.4, drag: 3.2, alpha: 0.75, grow: 1.7, spread: 0.6 });
        view.puffs.burst(at, 26, { color: strong, speed: ev.r * 3.4, up: 0, size: 0.4, life: 1, gravity: 0.6, drag: 3, alpha: 0.8, grow: 1.2, spread: 0.4 });
        view.sparks.burst(at, 50, { color: '#fff2c0', power: 4, speed: 12, up: 1, size: 0.08, life: 0.8, gravity: 0.5, drag: 2.2 });
        view.sparks.burst(at, 2, { color: strong, power: 2.4, speed: 0.3, up: 0, size: 3.4, life: 0.18, gravity: 0 });
        view.fizz(at, 46, { speed: 8, size: 0.32, spread: 0.8 });
        view.rings.add(ev.x, ev.y, ev.z, ev.r * 1.5, 0.45, cloud);
        view.boom(at, 46, cloud);
        bump(0.65);
        a.play('fizzBoom');
        const v = view.beasts.get(ev.id);
        if (v) view.beasts.delete(ev.id), view.scene.remove(v.group);
        return true;
      }
      case 'peep': a.play('squeakToy', { small: true }); return true;
      case 'quack': a.play('quack'); bump(0.3); return true;
      case 'boing':
        a.play('duckBoing', { n: ev.n });
        view.fizz(at, 36, { speed: 8, size: 0.3, spread: 1.6 });
        view.rings.add(ev.x, ev.y, ev.z, 5, 0.35, '#ffe27a');
        bump(0.8);
        return true;
      case 'dizzy': a.play('squeakToy', { long: true }); return true;
      case 'spit': a.play('spit'); view.fizz(at, 16, { speed: 4, size: 0.24 }); return true;
      case 'squeeze': a.play('squeezeIn'); return true;
      case 'squeal': a.play('squeal'); bump(0.7); view.fizz(at, 70, { speed: 13, size: 0.28, spread: 1.4 }); return true;
      case 'whirl': a.play('gurgle', { long: true }); hud.banner('He pulled the plug!', 'Swim away from him'); return true;
      case 'windup':
        if (ev.kind === 'duck') return a.play('squeakToy', { long: true }), true;
        if (ev.kind === 'duckling') return a.play('squeakToy', { small: true }), true;
        if (ev.kind === 'shrimp') return a.play('claws'), true;
        if (ev.kind === 'tindiver') return a.play('windKey'), true;
        return false;
      case 'bolt':
      case 'shoot':
        if (!ev.kind) return false;
        view.fizz(at, 10, { speed: 3, size: 0.18 });
        a.play(ev.kind === 'harpoon' ? 'harpoon' : 'spit');
        return true;
      case 'boltHit':
        if (!ev.kind) return false;
        view.fizz(at, 12, { speed: 3, size: 0.2 });
        if (ev.kind !== 'bubble') view.sparks.burst(at, 6, { color: '#ffd9a0', power: 4, speed: 5, up: 1, size: 0.07, life: 0.3 });
        return true;
      case 'death':
        if (ev.kind === 'fizzer') return true;
        if (ev.kind === 'duck') a.play('quack', { last: true }), a.play('raspberry', { k: 0 });
        else if (ev.kind === 'duckling') a.play('squeakToy', { long: true });
        else if (ev.kind === 'tindiver') view.sparks.burst(at, 26, { color: '#ffd27a', power: 4, speed: 7, up: 4, size: 0.09, life: 0.8 }), a.play('sproing');
        return false;
    }
    return false;
  }
}
