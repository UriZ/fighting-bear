import * as THREE from 'three';
import { BearView } from './bear.js';
import { OrcaView, createBeast } from './beasts.js';
import { bergGeometry, createEnvironment, createReflections } from './environment.js';
import { Beam, Particles, Rings, Slash } from './effects.js';
import { glow, shared } from './materials.js';
import { FLOE_TOP, SWIM_Y, surfaceAt } from '../sim/world.js';
import { ENEMY } from '../sim/tuning.js';
import { framing } from './framing.js';
import { Calls, heard } from '../calls.js';

const CYAN = '#1fa4ff', MAGENTA = '#ff22d0', RED = '#ff2a1a';
const HERO = { x: 1.35, z: -117.2 };
const damp = THREE.MathUtils.damp;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Turns sim state and events into pictures and sound. */
export class GameView {
  constructor(stage, level, audio) {
    this.stage = stage;
    this.level = level;
    this.world = level;
    this.audio = audio;
    this.calls = new Calls();
    const scene = (this.scene = stage.scene);
    scene.environment = createReflections(stage.renderer);
    scene.environmentIntensity = 0.5;
    this.env = createEnvironment(scene, level);
    this.bear = new BearView();
    scene.add(this.bear.group);
    this.cubs = [-1, 1].map((s) => {
      const c = new BearView({ armour: false, shells: 10, length: 0.14 });
      c.group.scale.setScalar(s < 0 ? 0.42 : 0.36);
      c.group.position.set(level.home.x + s * 0.95, 0, level.home.z - 2.6 - (s > 0 ? 0.5 : 0));
      // Cubs have big heads and short limbs.
      c.rig.bones.head.scale.setScalar(1.3);
      scene.add(c.group);
      return c;
    });
    this.beamR = new Beam(CYAN, 1.5);
    this.beamL = new Beam(MAGENTA, 2);
    this.beamE = new Beam(RED, 2.3);
    this.boltBeams = Array.from({ length: 18 }, () => new Beam(RED, 0.6));
    for (const b of [this.beamR, this.beamL, this.beamE, ...this.boltBeams]) scene.add(b.mesh);
    this.sparks = new Particles(1600, { additive: true });
    this.puffs = new Particles(1300, { additive: false });
    scene.add(this.sparks.points, this.puffs.points);
    this.rings = new Rings(scene);
    this.slash = new Slash(MAGENTA, '#0a7dff');
    this.bear.group.add(this.slash.mesh);
    this.lightR = new THREE.PointLight(CYAN, 0, 16, 1.6);
    this.lightL = new THREE.PointLight(MAGENTA, 0, 20, 1.6);
    this.lightE = new THREE.PointLight(CYAN, 0, 14, 1.6);
    scene.add(this.lightR, this.lightL, this.lightE);
    this.beasts = new Map();
    this.dying = [];
    this.fishViews = new Map();
    this.blastT = 0;
    this.blastEnd = V();
    this.shake = 0;
    this.hurt = 0;
    this.camPos = V();
    this.camLook = V();
    this.freeze = 0;
    this.stepT = 0;
    stage.onResize = (h) => {
      this.env.setPixelScale(h * 0.9);
      this.sparks.mat.uniforms.uScale.value = h;
      this.puffs.mat.uniforms.uScale.value = h;
    };
    stage.resize();
    this.buildHeroSet();
    this.warmUp();
  }

  /** Sculpt every animal and compile every shader now, not in the middle of a fight. */
  warmUp() {
    const extras = ['wolf', 'alpha', 'shark', 'orca'].map((type) => createBeast({ type, def: ENEMY[type] }).group);
    const ring = ['wave', 'mark'];
    ring.forEach((k) => this.rings.add(0, 0, 0, 1, 0.01, '#fff', k));
    const spare = this.env.warmIce();
    extras.push(this.fishView(), spare);
    this.scene.add(...extras);
    const saved = [];
    this.scene.traverse((o) => {
      saved.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    this.stage.render();
    for (const [o, v, c] of saved) {
      o.visible = v;
      o.frustumCulled = c;
    }
    this.scene.remove(...extras);
    this.rings.update(1);
  }

  /** Title-screen staging that mirrors the key art. */
  buildHeroSet() {
    const g = (this.hero = new THREE.Group());
    this.heroOrcas = [
      { x: 6.2, z: -123.6, yaw: -0.95, k: 0, y: 0.45 },
      { x: 5.2, z: -131.5, yaw: -0.9, k: 1.7, y: 0.2 },
      { x: 9.6, z: -130, yaw: -0.75, k: 3.1, leap: true },
    ].map((o) => {
      const v = new OrcaView({ boss: false });
      v.group.scale.setScalar(o.leap ? 0.5 : 0.56);
      g.add(v.group);
      return { ...o, v, beam: new Beam(RED, 0.5), t: o.k };
    });
    for (const o of this.heroOrcas) g.add(o.beam.mesh);
    const mat = this.env.ice;
    let seed = 0.37;
    const rng = () => (seed = (seed * 9301.7 + 0.297) % 1);
    for (const [x, z, w, h, d] of [[-10, -131, 12, 7.5, 9], [-15, -126, 8, 4, 7], [21, -138, 13, 9, 10], [15.5, -134.5, 5, 3.4, 5], [-2, -158, 22, 5, 10], [10, -165, 16, 7, 10]]) {
      const m = new THREE.Mesh(bergGeometry(rng, w, h, d, 0.74), mat);
      m.position.set(x, -0.8, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    // Broken ice in the foreground.
    for (const [x, z, s] of [[4.7, -112.6, 1.5], [5.8, -113.9, 1.2], [3.9, -111.7, 0.9], [-2.4, -112.2, 1.1]]) {
      const m = new THREE.Mesh(bergGeometry(rng, s * 1.5, s * 0.8, s * 1.2, 0.6), mat);
      m.position.set(x, 0.3, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    this.scene.add(g);
  }

  // ── Title ───────────────────────────────────────────────────────────────
  title(dt, rawDt) {
    this.hero.visible = true;
    this.bear.setCloseUp(true);
    this.env.heroLight = true;
    this.env.gates.forEach((g) => (g.group.visible = false));
    this.env.beacon.visible = false;
    for (const cub of this.cubs) cub.group.visible = false;
    const t = shared.uTime.value;
    const bear = this.bear;
    bear.group.position.set(HERO.x, FLOE_TOP, HERO.z);
    bear.group.rotation.set(0, 0.42, 0);
    bear.update(dt, { vx: 0, vz: 0, time: t, fire: true, aimPitch: 0, pose: 'hero' });
    bear.group.updateWorldMatrix(true, true);
    const cam = this.stage.camera;
    const swayX = Math.sin(t * 0.22) * 0.2, swayY = Math.sin(t * 0.31) * 0.05;
    if (cam.aspect < 1) {
      // Upright: the bear stands above the title instead of beside it.
      const far = Math.max(1, 0.56 / cam.aspect);
      cam.fov = 46;
      cam.position.set(HERO.x + swayX, 1.9 + swayY, HERO.z + 7 * far);
      cam.lookAt(HERO.x, 0.75, HERO.z);
    } else {
      cam.fov = 36;
      cam.position.set(0.75 + swayX, 2.0 + swayY, -110.7);
      cam.lookAt(0.85, 2.08, -117.2);
    }
    cam.updateProjectionMatrix();

    const from = V(), q = new THREE.Quaternion();
    for (const [side, beam, light, color] of [['R', this.beamR, this.lightR, CYAN], ['L', this.beamL, this.lightL, MAGENTA]]) {
      bear.muzzle(side, from);
      const dir = V(0, 0, 1).applyQuaternion(bear[`cannon${side}`].getWorldQuaternion(q));
      beam.set(from, from.clone().addScaledVector(dir, 34), cam, side === 'R' ? 0.9 : 0.85);
      light.position.copy(from).addScaledVector(dir, 0.5);
      light.intensity = 2.2 + Math.sin(t * 50) * 0.4;
      if (Math.random() < 0.5) this.sparks.burst(from, 1, { color, power: 3, speed: 3, size: 0.035, life: 0.4, dir, gravity: 5 });
    }
    for (const o of this.heroOrcas) {
      o.t += dt;
      const cycle = o.t % 4.2;
      const e = { id: o.k, x: o.x, y: o.y ?? 0, z: o.z, yaw: o.yaw, pitch: 0.3 + Math.sin(o.t * 1.3) * 0.06, speed: 5, t: 0.8, state: cycle > 3.2 ? 'aim' : 'circle', def: { aim: 1 } };
      e.y += Math.sin(o.t * 1.3) * 0.15;
      if (o.leap) {
        const k = (o.t % 3.6) / 2.2;
        e.y = k < 1 ? -2.2 + 4 * 4.2 * k * (1 - k) : -3;
        e.pitch = k < 1 ? 0.95 * (1 - 2 * k) : 0;
        e.x += (k - 0.5) * -4;
        e.z += (k - 0.5) * 3.2;
        e.state = 'leap';
        const wet = k < 0.12 || (k > 0.88 && k < 1.02);
        if (wet && Math.random() < 0.6) this.splash(V(e.x, 0, e.z), 0.5, 10);
      } else if (Math.random() < 0.25) this.puffs.burst(V(e.x - 1, 0.1, e.z + 0.8), 2, { color: '#d8ecf6', speed: 1.5, up: 2.5, size: 0.1, life: 0.6, spread: 0.8 });
      o.v.update(e, dt, t);
      if (!o.leap && cycle > 3.7) {
        const m = o.v.mouth(V());
        const k = (cycle - 3.7) / 0.5;
        const to = V(HERO.x - 5, 3.2, HERO.z + 1);
        o.beam.set(m.clone().lerp(to, k * 0.8), m.clone().lerp(to, Math.min(1, k * 0.8 + 0.3)), cam);
      } else o.beam.hide();
    }
    if (Math.random() < 0.3) this.puffs.burst(V(HERO.x - 0.5, FLOE_TOP + 0.1, HERO.z), 1, { color: '#eef6fb', speed: 1.4, up: 2.4, size: 0.05, life: 0.9, gravity: 4, spread: 0.8 });
    this.finish(dt, rawDt, V(HERO.x, 1, HERO.z));
  }

  beginPlay(sim) {
    this.world = sim.level;
    this.hero.visible = false;
    this.bear.setCloseUp(false);
    this.env.heroLight = false;
    this.env.beacon.visible = true;
    this.env.gates.forEach((g, i) => (g.group.visible = i >= sim.cleared));
    this.reset();
    this.frameShot(sim);
    this.stage.camera.updateProjectionMatrix();
    this.snapCamera(sim);
  }
  reset() {
    for (const b of this.beasts.values()) this.scene.remove(b.group);
    for (const d of this.dying) this.scene.remove(d.view.group);
    for (const f of this.fishViews.values()) this.scene.remove(f);
    this.beasts.clear();
    this.dying = [];
    this.fishViews.clear();
    this.rings.clear();
    this.hurt = this.shake = this.blastT = 0;
    this.calls.reset();
  }
  snapCamera(sim) {
    const { pos, look } = this.cameraGoal(sim, { x: sim.player.x, z: sim.player.z - 10 });
    this.camPos.copy(pos);
    this.camLook.copy(look);
  }
  /** Lens and distance for this screen shape; the boss needs more width than a walk. */
  frameShot(sim) {
    const cam = this.stage.camera;
    const boss = sim.enemies.some((e) => e.type === 'orca');
    const f = framing(50, cam.aspect, boss ? { maxBack: 1.9 } : undefined);
    if (Math.abs(cam.fov - f.fov) > 0.01) {
      cam.fov = f.fov;
      cam.updateProjectionMatrix();
    }
    return f.back;
  }
  cameraGoal(sim, aim) {
    const goal = this.composeShot(sim, aim);
    const back = this.frameShot(sim);
    if (back > 1) goal.pos.sub(goal.look).multiplyScalar(back).add(goal.look);
    return goal;
  }
  composeShot(sim, aim) {
    const p = sim.player;
    const ax = THREE.MathUtils.clamp((aim.x - p.x) * 0.16, -2.4, 2.4);
    const az = THREE.MathUtils.clamp((aim.z - p.z) * 0.12, -1.5, 2.2);
    if (sim.phase === 'won') return { pos: V(p.x + 5.2, 1.75, p.z + 2.6), look: V(p.x * 0.5, 1.5, (p.z + this.level.home.z - 2.6) / 2) };
    const lift = Math.max(p.y, 0);
    const orca = sim.enemies.find((e) => e.type === 'orca');
    if (orca) {
      // Frame the pair: aim between them and back off until both fit.
      const landing = orca.state === 'mark' || orca.state === 'leap';
      const ox = landing ? orca.ex : orca.x, oz = landing ? orca.ez : orca.z;
      const dx = THREE.MathUtils.clamp(ox - p.x, -24, 24);
      const behind = Math.max(0, oz - p.z);
      const back = 11.5 + Math.abs(dx) * 0.3 + behind * 0.95;
      return {
        pos: V(p.x + dx * 0.42, lift * 0.6 + 6.6 + Math.abs(dx) * 0.1 + behind * 0.28, p.z + back),
        look: V(p.x + dx * 0.46 + ax * 0.4, 1.4 + lift * 0.4, p.z - 5 + behind * 0.6),
      };
    }
    return {
      pos: V(p.x * 0.88 - ax * 0.7, lift * 0.6 + 4.3, p.z + 8.6 + az),
      look: V(p.x + ax, 1.9 + lift * 0.5, p.z - 5.5 + az),
    };
  }

  splash(p, size, n = 40) {
    const at = V(p.x, 0.05, p.z);
    this.puffs.burst(at, n, { color: '#dff2fa', speed: 3.2 * size, up: 9 * Math.sqrt(size), size: 0.17 * size, life: 1.1, gravity: 13, spread: 0.7 * size });
    this.puffs.burst(at, n / 4, { color: '#bfe0ee', speed: 2 * size, up: 3, size: 0.9 * size, life: 0.9, gravity: 4, spread: size, alpha: 0.3, grow: 1 });
  }

  // ── Sim events ──────────────────────────────────────────────────────────
  handle(ev, sim, hud) {
    const p = sim.player;
    const a = this.audio;
    const at = V(p.x, p.y, p.z);
    switch (ev.type) {
      case 'blast': {
        this.bear.trigger('fireL');
        this.blastEnd.set(ev.x, ev.y, ev.z);
        this.blastT = 1;
        this.shake = Math.max(this.shake, 0.35);
        a.play('blast');
        break;
      }
      case 'claw': this.bear.trigger('claw'); a.play('claw'); break;
      case 'clawStrike': this.clawStrike(ev, p); break;
      case 'roar':
        this.bear.trigger('roar');
        this.rings.add(p.x, surfaceAt(this.world, p.x, p.z).height + 0.12, p.z, ev.r, 0.7, '#9fe8ff');
        this.puffs.burst(V(p.x, p.y + 0.4, p.z), 70, { color: '#e8f4fb', speed: 11, up: 2, size: 0.3, life: 0.8, drag: 2.5, gravity: 2, alpha: 0.6, grow: 1.5 });
        this.shake = 0.8;
        this.calls.roar();
        a.play('roar');
        break;
      case 'dash': a.play('dash'); this.snowKick(at, 22); break;
      case 'jump': this.snowKick(at, 10); break;
      case 'land': this.snowKick(at, 18); break;
      case 'splash': this.splash(ev, ev.size); a.play('splash'); break;
      case 'hit': {
        const h = V(ev.x, ev.y, ev.z);
        this.sparks.burst(h, 26, { color: '#ffb35a', power: 4, speed: 8, up: 4, size: 0.09, life: 0.5 });
        this.puffs.burst(h, 8, { color: '#f2f7fa', speed: 4, size: 0.3, life: 0.5, alpha: 0.5, grow: 1 });
        const b = this.beasts.get(ev.id);
        if (b) b.flash = 1;
        this.freeze = 0.045;
        a.play('hit');
        break;
      }
      case 'hurt': this.bear.trigger('hurt'); this.hurt = 1; this.shake = 0.6; a.play('hurt'); break;
      case 'windup': a.play(ev.type === 'windup' && this.beasts.get(ev.id)?.rig.bones.fuL ? 'growl' : 'charge'); break;
      case 'lunge': this.snowKick(V(ev.x, surfaceAt(this.world, ev.x, ev.z).height, ev.z), 14); break;
      case 'bolt': this.sparks.burst(ev, 8, { color: RED, power: 5, speed: 4, size: 0.1, life: 0.25 }); a.play('bolt'); break;
      case 'boltHit': this.sparks.burst(ev, 16, { color: '#ff7a3a', power: 4, speed: 6, size: 0.08, life: 0.4 }); break;
      case 'charge': a.play('charge'); break;
      case 'laser': a.play('laser'); break;
      case 'mark': this.rings.add(ev.x, FLOE_TOP + 0.1, ev.z, ev.r, ev.time, '#ff3a20', 'mark'); a.play('whale'); break;
      case 'slam':
        this.rings.add(ev.x, FLOE_TOP + 0.12, ev.z, ev.r * 1.7, 0.6, '#bfeaff');
        this.puffs.burst(V(ev.x, FLOE_TOP + 0.2, ev.z), 120, { color: '#eef6fb', speed: 11, up: 8, size: 0.3, life: 1, spread: 1.6, gravity: 14 });
        this.puffs.burst(V(ev.x, FLOE_TOP + 0.4, ev.z), 26, { color: '#e3f0f8', speed: 7, size: 1.4, life: 1.1, gravity: 1, drag: 2.5, alpha: 0.4, grow: 1.6 });
        this.shake = 1.5;
        a.play('slam');
        break;
      case 'enrage': hud.banner('Raiders!', 'The orca calls its pack'); a.play('whale'); break;
      case 'death': this.kill(ev); break;
      case 'eat': this.sparks.burst(ev, 14, { color: '#7dffc8', power: 2.5, speed: 3, up: 3, size: 0.08, life: 0.6, gravity: 2 }); a.play('eat'); break;
      case 'overheat': a.play('overheat'); this.puffs.burst(this.bear.muzzle('R', V()), 14, { color: '#c8d4dd', speed: 1, up: 3, size: 0.3, life: 0.9, gravity: -2, alpha: 0.4, grow: 2 }); break;
      case 'encounter': hud.banner(ev.title, ev.objective); if (ev.id === 'orca') a.play('whale'); else a.play('growl'); break;
      case 'cleared':
        hud.banner('The way is open');
        this.env.gates.find((g) => g.z === ev.gateZ)?.shatter();
        this.shake = 0.7;
        a.play('shatter');
        break;
      case 'crack':
        this.env.shards.burst(ev.x, 0.6, ev.z, 5, { spread: 1, height: 0.1, size: 0.16, speed: 2.5, up: 4 });
        this.shake = Math.max(this.shake, 0.25 + ev.level * 0.3);
        a.play('crack');
        break;
      case 'hole':
        this.breakIce(ev, 26, { spread: ev.r * 0.8, height: 0.3, size: 0.6, speed: 3, up: 6 });
        this.splash(ev, 1.2);
        break;
      case 'floeBreak':
        this.breakIce(ev, 70, { spread: ev.r * 0.95, height: 0.4, size: 1.3, speed: 2, up: 4 });
        this.splash(ev, 2);
        break;
      case 'iceBreak': {
        const big = ev.h > 5;
        this.breakIce(ev, big ? 90 : 45, { spread: ev.size * 0.45, height: ev.h * 0.8, size: big ? 2 : 0.8, speed: big ? 6 : 5, up: 6 });
        this.sparks.burst(V(ev.x, ev.h * 0.4, ev.z), 30, { color: '#9fe8ff', power: 2.5, speed: 8, up: 4, size: 0.09, life: 0.7, spread: ev.size * 0.4 });
        this.freeze = 0.05;
        break;
      }
      case 'dead': a.play('dead'); break;
      case 'won': this.calls.win(); a.play('win'); break;
    }
  }
  /** Both paws land. A miss still throws up snow or water; a hit stops the world for a moment. */
  clawStrike(ev, p) {
    const dir = V(ev.dx, 0.35, ev.dz);
    if (p.swimming) this.splash(ev, 0.9, 34);
    else if (p.grounded) this.puffs.burst(V(ev.x, ev.y + 0.15, ev.z), 30, { color: '#f1f7fb', speed: 4.5, up: 5, size: 0.2, life: 0.7, gravity: 12, spread: 0.9, dir });
    this.shake = Math.max(this.shake, 0.4);
    if (!ev.hits && !ev.ice) return;
    const at = V(ev.x, ev.y + 1.3, ev.z);
    this.sparks.burst(at, 34, { color: ev.hits ? '#ffc27a' : '#9fe8ff', power: 4.5, speed: 11, up: 4, size: 0.09, life: 0.45, spread: 0.8, dir, drag: 2 });
    this.sparks.burst(at, 3, { color: '#fff1d8', power: 2, speed: 0.5, size: 1.5, life: 0.14, gravity: 0 });
    if (ev.ice) this.env.shards.burst(ev.x, ev.y + 1, ev.z, 9, { spread: 0.7, height: 1, size: 0.3, speed: 5, up: 5 });
    this.freeze = Math.max(this.freeze, 0.09);
    this.shake = Math.max(this.shake, 0.95);
    if (!ev.hits) this.audio.play('hit');
  }
  breakIce(ev, n, opts) {
    this.env.shards.burst(ev.x, ev.y ?? 0.3, ev.z, n, opts);
    this.puffs.burst(V(ev.x, 0.6, ev.z), 22, { color: '#e4f3fa', speed: 4, up: 3, size: 0.8, life: 1, gravity: 1.5, drag: 2, alpha: 0.45, grow: 1.5, spread: opts.spread });
    this.shake = Math.max(this.shake, 0.6);
    this.audio.play('shatter');
  }
  /** A splash as each paw goes in, and churned water behind. */
  swimSpray(p, speed) {
    const { bear } = this;
    if (bear.paddle && !(bear.paddle === 'R' && p.firing)) {
      const h = bear.rig.bones[`hand${bear.paddle}`].getWorldPosition(V()).setY(0.05);
      const k = Math.min(1, speed / 4);
      this.puffs.burst(h, 3 + 17 * k, { color: '#e4f4fb', speed: 1 + 1.6 * k, up: 1.5 + 4 * k, size: 0.14, life: 0.6, spread: 0.2 });
      this.rings.add(h.x, 0.06, h.z, 0.5 + k * 0.7, 1, '#bfe6f5', 'wave', 0.12 + k * 0.14);
    }
    if (speed > 1 && Math.random() < 0.6) {
      // Kicking feet, then foam left on the water.
      const d = 1 / speed;
      const at = V(p.x - p.vx * d, 0.05, p.z - p.vz * d);
      this.puffs.burst(at, 3, { color: '#e4f4fb', speed: 1.2, up: 3.4, size: 0.13, life: 0.6, spread: 0.35 });
      this.puffs.burst(at.setY(0.22), 1, { color: '#cfe8f3', speed: 0.4, up: 0, size: 0.24, life: 1.3, gravity: 0, spread: 0.4, alpha: 0.3, grow: 0.8 });
    }
  }
  snowKick(p, n) {
    const wet = surfaceAt(this.world, p.x, p.z).kind === 'water';
    if (wet) return;
    this.puffs.burst(V(p.x, p.y + 0.1, p.z), n, { color: '#f1f7fb', speed: 2.6, up: 4, size: 0.12, life: 0.8, gravity: 9, spread: 0.45 });
  }
  kill(ev) {
    const view = this.beasts.get(ev.id);
    if (!view) return;
    this.beasts.delete(ev.id);
    const boss = ev.kind === 'orca';
    this.dying.push({ view, t: 0, y: ev.y, life: boss ? 3.4 : 1.7, wolf: ev.kind === 'wolf' || ev.kind === 'alpha', boss });
    const at = V(ev.x, ev.y + 0.8, ev.z);
    this.explode(at, boss ? 2.6 : 1);
    this.freeze = boss ? 0.25 : 0.07;
    this.shake = Math.max(this.shake, boss ? 1.6 : 0.45);
    this.audio.play(boss ? 'slam' : 'hit');
    if (boss) this.audio.play('whale');
  }
  explode(at, s) {
    this.sparks.burst(at, 60 * s, { color: '#ff9a3c', power: 5, speed: 10 * s, up: 5, size: 0.11 * s, life: 0.8, drag: 1.5 });
    this.sparks.burst(at, 6, { color: '#ffd9a0', power: 2.4, speed: 1, size: 1.9 * s, life: 0.22, gravity: 0 });
    this.puffs.burst(at, 12 * s, { color: '#262c38', speed: 2.4 * s, up: 3, size: 0.75 * s, life: 1.5, gravity: -1.4, drag: 1.6, alpha: 0.42, grow: 1.8 });
  }

  fishView() {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: '#ff9a78', roughness: 0.25, metalness: 0.4, emissive: '#ff6a3c', emissiveIntensity: 0.5 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10), m);
    b.scale.set(0.35, 0.62, 1.25);
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4), m);
    t.scale.x = 0.25;
    t.rotation.x = Math.PI / 2;
    t.position.z = -0.46;
    g.add(b, t);
    return g;
  }

  // ── Per frame ───────────────────────────────────────────────────────────
  /** @returns scaled dt, so that heavy hits briefly slow the world */
  timeScale(dt) {
    if (this.freeze <= 0) return dt;
    this.freeze -= dt;
    return dt * 0.12;
  }

  play(sim, dt, rawDt, aim) {
    this.world = sim.level;
    const t = shared.uTime.value;
    const p = sim.player;
    const cam = this.stage.camera;
    const bear = this.bear;

    // Bear.
    const g = bear.group;
    const down = sim.phase === 'dead' ? (this.fall = Math.min(1, (this.fall ?? 0) + dt * 1.6)) : (this.fall = 0);
    g.position.set(p.x, p.y + bear.sink, p.z);
    g.rotation.set(-down * 1.35, p.yaw, 0, 'YXZ');
    if (sim.phase === 'won') {
      const h = this.level.home;
      this.wonYaw = damp(this.wonYaw ?? p.yaw, Math.atan2(h.x - p.x, h.z - 3 - p.z), 4, dt);
      g.rotation.y = this.wonYaw;
    } else this.wonYaw = undefined;
    if (down) g.position.y += down * 0.35;
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    let aimPitch = 0;
    if (p.beamEnd) {
      const d = Math.max(2, Math.hypot(p.beamEnd.x - p.x, p.beamEnd.z - p.z));
      aimPitch = THREE.MathUtils.clamp(Math.atan2(p.beamEnd.y - p.y - 1.6, d), -0.7, 0.6);
    }
    this.pitch = damp(this.pitch ?? 0, aimPitch, 16, rawDt);
    const alive = sim.phase === 'playing';
    bear.update(dt, {
      vx: alive ? p.vx * c - p.vz * s : 0, vz: alive ? p.vx * s + p.vz * c : 0,
      time: t, fire: p.firing, air: !p.grounded && !p.swimming, swim: p.swimming, dash: p.dashT > 0, aimPitch: this.pitch,
    });
    this.slash.update(bear.clawTime);
    g.updateWorldMatrix(true, true);
    const blink = p.invuln > 0 && this.hurt > 0.05 ? 0.35 + 0.35 * Math.sin(t * 40) : 0;
    bear.uniforms.uFlash.value = blink * this.hurt;
    const speed = Math.hypot(p.vx, p.vz);
    this.stepT += dt * speed;
    if (p.grounded && speed > 3 && this.stepT > 2.1) {
      this.stepT = 0;
      this.snowKick(V(p.x, p.y, p.z), 7);
    }
    if (p.swimming) this.swimSpray(p, speed);

    // Cyan beam.
    const from = bear.muzzle('R', V());
    const on = p.firing && p.beamEnd;
    if (on) {
      const to = V(p.beamEnd.x, p.beamEnd.y, p.beamEnd.z);
      this.beamR.set(from, to, cam, 1);
      const hit = p.beamEnd.id !== 0;
      this.lightE.position.copy(to);
      this.lightE.intensity = hit ? 7 : 0;
      if (hit) {
        const back = from.clone().sub(to).normalize();
        this.sparks.burst(to.addScaledVector(back, 0.7), 3, { color: Math.random() < 0.5 ? '#6fdcff' : '#ffc27a', power: 4, speed: 7, up: 3, size: 0.07, life: 0.4, dir: back.multiplyScalar(0.4) });
        const b = this.beasts.get(p.beamEnd.id);
        if (b) b.flash = Math.max(b.flash ?? 0, 0.22);
      } else if (p.beamEnd.block) {
        const back = from.clone().sub(to).normalize();
        this.lightE.intensity = 5;
        this.sparks.burst(to, 2, { color: '#a8ecff', power: 2.5, speed: 6, up: 3, size: 0.07, life: 0.4, dir: back.clone().multiplyScalar(0.5) });
        if (Math.random() < 0.25) this.env.shards.burst(to.x + back.x * 0.3, to.y, to.z + back.z * 0.3, 1, { spread: 0.3, height: 0.2, size: 0.22, speed: 3, up: 4 });
      }
    } else {
      this.beamR.hide();
      this.lightE.intensity = 0;
    }
    this.lightR.position.copy(from);
    this.lightR.intensity = damp(this.lightR.intensity, on ? 6 : 0, 25, rawDt);

    // Magenta blast.
    this.blastT = Math.max(0, this.blastT - dt / 0.38);
    const fl = bear.muzzle('L', V());
    this.beamL.set(fl, this.blastEnd, cam, this.blastT ** 1.4 * 1.5);
    this.lightL.position.copy(fl);
    this.lightL.intensity = this.blastT * 26;
    if (this.blastT > 0.85) this.sparks.burst(fl, 8, { color: MAGENTA, power: 4, speed: 6, size: 0.08, life: 0.4 });

    // Enemies.
    let laser = false;
    for (const e of sim.enemies) {
      let v = this.beasts.get(e.id);
      if (!v) {
        v = createBeast(e);
        this.beasts.set(e.id, v);
        this.scene.add(v.group);
        if (!e.aquatic) this.puffs.burst(V(e.x, e.y + 0.4, e.z), 24, { color: '#eef6fb', speed: 4, up: 4, size: 0.35, life: 0.9, alpha: 0.7, grow: 1 });
      }
      v.update(e, dt, t);
      v.flash = Math.max(0, (v.flash ?? 0) - rawDt * 6);
      v.uniforms.uFlash.value = v.flash * 0.45;
      if (e.aquatic && e.y > -1.2 && e.y < 0.4 && e.speed > 2 && Math.random() < 0.5)
        this.puffs.burst(V(e.x + Math.sin(e.yaw) * e.r, 0.02, e.z + Math.cos(e.yaw) * e.r), e.type === 'orca' ? 4 : 2, { color: '#d8ecf6', speed: 1.6, up: 2.2, size: e.type === 'orca' ? 0.26 : 0.13, life: 0.6, spread: e.r * 0.6 });
      if (e.state === 'windup' && e.type === 'shark' && Math.random() < 0.6) this.sparks.burst(V(e.x, 0.3, e.z), 1, { color: RED, power: 4, speed: 2, up: 3, size: 0.14, life: 0.4, spread: 1 });
      if (e.type === 'orca' && e.state === 'laser') {
        laser = true;
        const m = v.mouth(V());
        const L = e.laserLen ?? 40;
        const to = V(e.x + Math.sin(e.yaw) * L, FLOE_TOP + 0.75, e.z + Math.cos(e.yaw) * L);
        // Dip quickly to skim height, matching the sim's flat hit test.
        const knee = V(e.x + Math.sin(e.yaw) * 6, FLOE_TOP + 0.95, e.z + Math.cos(e.yaw) * 6);
        this.beamE.set(m, to.lerp(knee, 0), cam, 1.15);
        this.sparks.burst(V(p.x + (Math.random() - 0.5) * 2, FLOE_TOP, p.z), 0);
        const k = 5 + Math.random() * Math.max(1, L - 6);
        const sx = e.x + Math.sin(e.yaw) * k, sz = e.z + Math.cos(e.yaw) * k;
        if (surfaceAt(this.world, sx, sz).kind !== 'water') this.sparks.burst(V(sx, FLOE_TOP + 0.2, sz), 3, { color: '#ff7a3a', power: 4, speed: 4, up: 5, size: 0.08, life: 0.4 });
      }
    }
    if (!laser) this.beamE.hide();
    this.boltBeams.forEach((b, i) => {
      const o = sim.bolts[i];
      if (!o) return b.hide();
      b.set(V(o.x - o.vx * 0.075, o.y - o.vy * 0.075, o.z - o.vz * 0.075), V(o.x, o.y, o.z), cam, 1.3);
    });
    this.dying = this.dying.filter((d) => {
      d.t += dt;
      const k = d.t / d.life;
      const q = d.view.group;
      d.view.uniforms.uFlash.value = Math.max(0, 0.4 - d.t * 3);
      if (d.wolf) {
        q.rotation.z = Math.min(1, d.t * 3.4) * 1.5;
        q.position.y = d.y - Math.max(0, k - 0.5) * 2.4;
      } else {
        q.rotation.z += dt * (d.boss ? 0.9 : 2.2);
        q.position.y = d.y - d.t * d.t * 1.5;
      }
      if (d.boss && Math.random() < dt * 7) this.explode(q.position.clone().add(V((Math.random() - 0.5) * 5, 1.5, (Math.random() - 0.5) * 5)), 1.2);
      if (k < 1) return true;
      this.scene.remove(q);
      return false;
    });

    this.env.syncIce(sim.level, dt);

    // Fish.
    const live = new Set();
    for (const f of sim.fish) {
      live.add(f.id);
      let v = this.fishViews.get(f.id);
      if (!v) {
        v = this.fishView();
        this.fishViews.set(f.id, v);
        this.scene.add(v);
      }
      v.position.set(f.x, f.y + Math.sin(t * 5 + f.id) * 0.12, f.z);
      v.rotation.set(0, t * 2 + f.id, Math.sin(t * 13 + f.id) * 0.25);
    }
    for (const [id, v] of this.fishViews)
      if (!live.has(id)) {
        this.scene.remove(v);
        this.fishViews.delete(id);
      }

    // Cubs notice you.
    const homeNear = p.z < -165;
    for (const cub of this.cubs) cub.group.visible = homeNear;
    if (homeNear)
      this.cubs.forEach((cub, i) => {
        const q = cub.group.position;
        q.y = surfaceAt(this.world, q.x, q.z).height + (sim.phase === 'won' ? Math.abs(Math.sin(t * 6 + i * 1.3)) * 0.35 : 0);
        cub.group.rotation.y = Math.atan2(p.x - q.x, p.z - q.z);
        cub.update(dt, { vx: 0, vz: 0, time: t + i * 1.7, air: sim.phase === 'won' && Math.sin(t * 6 + i * 1.3) > 0.2 });
      });

    for (const call of this.calls.update(rawDt, sim.phase)) this.audio.play('papa', { ...call, ...heard(p, this.level.home, this.level.start) });

    // Camera.
    const goal = this.cameraGoal(sim, aim);
    const follow = sim.phase === 'won' ? 1.4 : sim.enemies.some((e) => e.type === 'orca') ? 3.2 : 7;
    this.camPos.x = damp(this.camPos.x, goal.pos.x, follow, rawDt);
    this.camPos.y = damp(this.camPos.y, goal.pos.y, follow * 0.6, rawDt);
    this.camPos.z = damp(this.camPos.z, goal.pos.z, follow, rawDt);
    this.camLook.x = damp(this.camLook.x, goal.look.x, follow, rawDt);
    this.camLook.y = damp(this.camLook.y, goal.look.y, follow * 0.6, rawDt);
    this.camLook.z = damp(this.camLook.z, goal.look.z, follow, rawDt);
    this.shake = Math.max(0, this.shake - rawDt * 2.2);
    const k = this.shake ** 2 * 0.22;
    cam.position.copy(this.camPos).add(V(Math.sin(t * 61) * k, Math.sin(t * 73 + 1) * k, 0));
    cam.lookAt(this.camLook);
    this.finish(dt, rawDt, V(p.x, Math.max(0, p.y), p.z - 4));
  }

  finish(dt, rawDt, focus) {
    this.hurt = Math.max(0, this.hurt - rawDt * 1.6);
    this.stage.grade.uniforms.uHurt.value = this.hurt * 0.65;
    this.sparks.update(dt);
    this.puffs.update(dt);
    this.rings.update(dt);
    this.env.update(dt, focus, this.stage.camera);
  }
}
