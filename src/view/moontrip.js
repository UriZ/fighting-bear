// Everything you see of the trip to the Moon in use: the launch, the bang, the flight on what's left, the landing, him
// at the bars of the buggy, the dust, the Moon people's weapons, and the cameras for all of it.
// One of these belongs to the GameView and does nothing outside the Moon level.
import * as THREE from 'three';
import { landHeight, onMoon } from '../sim/world.js';
import { courseX } from '../sim/slope.js';
import { rilleAt } from '../sim/moonland.js';
import { climb } from '../sim/moon.js';
import { MOON, MOTHER } from '../sim/tuning.js';
import { Flare, Plume } from './flames.js';
import { CABIN, LANDER_FLOOR, WHEEL, createBubble, createBuggy, createLander, createMoonRocket, createPack, createShip } from './moonships.js';
import { MOONDUST } from './moonworld.js';
import { shared } from './materials.js';
import { MoonDust, caked, kicked } from './moondust.js';
import { Dash, readings } from './dash.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, lerp, smoothstep: step } = THREE.MathUtils;
const TAU = Math.PI * 2, H = Math.PI / 2;
const RIDE_Y = 0.76, BALLS = 24, UNFOLD = 1.7;
const PLASMA = '#c47dff', SLIME = '#8dff5a', FIRE = '#ff9a4a';
const touch = () => document.body.classList.contains('touch');

export class MoonTrip {
  constructor(view) {
    this.view = view;
    this.on = false;
    this.root = new THREE.Group();
    view.scene.add(this.root);
    this.root.visible = false;
  }
  /** Built the first time the level is opened. */
  build() {
    const { view, root } = this;
    this.rocket = createMoonRocket();
    this.ship = createShip();
    this.lander = createLander();
    this.dash = new Dash();
    this.buggy = createBuggy(this.dash.material);
    this.dust = new MoonDust(root, view.puffs.mat.uniforms.uScale);
    root.add(this.rocket, this.ship, this.lander, this.buggy);
    this.flame = new Plume({ core: '#fff6dc', body: '#ffb45a', edge: '#ff5a1a' });
    this.flame2 = new Plume({ core: '#ffffff', body: '#8ab8ff', edge: '#ffb070' });
    this.jets = [0, 1].map(() => new Plume());
    this.flare = new Flare('#ffc070');
    for (const o of [this.flame, this.flame2, this.flare, ...this.jets]) root.add(o.mesh);
    this.light = new THREE.PointLight('#ffb060', 0, 70, 1.5);
    // Red in the cabin when the alarm goes; green under the Mother Ship's beam.
    this.lamp = new THREE.PointLight('#ff3a2a', 0, 5, 1.6);
    root.add(this.light, this.lamp);
    this.balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(PLASMA).multiplyScalar(2.2) }), BALLS);
    this.balls.frustumCulled = false;
    this.balls.count = 0;
    root.add(this.balls);
    // The ring she stamps out of the ground: a low wall of green light.
    this.ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.5, 96, 1, true).translate(0, 0.1, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { ...shared, uK: { value: 1 } },
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform float uTime, uK; void main() { float s = 0.7 + 0.3 * sin(vU.x * 300.0 + uTime * 30.0) * sin(vU.x * 170.0 - uTime * 21.0); gl_FragColor = vec4(vec3(0.45, 1.0, 0.35) * pow(max(0.0, 1.0 - vU.y), 1.5) * 2.2 * s * uK, 1.0); }',
    }));
    this.ring.renderOrder = 41;
    root.add(this.ring);
    // Right under the lander, how far there is to go.
    this.spot = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-H), new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, fog: false }));
    this.spot.renderOrder = 42;
    root.add(this.spot);
    this.bubble = view.bear.rig.attach('head', createBubble(), [0, 0, 0]);
    this.pack = view.bear.rig.attach('chest', createPack(), [0, 1.72, -0.62]);
    this.bubble.visible = this.pack.visible = false;
    this.built = true;
  }
  set(level) {
    this.on = !!level.moon;
    if (this.on && !this.built) this.build();
    this.root.visible = this.on;
    if (!this.on) this.view.scene.environmentIntensity = 0.5;
    if (this.built) this.reset();
  }
  reset() {
    if (!this.built) return;
    for (const d of this.gone ?? []) this.view.scene.remove(d.v.group);
    Object.assign(this, { gone: [], power: 0, up: V(0, 1, 0), spring: { x: 0, v: 0 }, turn: 0, roll: 0, fold: 9, fell: 0, ringOn: 0, stance: 0, wide: 0 });
    this.bubble.visible = this.pack.visible = false;
    this.balls.count = 0;
    this.ring.visible = this.spot.visible = false;
    for (const o of [this.flame, this.flame2, this.flare, ...this.jets]) o.mesh.visible = false;
    this.light.intensity = this.lamp.intensity = 0;
    this.left = this.camDir = this.high = null;
    this.dust.clear();
    this.driven = this.afoot = 0;
    this.buggy.userData.dusty(0);
  }

  // ── Every frame ─────────────────────────────────────────────────────────
  /** Which of it is there, where the sky has got to, and everything that isn't being ridden. */
  tick(sim, dt) {
    if (!this.on) return;
    const p = sim.player, L = sim.level, { view, rocket, ship, lander, buggy } = this, v = p.voyage, t = shared.uTime.value, env = view.env, here = onMoon(L, p.z) && !v;
    const board = sim.pickups.find((o) => o.board), stage = v ? { launch: 'launch', cruise: 'cruise', swing: 'swing' }[v.phase] ?? 'moon' : here ? 'moon' : 'pad';
    env.view = { stage, t: v?.t ?? 0, up: v?.phase === 'launch' ? climb(v.t) : 0, z: p.z };
    const worn = !!v || here;
    this.bubble.visible = this.pack.visible = worn && sim.phase !== 'won';
    this.flame.hide(), this.flame2.hide();
    for (const j of this.jets) j.hide();
    this.flare.mesh.visible = false;
    this.power = this.light.intensity = this.lamp.intensity = 0;
    this.spot.visible = false;
    rocket.visible = stage === 'pad' || stage === 'launch';
    ship.visible = rocket.visible || stage === 'cruise' || stage === 'swing';
    if (stage === 'pad') {
      // Standing there ready, breathing cold steam.
      const { x, z } = L.board, y = env.pad.y;
      this.stand(x, y, z, 0);
      if (Math.random() < 0.5) view.puffs.burst(V(x + (Math.random() - 0.5) * 4, y + 3 + Math.random() * 14, z + 1.9), 1, { wisp: true, color: '#f4f8ff', speed: 0.6, up: -1.4, size: 1.1, life: 1.9, gravity: 0.7, alpha: 0.4, grow: 2 });
      env.pad.arms.forEach((a) => (a.rotation.y = 0));
    }
    lander.visible = stage === 'moon' || stage === 'cruise' || stage === 'swing';
    if (here) {
      const at = sim.lander ?? { x: L.moon.land.x, z: L.moon.land.z };
      lander.position.set(at.x, landHeight(L, at.x, at.z), at.z);
      lander.quaternion.setFromAxisAngle(Y, Math.PI);
      lander.userData.legs(1);
    }
    env.target.group.visible = !here;
    // The buggy folds out of the lander's side, and then waits for him, twitching its dish.
    this.fold += dt;
    const waiting = board?.ride === 'buggy';
    if (!p.buggy) buggy.visible = waiting || !!this.left;
    if (waiting) this.unfold(sim, board, dt, t);
    else if (this.left && !p.buggy) this.settle(sim, this.left, dt);
    if (stage === 'cruise') env.course.rings.forEach((r, i) => {
      const next = i === v.next, k = i < v.next ? 0 : next ? 1.25 + 0.5 * Math.sin(t * 9) : 0.45;
      r.group.visible = k > 0 && p.z - r.z < 150;
      r.mat.color.set(next ? '#ffe27a' : '#5fc8ff').multiplyScalar(k);
      r.group.rotation.z = t * (next ? 0.8 : 0.25);
      r.group.scale.setScalar(next ? 1 + 0.03 * Math.sin(t * 9) : 1);
    });
    this.foes(sim, dt, t);
    // Dust round his feet as he goes, and hanging in the air about him.
    const { dust } = this;
    dust.motes.visible = stage === 'moon';
    if (here && !p.buggy && p.grounded && sim.phase === 'playing') {
      this.afoot += Math.hypot(p.vx, p.vz) * dt;
      if (this.afoot > 1.1) {
        this.afoot = 0;
        this.side = -(this.side ?? 1);
        dust.paw(V(p.x + this.side * 0.35 * Math.cos(p.yaw), p.y + 0.08, p.z - this.side * 0.35 * Math.sin(p.yaw)), p.vx, p.vz);
      }
    }
    dust.update(dt, view.stage.camera.position, stage === 'moon' ? landHeight(L, view.stage.camera.position.x, view.stage.camera.position.z) : 0);
    if (buggy.visible) {
      buggy.userData.alive(t);
      this.dash.update(dt, t, p.buggy ? () => readings(sim, landHeight(L, p.x, p.z)) : null);
    }
  }
  /** The whole rocket, `up` metres off the pad. */
  stand(x, y, z, up) {
    this.rocket.position.set(x, y + up, z);
    this.ship.position.set(x, y + up + CABIN, z).add(_a.set(0, 0, -0.6));
    this.ship.quaternion.setFromEuler(_e.set(-H, Math.PI, 0, 'YXZ'));
    // (The hull's middle is 0.6 above the cabin floor, which is towards us when she stands up.)
    this.rocket.userData.booster.visible = this.rocket.userData.upper.visible = this.rocket.userData.spike.visible = true;
    this.ship.userData.hurt(false);
  }
  unfold(sim, at, dt, t) {
    const { buggy, view } = this, L = sim.level, from = sim.lander ?? L.moon.land, k = clamp(this.fold / UNFOLD, 0, 1), e = 1 - (1 - k) ** 2.4, y = landHeight(L, at.x, at.z), arc = Math.sin(k * Math.PI);
    this.settle(sim, { x: at.x, z: at.z, yaw: Math.PI + 0.5 }, dt);
    if (k < 1) {
      buggy.position.lerp(_a.set(from.x + 1.8, y + 2.4, from.z - 1), 1 - e).add(_b.set(0, arc * 1.4, 0));
      buggy.quaternion.multiply(_q.setFromAxisAngle(X, (1 - e) * -1.7));
      buggy.userData.wheels.forEach((w, i) => w.hub.scale.setScalar(step(k, 0.35 + i * 0.1, 0.6 + i * 0.1) || 0.01));
      buggy.userData.dish.scale.setScalar(step(k, 0.75, 1) || 0.01);
    } else {
      for (const w of buggy.userData.wheels) w.hub.scale.setScalar(1);
      buggy.userData.dish.scale.setScalar(1);
      if (Math.random() < dt * 14) view.sparks.burst(V(at.x, y + 0.3, at.z), 1, { color: '#ffd27a', power: 3, speed: 0.5, up: 2.6, size: 0.08, life: 1.2, spread: 1.8, gravity: 0 });
    }
    buggy.userData.dish.rotation.z = 0.35 + Math.sin(t * 1.3) * 0.25;
  }
  /** The buggy standing still on the ground. */
  settle(sim, at) {
    const { buggy } = this, L = sim.level, e = 1, y = landHeight(L, at.x, at.z);
    _a.set(landHeight(L, at.x - e, at.z) - landHeight(L, at.x + e, at.z), 2 * e, landHeight(L, at.x, at.z - e) - landHeight(L, at.x, at.z + e)).normalize();
    buggy.position.set(at.x, y, at.z).addScaledVector(_a, RIDE_Y);
    buggy.quaternion.setFromUnitVectors(Y, _a).multiply(_q.setFromAxisAngle(Y, at.yaw));
    for (const w of buggy.userData.wheels) w.hub.position.y = WHEEL - RIDE_Y;
    buggy.userData.body.position.y = 0;
  }

  // ── Him ─────────────────────────────────────────────────────────────────
  /** Put him, and what he's in, where they belong. Returns how he sits. */
  pose(sim, dt) {
    const p = sim.player, v = p.voyage;
    this.view.dropBoard = null;
    if (!v) return this.drive(sim, dt);
    return this[{ launch: 'poseLaunch', cruise: 'poseCruise', swing: 'poseSwing' }[v.phase] ?? 'poseDown'](sim, dt, v);
  }
  /** Seat him in `craft`, `up` above its origin. */
  seat(craft, up, lean = 0, turn = 0) {
    const g = this.view.bear.group;
    g.position.copy(craft.localToWorld(_a.set(0, up, 0)));
    g.quaternion.copy(craft.quaternion).multiply(_q.setFromAxisAngle(Y, turn));
    return { jet: craft.userData.grips, along: -turn, lean, grab: false };
  }
  poseLaunch(sim, dt, v) {
    const { view, rocket, ship, flame } = this, { puffs, sparks } = view, pad = sim.level.pads[0], y0 = view.env.pad.y, up = climb(v.t), t = v.t, cam = view.stage.camera;
    const lit = step(t, 0.9, MOON.lift), shake = lit * (1 - step(t, 7, 8)) * 0.05;
    this.stand(pad.x + Math.sin(t * 71) * shake, y0, pad.z + Math.sin(t * 83) * shake, up);
    view.env.pad.arms.forEach((a, i) => (a.rotation.y = -1.5 * step(t, 0.5 + i * 0.25, 2 + i * 0.15)));
    const { booster, upper, spike } = rocket.userData, apart = t - MOON.staged;
    booster.position.set(0, 0, 0);
    booster.rotation.set(0, 0, 0);
    if (apart > 0) {
      // Spent, it drops away behind, turning over.
      booster.position.set(apart * 1.5, -(6 * apart + 26 * apart * apart), 0);
      booster.rotation.set(apart * 0.12, 0, -apart * 0.2);
    }
    upper.visible = spike.visible = true;
    const from = apart > 0 ? V(pad.x, y0 + up + 12, pad.z) : V(pad.x, y0 + up, pad.z), quiet = apart > 0 && apart < 0.9;
    const k = apart > 0 ? step(apart, 0.9, 1.4) : lit, len = apart > 0 ? 13 : lerp(5, 21, step(t, MOON.lift, MOON.lift + 1.4)) * lit, room = from.y - y0;
    this.power = k;
    if (!quiet && k > 0) {
      // On the pad the fire has nowhere to go but sideways.
      flame.set(from, DOWN, Math.max(2, Math.min(len, apart > 0 ? 99 : room + 3)) * (0.95 + Math.random() * 0.1), (apart > 0 ? 3.4 : 6.4) * (0.6 + 0.4 * k), k * 1.35, cam);
      this.flare.set(_a.copy(from).setY(from.y - 0.6), 12 + 7 * k, k * 0.55);
      this.light.position.copy(from).setY(from.y - 3);
      this.light.intensity = k * 520 * (0.85 + Math.random() * 0.3);
      if (room < 34 && apart <= 0) {
        const near = 1 - room / 34;
        for (let i = 0; i < Math.round(7 * near * k); i++) {
          const a = Math.random() * TAU, d = V(Math.sin(a), 0.05, Math.cos(a));
          puffs.burst(V(pad.x + d.x * 3, y0 + 0.8, pad.z + d.z * 3), 1, { wisp: Math.random() < 0.6, color: Math.random() < 0.25 ? '#ffc890' : '#f6f2ee', speed: 15, cone: 0.15, dir: d, up: 2.5, size: 2.8, life: 3.2, drag: 0.9, gravity: -0.5, alpha: 0.6, grow: 2.6 });
        }
        sparks.burst(V(pad.x, y0 + 1, pad.z), Math.round(6 * near * k), { color: FIRE, power: 5, speed: 17, up: 4, size: 0.13, life: 0.6, gravity: 9, spread: 2 });
      }
      if (Math.random() < 0.7) sparks.burst(_a.copy(from).setY(from.y - len * 0.6), 2, { color: '#ffd090', power: 4, speed: 5, dir: DOWN, size: 0.2, life: 0.4, gravity: 0, spread: 1.4 });
    }
    // Ice shaken off the tanks.
    if (t > MOON.lift - 0.4 && t < MOON.lift + 2.6) puffs.burst(V(pad.x + (Math.random() - 0.5) * 4, y0 + up + 4 + Math.random() * 17, pad.z + 1.9), 2, { color: '#ffffff', speed: 1, up: -4, size: 0.24, life: 1.3, gravity: 13, spread: 1.6 });
    view.shake = Math.max(view.shake, lit * 0.45 * (1 - step(t, 8, 11)), 0.75 * step(t, MOON.lift - 0.2, MOON.lift + 0.2) * (1 - step(t, 4, 7)));
    view.heat = damp(view.heat ?? 0, lit * (1 - step(t, 6, 9)) * 0.16, 6, dt);
    view.stage.grade.uniforms.uHeat.value = view.heat;
    return this.seat(ship, 0);
  }
  poseCruise(sim, dt, v) {
    const p = sim.player, { view, ship, lander } = this, t = shared.uTime.value, s = v.spin ** 2;
    view.heat = view.stage.grade.uniforms.uHeat.value = 0;
    this.pitch = damp(this.pitch ?? 0, -p.vy * 0.035, 6, dt);
    ship.position.set(p.x, p.y - 0.6, p.z);
    ship.quaternion.setFromEuler(_e.set(this.pitch + Math.sin(v.since * 7) * 0.5 * s, Math.PI - p.vx * 0.022 + Math.sin(v.since * 5) * 0.7 * s, p.lean * 0.42 + s * TAU * 1.5, 'YXZ'));
    this.dock();
    ship.userData.hurt(!!v.blown);
    const red = v.blown ? Math.max(0, Math.sin(v.since * 9)) * (v.since < 9 ? 1 : 0.25) : 0;
    this.lamp.color.set('#ff3a2a');
    this.lamp.distance = 5;
    this.lamp.position.copy(ship.localToWorld(_a.set(0, 2.3, 0.6)));
    this.lamp.intensity = red * 26;
    if (v.blown) {
      // Out of the hole: ice crystals, away from where it is pushing her.
      const at = ship.userData.vent(V()), k = clamp(Math.hypot(v.leakX, v.leakY) / MOON.leak, 0, 1) + s, dir = V(-v.leakX, -v.leakY, 2).normalize();
      ship.userData.fire.scale.setScalar(0.7 + Math.random() * 0.6);
      if (Math.random() < k * dt * 90) view.puffs.burst(at, 2, { wisp: true, color: '#e8f4ff', speed: 13, cone: 0.14, dir, up: 0, size: 0.55, life: 1.1, gravity: 0, drag: 0.7, alpha: 0.6, grow: 4 });
      if (Math.random() < k * dt * 80) view.sparks.burst(at, 2, { color: '#dff2ff', power: 2, speed: 11, cone: 0.25, dir, up: 0, size: 0.05, life: 1.3, gravity: 0, drag: 0.2 });
      if (Math.random() < dt * 5) view.sparks.burst(at, 7, { color: '#ffc070', power: 6, speed: 5, up: 0, size: 0.05, life: 0.35, gravity: 0 });
      if (v.since > MOON.stun + 1) view.shake = Math.max(view.shake, 0.12 * k);
    }
    // Every push on the stick is a puff from the little jets.
    for (const [push, dx, dy] of [[v.thrustX, 1, 0], [v.thrustY, 0, 1]]) if (Math.abs(push ?? 0) > 0.2) {
      const g = Math.sign(push), at = V(p.x - dx * g * 1.5, p.y - dy * g * 1.5, p.z + 1.9);
      if (Math.random() < dt * 50) view.puffs.burst(at, 1, { wisp: true, color: '#ffffff', speed: 9, cone: 0.12, dir: V(-dx * g, -dy * g, 0.3), up: 0, size: 0.3, life: 0.4, gravity: 0, drag: 1.5, alpha: 0.6, grow: 4 });
      if (this.puffT === undefined || t - this.puffT > 0.16) {
        this.puffT = t;
        view.audio.play('rcs');
      }
    }
    // Specks going by, so that you feel how fast she's going.
    for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) {
      const a2 = Math.random() * TAU, r = 5 + Math.random() * 16;
      view.sparks.burst(V(p.x + Math.cos(a2) * r, p.y + Math.sin(a2) * r, p.z - 60), 1, { color: '#cfe2ff', power: 1.6, speed: 0, cone: 0, up: 0, size: 0.09, life: 3.4, gravity: 0, drag: 0 });
    }
    lander.userData.legs(0);
    const out = this.seat(ship, 0, p.lean * 0.4);
    if (s > 0.2) out.grab = true;
    return out;
  }
  /** The lander on the ship's nose, folded up, upside down as far as he's concerned. */
  dock() {
    const { ship, lander } = this;
    ship.updateMatrixWorld(true);
    lander.position.copy(ship.localToWorld(_a.set(0, 0.6, 7.6)));
    lander.quaternion.copy(ship.quaternion).multiply(_q.setFromAxisAngle(X, -H));
  }
  poseSwing(sim, dt, v) {
    const p = sim.player, { view, ship, lander } = this, t = v.t, k = step(t, MOON.undock + 0.3, MOON.undock + 3.2);
    ship.position.set(p.x, p.y - 0.6, p.z);
    ship.quaternion.setFromEuler(_e.set(0, Math.PI, Math.sin(t * 0.7) * 0.06, 'YXZ'));
    ship.userData.hurt(true);
    this.dock();
    if (t < MOON.undock) return this.seat(ship, 0);
    // Let go: she drifts off astern, and he turns his gold spider the right way up.
    const free = t - MOON.undock;
    lander.position.lerp(_a.set(p.x, p.y - 2, p.z - 3), k);
    lander.quaternion.slerp(_q.setFromEuler(_e.set(0, Math.PI, 0, 'YXZ')), k);
    lander.userData.legs(step(free, 1.4, 3.4));
    ship.position.add(_b.set(-free * 0.7, free * 0.35, free * free * 0.6 + free * 0.8));
    if (free < 0.5) view.puffs.burst(ship.localToWorld(V(0, 0.6, 2.4)), 2, { wisp: true, color: '#fff', speed: 3, size: 0.5, life: 0.8, gravity: 0, alpha: 0.5, grow: 3 });
    return this.seat(lander, LANDER_FLOOR);
  }
  poseDown(sim, dt, v) {
    const p = sim.player, L = sim.level, { view, lander } = this, g = landHeight(L, p.x, p.z), cam = view.stage.camera, sag = v.phase === 'landed' ? Math.exp(-v.t * 5) * Math.cos(v.t * 16) * 0.16 : 0;
    lander.position.set(p.x, p.y - sag, p.z);
    lander.quaternion.setFromAxisAngle(Z, -v.tiltX).multiply(_q.setFromAxisAngle(X, v.tiltZ)).multiply(_r.setFromAxisAngle(Y, Math.PI));
    lander.userData.legs(1);
    lander.updateMatrixWorld(true);
    const k = v.thrust, up = p.y - g, bell = lander.localToWorld(V(0, 0.5, 0)), dir = V(0, -1, 0).applyQuaternion(lander.quaternion);
    this.power = k;
    if (k > 0.04) {
      this.flame2.set(bell, dir, Math.min(1 + 3.8 * k, up + 0.6) * (0.92 + Math.random() * 0.16), 1.7, k * 1.1, cam);
      this.flare.set(bell, 4.5, k * 0.35);
      this.light.position.copy(bell).addScaledVector(dir, 1.5);
      this.light.intensity = 130 * k;
      if (up < 15) this.blow(p.x, g, p.z, k * (1 - up / 15), dt);
    }
    // His little jets.
    for (const [push, ax] of [[p.vx, 'x'], [p.vz, 'z']]) if (Math.abs(push) > 1 && Math.random() < dt * 24) {
      const d = V();
      d[ax] = -Math.sign(push);
      view.puffs.burst(lander.localToWorld(V(0, 2.95, 0)).addScaledVector(d, 1.8), 1, { wisp: true, color: '#fff', speed: 7, cone: 0.12, dir: d, up: 0, size: 0.28, life: 0.35, gravity: 0, alpha: 0.6, grow: 4 });
    }
    this.spot.visible = v.phase === 'down' && up > 1.5;
    this.spot.position.set(p.x, g + 0.15, p.z);
    this.spot.scale.setScalar(2.2 + up * 0.09);
    this.spot.material.color.set(p.vy < -MOON.bump ? '#ff5a3a' : p.vy < -MOON.soft ? '#ffd23a' : '#7dffb0');
    return this.seat(lander, LANDER_FLOOR, clamp(p.vx / 7, -1, 1) * 0.3);
  }
  /** Dust driven out flat over the ground from under an engine: with no air it goes in straight lines and never billows. */
  blow(x, y, z, k, dt) {
    this.dust.blast(x, y, z, k, dt);
  }

  // ── Driving ─────────────────────────────────────────────────────────────
  drive(sim, dt) {
    const p = sim.player, L = sim.level, { view, buggy, spring } = this, u = buggy.userData, cam = view.stage.camera, t = shared.uTime.value, speed = Math.hypot(p.vx, p.vz);
    this.left = null;
    this.fold = 9;
    buggy.visible = true;
    for (const w of u.wheels) w.hub.scale.setScalar(1);
    u.dish.scale.setScalar(1);
    // Tipped to the ground when she's on it; in the air she noses after the way she's going.
    const n = p.grounded || p.airLeft < 0.35 ? _a.set(-(p.tiltX ?? 0), 1, -(p.tiltZ ?? 0)).normalize() : _a.set(0, 1, 0).addScaledVector(_b.set(Math.sin(p.heading), 0, Math.cos(p.heading)), clamp(-p.vy * 0.045, -0.3, 0.3)).normalize();
    this.up.lerp(n, 1 - Math.exp(-(p.grounded ? 13 : 3.2) * dt)).normalize();
    const base = _q.setFromUnitVectors(Y, this.up).multiply(_r.setFromAxisAngle(Y, p.heading + (p.slip ?? 0) * -0.02)).multiply(_r.setFromEuler(_e.set(p.flip, p.spin, 0, 'YXZ')));
    // Flips go round about his middle.
    const mid = 1.1;
    buggy.position.set(p.x, p.y, p.z).addScaledVector(this.up, RIDE_Y + mid).add(_b.set(0, -mid, 0).applyQuaternion(base));
    buggy.quaternion.copy(base);
    buggy.updateMatrixWorld(true);
    // The body rides on its springs: down when she lands, up when the ground drops away, over in a turn.
    if (p.squash > (this.was ?? 0) + 0.05) spring.v -= p.squash * 5.2;
    this.was = p.squash ?? 0;
    const bumps = p.grounded ? Math.sin(p.z * 2.1) * Math.min(1, speed / 20) * 5 : 0, h = Math.min(dt, 0.033);
    spring.v += (-spring.x * 95 - spring.v * 7.5 + bumps + (p.grounded ? 0 : 3)) * h;
    spring.x = clamp(spring.x + spring.v * h, -0.34, 0.26);
    this.roll = damp(this.roll, (p.lean ?? 0) * (p.grounded ? 0.16 : 0.05), 7, dt);
    this.nose = damp(this.nose ?? 0, p.grounded ? (p.boost > 0 ? -0.09 : 0) : 0, 5, dt);
    u.body.position.y = spring.x;
    u.body.rotation.set(this.nose, 0, this.roll);
    this.turn = damp(this.turn, (p.lean ?? 0) * -0.42, 9, dt);
    u.wheels.forEach((w, i) => {
      let y = WHEEL - RIDE_Y;
      const at = buggy.localToWorld(_a.set(w.x, y - WHEEL, w.z));
      if (p.grounded) y += clamp(landHeight(L, at.x, at.z) - at.y, -0.26, 0.3);
      else y -= 0.24;
      w.y = damp(w.y, y, 24, dt);
      w.hub.position.y = w.y;
      w.hub.rotation.y = w.z > 0 ? this.turn : -this.turn * 0.5;
      w.spin.rotation.x += ((p.grounded ? speed : speed * 0.6 + 6) / WHEEL) * dt;
      if (p.grounded && speed > 2 && rilleAt(L, p.x, p.z) < 0.5) this.spray(at, w, p, speed, dt);
      if (i > 1) {
        if (p.grounded) view.tracks.grooves.cut(L, `wheel${i}`, at.x, at.z, 0.26, 0.75);
        else view.tracks.grooves.lift(`wheel${i}`);
      }
    });
    // The flag flaps for a while whenever she's shaken; the dish looks for the Earth.
    const f = u.flag.geometry.attributes.position, flap = Math.min(1, speed / 16) * 0.14 + Math.abs(spring.v) * 0.05;
    for (let i = 0; i < f.count; i++) f.setZ(i, Math.sin(f.getX(i) * 6 - t * 13) * flap * f.getX(i));
    f.needsUpdate = true;
    u.dish.rotation.y = -(p.heading - Math.PI) * 0.8;
    // The further she goes the greyer she gets.
    if (p.grounded) this.driven += speed * dt;
    u.dusty(caked(this.driven));
    const fast = p.boost > 0 ? 1 : 0;
    this.fast = damp(this.fast ?? 0, fast, 9, dt);
    this.jets.forEach((j, i) => {
      const at = u.body.localToWorld(_a.copy(u.glow[i])), back = _b.set(0, 0, -1).applyQuaternion(buggy.quaternion);
      j.set(at.clone(), back.clone(), (1.5 + this.fast * 1.4) * (0.9 + Math.random() * 0.2), 0.75, this.fast * 1.2, cam);
      if (fast && Math.random() < 0.6) view.sparks.burst(at, 1, { color: FIRE, power: 5, speed: 7, dir: back.clone(), cone: 0.3, size: 0.09, life: 0.4, gravity: 2 });
    });
    this.light.position.copy(buggy.position).addScaledVector(_b, 2.6);
    this.light.intensity = this.fast * 26;
    this.power = this.fast * 0.5;
    view.heat = damp(view.heat ?? 0, this.fast * 0.12, 6, dt);
    view.stage.grade.uniforms.uHeat.value = view.heat;
    // He can turn round in his seat to shoot, his feet where they were.
    const ya = Math.atan2(Math.sin(p.yaw - p.heading), Math.cos(p.yaw - p.heading));
    this.stance = damp(this.stance, Math.abs(ya) > 0.05 ? clamp(ya, -2.2, 2.2) : 0, 12, dt);
    const out = this.seat(buggy, 0, p.lean, this.stance), g = view.bear.group;
    g.position.copy(u.body.localToWorld(_a.set(0, -0.12, 0.15)));
    // Off his seat a little when she drops from under him.
    if (!p.grounded) g.position.addScaledVector(this.up, 0.08);
    out.grab = p.grab > 0;
    return out;
  }
  /** What a wheel throws up. No air to hold it: every grain goes up in its own arc and comes down again. */
  spray(at, w, p, speed, dt) {
    this.dust.wheel(at, p.vx, p.vz, kicked({ speed, slip: p.slip ?? 0, boost: p.boost, rear: w.z < 0 }), dt);
  }
  /** A ring of dust jumping off the ground. */
  thud(x, z, k) {
    this.dust.crown(x, landHeight(this.view.world, x, z), z, k);
  }

  // ── The Moon people's doings ────────────────────────────────────────────
  foes(sim, dt, t) {
    const { view, balls, ring } = this, L = sim.level, list = sim.bolts.filter((o) => o.plasma).slice(0, BALLS);
    balls.count = list.length;
    list.forEach((o, i) => {
      balls.setMatrixAt(i, _m.compose(_a.set(o.x, o.y, o.z), _q.identity(), _b.setScalar(0.9 + 0.2 * Math.sin(t * 40 + o.id))));
      if (dt > 0) view.sparks.burst(o, 1, { color: PLASMA, power: 3, speed: 0.4, up: 0, size: 0.75, life: 0.22, gravity: 0, spread: 0.1 });
    });
    balls.instanceMatrix.needsUpdate = true;
    const boss = sim.enemies.find((e) => e.type === 'mother'), v = boss && view.beasts.get(boss.id);
    ring.visible = boss?.wave !== undefined;
    if (ring.visible) {
      const k = 1 - boss.wave / MOTHER.waveReach;
      ring.position.set(boss.wx, landHeight(L, boss.wx, boss.wz), boss.wz);
      ring.scale.set(boss.wave, 1.1, boss.wave);
      ring.material.uniforms.uK.value = Math.min(1, k * 2.5);
      for (let i = 0; i < 5; i++) if (Math.random() < dt * 60) {
        const a = Math.random() * TAU, x = boss.wx + Math.sin(a) * boss.wave, z = boss.wz + Math.cos(a) * boss.wave;
        view.puffs.burst(V(x, landHeight(L, x, z) + 0.1, z), 2, { wet: true, color: MOONDUST, speed: 1.5, up: 5, size: 0.2, life: 1.6, gravity: MOON.gravity, drag: 0, spread: 0.4 });
      }
    }
    if (v) {
      v.floor = landHeight(L, boss.x, boss.z);
      v.aim = Math.atan2(sim.player.x - boss.x, sim.player.z - boss.z);
      if (boss.state === 'beam') {
        this.lamp.color.set('#8affc8');
        this.lamp.distance = 26;
        this.lamp.position.set(boss.x, boss.y - 5, boss.z);
        this.lamp.intensity = 60;
        // Dust and pebbles going up instead of down.
        for (let i = 0; i < 3; i++) if (Math.random() < dt * 60) {
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * MOTHER.beamR;
          view.puffs.burst(V(boss.x + Math.sin(a) * r, v.floor + 0.2, boss.z + Math.cos(a) * r), 1, { color: '#c8ffe0', speed: 0.3, up: 5, size: 0.13, life: 1.4, gravity: -6, drag: 0.4 });
        }
        if (boss.grip > 0.1) view.shake = Math.max(view.shake, 0.5 * boss.grip);
      }
      if (boss.hp < boss.maxHp * 0.5 && Math.random() < dt * 9) view.puffs.burst(V(boss.x + (Math.random() - 0.5) * 9, boss.y + 0.8, boss.z + (Math.random() - 0.5) * 9), 1, { wisp: true, color: '#4a4a55', speed: 1, up: 2, size: 1.2, life: 1.6, gravity: -0.6, alpha: 0.6, grow: 2 });
    }
    this.gone = this.gone.filter((d) => this.goodbye(sim, d, dt));
  }
  /** Beaten: the little ones sail off head over heels, the saucers come down, and she comes down hardest of all. */
  goodbye(sim, d, dt) {
    const { view } = this, g = d.v.group, L = view.world;
    d.t += dt;
    d.v.uniforms.uFlash.value = Math.max(0, 0.4 - d.t * 3);
    d.vy -= d.g * dt;
    g.position.x += d.vx * dt;
    g.position.y += d.vy * dt;
    g.position.z += d.vz * dt;
    g.rotation.x += d.wx * dt;
    g.rotation.z += d.wz * dt;
    const at = g.position, floor = landHeight(L, at.x, at.z);
    if (d.kind === 'mother') {
      if (Math.random() < dt * 9) {
        const q = at.clone().add(V((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 12));
        view.explode(q, 1.3);
        view.audio.play('boom', { gain: 0.5 });
      }
      view.shake = Math.max(view.shake, 0.35);
    } else if (d.kind !== 'green' && Math.random() < dt * 40) view.puffs.burst(at, 1, { color: '#4a4a55', speed: 0.5, size: 0.6, life: 1.2, gravity: 0, alpha: 0.6, grow: 1.8 });
    if (at.y > floor + d.low && d.t < d.life) return true;
    // Down.
    if (d.kind === 'green') view.sparks.burst(at, 40, { color: SLIME, power: 4, speed: 7, up: 3, size: 0.1, life: 0.7, gravity: 3 });
    else {
      const big = d.kind === 'mother';
      view.explode(V(at.x, floor + 1, at.z), big ? 5 : 1.7);
      view.rings.add(at.x, floor + 0.2, at.z, big ? 34 : 8, big ? 1.3 : 0.5, big ? '#b8ffd8' : '#ffb070');
      view.boom(V(at.x, floor + 3, at.z), big ? 420 : 60, big ? '#c8ffe4' : '#ffb060');
      view.env.shards.burst(at.x, floor + 0.6, at.z, big ? 90 : 16, { spread: big ? 6 : 1.4, height: 1.5, size: big ? 1.1 : 0.4, speed: big ? 14 : 7, up: big ? 14 : 8 });
      this.thud(at.x, at.z, big ? 3 : 1.2);
      view.shake = Math.max(view.shake, big ? 2 : 0.6);
      if (big) view.freeze = Math.max(view.freeze, 0.25);
      view.audio.play(big ? 'slam' : 'boom');
      if (big) view.audio.play('shatter');
    }
    view.scene.remove(g);
    return false;
  }
  death(ev, sim) {
    const { view } = this, v = view.beasts.get(ev.id), p = sim.player;
    if (!v || ev.frozen) return false;
    view.beasts.delete(ev.id);
    const dx = ev.x - p.x, dz = ev.z - p.z, d = Math.hypot(dx, dz) || 1, hit = clamp(Math.hypot(p.vx, p.vz) * 0.35, 3, 11), a = Math.random() < 0.5 ? 1 : -1;
    const how = {
      green: { vx: (dx / d) * hit, vz: (dz / d) * hit, vy: 7.5, g: MOON.gravity * 0.75, wx: 5 * a, wz: 4, low: 0.3, life: 3.4 },
      ufo: { vx: a * 3, vz: p.vz * 0.6, vy: 2, g: 9, wx: 1.2, wz: 4.5 * a, low: 0.4, life: 5 },
      mother: { vx: 0.6, vz: -0.8, vy: 0.4, g: 1.9, wx: -0.1, wz: 0.12, low: 1.5, life: 4.2 },
    }[ev.kind];
    if (!how) return void view.beasts.set(ev.id, v), false;
    this.gone.push({ v, kind: ev.kind, t: 0, ...how });
    const at = V(ev.x, ev.y + (ev.kind === 'green' ? 0.9 : 0), ev.z);
    if (ev.kind === 'green') {
      view.sparks.burst(at, 26, { color: SLIME, power: 5, speed: 8, up: 3, size: 0.09, life: 0.5 });
      view.audio.play('gibber', { pitch: 1.5, bye: true });
    } else {
      view.explode(at, ev.kind === 'mother' ? 2.6 : 1.1);
      view.audio.play('boom');
      view.audio.play('ufo', { down: true });
    }
    view.freeze = Math.max(view.freeze, ev.kind === 'mother' ? 0.22 : 0.06);
    view.shake = Math.max(view.shake, ev.kind === 'mother' ? 1.5 : 0.45);
    return true;
  }

  // ── Camera ──────────────────────────────────────────────────────────────
  shot(sim, ax) {
    if (!this.on) return null;
    const p = sim.player, v = p.voyage;
    if (!v) {
      if (p.buggy) return this.chase(sim, ax);
      // A look at the buggy while it folds itself out.
      const at = this.fold < 2.5 && sim.pickups.find((o) => o.ride === 'buggy');
      if (!at) return null;
      const y = landHeight(sim.level, at.x, at.z);
      return { pos: V(at.x + 4.6, y + 2.6, at.z - 7.2), look: V(at.x - 1.2, y + 1.5, at.z + 1.5), snap: this.fold < 0.05 };
    }
    const at = V(p.x, p.y, p.z);
    if (v.phase === 'launch') return this.liftOff(v.t, sim);
    if (v.phase === 'cruise') {
      // First a look at her from in front, with home behind; then round behind him.
      const s = v.spin ** 2, back = { pos: V(p.x * 0.82, p.y * 0.9 + 5.2, p.z + 14 + s * 4), look: V(p.x * 0.9 + ax * 0.2, p.y * 0.95 + 0.4, p.z - 16) };
      const first = v.since < 3 && !v.blown ? 1 - step(v.since, 1.7, 2.9) : 0;
      if (first <= 0) return back;
      const a = lerp(2.55, Math.PI * 2, 1 - first), r = lerp(15, 14, 1 - first);
      return { pos: V(p.x * 0.82 + Math.sin(a) * r, p.y * 0.9 + lerp(5.2, 2.2, first), p.z + Math.cos(a) * r), look: at.lerp(back.look, 1 - first), snap: true };
    }
    if (v.phase === 'swing') {
      const t = v.t, k = step(t, MOON.undock - 0.5, MOON.undock + 2.6);
      const before = V(p.x + 9 - t, p.y + 3.4, p.z + 14), after = V(p.x + 6.5, p.y + 2.2, p.z + 9.5);
      return { pos: before.lerp(after, k), look: V(p.x, p.y + lerp(-0.6, 1.4, k), p.z - lerp(6, 9, k)), snap: t < 0.05 };
    }
    const L = sim.level, g = landHeight(L, p.x, p.z), up = p.y - g;
    if (v.phase === 'landed') return { pos: V(p.x + 7.4, g + 3.0, p.z + 7.6), look: V(p.x + 0.6, g + 2.8, p.z) };
    // Coming down: over his shoulder, high enough to see where he's going to land.
    const near = 1 - step(up, 2, 14);
    return { pos: V(p.x + lerp(4, 7, near), p.y + lerp(9.5, 3.4, near), p.z + lerp(12, 10.5, near)), look: V(p.x + ax * 0.2, lerp(p.y - 5.5, g + 2.8, near), p.z - lerp(4, 0, near)), snap: v.t < 0.03 };
  }
  /** The launch is cut like a film: him, the pad, down the side of her, the spent half falling away, and him again. */
  liftOff(t, sim) {
    const { env } = this.view, { x, z } = sim.level.pads[0], y0 = env.pad.y, up = climb(t), cabin = V(x, y0 + up + CABIN, z), wide = t < MOON.lift ? 0 : Math.min(1, (t - MOON.lift) / 2.6);
    if (t < 1.15) return { pos: cabin.clone().add(V(-1.9 + t * 0.4, 4.2, 4.1)), look: cabin.clone().add(V(0.25, 0.4, 1.1)), snap: true };
    if (t < 4.9) return { pos: V(x - 15, y0 + 1.7, z + 27), look: V(x, y0 + lerp(12, 13 + up, wide), z), snap: true };
    if (t < 6.9) return { pos: cabin.clone().add(V(-1.6, 5.6, 4.2)), look: cabin.clone().add(V(0.7, -4, -0.2)), snap: true };
    if (t < 9.1) return { pos: V(x - 21, y0 + up + 19 - (t - 6.9) * 2, z + 21), look: V(x, y0 + up + 14 - (t - 6.9) * 2.6, z), snap: true };
    const k = (t - 9.1) / 2;
    return { pos: cabin.clone().add(V(-3.1 - k, 2.3 + k * 0.6, 3.9 + k)), look: cabin.clone().add(V(0.6, 0.7, 0.9)), snap: true };
  }
  /** Behind the buggy and a little to one side, swinging round with it; in a crater, from above and always the same way round, so that up is up. */
  chase(sim, ax) {
    const p = sim.player, L = sim.level, floor = landHeight(L, p.x, p.z) + (rilleAt(L, p.x, p.z)), over = Math.max(0, p.y - floor), arena = sim.active ? sim.encounter?.arena : null;
    this.wide = damp(this.wide ?? 0, arena ? 1 : 0, 2.2, 1 / 60);
    const w = this.wide, s = Math.sin(p.heading), c = Math.cos(p.heading), d = this.camDir ??= V(-s, 0, -c);
    d.lerp(_a.set(-s * (1 - w), 0, lerp(-c, 1, w)), 0.09).normalize();
    this.high = damp(this.high ?? p.y, p.y, 7, 1 / 60);
    const y = this.high, ahead = courseX(L, p.z - 14);
    const pos = V(p.x + d.x * 9.4 * (1 - w * 0.3) - (p.lean ?? 0) * 0.5, Math.max(y, floor) + 4 + over * 0.22, p.z + d.z * (9.4 + w * 6.5)), look = V(lerp(p.x - d.x * 9, ahead, 0.4 * (1 - w)) + ax * 0.5, y + 1.5 - over * 0.12, p.z - d.z * 9);
    const boss = sim.enemies.find((e) => e.def.boss);
    pos.y += w * (boss ? 5 : 3.6);
    if (boss) {
      const bx = clamp(boss.x - p.x, -26, 26), behind = Math.max(0, boss.z - p.z), far = clamp(p.z - boss.z, 0, 34);
      pos.x += bx * 0.3 * w;
      pos.z += (4 + Math.abs(bx) * 0.2 + behind * 0.9) * w;
      pos.y += behind * 0.25 * w;
      look.x += bx * 0.42 * w;
      look.y += clamp(boss.y - p.y, 0, 12) * 0.36 * w;
      look.z += (behind * 0.6 - far * 0.1) * w;
    }
    // Never down inside a crater's rim.
    pos.y = Math.max(pos.y, landHeight(L, pos.x, pos.z) + 1.6);
    return { pos, look };
  }

  // ── Events ──────────────────────────────────────────────────────────────
  handle(ev, sim, hud) {
    if (!this.on) return false;
    const { view } = this, a = view.audio, p = sim.player, bump = (k) => (view.shake = Math.max(view.shake, k)), alien = ['green', 'ufo', 'mother'].includes(ev.kind);
    switch (ev.type) {
      case 'board':
        a.play('pickup');
        if (p.buggy) {
          hud.banner('Moon buggy!', touch() ? 'Jump to bounce, Dash for the rocket. Hit the ramps!' : 'Space to bounce, Shift for the rocket. Hit the ramps!');
          a.play('buggyOn');
        } else if (p.voyage.phase === 'launch') a.play('hatch');
        return true;
      case 'countdown':
        if (ev.n) hud.banner(String(ev.n), '');
        else hud.banner('Lift-off!', '');
        a.play('count', { n: ev.n });
        if (ev.n === 2) a.play('ignite');
        if (!ev.n) bump(1.3);
        return true;
      case 'staging': {
        const at = V(ev.x, ev.y + 12.5, ev.z);
        view.sparks.burst(at, 90, { color: '#ffd9a0', power: 5, speed: 16, up: 0, size: 0.16, life: 0.7, gravity: 0, spread: 1.4 });
        view.puffs.burst(at, 34, { wisp: true, color: '#ffffff', speed: 13, size: 2.2, life: 1.5, gravity: 0, drag: 1.4, alpha: 0.6, grow: 2.4, spread: 1.6 });
        view.boom(at, 160, '#ffe0b0');
        bump(0.9);
        a.play('stage');
        return true;
      }
      case 'space': hud.banner('To the Moon', touch() ? 'Steer with your thumb. Through the rings!' : 'Arrow keys steer. Through the rings!'); a.play('hushNow'); return true;
      case 'bang': {
        this.dock();
        const at = this.ship.userData.vent(V());
        view.explode(at, 2.4);
        view.sparks.burst(at, 3, { color: '#fff4e0', power: 4, speed: 0.4, size: 9, life: 0.2, gravity: 0 });
        view.sparks.burst(at, 120, { color: '#ffb060', power: 5, speed: 22, up: 0, size: 0.12, life: 1.6, gravity: 0, drag: 0.2 });
        view.puffs.burst(at, 40, { wisp: true, color: '#eaf4ff', speed: 11, up: 0, size: 1.2, life: 1.8, gravity: 0, drag: 0.8, alpha: 0.7, grow: 3 });
        view.env.shards.burst(at.x, at.y, at.z, 34, { spread: 0.8, height: 0.8, size: 0.35, speed: 9, up: 5 });
        view.boom(at, 220, '#ffd9b0');
        view.freeze = Math.max(view.freeze, 0.16);
        view.hurt = 0.7;
        bump(2.2);
        hud.banner('BANG!', 'Half the ship is gone. Hold her steady and stay in the rings');
        a.play('bang');
        a.play('alarm');
        return true;
      }
      case 'guide':
        hud.trick(ev.n >= 3 ? 'On course!' : 'Ring!', MOON.ringPoints);
        view.sparks.burst(ev, 40, { color: '#ffe27a', power: 4, speed: 10, up: 0, size: 0.09, life: 0.7, gravity: 0, spread: 2 });
        a.play('halo', { n: (ev.n % 6) + 1 });
        return true;
      case 'guideMissed': a.play('offCourse'); return true;
      case 'clang':
        view.sparks.burst(V((ev.x + p.x) / 2, (ev.y + p.y) / 2, ev.z), 40, { color: '#ffd9a0', power: 5, speed: 10, up: 0, size: 0.08, life: 0.5, gravity: 0 });
        bump(0.9);
        view.freeze = Math.max(view.freeze, 0.05);
        a.play('clamp', { n: 3 });
        a.play('slam', { gain: 0.5 });
        return true;
      case 'swing': hud.banner('Round the far side', 'Hold on. No one can hear us back here'); a.play('farSide'); return true;
      case 'undock': hud.banner('', ''); a.play('hatch'); a.play('earthrise'); bump(0.4); return true;
      case 'goDown': hud.banner('Bring her down', touch() ? 'Hold Engine to slow down. Steer for the yellow ring' : 'Hold Space to slow down. Steer for the yellow ring'); return true;
      case 'touchdownMoon': {
        this.thud(ev.x, ev.z, ev.grade === 'hard' ? 2 : 1.2);
        hud.banner({ perfect: 'Like a feather!', soft: 'We are down!', hard: 'Bumpy!' }[ev.grade], ev.bull ? 'Right in the ring' : '');
        if (ev.points) hud.trick(ev.grade === 'perfect' ? 'Perfect landing' : 'Landing', ev.points);
        bump(ev.grade === 'hard' ? 1.4 : 0.6);
        a.play('slam', { gain: ev.grade === 'hard' ? 1 : 0.4 });
        return true;
      }
      case 'dismount':
        if (sim.cleared === 0) {
          a.play('hatch');
          this.thud(ev.x, ev.z, 0.5);
        } else {
          this.left = { x: ev.x + 2.6, z: ev.z + 1.5, yaw: p.heading + 0.6 };
          hud.banner('The cubs!', 'There, under the glass');
        }
        return true;
      case 'unfold': this.fold = 0; a.play('unfold'); return true;
      case 'encounter':
        hud.banner(ev.title, ev.objective);
        a.play(ev.id === 'contact' ? 'gibber' : 'ufo');
        if (ev.id === 'contact') a.play('eerie');
        return true;
      case 'cleared':
        hud.banner(ev.id === 'contact' ? 'Something is unfolding' : 'The way is open', ev.id === 'contact' ? 'Get in the Moon buggy' : 'On you go');
        view.env.gates.find((g) => g.z === ev.gateZ)?.shatter();
        bump(0.6);
        a.play('fenceOff');
        return true;
      case 'motherComes': a.play('eerie'); a.play('ufo', { big: true }); bump(0.8); return true;
      case 'enrage': hud.banner(ev.title, ev.text); a.play('ufo', { big: true }); a.play('gibber'); return true;
      case 'beamOn': a.play('beam'); return true;
      case 'abduct': hud.banner('Up you go!', ''); view.boom(V(ev.x, ev.y + 2, ev.z), 90, '#8affc8'); bump(0.9); a.play('abduct'); return true;
      case 'plop': view.sparks.burst(ev, 12, { color: PLASMA, power: 5, speed: 4, up: 0, size: 0.14, life: 0.3, gravity: 0 }); a.play('plopBomb'); return true;
      case 'mark': view.rings.add(ev.x, ev.y + 0.12, ev.z, ev.r, ev.time, '#c060ff', 'mark'); return true;
      case 'boltHit':
        if (!ev.plasma) return false;
        view.sparks.burst(ev, 46, { color: PLASMA, power: 5, speed: 11, up: 5, size: 0.12, life: 0.6, gravity: 4 });
        view.boom(V(ev.x, ev.y + 0.5, ev.z), 40, PLASMA);
        view.rings.add(ev.x, ev.y + 0.15, ev.z, 3.4, 0.4, PLASMA);
        this.thud(ev.x, ev.z, 0.6);
        bump(0.4);
        a.play('boom', { gain: 0.45 });
        return true;
      case 'motherSlam':
        view.boom(V(ev.x, ev.y + 2, ev.z), 160, '#a8ffb0');
        view.env.shards.burst(ev.x, ev.y, ev.z, 50, { spread: 6, height: 0.4, size: 0.6, speed: 8, up: 9 });
        this.thud(ev.x, ev.z, 2.6);
        view.freeze = Math.max(view.freeze, 0.08);
        bump(1.9);
        a.play('slam');
        a.play('grenade');
        return true;
      case 'jetOut':
        view.boom(V(ev.x, ev.y, ev.z), 90, '#ffb070');
        view.sparks.burst(ev, 70, { color: FIRE, power: 6, speed: 11, up: -8, size: 0.14, life: 0.6, gravity: 0, spread: 1 });
        hud.trick('Rockets! Out we come', 0);
        bump(1);
        a.play('jetsOn');
        return true;
      case 'jump':
        if (!onMoon(sim.level, p.z)) return false;
        this.thud(p.x, p.z, p.buggy ? 0.5 : 0.25);
        if (p.buggy) this.spring.v += 3.4;
        a.play(p.buggy ? 'boing' : 'hup');
        return true;
      case 'land':
        if (!onMoon(sim.level, p.z)) return false;
        this.thud(p.x, p.z, ev.buggy ? 0.5 + ev.hard : 0.4);
        bump(ev.buggy ? 0.3 + ev.hard * 0.7 : 0.2);
        a.play(ev.buggy ? 'buggyLand' : 'land', { gain: ev.buggy ? 0.5 + ev.hard * 0.6 : 0.7 });
        return true;
      case 'dash':
        if (!p.buggy) return false;
        bump(0.5);
        a.play('jetsOn');
        return true;
      case 'ram':
        view.sparks.burst(ev, 34, { color: SLIME, power: 5, speed: 10, up: 5, size: 0.1, life: 0.5 });
        view.freeze = Math.max(view.freeze, 0.05);
        bump(0.7);
        a.play('punchHit');
        return true;
      case 'windup':
        if (alien) a.play(ev.kind === 'green' ? 'gibber' : 'ufo', ev.kind === 'mother' ? { big: true } : { pitch: 1 + (ev.id % 4) * 0.12 });
        else a.play('servo');
        return true;
      case 'bolt':
        if (!ev.ray) return false;
        view.sparks.burst(ev, 12, { color: SLIME, power: 7, speed: 4, size: 0.1, life: 0.25, gravity: 0 });
        a.play('raygun');
        return true;
      case 'dart': a.play('ufo', { dive: true }); return true;
      case 'death': return alien && this.death(ev, sim);
      case 'iceBreak': {
        const at = V(ev.x, ev.y + ev.h * 0.4, ev.z);
        view.env.shards.burst(ev.x, ev.y + 0.3, ev.z, 46, { spread: ev.size * 0.45, height: ev.h * 0.8, size: 0.6, speed: 5, up: 7 });
        view.puffs.burst(at, 46, { wet: true, color: MOONDUST, speed: 6, up: 4, size: 0.2, life: 2, gravity: MOON.gravity, drag: 0, spread: ev.size * 0.4 });
        bump(0.6);
        view.freeze = Math.max(view.freeze, 0.04);
        a.play('shatter');
        return true;
      }
      case 'won': this.view.env.home.userData.beacon.visible = false; return false;
    }
    return false;
  }
}
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1), DOWN = V(0, -1, 0);
const _a = V(), _b = V(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
