// The rescue: what the game looks like when the cubs are the heroes. Three of them run, throw and tumble about;
// their father sits in the marmots' cage at the end of the path until they get him out.
import * as THREE from 'three';
import { TEAM } from '../sim/tuning.js';
import { landHeight } from '../sim/world.js';
import { CUBS } from '../reunion.js';
import { ROAR_QUIET } from '../calls.js';
import { coneGeometry, coneMaterial } from './forestworld.js';
import { FOOT } from './footprints.js';
import { seeing } from './pines.js';
import { bevelBox } from './wear.js';

const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Each has a scarf of its own colour, and so does its picture on the screen. */
export const SCARVES = ['#e0245e', '#1f7ae0', '#f5b400'];
const SNOW = '#f1f7fb';

function createScarf(color) {
  const g = new THREE.Group(), wool = new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.13, 10, 30).rotateX(Math.PI / 2 + 0.32), wool);
  band.scale.y = 1.2;
  g.add(band);
  // Two tails, knotted at the side, with a fringe.
  const tails = [0, 1].map((i) => {
    const t = new THREE.Group(), len = 0.62 + i * 0.16;
    t.add(new THREE.Mesh(bevelBox(0.2, len, 0.05).translate(0, -len / 2, 0), wool));
    for (let k = 0; k < 4; k++) t.add(new THREE.Mesh(bevelBox(0.03, 0.12, 0.03).translate(-0.075 + k * 0.05, -len - 0.05, 0), wool));
    t.position.set(0.42 + i * 0.1, -0.14, 0.36 - i * 0.14);
    t.rotation.set(-0.25, 0.4, 0.12 + i * 0.2);
    g.add(t);
    return t;
  });
  g.traverse((o) => (o.castShadow = true));
  return { group: g, tails };
}

export class Crew {
  constructor(view) {
    this.view = view;
    this.scarves = view.cubs.map((c, i) => {
      const s = createScarf(SCARVES[i]);
      s.group.visible = false;
      c.rig.attach('neck', s.group, [0, 2.04, 0.04]);
      return s;
    });
    const snow = new THREE.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.95, emissive: '#7fa6cc', emissiveIntensity: 0.18, flatShading: true });
    this.balls = Array.from({ length: 46 }, () => this.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), snow)));
    const cone = coneGeometry(), wood = coneMaterial();
    this.cones = Array.from({ length: 12 }, () => this.add(new THREE.Mesh(cone, wood)));
    // A soft ring under the one being played.
    this.ring = this.add(new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.75, depthWrite: false })));
    this.ring.castShadow = false;
    this.off();
  }
  add(m) {
    m.visible = false;
    m.castShadow = true;
    this.view.scene.add(m);
    return m;
  }
  /** Back to an ordinary level: put everything away. */
  off() {
    for (const m of [...this.balls, ...this.cones, this.ring]) m.visible = false;
    for (const s of this.scarves) s.group.visible = false;
    this.view.cubs.forEach((c, i) => {
      c.setCloseUp(true);
      c.group.rotation.set(0, 0, 0);
      c.uniforms.uFlash.value = 0;
      c.rig.bones.head.scale.setScalar(CUBS[i].head);
    });
    this.view.bear.group.add(this.view.slash.mesh);
    // Far from the cage he isn't drawn; anywhere else he must be.
    this.view.bear.group.visible = true;
    this.on = false;
  }
  start(sim) {
    if (!sim.team) return this.on && this.off();
    this.on = true;
    for (const s of this.scarves) s.group.visible = true;
    this.state = this.view.cubs.map(() => ({ busy: 0, flash: 0, step: 0, up: false }));
    this.sit = 1;
    this.floor = undefined;
    this.answer = 0;
    // Nobody here has a beam weapon.
    const v = this.view;
    for (const b of [v.beamR, v.beamL, v.beamF, ...v.rounds, ...v.tracers]) b.hide();
    v.lightR.intensity = v.lightL.intensity = v.lightE.intensity = 0;
  }
  /** The three as the sim has them, by who they are. */
  cast(sim) {
    const list = [];
    list[sim.cub] = sim.player;
    for (const m of sim.mates) list[m.who] = m;
    return list;
  }
  /** Where the bear is: in his cage. */
  papa(sim) {
    const { x, z } = sim.level.home;
    return { x, y: landHeight(sim.level, x, z), z };
  }

  update(sim, dt, rawDt, t) {
    const v = this.view, L = sim.level, p = sim.player, bear = v.bear, won = sim.phase === 'won';
    // Papa: sitting on the snow behind the bars, weapons gone, watching them come.
    const at = this.papa(sim), g = bear.group;
    bear.wield(null);
    bear.cannonL.visible = bear.cannonR.visible = false;
    bear.tow(false);
    bear.belt.visible = false;
    bear.wear(false, false, 1);
    v.look(false, 1);
    bear.rig.warmth.value = 0.2;
    if (won) v.reunite(sim, dt);
    else {
      v.meet = undefined;
      v.wonYaw = Math.atan2(p.x - at.x, p.z - at.z) * 0.6;
    }
    this.sit = damp(this.sit, won ? 0 : 1, 2.5, dt);
    g.position.set(at.x, at.y, at.z);
    g.rotation.set(0, v.wonYaw, 0);
    g.visible = p.z < at.z + 75;
    bear.update(dt, {
      vx: 0, vz: 0, time: t, free: true,
      hug: v.meet ? { open: v.meet.open, wrap: v.meet.wrap, sit: Math.max(v.meet.sit, this.sit), lift: v.meet.lift } : { sit: this.sit },
    });
    g.updateWorldMatrix(true, true);
    if (g.visible) v.steam(bear, dt, { wet: false, faint: true });

    if (!won) this.cast(sim).forEach((c, i) => this.pose(sim, c, i, dt, t));
    else v.slash.update(-1);
    v.env.beacon.visible = !won;
    // With their heads down in the hug, the scarves draw in round their necks.
    this.snug = damp(this.snug ?? 0, won ? 1 : 0, 3, dt);
    for (const s of this.scarves) s.group.scale.set(1 - this.snug * 0.2, 1 + this.snug * 0.25, 1 - this.snug * 0.2);
    bear.setCloseUp(won);
    if (won) for (const c of v.cubs) c.setCloseUp(true);
    this.ring.visible = !won && sim.phase === 'playing';
    if (this.ring.visible) {
      this.ring.position.set(p.x, landHeight(L, p.x, p.z) + 0.07, p.z);
      this.ring.material.color.set(SCARVES[sim.cub]);
      this.ring.scale.setScalar(CUBS[sim.cub].size * 2 + (this.pop = damp(this.pop ?? 0, 0, 6, rawDt)));
    }
    seeing.uSee.value.set(p.x, p.y + 0.7, p.z);
    // Snowballs, trailing powder; the big one ploughs it up.
    this.balls.forEach((m, i) => {
      const b = sim.balls[i];
      m.visible = !!b;
      if (!b) return;
      m.position.copy(b);
      m.scale.setScalar(b.r);
      if (b.roll) {
        m.rotation.set(b.t * 11 * Math.cos(Math.atan2(b.vx, b.vz)), 0, -b.t * 11 * Math.sin(Math.atan2(b.vx, b.vz)));
        v.puffs.burst(V(b.x, b.y - b.r * 0.6, b.z), 3, { color: SNOW, speed: 3, up: 3.5, size: 0.24, life: 0.7, gravity: 11, spread: b.r * 0.6 });
        v.shake = Math.max(v.shake, 0.16);
      } else {
        m.rotation.set(b.t * 9, b.id, b.t * 6);
        if (Math.random() < 0.7) v.puffs.burst(b, 1, { color: '#ffffff', speed: 0.3, up: 0, size: b.r * 0.55, life: 0.3, gravity: 1, alpha: 0.7 });
      }
    });
    const cones = sim.bolts.filter((b) => b.cone);
    this.cones.forEach((m, i) => {
      const b = cones[i];
      m.visible = !!b;
      if (!b) return;
      m.position.copy(b);
      m.scale.setScalar(0.42);
      m.rotation.set(b.t * 13, b.id, b.t * 7);
    });
    // Trees coming down drag a cloud of snow with them.
    for (const f of sim.falls) {
      const k = Math.min(1, f.t / TEAM.timber.time) ** 2.6 * 1.5, h = f.h * (0.4 + Math.random() * 0.55);
      v.puffs.burst(V(f.x + f.dx * Math.sin(k) * h, landHeight(L, f.x, f.z) + Math.cos(k) * h, f.z + f.dz * Math.sin(k) * h), 3, { color: SNOW, speed: 1, up: 0.5, size: 0.5, life: 1.1, gravity: 5, spread: 1, alpha: 0.75, grow: 1.3 });
    }
    // Now and then a bough lets go of its snow.
    if (Math.random() < dt * 0.7) {
      const near = L.obstacles.filter((o) => o.look === 'pine' && Math.hypot(o.x - p.x, o.z - p.z) < 24), o = near[Math.floor(Math.random() * near.length)];
      if (o) this.shed(o, 0.35);
    }
    // They call for him, and from far off through the trees he answers.
    if (this.answer > 0 && (this.answer -= rawDt) <= 0 && sim.phase === 'playing') v.audio.roar({ gain: 0.06 + 0.4 * clamp(1 - (p.z - at.z) / 210, 0, 1) ** 2 });
  }
  calls(list, sim) {
    const v = this.view;
    for (const c of list) {
      const who = this.cast(sim)[c.cub];
      v.audio.play('papa', { ...c, gain: sim.phase === 'won' ? 0.9 : 0.42, cut: 6500, wet: 0.35, pan: clamp((who.x - sim.player.x) * 0.08, -0.7, 0.7) });
      if (!c.happy && sim.phase === 'playing') this.answer = ROAR_QUIET * 0.8;
    }
  }

  pose(sim, c, i, dt, t) {
    const v = this.view, cub = v.cubs[i], g = cub.group, s = this.state[i], size = CUBS[i].size, mine = c === sim.player;
    const out = c.down > 0 || (mine && sim.phase === 'dead');
    s.busy = Math.max(0, s.busy - dt);
    s.flash = Math.max(0, s.flash - dt * 3);
    s.lie = damp(s.lie ?? 0, out ? 1 : 0, 9, dt);
    s.slide = damp(s.slide ?? 0, mine && c.slide > 0 ? 1 : 0, 18, dt);
    s.roll = mine && c.dashT > 0 ? (s.roll ?? 0) + dt / 0.28 : 0;
    g.visible = true;
    // Flat on his back with his feet in the air; belly down for the slide; head over heels for a roll.
    const tip = -s.lie * 1.45 + s.slide * 1.35 + Math.min(1, s.roll) * Math.PI * 2, mid = 1.15 * size;
    g.rotation.set(tip, c.yaw, s.slide * Math.sin(t * 30) * 0.06, 'YXZ');
    const back = mid * Math.sin(tip);
    g.position.set(c.x - Math.sin(c.yaw) * back, c.y + mid - mid * Math.cos(tip) - (s.lie + s.slide) * size * 0.72, c.z - Math.cos(c.yaw) * back);
    const co = Math.cos(c.yaw), si = Math.sin(c.yaw), k = out ? 0 : 0.62 / size, speed = Math.hypot(c.vx, c.vz);
    cub.setCloseUp(mine);
    cub.update(dt, {
      vx: (c.vx * co - c.vz * si) * k, vz: (c.vx * si + c.vz * co) * k, time: t + i * 1.7,
      alert: sim.enemies.length > 0, dash: !out && c.grounded && s.busy <= 0 && speed > 5, air: !c.grounded || out || s.slide > 0.5, aimPitch: 0,
    });
    // No teeth, unless they mean it.
    const jaw = cub.rig.bones.jaw.rotation, cross = Math.max(cub.s.roar, cub.s.claw, cub.s.hurt);
    jaw.x = Math.min(jaw.x, THREE.MathUtils.lerp(-0.46, 0.2, cross));
    for (const f of cub.teeth) f.visible = cross > 0.15;
    this.scarves[i].tails.forEach((f, j) => {
      f.rotation.x = -0.25 - Math.min(1.5, speed * 0.16) - Math.sin(t * (6 + speed) + j + i) * (0.06 + speed * 0.014);
    });
    cub.uniforms.uFlash.value = Math.max(cub.uniforms.uFlash.value, s.flash * 0.5) * (0.6 + 0.4 * Math.sin(t * 40));
    if (mine) {
      if (v.slash.mesh.parent !== g) g.add(v.slash.mesh);
      v.slash.update(cub.clawTime);
    }
    g.updateWorldMatrix(true, true);
    if (!out) v.steam(cub, dt, { size: size * 0.95, wet: false, faint: !mine });
    // Little paw prints, three trails of them side by side.
    const landed = c.grounded && s.up;
    s.up = !c.grounded;
    if (c.grounded && !out)
      for (const f of landed ? [{ side: 1, x: 0.4, z: 0.1 }, { side: -1, x: -0.4, z: -0.15 }] : cub.steps) {
        const q = g.localToWorld(V(f.x, 0, f.z));
        v.tracks.paws.add(sim.level, q.x, q.z, c.yaw - f.side * 0.16, f.side, 1, FOOT.bear, size);
        v.footfall(q.setY(c.y), { size, hard: landed ? 0.5 : 0, quiet: mine ? 0.7 : 0.25 });
      }
    if (s.slide > 0.3) v.snowKick(V(c.x, c.y, c.z), 5);
  }
  /** Who else sees stars: cubs knocked flat, dazed marmots, and their king when he has met a tree. */
  dizzy(sim) {
    const stars = (o, id, r, center) => ({ id, x: o.x, y: o.y, z: o.z, yaw: o.yaw, r, shock: 1, def: { center } });
    return [
      ...this.cast(sim).flatMap((c, i) => (c.down > 0.3 ? [stars(c, `cub${i}`, 0.35, 0)] : [])),
      ...sim.enemies.filter((e) => e.stun > 0.2 || (e.state === 'tired' && e.dizzy > 2)).map((e) => stars(e, e.id, e.r * 0.8, e.def.center * 1.15)),
    ];
  }

  /** Closer and lower than behind the bear: they are small, and the trees are tall. */
  shot(sim, ax, az) {
    const p = sim.player, L = sim.level, ground = landHeight(L, p.x, p.z);
    this.floor = damp(this.floor ?? ground, ground, 2.5, 1 / 60);
    const y = this.floor, lift = Math.max(0, p.y - ground), boss = sim.enemies.find((e) => e.type === 'chief');
    const far = (this.wide = damp(this.wide ?? 0, sim.active ? 1 : 0, 2, 1 / 60));
    if (boss) {
      const dx = clamp(boss.x - p.x, -18, 18), behind = Math.max(0, boss.z - p.z);
      return { pos: V(p.x + dx * 0.4, y + 4.9 + Math.abs(dx) * 0.1 + behind * 0.3 + lift * 0.4, p.z + 8.4 + Math.abs(dx) * 0.3 + behind * 0.95), look: V(p.x + dx * 0.45 + ax * 0.4, y + 1.3 + lift * 0.4, p.z - 4 + behind * 0.6) };
    }
    return { pos: V(p.x * 0.94 - ax * 0.6, y + 2.75 + far * 1.1 + lift * 0.5, p.z + 6.2 + far * 1.4 + az * 0.7), look: V(p.x + ax * 0.8, y + 1.55 + lift * 0.5 + far * 0.15, p.z - 5 + az) };
  }

  /** Snow coming down off a tree. */
  shed(o, k) {
    const v = this.view, y = landHeight(v.world, o.x, o.z), n = Math.round(46 * k);
    v.env.pines.knock(o.id, k);
    for (let i = 0; i < 4; i++) {
      const h = o.h * (0.2 + i * 0.17), r = (1 - h / o.h) * o.h * 0.2;
      v.puffs.burst(V(o.x, y + h, o.z), n / 3, { color: SNOW, speed: 0.8, up: -0.5, size: 0.24, life: 1.5, gravity: 5, spread: r, alpha: 0.85, grow: 0.9 });
    }
  }
  /** An event from the sim. True when it has been dealt with. */
  handle(ev, sim, hud) {
    const v = this.view, a = v.audio, p = sim.player, me = v.cubs[sim.cub], st = this.state, at = V(ev.x ?? p.x, ev.y ?? p.y, ev.z ?? p.z);
    const powder = (q, n, s = 1) => v.puffs.burst(q, n, { color: SNOW, speed: 3.5 * s, up: 3 * s, size: 0.16 * s, life: 0.6, gravity: 9, spread: 0.2 * s });
    switch (ev.type) {
      case 'toss':
        v.cubs[ev.who].trigger(ev.swipe ? 'claw' : 'toss');
        st[ev.who].busy = 0.7;
        a.play('toss', { who: ev.who, gain: ev.mate ? 0.4 : 1 });
        return true;
      case 'special':
        hud.trick(ev.name, 0);
        me.trigger('toss');
        st[ev.who].busy = 0.8;
        v.shake = Math.max(v.shake, 0.35);
        powder(V(p.x, p.y + 0.5, p.z), 40, 1.4);
        a.play('blast');
        return true;
      case 'ballHit': {
        const hit = ev.on && v.beasts.get(ev.on);
        if (hit) hit.flash = Math.max(hit.flash ?? 0, 0.3);
        powder(at, ev.big ? 90 : 9 + ev.r * 60, ev.big ? 2.4 : 0.7 + ev.r * 2);
        a.play('snowhit', { big: ev.big, gain: ev.on ? 1 : 0.45 });
        return true;
      }
      case 'hit': {
        // A puff of snow has shown it already: just a flicker, and stars for the big ones.
        const b = v.beasts.get(ev.id);
        if (b) {
          b.flash = Math.max(b.flash ?? 0, 0.35);
          b.life?.hit(ev.x - p.x, ev.z - p.z, 0.8);
        }
        return true;
      }
      case 'switch':
        this.pop = 1.6;
        powder(at, 26);
        hud.trick(`${TEAM.cubs[ev.who].name}!`, 0);
        a.play('papa', { cub: ev.who, happy: true, gain: 0.5, cut: 9000, wet: 0.1, pan: 0 });
        return true;
      case 'nap': a.play('squeak', { low: true }); return true;
      case 'faint':
        hud.trick(`${TEAM.cubs[ev.who].name} needs a rest`, 0);
        v.snowKick(at, 30);
        a.play('thud');
        return true;
      case 'wake':
        hud.trick(`${TEAM.cubs[ev.who].name} is back!`, 0);
        powder(at, 30, 1.3);
        a.play('pickup');
        return true;
      case 'ouch':
        v.cubs[ev.who].trigger('hurt');
        st[ev.who].flash = 1;
        return true;
      case 'hurt':
        me.trigger('hurt');
        st[sim.cub].flash = 1;
        v.hurt = 1;
        v.shake = 0.6;
        a.play('hurt', { cub: sim.cub });
        return true;
      case 'claw': me.trigger('claw'); st[sim.cub].busy = 0.7; a.play('claw'); return true;
      case 'roar':
        me.trigger('roar');
        st[sim.cub].busy = 1.2;
        v.rings.add(p.x, landHeight(sim.level, p.x, p.z) + 0.12, p.z, ev.r, 0.7, '#ffe2b0');
        v.blowGround(p, 0.75);
        // It shakes the snow out of every tree around.
        for (const o of sim.level.obstacles) if (o.look === 'pine' && Math.hypot(o.x - p.x, o.z - p.z) < ev.r + 2) this.shed(o, 0.6);
        v.shake = 0.6;
        v.calls.roar();
        a.play('cubroar', { who: sim.cub });
        return true;
      case 'blockHit':
        if (ev.look === 'pine') this.shed(ev, 0.5);
        else powder(V(ev.x, ev.y + 1.6, ev.z + 2), 14);
        a.play('knock');
        return true;
      case 'fell':
        v.env.fell(ev);
        this.shed(ev, 1);
        hud.trick('Timber!', 0);
        a.play('timber');
        return true;
      case 'timber':
        for (let i = 0; i < 7; i++) v.puffs.burst(V(ev.x + ev.dx * ev.h * (i / 7 - 0.45), landHeight(sim.level, ev.x, ev.z) + 0.3, ev.z + ev.dz * ev.h * (i / 7 - 0.45)), 24, { color: SNOW, speed: 5, up: 4, size: 0.42, life: 1.3, gravity: 6, spread: 0.8, alpha: 0.8, grow: 1.4 });
        v.shake = Math.max(v.shake, 1);
        a.play('slam');
        return true;
      case 'pop':
        powder(V(ev.x, ev.y + 0.2, ev.z), ev.big ? 90 : 34, ev.big ? 2.2 : 1.3);
        a.play(ev.big ? 'thud' : 'whistle');
        return true;
      case 'squeak': a.play('squeak'); return true;
      case 'thud': v.snowKick(at, 26); a.play('thud'); return true;
      case 'whistle':
        a.play('whistle', { king: true });
        hud.trick('He whistles for help!', 0);
        return true;
      case 'throw': a.play('squeak', { short: true }); return true;
      case 'windup': a.play('chitter', { king: ev.kind === 'chief' }); return true;
      case 'boltHit':
        if (!ev.cone) return false;
        v.sparks.burst(at, 5, { color: '#b9783f', power: 1.2, speed: 4, up: 3, size: 0.07, life: 0.5 });
        powder(at, 8);
        a.play('knock');
        return true;
      case 'iceBreak':
        if (ev.look !== 'cage') return false;
        v.env.cage.open();
        v.shake = Math.max(v.shake, 1);
        v.freeze = Math.max(v.freeze, 0.12);
        powder(V(ev.x, ev.y + 1.5, ev.z), 120, 2.2);
        v.env.shards.burst(ev.x, ev.y + 1, ev.z, 60, { spread: 2, height: 2, size: 0.4, speed: 7, up: 7 });
        a.play('timber');
        a.play('shatter');
        hud.banner('Papa is free!');
        return true;
      case 'encounter':
        hud.banner(ev.title, ev.objective);
        a.play('whistle', { king: ev.id === 'chief' });
        return true;
      case 'cleared':
        hud.banner(sim.encounter ? 'The way is open' : 'Break the cage!', sim.encounter ? '' : 'Papa is waiting');
        v.env.gates.find((q) => q.z === ev.gateZ)?.shatter();
        v.shake = 0.7;
        a.play('timber');
        return true;
      case 'mark': v.rings.add(ev.x, ev.y + 0.12, ev.z, ev.r, ev.time, '#ff3a20', 'mark'); a.play('rumble'); return true;
      case 'won': v.calls.win(); a.play('win'); a.play('roar'); return true;
      default: return false;
    }
  }
}
