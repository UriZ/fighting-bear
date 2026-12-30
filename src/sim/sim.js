import { approach, clamp, createRng, wrapAngle } from './math.js';
import { SWIM_Y, buildWorld, floeAt, gravityAt, halfAt, isWater, onMoon, pushOut, rayHit, surfaceAt } from './world.js';
import { BEAM, BLAST, CLAW, DIVE, FISH, GOALIE, GRINDER, ICE, MISSILE, MOON, PLAYER, RIDE, ROAR, SKATE, SUB, TANK, WEAPONS, WHALE } from './tuning.js';
import { solidIce } from './glacier.js';
import { diveRange, updateDepth } from './dive.js';
import { updatePlunge } from './plunge.js';
import { mount, updateRide } from './ride.js';
import { bodyDist } from './seabeasts.js';
import { seaHeight } from './sea.js';
import { updateMissiles } from './missiles.js';
import { updateBelt } from './belt.js';
import { addCases, dropFind, giveFind, placeFinds, reaches, shakeFinds, updateFinds } from './finds.js';
import { updateGrenades } from './grenades.js';
import { fireIcicle, updateSpikes } from './icicles.js';
import { fireGuns } from './guns.js';
import { openCrack, riverAt, updateLava } from './lava.js';
import { updateSword } from './sword.js';
import { shakeIcicles, updateIcicles } from './cavebeasts.js';
import { chill, createEnemy, damageScale, targetable, updateEnemy } from './enemies.js';
import { lastStand } from './dragons.js';
import { CREW, faint, fell, gather, hurtCub, standing, updateBalls, updateCubWeapons, updateFalls, updateMates } from './team.js';
import { keepOnLedge } from './jets.js';
import { parkLander, unfoldBuggy } from './moon.js';
import { goDownTheDrain, updateDrain } from './drain.js';
import { goOff } from './bathbeasts.js';
import { newSkates, updatePucks, updateSkates, updateStick } from './skate.js';
import { padded } from './lakebeasts.js';
import { crackCheck, startAvalanche, updateAvalanche } from './avalanche.js';

export const STEP = 1 / 60;
export const NO_INPUT = Object.freeze({
  moveX: 0, moveZ: 0, aimX: 0, aimZ: -100, fire: false, blast: false, claw: false, roar: false, jump: false, dash: false, jets: false,
  /** `weapon` picks one by name, `swap` steps through them; `aiming` means the aim is deliberate. */
  weapon: null, swap: 0, aiming: false, shades: false, belt: false,
  /** Under water: 1 swims up, -1 down. */
  rise: 0,
});

/**
 * The whole game without any rendering. The view reads state and drains
 * `events`; nothing here knows about three.js, so it can be tested headless.
 */
export class Sim {
  constructor(level, { seed = 7, weapons = ['laser'], shades = false, belt = false } = {}) {
    this.source = level;
    this.level = buildWorld(level);
    this.rng = createRng(seed);
    this.nextId = 1;
    this.time = 0;
    this.phase = 'playing';
    this.events = [];
    this.enemies = [];
    this.fish = [];
    this.bolts = [];
    /** Homing missiles in the air, and the enemies they would go for: `{ id, t, need, on }`. */
    this.missiles = [];
    this.grenades = [];
    this.locks = [];
    this.cleared = 0;
    this.active = false;
    this.wave = 0;
    this.waveDelay = 0;
    this.stats = { kills: 0, deaths: 0, time: 0 };
    this.score = 0;
    /** On the rescue he plays one of the cubs, `cub`, and the others are `mates`: see team.js. They carry no guns. */
    this.team = !!level.cubs;
    this.cub = 0;
    this.mates = [];
    this.balls = [];
    this.falls = [];
    this.weapons = this.team ? ['snow'] : [...weapons];
    this.weapon = this.weapons.at(-1);
    /** Infrared shades: whether he has found them, and whether they're over his eyes. */
    this.shades = shades && !this.team;
    this.infrared = false;
    /** The shock belt, and the wave running out from it: `{ r, hit }`. */
    this.belt = belt && !this.team;
    this.pulse = null;
    /** The mini sub he holds on to under water. Once found it's his for the rest of the dive. */
    this.sub = false;
    /** Skates, once he has them; how elegant he is being, 0 to 100, and how long he stays golden; pucks, wet ice, goals. */
    this.skates = false;
    this.grace = this.graceT = this.gold = this.goals = 0;
    this.pucks = [];
    this.slicks = [];
    /** Ice falling out of the sky: `{ id, x, z, t }`. */
    this.falling = [];
    /** What there is to find: `pickups` are out in the level, `finds` are still being carried by enemies. */
    placeFinds(this);
    if (this.level.board) this.pickups.push({ ...this.level.board, id: 'board', board: true });
    /** Where the lander came down on the Moon, once it has. */
    this.lander = null;
    /** Spikes in the air from the icicle gun. */
    this.spikes = [];
    this.spawned = 0;
    this.check = null;
    this.placePlayer(level.start);
    if (level.bath) goDownTheDrain(this);
  }

  /** The encounter being fought, or the next one ahead. */
  get encounter() {
    return this.level.encounters[this.cleared] ?? null;
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  placePlayer({ x, z }) {
    this.player = {
      x, z, y: surfaceAt(this.level, x, z).height, vx: 0, vy: 0, vz: 0, yaw: Math.PI,
      radius: PLAYER.radius, hp: PLAYER.hp, heat: 0, overheated: false, firing: false, beamEnd: null,
      blastCd: 0, clawCd: 0, clawT: 0, roarCd: 0, dashCd: 0, dashT: 0, dashX: 0, dashZ: 0, invuln: 1,
      grounded: true, swimming: false, shotT: 0, shots: 0, riding: false,
      beltCd: 0, beltT: 0,
      ammo: MISSILE.salvo, reload: 0, salvo: false, launchT: 0, trigger: null,
      loadT: 0, lob: 0,
      diving: false, under: false,
    };
    if (this.team) gather(this);
    if (this.level.kind !== 'deep') return;
    Object.assign(this.player, { diving: true, swimming: true, grounded: false, y: Math.max(DIVE.cruise, diveRange(this.level, x, z)[0]) });
  }

  spawn(spec) {
    const e = createEnemy(this, spec);
    giveFind(this, e);
    this.enemies.push(e);
    this.emit('spawn', { id: e.id, kind: e.type });
    return e;
  }

  /** Return to the last checkpoint with the current encounter reset. */
  respawn() {
    if (this.phase !== 'dead') return;
    const wasActive = this.active;
    this.enemies = [];
    this.fish = [];
    this.bolts = [];
    this.missiles = [];
    this.pucks = [];
    this.slicks = [];
    this.grace = this.gold = 0;
    this.grenades = [];
    this.locks = [];
    this.pulse = null;
    this.falling = [];
    this.spikes = [];
    this.avalanche = null;
    this.seracs = [];
    this.active = false;
    this.wave = 0;
    this.phase = 'playing';
    this.level = buildWorld(this.source);
    const L = this.level;
    L.clock = this.time;
    addCases(this);
    parkLander(this);
    if (L.spawns && !wasActive) {
      const c = this.check;
      this.placePlayer(c ?? L.start);
      this.spawned = c ? L.spawns.filter((s) => s.at > c.z).length : 0;
      // Past the end of the ride he's back on his feet (on Mars, say), not put back in the rocket.
      if (c && !(L.rideEnd && c.z < L.rideEnd)) mount(this);
      else if (!c && L.board && !this.pickups.some((o) => o.board)) this.pickups.push({ ...L.board, id: 'board', board: true });
    } else {
      this.placePlayer(this.encounter?.checkpoint ?? L.encounters.at(-1).checkpoint);
      if (this.encounter?.mounted) mount(this);
    }
    this.emit('respawn');
  }

  update(dt, input = NO_INPUT) {
    if (this.phase !== 'playing') return;
    this.time += dt;
    this.stats.time += dt;
    this.level.clock = this.time;
    this.updatePlayer(dt, input);
    this.updateWeapons(dt, input);
    for (const e of [...this.enemies]) {
      if (this.phase !== 'playing') return;
      if (e.hp <= 0) continue;
      e.kx *= Math.exp(-6 * dt);
      e.kz *= Math.exp(-6 * dt);
      updateEnemy(this, e, dt);
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.updateBolts(dt);
    this.updateFalling(dt);
    if (this.team) {
      updateMates(this, dt);
      updateBalls(this, dt);
      updateFalls(this, dt);
    }
    if (this.level.avalanche) {
      // The mountain wakes when he sets off down it.
      if (this.player.riding && !this.avalanche) startAvalanche(this);
      updateAvalanche(this, dt);
    }
    updateSpikes(this, dt);
    if (this.level.lake) {
      updatePucks(this, dt);
      for (const o of this.slicks) o.t += dt;
      this.slicks = this.slicks.filter((o) => o.t < GRINDER.slick);
    }
    if (this.level.icicles) updateIcicles(this, dt);
    updateLava(this, dt);
    this.updateIce(dt);
    this.updateFish(dt);
    this.updatePickups(dt);
    if (input.shades && this.shades) this.wearShades(!this.infrared);
    if (this.level.spawns) this.updateRun();
    this.updateEncounter(dt);
  }

  // ── Player ──────────────────────────────────────────────────────────────
  updatePlayer(dt, input) {
    const p = this.player;
    for (const k of ['blastCd', 'clawCd', 'roarCd', 'dashCd', 'invuln']) p[k] = Math.max(0, p[k] - dt);
    if (p.voyage && this.level.bath) return updateDrain(this, dt, input);
    if (p.riding && (input.aiming || input.fire || input.blast)) p.yaw = Math.atan2(input.aimX - p.x, input.aimZ - p.z);
    if (p.riding) {
      updateRide(this, dt, input);
      if (this.level.crevasses) crackCheck(this);
      return;
    }

    if (this.level.lake && updateSkates(this, dt, input)) return;

    let mx = input.moveX;
    let mz = input.moveZ;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const ax = input.aimX - p.x;
    const az = input.aimZ - p.z;
    if (Math.hypot(ax, az) > 0.3) p.yaw = Math.atan2(ax, az);

    if (input.dash && p.dashCd <= 0) {
      const moving = len > 0.1;
      p.dashX = moving ? mx / Math.hypot(mx, mz) : Math.sin(p.yaw);
      p.dashZ = moving ? mz / Math.hypot(mx, mz) : Math.cos(p.yaw);
      p.dashT = PLAYER.dashTime;
      p.dashes = (p.dashes ?? 0) + 1;
      p.dashCd = PLAYER.dashCooldown;
      p.invuln = Math.max(p.invuln, PLAYER.dashTime + 0.08);
      this.emit('dash');
    }
    const deep = p.diving || p.under;
    if (p.dashT > 0) {
      p.dashT -= dt;
      const s = deep ? (this.sub ? SUB : DIVE).dashSpeed : p.swimming ? PLAYER.dashSpeed * 0.6 : PLAYER.dashSpeed;
      p.vx = p.dashX * s;
      p.vz = p.dashZ * s;
    } else {
      const speed = deep ? (this.sub ? SUB : DIVE).speed : p.swimming ? PLAYER.swimSpeed : this.team ? CREW[this.cub].speed : PLAYER.speed;
      const accel = deep ? (this.sub ? SUB : DIVE).accel : PLAYER.accel * (p.grounded || p.swimming ? 1 : 0.5);
      p.vx = approach(p.vx, mx * speed, accel * dt);
      p.vz = approach(p.vz, mz * speed, accel * dt);
    }

    if (input.jump && !deep && (p.grounded || p.swimming)) {
      p.vy = onMoon(this.level, p.z) ? MOON.jump : PLAYER.jump;
      p.grounded = false;
      p.swimming = false;
      this.emit('jump');
    }

    const from = [p.x, p.z];
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    if (CLAW.cooldown - p.clawCd < CLAW.lungeTime) this.lunge(dt);
    pushOut(this.level, p, p.radius);
    const half = halfAt(this.level, p.z);
    p.x = clamp(p.x, -half, half);
    const enc = this.encounter;
    // He can't swim off without the jet ski.
    const board = this.pickups.find((o) => o.ride || o.gear === 'skates');
    p.z = clamp(p.z, Math.max(enc ? enc.gateZ + 1.6 : this.level.home.z - 3, board ? board.z - 1 : -Infinity), this.active ? enc.backZ : onMoon(this.level, p.z) && p.z > this.level.rideEnd ? this.level.moon.land.z + 28 : p.z < this.level.rideEnd ? this.level.rideEnd : this.level.maxZ);

    if (this.level.clouds) keepOnLedge(this, ...from, isWater);
    if (p.diving) return updateDepth(this, dt, input);
    if (updatePlunge(this, dt, input, ...from)) return;
    const surface = surfaceAt(this.level, p.x, p.z);
    const wasAir = !p.grounded && !p.swimming;
    if (p.vy > 0 || p.y > surface.height + 0.05) {
      // Stick to gentle downhill slopes instead of hopping along them.
      if (p.grounded && surface.kind !== 'water' && p.y - surface.height < 0.35) {
        p.y = surface.height;
        p.vy = 0;
      } else {
        p.grounded = false;
        p.swimming = false;
        p.vy -= gravityAt(this.level, p.z) * dt;
        p.y += p.vy * dt;
      }
    }
    if (p.vy <= 0 && p.y <= surface.height + 0.05) {
      const wet = surface.kind === 'water';
      if (wet && !p.swimming) this.emit('splash', { x: p.x, z: p.z, size: 0.8 });
      const landed = !wet && wasAir && p.vy < -5;
      if (landed) this.emit('land');
      p.vy = 0;
      p.y = Math.min(surface.height, p.y + 8 * dt); // haul out smoothly
      if (p.y > surface.height - 0.06) p.y = surface.height;
      p.swimming = wet;
      p.grounded = !wet;
      if (landed) this.crackAt(p.x, p.z);
    }
    if (p.y < SWIM_Y) p.y = SWIM_Y;
  }

  hurtPlayer(damage, from) {
    const p = this.player;
    if (p.invuln > 0 || this.phase !== 'playing') return false;
    p.hp = Math.max(0, p.hp - damage);
    p.invuln = PLAYER.hurtInvuln;
    this.grace *= 0.5;
    const d = Math.hypot(p.x - from.x, p.z - from.z) || 1;
    p.vx += ((p.x - from.x) / d) * 8;
    p.vz += ((p.z - from.z) / d) * 8;
    this.emit('hurt', { damage, x: from.x, z: from.z });
    if (p.hp <= 0 && !(this.team && faint(this))) {
      this.phase = 'dead';
      p.firing = false;
      this.stats.deaths++;
      this.emit('dead');
    }
    return true;
  }

  // ── Ice ─────────────────────────────────────────────────────────────────
  damageBlock(block, amount, loot = true, from = this.player) {
    // The cage holds until its keeper is beaten.
    if (block.hp <= 0 || (block.look === 'cage' && this.encounter)) return;
    block.hp -= amount;
    if (block.hp > 0) {
      // Chips fly off it with every real knock (a beam's steady burn adds up to one now and then).
      block.chip = (block.chip ?? 0) + amount;
      if (block.chip >= 12) {
        block.chip = 0;
        this.emit('blockHit', { id: block.id, x: block.x, y: block.y ?? 0, z: block.z, r: block.r, h: block.h, look: block.look, left: block.hp / block.maxHp });
      }
      return;
    }
    block.hp = 0;
    this.level.obstacles = this.level.obstacles.filter((o) => o !== block);
    if (block.look === 'pine') return fell(this, block, from);
    this.emit('iceBreak', { id: block.id, x: block.x, y: block.y ?? 0, z: block.z, size: block.w, h: block.h, look: block.look });
    // A fuel tank goes up, and takes any martians near it with it.
    if (block.look === 'tank') {
      for (const e of this.enemies) if (Math.hypot(e.x - block.x, e.z - block.z) < TANK.reach + e.r) this.damage(e, TANK.damage);
      const p = this.player;
      if (Math.hypot(p.x - block.x, p.z - block.z) < TANK.reach * 0.6) this.hurtPlayer(TANK.hurt, block);
      this.emit('tankBoom', { x: block.x, y: block.y ?? 0, z: block.z });
      // And whatever stands close by takes the blast: the tank next to it goes up too.
      for (const o of [...this.level.obstacles]) if (Math.hypot(o.x - block.x, o.z - block.z) < TANK.reach * 0.6 + o.r) this.damageBlock(o, TANK.damage);
    }
    // Something was frozen inside the cover blocks.
    if (loot && block.kind === 'cover') this.fish.push({ id: this.nextId++, x: block.x, y: (block.y ?? 0) + 1.5, z: block.z, t: 0 });
  }

  /** A hard landing: cracks spread, then the ice gives way. */
  crackAt(x, z, force = 1) {
    const L = this.level;
    if (L.kind === 'slope' || L.kind === 'cave' || L.forest || onMoon(L, z) || solidIce(L, z) || surfaceAt(L, x, z).kind === 'water') return;
    let c = L.cracks.find((o) => Math.hypot(o.x - x, o.z - z) < ICE.spotRadius);
    if (!c) L.cracks.push((c = { id: this.nextId++, x, z, n: 0, t: 0 }));
    c.n += force;
    c.t = 0;
    const floe = floeAt(L, x, z);
    const small = floe && floe.r < ICE.smallFloe;
    if (floe) floe.strain += force;
    c.level = Math.min(1, Math.max(c.n / ICE.spotLandings, small ? floe.strain / ICE.floeLandings : 0));
    this.emit('crack', { x: c.x, z: c.z, level: c.level });
    if (small) {
      // Strain heals slowly between jumps, hence the half-landing of slack.
      if (floe.strain >= ICE.floeLandings - 0.5) this.breakFloe(floe);
    } else if (force === 1 && c.n >= ICE.spotLandings) this.openHole(c.x, c.z, ICE.holeRadius);
  }

  breakFloe(floe) {
    const L = this.level;
    const on = (o) => floeAt(L, o.x, o.z) === floe;
    L.cracks = L.cracks.filter((c) => !on(c));
    const sunk = this.enemies.filter((e) => !e.aquatic && on(e));
    floe.gone = ICE.refreeze;
    floe.strain = 0;
    this.emit('floeBreak', { id: floe.id, x: floe.x, z: floe.z, r: floe.r });
    for (const e of sunk) this.damage(e, 1e4);
    this.player.grounded = this.player.grounded && surfaceAt(L, this.player.x, this.player.z).kind !== 'water';
  }

  openHole(x, z, r) {
    const L = this.level;
    if (solidIce(L, z)) return;
    L.cracks = L.cracks.filter((c) => Math.hypot(c.x - x, c.z - z) > r);
    // On the fire plain there's lava under all the ice (it shows in veins everywhere, and in rivers): lava comes up
    // through the hole, not water.
    if (L.fire || riverAt(L, x, z)) {
      openCrack(this, x, z, r + 0.3);
      return;
    }
    L.holes.push({ id: this.nextId++, x, z, r, t: 0 });
    this.emit('hole', { x, z, r });
    const p = this.player;
    if (p.grounded && Math.hypot(p.x - x, p.z - z) < r) p.grounded = false;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - x, e.z - z);
      if (e.aquatic || d > r) continue;
      if (e.type === 'wolf') this.damage(e, 1e4);
      else {
        // The alpha scrambles out, hurt.
        this.damage(e, 60);
        const a = d > 0.1 ? Math.atan2(e.x - x, e.z - z) : 0;
        e.x = x + Math.sin(a) * (r + 0.5);
        e.z = z + Math.cos(a) * (r + 0.5);
      }
    }
  }

  updateIce(dt) {
    const L = this.level;
    for (const c of L.cracks) c.t += dt;
    for (const h of L.holes) h.t += dt;
    L.cracks = L.cracks.filter((c) => c.t < ICE.crackLife);
    L.holes = L.holes.filter((h) => h.t < ICE.refreeze);
    for (const f of L.floes) {
      if (f.gone) f.gone = Math.max(0, f.gone - dt);
      else f.strain = Math.max(0, f.strain - dt / ICE.crackLife);
    }
  }

  // ── Weapons ─────────────────────────────────────────────────────────────
  updateWeapons(dt, input) {
    const p = this.player;
    const dx = Math.sin(p.yaw);
    const dz = Math.cos(p.yaw);

    // Nobody shoots out of a space ship's window.
    if (p.voyage) return void Object.assign(p, { firing: false, beamEnd: null });
    if (this.team) {
      updateCubWeapons(this, dt, input);
      return this.updatePaws(dt, input, dx, dz);
    }
    if (input.weapon && input.weapon !== this.weapon && this.weapons.includes(input.weapon)) this.equip(input.weapon);
    if (input.swap && this.weapons.length > 1) {
      const n = this.weapons.length;
      this.equip(this.weapons[(this.weapons.indexOf(this.weapon) + Math.sign(input.swap) + n) % n]);
    }
    updateMissiles(this, dt, input.fire);
    updateBelt(this, dt, input.belt);
    updateSword(this, dt, input.fire && this.weapon === 'sword');
    if (this.level.lake) updateStick(this, dt, input.fire && !(p.sk?.lace > 0));
    p.firing = input.fire && !p.overheated && !['missile', 'sword', 'grenade', 'stick'].includes(this.weapon);
    if (p.firing) {
      p.heat += WEAPONS[this.weapon].heat * dt;
      if (p.heat >= 1) {
        p.heat = 1;
        p.overheated = true;
        this.emit('overheat');
      }
      if (this.weapon === 'mega') this.fireMega(dt, p);
      else if (this.weapon === 'freeze') this.fireFreeze(dt, dx, dz);
      else if (this.weapon === 'icicle') fireIcicle(this, dt, p);
      else if (this.weapon === 'guns') fireGuns(this, dt, p);
      else {
        const { hits, ice } = this.trace(dx, dz, BEAM.range, BEAM.width);
        if (hits[0]) this.damage(hits[0].e, BEAM.dps * dt, { beam: true });
        else if (ice.block) this.damageBlock(ice.block, BEAM.dps * dt);
      }
    } else {
      p.beamEnd = null;
      p.heat = Math.max(0, p.heat - BEAM.cool * dt);
      if (p.overheated && p.heat <= BEAM.resumeAt) p.overheated = false;
    }
    // After the beam is put away, as aiming a round leaves its own mark for the crosshair.
    updateGrenades(this, dt, input);

    if (input.blast && p.blastCd <= 0) {
      p.blastCd = BLAST.cooldown;
      const ice = rayHit(this.level, p.x, p.z, dx, dz, BLAST.range, p.jets ? p.y : undefined);
      const range = ice.dist;
      const hits = this.alongRay(dx, dz, range, BLAST.width);
      const y = hits[0] ? hits[0].e.y + hits[0].e.def.center : p.y + 1.2;
      const reach = hits[0]?.along ?? range;
      this.emit('blast', { x: p.x + dx * range, z: p.z + dz * range, y: p.y + 1.6 + ((y - p.y - 1.6) * range) / Math.max(reach, 1) });
      if (ice.block) this.damageBlock(ice.block, BLAST.damage);
      for (const { e } of hits) this.damage(e, BLAST.damage, { kx: dx * BLAST.knock, kz: dz * BLAST.knock });
    }

    this.updatePaws(dt, input, dx, dz);
  }

  /** Claws and roar: these every bear has, big or small. */
  updatePaws(dt, input, dx, dz) {
    const p = this.player;
    // On the board that's a grab, and on skates a pirouette.
    if ((p.riding && !p.grounded) || (this.skates && !p.swimming)) input = { ...input, claw: false };
    // The paws take a moment to come down: damage lands with them, where he faces by then.
    if (p.clawT > 0 && (p.clawT -= dt) < 1e-6) this.clawStrike(dx, dz);
    if (input.claw && p.clawCd <= 0) {
      p.clawCd = CLAW.cooldown;
      p.clawT = CLAW.windup;
      this.emit('claw');
    }

    if (input.roar && p.roarCd <= 0) {
      p.roarCd = ROAR.cooldown;
      this.emit('roar', { r: ROAR.radius });
      if (this.level.icicles) shakeIcicles(this, p.x, p.z);
      shakeFinds(this, p.x, p.z);
      for (const e of this.enemies) {
        // A roar brings a marmot up out of the snow.
        if (e.hidden && !e.def.boss && Math.hypot(e.x - p.x, e.z - p.z) < ROAR.radius) e.hidden = false;
        if (Math.hypot(e.x - p.x, e.z - p.z) > ROAR.radius + e.r || !targetable(e)) continue;
        if (!e.def.boss) e.stun = ROAR.stun;
        this.damage(e, ROAR.damage);
      }
    }
  }

  equip(name) {
    this.weapon = name;
    this.emit('equip', { weapon: name });
  }

  /** What a shot from the bear meets. Also leaves `beamEnd` for the view and the crosshair. */
  trace(dx, dz, reach, width) {
    const p = this.player;
    const ice = rayHit(this.level, p.x, p.z, dx, dz, reach, p.jets ? p.y : undefined);
    const hits = this.alongRay(dx, dz, ice.dist, width);
    const e = hits[0]?.e;
    if (e?.def.half) p.beamEnd = { x: p.x + dx * hits[0].along, y: e.y + e.def.center, z: p.z + dz * hits[0].along, id: e.id };
    else if (e) p.beamEnd = { x: e.x, y: e.y + e.def.center, z: e.z, id: e.id };
    else {
      const x = p.x + dx * ice.dist, z = p.z + dz * ice.dist;
      const y = this.level.kind === 'slope' ? Math.max(surfaceAt(this.level, x, z).height + 0.9, p.y - ice.dist * 0.35) : p.y + (p.jets ? 1.5 : p.flying ? 2.2 : 0.9);
      p.beamEnd = { x, y, z, id: 0, block: ice.block?.id ?? 0 };
    }
    return { hits, ice };
  }

  /** Laser rounds, fast, with a little spray. */
  fireMega(dt, p) {
    const w = WEAPONS.mega;
    const dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
    const { hits, ice } = this.trace(dx, dz, w.range, w.width);
    p.shotT -= dt;
    if (p.shotT > 1e-6) return;
    p.shotT = w.gap;
    const e = hits[0]?.e;
    const spray = (this.rng() - 0.5) * 2 * w.spread;
    const { x, y, z } = p.beamEnd;
    const d = Math.hypot(x - p.x, z - p.z);
    this.emit('shot', { x: x + dz * spray * d, y: y + (this.rng() - 0.5) * 0.5, z: z - dx * spray * d, id: e?.id ?? 0, block: ice.block && !e ? ice.block.id : 0 });
    if (e) this.damage(e, w.damage, { kx: dx * w.knock, kz: dz * w.knock, beam: true });
    else if (ice.block) this.damageBlock(ice.block, w.damage);
    p.shots = (p.shots + 1) % w.slug.every;
    if (!p.shots) this.megaSlug(w.slug, dx, dz, e, e ? null : ice.block);
  }
  /** The tenth round: a great slug of plasma that bursts on whatever it meets, and throws back everyone near. */
  megaSlug(slug, dx, dz, hit, block) {
    const { x, y, z } = this.player.beamEnd;
    this.emit('slug', { x, y, z, id: hit?.id ?? 0, block: block?.id ?? 0 });
    for (const e of [...this.enemies]) {
      if (e === hit || !targetable(e) || Math.abs(e.y + e.def.center - y) > slug.splash + e.r) continue;
      if (bodyDist(e, x, z) - e.r > slug.splash) continue;
      const ex = e.x - x, ez = e.z - z, n = Math.hypot(ex, ez) || 1;
      this.damage(e, slug.near, { kx: (ex / n) * slug.knock, kz: (ez / n) * slug.knock });
    }
    if (hit && this.enemies.includes(hit)) this.damage(hit, slug.damage, { kx: dx * slug.knock, kz: dz * slug.knock, beam: true });
    else if (block && this.level.obstacles.includes(block)) this.damageBlock(block, slug.block);
  }

  /** The ice ray goes through several enemies, chilling them all. */
  fireFreeze(dt, dx, dz) {
    const w = WEAPONS.freeze;
    const { hits, ice } = this.trace(dx, dz, w.range, w.width);
    if (ice.block?.kind === 'case') this.damageBlock(ice.block, w.dps * 2 * dt);
    for (const { e } of hits.slice(0, w.pierce)) {
      chill(this, e, dt);
      this.damage(e, w.dps * dt, { beam: true });
    }
  }

  wearShades(on) {
    this.infrared = on;
    this.emit('shades', { on });
  }

  updatePickups(dt) {
    const p = this.player;
    // The jet ski drifts over to meet him, so it can't be missed. The jet suit stays on its pad.
    for (const o of this.pickups) if (o.ride && !['jets', 'moonship', 'buggy'].includes(o.ride) && Math.abs(o.z - p.z) < 14) o.x = approach(o.x, p.x, 5 * dt);
    updateFinds(this, dt);
    this.pickups = this.pickups.filter((o) => {
      if (!reaches(p, o)) return true;
      if (o.board) mount(this, true);
      else if (o.gear === 'shades') {
        this.shades = this.infrared = true;
        this.emit('pickup', { gear: 'shades', x: o.x, z: o.z });
      }
      else if (o.gear === 'sub') {
        this.sub = true;
        this.emit('pickup', { gear: 'sub', x: o.x, z: o.z });
      } else if (o.gear === 'skates') {
        this.skates = true;
        Object.assign(p, { x: o.x, z: o.z, sk: { ...newSkates(), lace: SKATE.lace } });
        this.emit('pickup', { gear: 'skates', x: o.x, z: o.z });
      } else if (o.gear === 'belt') {
        this.belt = true;
        this.emit('pickup', { gear: 'belt', x: o.x, z: o.z });
      } else {
        if (!this.weapons.includes(o.weapon)) this.weapons.push(o.weapon);
        p.heat = 0;
        p.overheated = false;
        this.weapon = o.weapon;
        this.emit('pickup', { weapon: o.weapon, x: o.x, z: o.z });
      }
      return false;
    });
  }

  /** The descent: enemies wait along the way, and checkpoints move with the rider. */
  updateRun() {
    const L = this.level;
    const z = this.player.z;
    while (this.spawned < L.spawns.length && z < L.spawns[this.spawned].at) {
      this.spawn(L.spawns[this.spawned++]);
      // At this speed there's no time to circle first.
      if (L.kind === 'ocean') this.enemies.at(-1).wait = 0.3 + this.rng() * 0.7;
    }
    for (const c of L.checkpoints) if (z < c.z && (!this.check || c.z < this.check.z)) this.check = c;
  }

  /** Both paws land: everything in a wide arc in front is raked. */
  clawStrike(dx, dz) {
    const p = this.player;
    p.clawT = 0;
    const blocks = new Set();
    for (const a of [0, -0.45, 0.45]) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const { block } = rayHit(this.level, p.x, p.z, dx * c + dz * s, dz * c - dx * s, CLAW.reach);
      if (block) blocks.add(block);
    }
    let hits = 0;
    for (const e of this.enemies) {
      const ex = e.x - p.x;
      const ez = e.z - p.z;
      const d = bodyDist(e, p.x, p.z);
      const off = e.def.half ? 0 : Math.abs(wrapAngle(Math.atan2(ex, ez) - p.yaw));
      if (!targetable(e) || d > CLAW.reach + e.r || (off > CLAW.arc && d > e.r + 0.5)) continue;
      this.damage(e, CLAW.damage, { kx: (ex / (d || 1)) * CLAW.knock, kz: (ez / (d || 1)) * CLAW.knock });
      hits++;
    }
    for (const b of blocks) this.damageBlock(b, CLAW.damage);
    this.emit('clawStrike', { x: p.x + dx * 1.9, y: p.y, z: p.z + dz * 1.9, dx, dz, hits, ice: blocks.size });
  }

  /** The claw's short lunge. Stops at a ledge or an animal, so it never throws him off the ice. */
  lunge(dt) {
    const p = this.player;
    const dx = Math.sin(p.yaw);
    const dz = Math.cos(p.yaw);
    if (p.grounded && surfaceAt(this.level, p.x + dx * 0.7, p.z + dz * 0.7).kind === 'water') return;
    for (const e of this.enemies) {
      const ex = e.x - p.x;
      const ez = e.z - p.z;
      if (targetable(e) && Math.hypot(ex, ez) < e.r + p.radius + 0.4 && ex * dx + ez * dz > 0) return;
    }
    p.x += dx * CLAW.lunge * dt;
    p.z += dz * CLAW.lunge * dt;
  }

  /** Targetable enemies near a ray from the bear, nearest first, with slight aim assist. */
  alongRay(dx, dz, range, width) {
    const p = this.player;
    const out = [];
    for (const e of this.enemies) {
      if (!targetable(e)) continue;
      // A whale is hit anywhere along his back.
      const half = e.def.half ?? 0;
      let best = null;
      for (let k = -half; k <= half; k += 2) {
        const ex = e.x + Math.sin(e.yaw) * k - p.x;
        const ez = e.z + Math.cos(e.yaw) * k - p.z;
        const along = ex * dx + ez * dz;
        if (along < -e.r || along - e.r > range) continue;
        const perp = Math.abs(ex * dz - ez * dx);
        if (perp < e.r + width + (p.riding ? RIDE.assist : 0) + Math.max(0, along) * BEAM.assist && (best === null || along < best)) best = along;
      }
      if (best !== null) out.push({ e, along: best });
    }
    return out.sort((a, b) => a.along - b.along);
  }

  /** `quiet`: no hit flash, sound or hit-stop, for damage that ticks every frame. */
  damage(e, amount, { kx = 0, kz = 0, beam = false, quiet = false, goal = false, from = this.player } = {}) {
    if (e.hp <= 0 || e.state === 'fall') return;
    if (!goal && this.guarding(e, from)) {
      amount *= GOALIE.pads;
      kx = kz = 0;
      if (!beam) this.emit('save', { id: e.id, x: e.x, y: e.y + 1, z: e.z });
    }
    e.hp -= amount * damageScale(e);
    if (e.type === 'dragon' && e.hp <= 0 && !e.done) return lastStand(this, e);
    if (!e.def.boss) {
      e.kx += kx;
      e.kz += kz;
    }
    if (!beam && !quiet) this.emit('hit', { id: e.id, x: e.x, y: e.y + e.def.center, z: e.z });
    if (e.hp > 0) return;
    e.hp = 0;
    this.stats.kills++;
    if (e.type === 'fizzer') goOff(this, e);
    dropFind(this, e);
    this.emit('death', { id: e.id, kind: e.type, x: e.x, y: e.y, z: e.z, r: e.r, frozen: e.frozen > 0 });
    for (let i = 0; i < e.def.fish; i++)
      this.fish.push({ id: this.nextId++, x: e.x + (this.rng() - 0.5) * 2, y: e.y + 1, z: e.z + (this.rng() - 0.5) * 2, t: 0 });
    if (e.def.boss) for (const o of this.enemies) if (o !== e) this.damage(o, o.hp * 2);
  }

  /** Has the goalkeeper got his pads between himself and what comes from `from`? */
  guarding(e, from) {
    return padded(e, from);
  }

  /** A snowball, thrown where the bear will be. */
  lob(e) {
    const p = this.player;
    const T = 0.55, y = e.y + 1.4;
    const vx = (p.x - e.x) / T + p.vx, vz = (p.z - e.z) / T + p.vz;
    this.bolts.push({ id: this.nextId++, snow: true, x: e.x, y, z: e.z, vx, vy: (p.y + 1.3 + (p.riding ? p.vy * T : 0) - y) / T, vz, t: 0, damage: e.def.boltDamage });
    this.emit('throw', { x: e.x, y, z: e.z });
  }

  /** A turret shot, aimed where the bear is now so that moving dodges it. */
  shoot(e) {
    const p = this.player;
    const a = Math.atan2(p.x - e.x, p.z - e.z) + (this.rng() - 0.5) * 0.1;
    const y = e.y + 1.5;
    const dist = Math.hypot(p.x - e.x, p.z - e.z) || 1;
    const s = e.def.boltSpeed;
    const b = {
      id: this.nextId++, x: e.x + Math.sin(a) * 1.2, y, z: e.z + Math.cos(a) * 1.2,
      // From one racing boat to another, so to speak.
      vx: Math.sin(a) * s + (p.riding ? p.vx : 0), vy: ((p.y + 1.2 - y) / dist) * s, vz: Math.cos(a) * s + (p.riding ? p.vz : 0), t: 0, damage: e.def.boltDamage,
      // A martian's ray gun: the view draws it green.
      ray: !!e.skin || !!e.def.ray, from: e.id, kind: e.def.shoots,
    };
    this.bolts.push(b);
    this.emit('bolt', { x: b.x, y: b.y, z: b.z, ray: b.ray, id: e.id, kind: b.kind });
  }

  /** A lump of ice the whale blew into the sky, on its way down. */
  dropIce(x, z) {
    const o = { id: this.nextId++, x, z, t: 0 };
    this.falling.push(o);
    this.emit('mark', { x, y: this.waterline(x, z), z, r: WHALE.bombRadius, time: WHALE.bombTime });
  }
  /** The sea's surface, or the floor in a cave. */
  waterline(x, z) {
    return this.level.kind === 'cave' ? surfaceAt(this.level, x, z).height : seaHeight(this.level, x, z);
  }
  updateFalling(dt) {
    const p = this.player;
    for (const o of this.falling) {
      o.t += dt;
      if (o.t < WHALE.bombTime) continue;
      const y = this.waterline(o.x, o.z);
      this.emit('iceFall', { x: o.x, y, z: o.z });
      if (Math.hypot(p.x - o.x, p.z - o.z) < WHALE.bombRadius && p.y - y < 2) this.hurtPlayer(WHALE.bombDamage, o);
    }
    this.falling = this.falling.filter((o) => o.t < WHALE.bombTime);
  }

  updateBolts(dt) {
    const p = this.player;
    for (const b of this.bolts) {
      b.t += dt;
      const len = Math.hypot(b.vx, b.vz);
      const { block: blocked } = rayHit(this.level, b.x, b.z, b.vx / len, b.vz / len, len * dt, p.jets ? b.y : undefined);
      if (blocked) this.damageBlock(blocked, ICE.boltDamage);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.g) b.vy -= b.g * dt;
      if (this.team) {
        const c = standing(this).find((o) => Math.hypot(b.x - o.x, b.z - o.z) < 0.45 + 0.3 && b.y > o.y - 0.1 && b.y < o.y + 1.5);
        if (c && hurtCub(this, c, b.damage, { x: b.x - b.vx, z: b.z - b.vz })) b.dead = true;
      }
      const near = !this.team && Math.hypot(b.x - p.x, b.z - p.z) < p.radius + (b.wide ?? 0.3) && b.y > p.y - (b.wide ?? 0.1) && b.y < p.y + 2.7;
      if (near && this.hurtPlayer(b.damage, { x: b.x - b.vx, z: b.z - b.vz })) b.dead = true;
      if (blocked || b.y < surfaceAt(this.level, b.x, b.z).height) b.dead = true;
      if (b.dead) this.emit('boltHit', { x: b.x, y: b.y, z: b.z, snow: b.snow, ray: b.ray, cone: b.cone, frost: b.frost, plasma: b.plasma, kind: b.kind });
    }
    this.bolts = this.bolts.filter((b) => !b.dead && b.t < 2.5);
  }

  updateFish(dt) {
    const p = this.player;
    for (const f of this.fish) {
      f.t += dt;
      const floor = p.diving || p.jets ? p.y + 0.9 : Math.max(0.2, surfaceAt(this.level, f.x, f.z).height + 0.5);
      const ex = p.x - f.x;
      const ez = p.z - f.z;
      const d = Math.hypot(ex, ez);
      // Fish flop toward the bear so drops over open water aren't lost.
      const pull = f.t > 0.7 && p.hp < PLAYER.hp ? clamp((f.t - 0.7) * 5, 0, 13) + (p.riding && this.level.kind === 'ocean' ? Math.hypot(p.vx, p.vz) : 0) : 0;
      if (d > 0.1) {
        f.x += (ex / d) * Math.min(d, pull * dt);
        f.z += (ez / d) * Math.min(d, pull * dt);
      }
      f.y = approach(f.y, floor, 5 * dt);
      if (d < 1.7 && p.hp < PLAYER.hp) {
        p.hp = Math.min(PLAYER.hp, p.hp + FISH.heal);
        f.eaten = true;
        this.emit('eat', { x: f.x, y: f.y, z: f.z });
      }
    }
    this.fish = this.fish.filter((f) => !f.eaten && f.t < FISH.life);
  }

  // ── Encounters ──────────────────────────────────────────────────────────
  updateEncounter(dt) {
    const enc = this.encounter;
    const p = this.player;
    if (p.voyage) return;
    if (!enc) {
      const h = this.level.home;
      // The rescue isn't over till the cage is open.
      if (this.team && this.level.obstacles.some((o) => o.look === 'cage')) return;
      if (Math.hypot(p.x - h.x, p.z - h.z) < h.r) {
        this.phase = 'won';
        p.firing = false;
        this.emit('won');
      }
      return;
    }
    if (!this.active) {
      if (p.z > enc.triggerZ) return;
      this.active = true;
      this.wave = 0;
      this.waveDelay = 0;
      this.emit('encounter', { id: enc.id, title: enc.title, objective: enc.objective });
      enc.waves[0].forEach((s) => this.spawn(s));
      return;
    }
    if (this.enemies.length) return;
    if (this.wave + 1 < enc.waves.length) {
      this.waveDelay += dt;
      if (this.waveDelay < 1.2) return;
      this.waveDelay = 0;
      this.wave++;
      enc.waves[this.wave].forEach((s) => this.spawn(s));
      return;
    }
    this.active = false;
    this.bolts = [];
    this.cleared++;
    if (enc.id === 'contact') unfoldBuggy(this);
    this.emit('cleared', { id: enc.id, gateZ: enc.gateZ });
  }
}
