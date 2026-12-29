// Everything you see of the jet suit in use: him in it, the four jets, the trails, the camera that flies with him, and
// the frost that comes back at him. One of these belongs to the GameView and does nothing outside the jet level.
import * as THREE from 'three';
import { landHeight } from '../sim/world.js';
import { DRAGON, JETS } from '../sim/tuning.js';
import { JET_MID } from '../sim/jets.js';
import { Flare, Plume, Ribbons } from './flames.js';
import { jetPose, suitStage } from './jetpose.js';
import { JetSuit } from './jetsuit.js';
import { faceted } from './arctic.js';
import { shared } from './materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, lerp, smoothstep: step } = THREE.MathUtils;
const NAMES = ['armL', 'armR', 'legL', 'legR'];
const FROST = '#9fe6ff', FIRE = '#ff9a4a', CLOUD = '#e6c4d6';
/** After he lands: how long he stays down on one knee, and how long he takes to get up. */
const KNEEL = 0.8, RISE = 0.5;
const BALLS = 28;
const touch = () => document.body.classList.contains('touch');

/** A splinter ball of ice. */
function burr() {
  const g = new THREE.IcosahedronGeometry(0.2, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) for (let k = 0; k < 3; k++) {
    const v = V().fromBufferAttribute(p, i + k), tip = Math.abs(Math.sin(v.x * 91.7 + v.y * 47.3 + v.z * 73.1)) > 0.62 ? 1.75 : 0.85;
    v.multiplyScalar(tip);
    p.setXYZ(i + k, v.x, v.y, v.z);
  }
  return faceted(g);
}

export class JetFlight {
  constructor(view) {
    this.view = view;
    this.on = false;
    this.suit = new JetSuit(view.bear);
    this.root = new THREE.Group();
    this.plumes = NAMES.map(() => new Plume());
    this.flares = NAMES.map(() => new Flare());
    this.trails = new Ribbons(4);
    this.vapour = new Ribbons(2, { life: 1.1, color: '#d8f0ff', hot: '#9fd8ff' });
    this.breath = new Plume({ core: '#f2fcff', body: '#6fc6ff', edge: '#8a9cff', cold: true });
    this.maw = new Flare('#8fdcff');
    this.balls = new THREE.InstancedMesh(burr(), new THREE.MeshStandardMaterial({ color: '#dff6ff', emissive: '#4fb8ee', emissiveIntensity: 1.1, roughness: 0.15, flatShading: true }), BALLS);
    this.balls.frustumCulled = false;
    this.root.add(this.suit.spare, this.trails.mesh, this.vapour.mesh, this.breath.mesh, this.maw.mesh, this.balls);
    for (const o of [...this.plumes, ...this.flares]) this.root.add(o.mesh);
    view.scene.add(this.root);
    this.reset();
    this.root.visible = false;
  }
  set(level) {
    this.on = !!level.jets;
    this.root.visible = this.on;
    this.reset();
  }
  reset() {
    Object.assign(this, { fire: 0, blast: 0, punch: 0, down: null, jet: null, still: true, frost: null, fell: 0 });
    this.suit.show(false);
    this.suit.spare.visible = false;
    this.trails.clear();
    this.vapour.clear();
    this.vapour.update(0, null, this.view.stage.camera);
    this.lurk = this.over = 0;
    this.last = null;
    this.trails.update(0, null, this.view.stage.camera);
    for (const o of [...this.plumes, ...this.flares, this.breath, this.maw]) o.mesh.visible = false;
    this.balls.count = 0;
    this.camDir = null;
    this.view.scarf.group.visible = this.view.helmet.visible;
  }

  // ── Him ─────────────────────────────────────────────────────────────────
  /** Dress him, put him in the air and say how to hold his limbs. Null when he is just walking. */
  pose(sim, dt) {
    if (!this.on) return null;
    const p = sim.player, { view } = this, g = view.bear.group, t = this.time = shared.uTime.value;
    this.dress(sim, t);
    if (p.jets) this.down = null;
    else if (this.down !== null) this.down += dt;
    // Up off his knee sooner if he's told to go.
    if (this.down > 0.35 && Math.hypot(p.vx, p.vz) > 1) this.down = Math.max(this.down, KNEEL);
    if (!p.jets && (this.down === null || this.down > KNEEL + RISE)) {
      this.jet = null;
      return null;
    }
    const flying = p.jets, tk = flying ? suitStage(p.takeoff) : { suit: 0, lit: 0 }, land = flying ? (p.landing ? p.landing.t / JETS.land : 0) : 1;
    this.fire = damp(this.fire, p.firing && flying ? 1 : 0, p.firing ? 20 : 7, dt);
    this.blast = damp(this.blast, view.blastT > 0.05 && flying ? 1 : 0, view.blastT > 0.05 ? 26 : 7, dt);
    this.punch = damp(this.punch, p.punch > 0 ? 1 : 0, p.punch > 0 ? 24 : 6, dt);
    const s = Math.sin(p.heading), c = Math.cos(p.heading), kneel = flying ? step(land, 0.9, 1) * 0.7 : 1;
    const q = jetPose({
      t, hover: p.hover, sx: p.sx, sy: p.sy, burn: p.burn * (flying ? 1 : 0), boost: Math.min(1, (p.boost || 0) / 0.4), punch: this.punch, roll: p.roll || 0, rollDir: p.rollDir ?? 1,
      fire: this.fire, blast: this.blast, land: step(land, 0.12, 0.6), kneel, suit: tk.suit, forth: (p.vx * s + p.vz * c) * p.hover, tumble: this.loose = damp(this.loose ?? 0, p.knock > JETS.knock * 0.3 ? 1 : 0, p.knock > 0 ? 22 : 7, dt),
    });
    // The way he's really going tips him as well: nose up in a climb, straight at it in a punch.
    const path = flying && !p.grounded ? Math.atan2(p.vy, Math.max(8, Math.hypot(p.vx, p.vz))) * (1 - p.hover * (1 - this.punch)) * (1 - tk.suit) * (1 - step(land, 0, 0.3)) : 0;
    this.path = damp(this.path ?? 0, path, 10, dt);
    const weight = flying ? 1 : 1 - step(this.down, KNEEL, KNEEL + RISE);
    const pitch = (q.pitch - this.path * 0.85) * weight, pivot = JET_MID * (1 - kneel);
    _q.setFromAxisAngle(Y, p.heading).multiply(_r.setFromAxisAngle(Z, q.bank * weight)).multiply(_r.setFromAxisAngle(X, pitch));
    if (p.knock > 0) {
      // Thrown back off a wall: once round backwards, and right way up by the time the jets catch.
      const k = 1 - p.knock / JETS.knock, e = 1 - (1 - k) ** 2.2;
      _q.multiply(_r.setFromAxisAngle(X, -Math.PI * 2 * e)).multiply(_r.setFromAxisAngle(Z, p.knockDir * 0.7 * Math.sin(Math.PI * k)));
    }
    const shiver = tk.suit * p.burn * 0.012 + this.punch * 0.01;
    g.position.set(p.x + Math.sin(t * 83) * shiver, p.y + pivot + Math.sin(t * 71) * shiver, p.z).add(_v.set(0, -pivot, 0).applyQuaternion(_q));
    // Hanging there he bobs, never quite still.
    if (flying && !p.grounded) g.position.y += Math.sin(t * 1.9) * 0.09 * p.hover * (1 - land);
    g.quaternion.copy(_q);
    // Out of fight: the jets cough, and he tumbles away down into the cloud.
    const was = this.fell;
    this.fell = sim.phase === 'dead' && flying ? was + dt : 0;
    if (this.fell) {
      const f = this.fell, drop = 5.5 * f * f + f * 0.8, y = p.y + JET_MID - drop;
      _q.multiply(_r.setFromAxisAngle(X, f * 2.6)).multiply(_r.setFromAxisAngle(Z, f * 1.7));
      g.position.set(p.x + p.vx * f * 0.25, y, p.z + p.vz * f * 0.35).add(_v.set(0, -JET_MID, 0).applyQuaternion(_q));
      g.quaternion.copy(_q);
      if (!this.sunk && y < 0.3) this.plume(g.position, 1.7, 70);
      this.sunk = y < 0.3;
    } else this.sunk = false;
    this.jet = q.jet;
    this.tilt = q.pitch;
    const mid = V(p.x, p.y + JET_MID, p.z), ahead = V(s, 0, c);
    const at = (to) => (to && Number.isFinite(to.x) ? V(to.x, to.y ?? mid.y, to.z).sub(mid).normalize() : ahead.clone());
    this.aim = p.firing && p.beamEnd ? at(p.beamEnd) : (this.aim ?? ahead);
    if (view.blastT > 0.05) this.aimL = at(view.blastEnd);
    this.flying = flying;
    return { pose: { ...q, lift: q.lift - this.path * 0.85 }, weight, fire: this.fire * (1 - this.punch), blast: this.blast * (1 - this.punch), aim: this.aim, aimL: this.aimL ?? ahead, hover: p.hover, burn: p.burn, sharp: Math.max(this.punch, p.roll > 0 ? 0.6 : 0), shout: this.punch };
  }
  /** Which pieces are on him, which are still on the stand, and which are on their way over. */
  dress(sim, t) {
    const p = sim.player, { suit, view } = this, board = sim.pickups.find((o) => o.board), donning = p.jets && p.takeoff < JETS.suit;
    const n = donning ? JETS.clamps.filter((at) => p.takeoff >= at).length - 1 : board ? -1 : 9;
    suit.show(n >= 0, n);
    const worn = n >= 3;
    view.bear.helmeted = worn;
    view.scarf.group.visible = worn;
    suit.spare.visible = !!board || donning;
    if (board) {
      this.stood = { x: board.x, y: Math.max(0, landHeight(sim.level, board.x, board.z)) + 0.42 + Math.sin(t * 1.4) * 0.07, z: board.z, a: Math.PI + Math.sin(t * 0.5) * 0.7 };
      suit.spare.position.copy(this.stood);
      suit.spare.rotation.y = this.stood.a;
      if (Math.random() < 0.3) view.sparks.burst(V(board.x, this.stood.y - 0.2, board.z), 1, { color: '#6fe0ff', power: 3, speed: 0.6, up: 2.6, size: 0.07, life: 1, spread: 1.2, gravity: 0 });
    }
    if (!suit.spare.visible) return;
    suit.spare.updateMatrixWorld(true);
    view.bear.group.updateWorldMatrix(true, true);
    for (const { ghost, mesh, clamp: c, bone } of suit.parts) {
      const at = JETS.clamps[c], k = donning ? clamp((p.takeoff - at + 0.36) / 0.36, 0, 1) : 0;
      ghost.visible = k < 1;
      ghost.position.set(0, 0, 0);
      ghost.quaternion.identity();
      if (k <= 0) continue;
      // Along a curve, tumbling a little, and then snap.
      const e = k * k * (3 - 2 * k), side = bone.endsWith('L') ? 1 : bone.endsWith('R') ? -1 : 0;
      _m.copy(suit.spare.matrixWorld).invert().multiply(mesh.matrixWorld).decompose(_v, _q, _w);
      const arc = Math.sin(Math.PI * e);
      ghost.position.copy(_v).multiplyScalar(e).add(_w.set(side * 0.9 * arc, 0.5 * arc, side ? 0 : -1.1 * arc));
      ghost.quaternion.slerp(_q, e).multiply(_r.setFromAxisAngle(Y, arc * side * 1.2));
    }
  }

  // ── Fire ────────────────────────────────────────────────────────────────
  /** Once he's been posed: the jets, the light they throw, what they stir up, and his scarf. */
  burn(sim, dt, rawDt) {
    if (!this.on) return;
    const p = sim.player, { view, suit } = this, cam = view.stage.camera, t = shared.uTime.value, jet = this.jet, lit = !p.jets ? 0 : this.fell ? (this.fell < 0.9 && Math.sin(t * 47) > 0.3 ? 0.6 : 0) : suitStage(p.takeoff).lit;
    const speed = Math.hypot(p.vx, p.vy, p.vz), fast = Math.max(this.punch, clamp((p.boost || 0) / 0.3, 0, 1), p.roll > 0 ? 0.7 : 0);
    // Before they catch, they cough.
    const cough = p.jets && !lit && p.takeoff > JETS.catch - 0.45 && Math.sin(p.takeoff * 61) > 0.55 ? 0.35 : 0;
    const heads = [], mean = V();
    const powers = {};
    NAMES.forEach((name, i) => {
      const k = powers[name] = jet && p.jets ? Math.max(jet[name] * lit, cough * (i > 1 ? 1 : 0.5)) : 0, r = suit.jets[name].r;
      const at = _a, dir = suit.blow(name, at, _b);
      // The flame is left behind a little by a jet that's moving.
      dir.addScaledVector(_c.set(p.vx, p.vy, p.vz), -0.011).normalize();
      let len = (0.55 + 1.55 * k + fast * 0.9 * Math.min(1, k)) * (r / 0.15) * (0.94 + 0.12 * Math.random());
      const floor = p.grounded || p.takeoff < JETS.suit + 0.8 || p.landing ? landHeight(sim.level, at.x, at.z) : -99;
      if (dir.y < -0.2 && at.y + dir.y * len < floor + 0.05) {
        // Flat against the ground: it splashes out sideways and blows the snow away.
        const reach = Math.max(0.05, (at.y - floor) / -dir.y);
        if (k > 0.2) this.scour(V(at.x + dir.x * reach, floor, at.z + dir.z * reach), k * (1 - reach / len), dt);
        len = Math.max(0.12, reach);
      }
      this.plumes[i].set(at, dir, len, r * (3.1 + 0.7 * k), k > 0.03 ? 0.3 + k * 0.7 : 0, cam);
      const look = Math.max(0, _c.copy(cam.position).sub(at).normalize().dot(dir));
      this.flares[i].set(_c.copy(at).addScaledVector(dir, 0.08), r * (5 + 6 * k), k * (0.13 + 0.22 * look * look));
      heads.push({ x: at.x + dir.x * len * 0.7, y: at.y + dir.y * len * 0.7, z: at.z + dir.z * len * 0.7, k: k > 0.05 && !p.grounded ? Math.min(1, k) * lerp(0.34 * clamp(speed / 14, 0, 1), 1, fast) * (i > 1 ? 1 : 0.8) : 0 });
      mean.addScaledVector(dir, k * 0.25);
      if (k > 0.9 && Math.random() < dt * 26 * k) view.sparks.burst(at, 1, { color: FIRE, power: 4, speed: 7, size: 0.05, life: 0.35, gravity: 3, dir: dir.clone(), cone: 0.25 });
    });
    suit.burn(powers);
    this.trails.update(dt, heads, cam, 0.13 + fast * 0.05);
    this.trails.mat.uniforms.uHot.value.set(FIRE).lerp(_col.set('#7fc4ff'), 1 - fast);
    const hot = p.jets ? p.burn * lit : 0, l = view.env.jetLight;
    l.position.set(p.x, p.y + JET_MID, p.z).addScaledVector(mean, 1.5);
    l.color.set('#9cc8ff').lerp(_col.set('#ffb070'), fast * 0.7);
    l.intensity = hot * 17 * (0.88 + 0.16 * Math.sin(t * 43) + 0.1 * Math.sin(t * 71));
    // Flaps: open to brake, and one against the other to turn.
    this.brake = damp(this.brake ?? 0, p.jets ? (p.landing ? 1 : p.hover * 0.35 + Math.max(0, -(p.sy ?? 0)) * 0.15) : 0, 6, dt);
    suit.work(this.brake * (1 - fast), (p.sx || 0) * (p.jets ? 1 : 0), 1.6 + hot * 1.2 + Math.sin(t * 5) * 0.3);
    const flat = p.jets ? clamp(this.tilt ?? 0, 0, 1.4) : 0;
    if (view.scarf.group.visible) view.scarf.update(rawDt, t, p.jets ? clamp(0.3 + speed / 26, 0, 1) : 0.08, flat);
    view.heat = damp(view.heat ?? 0, fast * 0.14, 6, dt);
    view.stage.grade.uniforms.uHeat.value = view.heat;
    if (!p.jets || p.grounded) return;
    view.shake = Math.max(view.shake, this.punch * 0.42, p.boost > 0 ? 0.24 : 0, 1 - step(p.takeoff, JETS.suit, JETS.suit + 1) > 0 ? 0.35 * (1 - step(p.takeoff, JETS.suit, JETS.suit + 1)) : 0);
    this.rush(p, speed, fast, dt);
  }
  /** Snow and steam driven out along the ground from under a jet. */
  scour(at, k, dt) {
    const { puffs, sparks } = this.view;
    if (Math.random() < dt * 60 * k) {
      const a = Math.random() * Math.PI * 2, out = V(Math.cos(a), 0.12, Math.sin(a));
      puffs.burst(at, 1, { wisp: true, color: '#f3ecf4', speed: 7 * k + 2, cone: 0.15, dir: out, up: 0.6, size: 0.6 + k * 0.5, life: 1, drag: 2, gravity: -0.4, alpha: 0.5, grow: 3 });
      puffs.burst(at, 2, { color: '#ffffff', speed: 5 * k + 1, cone: 0.3, dir: out, up: 2, size: 0.09, life: 0.5, gravity: 8 });
    }
    if (Math.random() < dt * 20 * k) sparks.burst(at, 1, { color: FIRE, power: 4, speed: 5, up: 2, size: 0.05, life: 0.3, gravity: 6 });
  }
  /** The air going by: glints of ice, streaks when he's flat out, and cloud torn up when he skims it. */
  rush(p, speed, fast, dt) {
    const { view } = this, d = _a.set(p.vx, p.vy, p.vz).divideScalar(speed || 1), back = d.clone().multiplyScalar(-1);
    if (speed > 9 && Math.random() < dt * (14 + fast * 70)) {
      const side = V(d.z, 0, -d.x), a = Math.random() * Math.PI * 2, r = 1.8 + Math.random() * 4.5;
      const at = V(p.x, p.y + JET_MID, p.z).addScaledVector(d, 9 + Math.random() * 8).addScaledVector(side, Math.cos(a) * r).add(_c.set(0, Math.sin(a) * r, 0));
      view.sparks.burst(at, 1, { color: '#dcecff', power: 1.4 + fast, speed: 14 + fast * 20, cone: 0, dir: back, up: 0, size: 0.035 + fast * 0.02, life: 0.5, gravity: 0, drag: 0 });
    }
    if (p.y < 3 && speed > 4) {
      const k = clamp(1 - (p.y + 0.4) / 3.4, 0, 1);
      if (Math.random() < dt * 60 * k) for (const s of [-1, 1]) {
        const at = V(p.x - d.x * 0.8 - d.z * s * 0.6, 0.35, p.z - d.z * 0.8 + d.x * s * 0.6);
        view.puffs.burst(at, 1, { wisp: true, color: CLOUD, speed: 2 + 4 * k, cone: 0.3, dir: V(-d.z * s * 0.8, 0.9 * k, d.x * s * 0.8), up: 1.2, size: 0.9 + k * 0.7, life: 1.5, gravity: 1.1, drag: 1.3, alpha: 0.55, grow: 2.4 });
      }
    }
  }
  /** A burst of cloud where something drops into it. */
  plume(at, size, n = 20) {
    const { puffs } = this.view, p = V(at.x, 0.4, at.z);
    puffs.burst(p, Math.min(26, n * 0.35), { wisp: true, color: CLOUD, speed: 3.2 * size, up: 4 * size, size: 1.1 * size, life: 1.8, gravity: 1.4, drag: 1.4, alpha: 0.6, grow: 2, spread: size * 0.8 });
    puffs.burst(p, Math.min(8, n * 0.1), { wisp: true, color: '#c9a2c4', speed: 1.4 * size, up: 1.2, size: 2.2 * size, life: 2.6, gravity: 0.2, drag: 1, alpha: 0.4, grow: 1.6, spread: size });
  }

  // ── Frost ───────────────────────────────────────────────────────────────
  /** What the dragons throw at him: splinter balls with a trail of cold, and Old Winter's breath. */
  foes(sim, dt) {
    if (!this.on) return;
    const { view, balls } = this, cam = view.stage.camera, t = shared.uTime.value, list = sim.bolts.filter((o) => o.frost).slice(0, BALLS);
    balls.count = list.length;
    list.forEach((o, i) => {
      _q.setFromEuler(_e.set(t * 7 + o.id, t * 5 + o.id * 2, 0));
      balls.setMatrixAt(i, _m.compose(_v.set(o.x, o.y, o.z), _q, _w.setScalar(Math.min(1.5, 0.5 + o.t * 6))));
      if (dt > 0) view.sparks.burst(o, 1, { color: '#7fd4ff', power: 1.6, speed: 0.2, up: 0, size: 0.95, life: 0.07, gravity: 0, spread: 0 });
      if (Math.random() < dt * 40) view.puffs.burst(o, 1, { wisp: true, color: '#dff4ff', speed: 0.4, up: 0.2, size: 0.34, life: 0.7, gravity: 0.3, alpha: 0.5, grow: 2 });
    });
    balls.instanceMatrix.needsUpdate = true;

    const boss = sim.enemies.find((e) => e.type === 'dragon' && e.hp > 0), v = boss && view.beasts.get(boss.id);
    this.hunted(sim, boss, v, dt);
    const gulp = boss?.state === 'inhale';
    this.cold = damp(this.cold ?? 0, boss?.beam && !(boss.frozen > 0) ? 1 : 0, boss?.beam ? 14 : 9, dt);
    if (boss && v && (gulp || this.cold > 0.02)) {
      const from = v.mouth(V());
      if (boss.beam) this.line = V(Math.sin(boss.beam.yaw) * Math.cos(boss.beam.pitch), Math.sin(boss.beam.pitch), Math.cos(boss.beam.yaw) * Math.cos(boss.beam.pitch));
      const dir = this.line ?? V(0, 0, 1);
      this.breath.set(from, dir, DRAGON.breathReach * Math.min(1, 0.25 + this.cold), 5.2, this.cold * (0.95 + 0.1 * Math.sin(t * 50)), cam);
      this.maw.set(from, 2 + this.cold * 3 + (gulp ? boss.t * 1.1 : 0), gulp ? Math.min(1, boss.t) * 0.3 : this.cold * 0.55);
      if (gulp && Math.random() < dt * 60) {
        // Snow and cloud drawn in from all round, into his mouth.
        const o = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 3);
        view.sparks.burst(from.clone().add(o), 1, { color: FROST, power: 3, speed: 1, cone: 0, dir: o.multiplyScalar(-1.9), up: 0, size: 0.09, life: 0.5, gravity: 0, drag: 0 });
      }
      if (this.cold > 0.5) {
        view.shake = Math.max(view.shake, 0.3);
        for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) {
          const d = 3 + Math.random() * 30;
          view.puffs.burst(from.clone().addScaledVector(dir, d), 1, { wisp: true, color: '#e8f8ff', speed: 9, cone: 0.16, dir, up: 0.5, size: 0.5 + d * 0.05, life: 0.9, gravity: 0.6, drag: 1.4, alpha: 0.5, grow: 2.4, spread: 0.3 + d * 0.03 });
        }
        if (Math.random() < dt * 40) view.sparks.burst(from.clone().addScaledVector(dir, Math.random() * 28), 1, { color: '#dff8ff', power: 3, speed: 6, dir, cone: 0.5, size: 0.07, life: 0.6, gravity: 4, spread: 0.9 });
      }
    } else {
      this.breath.hide();
      this.maw.mesh.visible = false;
    }
  }

  /** Everything Old Winter stirs up but doesn't throw: air off his wings, the glow when he's under the cloud, his end. */
  hunted(sim, boss, v, dt) {
    const { view } = this, cam = view.stage.camera, t = shared.uTime.value, L = view.env.lurk, st = boss?.state;
    const down = boss && (st === 'under' || (st === 'rise' && boss.hidden) || (st === 'breach' && boss.y < 0)), near = st === 'under' && boss.set;
    this.lurk = damp(this.lurk, down ? (near ? 2.4 : 1.5) : 0, down ? 4 : 6, dt);
    if (L) {
      if (down) L.x = boss.x, L.y = boss.z;
      L.z = near ? 7 - Math.min(1, boss.t - DRAGON.under) * 2.5 : 8.5 + Math.sin(t * 2.4);
      L.w = this.lurk * (0.9 + 0.1 * Math.sin(t * 6));
    }
    if (down && Math.random() < dt * (near ? 70 : 22)) {
      const a = Math.random() * Math.PI * 2, r = near ? 3 + Math.random() * 2 : Math.random() * 5;
      view.puffs.burst(V(boss.x + Math.cos(a) * r, 0.4, boss.z + Math.sin(a) * r), 1, { wisp: true, color: near ? '#d8f2ff' : CLOUD, speed: 1, up: near ? 7 : 2.5, size: near ? 1.3 : 1, life: 1.2, gravity: 2, drag: 1.2, alpha: 0.55, grow: 2.2 });
      if (near) view.sparks.burst(V(boss.x + Math.cos(a) * r, 0.5, boss.z + Math.sin(a) * r), 2, { color: FROST, power: 4, speed: 1, up: 13, size: 0.1, life: 0.8, gravity: 6 });
    }
    if (near) view.shake = Math.max(view.shake, 0.4);
    if (!boss || !v) return void this.vapour.update(dt, null, cam, 0.3);
    const fast = clamp(((boss.speed ?? 0) - 6) / 10, 0, 1) + (st === 'breach' || st === 'rise' ? 1 : 0);
    this.vapour.update(dt, ['L', 'R'].map((s) => ({ ...v.wingtip(s, _a), k: boss.hidden ? 0 : Math.min(1, fast) * 0.8 })), cam, 0.3);
    // Each beat of his wings lets a little snow go.
    if (!boss.hidden && v.stroke > 0.25 && Math.random() < dt * 34) {
      const at = v.wingtip(Math.random() < 0.5 ? 'L' : 'R', _a).lerp(v.group.position, Math.random() * 0.7).clone();
      view.puffs.burst(at, 1, { color: '#f4faff', speed: 1.5, up: -3, size: 0.09, life: 1.4, gravity: 2, drag: 1, spread: 0.8 });
      if (at.y < 9) view.puffs.burst(V(at.x, 0.4, at.z), 1, { wisp: true, color: CLOUD, speed: 4, up: 1, size: 1.2, life: 1.3, drag: 1.5, gravity: 0.5, alpha: 0.4, grow: 2.2 });
    }
    // The worse he's hurt the more cold leaks out of him.
    const leak = st === 'fall' ? 0.4 + boss.t : clamp(0.6 - boss.hp / boss.maxHp, 0, 0.6);
    if (!boss.hidden && Math.random() < dt * 40 * leak) {
      const bone = v.rig.bones[['chest', 'neck1', 'neck3', 'body', 'tail2'][(Math.random() * 5) | 0]].getWorldPosition(V());
      view.sparks.burst(bone, st === 'fall' ? 4 : 1, { color: '#8fe4ff', power: 4, speed: st === 'fall' ? 11 : 2, up: 1, size: 0.1, life: 0.7, gravity: 2, spread: 0.9 });
      view.puffs.burst(bone, 1, { wisp: true, color: '#dff4ff', speed: 1, up: 0.5, size: 0.7, life: 1, gravity: 0, alpha: 0.4, grow: 2 });
    }
    if (st === 'fall') {
      view.shake = Math.max(view.shake, 0.25 + 0.25 * boss.t);
      view.boom(V(boss.x, boss.y, boss.z), 20 + boss.t * 40, '#8fdcff');
    }
  }
  /** Old Winter comes apart: a flash, a ring, and all of him goes to snow. */
  thaw(ev) {
    const { view } = this, v = view.beasts.get(ev.id), at = V(ev.x, ev.y, ev.z), a = view.audio;
    if (!v) return;
    v.group.updateWorldMatrix(true, true);
    for (const [name, bone] of Object.entries(v.rig.bones)) {
      const q = bone.getWorldPosition(V()), big = /body|chest|neck|head/.test(name);
      view.env.shards.burst(q.x, q.y, q.z, big ? 9 : 4, { spread: big ? 1.4 : 1, height: 1, size: big ? 0.75 : 0.45, speed: 9, up: 7 });
      view.puffs.burst(q, big ? 14 : 7, { color: '#ffffff', speed: 7, up: 3, size: 0.13, life: 2.6, gravity: 2.2, drag: 1.4, spread: 1.4 });
      view.puffs.burst(q, 2, { wisp: true, color: '#eaf6ff', speed: 5, size: 1.9, life: 1.9, gravity: 0.2, drag: 1.8, alpha: 0.6, grow: 2.4, spread: 1 });
      view.sparks.burst(q, 5, { color: '#a8ecff', power: 5, speed: 13, up: 2, size: 0.11, life: 1.1, gravity: 3, drag: 1.2 });
    }
    view.sparks.burst(at, 3, { color: '#e8faff', power: 3, speed: 0.5, size: 9, life: 0.35, gravity: 0 });
    view.boom(at, 240, '#c4f0ff');
    view.env.strike(ev.x, ev.z, 1.5, 90);
    this.ring(at, V(0, 1, 0.01), 3);
    this.ring(at, V(0, 0, 1), 2.4);
    this.plume(at, 2.6, 90);
    view.scene.remove(v.group);
    view.beasts.delete(ev.id);
    view.freeze = Math.max(view.freeze, 0.22);
    view.shake = Math.max(view.shake, 1.7);
    a.play('slam');
    a.play('shatter');
    a.play('thunder');
  }

  // ── Camera ──────────────────────────────────────────────────────────────
  shot(sim, ax) {
    const p = sim.player, L = sim.level, s = Math.sin(p.heading), c = Math.cos(p.heading), mid = V(p.x, p.y + JET_MID, p.z), fast = Math.max(this.punch, p.boost > 0 ? 1 : 0);
    const f = p.focus, d = this.camDir ??= V(-s, 0, -c);
    // Behind him, whichever way he's facing; in a fight that is always the far side of him from whoever he's fighting.
    const want = f && Math.hypot(p.x - f.x, p.z - f.z) > 4 ? _a.set(p.x - f.x, 0, p.z - f.z).normalize() : f ? d : _a.set(-s, 0, -c);
    d.lerp(want, f ? 0.06 : 0.12).normalize();
    this.wide = damp(this.wide ?? 0, f ? 1 : 0, 2.4, 1 / 60);
    const w = this.wide, right = V(d.z, 0, -d.x), boss = sim.enemies.find((e) => e.def.boss && e.hp > 0);
    // Close to a big one: further round to the side, or he'd be hiding it.
    this.aside = damp(this.aside ?? 0, boss && f ? (boss.state === 'tired' ? 1 : 1 - step(Math.hypot(p.x - f.x, p.z - f.z), 10, 17)) : 0, 2.5, 1 / 60);
    const back = 6.5 + (this.loose ?? 0) * 2.4 + fast * 0.9 + w * (boss ? 2.6 : 1.6), up = 2.6 + w * (boss ? 1.05 : 0.8) - (p.pitch ?? 0) * 1.6 * (1 - w);
    const pos = mid.clone().addScaledVector(d, back).addScaledVector(right, (0.5 - (p.sx ?? 0) * 0.9) * (1 - w) + w * (boss ? 3.1 + this.aside * 2.6 : 1.7));
    pos.y = Math.max(1.6, pos.y + up + this.aside * 1.2);
    const look = mid.clone().addScaledVector(d, -11).addScaledVector(right, (p.sx ?? 0) * 1.5 + ax * 0.3);
    look.y += 0.5 + (p.pitch ?? 0) * 5;
    if (f) look.lerp(V(lerp(mid.x, f.x, 0.42), lerp(mid.y + 0.3, Math.max(2, f.y + 0.8), 0.42), lerp(mid.z, f.z, 0.42)), w);
    // He's under the cloud: up and over, to see the glow come for him.
    const prowl = sim.enemies.find((e) => e.type === 'dragon' && (e.state === 'under' || (e.state === 'breach' && e.t < 0.3)));
    this.over = damp(this.over ?? 0, prowl ? 1 : 0, prowl ? 2.6 : 3.4, 1 / 60);
    if (prowl) this.spot = V(prowl.x, 0, prowl.z);
    if (this.over > 0.01 && this.spot) {
      pos.addScaledVector(d, 2.5 * this.over).y += 4 * this.over;
      look.lerp(V(lerp(mid.x, this.spot.x, 0.45), mid.y * 0.6, lerp(mid.z, this.spot.z, 0.45)), this.over * 0.7);
    }
    // His end is a cut: in close on him, round him slowly, and a moment longer on the snow where he was.
    const end = boss?.state === 'fall' ? boss : null;
    if (end) {
      const at = V(end.x, end.y + 0.8, end.z), q = V(p.x - end.x, 0, p.z - end.z).normalize(), a = 0.55 + end.t * 0.17, r = 16 - end.t * 0.9;
      const cut = !this.last;
      this.last = { t: 1.35, look: at, pos: at.clone().add(V((q.x * Math.cos(a) + q.z * Math.sin(a)) * r, 0.8, (q.z * Math.cos(a) - q.x * Math.sin(a)) * r)) };
      return { ...this.last, snap: cut };
    }
    if (this.last) {
      if ((this.last.t -= 1 / 60) > 0) return { pos: this.last.pos.clone(), look: this.last.look.clone() };
      this.last = null;
      return { pos, look, snap: true };
    }
    const grip = Math.max(w, Math.min(1, (this.loose ?? 0) * 1.2));
    if (grip > 0.01) this.hold(pos, look, mid, grip);
    if (p.takeoff < JETS.suit + JETS.lift) {
      // Getting dressed: round him from the front, close, as the pieces go on; then he goes up past it.
      const g = Math.max(0, landHeight(L, p.x, p.z)), k = step(p.takeoff, 0, JETS.suit + 0.35), a = Math.PI + lerp(0.62, Math.PI - 0.3, k), r = lerp(4.1, 6.6, k);
      const near = V(p.x + Math.sin(a) * r, g + lerp(1.0, 1.35, k), p.z + Math.cos(a) * r), at = V(p.x, g + 1.45 + Math.min(p.y - g, 7) * 0.92, p.z), go = step(p.takeoff, JETS.suit + 0.5, JETS.suit + JETS.lift);
      return { pos: near.lerp(pos, go), look: at.lerp(look, go), snap: p.takeoff < 0.05 };
    }
    // Going down: watch him go.
    if (this.fell) look.lerp(_a.copy(this.view.bear.group.position).setY(Math.max(-1, this.view.bear.group.position.y + 1)), step(this.fell, 0, 0.7));
    if (p.landing) {
      const g = Math.max(0, landHeight(L, 0, L.rideEnd)), k = step(p.landing.t / JETS.land, 0.05, 0.62);
      pos.lerp(V(5.4, g + 1.15, L.rideEnd + 4.2), k);
      look.lerp(V(p.x * 0.8, Math.max(g + 1.2, p.y * 0.85 + 1), Math.min(p.z, L.rideEnd + 8)), k);
    }
    return { pos, look };
  }
  /** Turn the camera just far enough that `at` is well inside the picture, wherever else it wants to look. */
  hold(pos, look, at, k = 1) {
    const cam = this.view.stage.camera, ty = Math.tan((cam.fov * Math.PI) / 360), tx = ty * cam.aspect;
    const f = look.clone().sub(pos), len = f.length(), r = V(-f.z, 0, f.x).normalize();
    f.divideScalar(len);
    const u = r.clone().cross(f), v = at.clone().sub(pos), z = Math.max(0.5, v.dot(f)), x = v.dot(r) / z, y = v.dot(u) / z;
    f.addScaledVector(r, (x - clamp(x, -tx * 0.55, tx * 0.55)) * k).addScaledVector(u, (y - clamp(y, -ty * 0.42, ty * 0.5)) * k);
    look.copy(pos).addScaledVector(f.normalize(), len);
  }
  /** Held for a moment on him kneeling where he landed. */
  landed(sim) {
    if (this.down === null || this.down > KNEEL + 0.1 || !this.on) return null;
    const p = sim.player, g = Math.max(0, landHeight(sim.level, p.x, p.z));
    return { pos: V(p.x + 5.2 - this.down * 0.8, g + 1.05, p.z + 4 + this.down * 0.8), look: V(p.x, g + 1.15, p.z) };
  }

  // ── Events ──────────────────────────────────────────────────────────────
  handle(ev, sim, hud) {
    if (!this.on) return false;
    const { view } = this, a = view.audio, p = sim.player, mid = V(p.x, p.y + JET_MID, p.z);
    const bump = (k) => (view.shake = Math.max(view.shake, k));
    switch (ev.type) {
      case 'board':
        hud.banner('Jet suit!', 'A jet for every paw');
        a.play('pickup');
        return true;
      case 'clamp': {
        const spots = [[0, 0.35, 0], [0, 1.75, 0], [0, 1.45, 0.4], [0, 2.6, 0.3]][ev.n];
        for (const s of [-1, 1]) view.sparks.burst(V(p.x + s * (ev.n === 3 ? 0.2 : 0.55), p.y + spots[1], p.z - spots[2]), 9, { color: '#ffd9a0', power: 5, speed: 4, up: 2, size: 0.05, life: 0.35, gravity: 9 });
        view.puffs.burst(V(p.x, p.y + spots[1], p.z), 5, { wisp: true, color: '#ffffff', speed: 1.6, size: 0.4, life: 0.6, gravity: -0.3, alpha: 0.5, grow: 2, spread: 0.6 });
        bump(0.3);
        view.bear.sink2.v -= 1.1;
        a.play('clamp', { n: ev.n });
        return true;
      }
      case 'crash': {
        const at = V(ev.x, ev.y, ev.z), out = V(p.vx, 2, p.vz).normalize();
        view.env.shards.burst(ev.x, ev.y, ev.z, 22, { spread: 0.7, height: 1.2, size: 0.4, speed: 7, up: 5 });
        view.sparks.burst(at, 40, { color: '#ffd08a', power: 5, speed: 11, dir: out, cone: 0.9, size: 0.08, life: 0.5, gravity: 8 });
        view.puffs.burst(at, 12, { wisp: true, color: ev.rock ? '#a99bb4' : '#e6f4ff', speed: 4, dir: out, cone: 1, size: 0.9, life: 1.1, drag: 2, gravity: 1, alpha: 0.55, grow: 2.2, spread: 0.7 });
        view.freeze = Math.max(view.freeze, 0.09);
        bump(1.3);
        a.play('slam');
        a.play('shatter');
        a.play('jetsOff');
        return true;
      }
      case 'scrape':
        view.sparks.burst(ev, 16, { color: '#ffd08a', power: 5, speed: 8, up: 2, size: 0.06, life: 0.4, gravity: 9 });
        bump(0.4);
        a.play('clamp', { n: 0 });
        return true;
      case 'jetsOn':
        view.boom(V(p.x, p.y + 0.4, p.z), 30, '#9cc8ff');
        bump(0.7);
        a.play('jetsOn');
        return true;
      case 'jetLift':
        view.boom(V(p.x, p.y + 0.4, p.z), 60, '#ffc890');
        bump(1.1);
        view.rings.add(p.x, p.y + 0.12, p.z, 7, 0.7, '#ffe2c4');
        for (let i = 0; i < 34; i++) {
          const k = (i / 34) * Math.PI * 2;
          view.puffs.burst(V(p.x + Math.cos(k), p.y + 0.2, p.z + Math.sin(k)), 1, { wisp: true, color: '#f7eef6', speed: 8, cone: 0.15, dir: V(Math.cos(k), 0.1, Math.sin(k)), size: 1, life: 1.7, drag: 1.9, gravity: -0.3, alpha: 0.6, grow: 2.6 });
        }
        a.play('jetLift');
        return true;
      case 'takeoff':
        hud.banner('Rocket Paws!', touch() ? 'Steer with your thumb. Punch goes straight through things, Roll dodges' : 'Arrow keys fly him. Space: rocket punch. Shift: corkscrew');
        a.play('swoosh');
        return true;
      case 'punch':
        view.boom(mid, 40, '#ffb070');
        view.sparks.burst(mid, 26, { color: FIRE, power: 5, speed: 9, size: 0.09, life: 0.4, gravity: 2, dir: V(-Math.sin(p.heading), 0, -Math.cos(p.heading)), cone: 0.5 });
        this.ring(mid, V(p.vx, p.vy, p.vz));
        bump(0.7);
        a.play('rocketPunch');
        return true;
      case 'punchHit': {
        const at = V(ev.x, ev.y, ev.z);
        view.sparks.burst(at, ev.big ? 70 : 44, { color: '#ffd08a', power: 6, speed: 14, up: 4, size: 0.1, life: 0.5, drag: 2 });
        view.sparks.burst(at, 3, { color: '#fff4e0', power: 3, speed: 0.4, size: ev.big ? 3.4 : 2.4, life: 0.16, gravity: 0 });
        view.boom(at, 70, '#ffd0a0');
        this.ring(at, V(p.vx, p.vy, p.vz), 1.6);
        const v = view.beasts.get(ev.id);
        if (v) v.flash = 1;
        view.freeze = Math.max(view.freeze, ev.big ? 0.11 : 0.075);
        bump(ev.big ? 1.3 : 0.95);
        a.play('punchHit');
        return true;
      }
      case 'halo':
        hud.trick(ev.n > 1 ? `${ev.n} rings in a row` : 'Ring!', ev.points);
        view.sparks.burst(V(ev.x, ev.y, ev.z), 34, { color: '#aef0ff', power: 4, speed: 9, up: 1, size: 0.08, life: 0.7, spread: 1.6, gravity: 2 });
        view.boom(V(ev.x, ev.y, ev.z), 24, '#aef0ff');
        a.play('halo', { n: ev.n });
        return true;
      case 'cloudDip': this.plume(p, 1.1, 40); a.play('air'); return true;
      case 'landing': hud.banner('Home!', 'Bringing him down'); return true;
      case 'touchdown': {
        this.down = 0;
        const y = p.y + 0.1;
        view.rings.add(p.x, y, p.z, 8, 0.7, '#ffe2c4');
        view.puffs.burst(V(p.x, y, p.z), 60, { color: '#f4eef4', speed: 8, up: 4, size: 0.16, life: 0.8, gravity: 10, spread: 0.8 });
        for (let i = 0; i < 26; i++) {
          const k = (i / 26) * Math.PI * 2;
          view.puffs.burst(V(p.x + Math.cos(k) * 0.8, y, p.z + Math.sin(k) * 0.8), 1, { wisp: true, color: '#f7eef6', speed: 7, cone: 0.15, dir: V(Math.cos(k), 0.08, Math.sin(k)), size: 0.9, life: 1.5, drag: 2, gravity: -0.1, alpha: 0.6, grow: 2.4 });
        }
        view.env.shards.burst(p.x, y, p.z, 14, { spread: 0.8, height: 0.2, size: 0.3, speed: 6, up: 6 });
        view.tracks.dents.add(sim.level, p.x, p.z, 1.3, 1);
        view.freeze = Math.max(view.freeze, 0.08);
        bump(1.25);
        a.play('slam');
        a.play('jetsOff');
        hud.trick('Touchdown!', 0);
        return true;
      }
      case 'dash': a.play('corkscrew'); return true;
      case 'frost':
        view.sparks.burst(ev, 9, { color: FROST, power: 4, speed: 4, size: 0.1, life: 0.3, gravity: 1 });
        view.puffs.burst(ev, 3, { wisp: true, color: '#e4f6ff', speed: 1.6, size: 0.6, life: 0.7, gravity: 0, alpha: 0.5, grow: 2 });
        a.play('frost');
        return true;
      case 'boltHit':
        if (!ev.frost) return false;
        view.sparks.burst(ev, 20, { color: FROST, power: 4, speed: 7, up: 2, size: 0.08, life: 0.45 });
        view.env.shards.burst(ev.x, ev.y, ev.z, 6, { spread: 0.2, height: 0.2, size: 0.22, speed: 5, up: 3 });
        return true;
      case 'burst': {
        this.plume(ev, ev.big ? 3.4 : 2.4, ev.big ? 130 : 70);
        for (let i = 0; i < (ev.big ? 40 : 18); i++) {
          const k = Math.random() * Math.PI * 2;
          view.puffs.burst(V(ev.x + Math.cos(k) * 2.4, 0.3, ev.z + Math.sin(k) * 2.4), 1, { wisp: true, color: '#f3e4ee', speed: 6, cone: 0.35, dir: V(Math.cos(k) * 0.5, 1.6, Math.sin(k) * 0.5), up: ev.big ? 9 : 3, size: 1.5, life: 1.9, gravity: 5, drag: 0.8, alpha: 0.6, grow: 2.4 });
        }
        if (ev.big) {
          view.env.shards.burst(ev.x, 0.6, ev.z, 26, { spread: 2.6, height: 1, size: 0.55, speed: 6, up: 17 });
          view.rings.add(ev.x, 0.6, ev.z, 17, 1, '#cfeeff');
          view.env.strike(ev.x, ev.z, 1.2, 34);
          a.play('slam');
        }
        bump(ev.big ? 1.3 : 0.7);
        a.play('swoosh');
        a.play('air');
        return true;
      }
      case 'under': a.play('dragon', { pitch: 1.05, soft: true }); a.play('swoosh'); return true;
      case 'stir': hud.banner('Below you!', 'Move!'); a.play('inhale', { t: ev.time }); a.play('farthunder'); return true;
      case 'roar2': {
        const at = V(ev.x, ev.y, ev.z), to = mid.clone().sub(at).normalize();
        for (let i = 0; i < 3; i++) this.ring(at.clone().addScaledVector(to, i * 1.6), to, 1.3 + i * 0.7);
        view.puffs.burst(at, 16, { wisp: true, color: '#e8f6ff', speed: 15, cone: 0.45, dir: to, size: 1, life: 1.2, drag: 1.4, gravity: 0, alpha: 0.5, grow: 2.6 });
        bump(1.4);
        a.play('dragon', { pitch: ev.angry ? 0.72 : 0.82 });
        return true;
      }
      case 'fall':
        hud.banner('', '');
        view.freeze = Math.max(view.freeze, 0.16);
        view.boom(V(ev.x, ev.y, ev.z), 90, '#c4f0ff');
        bump(1.2);
        a.play('dragon', { pitch: 1.0 });
        a.play('inhale', { t: ev.time });
        a.play('crack');
        return true;
      case 'death':
        if (ev.kind !== 'dragon') return false;
        this.thaw(ev);
        return true;
      case 'inhale': a.play('inhale', { t: ev.time }); return true;
      case 'breath': a.play('breath', { t: ev.time }); bump(0.8); return true;
      case 'tired': hud.banner('He\'s out of breath!', 'Now hit him with everything'); a.play('dragon', { pitch: 0.8, soft: true }); return true;
      case 'windup':
        if (!['drake', 'dragon'].includes(ev.kind)) return false;
        a.play('dragon', ev.kind === 'drake' ? { pitch: 1.9, soft: true } : { pitch: 1 });
        return true;
      case 'dart':
        a.play('swoosh');
        if (ev.dragon) a.play('dragon', { pitch: 1.12 });
        return true;
      case 'encounter':
        hud.banner(ev.title, ev.objective);
        if (ev.id !== 'dragon') a.play('dragon', { pitch: 1.6 });
        if (ev.id === 'dragon') view.env.strike(p.x, p.z - 50, 1.3, 90), a.play('thunder'), bump(0.7);
        return true;
      case 'enrage':
        hud.banner(ev.title, ev.text);
        view.env.strike(p.x, p.z - 40, 1.4, 100);
        bump(1);
        a.play('thunder');
        return true;
      case 'cleared':
        hud.banner('The storm is breaking', 'On you go');
        view.env.gates.find((g) => g.z === ev.gateZ)?.shatter();
        view.env.strike(p.x, ev.gateZ, 1.5, 80);
        bump(0.7);
        a.play('thunder');
        return true;
    }
    return false;
  }
  /** A ring of pushed air standing across the way he's going. */
  ring(at, along, k = 1) {
    const d = along.lengthSq() > 1 ? along.clone().normalize() : V(0, 0, -1), u = V(d.z, 0, -d.x).normalize(), w = u.clone().cross(d);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, out = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
      this.view.puffs.burst(at.clone().addScaledVector(out, 0.7), 1, { wisp: true, color: '#fff0f4', speed: 8 * k, cone: 0.05, dir: out, up: 0, size: 0.5, life: 0.5, gravity: 0, drag: 3.4, alpha: 0.6, grow: 2.2 });
    }
  }
}
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const _a = V(), _b = V(), _c = V(), _v = V(), _w = V(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _col = new THREE.Color();
