// Everything you see of him on skates: the boots with their blades and their jets, the stick, how he holds himself
// (skatepose.js), what he cuts into the ice and throws up off it, the ribbons of light he draws when he spins, the
// pucks, the camera while he laces up; and what the team does that isn't in their own models. One of these belongs to
// the GameView and does nothing away from the lake.
import * as THREE from 'three';
import { turnToward, wrapAngle } from '../sim/math.js';
import { skating } from '../sim/skate.js';
import { GRINDER, SKATE } from '../sim/tuning.js';
import { onGlacier } from '../sim/glacier.js';
import { LAKE_Y, landHeight } from '../sim/world.js';
import { DARK, Kit, STEEL, box, cyl, hardMaterial, orb, ring, tube } from './arctic.js';
import { Flare, Plume } from './flames.js';
import { GrinderView } from './lakefolk.js';
import { shared } from './materials.js';
import { reflect } from './mirror.js';
import { skatePose } from './skatepose.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, lerp, smoothstep: step } = THREE.MathUtils;
const H = Math.PI / 2, TAU = Math.PI * 2;
const GOLD = '#ffc94a', ICE = '#eef7ff', PINK = '#ff8fb0';
/** How far his feet are off the ice, standing on the blades. */
const SOLE = 0.2;
const _a = V(), _b = V(), _c = V(), _d = V(), _m = new THREE.Matrix4();

/** White boot, red laces, a steel blade with a curl at the toe, and at the heel a jet. Built round his foot; `x` is 1 for his left. */
function skateGeometry(x) {
  const k = new Kit(), at = (a, y, z) => [0.38 * x + a, y, z];
  const HIDE = { c: '#f1f3f6', r: 0.38 }, TRIM = { c: '#c8231c', r: 0.45 }, FLEECE = { c: '#e9e2d2', r: 0.95 }, BLADE = { c: '#dfe9f2', m: 0.9, r: 0.14 };
  k.add('', orb(1, 26), HIDE, at(0, 0.11, 0.14), [0, 0, 0], [0.235, 0.175, 0.36]);
  k.add('', cyl(0.215, 0.235, 0.36, 26), HIDE, at(0, 0.25, 0.0));
  k.add('', ring(0.215, 0.05, 28, 10), FLEECE, at(0, 0.43, 0), [H, 0, 0]);
  k.add('', orb(1, 18), TRIM, at(0, 0.085, 0.36), [0, 0, 0], [0.19, 0.13, 0.16]);
  k.add('', box(0.06, 0.34, 0.04), TRIM, at(0, 0.26, -0.225));
  // The tongue, and laces across it, tied in a bow.
  k.add('', box(0.17, 0.4, 0.05), FLEECE, at(0, 0.32, 0.215), [-0.18, 0, 0]);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.add('', box(0.21, 0.018, 0.022), TRIM, at(0, 0.18 + i * 0.055, 0.262 - i * 0.011 + (i === 0 ? 0.03 : 0)), [0, 0, s * 0.24]);
  for (const s of [-1, 1]) k.add('', ring(0.045, 0.012, 14, 6), TRIM, at(s * 0.06, 0.43, 0.26), [0.3, s * 0.4, 0], [1.3, 0.75, 1]);
  // Sole, posts, runner.
  k.add('', box(0.25, 0.045, 0.72), DARK, at(0, -0.02, 0.1));
  for (const [z, l] of [[-0.12, 0.16], [0.28, 0.18]]) k.add('', box(0.075, 0.11, l), DARK, at(0, -0.075, z));
  k.add('', box(0.034, 0.085, 0.86), BLADE, at(0, -0.155, 0.1));
  k.add('', tube([at(0, -0.155, 0.52), at(0, -0.14, 0.64), at(0, -0.06, 0.69), at(0, -0.02, 0.63)], [0.026, 0.024, 0.022, 0.014], { n: 7, seg: 14 }), BLADE);
  // The jet, on a bracket behind the heel.
  k.add('', box(0.09, 0.07, 0.14), DARK, at(0, 0.13, -0.27));
  k.add('', cyl(0.105, 0.105, 0.24, 22), { c: '#ff5a0a', m: 0.15, r: 0.3 }, at(0, 0.13, -0.42), [H, 0, 0]);
  k.add('', ring(0.106, 0.018, 24, 7), STEEL, at(0, 0.13, -0.31));
  k.add('', cyl(0.12, 0.085, 0.13, 22, true), { c: '#5b4a58', m: 0.95, r: 0.34 }, at(0, 0.13, -0.59), [H, 0, 0]);
  k.add('', cyl(0.08, 0.08, 0.02, 18), { c: '#6fd0ff', e: 1 }, at(0, 0.13, -0.55), [H, 0, 0]);
  return k.build();
}
const NOZZLE = [0.38, 0.13, -0.64], EDGE = [0.38, -0.19, 0.1];

/** Hanging down from where his top paw holds it, the blade forward. */
export function createStick(fat = 1.35) {
  const k = new Kit(), WOOD = { c: '#d6a35c', r: 0.45 }, TAPE = { c: '#14161c', r: 0.92 }, RED = { c: '#c8231c', r: 0.4 };
  k.add('', box(0.055 * fat, STICK_LONG, 0.075 * fat), WOOD, [0, -STICK_LONG / 2 + 0.16, 0]);
  k.add('', box(0.07 * fat, 0.42, 0.09 * fat), TAPE, [0, -0.02, 0]);
  k.add('', orb(0.07 * fat, 12), TAPE, [0, 0.19, 0], [0, 0, 0], [0.8, 0.7, 1]);
  for (const y of [-0.55, -0.68, -0.81]) k.add('', box(0.058 * fat, 0.07, 0.079 * fat), RED, [0, y, 0]);
  const y = -STICK_LONG + 0.12;
  k.add('', tube([[0, y + 0.12, 0], [0, y, 0.06], [0.0, y - 0.02, 0.28], [0.05, y - 0.01, 0.62]], [0.05, 0.05, 0.045, 0.035], { n: 8, seg: 16 }), WOOD, [0, 0, 0], [0, 0, 0], [0.7, 1, 1]);
  k.add('', box(0.05, 0.2, 0.52), TAPE, [0.018, y + 0.03, 0.4], [0, 0.07, 0.03]);
  const m = new THREE.Mesh(k.build(), hardMaterial({ frost: 0 }).material);
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}
const STICK_LONG = 2.05;
export const createSkates = () => {
  // As they wait for him: side by side, tied together by the laces.
  const g = new THREE.Group(), { material } = hardMaterial({ frost: 0.05, hot: 2.6 });
  for (const x of [1, -1]) {
    const m = new THREE.Mesh(skateGeometry(x), material);
    m.position.set(-0.14 * x, 0.2 + (x > 0 ? 0.12 : 0), 0);
    m.rotation.set(x > 0 ? -0.14 : 0.1, x * 0.2, x * -0.12);
    m.castShadow = true;
    g.add(m);
  }
  return g;
};

/** A ribbon of light drawn through the air by whatever it's tied to. */
const LENGTH = 72;
class Ribbon {
  constructor(scene) {
    const g = (this.geo = new THREE.BufferGeometry()), idx = [];
    this.at = Array.from({ length: LENGTH }, () => V());
    this.k = new Float32Array(LENGTH);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LENGTH * 6), 3));
    g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(LENGTH * 4), 2));
    for (let i = 0; i < LENGTH - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared, uC: { value: new THREE.Color(ICE) } },
      vertexShader: 'attribute vec2 aU; varying vec2 vU; void main() { vU = aU; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform vec3 uC; void main() { float a = max(1.0 - abs(vU.x), 0.0); gl_FragColor = vec4((uC * a * 0.8 + vec3(1.0) * a * a * a * a * 0.5) * vU.y, 1.0); }',
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 55;
    scene.add(this.mesh);
    this.t = 0;
  }
  clear(at) {
    this.k.fill(0);
    if (at) for (const p of this.at) p.copy(at);
    this.mesh.visible = false;
  }
  /** Tied to `at` now, `k` bright. It's drawn at a steady rate, however fast the pictures come; and if he has turned by `turn` about `pivot` since the last one, round with him rather than straight across. */
  update(dt, at, k, color, camera, wide = 0.075, pivot = null, turn = 0) {
    this.t += dt;
    const every = 1 / 120;
    if (this.at[0].distanceToSquared(at) > 36) this.clear(at);
    if (this.t >= every) {
      const n = Math.min(16, Math.floor(this.t / every));
      this.t -= n * every;
      const from = this.at[0].clone();
      for (let j = 1; j <= n; j++) {
        for (let i = LENGTH - 1; i > 0; i--) this.at[i].copy(this.at[i - 1]), (this.k[i] = this.k[i - 1]);
        const u = j / n;
        this.at[0].lerpVectors(from, at, u);
        if (pivot && turn) {
          // Where it was, carried round `u` of the way, melting into where it is, carried back the rest.
          const c0 = Math.cos(turn * u), s0 = Math.sin(turn * u), c1 = Math.cos(turn * (u - 1)), s1 = Math.sin(turn * (u - 1)), fx = from.x - pivot.x, fz = from.z - pivot.z, ax = at.x - pivot.x, az = at.z - pivot.z;
          this.at[0].x = pivot.x + lerp(fx * c0 + fz * s0, ax * c1 + az * s1, u);
          this.at[0].z = pivot.z + lerp(fz * c0 - fx * s0, az * c1 - ax * s1, u);
        }
        this.k[0] = k;
      }
    }
    this.mesh.visible = this.k.some((v) => v > 0.01);
    if (!this.mesh.visible) return;
    this.mat.uniforms.uC.value.set(color);
    const { position, aU } = this.geo.attributes;
    for (let i = 0; i < LENGTH; i++) {
      const p = this.at[i], q = this.at[Math.min(LENGTH - 1, i + 1)], o = this.at[Math.max(0, i - 1)];
      _a.subVectors(q, o).cross(_b.subVectors(camera.position, p));
      const age = 1 - i / (LENGTH - 1);
      _a.setLength(_a.lengthSq() > 1e-9 ? wide * (0.35 + 0.65 * age) : 0);
      position.setXYZ(i * 2, p.x + _a.x, p.y + _a.y, p.z + _a.z);
      position.setXYZ(i * 2 + 1, p.x - _a.x, p.y - _a.y, p.z - _a.z);
      aU.setXY(i * 2, 1, this.k[i] * age * age);
      aU.setXY(i * 2 + 1, -1, this.k[i] * age * age);
    }
    position.needsUpdate = aU.needsUpdate = true;
  }
}

export class SkateTrip {
  constructor(view) {
    this.view = view;
    this.on = this.built = false;
    this.skating = false;
    /** How hard the jets are burning, for the sound; and how loudly the blades cut. */
    this.power = this.edge = 0;
  }
  build() {
    this.built = true;
    const { bear, scene } = this.view, { material, uniforms } = hardMaterial({ frost: 0.05, hot: 2 });
    this.lamps = uniforms;
    this.skates = [1, -1].map((x) => {
      const m = new THREE.Mesh(skateGeometry(x), material);
      m.castShadow = true;
      m.userData.keep = true;
      bear.rig.attach(x > 0 ? 'footL' : 'footR', m, [0, 0, 0]);
      return m;
    });
    this.stick = createStick();
    bear.group.add(this.stick);
    this.plumes = [0, 1].map(() => new Plume({ core: '#ffffff', body: '#4aa8ff', edge: '#ff7a2a' }));
    this.flares = [0, 1].map(() => new Flare('#8fd0ff'));
    for (const p of [...this.plumes, ...this.flares]) scene.add(p.mesh);
    this.trails = [0, 1].map(() => new Ribbon(scene));
    this.ribbons = { handL: new Ribbon(scene), handR: new Ribbon(scene), footL: new Ribbon(scene) };
    // Pucks: his, and theirs with a red-hot rim, so you can see which is which.
    const puck = (own) => {
      const k = new Kit(), R = 0.21;
      k.add('', cyl(R, R, 0.11, 28), { c: '#0d0f14', r: 0.6 });
      k.add('', ring(R * 0.97, 0.026, 30, 8), own ? { c: '#38c8ff', e: 1 } : { c: '#ff2a12', e: 1 }, [0, 0, 0], [H, 0, 0]);
      k.add('', cyl(R * 0.55, R * 0.55, 0.115, 24), own ? { c: '#d8f4ff', e: 1 } : { c: '#ff7a3a', e: 1 });
      return k.build();
    };
    const lit = hardMaterial({ frost: 0, hot: 2.6 }).material;
    const pool = (own, n) => {
      const geo = puck(own);
      return Array.from({ length: n }, () => {
        const m = new THREE.Mesh(geo, lit);
        m.visible = false;
        scene.add(m);
        return m;
      });
    };
    this.mine = pool(true, 9);
    this.theirs = pool(false, 40);
    // The one on his blade, waiting to be hit.
    this.ready = this.mine.pop();
    for (const m of [...this.mine, ...this.theirs, this.ready]) reflect(m);
    this.reflections = null;
  }
  set(level) {
    const was = this.on;
    this.on = !!level.lake;
    if (this.on && !this.built) this.build();
    if (this.on && !this.reflections) {
      this.reflections = [this.view.bear, ...this.view.cubs].flatMap((c) => reflect(c.group));
    }
    if (this.on !== was) for (const r of this.reflections ?? []) r.visible = this.on;
    if (this.built) this.hide();
  }
  hide() {
    this.stick.visible = false;
    this.ready.visible = false;
    for (const m of [...this.skates, ...this.mine, ...this.theirs]) m.visible = false;
    for (const p of this.plumes) p.hide();
    for (const f of this.flares) f.mesh.visible = false;
    for (const r of [...Object.values(this.ribbons), ...this.trails]) r.clear();
    this.power = this.edge = 0;
    this.skating = false;
  }
  reset() {
    if (!this.on) return;
    this.hide();
    this.view.env?.course?.fill();
    this.tilt = this.fly = this.wide = 0;
    Object.assign(this, { body: Math.PI, back: 0, backward: false, side: 1, turbo: 0, glide: 0, landed: 0, cheer: -1, hop: -1, drive: 0, kick: 0, shots: 0, smokeT: 0, spinT: 0, strokeWas: 0, chug: 0 });
    this.view.bear.limbs = null;
  }

  // ── Him ─────────────────────────────────────────────────────────────────
  pose(sim, dt) {
    const p = sim.player, k = p.sk, { bear } = this.view;
    this.skating = this.on && !!k && skating(sim) && sim.phase === 'playing';
    if (!this.on) return null;
    this.skates[0].visible = !!sim.skates && sim.phase !== 'won' && !(k?.lace > SKATE.lace * 0.86);
    this.skates[1].visible = !!sim.skates && sim.phase !== 'won' && !(k?.lace > SKATE.lace * 0.42);
    if (!this.skating) {
      this.turbo = this.glide = 0;
      return null;
    }
    const v = k.v, g = bear.group, t = shared.uTime.value, laced = k.lace > 0, spinning = k.turns > 0 && !p.grounded, twirl = k.pir > 0;
    // Which way his body faces: along the way he's going, unless he's looking back over his shoulder; then he turns round
    // and goes backwards.
    const over = wrapAngle(p.yaw - k.heading);
    this.backward = v > 1.4 && p.dashT <= 0 && !laced && Math.abs(over) > (this.backward ? 1.7 : 2.15);
    this.back = damp(this.back, this.backward ? 1 : 0, 7, dt);
    if (k.stop < 0.05) this.side = over >= 0 ? 1 : -1;
    const want = laced ? Math.PI : v < 1.4 ? p.yaw : k.heading + (this.backward ? Math.PI : 0) + this.side * 1.45 * k.stop;
    this.body = twirl || spinning ? this.body : turnToward(this.body, want, (k.stop > 0.05 ? 14 : 8) * dt);
    this.turbo = damp(this.turbo, p.dashT > 0 ? 1 : 0, p.dashT > 0 ? 16 : 5, dt);
    this.glide = damp(this.glide, p.grounded ? step(k.glide, 0.3, 1.2) : 0, k.glide > 0.3 ? 4 : 9, dt);
    this.landed = Math.max(0, this.landed - dt * 1.15);
    this.drive = damp(this.drive, (sim.player.dashT > 0 || k.glide > 0) ? 0 : clamp(v / 6, 0, 1), 6, dt);
    if (this.cheer >= 0 && (this.cheer += dt / 1.9) >= 1) this.cheer = -1;
    const open = onGlacier(sim.level, p.z);
    this.hop = !p.grounded && !k.turns && !(open && k.burning) ? clamp(k.air / 1.05, 0, 1) : -1;
    const own = sim.weapon === 'stick', gun = p.firing && !own;
    this.gun = damp(this.gun ?? 0, gun ? 1 : 0, gun ? 22 : 7, dt);
    const slap = own && p.slap > 0 ? 1 - p.slap / 0.42 : -1, busy = this.gun > 0.05 || slap >= 0 || p.wind > 0;
    const q = skatePose({
      t, stride: k.stride * 2.6, drive: this.drive, speed: clamp(v / SKATE.speed, 0, 1), lean: p.grounded ? k.lean : 0, back: this.back, stop: k.stop * this.side,
      turbo: this.turbo, glide: busy ? 0 : this.glide, landed: busy ? 0 : step(this.landed, 0, 0.4), spin: spinning ? k.turned : -1, hop: this.hop, twirl: twirl ? 1 - k.pir / SKATE.pir : -1,
      lace: laced ? 1 - k.lace / SKATE.lace : -1, stick: own ? 1 : 0, wind: own ? p.wind ?? 0 : 0, slap, look: wrapAngle(p.yaw - this.body), cheer: busy ? -1 : this.cheer,
    });
    const round = (spinning ? k.turned * k.turns * TAU : 0) + (twirl ? k.spun * TAU : 0), yaw = this.body + round, c = Math.cos(yaw), s = Math.sin(yaw), out = q.shift + (k.stop * this.side * 0.28);
    this.turned = twirl || spinning ? Math.max(0, round - (this.round ?? 0)) : 0;
    this.round = round;
    // He lies along the slope he's on, or in the air along the way he's flying.
    const steep = !open ? 0 : p.grounded ? Math.atan((landHeight(sim.level, p.x + Math.sin(k.heading) * 0.6, p.z + Math.cos(k.heading) * 0.6) - landHeight(sim.level, p.x - Math.sin(k.heading) * 0.6, p.z - Math.cos(k.heading) * 0.6)) / 1.2) : spinning ? 0 : Math.atan2(p.vy, Math.max(8, v)) * 0.7;
    this.tilt = damp(this.tilt ?? 0, steep, 12, dt);
    g.rotation.set(q.pitch - this.tilt * Math.cos(yaw - k.heading), yaw, q.roll + this.tilt * Math.sin(yaw - k.heading), 'YXZ');
    g.position.set(p.x + c * out, p.y + SOLE * (laced ? 0.2 : 1), p.z - s * out);
    g.updateMatrixWorld(true);
    const pitch = this.view.pitch ?? 0, aim = V(Math.sin(p.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(p.yaw) * Math.cos(pitch));
    return { pose: q, weight: 1, fire: this.gun * (twirl || spinning ? 0 : 1), blast: bear.s.fireL > 0 ? 1 : 0, burn: this.turbo * 0.8, hover: 1 - this.turbo * 0.7, calm: Math.max(this.glide, spinning || twirl ? 1 : 0), sharp: spinning || twirl || slap >= 0 ? 1.6 : k.stop > 0.1 ? 1 : 0.35, aim, aimL: aim, shout: slap >= 0 && slap < 0.5 ? 0.6 : this.cheer >= 0 ? 0.8 : 0 };
  }
  /** Once he's posed: what's in his paws, on his heels and under his blades. */
  after(sim, dt) {
    if (!this.on) return;
    const { view } = this, p = sim.player, k = p.sk, { bear, stage } = view, cam = stage.camera, gold = sim.gold > 0, own = this.skating && sim.weapon === 'stick' && !(k.lace > 0);
    this.holdStick(sim, own, dt);
    const show = this.skating && !(k.lace > 0);
    // Jets.
    const lit = this.skating && k.lace > 0 ? step(SKATE.lace - k.lace, SKATE.lace - 0.35, SKATE.lace - 0.05) * 0.5 : show ? this.turbo : 0;
    // Out on the open ice they really burn.
    const full = (this.full = damp(this.full ?? 0, show && k.burning ? 1 : 0, 7, dt));
    this.power = lit * (1.35 + full * 0.5);
    view.env.jet?.set(p.x - Math.sin(k?.heading ?? 0) * 1.4, p.y + 0.25, p.z - Math.cos(k?.heading ?? 0) * 1.4, lit * (0.8 + full * 1.7));
    this.lamps.uHot.value = 1.2 + lit * 6 + (gold ? 2 : 0);
    this.skates.forEach((m, i) => {
      const x = i ? -1 : 1;
      m.localToWorld(_a.set(NOZZLE[0] * x, NOZZLE[1], NOZZLE[2]));
      _b.set(0, 0, -1).transformDirection(m.matrixWorld);
      if (lit > 0.03) {
        const flick = 1 + 0.12 * Math.sin(shared.uTime.value * 47 + i * 2);
        this.plumes[i].set(_a, _b, (1.9 + full * 2.1) * lit * flick, 0.62 + full * 0.34, lit * (1.2 - full * 0.55), cam);
        this.flares[i].set(_a, (1.5 + full * 0.5) * lit, lit * (0.6 - full * 0.15));
        if (Math.random() < 0.5 * lit) view.sparks.burst(_a, 1, { color: gold ? GOLD : '#ffb060', power: 4, speed: 5, up: 1, size: 0.07, life: 0.4, gravity: 5, dir: _b.clone(), cone: 0.3 });
        if (Math.random() < 0.55) view.puffs.burst(_a.clone().addScaledVector(_b, 1.2), 1, { wisp: true, color: '#e8dcec', speed: 1.4, up: 0.8, size: 0.4, life: 0.9, gravity: -0.6, drag: 1.5, alpha: 0.3, grow: 2, dir: _b.clone() });
      } else (this.plumes[i].hide(), (this.flares[i].mesh.visible = false));
    });
    // Two lines of fire drawn across the hills behind him.
    if (show) this.trails.forEach((r, i) => r.update(dt, this.skates[i].localToWorld(_d.set(NOZZLE[0] * (i ? -1 : 1), NOZZLE[1], NOZZLE[2] - 0.2)), full * 0.3, gold ? GOLD : '#ff6a1a', cam, 0.1));
    else for (const r of this.trails) r.clear();
    this.blades(sim, dt, show);
    // Ribbons, from both paws and the leg behind him; only faint, unless he's perfect.
    const art = show ? Math.max(k.pir > 0 ? 0.62 : 0, k.turns && !p.grounded ? 0.7 : 0, this.glide * 0.32, this.landed * 0.4) : 0, bright = gold && show ? Math.max(0.85, art) : art;
    for (const [n, r] of Object.entries(this.ribbons)) r.update(dt, bear.rig.bones[n].getWorldPosition(_d), n === 'footL' ? bright * (art > 0 ? 0.8 : 0.35) : bright, gold ? GOLD : n === 'footL' ? PINK : '#8fd4ff', cam, gold ? 0.11 : 0.07, bear.group.position, this.skating ? this.turned : 0);
    if (gold && show && Math.random() < 0.7) view.sparks.burst(V(p.x, p.y + 1.3, p.z), 1, { color: GOLD, power: 3, speed: 1.5, up: 1.5, size: 0.08, life: 0.9, spread: 0.9, gravity: 1.5 });
  }
  holdStick(sim, own, dt) {
    const { bear } = this.view, p = sim.player, k = p.sk, g = this.stick, b = bear.rig.bones;
    g.visible = own;
    this.ready.visible = false;
    if (!own) return;
    const inv = _m.copy(bear.group.matrixWorld).invert(), L = b.handL.getWorldPosition(_a).applyMatrix4(inv), R = b.handR.getWorldPosition(_b).applyMatrix4(inv);
    const away = this.glide > 0.4 || k.turns && !p.grounded || k.pir > 0 || this.landed > 0.4 || this.cheer >= 0, z = _c, x = _d;
    // From the top paw through the lower one; carried in one paw, held out level, when he's showing off.
    const down = away ? V(-0.75, -0.12, 0.42).normalize() : R.clone().sub(L).normalize();
    this.hold ??= down.clone();
    this.hold.lerp(down, 1 - Math.exp(-26 * dt)).normalize();
    const y = this.hold.clone().negate();
    z.set(away ? 0 : -0.25, 0, 1).addScaledVector(y, -z.dot(y)).normalize();
    x.crossVectors(y, z);
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    g.position.copy(L).addScaledVector(this.hold, away ? 0.1 : -0.06).add(_a.set(0.02, -0.05, 0.05));
    if (away && p.grounded === false) g.position.copy(R);
    // Long enough to reach the ice, whatever his height.
    const reach = (g.position.y + SOLE - 0.06) / Math.max(0.2, -this.hold.y);
    g.scale.set(1, !away && !(p.wind > 0.15) && !(p.slap > 0) ? clamp(reach / (STICK_LONG - 0.14), 0.82, 1.28) : 1, 1);
    g.updateMatrixWorld(true);
    if (p.stickCd > 0 || away || !p.grounded) return;
    // The puck lies at the blade; drawn back to shoot, it waits in front of him.
    const at = g.localToWorld(V(-0.14, -STICK_LONG + 0.2, 0.42)), w = step(p.wind ?? 0, 0, 0.35);
    at.lerp(_a.set(p.x + Math.sin(p.yaw) * 1.25, 0, p.z + Math.cos(p.yaw) * 1.25), w);
    this.ready.visible = true;
    this.ready.position.set(at.x, p.y + 0.06, at.z);
    this.ready.rotation.y += dt * 4;
  }
  /** Two thin white lines wherever he's been, and ice thrown up off the edges. */
  blades(sim, dt, show) {
    const { view } = this, p = sim.player, k = p.sk, { grooves } = view.tracks, L = sim.level;
    const cut = show && p.grounded, lean = cut ? Math.abs(k.lean) : 0, hard = cut ? step(lean, 0.2, 0.7) * step(k.v, 4, 11) : 0, halt = cut ? k.stop : 0;
    this.edge = damp(this.edge, cut ? clamp(k.v / 26, 0, 0.7) * (0.35 + hard * 0.9) + halt * 1.2 : 0, 14, dt);
    this.skates.forEach((m, i) => {
      const at = m.localToWorld(_a.set(EDGE[0] * (i ? -1 : 1), EDGE[1], EDGE[2])), down = cut && at.y < p.y + 0.16 && k.v > 0.8;
      if (!down) return grooves.lift(`skate${i}`);
      grooves.cut(L, `skate${i}`, at.x, at.z, 0.035 + halt * 0.24 + hard * 0.025, 0.7 + hard * 0.3);
      if (hard > 0.05 && Math.random() < hard * 0.95) {
        // Off the outside of the bend, low and fast.
        const s = -Math.sign(k.lean), fx = Math.sin(k.heading), fz = Math.cos(k.heading), dir = V(fz * s * 1.1 + fx * 0.5, 0.55, -fx * s * 1.1 + fz * 0.5);
        view.puffs.burst(at.clone(), 2, { color: ICE, dir, cone: 0.35, speed: 3.6 + hard * 3.5, up: 1.4, size: 0.1 + hard * 0.05, life: 0.55, gravity: 9, spread: 0.08 });
      }
    });
    if (halt > 0.25 && k.v > 2) {
      // A sheet of it, straight out in front of both blades.
      const dir = V(Math.sin(k.heading), 0.75, Math.cos(k.heading)), c = Math.cos(this.body), s = Math.sin(this.body);
      for (let i = 0; i < 3; i++) {
        const u = (Math.random() - 0.5) * 1.5;
        view.puffs.burst(V(p.x + s * u + dir.x * 0.5, p.y + 0.06, p.z + c * u + dir.z * 0.5), 5, { color: ICE, dir, cone: 0.4, speed: 4 + k.v * 0.5, up: 2.8, size: 0.14, life: 0.75, gravity: 10, spread: 0.12 });
      }
      view.puffs.burst(V(p.x + dir.x * 0.6, p.y + 0.3, p.z + dir.z * 0.6), 1, { wet: true, color: '#f6fbff', dir, cone: 0.4, speed: 4, up: 1.6, size: 0.26, life: 0.7, gravity: 5, alpha: 0.5, grow: 1.3, spread: 0.4 });
    }
    // Each stroke is heard as it bites.
    if (cut && this.drive > 0.4 && k.stop < 0.1 && p.dashT <= 0) {
      const n = Math.floor((k.stride * 2.6) / Math.PI + 0.25);
      if (n !== this.strokeWas && this.strokeWas) view.audio.play('blade', { k: clamp(k.v / 13, 0.3, 1), n });
      this.strokeWas = n || 1;
    }
  }

  // ── Camera ──────────────────────────────────────────────────────────────
  shot(sim) {
    const p = sim.player, k = p.sk;
    if (!this.on || sim.phase === 'won') return null;
    if (!(k?.lace > 0)) return onGlacier(sim.level, p.z) ? this.chase(sim) : null;
    // Down at the level of his boots, looking up at him being busy; then the camera gets out of his way.
    const t = 1 - k.lace / SKATE.lace, a = lerp(0.62, 0.2, step(t, 0, 1));
    return { pos: V(p.x + Math.sin(a) * 3.9, p.y + lerp(0.75, 1.25, t), p.z - Math.cos(a) * 3.9), look: V(p.x, p.y + lerp(0.7, 1.15, t), p.z), snap: t < 0.05 };
  }
  /** Down the glacier behind him: low when the jets are lit, so you see them burn; out to one side when he flies. */
  chase(sim) {
    const p = sim.player, k = p.sk, L = sim.level, v = this.skating ? k.v : 0, dt = 1 / 60;
    this.fly = damp(this.fly ?? 0, k && !p.grounded && k.air > 0.12 ? 1 : 0, 2.2, dt);
    this.wide = damp(this.wide ?? 0, k?.burning ? 1 : 0, 2.5, dt);
    // The camera follows a little behind where it's told to be: the faster he goes, the closer in it's told.
    const lag = 1 / 7, side = this.fly * 4.6 * (p.x > 0 ? -1 : 1), back = 8.6 - this.wide * 1.5 - v * 0.052;
    const x = p.x * 0.96 + side + (p.vx || 0) * lag * 0.7, z = p.z + back + (p.vz || 0) * lag * 0.8, floor = landHeight(L, x, z + 3);
    const ahead = landHeight(L, p.x, p.z - 16) - landHeight(L, p.x, p.z);
    return {
      pos: V(x, Math.max(floor + 1.5, p.y + 3.5 - this.wide * 1.15 - this.fly * 0.7), z),
      look: V(p.x + (p.vx || 0) * 0.3, p.y + 1.7 + clamp(ahead, -5, 5) * 0.28 * (1 - this.fly), p.z - 9 + (p.vz || 0) * lag * 0.8),
    };
  }
  /** 0..1: how much wider the lens goes with his speed. */
  rush(sim) {
    if (this.on && this.skating && onGlacier(sim.level, sim.player.z)) return clamp((sim.player.sk.v - 14) / 28, 0, 1) * 1.25;
    return this.on && this.skating ? clamp((sim.player.sk.v - 9) / 16, 0, 1) * 0.75 : 0;
  }

  // ── Everyone else ───────────────────────────────────────────────────────
  tick(sim, dt) {
    if (!this.on) return;
    const { view } = this, { env } = view, t = shared.uTime.value;
    env.slicks.sync(sim.slicks, GRINDER.slick);
    this.pucks(this.mine, sim.pucks, '#7fe0ff', dt, t);
    this.pucks(this.theirs, sim.bolts.filter((b) => b.kind === 'puck'), '#ff6a3a', dt, t);
    // Somebody's at home in the huts.
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.16;
      for (const s of env.smoke) if (Math.abs(s.at.z - sim.player.z) < 45 && sim.level.obstacles.some((o) => o.id === s.id)) view.puffs.burst(s.at, 1, { wisp: true, color: '#cdc6da', speed: 0.12, up: 0.7, size: 0.32, life: 3, gravity: -0.35, drag: 0.5, alpha: 0.3, grow: 2.6 });
    }
    for (const e of sim.enemies) this.foe(sim, e, dt, t);
  }
  pucks(pool, list, color, dt, t) {
    pool.forEach((m, i) => {
      const o = list[i];
      m.visible = !!o;
      if (!o) return;
      m.position.set(o.x, o.y, o.z);
      m.rotation.y = t * 14 + i;
      if (Math.random() < 0.8) this.view.sparks.burst(m.position, 1, { color, power: 2.4, speed: 0.3, up: 0.1, size: 0.24, life: 0.22, gravity: 0, spread: 0.03 });
      if (Math.random() < 0.3) this.view.puffs.burst(m.position, 1, { color: ICE, speed: 1.4, up: 1.1, size: 0.09, life: 0.35, gravity: 8 });
    });
  }
  foe(sim, e, dt, t) {
    const { view } = this, v = view.beasts.get(e.id);
    if (!v || e.frozen > 0) return;
    if (!v.mirrored) (v.mirrored = true), reflect(v.group);
    const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    if (e.type !== 'grinder') {
      if ((e.braking || Math.abs(e.lean ?? 0) > 0.28) && e.speed > 3 && Math.random() < 0.7) view.puffs.burst(V(e.x, e.y + 0.05, e.z), 2, { color: ICE, dir: V(e.vx, 3, e.vz).normalize(), cone: 0.6, speed: 3.5, up: 1.6, size: 0.1 * Math.max(1, e.r), life: 0.5, gravity: 9, spread: e.r * 0.4 });
      if (e.type === 'checker' && e.state === 'charge' && Math.random() < 0.8) view.puffs.burst(V(e.x - fx * 1.2, e.y + 0.1, e.z - fz * 1.2), 2, { color: ICE, speed: 2.4, up: 3, size: 0.14, life: 0.6, gravity: 9, spread: 0.4 });
      if (e.type === 'goalie' && e.state === 'sprawl') view.puffs.burst(V(e.x + fx * 1.6, e.y + 0.1, e.z + fz * 1.6), 5, { color: ICE, dir: V(fx, 0.6, fz), cone: 0.7, speed: 5, up: 3, size: 0.16, life: 0.7, gravity: 9, spread: 0.9 });
      return;
    }
    if (!(v instanceof GrinderView)) return;
    const rev = e.state === 'rev', run = e.state === 'charge', tired = e.state === 'tired', angry = e.hp < e.maxHp * 0.5;
    for (const x of [-1, 1]) {
      if (Math.random() > (rev || run ? 0.95 : tired ? 0.35 : 0.4)) continue;
      const at = v.pipe(x, V());
      view.puffs.burst(at, 1, { wisp: true, color: rev || run ? '#17181f' : angry ? '#2a2b35' : '#5a5b68', speed: 0.8, up: rev || run ? 4.5 : 1.8, size: rev || run ? 0.7 : 0.45, life: 1.3, gravity: -1.2, drag: 1.4, alpha: 0.6, grow: 2.4 });
      if ((rev || run) && Math.random() < 0.55) view.sparks.burst(at, 2, { color: '#ff7a2a', power: 5, speed: 2, up: 7, size: 0.16, life: 0.28, gravity: -2 });
    }
    // The drum chews at the ice in front, and the water runs out behind.
    if (!tired && e.state !== 'rear') {
      const at = V(e.x + fx * 2.9, e.y + 0.15, e.z + fz * 2.9), n = run || e.state === 'donut' ? 5 : e.speed > 2 ? 2 : 1;
      view.puffs.burst(at, n, { color: ICE, dir: V(fx * 0.4, 1, fz * 0.4), cone: 0.8, speed: run ? 7 : 3, up: run ? 5 : 2, size: 0.17, life: 0.7, gravity: 10, spread: 1.1 });
      if (run && Math.random() < 0.6) view.sparks.burst(at, 3, { color: '#ffc070', power: 5, speed: 8, up: 4, size: 0.08, life: 0.4, spread: 1 });
    }
    if (run || rev) view.shake = Math.max(view.shake, run ? 0.42 : 0.28);
    if (e.state === 'donut') view.shake = Math.max(view.shake, 0.3);
    if (tired) {
      if (Math.random() < 0.7) view.puffs.burst(V(e.x + fx * 1.4, e.y + 2.6, e.z + fz * 1.4), 1, { wisp: true, color: '#e9edf4', speed: 1, up: 3.2, size: 0.8, life: 1.4, gravity: -1.2, drag: 1.2, alpha: 0.45, grow: 2.2, spread: 0.9 });
    }
    this.chug -= dt;
    if (this.chug <= 0) {
      this.chug = rev ? 0.075 : run ? 0.06 : tired ? 0.42 : 0.17;
      view.audio.play('chug', { k: rev || run ? 1 : 0.5, pan: clamp((e.x - sim.player.x) / 18, -0.8, 0.8), far: clamp((Math.hypot(e.x - sim.player.x, e.z - sim.player.z) - 8) / 60, 0, 0.8) });
    }
  }
  /** The machine shakes itself to bits, and its driver leaves by the roof. True while this is how he goes. */
  dying(d, dt, t) {
    if (!(d.view instanceof GrinderView)) return false;
    const { view } = this, q = d.view.group, b = d.view.rig.bones, k = d.t / d.life;
    const wild = Math.min(1, d.t * 1.4) * (1 - step(k, 0.7, 0.8));
    q.rotation.set(wild * 0.05 * Math.sin(t * 60), (d.spin = (d.spin ?? q.rotation.y) + dt * 5 * wild), wild * 0.07 * Math.sin(t * 49));
    b.jaw.rotation.x = 0.9;
    b.drum.rotation.x += dt * 30 * wild;
    // One wheel after another comes off and rolls away.
    ['wFL', 'wBR', 'wFR', 'wBL'].forEach((n, i) => {
      const s = d.t - 0.5 - i * 0.35;
      if (s <= 0) return;
      const h = b[n].userData.home, o = Math.sign(h.x);
      b[n].position.set(h.x + o * s * 6, h.y + Math.abs(Math.sin(s * 6)) * Math.exp(-s * 2.5) * 1.4, h.z + s * 2);
      b[n].rotation.set(s * 9, 0, o * Math.min(H, Math.max(0, s - 0.9) * 2));
    });
    if (d.t > 1.5 && !d.out) (d.out = true), view.audio.play('sproing'), view.explode(b.driver.getWorldPosition(V()), 1.4);
    if (d.out) {
      const s = d.t - 1.5;
      b.driver.position.copy(b.driver.userData.home).y += 15 * s - 5.5 * s * s;
      b.driver.position.z -= s * 5;
      b.driver.rotation.set(-s * 7, s * 3, 0);
    }
    if (k > 0.7) {
      if (!d.gone) {
        d.gone = true;
        view.explode(q.position.clone().setY(q.position.y + 1.5), 3);
        view.env.shards.burst(q.position.x, q.position.y, q.position.z, 60, { spread: 2.6, height: 1.6, size: 0.8, speed: 9, up: 11 });
        view.boom(q.position.clone().setY(3), 90, '#ff8a3c');
        view.shake = Math.max(view.shake, 1.6);
        view.audio.play('slam');
      }
      // What's left goes through the ice.
      q.position.y = d.y - (k - 0.7) * 11;
      q.rotation.x = (k - 0.7) * 1.6;
    }
    return true;
  }

  // ── What happens ────────────────────────────────────────────────────────
  handle(ev, sim, hud) {
    if (!this.on) return false;
    const { view } = this, a = view.audio, p = sim.player, bump = (k) => (view.shake = Math.max(view.shake, k)), at = V(ev.x ?? p.x, ev.y ?? p.y, ev.z ?? p.z), touch = document.body.classList.contains('touch');
    const chips = (q, n, o = {}) => view.puffs.burst(q, n, { color: ICE, speed: 5, up: 4, size: 0.15, life: 0.75, gravity: 10, spread: 0.4, ...o });
    switch (ev.type) {
      case 'pickup':
        if (ev.gear === 'skates') {
          hud.banner('Jet skates!', 'Give him a moment with the laces');
          a.play('pickup');
          view.bear.limbs = null;
          this.body = Math.PI;
          return true;
        }
        if (ev.weapon !== 'stick') return false;
        hud.banner('Hockey stick', touch ? 'Hold Fire to draw back, let go to shoot' : 'Hold to draw it back, let go to shoot. Pucks bounce!');
        view.sparks.burst(at.setY(p.y + 1.4), 40, { color: '#7fe0ff', power: 4, speed: 6, up: 4, size: 0.1, life: 0.8 });
        a.play('pickup');
        return true;
      case 'laced':
        hud.banner('And he\'s off!', touch ? 'Hold Dash to burn the jets. Jump in the air to spin' : 'Hold Shift to burn the jets. Space in the air to spin');
        a.play('jetskate', { big: true });
        chips(at.setY(p.y + 0.1), 40, { speed: 6 });
        bump(0.5);
        return true;
      case 'ignite': {
        a.play('jetskate', { big: true, gold: ev.gold });
        const h = p.sk.heading, dir = V(-Math.sin(h), 0.3, -Math.cos(h));
        view.sparks.burst(V(p.x, p.y + 0.3, p.z), 50, { color: ev.gold ? GOLD : '#ffb060', power: 6, speed: 13, up: 2, size: 0.1, life: 0.6, dir, cone: 0.5 });
        if (p.grounded) chips(V(p.x, p.y + 0.1, p.z), 34, { dir, cone: 0.6, speed: 9 });
        view.rings.add(p.x, p.y + 0.1, p.z, 4.6, 0.35, ev.gold ? GOLD : '#9fdcff');
        bump(0.55);
        return true;
      }
      case 'flameout': a.play('sputter'); if (!this.told) (this.told = true), hud.banner('Out of puff', 'Let go for a moment and the jets fill up'); return true;
      case 'takeoff': a.play('whoosh'); chips(at.setY(p.y + 0.05), 26, { speed: 6 }); return true;
      case 'jetRing':
        view.env.course.take('ring', ev.id);
        a.play('jetRing', { n: ev.n });
        view.sparks.burst(V(ev.x, ev.y, ev.z), 60, { color: '#8fd4ff', power: 5, speed: 12, up: 2, size: 0.12, life: 0.7, spread: 2.4 });
        bump(0.4);
        if (ev.n === ev.of) hud.trick('Every single ring!', 1000);
        return true;
      case 'starlet':
        view.env.course.take('star', ev.id);
        a.play('pearl', { n: ev.n });
        view.sparks.burst(V(ev.x, ev.y, ev.z), 12, { color: GOLD, power: 4, speed: 5, up: 2, size: 0.1, life: 0.5 });
        return true;
      case 'burstIce': a.play('iceStop', { k: 1 }); chips(at.clone(), 40, { speed: 11, up: 6 }); bump(0.8); return true;
      case 'turbo': {
        a.play('jetskate', { gold: ev.gold });
        const h = p.sk.heading, dir = V(-Math.sin(h), 0.35, -Math.cos(h));
        chips(V(p.x, p.y + 0.1, p.z), 26, { dir, cone: 0.5, speed: 7 });
        view.sparks.burst(V(p.x, p.y + 0.3, p.z), 26, { color: ev.gold ? GOLD : '#ffb060', power: 5, speed: 9, up: 2, size: 0.09, life: 0.45, dir, cone: 0.5 });
        view.rings.add(p.x, p.y + 0.1, p.z, 3.2, 0.3, ev.gold ? GOLD : '#9fdcff');
        bump(0.35);
        return true;
      }
      case 'hockeyStop': a.play('iceStop', { k: clamp(ev.v / 14, 0.3, 1) }); if (ev.v > 9) bump(0.25); return true;
      case 'jump':
        chips(at.setY(p.y + 0.05), 16, { speed: 3.4 });
        a.play('jumpOff', { spin: ev.spin });
        return true;
      case 'tighter': a.play('whirl', { n: ev.turns }); return true;
      case 'touchdown':
        chips(at.setY(p.y + 0.05), 12 + ev.turns * 12 + Math.min(40, (ev.air ?? 0) * 18), { speed: 3.5 + ev.turns * 1.4 + (ev.air ?? 0) * 1.5 });
        a.play('bladeLand', { k: 0.5 + ev.turns * 0.2 });
        if (ev.turns) {
          this.landed = 1;
          view.rings.add(p.x, p.y + 0.08, p.z, SKATE.landReach + 0.6, 0.45, sim.gold > 0 ? GOLD : '#a8e2ff', 'wave', 0.7);
          bump(0.14 + ev.turns * 0.1);
        } else bump(0.12);
        return true;
      case 'boards':
        view.env.shards.burst(ev.x, ev.y + 0.6, ev.z, 8, { spread: 0.5, height: 0.8, size: 0.24, speed: 4, up: 4 });
        chips(at.setY(at.y + 0.7), 22, { speed: 5 });
        a.play('boards', { k: clamp(ev.v / 20, 0.35, 1) });
        bump(clamp(ev.v / 24, 0.2, 0.8));
        if (ev.id === undefined) view.bear.trigger('hurt');
        return true;
      case 'check':
        view.sparks.burst(at, 34, { color: '#ffe2a8', power: 5, speed: 11, up: 4, size: 0.1, life: 0.45 });
        chips(at, 18, { speed: 7 });
        view.rings.add(ev.x, p.y + 0.1, ev.z, 3.6, 0.3, '#ffe2a8');
        a.play('boards', { k: 1, hit: true });
        view.freeze = Math.max(view.freeze, ev.big ? 0.1 : 0.06);
        bump(ev.big ? 1 : 0.6);
        if (!ev.on && !ev.big) hud.trick('Body check!', 0);
        return true;
      case 'pirouette': a.play('whirl', { long: true }); return true;
      case 'bladeRing':
        view.rings.add(ev.x, ev.y + 0.9, ev.z, SKATE.pirReach, 0.26, sim.gold > 0 ? GOLD : '#bfeaff');
        chips(V(ev.x, ev.y + 0.08, ev.z), 16, { speed: 6, up: 2 });
        if (ev.hits) a.play('claw'), bump(0.3);
        return true;
      case 'windStick': a.play('windUp'); return true;
      case 'slapshot':
        a.play('slapshot', { k: ev.power });
        chips(at, 10 + ev.power * 16, { dir: V(Math.sin(ev.yaw), 0.5, Math.cos(ev.yaw)), cone: 0.5, speed: 5 + ev.power * 5 });
        view.sparks.burst(at, 6 + ev.power * 22, { color: '#9fe8ff', power: 5, speed: 6 + ev.power * 9, up: 2, size: 0.09, life: 0.35, dir: V(Math.sin(ev.yaw), 0.2, Math.cos(ev.yaw)), cone: 0.5 });
        if (ev.own) bump(0.08 + ev.power * 0.36);
        if (ev.power > 0.9) view.rings.add(ev.x, ev.y + 0.05, ev.z, 2.4, 0.22, '#9fe8ff');
        return true;
      case 'ricochet':
        a.play('puck', { k: 0.8 });
        view.sparks.burst(at, 12, { color: '#9fe8ff', power: 4, speed: 6, up: 3, size: 0.08, life: 0.35 });
        chips(at, 5, { speed: 3 });
        return true;
      case 'puckGone': view.sparks.burst(at, 8, { color: '#9fe8ff', power: 3, speed: 3, up: 2, size: 0.08, life: 0.35 }); return true;
      case 'goal': {
        view.env.goal.score();
        a.play('goalHorn');
        a.play('crowd', { big: true });
        hud.banner(ev.live ? ['GOAL!', 'GOAL! Two!', 'HAT TRICK!'][Math.min(2, ev.n - 1)] : 'GOAL!', ev.live && ev.n < 3 ? 'He didn\'t like that' : '');
        this.cheer = 0;
        for (let i = 0; i < 5; i++) {
          const q = V(ev.x + (i - 2) * 2.2, ev.y + 4.5 + Math.random() * 2.4, ev.z - 1);
          view.sparks.burst(q, 26, { color: [GOLD, '#ff5a6a', '#7fe0ff', '#ffffff', '#9dff9a'][i], power: 3.4, speed: 9, up: 2, size: 0.12, life: 1.3, gravity: 4, drag: 1.4 });
        }
        bump(0.7);
        view.freeze = Math.max(view.freeze, 0.06);
        return true;
      }
      case 'save':
        a.play('boards', { k: 0.5 });
        view.sparks.burst(at.setY(at.y + 1), 14, { color: '#ffffff', power: 3, speed: 5, up: 3, size: 0.09, life: 0.4 });
        hud.trick('Saved!', 0);
        return true;
      case 'perfect':
        hud.banner('10.0  10.0  10.0', 'Perfect! Golden skates');
        a.play('perfect');
        a.play('crowd', { big: true });
        view.sparks.burst(V(p.x, p.y + 1.4, p.z), 90, { color: GOLD, power: 5, speed: 9, up: 6, size: 0.12, life: 1.3, gravity: 3, drag: 1.3 });
        view.rings.add(p.x, p.y + 0.1, p.z, 9, 0.8, GOLD, 'wave', 0.9);
        return true;
      case 'slick': return true;
      case 'rev': a.play('revUp'); hud.trick('Make him hit the wall!', 0); return true;
      case 'grind': a.play('grinder'); bump(0.7); return true;
      case 'crunch':
        a.play('boards', { k: 1 });
        a.play('crunchMetal');
        view.env.shards.burst(ev.x, ev.y + 0.6, ev.z, 46, { spread: 1.8, height: 2, size: 0.6, speed: 8, up: 9 });
        view.sparks.burst(V(ev.x, ev.y + 1.2, ev.z), 60, { color: '#ffc070', power: 5, speed: 12, up: 5, size: 0.1, life: 0.7 });
        view.freeze = Math.max(view.freeze, 0.1);
        bump(1.3);
        hud.trick('He\'s stuck! Now!', 0);
        return true;
      case 'blow':
        a.play('snowblow');
        view.puffs.burst(at, 16, { wet: true, color: '#f4f9ff', dir: V(Math.sin(ev.yaw), 0.25, Math.cos(ev.yaw)), cone: 0.35, speed: 11, up: 1, size: 0.34, life: 0.8, gravity: 5, alpha: 0.6, grow: 1.5 });
        return true;
      case 'iceSlam':
        a.play('slam');
        a.play('iceGroan');
        view.rings.add(ev.x, ev.y + 0.08, ev.z, ev.r, ev.time, '#c8f0ff', 'wave', 1);
        view.env.shards.burst(ev.x, ev.y, ev.z, 40, { spread: 2, height: 0.4, size: 0.6, speed: 7, up: 10 });
        chips(V(ev.x, ev.y + 0.2, ev.z), 70, { speed: 10, up: 8, size: 0.24, spread: 1.6 });
        bump(1.4);
        return true;
      case 'dizzy': a.play('crunchMetal', { soft: true }); hud.trick('He\'s dizzy!', 0); return true;
      case 'enrage': hud.banner(ev.title ?? 'He\'s blown a gasket!', ev.text ?? ''); a.play('grinder'); view.explode(V(at.x, at.y + 3, at.z), 1.2); bump(0.8); return true;
      case 'windup':
        if (ev.kind === 'winger') return a.play('squawk'), true;
        if (ev.kind === 'checker') return a.play('growl', { pitch: 1.1 }), true;
        if (ev.kind === 'goalie') return a.play('growl', { pitch: 0.72 }), true;
        if (ev.kind === 'grinder') return a.play('revUp', { short: true }), true;
        return false;
      case 'lunge': chips(at.setY(LAKE_Y + 0.1), 20, { speed: 5 }); a.play('iceStop', { k: 0.6 }); return true;
      case 'bolt':
        if (ev.kind !== 'puck') return false;
        a.play('slapshot', { k: 0.5 });
        view.sparks.burst(at, 10, { color: '#ff8a5a', power: 4, speed: 5, up: 1, size: 0.09, life: 0.3 });
        chips(at, 8, { speed: 3.5 });
        return true;
      case 'boltHit':
        if (ev.kind !== 'puck') return false;
        a.play('puck', { k: 0.5 });
        view.sparks.burst(at, 8, { color: '#ff8a5a', power: 4, speed: 5, up: 2, size: 0.08, life: 0.3 });
        return true;
      case 'iceBreak': {
        if (ev.look !== 'hut' && ev.look !== 'snowman') return false;
        // Boards and snow, not ice.
        const mid = V(ev.x, LAKE_Y + 1.2, ev.z);
        view.puffs.burst(mid, 46, { color: '#f4f9ff', speed: 6, up: 7, size: 0.3, life: 1, gravity: 12, spread: 1 });
        view.puffs.burst(mid, 10, { wet: true, color: '#eef5fd', speed: 3, up: 2, size: 0.8, life: 1.1, gravity: 2, alpha: 0.6, grow: 1.5, spread: 0.9 });
        if (ev.look === 'hut') {
          for (const c of ['#a8362c', '#2c6a8c', '#6d4a2f']) view.puffs.burst(mid, 16, { color: c, speed: 8, up: 9, size: 0.24, life: 1.2, gravity: 14, spread: 1 });
          view.sparks.burst(mid, 30, { color: '#ffb45a', power: 4, speed: 7, up: 5, size: 0.1, life: 0.9 });
        }
        a.play(ev.look === 'hut' ? 'timber' : 'land');
        a.play('snowhit', { big: true });
        bump(0.55);
        return true;
      }
      case 'cleared': a.play('crowd', { big: true }); return false;
      case 'encounter': if (ev.id === 'grinder') { hud.banner(ev.title, ev.objective); a.play('grinder'); return true; } a.play('whistleBlow'); return false;
      case 'death': if (ev.kind === 'grinder') a.play('crunchMetal'); return false;
    }
    return false;
  }
}
