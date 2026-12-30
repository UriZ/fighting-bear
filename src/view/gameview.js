import { roofAt as seaRoof } from '../sim/dive.js';
import { Tracks, dentOf } from './tracks.js';
import { letThemWear } from './wear.js';
import * as THREE from 'three';
import { BearView } from './bear.js';
import { OrcaView, createBeast } from './beasts.js';
import { createEnvironment, createReflections } from './environment.js';
import { Reflections } from './reflections.js';
import { bergGeometry, shardGeometry } from './berg.js';
import { Beam, Lightning, Particles, Rings, Slash } from './effects.js';
import { createDeep } from './deepworld.js';
import { createSea } from './seaworld.js';
import { createCave, roofAt } from './caveworld.js';
import { caveHalf } from '../sim/cave.js';
import { SabreView } from './sabre.js';
import { MammothView } from './mammoth.js';
import { LobsterView } from './lobster.js';
import { Shock } from './fireworld.js';
import { Undersea, DENSE } from './undersea.js';
import { bedHeight, hasSea } from '../sim/plunge.js';
import { SWORD_COLOR, SwordTrail, createSword, swordFlip, swordSpin } from './sword.js';
import { swordMove } from '../sim/sword.js';
import { SealView } from './seals.js';
import { Spikes } from './spikes.js';
import { Grenades, createLauncher } from './launcher.js';
import { Wake, WhaleView, createJetski } from './leviathan.js';
import { DiverView, EelView, createDiveGear, createSub } from './deep.js';
import { glow, shared } from './materials.js';
import { HEAT, createShades } from './shades.js';
import { FLOE_TOP, SWIM_Y, surfaceAt } from '../sim/world.js';
import { DIVE, DUCK_BOSS, ENEMY, FIND, MAMMOTH, MOON, STORM } from '../sim/tuning.js';
import { PenguinView, WalrusView, createGun, createSnowboard, createSurfboard } from './arctic.js';
import { createRng } from '../sim/math.js';
import { courseX, rideHeight, seaHeight } from '../sim/sea.js';
import { SURF, alongCrest, crestDist, sectionAt } from '../sim/slope.js';
import { BELT, FLY, GRENADE, WEAPONS, takeoffTime } from '../sim/tuning.js';
import { LAUNCH, launchRise } from '../sim/fly.js';
import { framing } from './framing.js';
import { MissileFlight, createPod } from './missiles.js';
import { SHOCK, ShockWave, Stars, createBelt } from './belt.js';
import { Calls, heard } from '../calls.js';
import { THROATS } from '../audio.js';
import { CUBS, TURN, facing, reunion } from '../reunion.js';
import { TURRET_ARC } from '../sim/guns.js';
import { BirdView, FlyfishView, PLANE_LIFT, Scarf, createHelmet, createSeaplane, spinProp } from './sky.js';
import { GUST } from '../sim/tuning.js';
import { MARS_FOG, armHeight, createSpace } from './space.js';
import { SKINS } from './martians.js';
import { ROCKET_TAIL, createRocket } from './rocket.js';
import { landHeight, onMoon } from '../sim/world.js';
import { AvalancheView } from './avalanche.js';
import { createSurf, waterHeight } from './surfworld.js';
import { createForest } from './forestworld.js';
import { RodentView } from './rodents.js';
import { Crew } from './crew.js';
import { createCloudWorld } from './cloudworld.js';
import { DragonView } from './dragons.js';
import { JetFlight } from './jetflight.js';
import { MOONFOLK, RobotView } from './aliens.js';
import { MoonTrip } from './moontrip.js';
import { createBath } from './bathworld.js';
import { BathTrip } from './bathtrip.js';
import { createLake } from './lakeworld.js';
import { CheckerView, GoalieView, GrinderView, WingerView } from './lakefolk.js';
import { reflect } from './mirror.js';
import { SkateTrip, createSkates, createStick } from './skating.js';
import { DuckView, FizzerView, PufferView, ShrimpView, TinDiverView } from './bathfolk.js';
import { MOONDUST, createMoon } from './moonworld.js';
import { Air, coldOf } from './air.js';
import { ROAR, breathe, roarBreath, roarShape } from './breath.js';
import { Life, tumble } from './life.js';

const CYAN = '#1fa4ff', MAGENTA = '#ff22d0', RED = '#ff2a1a', RAY = '#5dff3a';
const HERO = { x: 1.35, z: -117.2 };
const damp = THREE.MathUtils.damp;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const BEASTS = { drake: DragonView, dragon: DragonView, gull: BirdView, eagle: BirdView, roc: BirdView, flyfish: FlyfishView, penguin: PenguinView, walrus: WalrusView, king: WalrusView, diver: DiverView, eel: EelView, storm: EelView, whale: WhaleView, seal: SealView, hooded: SealView, bull: SealView, sabre: SabreView, mammoth: MammothView, lobster: LobsterView, marmot: RodentView, squirrel: RodentView, chief: RodentView, shrimp: ShrimpView, puffer: PufferView, tindiver: TinDiverView, fizzer: FizzerView, duckling: DuckView, duck: DuckView, winger: WingerView, checker: CheckerView, goalie: GoalieView, grinder: GrinderView, ...MOONFOLK };
const makeBeast = (e) => {
  const View = e.skin === 'robot' ? RobotView : SKINS[e.skin] ?? BEASTS[e.type];
  return View ? new View(e) : createBeast(e);
};
/** Scenery for each kind of level, and the animals to sculpt before its first fight. */
const BUILD = { deep: createDeep, ocean: createSea, cave: createCave };
const CAST = { lake: ['winger', 'checker', 'goalie', 'grinder'], bath: ['shrimp', 'puffer', 'tindiver', 'fizzer', 'duckling', 'duck'], moon: ['green', 'ufo', 'mother', 'alpha:robot'], jets: ['gull', 'eagle', 'drake', 'dragon'], forest: ['marmot', 'squirrel', 'chief'], surf: ['lobster'], avalanche: ['wolf:white', 'alpha:white'], space: ['gull:drone', 'eagle:saucer', 'wolf:martian', 'hooded:zapper', 'alpha:brute', 'mammoth:tripod'], sky: ['gull', 'eagle', 'flyfish', 'roc'], slope: ['penguin', 'walrus', 'king'], deep: ['diver', 'eel', 'hunter', 'storm'], ocean: ['shark', 'raider', 'whale'], cave: ['seal', 'hooded', 'bull', 'sabre'], fire: ['wolf', 'alpha', 'mammoth'] };
const BUBBLE = '#c8f4ff', VOLT = '#4fc4ff';
// What each animal noise becomes on Mars (null: nothing).
const MARS_SOUNDS = { growl: ['martian'], squawk: ['charge'], screech: ['charge', 'martian'], trumpet: ['charge', 'slam'], bigcat: ['slam'], bolt: ['raygun'], whale: ['slam'], splash: null };
const ORANGE = '#ff8a3c', FROSTY = '#8fe9ff';

/** The baby's fluffy tuft. */
function createTuft() {
  const fur = new THREE.MeshStandardMaterial({ color: '#f2eee6', roughness: 0.9 });
  const g = new THREE.Group();
  for (const [x, z, lean] of [[0, 0, 0], [-0.05, 0.04, -0.4], [0.05, 0.03, 0.4], [0, -0.05, 0.1]]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.13, 7).translate(0, 0.06, 0), fur);
    m.position.set(x, 0, z);
    m.rotation.set(-0.5, 0, lean);
    g.add(m);
  }
  return g;
}

/** Ice with something in it: clear in the middle, bright at the edges, and cracked through. `haloMaterial` is the warm glow inside it, the one warm thing in all that blue. */
function caseMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#c9f3ff', roughness: 0.06, metalness: 0, flatShading: true, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHere;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHere = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHere;').replace('#include <opaque_fragment>', `
      float edge = pow(max(0.0, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 1.4);
      // Frosted towards the ends, with pale cracks running through it.
      float frost = smoothstep(0.75, 1.5, abs(vHere.y - 1.25)) * 0.4;
      float n = sin(vHere.x * 3.1 + vHere.y * 2.3) + sin(vHere.y * 4.1 - vHere.z * 3.7) + sin(vHere.z * 2.9 + vHere.x * 4.3);
      float crack = smoothstep(0.12, 0.0, abs(n)) * 0.55;
      outgoingLight = outgoingLight * 0.25 + vec3(0.12, 0.42, 0.55) + vec3(0.5, 0.95, 1.1) * (edge * 0.9 + crack * 0.6 + frost * 0.4);
      diffuseColor.a = clamp(0.26 + edge * 0.7 + frost + crack, 0.0, 0.95);
      #include <opaque_fragment>`);
  };
  return m;
}

function haloMaterial() {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = Math.max(0, 1 - Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2));
      d.set([255, 255, 255, 255 * k * k * (3 - 2 * k)], (y * n + x) * 4);
    }
  const map = new THREE.DataTexture(d, n, n);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.SpriteMaterial({ map, color: new THREE.Color('#ff9a2e').multiplyScalar(1.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
}

/** Turns sim state and events into pictures and sound. */
export class GameView {
  constructor(stage, level, audio) {
    letThemWear();
    this.stage = stage;
    this.under = 0;
    this.level = level;
    this.world = level;
    this.audio = audio;
    this.calls = new Calls();
    const scene = (this.scene = stage.scene);
    this.reflections = new Reflections(stage.renderer, scene, createReflections(stage.renderer));
    this.envs = new Map();
    this.env = this.envFor(level);
    this.bear = new BearView();
    scene.add(this.bear.group);
    this.undersea = new Undersea(scene);
    this.undersea.setLevel(this.env, level.kind);
    this.cubs = CUBS.map((who) => {
      const c = new BearView({ armour: false, shells: 10, length: 0.14 });
      c.group.scale.setScalar(who.size);
      c.group.userData.spot = who.spot;
      // Cubs have big heads and short limbs.
      c.rig.bones.head.scale.setScalar(who.head);
      if (who.name === 'baby') c.rig.attach('head', createTuft(), [0, 2.73, 0.38]).scale.setScalar(1.8);
      c.fitMask((c.mask = createDiveGear().mask));
      scene.add(c.group);
      return c;
    });
    this.beamR = new Beam(CYAN, 1.5);
    this.beamL = new Beam(MAGENTA, 2);
    this.beamE = new Beam(RED, 2.3);
    this.boltBeams = Array.from({ length: 18 }, () => new Beam(RED, 0.6));
    // The martians' ray guns shoot green.
    this.rayBeams = Array.from({ length: 18 }, () => new Beam(RAY, 1.2));
    for (const b of [this.beamR, this.beamL, this.beamE, ...this.boltBeams, ...this.rayBeams]) scene.add(b.mesh);
    this.rounds = Array.from({ length: 7 }, () => Object.assign(new Beam(ORANGE, 0.95), { t: 9, a: V(), b: V() }));
    this.beamF = new Beam(FROSTY, 2.4);
    // Machine gun tracers: short hot streaks that fly out to where they hit.
    this.tracers = Array.from({ length: 12 }, () => Object.assign(new Beam('#ffc45a', 0.9), { t: 9, a: V(), b: V() }));
    for (const b of this.tracers) {
      scene.add(b.mesh);
      b.mesh.layers.enable(HEAT);
    }
    for (const b of [...this.rounds, this.beamF]) scene.add(b.mesh);
    // Every shot is hot except the freeze ray.
    for (const b of [this.beamR, this.beamL, this.beamE, ...this.boltBeams, ...this.rayBeams, ...this.rounds]) b.mesh.layers.enable(HEAT);
    this.snowballs = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshStandardMaterial({ color: '#f4faff', roughness: 0.9, emissive: '#86b8d8', emissiveIntensity: 0.35 }));
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.iceMat = new THREE.MeshStandardMaterial({ color: '#bdf0ff', emissive: '#2a9cc4', emissiveIntensity: 0.4, roughness: 0.08, metalness: 0.1, flatShading: true, userData: { ice: true }, transparent: true, opacity: 0.5, depthWrite: false });
    this.caseMat = caseMaterial();
    this.haloMat = haloMaterial();
    this.caseGeo = shardGeometry(createRng(11), 2.5, 2.5, 2.6, 0.72);
    this.iceGeo = shardGeometry(createRng(4), 2.5, 2.5, 2.7, 0.62);
    this.shells = new Map();
    this.pickupViews = new Map();
    this.snowboard = this.board = createSnowboard();
    this.surfboard = createSurfboard();
    this.jetski = createJetski();
    this.jetski.visible = false;
    this.seaplane = this.plane = createSeaplane();
    this.rocket = createRocket();
    this.plane.visible = this.rocket.visible = false;
    scene.add(this.snowboard, this.surfboard, this.jetski, this.plane, this.rocket);
    this.surfboard.visible = false;
    // Flying kit, worn from the moment he finds the plane.
    this.helmet = this.bear.rig.attach('head', createHelmet(), [0, 0, 0]);
    this.scarf = new Scarf();
    this.bear.rig.attach('chest', this.scarf.group, [0, 0, 0]);
    this.aviator(false);
    // The Thunder Eagle's ring of wind.
    this.gust = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#cfeeff', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.gust.visible = false;
    scene.add(this.gust);
    this.wake = new Wake(scene);
    this.sparks = new Particles(1600, { additive: true });
    this.puffs = new Particles(1700, { additive: false });
    this.tracks = new Tracks(scene);
    this.air = new Air(scene);
    this.puffs.wind = this.air.wind;
    scene.add(this.sparks.points, this.puffs.points);
    this.bubbles = new Particles(700, { additive: false, bubbles: true });
    scene.add(this.bubbles.points);
    this.bolts = Array.from({ length: 5 }, () => new Lightning(VOLT, 0.42));
    this.guides = Array.from({ length: 5 }, () => new Beam(RED, 0.5));
    for (const b of [...this.bolts, ...this.guides]) scene.add(b.mesh);
    this.zaps = [];
    this.rings = new Rings(scene);
    this.shock = new Shock(MAMMOTH.waveReach);
    scene.add(this.shock.mesh);
    this.slash = new Slash(MAGENTA, '#0a7dff');
    this.bear.group.add(this.slash.mesh);
    for (const k of ['mega', 'freeze', 'icicle']) this.bear.addGun(k, createGun(k));
    this.bear.addGun('grenade', createLauncher());
    this.bear.addSword(createSword(), new SwordTrail());
    this.flight = new MissileFlight(scene);
    this.spikes = new Spikes(scene);
    this.grenades = new Grenades(scene);
    this.wave = new ShockWave(scene);
    this.storm = new ShockWave(scene, 'ring');
    this.stars = new Stars(scene);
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
    stage.onResize = (h) => {
      this.env.setPixelScale(h * 0.9);
      this.undersea.setPixelScale(h * 0.9);
      this.air.setPixelScale(h);
      this.sparks.mat.uniforms.uScale.value = h;
      this.puffs.mat.uniforms.uScale.value = h;
      this.bubbles.mat.uniforms.uScale.value = h;
    };
    stage.resize();
    this.crew = new Crew(this);
    this.jets = new JetFlight(this);
    this.lunar = new MoonTrip(this);
    this.bath = new BathTrip(this);
    this.skate = new SkateTrip(this);
    this.buildHeroSet();
    this.placeCubs();
    this.warmUp();
  }

  envFor(level) {
    if (!this.envs.has(level.id)) this.envs.set(level.id, (level.lake ? createLake : level.bath ? createBath : level.moon ? createMoon : level.jets ? createCloudWorld : level.forest ? createForest : level.space ? createSpace : level.surf ? createSurf : BUILD[level.kind] ?? createEnvironment)(this.scene, level));
    return this.envs.get(level.id);
  }
  /** Change scenery. The first visit builds it, which takes a moment. */
  setLevel(level) {
    if (this.level === level) return;
    const fresh = !this.envs.has(level.id);
    this.level = this.world = level;
    this.env = this.envFor(level);
    for (const e of this.envs.values()) e.root.visible = e === this.env;
    this.scene.fog.density = this.env.fog;
    this.scene.fog.color.copy(this.env.fogColor);
    this.flier = level.board?.ride === 'plane';
    this.jet = level.board?.ride === 'jetski' || this.flier;
    this.board.visible = false;
    this.space = !!level.space;
    this.plane.visible = false;
    this.plane = this.space ? this.rocket : this.seaplane;
    this.board = this.flier ? this.plane : this.jet ? this.jetski : level.surf ? this.surfboard : this.snowboard;
    this.aviator(false);
    this.jets.set(level);
    this.lunar.set(level);
    this.bath.set(level);
    this.skate.set(level);
    this.wake.list = [];
    this.bear.dive(!!this.env.deep);
    this.stage.grade.uniforms.uWater.value = this.env.deep ? 1 : 0;
    this.surface();
    this.undersea.setLevel(this.env, level.kind);
    this.placeCubs();
    for (const v of this.avalanches?.values() ?? []) v.visible = false;
    this.ava = null;
    if (level.avalanche) {
      this.avalanches ??= new Map();
      if (!this.avalanches.has(level.id)) this.avalanches.set(level.id, new AvalancheView(this.env.root, level));
      this.ava = this.avalanches.get(level.id);
      this.ava.visible = true;
    }
    this.stage.resize();
    if (fresh) this.warmUp(CAST[level.lake ? 'lake' : level.bath ? 'bath' : level.moon ? 'moon' : level.jets ? 'jets' : level.forest ? 'forest' : level.surf ? 'surf' : level.avalanche ? 'avalanche' : level.space ? 'space' : level.sky ? 'sky' : level.fire ? 'fire' : level.kind]);
  }
  placeCubs() {
    const { home } = this.level;
    for (const c of this.cubs) {
      const [x, z] = c.group.userData.spot;
      c.group.position.set(home.x + x * (this.env.deep ? 1.5 : 1), 0, home.z + z);
      c.mask.visible = !!this.env.deep;
    }
  }

  /** Sculpt every animal and compile every shader now, not in the middle of a fight. */
  warmUp(types = ['wolf', 'alpha', 'shark', 'orca']) {
    const extras = types.map((t) => {
      const [type, skin] = t.split(':');
      return makeBeast({ type, skin, def: ENEMY[type] }).group;
    });
    // On the lake everyone has a reflection, and his new things wait on the ice.
    if (this.level?.lake) {
      extras.push(createSkates(), createStick());
      extras.forEach((o) => reflect(o));
    }
    extras.push(new THREE.Mesh(this.iceGeo, this.iceMat), new THREE.Mesh(this.caseGeo, this.caseMat), new THREE.Sprite(this.haloMat));
    const ring = ['wave', 'mark'];
    ring.forEach((k) => this.rings.add(0, 0, 0, 1, 0.01, '#fff', k));
    const spare = this.env.warmIce();
    extras.push(this.fishView(), spare, this.stars.make());
    this.scene.add(...extras);
    // A lamp on something hidden that isn't part of this level must stay out: one light too many, and everything would be
    // built for a scene that never comes, then all over again when play begins.
    const dark = [];
    this.scene.traverse((o) => {
      if (!o.isLight) return;
      for (let q = o, on = true; q; q = q.parent) {
        on &&= q.visible;
        if (q === this.board || (this.level?.moon && q === this.lunar.root)) return;
        if (q === this.scene && !on) dark.push(o);
      }
    });
    const saved = [];
    this.scene.traverse((o) => {
      // Same lights in both passes, or three.js would rethink every material twice a frame.
      if (o.isLight) o.layers.enable(HEAT);
      if (o.isLight || [...this.envs.values()].some((e) => e !== this.env && e.root === o)) return;
      saved.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    for (const l of dark) {
      saved.push([l, l.visible, l.frustumCulled]);
      l.visible = false;
    }
    this.stage.infrared = 1;
    this.stage.render();
    this.stage.infrared = 0;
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
    this.look(false, 1);
    this.bear.wear(false, false, 1);
    this.board.visible = false;
    this.bear.dive(false);
    this.bear.tow(false);
    this.bear.wield(null);
    this.hero.visible = true;
    this.bear.setCloseUp(true);
    this.env.heroLight = true;
    this.env.gates.forEach((g) => (g.group.visible = false));
    this.env.beacon.visible = false;
    if (this.crew.on) this.crew.off();
    for (const cub of this.cubs) cub.group.visible = false;
    const t = shared.uTime.value;
    const bear = this.bear;
    bear.group.position.set(HERO.x, FLOE_TOP, HERO.z);
    bear.group.rotation.set(0, 0.42, 0);
    bear.update(dt, { vx: 0, vz: 0, time: t, fire: true, aimPitch: 0, pose: 'hero' });
    bear.group.updateWorldMatrix(true, true);
    this.steam(bear, dt);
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
    this.surface();
    this.hero.visible = false;
    this.bear.setCloseUp(false);
    this.placeCubs();
    this.meet = undefined;
    this.env.heroLight = false;
    this.env.beacon.visible = true;
    this.env.gates.forEach((g, i) => (g.group.visible = i >= sim.cleared));
    this.reset();
    this.crew.start(sim);
    this.frameShot(sim);
    this.stage.camera.updateProjectionMatrix();
    this.snapCamera(sim);
  }
  /** The dust he is standing on, if this is Mars or the Moon. */
  dustAt(z) {
    return this.space && z < -1000 ? '#c27448' : this.level.moon && onMoon(this.level, z) ? MOONDUST : null;
  }
  /** In the water, here or in the level that is all under water: what flies up is bubbles, not snow. */
  get wet() {
    return this.env.deep || this.bearUnder;
  }
  /** Is there open water in this level for him to dive into? */
  get diveable() {
    return !this.space && !this.level.moon && (hasSea(this.level) || !!this.level.surf || !!this.env.sea);
  }
  /** Back above the water: put the sky, the snow and the sea back. */
  surface() {
    if (!this.sunk) return;
    this.sunk = false;
    this.undersea.show(false);
    for (const env of this.envs.values()) for (const o of env.above ?? []) o.visible = true;
    this.scene.fog.density = this.env.fog;
    this.scene.fog.color.copy(this.env.fogColor);
    this.stage.grade.uniforms.uWater.value = this.env.deep ? 1 : 0;
    this.audio.submerge(!!this.env.deep);
  }
  /** Once the camera itself is under: everything above goes, and there is the sea floor, the fish and the light. */
  submerge(sim) {
    const cam = this.stage.camera.position;
    const below = this.diveable && sim.phase !== 'won' && cam.y < this.seaY(cam.x, cam.z) - 0.15;
    if (!below) return this.surface();
    if (!this.sunk) {
      this.sunk = true;
      this.undersea.show(true);
      this.scene.fog.density = DENSE;
      this.scene.fog.color.copy(this.undersea.fogColor);
      this.stage.grade.uniforms.uWater.value = 1;
      this.audio.submerge(true);
    }
    for (const o of this.env.above) o.visible = false;
    this.undersea.update(sim.level, this.stage.camera, _p.copy(sim.player), (x, z) => this.seaY(x, z), !!sim.player.below);
  }
  /** What everything leaves in the ground. His paw prints, wherever he walks: each where the foot came down, and two deep ones where he lands from a jump. */
  pressPrints(sim, p, dt) {
    if (this.env.deep) return;
    const g = this.bear.group, L = sim.level, up = this.wasUp;
    this.wasUp = !p.grounded && !p.swimming;
    if (!sim.team && !p.riding && !p.swimming && !this.skate.skating && p.grounded && sim.phase !== 'dead') {
      const steps = up ? [{ side: 1, x: 0.4, z: 0.1 }, { side: -1, x: -0.4, z: -0.15 }] : this.bear.steps;
      // Toes turned in a little, as a bear walks.
      for (const f of steps) {
        const at = g.localToWorld(V(f.x, 0, f.z));
        this.tracks.paws.add(L, at.x, at.z, g.rotation.y - f.side * 0.16, f.side, up ? 1.2 : 1);
        if (!up) this.footfall(at.setY(p.y), { quiet: Math.min(1, 0.35 + Math.hypot(p.vx, p.vz) * 0.09) });
      }
    }
    // On the board: a groove behind it, narrower and deeper on its edge in a turn.
    if (p.riding && !p.flying && !this.jet && !this.level.moon && p.grounded && sim.phase === 'playing') {
      const lean = p.lean || 0, k = Math.min(1, Math.abs(lean)), side = -Math.sign(lean) * k * 0.14;
      this.tracks.grooves.cut(L, 'board', p.x + Math.cos(p.heading) * side, p.z - Math.sin(p.heading) * side, ...(this.level.kind === 'slope' && !this.level.surf ? [0.74 - k * 0.3 + (p.skid ?? 0) * 0.55, 1.05 + k * 0.3 - (p.skid ?? 0) * 0.35] : [0.52 - k * 0.16, 0.75 + k * 0.4]));
    } else this.tracks.grooves.lift('board');
    for (const e of sim.enemies) this.tracks.walk(L, e);
    this.sun ??= {};
    const key = (this.sun[this.level.id] ??= this.findSun());
    this.tracks.update(L, dt, this.dustAt(p.z) ? (this.space ? 'mars' : 'moon') : this.level.surf ? 'sand' : this.level.lake ? 'ice' : 'snow', key ? key.position.clone().sub(key.target.position).normalize() : V(0, 1, 0), this.env.fog);
  }
  /** The level's main light: the first, and brightest, of its directional ones. */
  findSun() {
    let key = null;
    this.env.root.traverse((o) => { if (o.isDirectionalLight && !(key?.intensity >= o.intensity)) key = o; });
    return key;
  }
  reset() {
    this.jets?.reset();
    this.lunar?.reset();
    this.bath?.reset();
    this.skate?.reset();
    this.tracks.clear();
    for (const b of this.beasts.values()) this.scene.remove(b.group);
    for (const d of this.dying) this.scene.remove(d.view.group);
    for (const f of this.fishViews.values()) this.scene.remove(f);
    this.beasts.clear();
    this.dying = [];
    this.fishViews.clear();
    for (const m of [...this.shells.values(), ...this.pickupViews.values()]) this.scene.remove(m);
    this.shells.clear();
    this.pickupViews.clear();
    this.carved = 0;
    this.rings.clear();
    this.flight.clear();
    this.spikes.clear();
    this.grenades.clear();
    this.stars.clear();
    this.wave.mesh.visible = this.storm.mesh.visible = false;
    this.zaps = [];
    for (const b of [...this.bolts, ...this.guides]) b.hide();
    this.boomT = 0;
    this.hurt = this.shake = this.blastT = 0;
    this.heat = this.gKick = this.stage.grade.uniforms.uHeat.value = 0;
    this.bear.group.scale.setScalar(1);
    this.calls.reset();
    this.ava?.clear();
  }
  snapCamera(sim) {
    const { pos, look } = this.cameraGoal(sim, { x: sim.player.x, z: sim.player.z - 10 });
    this.camPos.copy(pos);
    this.camLook.copy(look);
  }
  /** Lens and distance for this screen shape; the boss needs more width than a walk. */
  frameShot(sim) {
    const cam = this.stage.camera;
    const boss = sim.enemies.some((e) => e.def.boss);
    // The lens widens with speed.
    this.rush = damp(this.rush ?? 0, sim.player.riding ? THREE.MathUtils.clamp(((sim.player.flying ? Math.hypot(sim.player.vx, sim.player.vz) : -sim.player.vz) - 14) / 16, 0, 1) : this.skate.rush(sim), 3, 1 / 60);
    const f = framing(50 + this.rush * 13 + (this.gKick ?? 0) * 22, cam.aspect, boss ? { maxBack: 1.9 } : undefined);
    if (Math.abs(cam.fov - f.fov) > 0.01) {
      cam.fov = f.fov;
      cam.updateProjectionMatrix();
    }
    return f.back;
  }
  cameraGoal(sim, aim) {
    const goal = this.composeShot(sim, aim);
    const back = this.frameShot(sim);
    if (back > 1 && !goal.snap) goal.pos.sub(goal.look).multiplyScalar(back).add(goal.look);
    if (this.env.deep) goal.pos.y = Math.min(goal.pos.y, seaRoof(this.level, goal.pos.z) - 2.8);
    if (this.env.cave && goal.pos.z > this.level.exit) {
      // Inside the walls and under the roof, however far back the shot wants to be.
      const half = caveHalf(this.level, goal.pos.z) * 0.8;
      goal.pos.x = THREE.MathUtils.clamp(goal.pos.x, -half, half);
      goal.pos.y = Math.min(goal.pos.y, roofAt(this.level, goal.pos.x, goal.pos.z) - 2.6);
    }
    return goal;
  }
  /** Low behind the board, looking down the course. */
  composeRide(p, floor, ax) {
    const over = Math.max(0, p.y - floor);
    const mid = courseX(this.world, p.z - 12);
    const ahead = rideHeight(this.world, mid, p.z - 12);
    if (this.level.surf) {
      // On the wave: behind him and a little down the face, looking on ahead past him, the face falling away on the
      // left and the wall of water standing up on the right. Never in the water: the face behind him rises.
      let cx = p.x - 6, cz = p.z + 8.5;
      // Never up under the lip: as far down the face as it takes to be clear of where it lands.
      const under = sectionAt(this.world, alongCrest(this.world, cx, cz)).lip + 3 - crestDist(this.world, cx, cz);
      if (under > 0) {
        cx -= Math.sin(SURF.angle) * under;
        cz -= Math.cos(SURF.angle) * under;
      }
      const behind = rideHeight(this.world, cx, cz);
      return {
        pos: V(cx, Math.max(p.y + 3 + over * 0.35, behind + 2.2), cz),
        look: V(p.x + ax * 0.5 + 4, p.y + 3 + over * 0.4, p.z - 12),
      };
    }
    return {
      pos: V(p.x * 0.72 + courseX(this.world, p.z + 7) * 0.28, Math.max(floor, p.y - 3) + 4.3 + over * 0.35, p.z + 7.4),
      look: V(p.x * 0.5 + mid * 0.5 + ax * 0.5, ahead * 0.55 + p.y * 0.45 + 1.5, p.z - 10),
    };
  }
  /** Under water with him, and low enough to see the surface over his head. */
  composeUnder(p, ax, az) {
    const back = p.riding ? 8.5 : 7.4 + az, x = p.riding ? p.x + (p.flying || this.level.surf ? 1.5 : 0) : p.x * 0.94 - ax * 0.7, z = p.z + back;
    const roof = this.env.sea || this.level.surf ? this.seaY(x, z) - 1.2 : p.below || surfaceAt(this.world, x, z).kind === 'floe' ? -3 : -1.1;
    const floor = this.undersea.floorAt(this.world, x, z, p.below) + 0.9;
    return { pos: V(x, Math.max(floor, Math.min(roof, p.y + 2.1)), z), look: V(p.x + ax, p.y + 1.5, p.z - 5.5) };
  }
  composeShot(sim, aim) {
    const p = sim.player;
    const ax = THREE.MathUtils.clamp((aim.x - p.x) * 0.16, -2.4, 2.4);
    const az = THREE.MathUtils.clamp((aim.z - p.z) * 0.12, -1.5, 2.2);
    const bath = this.bath.shot(sim) ?? this.skate.shot(sim);
    if (bath) return bath;
    if (this.env.deep) return this.composeDive(sim, p, ax, az);
    if (sim.phase === 'won') return this.composeReunion(this.meetAt(sim));
    if (sim.team) return this.crew.shot(sim, ax, az);
    if (p.under) return this.composeUnder(p, ax, az);
    if (p.jets) return this.jets.shot(sim, ax);
    const trip = this.lunar.shot(sim, ax);
    if (trip) return trip;
    const down = this.jets.landed(sim);
    if (down) return down;
    const moon = this.level.moon && onMoon(this.world, p.z), slope = this.world.kind === 'slope' || moon;
    const floor = moon ? landHeight(this.world, p.x, p.z) : slope || this.env.sea ? rideHeight(this.world, p.x, p.z) : 0;
    if (p.flying) return this.composeFlight(sim, p, ax);
    const whale = sim.enemies.find((e) => e.type === 'whale');
    if (whale) return this.composeHunt(p, whale, ax, sim.encounter?.arena);
    if (p.riding) {
      const g = this.composeRide(p, floor, ax);
      // When the mountain lets go: turned round for a moment, looking back up at the wall coming down after him.
      const back = this.ava?.shot(sim);
      return back ? { pos: g.pos.lerp(back.pos, back.k), look: g.look.lerp(back.look, back.k) } : g;
    }
    const lift = Math.max(p.y - floor, 0);
    if (slope) {
      const g = this.composeFlat(sim, p, lift, ax, az);
      g.pos.y += floor;
      g.look.y += floor;
      return g;
    }
    return this.composeFlat(sim, p, lift, ax, az);
  }
  /** Behind the plane and a little above, steady through a loop; pulled back to take in the Thunder Eagle. */
  composeFlight(sim, p, ax) {
    const h = p.heading, sx = Math.sin(h), cz = Math.cos(h);
    const y = (p.loop ? p.loopY + 4.2 : p.y) + PLANE_LIFT;
    const boss = sim.enemies.find((e) => e.def.boss);
    const wide = (this.wide = damp(this.wide ?? 0, boss ? 1 : 0, 2, 1 / 60));
    // With the Thunder Eagle about, look past the plane at him, so both are always in the shot.
    let dx = -sx, dz = -cz;
    if (boss) {
      const bx = p.x - boss.x, bz = p.z - boss.z, d = Math.hypot(bx, bz) || 1;
      dx = THREE.MathUtils.lerp(dx, bx / d, wide);
      dz = THREE.MathUtils.lerp(dz, bz / d, wide);
    }
    const n = Math.hypot(dx, dz) || 1;
    this.camDir ??= V(dx / n, 0, dz / n);
    this.camDir.lerp(_p.set(dx / n, 0, dz / n), boss ? 0.04 : 1).normalize();
    const back = 10.5 + wide * 3, up = 4.3 + wide * 1.8;
    const look = V(p.x + sx * 14 * (1 - wide) + ax * 0.4, y + 1.2 + (p.pitch ?? 0) * 6 * (1 - wide), p.z + cz * 14 * (1 - wide));
    if (boss) look.lerp(V(boss.x, Math.max(boss.y, 2), boss.z), 0.4 * wide);
    const pos = V(p.x + this.camDir.x * back, Math.max(y + up, 2.5), p.z + this.camDir.z * back);
    const stand = this.space ? this.standing(p) : 0;
    const after = p.takeoff - LAUNCH.lift;
    if (this.space && !p.landing && p.takeoff < takeoffTime(this.world) && after > 0.7 && after < 3.3) {
      // A camera bolted to the hull beside him, shaking with it: him in his seat, the flame, and the ground falling away below.
      const r = this.plane;
      return { pos: r.localToWorld(V(1.7, 2.0, 2.6)), look: r.localToWorld(V(0, 1.0, -5)), snap: true };
    }
    if (p.catching) {
      // The catch: from out on the plain, low, looking up at the tower as the rocket flips, drops on its flame and is
      // caught in the arms.
      const C = this.world.catch, c = p.catching, ground = landHeight(this.world, C.x, C.z);
      const k = THREE.MathUtils.smoothstep(c.t, 0, 2.2);
      const shot = V(C.x - 24, ground + 4.5, C.z - 30), aim = V(C.x + 1, Math.max(ground + 9, p.y + 4), C.z);
      pos.lerp(shot, k);
      look.lerp(aim, k);
      return { pos, look };
    }
    if (stand > 0) {
      // Lift-off: low by the pad, looking up as the rocket climbs past, then round behind it as it tips over.
      const ground = Math.max(0.6, landHeight(this.world, p.x, p.z));
      const climb = Math.max(0, p.y - ground);
      pos.lerp(V(p.x - 13, ground + 2.2 + climb * 0.45, p.z + 15), stand);
      look.lerp(V(p.x, p.y + 4 + Math.min(climb, 6) * 0.4, p.z), stand);
    }
    return { pos, look };
  }
  /** Out on open water with something huge: high and wide enough to see where it will come up. */
  composeHunt(p, e, ax) {
    const dx = THREE.MathUtils.clamp(e.x - p.x, -25, 25), behind = THREE.MathUtils.clamp(e.z - p.z, 0, 17), ahead = THREE.MathUtils.clamp(p.z - e.z, 0, 40);
    const leap = (this.leapt = damp(this.leapt ?? 0, e.state === 'leap' ? 1 : 0, 3.5, 1 / 60));
    return {
      pos: V(p.x + dx * (0.3 + leap * 0.15), p.y * 0.4 + 6.4 + Math.abs(dx) * 0.06 + behind * 0.32, p.z + 12.5 + Math.abs(dx) * 0.16 + behind * 0.95 + leap * 10),
      look: V(p.x + dx * (0.42 + leap * 0.12) + ax * 0.5, p.y * 0.4 + 1.4 + leap * 4.5 + ahead * 0.03, p.z - 7 + behind * 0.7),
    };
  }
  /** From the side while the cubs run, then close in on the hug. */
  composeReunion(p) {
    const y = this.bear.group.position.y, wrap = this.meet?.wrap ?? 0, deep = this.env.deep ? 1 : 0;
    const yaw = p.facing ?? facing(p, this.level.home), s = Math.sin(yaw), c = Math.cos(yaw);
    const at = (out, side, up) => V(p.x + s * out - c * side, y + up, p.z + c * out + s * side);
    // Low in front of where he ends up, with the light of the den behind him.
    const end = yaw + TURN + 0.2, front = V(p.x + Math.sin(end) * 3.7, y + 1.9, p.z + Math.cos(end) * 3.7);
    const lift = this.meet?.lift ?? 0;
    return { pos: at(0.6, 6.4, 1.9).lerp(front, wrap * 0.6 + lift * 0.4), look: at(1.9, 0, 1.05).lerp(at(0, 0, 1.1 + Math.max(lift, deep) * 0.55), wrap) };
  }
  /** Where the water is: flat, except out at sea. */
  seaY(x, z) {
    return this.env.sea ? seaHeight(this.world, x, z) : this.level.surf ? waterHeight(this.world, x, z) : 0;
  }
  /** Behind and a little above him, whatever his depth, but always below the ice. */
  composeDive(sim, p, ax, az) {
    if (sim.phase === 'won') return this.composeReunion(p);
    const boss = sim.enemies.find((e) => e.def.boss);
    if (boss) {
      const dx = THREE.MathUtils.clamp(boss.x - p.x, -20, 20), behind = Math.max(0, boss.z - p.z), wide = this.level.hall ? 1 : 0;
      return {
        pos: V(p.x + dx * 0.34, Math.min(seaRoof(this.level, p.z + 14) - 1.1, p.y + 4.6 + wide * 1.6 + behind * 0.2), p.z + 10.6 + wide * 3.6 + Math.abs(dx) * 0.22 + behind * 0.9),
        look: V(p.x + dx * 0.4 + ax * 0.4, p.y + 1 + THREE.MathUtils.clamp(boss.y - p.y, -3, 3) * 0.25, p.z - 5 + behind * 0.6),
      };
    }
    // Higher and off to one side with the mini sub, or the bear would hide it.
    const tow = (this.towing = damp(this.towing ?? 0, sim.sub ? 1 : 0, 2, 1 / 60));
    return { pos: V(p.x * 0.88 - ax * 0.7 + tow * 1.5, Math.min(seaRoof(this.level, p.z + 8) - 1.1, p.y + 3.4 + tow * 1.1), p.z + 8.4 + az), look: V(p.x + ax, p.y + 1.5 - tow * 0.1, p.z - 5.5 + az) };
  }
  composeFlat(sim, p, lift, ax, az) {
    const orca = sim.enemies.find((e) => e.def.boss);
    if (orca) {
      // Frame the pair: aim between them and back off until both fit.
      const landing = orca.state === 'mark' || orca.state === 'leap';
      const ox = landing ? orca.ex : orca.x, oz = landing ? orca.ez : orca.z;
      const high = (this.perched = damp(this.perched ?? 0, ['climb', 'perch', 'drop'].includes(orca.state) ? 1 : 0, 5, 1 / 60));
      const dx = THREE.MathUtils.clamp(ox - p.x, -24 - high * 12, 24 + high * 12);
      const behind = Math.max(0, oz - p.z);
      const close = this.env.cave ? 2 : 0; // the sabre-tooth is worth a closer look
      const back = 11.5 - close + Math.abs(dx) * (0.3 + high * 0.12) + behind * 0.95;
      return {
        pos: V(p.x + dx * (0.42 + high * 0.06), lift * 0.6 + 6.6 - close * 0.7 + Math.abs(dx) * 0.1 + behind * 0.28, p.z + back),
        look: V(p.x + dx * (0.46 + high * 0.1) + ax * 0.4, 1.4 + lift * 0.4 + high * 1.2, p.z - 5 + behind * 0.6),
      };
    }
    return {
      pos: V(p.x * 0.88 - ax * 0.7, lift * 0.6 + 4.3, p.z + 8.6 + az),
      look: V(p.x + ax, 1.9 + lift * 0.5, p.z - 5.5 + az),
    };
  }

  fizz(at, n, opts = {}) {
    this.bubbles.burst(at, n, { color: BUBBLE, speed: 2.4, up: 1, size: 0.2, life: 1.5, gravity: -5, drag: 1.8, spread: 0.4, ...opts });
  }
  bubbleCloud(at, n) {
    this.fizz(V(at.x, at.y - 0.4, at.z), n, { speed: 4, up: -2, size: 0.26, life: 1.8, spread: 1.1 });
  }
  splash(p, size, n = 40) {
    if (this.wet) return this.fizz(V(p.x, (p.y ?? DIVE.cruise) + 1, p.z), n, { speed: 5 * size, spread: size });
    if (this.env.clouds) return this.jets.plume(p, 0.5 + size * 0.7, n);
    const at = V(p.x, this.seaY(p.x, p.z) + 0.05, p.z);
    this.puffs.burst(at, n, { color: '#dff2fa', speed: 3.2 * size, up: 9 * Math.sqrt(size), size: 0.17 * size, life: 1.1, gravity: 13, spread: 0.7 * size });
    this.puffs.burst(at, n / 4, { color: '#bfe0ee', speed: 2 * size, up: 3, size: 0.9 * size, life: 0.9, gravity: 4, spread: size, alpha: 0.3, grow: 1 });
  }

  // ── Sim events ──────────────────────────────────────────────────────────
  handle(ev, sim, hud) {
    // Heard from where it happens.
    const q = sim.player, own = !Number.isFinite(ev.x) || Math.hypot(ev.x - q.x, ev.z - q.z) < 1.5;
    if (own) this.audio.from();
    else this.audio.from((ev.x - q.x) / 16, Math.max(0, Math.hypot(ev.x - q.x, ev.z - q.z) - 10) / 70);
    this.happen(ev, sim, hud);
    this.audio.from();
  }
  happen(ev, sim, hud) {
    const p = sim.player;
    const a = this.space ? this.marsAudio() : this.audio;
    const at = V(p.x, p.y, p.z);
    if (!this.env.deep && Number.isFinite(ev.x)) {
      const dent = dentOf(ev, surfaceAt(sim.level, ev.x, ev.z).height);
      if (dent) this.tracks.dents.add(sim.level, ev.x, ev.z, ...dent);
    }
    if (this.ava?.handle(ev, this, hud, sim)) return;
    if (sim.team && this.crew.handle(ev, sim, hud)) return;
    if (this.jets.handle(ev, sim, hud)) return;
    if (this.lunar.handle(ev, sim, hud)) return;
    if (this.bath.handle(ev, sim, hud) || this.skate.handle(ev, sim, hud)) return;
    switch (ev.type) {
      case 'shot': {
        const r = this.rounds[(this.nextRound = ((this.nextRound ?? 0) + 1) % this.rounds.length)];
        this.bear.muzzle('R', r.a);
        r.b.set(ev.x, ev.y, ev.z);
        r.t = 0;
        r.fat = false;
        this.bear.s.kick = 1.25;
        this.shake = Math.max(this.shake, 0.27);
        const dir = r.b.clone().sub(r.a).normalize(), side = V(-dir.z, 0, dir.x);
        // Fire from the muzzle, forward and out through its sides, and an empty case spinning away.
        this.sparks.burst(r.a, 2, { color: '#ffe2b0', power: 3.2, speed: 0.6, up: 0, size: 0.75, life: 0.07, gravity: 0, dir, cone: 0.3 });
        this.sparks.burst(r.a, 4, { color: ORANGE, power: 5, speed: 9, up: 0, size: 0.12, life: 0.14, dir, cone: 0.35 });
        for (const s of [-1, 1]) this.sparks.burst(r.a, 1, { color: ORANGE, power: 4, speed: 5, up: 0.5, size: 0.16, life: 0.1, dir: side.clone().multiplyScalar(s), cone: 0.2 });
        this.sparks.burst(r.a.clone().addScaledVector(dir, -1.1), 1, { color: '#ffb050', power: 1.7, speed: 2.6, up: 3.4, size: 0.085, life: 0.8, gravity: 12, dir: side, cone: 0.25 });
        if (Math.random() < 0.3) this.puffs.burst(r.a, 1, { wisp: true, color: '#8a8f98', speed: 0.7, up: 0.9, size: 0.3, life: 0.9, gravity: -0.7, drag: 1.5, alpha: 0.3, grow: 2.2 });
        if (ev.id || ev.block) {
          this.sparks.burst(r.b, 9, { color: ev.id ? '#ffc27a' : '#a8ecff', power: 4.5, speed: 9, up: 3, size: 0.1, life: 0.35, dir: dir.clone().negate(), cone: 0.8 });
          this.sparks.burst(r.b, 1, { color: ORANGE, power: 2.6, speed: 0.2, up: 0, size: 0.9, life: 0.1, gravity: 0 });
        }
        if (ev.block && Math.random() < 0.6) this.env.shards.burst(r.b.x, r.b.y, r.b.z, 1, { spread: 0.3, height: 0.3, size: 0.28, speed: 4, up: 4 });
        const hit = this.beasts.get(ev.id);
        if (hit) hit.flash = Math.max(hit.flash ?? 0, 0.3);
        a.play('shot');
        break;
      }
      case 'slug': {
        // The big one: a bolt as fat as he is, and a burst of white-hot plasma where it lands.
        const r = this.rounds[this.nextRound ?? 0], to = V(ev.x, ev.y, ev.z), floor = surfaceAt(this.world, ev.x, ev.z).height;
        r.b.copy(to);
        r.fat = true;
        this.bear.s.kick = 2.4;
        this.shake = Math.max(this.shake, 0.55);
        this.sparks.burst(r.a, 1, { color: '#fff0d0', power: 3.5, speed: 0, up: 0, size: 2, life: 0.11, gravity: 0 });
        this.sparks.burst(r.a, 14, { color: ORANGE, power: 6, speed: 12, up: 1, size: 0.12, life: 0.22, dir: to.clone().sub(r.a).normalize(), cone: 0.4 });
        if (ev.id || ev.block) {
          this.explode(to, 0.55);
          this.sparks.burst(to, 3, { color: MAGENTA, power: 2.6, speed: 1, up: 0, size: 2.2, life: 0.2, gravity: 0 });
          this.sparks.burst(to, 26, { color: '#ff7ac8', power: 5, speed: 12, up: 4, size: 0.1, life: 0.55, drag: 1.4 });
          if (to.y - floor < 4) this.rings.add(ev.x, floor + 0.12, ev.z, WEAPONS.mega.slug.splash * 1.3, 0.38, '#ff8a4a', 'wave', 1.4);
          this.boom(to, 60, ORANGE);
        }
        if (ev.block) this.env.shards.burst(ev.x, ev.y, ev.z, 10, { spread: 0.6, height: 0.8, size: 0.4, speed: 7, up: 6 });
        a.play('slug');
        break;
      }
      case 'shades':
        a.play(ev.on ? 'shadesOn' : 'shadesOff');
        break;
      case 'pickup':
        if (ev.gear === 'sub') {
          hud.banner('Mini sub', 'Hold on tight! Dash to ram');
          this.fizz(at.setY(p.y + 1.2), 60, { speed: 5, size: 0.26, spread: 1 });
          a.play('pickup');
          break;
        }
        if (ev.gear === 'belt') {
          hud.banner('Shock belt', document.body.classList.contains('touch') ? 'Tap Shock to stun everyone near you' : 'Press B to stun everyone near you');
          this.sparks.burst(at.setY(p.y + 1.2), 50, { color: SHOCK, power: 4, speed: 6, up: 4, size: 0.1, life: 0.8 });
          a.play('pickup');
          break;
        }
        if (ev.gear) {
          hud.banner('Infrared shades', document.body.classList.contains('touch') ? 'See enemies through the ice. Tap Shades to lift them' : 'See enemies through the ice. Press V to lift them');
          this.sparks.burst(at.setY(p.y + 1.6), 40, { color: RED, power: 4, speed: 6, up: 4, size: 0.1, life: 0.8 });
          a.play('pickup');
          a.play('shadesOn');
          break;
        }
        hud.banner(WEAPONS[ev.weapon].name, ev.weapon === 'missile' ? 'Wait for the red lock, then fire' : ev.weapon === 'grenade' ? 'One big boom at a time' : 'Yours to keep');
        this.sparks.burst(at.setY(p.y + 1.4), 40, { color: ['freeze', 'icicle'].includes(ev.weapon) ? FROSTY : ORANGE, power: 4, speed: 6, up: 4, size: 0.1, life: 0.8 });
        a.play('pickup');
        break;
      case 'equip': a.play('equip'); break;
      case 'hint':
        if (ev.how === 'sunk') hud.banner('Something is shining down there', document.body.classList.contains('touch') ? 'Get in the water and hold Down to dive' : 'Get in the water and hold C to dive');
        else if (ev.how === 'ice') hud.banner('Frozen solid', 'Shoot or claw the ice to get it out');
        else hud.banner('Look up!', 'Roar to shake it loose');
        break;
      case 'drop': this.sparks.burst(V(ev.x, ev.y + 1.2, ev.z), 40, { color: ORANGE, power: 4, speed: 5, up: 5, size: 0.1, life: 0.8 }); a.play('equip'); break;
      case 'beltPress': this.bear.trigger('press'); a.play('press'); break;
      case 'pulse':
        this.boom(at.clone().setY(p.y + 1.4), 26, '#ffe9a0');
        this.sparks.burst(V(p.x, p.y + 1, p.z), 70, { color: SHOCK, power: 5, speed: 13, up: 3, size: 0.12, life: 0.6, drag: 2 });
        if (this.wet) this.fizz(V(p.x, p.y + 1, p.z), 90, { speed: 13, size: 0.24, spread: 1 });
        else if (!p.swimming) this.puffs.burst(V(p.x, p.y + 0.2, p.z), 60, { color: '#eef6fb', speed: 12, up: 3, size: 0.3, life: 0.8, drag: 2.5, gravity: 4, alpha: 0.7, grow: 1.4 });
        else this.splash(p, 1.4);
        this.shake = Math.max(this.shake, 1.1);
        this.freeze = 0.06;
        a.play('pulse');
        break;
      case 'shocked': {
        const z = this.beasts.get(ev.id);
        if (z) z.flash = 1;
        this.sparks.burst(ev, 22, { color: SHOCK, power: 5, speed: 7, up: 4, size: 0.1, life: 0.5 });
        a.play('zap');
        break;
      }
      case 'locking': a.play('locking'); break;
      case 'locked': a.play('locked'); break;
      case 'reloaded': if (sim.weapon === 'missile') a.play('equip'); break;
      case 'launch': {
        const pod = this.bear.pods[ev.n % 2];
        pod.updateWorldMatrix(true, false);
        const nose = pod.localToWorld(V(0, 0, 0.5)), tail = pod.localToWorld(V(0, 0, -0.45));
        const back = tail.clone().sub(nose).normalize();
        this.sparks.burst(nose, 12, { color: ORANGE, power: 5, speed: 6, up: 2, size: 0.12, life: 0.3 });
        this.puffs.burst(nose, 8, { color: '#e4e7ec', speed: 2.5, up: 1, size: 0.4, life: 0.9, gravity: -0.5, drag: 2, alpha: 0.5, grow: 1.4 });
        this.puffs.burst(tail, 10, { color: '#d5dae2', speed: 4, up: 0.5, size: 0.35, life: 0.8, gravity: -0.5, drag: 3, alpha: 0.45, grow: 1.5, dir: back });
        this.boom(nose, 9, '#ff9a4a');
        this.shake = Math.max(this.shake, 0.4);
        a.play('launch');
        break;
      }
      case 'boom': {
        const b = V(ev.x, ev.y, ev.z);
        this.explode(b, 1.15);
        this.boom(b, 40, '#ff8a3c');
        const floor = Math.max(0, surfaceAt(this.world, ev.x, ev.z).height);
        if (ev.y - floor < 3) this.rings.add(ev.x, floor + 0.12, ev.z, 4.2, 0.45, '#ffb070');
        if (this.wet) this.fizz(b, 50, { speed: 7, size: 0.32, spread: 0.6 });
        else if (ev.wet) this.splash(ev, 1.1, 34);
        else if (ev.y - floor < 2.5) this.puffs.burst(V(ev.x, floor + 0.2, ev.z), 26, { color: '#eef6fb', speed: 6, up: 7, size: 0.26, life: 0.9, spread: 0.6, gravity: 13 });
        this.shake = Math.max(this.shake, 0.6);
        a.play('boom');
        break;
      }
      case 'frozen':
        this.sparks.burst(V(ev.x, ev.y + 1, ev.z), 24, { color: FROSTY, power: 3, speed: 4, up: 3, size: 0.09, life: 0.7, spread: ev.r });
        a.play('frozen');
        break;
      case 'thaw':
        this.env.shards.burst(ev.x, ev.y, ev.z, 10, { spread: 0.8, height: 1, size: 0.35, speed: 4, up: 4 });
        a.play('crack');
        break;
      case 'board': if (this.space) { a.play('pickup'); break; } if (this.flier) { hud.banner('Sea plane!', 'Hold on to your helmet'); this.splash(at, 0.8, 30); a.play('pickup'); break; } hud.banner('Ride!', this.jet ? 'Weave between the icebergs and hit the ramps' : this.level.surf ? 'Steer left and right. Off a jump, hold a direction to do a trick' : 'Hold left or right to carve, up to tuck, down to brake'); this.snowKick(at, 40); a.play('pickup'); break;
      case 'dismount': if (this.space) { this.dust(at, 60); this.dropBoard = this.world.caughtRocket ? { ...this.world.caughtRocket, caught: true } : { x: p.x - 5, z: p.z + 7 }; hud.banner('Mars!', 'The cubs are past the martian base. Go get them'); break; } this.snowKick(at, 60); this.dropBoard = this.flier ? { x: p.x - 4, z: p.z + 6 } : { x: p.x + 1.6, z: p.z + 0.5 }; break;
      case 'countdown': if (ev.n) { hud.banner(`${ev.n}`, ev.n === 3 ? 'Strap in. Next stop: Mars' : ev.n === 1 ? 'Main engines on' : ''); a.play('count'); if (ev.n === 1) a.play('ignite'); } else { hud.banner('LIFT-OFF!', 'Up and down to climb and dive, Space to loop the loop'); a.play('liftoff'); this.shake = Math.max(this.shake, 1.6); this.boom(V(p.x, p.y + 1, p.z), 3, '#ffb060'); } break;
      case 'takeoff': if (this.space) { a.play('swoosh'); break; } hud.banner('Up we go!', 'Up and down to climb and dive. Space to loop the loop'); this.splash(at, 1.2, 60); a.play('takeoff'); break;
      case 'splashdown': if (this.space) { this.dust(at, 120); a.play('slam'); this.shake = Math.max(this.shake, 0.8); hud.trick('Touchdown!', 0); break; } this.splash(at, 1.4, 80); a.play('splash'); this.shake = Math.max(this.shake, 0.4); break;
      case 'dip': {
        // Floats into the sea: a wall of water off each side.
        const pl = this.plane;
        for (const s of [-1, 1]) {
          const at = pl.localToWorld(V(s * 1.55, -1, 1.2));
          this.splash(at, 2.4, 90);
          // A sheet of water thrown out sideways off each float.
          this.puffs.burst(at.setY(this.seaY(at.x, at.z) + 0.2), 40, { color: '#ffffff', speed: 7, up: 6, size: 0.35, life: 1.1, gravity: 12, spread: 0.6, dir: V(s, 0.6, 0).applyQuaternion(pl.quaternion).multiplyScalar(5) });
        }
        a.play('splash');
        this.shake = Math.max(this.shake, 0.35);
        break;
      }
      case 'gunfire': {
        const tu = this.plane.userData.turret.userData;
        const tr = this.tracers[(this.nextTracer = ((this.nextTracer ?? 0) + 1) % this.tracers.length)];
        tu.gun.localToWorld(tr.a.copy(tu.muzzle));
        tr.b.set(ev.x, ev.y, ev.z);
        tr.t = 0;
        tu.flashT = 0.05;
        tu.kick = 1;
        this.shake = Math.max(this.shake, 0.08);
        if (ev.id) {
          this.sparks.burst(tr.b, 5, { color: '#ffd27a', power: 4, speed: 7, up: 3, size: 0.08, life: 0.3 });
          const hit = this.beasts.get(ev.id);
          if (hit) hit.flash = Math.max(hit.flash ?? 0, 0.25);
        } else if (ev.y < this.seaY(ev.x, ev.z) + 1.2) this.splash(ev, 0.35, 6);
        a.play('gun');
        break;
      }
      case 'gust': a.play('gust'); this.shake = Math.max(this.shake, 0.5); this.puffs.burst(V(ev.x, ev.y, ev.z), 60, { color: '#eaf6fc', speed: 12, up: 0, size: 0.5, life: 0.8, gravity: 0, drag: 2, alpha: 0.5, grow: 1.5 }); break;
      case 'leap': a.play('swoosh'); break;
      case 'air': a.play('air'); break;
      case 'trick': hud.trick(ev.name, ev.points); this.sparks.burst(at.setY(p.y + 0.6), 40, { color: '#ffd27a', power: 4, speed: 8, up: 5, size: 0.1, life: 0.7 }); a.play('trick'); break;
      case 'carve': {
        // The board springs out of the turn: one last slash of snow off its edge.
        const fx = Math.sin(p.heading), fz = Math.cos(p.heading), out = -ev.side;
        this.puffs.burst(V(p.x, p.y + 0.1, p.z), Math.round(14 + ev.power * 22), { wet: true, color: '#f8fbff', dir: V(fz * out * 1.3 + fx * 0.3, 0.9, -fx * out * 1.3 + fz * 0.3), cone: 0.35, speed: 5 + ev.power * 3, up: 2.5, size: 0.3, life: 1, gravity: 8, drag: 0.8, alpha: 0.95, spread: 0.6 });
        if (ev.links >= 3) hud.trick(`${ev.links} carves in a row`, 10 * ev.links);
        a.play('carve', { power: ev.power });
        break;
      }
      case 'wobble': hud.trick('Wobble!', 0); this.snowKick(at, 40); this.shake = Math.max(this.shake, 0.6); a.play('hurt'); break;
      case 'throw': a.play('dash'); break;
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
        this.rings.add(p.x, this.wet ? p.y + 1 : surfaceAt(this.world, p.x, p.z).height + 0.12, p.z, ev.r, 0.7, this.air.kind === 'mars' ? '#ffb48a' : '#9fe8ff');
        if (this.wet) this.fizz(V(p.x, p.y + 1.2, p.z), 80, { speed: 12, size: 0.22 });
        else this.blowGround(p, 1);
        this.shake = 0.8;
        this.calls.roar();
        a.play('roar');
        break;
      case 'dash': a.play(this.wet ? 'swoosh' : 'dash'); this.snowKick(at, 22); break;
      case 'plunge':
        // In he goes: a crown of water above, and a cloud of bubbles all round him below.
        this.bearUnder = false;
        this.splash(at, p.riding ? 1.6 : 1, p.riding ? 110 : 60);
        this.bubbleCloud(at, p.riding ? 90 : 60);
        a.play('splash');
        break;
      case 'breach':
        this.bearUnder = false;
        this.splash(at, ev.leap ? 1.7 : 0.7, ev.leap ? 130 : 30);
        if (ev.leap) {
          this.rings.add(p.x, this.seaY(p.x, p.z) + 0.05, p.z, 5, 0.9, '#dff4fb', 'wave', 0.5);
          this.shake = Math.max(this.shake, 0.35);
        }
        a.play('splash');
        break;
      case 'stroke': this.fizz(at, 14, { gravity: -2 }); a.play('swoosh'); break;
      case 'bump':
        this.env.shards.burst(ev.x, ev.y, ev.z, 14, { spread: 0.6, height: 1, size: 0.35, speed: 5, up: 6 });
        this.splash(ev, 1.3, 50);
        this.shake = Math.max(this.shake, 1);
        a.play('shatter');
        break;
      case 'spout': {
        const top = V(ev.x, ev.y, ev.z);
        for (let i = 0; i < 4; i++) this.puffs.burst(top, 34, { color: '#fff1e6', speed: 1.5 + i, up: 26 - i * 4, size: 0.5 + i * 0.12, life: 1.9, gravity: 15, spread: 0.4, alpha: 0.75, grow: 1.2 });
        this.env.shards.burst(ev.x, ev.y, ev.z, 24, { spread: 0.5, height: 1, size: 0.6, speed: 4, up: 26 });
        this.shake = Math.max(this.shake, 0.8);
        a.play('splash');
        a.play('air');
        break;
      }
      case 'breach': {
        const y = this.seaY(ev.x, ev.z);
        this.puffs.burst(V(ev.x, y, ev.z), 220, { color: '#fff3ea', speed: 9, up: 19, size: 0.42, life: 1.9, gravity: 13, spread: 3 });
        this.puffs.burst(V(ev.x, y + 1, ev.z), 40, { color: '#ffe4d4', speed: 5, up: 9, size: 2, life: 1.6, gravity: 4, spread: 3, alpha: 0.35, grow: 1.6 });
        this.shake = 1.7;
        this.freeze = 0.08;
        a.play('whale');
        a.play('slam');
        break;
      }
      case 'iceFall':
        this.env.shards.burst(ev.x, ev.y + 0.6, ev.z, 22, { spread: 0.8, height: 1.5, size: 0.6, speed: 6, up: 8 });
        if (this.env.cave) this.puffs.burst(V(ev.x, ev.y + 0.2, ev.z), 26, { color: '#eaf6fc', speed: 5, up: 5, size: 0.28, life: 0.8, gravity: 10, spread: 0.6 });
        else this.splash(ev, 1.5, 44);
        this.shake = Math.max(this.shake, 0.45);
        a.play('shatter');
        break;
      case 'dart': if (ev.sky) { a.play('swoosh'); if (ev.big) a.play('thunderbird'); break; } if (this.env.sea) { this.splash(ev, 3, 90); a.play('whale'); a.play('splash'); break; } this.fizz(V(ev.x, ev.y, ev.z), ev.big ? 40 : 16, { speed: ev.big ? 5 : 3, size: ev.big ? 0.3 : 0.18, spread: ev.big ? 1.4 : 0.4 }); a.play('swoosh'); if (ev.big) a.play('growl'); break;
      case 'spark':
        a.play('crackle', { t: ev.time });
        if (ev.storm) this.rings.add(ev.x, ev.y, ev.z, STORM.radius, ev.time, VOLT, 'mark', 0.8);
        break;
      case 'zap':
        this.zaps.push(...ev.bolts.map((b) => ({ a: V(b.x0, b.y0, b.z0), b: V(b.x1, b.y1, b.z1), t: 0 })));
        this.zaps = this.zaps.slice(-this.bolts.length);
        this.boom(this.zaps.at(-1).a, 60, VOLT);
        for (const z of this.zaps) {
          this.sparks.burst(z.b, 24, { color: VOLT, power: 5, speed: 8, up: 2, size: 0.1, life: 0.45 });
          for (let k = 0.1; k < 1; k += 0.1) this.fizz(V().lerpVectors(z.a, z.b, k), 3, { size: 0.16 });
        }
        this.shake = Math.max(this.shake, 0.7);
        a.play('thunder');
        break;
      case 'storm':
        this.boom(V(ev.x, ev.y, ev.z), 90, VOLT);
        this.shake = Math.max(this.shake, 1.2);
        a.play('thunder');
        a.play('pulse');
        break;
      case 'jump': this.snowKick(at, 10); a.play('hup'); break;
      case 'land': if (p.riding && this.level.kind === 'slope' && !this.level.surf) this.faceShot(at, p); this.snowKick(at, 18); if (!this.wet) { this.powder(at, 8, 1.5); a.play('land'); this.shake = Math.max(this.shake, 0.22); } break;
      case 'splash': this.splash(ev, ev.size); a.play('splash'); break;
      case 'hit': {
        const h = V(ev.x, ev.y, ev.z);
        this.sparks.burst(h, 26, { color: '#ffb35a', power: 4, speed: 8, up: 4, size: 0.09, life: 0.5 });
        this.puffs.burst(h, 8, { color: '#f2f7fa', speed: 4, size: 0.3, life: 0.5, alpha: 0.5, grow: 1 });
        const b = this.beasts.get(ev.id);
        if (b) {
          b.flash = 1;
          b.life?.hit(ev.x - p.x, ev.z - p.z, 1);
        }
        this.freeze = 0.045;
        a.play('hit');
        break;
      }
      case 'hurt': this.bear.trigger('hurt'); this.hurt = 1; this.shake = 0.6; a.play('hurt'); break;
      case 'windup': if (ev.kind === 'mammoth') { a.play(ev.quick ? 'growl' : 'trumpet', { gain: 0.7 }); break; } if (ev.kind === 'gull') { a.play('squawk'); break; } if (ev.kind === 'eagle') { a.play('screech'); break; } if (ev.kind === 'roc') { a.play('thunderbird'); break; } a.play(ev.kind === 'whale' ? 'whale' : ['shark', 'raider', 'hunter', 'storm'].includes(ev.kind) ? 'charge' : 'growl', { pitch: THROATS[ev.kind] ?? 1 }); break;
      case 'lunge': this.snowKick(V(ev.x, surfaceAt(this.world, ev.x, ev.z).height, ev.z), 14); break;
      case 'bolt': if (this.wet) this.fizz(V(ev.x, ev.y, ev.z), 6); this.sparks.burst(ev, ev.ray ? 12 : 8, { color: ev.ray ? RAY : RED, power: ev.ray ? 7 : 5, speed: 4, size: 0.1, life: 0.25 }); a.play('bolt'); break;
      case 'boltHit':
        if (ev.snow) {
          this.puffs.burst(ev, 12, { color: '#f1f7fb', speed: 3, up: 2, size: 0.2, life: 0.5, gravity: 6 });
          break;
        }
        this.sparks.burst(ev, 16, { color: ev.ray ? RAY : '#ff7a3a', power: ev.ray ? 6 : 4, speed: 6, size: 0.08, life: 0.4 }); break;
      case 'charge': a.play('charge'); break;
      case 'rush': this.shake = Math.max(this.shake, 0.6); a.play('slam'); break;
      case 'trumpet': {
        a.play('trumpet');
        const m = this.beasts.get(ev.id)?.mouth(V());
        if (m) this.puffs.burst(m, 30, { color: '#f4ece6', speed: 4, up: 3, size: 0.35, life: 0.9, gravity: -1, drag: 2.5, alpha: 0.4, grow: 1.8 });
        break;
      }
      case 'stomp': {
        const y = surfaceAt(this.world, ev.x, ev.z).height;
        this.rings.add(ev.x, y + 0.12, ev.z, 7, 0.5, '#ff8a3a', 'wave', 1.5);
        this.puffs.burst(V(ev.x, y + 0.3, ev.z), 140, { color: '#eef2f4', speed: 12, up: 7, size: 0.32, life: 1.1, spread: 2, gravity: 13 });
        this.puffs.burst(V(ev.x, y + 0.5, ev.z), 30, { color: '#d8d2d0', speed: 6, size: 1.6, life: 1.3, gravity: 0.5, drag: 2.5, alpha: 0.45, grow: 1.6 });
        this.env.shards.burst(ev.x, y, ev.z, 30, { spread: 2.5, height: 0.4, size: 0.5, speed: 8, up: 8 });
        this.shake = 1.8;
        this.freeze = 0.06;
        a.play('slam');
        a.play('crack');
        break;
      }
      case 'fissure': {
        const y = surfaceAt(this.world, ev.x, ev.z).height;
        this.sparks.burst(V(ev.x, y + 0.2, ev.z), 40, { color: '#ff7a1a', power: 5, speed: 6, up: 9, size: 0.12, life: 0.9, gravity: 12, spread: ev.r * 0.6 });
        this.puffs.burst(V(ev.x, y + 0.3, ev.z), 16, { color: '#9a8c88', speed: 1.5, up: 3, size: 0.9, life: 1.6, gravity: -1.5, alpha: 0.4, grow: 2, spread: ev.r * 0.5 });
        this.env.shards.burst(ev.x, y, ev.z, 10, { spread: ev.r, height: 0.3, size: 0.4, speed: 5, up: 5 });
        a.play('crack');
        break;
      }
      case 'burn': {
        const y = surfaceAt(this.world, ev.x, ev.z).height;
        this.sparks.burst(V(ev.x, y + 0.3, ev.z), ev.enemy ? 5 : 18, { color: '#ff8a2a', power: 5, speed: 3, up: 5, size: 0.1, life: 0.6, gravity: 6, spread: 0.6 });
        this.puffs.burst(V(ev.x, y + 0.4, ev.z), ev.enemy ? 2 : 10, { color: '#d6cfcc', speed: 1, up: 3, size: 0.6, life: 1.1, gravity: -2, alpha: 0.4, grow: 2, spread: 0.5 });
        if (!ev.enemy) a.play('sizzle');
        break;
      }
      case 'swing': a.play('swing', { move: ev.move }); break;
      case 'swordslam': {
        // The somersault comes down: a ring of blue light and a burst of snow all round him.
        const y = surfaceAt(this.world, ev.x, ev.z).height;
        this.rings.add(ev.x, y + 0.12, ev.z, ev.r + 1, 0.35, SWORD_COLOR.getStyle(), 'wave', 1.2);
        this.sparks.burst(V(ev.x, y + 0.4, ev.z), 60, { color: '#bff4ff', power: 5, speed: 10, up: 4, size: 0.1, life: 0.5, spread: 1.5 });
        this.puffs.burst(V(ev.x, y + 0.3, ev.z), 70, { color: '#eef2f4', speed: 9, up: 5, size: 0.28, life: 0.9, spread: 1.4, gravity: 13 });
        this.env.shards?.burst(ev.x, y, ev.z, 16, { spread: 1.6, height: 0.3, size: 0.35, speed: 6, up: 6 });
        this.shake = Math.max(this.shake, 0.9);
        this.freeze = Math.max(this.freeze, 0.07);
        a.play('swordslam');
        break;
      }
      case 'slice': {
        const v = this.beasts.get(ev.id);
        if (v) v.flash = Math.max(v.flash ?? 0, 0.5);
        // The big moves land harder than a sweep.
        const big = ['chop', 'spin', 'leap', 'thrust', 'reel'].includes(ev.move);
        this.sparks.burst(V(ev.x, ev.y, ev.z), big ? 40 : 26, { color: Math.random() < 0.5 ? '#bff4ff' : SWORD_COLOR.getStyle(), power: 6, speed: big ? 12 : 9, up: 3, size: 0.1, life: 0.4, spread: 0.6 });
        this.shake = Math.max(this.shake, big ? 0.5 : 0.3);
        this.freeze = Math.max(this.freeze, big ? 0.06 : 0.035);
        a.play('slice', { move: ev.move });
        break;
      }
      case 'deflect': this.sparks.burst(V(ev.x, ev.y, ev.z), 20, { color: '#dffbff', power: 6, speed: 8, up: 2, size: 0.08, life: 0.35 }); a.play('deflect'); break;
      case 'laser': a.play('laser'); break;
      case 'mark': if (this.env.sea) { a.play('whale'); this.shake = Math.max(this.shake, 0.7); break; } this.rings.add(ev.x, (ev.y ?? FLOE_TOP) + 0.1, ev.z, ev.r, ev.time, '#ff3a20', 'mark'); a.play(this.env.cave ? 'crack' : 'whale'); break;
      case 'slam':
        if (ev.sea) this.splash(ev, 4.2, 200);
        this.rings.add(ev.x, (ev.y ?? FLOE_TOP) + 0.12, ev.z, ev.r * 1.7, 0.6, '#bfeaff');
        this.puffs.burst(V(ev.x, (ev.y ?? FLOE_TOP) + 0.2, ev.z), 120, { color: '#eef6fb', speed: 11, up: 8, size: 0.3, life: 1, spread: 1.6, gravity: 14 });
        this.puffs.burst(V(ev.x, (ev.y ?? FLOE_TOP) + 0.4, ev.z), 26, { color: '#e3f0f8', speed: 7, size: 1.4, life: 1.1, gravity: 1, drag: 2.5, alpha: 0.4, grow: 1.6 });
        this.shake = 1.5;
        a.play('slam');
        break;
      case 'enrage': hud.banner(ev.title ?? 'Raiders!', ev.text ?? 'The orca calls its pack'); a.play(this.env.fire ? 'trumpet' : this.env.cave ? 'bigcat' : this.flier ? 'thunderbird' : 'whale'); break;
      case 'sabreRoar': {
        a.play('bigcat', { gain: ev.soft ? 0.5 : 0.9 });
        if (ev.soft) break;
        this.shake = Math.max(this.shake, 1);
        this.rings.add(ev.x, ev.y + 0.15, ev.z, 13, 0.8, '#bff2ff');
        const m = this.beasts.get(ev.id)?.mouth(V());
        if (m) this.puffs.burst(m, 40, { color: '#e6f6fc', speed: 5, up: 1, size: 0.4, life: 0.9, gravity: -0.5, drag: 2.5, alpha: 0.4, grow: 1.6, dir: V(p.x - m.x, 0, p.z - m.z).normalize() });
        break;
      }
      case 'vanish':
        this.puffs.burst(V(ev.x, ev.y + 1.4, ev.z), 90, { color: '#f2f9fd', speed: 5, up: 3, size: 0.6, life: 1.3, gravity: 1.5, drag: 2, alpha: 0.6, grow: 1.5, spread: 1.8 });
        a.play('air');
        break;
      case 'swipe':
        this.puffs.burst(V(ev.x + Math.sin(ev.yaw) * 3, ev.y + 0.6, ev.z + Math.cos(ev.yaw) * 3), 20, { color: '#f1f7fb', speed: 5, up: 3, size: 0.22, life: 0.5, gravity: 9, spread: 0.8 });
        a.play('claw');
        break;
      case 'stuck': a.play('crack'); a.play('growl'); if (this.level.surf) this.sand(V(ev.x, ev.y, ev.z), 50, 2.2); break;
      case 'snip': {
        // Both pincers snap shut.
        const at = V(ev.x + Math.sin(ev.yaw) * 7, ev.y + 2.3, ev.z + Math.cos(ev.yaw) * 7);
        this.sparks.burst(at, 26, { color: '#ffd9a0', power: 5, speed: 9, up: 3, size: 0.09, life: 0.35, spread: 0.8 });
        this.shake = Math.max(this.shake, 0.6);
        a.play('crack');
        a.play('claw');
        break;
      }
      case 'flip':
        this.puffs.burst(V(ev.x, ev.y + 0.3, ev.z), 130, { color: '#dff2fa', speed: 9, up: 11, size: 0.3, life: 1.1, gravity: 13, spread: 2 });
        this.rings.add(ev.x, ev.y + 0.12, ev.z, 7, 0.5, '#bfeaff', 'wave', 1.4);
        this.sand(V(ev.x, ev.y, ev.z), 40, 2);
        this.shake = 1.2;
        a.play('slam');
        a.play('splash');
        break;
      case 'thump': {
        const m = this.bear.muzzle('R', V()), dir = V(ev.dx, 0.25, ev.dz);
        this.bear.s.kick = 2.6;
        this.shake = Math.max(this.shake, 0.6);
        this.sparks.burst(m, 5, { color: '#ffd9a0', power: 3, speed: 1, size: 0.9, life: 0.1, gravity: 0 });
        this.sparks.burst(m, 26, { color: ORANGE, power: 5, speed: 7, size: 0.1, life: 0.35, drag: 2, dir: dir.clone().multiplyScalar(2) });
        // A smoke ring out of the barrel, and a fat cloud behind it.
        const side = V(ev.dz, 0, -ev.dx);
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2, r = side.clone().multiplyScalar(Math.cos(a)).setY(Math.sin(a));
          this.puffs.burst(m.clone().addScaledVector(r, 0.18), 1, { color: '#e9ecf0', speed: 1, cone: 0.06, spread: 0, up: 0, size: 0.22, life: 0.85, gravity: 0, drag: 1.8, alpha: 0.5, grow: 1.6, dir: r.multiplyScalar(1.5).add(V(ev.dx, 0.1, ev.dz).multiplyScalar(4.5)) });
        }
        this.puffs.burst(m, 10, { color: '#c4c9d1', speed: 1.6, up: 0.6, size: 0.45, life: 1.1, gravity: -0.5, drag: 2, alpha: 0.42, grow: 1.6, dir: dir.multiplyScalar(1.4) });
        this.boom(m, 14, '#ffb060');
        a.play('thump');
        break;
      }
      case 'gl':
        if (ev.step === 'open' && this.bear.gun?.userData.launcher) {
          const u = this.bear.gun.userData, at = this.bear.holder.localToWorld(u.breech.clone());
          const out = V(-Math.cos(p.yaw), 0, Math.sin(p.yaw)).multiplyScalar(0.8).add(V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)).multiplyScalar(0.7));
          this.grenades.eject(at, out, V(0, 1, 0), p.grounded ? p.y : p.y - 30);
          this.puffs.burst(at, 6, { color: '#dfe3e8', speed: 0.6, up: 1.2, size: 0.25, life: 0.9, gravity: -0.8, alpha: 0.4, grow: 1.8 });
        }
        if (ev.step === 'shut') this.sparks.burst(this.bear.holder.localToWorld(V(0, 0.2, 0.3)), 8, { color: ORANGE, power: 4, speed: 3, up: 2, size: 0.06, life: 0.25 });
        a.play('gl', { step: ev.step });
        break;
      case 'clink':
        this.sparks.burst(ev, 5, { color: ORANGE, power: 4, speed: 3, up: 3, size: 0.06, life: 0.3 });
        this.puffs.burst(V(ev.x, ev.y, ev.z), 6, { color: this.env.dust ?? '#eef6fb', speed: 1.5, up: 1.5, size: 0.2, life: 0.5, gravity: 5, alpha: 0.6 });
        a.play('clink');
        break;
      case 'grenade': {
        const b = V(ev.x, ev.y, ev.z), floor = ev.floor, low = ev.y - floor < 3 && !ev.wet;
        this.explode(b, 2.1);
        this.boom(b, 70, '#ff9a3c');
        if (this.wet || this.env.deep) this.fizz(b, 90, { speed: 9, size: 0.36, spread: 0.8 });
        else if (ev.wet) this.splash(ev, 2.2, 90);
        if (low) {
          const dust = this.env.dust ?? '#f2f7fb';
          this.rings.add(ev.x, floor + 0.12, ev.z, 7.5, 0.5, '#ffb070');
          // A column of snow and smoke, and a skirt of it running out along the ground.
          this.puffs.burst(V(ev.x, floor + 0.3, ev.z), 46, { color: dust, speed: 5, up: 12, size: 0.42, life: 1.3, spread: 0.7, gravity: 13, alpha: 0.85, grow: 1.3 });
          for (let i = 0; i < 28; i++) {
            const q = (i / 28) * Math.PI * 2;
            this.puffs.burst(V(ev.x, floor + 0.25, ev.z), 1, { color: dust, speed: 1, cone: 0.6, up: 0.6, size: 0.6, life: 0.9, gravity: 0.5, drag: 2.6, alpha: 0.6, grow: 2, dir: V(Math.cos(q), 0, Math.sin(q)).multiplyScalar(11) });
          }
          if (this.level.kind !== 'slope' && !this.env.deep) this.grenades.scorch(ev.x, floor, ev.z, 3);
        }
        // Burning scraps thrown high, trailing down.
        this.sparks.burst(b, 34, { color: '#ffb84d', power: 6, speed: 9, up: 12, size: 0.14, life: 1.5, gravity: 14, drag: 0.4 });
        this.shake = Math.max(this.shake, 1.15);
        this.freeze = Math.max(this.freeze, 0.055);
        a.play('grenade');
        break;
      }
      case 'spike':
        this.bear.s.kick = 1;
        this.shake = Math.max(this.shake, 0.16);
        this.sparks.burst(this.bear.muzzle('R', V()), 4, { color: FROSTY, power: 4, speed: 4, size: 0.09, life: 0.2 });
        this.puffs.burst(this.bear.muzzle('R', V()), 1, { color: '#dff8ff', speed: 1, up: 0.5, size: 0.3, life: 0.4, alpha: 0.4, grow: 1 });
        a.play('spike');
        break;
      case 'spikeHit': {
        const v = this.beasts.get(ev.id);
        if (v) v.flash = Math.max(v.flash ?? 0, 0.35);
        if (v || !ev.id) this.spikes.stick(ev, v);
        this.sparks.burst(ev, 6, { color: '#c4f6ff', power: 4, speed: 6, up: 3, size: 0.08, life: 0.35 });
        a.play('spikeHit');
        break;
      }
      case 'spikeBurst':
        this.spikes.drop(ev.id);
        this.env.shards.burst(ev.x, ev.y, ev.z, 20, { spread: 0.7, height: 0.8, size: 0.4, speed: 10, up: 7 });
        this.sparks.burst(ev, 60, { color: FROSTY, power: 5, speed: 13, up: 4, size: 0.11, life: 0.5, drag: 2 });
        this.boom(V(ev.x, ev.y, ev.z), 34, FROSTY);
        this.shake = Math.max(this.shake, 0.6);
        this.freeze = 0.05;
        a.play('shatter');
        break;
      case 'death': this.kill(ev); break;
      case 'eat': this.sparks.burst(ev, 14, { color: '#7dffc8', power: 2.5, speed: 3, up: 3, size: 0.08, life: 0.6, gravity: 2 }); a.play('eat'); break;
      case 'overheat': a.play('overheat'); this.puffs.burst(this.bear.muzzle('R', V()), 14, { color: '#c8d4dd', speed: 1, up: 3, size: 0.3, life: 0.9, gravity: -2, alpha: 0.4, grow: 2 }); break;
      case 'encounter': hud.banner(ev.title, ev.objective); if (['orca', 'pack', 'storm', 'whale'].includes(ev.id)) a.play('whale'); else if (ev.id === 'sabre') a.play('bigcat'); else if (ev.id === 'mammoth') a.play('trumpet'); else a.play('growl'); break;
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
      case 'blockHit': this.chipBlock(ev); break;
      case 'catchStart': hud.banner('Landing', 'The tower will catch you'); this.audio.play('launch'); break;
      case 'caught': {
        // The arms bite on the hull: a clang, sparks off the pads, and the whole tower shudders.
        for (const s of [-1, 1]) this.sparks.burst(V(ev.x, armHeight(landHeight(this.world, ev.x, ev.z)), ev.z + s * 1), 40, { color: '#ffd27a', power: 5, speed: 9, up: 3, size: 0.09, life: 0.6, spread: 0.4 });
        this.shake = Math.max(this.shake, 1);
        this.freeze = Math.max(this.freeze, 0.08);
        this.audio.play('slam');
        hud.banner('Caught!', 'Welcome to Mars');
        break;
      }
      case 'tankBoom': {
        const at = V(ev.x, ev.y + 1.6, ev.z);
        this.explode(at, 2.2);
        this.boom(at, 60, '#ff8a3c');
        this.rings.add(ev.x, ev.y + 0.15, ev.z, 7, 0.55, '#ffb070');
        this.shake = Math.max(this.shake, 1);
        this.freeze = Math.max(this.freeze, 0.08);
        a.play('boom');
        break;
      }
      case 'iceBreak': {
        if (this.env.space && ev.look) {
          this.breakBuilt(ev);
          break;
        }
        const big = ev.h > 5;
        this.breakIce(ev, big ? 90 : 45, { spread: ev.size * 0.45, height: ev.h * 0.8, size: big ? 2 : 0.8, speed: big ? 6 : 5, up: 6 });
        this.sparks.burst(V(ev.x, ev.y + ev.h * 0.4, ev.z), 30, { color: '#9fe8ff', power: 2.5, speed: 8, up: 4, size: 0.09, life: 0.7, spread: ev.size * 0.4 });
        this.freeze = 0.05;
        break;
      }
      case 'dead': a.play('dead'); break;
      case 'won': this.calls.win(); this.bear.setCloseUp(true); a.play('win'); break;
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
    this.sparks.burst(at, 34, { color: ev.hits ? '#ffc27a' : this.env.space ? '#ffb27a' : '#9fe8ff', power: 4.5, speed: 11, up: 4, size: 0.09, life: 0.45, spread: 0.8, dir, drag: 2 });
    this.sparks.burst(at, 3, { color: '#fff1d8', power: 2, speed: 0.5, size: 1.5, life: 0.14, gravity: 0 });
    if (ev.ice) this.env.shards.burst(ev.x, ev.y + 1, ev.z, 9, { spread: 0.7, height: 1, size: 0.3, speed: 5, up: 5 });
    this.freeze = Math.max(this.freeze, 0.09);
    this.shake = Math.max(this.shake, 0.95);
    if (!ev.hits) this.audio.play('hit');
  }
  /** A knock on a rock or a building on Mars: chips and dust, or glass and sparks. */
  chipBlock(ev) {
    if (!this.env.space) return;
    const at = V(ev.x, ev.y + Math.min(ev.h, 3) * 0.6, ev.z);
    if (ev.look === 'dome') {
      this.sparks.burst(at, 18, { color: '#b6ffd8', power: 3, speed: 6, up: 3, size: 0.07, life: 0.5, spread: ev.r * 0.6 });
    } else if (ev.look === 'mast' || ev.look === 'tank') {
      this.sparks.burst(at, 22, { color: '#ffd27a', power: 4, speed: 8, up: 4, size: 0.07, life: 0.4, spread: 0.4 });
    } else {
      this.env.shards.burst(ev.x, ev.y + ev.h * 0.5, ev.z, 5 + Math.round((1 - ev.left) * 6), { spread: ev.r * 0.7, height: ev.h * 0.4, size: 0.22, speed: 4, up: 5 });
      this.puffs.burst(at, 8, { color: this.env.dust, speed: 2.5, up: 2, size: 0.5, life: 0.9, gravity: 1, drag: 2, alpha: 0.45, grow: 1.6, spread: ev.r * 0.6 });
    }
  }
  /** A rock or a building on Mars breaks. */
  breakBuilt(ev) {
    const at = V(ev.x, ev.y + ev.h * 0.4, ev.z), dust = { color: this.env.dust, speed: 4, up: 3, size: 1, life: 1.6, gravity: 0.8, drag: 1.6, alpha: 0.5, grow: 1.8, spread: ev.size * 0.5 };
    if (ev.look === 'dome') {
      // The glass bursts: a shower of green-white glitter, and the glow inside dies in a flash.
      this.sparks.burst(at, 160, { color: '#c8ffe0', power: 3, speed: 9, up: 6, size: 0.1, life: 1.1, spread: ev.size * 0.45 });
      this.sparks.burst(at, 50, { color: '#7dff4a', power: 5, speed: 6, up: 5, size: 0.12, life: 0.6, spread: ev.size * 0.3 });
      this.sparks.burst(at, 4, { color: '#c8ffe0', power: 2.4, speed: 1, size: 3, life: 0.25, gravity: 0 });
      this.puffs.burst(at, 16, dust);
      this.audio.play('shatter');
    } else if (ev.look === 'mast') {
      // It topples in a shower of sparks.
      for (let y = 1; y < ev.h; y += 2) this.sparks.burst(V(ev.x, ev.y + y, ev.z), 12, { color: '#ffd27a', power: 4, speed: 6, up: 2, size: 0.08, life: 0.6 });
      this.env.shards.burst(ev.x, ev.y + 1, ev.z, 12, { spread: 0.6, height: ev.h * 0.7, size: 0.3, speed: 4, up: 3 });
      this.puffs.burst(V(ev.x, ev.y + 0.5, ev.z), 10, dust);
      this.audio.play('shatter');
    } else if (ev.look === 'tank') {
      this.env.shards.burst(ev.x, ev.y + 1, ev.z, 20, { spread: 1, height: 2, size: 0.35, speed: 9, up: 9 });
    } else {
      // A rock bursts into rubble and a cloud of red dust.
      const big = ev.size > 3.5;
      this.env.shards.burst(ev.x, ev.y + 0.3, ev.z, big ? 70 : 40, { spread: ev.size * 0.45, height: ev.h * 0.8, size: big ? 1.1 : 0.7, speed: 5, up: 6 });
      this.puffs.burst(V(ev.x, ev.y + 0.6, ev.z), big ? 34 : 22, dust);
      this.sparks.burst(at, 20, { color: '#ffb27a', power: 2.5, speed: 7, up: 4, size: 0.08, life: 0.5, spread: ev.size * 0.4 });
      this.audio.play('shatter');
    }
    this.shake = Math.max(this.shake, 0.7);
    this.freeze = Math.max(this.freeze, 0.05);
  }
  breakIce(ev, n, opts) {
    if (this.wet) this.fizz(V(ev.x, (ev.y ?? 0) + 5, ev.z), 80, { spread: 2, speed: 5, size: 0.34 });
    this.env.shards.burst(ev.x, ev.y ?? 0.3, ev.z, n, opts);
    this.puffs.burst(V(ev.x, (ev.y ?? 0) + 0.6, ev.z), 22, { color: '#e4f3fa', speed: 4, up: 3, size: 0.8, life: 1, gravity: 1.5, drag: 2, alpha: 0.45, grow: 1.5, spread: opts.spread });
    this.shake = Math.max(this.shake, 0.6);
    this.audio.play('shatter');
  }
  /** A splash as each paw goes in, and churned water behind. */
  swimSpray(sim, p, speed) {
    const { bear } = this;
    if (this.wet) {
      if (bear.paddle && !sim.sub && !(bear.paddle === 'R' && p.firing)) this.fizz(bear.rig.bones[`hand${bear.paddle}`].getWorldPosition(V()), 5, { speed: 1, size: 0.11, spread: 0.2 });
      for (const s of ['L', 'R']) if (speed > 2 && Math.random() < 0.3) this.fizz(bear.rig.bones[`foot${s}`].getWorldPosition(V()), 1, { speed: 0.5, size: 0.1, spread: 0.2 });
      if (sim.sub) for (const x of [-0.66, 0.66]) if (speed > 2 || Math.random() < 0.2) this.fizz(bear.sub.localToWorld(V(x, 0.04, 0.1)), 1 + (p.dashT > 0) * 3, { speed: 0.7, size: 0.12, spread: 0.2 });
      // A breath out through the valve, every few seconds.
      const beat = (shared.uTime.value * 0.42) % 1;
      if (beat < 0.22 && Math.random() < 0.6) this.fizz(this.env.deep ? bear.gear.tanks.localToWorld(V(0.22, 0.2, 1.12)) : bear.rig.bones.head.localToWorld(V(0, 0.1, 0.9)), 2, { speed: 0.6, size: 0.2, spread: 0.12, life: 2 });
      return;
    }
    if (bear.paddle && !(bear.paddle === 'R' && p.firing)) {
      const h = bear.rig.bones[`hand${bear.paddle}`].getWorldPosition(V()).setY(this.seaY(p.x, p.z) + 0.05);
      const k = Math.min(1, speed / 4);
      this.puffs.burst(h, 3 + 17 * k, { color: '#e4f4fb', speed: 1 + 1.6 * k, up: 1.5 + 4 * k, size: 0.14, life: 0.6, spread: 0.2 });
      this.rings.add(h.x, h.y + 0.01, h.z, 0.5 + k * 0.7, 1, '#bfe6f5', 'wave', 0.12 + k * 0.14);
    }
    if (speed > 1 && Math.random() < 0.6) {
      // Kicking feet, then foam left on the water.
      const d = 1 / speed;
      const at = V(p.x - p.vx * d, this.seaY(p.x, p.z) + 0.05, p.z - p.vz * d);
      this.puffs.burst(at, 3, { color: '#e4f4fb', speed: 1.2, up: 3.4, size: 0.13, life: 0.6, spread: 0.35 });
      this.puffs.burst(at.setY(at.y + 0.17), 1, { color: '#cfe8f3', speed: 0.4, up: 0, size: 0.24, life: 1.3, gravity: 0, spread: 0.4, alpha: 0.3, grow: 0.8 });
    }
  }
  /** On the way to Mars the animals' noises are the martians' and their machines'. */
  marsAudio() {
    const audio = this.audio;
    return (this.marsSound ??= {
      play: (name, o) => {
        const swap = MARS_SOUNDS[name];
        if (swap === null) return;
        for (const n of swap ?? [name]) audio.play(n, o);
      },
    });
  }
  /** Red dust thrown up off the Martian ground. */
  dust(p, n) {
    const y = Math.max(0.2, landHeight(this.world, p.x, p.z));
    this.puffs.burst(V(p.x, y + 0.2, p.z), n, { color: '#c9784a', speed: 5, up: 3, size: 0.9, life: 1.6, gravity: 1, drag: 1.5, alpha: 0.6, grow: 2, spread: 1.5 });
  }
  snowKick(p, n) {
    if (this.wet) return this.fizz(V(p.x, p.y + 1, p.z), n * 0.7);
    const dust = this.dustAt(p.z);
    if (dust) {
      this.powder(p, n * 0.35, 1.2);
      return this.puffs.burst(V(p.x, p.y + 0.1, p.z), n, { color: dust, speed: 2.6, up: 3, size: 0.16, life: this.space ? 0.9 : 1.6, gravity: this.space ? 6 : MOON.gravity * 0.7, spread: 0.45 });
    }
    if (this.level.surf && p.z > this.level.rideEnd) return this.splash(p, Math.min(1.2, n / 34), n * 1.5);
    const wet = surfaceAt(this.world, p.x, p.z).kind === 'water';
    if (wet && this.jet && n > 12) return this.splash(p, Math.min(1.2, n / 34), n * 1.5);
    if (wet) return;
    this.powder(p, n * 0.16, 1);
    this.puffs.burst(V(p.x, p.y + 0.1, p.z), n, { color: '#f1f7fb', speed: 2.6, up: 4, size: 0.12, life: 0.8, gravity: 9, spread: 0.45 });
  }
  kill(ev) {
    const view = this.beasts.get(ev.id);
    if (!view) return;
    this.beasts.delete(ev.id);
    const boss = ENEMY[ev.kind].boss;
    if (ev.frozen && !boss) {
      // Frozen solid: he goes to pieces.
      this.scene.remove(view.group);
      this.env.shards.burst(ev.x, ev.y + 0.2, ev.z, 26, { spread: ev.r, height: 1.6, size: 0.55, speed: 6, up: 6 });
      this.sparks.burst(V(ev.x, ev.y + 1, ev.z), 30, { color: FROSTY, power: 3, speed: 8, up: 4, size: 0.09, life: 0.6 });
      this.freeze = 0.07;
      this.shake = Math.max(this.shake, 0.5);
      this.audio.play('shatter');
      return;
    }
    if (view.mound) view.mound.visible = false;
    this.dying.push({ view, t: 0, y: ev.y, life: boss ? 3.4 : 1.7, wolf: !view.aquatic && !ENEMY[ev.kind].flies, x: view.group.position.x, z: view.group.position.z, away: V(ev.x - this.bear.group.position.x, 0, ev.z - this.bear.group.position.z).normalize(), roll: Math.random() < 0.5 ? 1 : -1, flier: ENEMY[ev.kind].flies, vy: 2, boss });
    const at = V(ev.x, ev.y + 0.8, ev.z);
    this.explode(at, boss ? 2.6 : 1);
    this.freeze = boss ? 0.25 : 0.07;
    this.shake = Math.max(this.shake, boss ? 1.6 : 0.45);
    this.audio.play(boss ? 'slam' : 'hit');
    if (['orca', 'storm', 'whale'].includes(ev.kind)) this.audio.play('whale');
    else if (boss) this.audio.play(ev.kind === 'sabre' ? 'bigcat' : ev.kind === 'mammoth' ? 'trumpet' : 'yelp', { pitch: 0.6 });
    else if (!view.aquatic && !ENEMY[ev.kind].flies && !view.skinned) this.audio.play('yelp', { pitch: THROATS[ev.kind] ?? 1 });
  }
  /** Sand kicked up off the beach. */
  sand(at, n, k = 1) {
    this.puffs.burst(at, n, { color: '#c9b184', speed: 2.5 * k, up: 3 * k, size: 0.16 * k, life: 0.7, gravity: 11, spread: 0.5 * k });
  }
  /** A flash of light that fades at once. */
  boom(at, power, color) {
    Object.assign(this, { boomAt: at.clone(), boomPower: power, boomColor: color, boomT: 1 });
  }
  explode(at, s) {
    this.sparks.burst(at, 60 * s, { color: '#ff9a3c', power: 5, speed: 10 * s, up: 5, size: 0.11 * s, life: 0.8, drag: 1.5 });
    this.sparks.burst(at, 6, { color: '#ffd9a0', power: 2.4, speed: 1, size: 1.9 * s, life: 0.22, gravity: 0 });
    this.puffs.burst(at, 12 * s, { color: '#262c38', speed: 2.4 * s, up: 3, size: 0.75 * s, life: 1.5, gravity: -1.4, drag: 1.6, alpha: 0.42, grow: 1.8 });
  }

  /** What the animals leave behind for him to eat: a fish, or in the forest a bunch of berries. */
  fishView() {
    const g = new THREE.Group();
    if (this.level.forest) {
      const red = new THREE.MeshPhysicalMaterial({ color: '#e01228', roughness: 0.22, clearcoat: 0.8, emissive: '#7a0412', emissiveIntensity: 0.6 }), leaf = new THREE.MeshStandardMaterial({ color: '#3f8a3a', roughness: 0.7, side: THREE.DoubleSide });
      for (const [x, y, z, r] of [[0, 0, 0.09, 0.13], [0.13, 0.03, -0.05, 0.12], [-0.13, 0.02, -0.05, 0.12], [0, 0.14, 0, 0.11]]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), red);
        b.position.set(x, y, z);
        g.add(b);
      }
      for (const s of [-1, 1]) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 6).scale(1, 0.12, 0.5), leaf);
        l.position.set(s * 0.13, 0.25, 0);
        l.rotation.z = s * 0.5;
        g.add(l);
      }
      return g;
    }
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
    this.bearUnder = !!p.under;
    this.under = damp(this.under, p.under ? 1 : 0, 6, dt);
    const cam = this.stage.camera;
    const bear = this.bear;
    this.lunar.tick(sim, dt);
    this.bath.tick(sim, dt);
    this.skate.tick(sim, dt);

    if (sim.team) this.crew.update(sim, dt, rawDt, t);
    else this.playBear(sim, dt, rawDt, t);
    if (sim.team) {
      this.boomLight(dt);
      this.pressPrints(sim, p, dt);
      this.stars.update(this.crew.dizzy(sim), t);
    }

    // Enemies.
    let laser = false, mammoth = null;
    for (const e of sim.enemies) {
      let v = this.beasts.get(e.id);
      if (!v) {
        v = makeBeast(e);
        v.aquatic = e.aquatic;
        v.skinned = !!e.skin && this.space;
        v.life = new Life(!!e.def.boss || e.r > 1.6);
        v.pops = !e.aquatic && !e.def.flies && !e.hidden && !e.def.boss;
        if (!e.aquatic && !e.def.flies) v.group.rotation.order = 'YXZ';
        this.beasts.set(e.id, v);
        this.scene.add(v.group);
        if (!e.aquatic && !e.def.flies && !e.hidden) {
          this.powder(V(e.x, e.y + 0.4, e.z), 12, 1.6);
          this.snowKick(V(e.x, e.y + 0.3, e.z), 14);
        }
      }
      if (e.frozen > 0) v.still ??= t;
      else v.still = undefined;
      // Take last frame's sway off first: not every animal sets its own tilt, and it would add up.
      v.life.off(v.group);
      v.group.rotation.x -= v.swayX ?? 0;
      v.group.rotation.z -= v.swayZ ?? 0;
      v.swayX = v.swayZ = 0;
      v.aim = Math.atan2(p.x - e.x, p.z - e.z);
      if (sim.team) v.floor = landHeight(sim.level, e.x, e.z);
      v.update(e, v.still ? 0 : dt, v.still ?? t);
      v.life.lay(v.group, e, v.still ? 0 : dt, { walks: !e.aquatic && !e.def.flies, pop: v.pops });
      this.beastBreath(e, v, dt, t);
      this.encase(e, v);
      if (e.shock > 0 && !e.speed) {
        // Reeling, with the odd spark still running over him.
        v.group.rotation.z += v.swayZ = Math.sin(t * 4.5 + e.id) * 0.13;
        v.group.rotation.x += v.swayX = Math.sin(t * 3.1 + e.id * 2) * 0.07;
        if (Math.random() < 0.22) this.sparks.burst(V(e.x, e.y + e.def.center, e.z), 2, { color: Math.random() < 0.5 ? SHOCK : '#7cc8ff', power: 5, speed: 3, up: 2, size: 0.09, life: 0.25, spread: e.r, gravity: 0 });
      }
      v.flash = Math.max(0, (v.flash ?? 0) - rawDt * 6);
      // Above zero glows hot from a hit; below zero turns icy blue.
      const hot = v.flash * 0.45, cold = e.frozen > 0 ? 0.3 : e.frost * 0.25;
      v.uniforms.uFlash.value = hot > cold ? hot : -cold;
      v.rig.warmth.value = e.frozen > 0 ? 0.1 : 0.85 - e.frost * 0.5 + v.flash * 0.3;
      if (this.env.deep && (e.speed ?? 0) > 4 && Math.random() < (e.speed > 12 ? 0.9 : 0.18)) this.fizz(V(e.x - Math.sin(e.yaw) * e.r, e.y + e.def.center, e.z - Math.cos(e.yaw) * e.r), e.speed > 12 ? 3 : 1, { speed: 0.8, size: 0.14, spread: e.r * 0.6 });
      else if (e.aquatic && !this.env.deep && Math.abs(e.y + 0.4 - this.seaY(e.x, e.z)) < 0.8 && e.speed > 2 && Math.random() < 0.5)
        this.puffs.burst(V(e.x + Math.sin(e.yaw) * (e.def.half ?? e.r), this.seaY(e.x, e.z) + 0.02, e.z + Math.cos(e.yaw) * (e.def.half ?? e.r)), e.def.boss ? 4 : 2, { color: '#d8ecf6', speed: 1.6 + (e.speed > 15) * 3, up: 2.2 + (e.speed > 15) * 5, size: e.def.boss ? 0.26 : 0.13, life: 0.6, spread: e.r * 0.6 });
      if (e.state === 'windup' && e.type === 'shark' && Math.random() < 0.6) this.sparks.burst(V(e.x, this.seaY(e.x, e.z) + 0.3, e.z), 1, { color: RED, power: 4, speed: 2, up: 3, size: 0.14, life: 0.4, spread: 1 });
      if (e.type === 'mammoth') {
        mammoth = e;
        const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
        if (e.state === 'charge') {
          this.shake = Math.max(this.shake, 0.22);
          if (Math.random() < 0.7) this.snowKick(V(e.x - fx * 2 + (Math.random() - 0.5) * 3, e.y, e.z - fz * 2), 8);
        } else if (e.state === 'scrape' && Math.random() < 0.35) this.snowKick(V(e.x + fx * 1.6 - fz * 0.9, e.y, e.z + fz * 1.6 + fx * 0.9), 4);
        if (e.wave !== undefined)
          for (let i = 0; i < 3; i++) {
            const a = Math.random() * Math.PI * 2, x = e.wx + Math.sin(a) * e.wave, z = e.wz + Math.cos(a) * e.wave;
            const y = surfaceAt(this.world, x, z).height;
            this.puffs.burst(V(x, y + 0.2, z), 3, { color: '#eef2f4', speed: 2, up: 5, size: 0.25, life: 0.6, gravity: 12, spread: 0.4 });
            if (i === 0) this.sparks.burst(V(x, y + 0.2, z), 2, { color: '#ff8a3a', power: 4, speed: 2, up: 4, size: 0.09, life: 0.4, gravity: 8 });
          }
      }
      if (e.type === 'lobster') {
        mammoth = e;
        if (e.state === 'snap' || e.state === 'flip') this.shake = Math.max(this.shake, 0.2);
        if (e.speed > 3 && Math.random() < 0.35) this.sand(V(e.x + (Math.random() - 0.5) * 4, e.y, e.z + (Math.random() - 0.5) * 4), 4);
        // The ring is a wall of spray running out over the sand.
        if (e.wave !== undefined)
          for (let i = 0; i < 7; i++) {
            const a = Math.random() * Math.PI * 2, x = e.wx + Math.sin(a) * e.wave, z = e.wz + Math.cos(a) * e.wave;
            this.puffs.burst(V(x, surfaceAt(this.world, x, z).height + 0.15, z), 3, { color: '#dff4fb', speed: 1.5, up: 5, size: 0.2, life: 0.6, gravity: 12, spread: 0.4 });
          }
      }
      if (e.type === 'orca' && e.state === 'laser' && !(e.frozen > 0)) {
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
    this.shock.update(mammoth, mammoth ? surfaceAt(this.world, mammoth.wx ?? mammoth.x, mammoth.wz ?? mammoth.z).height : 0);
    // Anyone left far behind leaves without a fight.
    for (const [id, v] of this.beasts)
      if (!sim.enemies.some((e) => e.id === id)) {
        this.scene.remove(v.group);
        this.beasts.delete(id);
      }
    if (!laser) this.beamE.hide();
    const roc = sim.enemies.find((e) => e.type === 'roc' && e.wave);
    this.gust.visible = !!roc;
    if (roc) {
      this.gust.position.set(roc.wx, roc.wy, roc.wz);
      this.gust.scale.set(roc.wave, 1 + roc.wave * 0.04, roc.wave);
      this.gust.material.opacity = 0.75 * (1 - roc.wave / GUST.reach);
      if (Math.random() < 0.8) {
        const a = Math.random() * Math.PI * 2;
        this.puffs.burst(V(roc.wx + Math.cos(a) * roc.wave, roc.wy + (Math.random() - 0.5) * 2, roc.wz + Math.sin(a) * roc.wave), 3, { color: '#eef7fc', speed: 2, size: 0.6, life: 0.5, gravity: 0, alpha: 0.4, grow: 1.4 });
      }
    }
    const balls = sim.bolts.filter((o) => o.snow), bolts = sim.bolts.filter((o) => !o.snow && !o.ray && !o.cone && !o.frost && !o.plasma && !o.kind), rays = sim.bolts.filter((o) => o.ray);
    this.snowballs.forEach((m, i) => {
      m.visible = !!balls[i];
      if (balls[i]) m.position.copy(balls[i]);
    });
    this.boltBeams.forEach((b, i) => {
      const o = bolts[i];
      if (!o) return b.hide();
      b.set(V(o.x - o.vx * 0.075, o.y - o.vy * 0.075, o.z - o.vz * 0.075), V(o.x, o.y, o.z), cam, 1.3);
    });
    this.rayBeams.forEach((b, i) => {
      const o = rays[i];
      if (!o) return b.hide();
      // A long streak, so you see it coming.
      const k = Math.min(0.13, o.t);
      b.set(V(o.x - o.vx * k, o.y - o.vy * k, o.z - o.vz * k), V(o.x, o.y, o.z), cam, 2);
    });
    this.dying = this.dying.filter((d) => {
      d.t += dt;
      const k = d.t / d.life;
      const q = d.view.group;
      d.view.uniforms.uFlash.value = Math.max(0, 0.4 - d.t * 3);
      d.view.rig.warmth.value = Math.max(0, 0.8 * (1 - k));
      if (this.bath.dying(d, dt, t) || this.skate.dying(d, dt, t)) {
        // He sees to that himself.
      } else if (d.flier) {
        // Tumbling out of the sky, trailing smoke, into the sea.
        d.vy -= 16 * dt;
        q.position.y += d.vy * dt;
        q.rotation.z += dt * (d.boss ? 2 : 9);
        q.rotation.x += dt * 3;
        if (Math.random() < 0.6) this.puffs.burst(q.position, 1, { color: '#4a4a52', speed: 0.5, up: 1, size: d.boss ? 1.2 : 0.4, life: 0.9, gravity: 0, alpha: 0.5, grow: 1.5 });
        const sea = this.seaY(q.position.x, q.position.z);
        if (q.position.y < sea && !d.wet) {
          d.wet = true;
          this.splash(q.position, d.boss ? 3 : 0.7, d.boss ? 160 : 24);
          d.t = Math.max(d.t, d.life - 0.15);
        }
      } else if (d.wolf) {
        // Knocked off his feet, away from the blow; one bounce, a puff of snow, and he lies still.
        const f = tumble(d.t * (d.boss ? 0.6 : 1)), far = (d.boss ? 0.5 : 1.7) * Math.min(1, f.tip);
        q.rotation.z = f.tip * 1.5 * d.roll;
        q.position.set(d.x + d.away.x * far, d.y + f.up * (d.boss ? 0.4 : 1) - Math.max(0, k - 0.55) * 2.6, d.z + d.away.z * far);
        if (f.down && !d.landed) {
          d.landed = true;
          this.snowKick(q.position.clone(), d.boss ? 40 : 14);
          this.audio.play('land', { gain: d.boss ? 1.4 : 0.55 });
        }
      } else {
        q.rotation.z += dt * (d.boss ? 0.9 : 2.2);
        q.position.y = d.y - d.t * d.t * 1.5;
        if (this.env.deep && Math.random() < 0.5) this.fizz(q.position, 2, { spread: 0.8 });
      }
      if (d.boss && Math.random() < dt * 7) this.explode(q.position.clone().add(V((Math.random() - 0.5) * 5, 1.5, (Math.random() - 0.5) * 5)), 1.2);
      if (k < 1) return true;
      this.scene.remove(q);
      return false;
    });

    // The ice goes with whoever was inside it.
    for (const [id, m] of this.shells)
      if (!sim.enemies.some((e) => e.id === id)) {
        this.scene.remove(m);
        this.shells.delete(id);
      }
    this.env.shards.eye = cam.position;
    this.env.syncIce(sim.level, dt);
    this.env.syncSim?.(sim, dt);
    this.jets.foes(sim, dt);
    this.spikes.update(sim, dt);
    this.grenades.update(sim, dt, t, this.sparks, this.puffs);
    this.wake.update(sim.level, this.jet && p.riding && (!p.flying || p.grounded) ? p : null, dt);
    this.showPickups(sim, t);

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
    const homeNear = sim.team ? sim.phase === 'won' : p.z < this.level.home.z + 47;
    if (!sim.team) for (const cub of this.cubs) cub.group.visible = homeNear;
    if (homeNear)
      this.cubs.forEach((cub, i) => {
        const q = cub.group.position;
        const deep = this.env.deep;
        const m = this.meet?.cubs[i], far = Math.hypot(p.x - q.x, p.z - q.z);
        if (m) q.set(m.x, 0, m.z);
        const hold = m?.hold ?? 0, size = cub.group.scale.x;
        const eager = m ? (1 - hold) * (m.speed ? 0 : 1) : THREE.MathUtils.smoothstep(22 - far, 0, 10);
        const hop = Math.max(0, Math.sin(t * 7.5 + i * 1.3)) * 0.22 * eager;
        const floor = deep ? DIVE.cruise + 0.6 + Math.sin(t * 0.9 + i * 2) * 0.35 * (1 - hold) : surfaceAt(this.world, q.x, q.z).height;
        q.y = floor + (deep ? 0 : hop + (m?.hop ?? 0));
        // Once they have hold of him they go where he goes.
        if (hold) q.y += (bear.group.position.y + (deep ? 0.5 * (1 - this.meet.lift) : 0.02) + m.up - q.y) * hold;
        cub.group.rotation.y = m?.yaw ?? Math.atan2(p.x - q.x, p.z - q.z);
        // On all fours, flat out. Speeds are in their own, smaller, strides.
        // Going round with him as he turns, they walk.
        const moved = m && cub.group.userData.was && !m.up ? Math.hypot(q.x - cub.group.userData.was.x, q.z - cub.group.userData.was.z) / Math.max(dt, 1e-3) : 0;
        cub.group.userData.was = m && { x: q.x, z: q.z };
        const pace = m ? (Math.max(m.speed, hold > 0.99 ? moved : 0) / size) * 0.62 : 0;
        cub.update(dt, { vx: 0, vz: deep ? Math.max(1.5 * (1 - hold), pace) : pace, time: t + i * 1.7, swim: deep, dash: pace > 4 && !m.leaping, air: !deep && (m?.leaping || hop > 0.05 || m?.up > 0.3), hug: hold ? { hold, turn: CUBS[i].perch[0] < 0 ? -1 : 1 } : null });
        cub.group.updateWorldMatrix(true, true);
        this.steam(cub, dt, { size: size * 0.9, wet: deep, faint: true });
        if (m?.speed && !m.leaping && Math.random() < dt * 14) deep ? this.fizz(q.clone(), 3) : this.snowKick(q.clone(), 3);
      });

    if (sim.team) this.crew.calls(this.calls.update(rawDt, sim.phase), sim);
    else for (const call of this.calls.update(rawDt, sim.phase)) this.audio.play('papa', { ...call, ...heard(p, this.level.home, this.level.start) });

    this.ava?.update(sim, this, dt, t);
    // Camera.
    const goal = this.cameraGoal(sim, aim);
    // Down through the water he is followed, but not through the ice: a camera inside a floe sees nothing.
    const iced = this.wasUnder !== undefined && this.wasUnder !== !!p.under && !this.env.deep && (p.below || this.wasBelow || surfaceAt(sim.level, this.camPos.x, this.camPos.z).kind === 'floe');
    this.wasUnder = !!p.under;
    this.wasBelow = p.under && p.below;
    if (goal.snap || iced) {
      this.camPos.copy(goal.pos);
      this.camLook.copy(goal.look);
    }
    const follow = sim.phase === 'won' ? 2 : p.jets ? (p.focus ? 5.5 : 8) : sim.enemies.some((e) => e.def.boss) && !p.riding ? 3.2 : p.riding ? 9 : 7;
    this.camPos.x = damp(this.camPos.x, goal.pos.x, follow, rawDt);
    this.camPos.y = damp(this.camPos.y, goal.pos.y, follow * 0.6, rawDt);
    this.camPos.z = damp(this.camPos.z, goal.pos.z, follow, rawDt);
    this.camLook.x = damp(this.camLook.x, goal.look.x, follow, rawDt);
    this.camLook.y = damp(this.camLook.y, goal.look.y, follow * 0.6, rawDt);
    this.camLook.z = damp(this.camLook.z, goal.look.z, follow, rawDt);
    this.shake = Math.max(0, this.shake - rawDt * 2.2);
    const k = this.shake ** 2 * 0.22;
    // Held in a hand, not bolted down: it floats a little, dips when he lands, and leans with him.
    const float = p.riding ? 0.4 : 1, dip = THREE.MathUtils.clamp((sim.team ? this.cubs[sim.cub] : bear).sink2.x, -0.4, 0.2);
    cam.position.copy(this.camPos).add(V(Math.sin(t * 61) * k + Math.sin(t * 0.53) * 0.05 * float, Math.sin(t * 73 + 1) * k + Math.sin(t * 0.71 + 1) * 0.035 * float + dip * 0.32, 0));
    cam.lookAt(this.camLook);
    this.camRoll = damp(this.camRoll ?? 0, p.edge && this.level.kind === 'slope' ? -p.edge * (0.05 + 0.035 * (p.load ?? 0)) : THREE.MathUtils.clamp(-p.vx * (p.riding ? 0.0035 : 0.0022), -0.045, 0.045), 4, rawDt);
    cam.rotateZ(this.camRoll + Math.sin(t * 57 + 2) * k * 0.05);
    cam.updateMatrixWorld();
    this.shudder(sim.team ? this.cubs[sim.cub] : bear, cam);
    this.submerge(sim);
    this.finish(dt, rawDt, V(p.x, Math.max(0, p.y), p.z - 4));
  }

  /** Him: how he stands, and everything that comes out of his weapons. */
  playBear(sim, dt, rawDt, t) {
    const p = sim.player, bear = this.bear, cam = this.stage.camera;
    // Bear.
    const g = bear.group;
    const down = sim.phase === 'dead' ? (this.fall = Math.min(1, (this.fall ?? 0) + dt * 1.6)) : (this.fall = 0);
    const jets = this.jets.pose(sim, dt) ?? this.bath.pose(sim, dt) ?? this.skate.pose(sim, dt);
    const ride = p.riding && !jets && sim.phase === 'playing' ? (this.level.moon ? this.lunar.pose(sim, dt) : this.poseRide(sim, dt)) : null;
    if (!ride && !(jets?.weight >= 1)) {
      const at = jets && g.position.clone(), way = jets && g.quaternion.clone();
      g.position.set(p.x, p.y + (this.env.deep ? 0 : bear.sink * (1 - this.under)), p.z);
      // Under water his whole body points where he's going, up or down.
      this.nose = damp(this.nose ?? 0, p.diving || p.under ? THREE.MathUtils.clamp(-p.vy * 0.075, -0.5, 0.5) : 0, 6, dt);
      // A spinning slash turns his whole body right round; a somersault turns him head over heels,
      // about his middle rather than his feet.
      const move = swordMove(p).name, flip = swordFlip(move, p.swing ?? 0);
      g.rotation.set(-down * 1.35 + this.nose + flip, p.yaw + swordSpin(move, p.swing ?? 0, p.swingDir ?? 1), 0, 'YXZ');
      if (flip) {
        const mid = 1.3;
        g.position.y += mid - mid * Math.cos(flip);
        g.position.x -= Math.sin(p.yaw) * mid * Math.sin(flip);
        g.position.z -= Math.cos(p.yaw) * mid * Math.sin(flip);
      }
      // Getting up off his knee after a landing: part of the way between the two.
      if (jets) {
        g.position.lerp(at, jets.weight);
        g.quaternion.slerp(way, jets.weight);
      }
      if (!this.board.userData.waiting) this.board.visible = !!this.dropBoard;
    }
    bear.tow(!!sim.sub && sim.level.kind === 'deep');
    // In the suit every weapon fires from his arms, so that they're free to steer.
    bear.wield(jets && sim.weapon !== 'missile' ? 'laser' : sim.weapon);
    if (sim.phase === 'won') bear.armed = false;
    // The helmet and scarf go on with the plane and stay on, hug included.
    const flown = !!this.flier && !sim.pickups.some((o) => o.board);
    if (flown !== this.helmet.visible) this.aviator(flown);
    if (flown) this.scarf.update(rawDt, t, p.flying && !p.grounded ? Math.min(1, Math.hypot(p.vx, p.vz) / 20) : p.flying ? 0.45 : 0.08);
    bear.ammo = p.ammo;
    bear.bandolier(sim.weapons.includes('grenade') && !this.env.deep && sim.phase !== 'won');
    bear.belt.visible = sim.belt;
    if (sim.belt) bear.belt.userData.show(1 - p.beltCd / BELT.cooldown, bear.pressed);
    const heat = sim.infrared && sim.phase !== 'won'; // he wants to see them properly
    bear.wear(sim.shades, heat, rawDt);
    this.look(heat, rawDt);
    // Real polar bears hardly show in infrared: their fur keeps the heat in.
    bear.rig.warmth.value = 0.2;
    if (sim.phase === 'won') {
      this.reunite(sim, dt);
      g.rotation.y = this.wonYaw;
      // He may have got here in mid-jump.
      const floor = this.env.deep ? DIVE.cruise : surfaceAt(this.world, p.x, p.z).height;
      this.landY = damp(this.landY ?? p.y, floor, 7, dt);
      g.position.y = this.landY + (this.env.deep ? Math.sin(t * 0.9) * 0.12 : bear.sink);
    } else this.wonYaw = this.landY = this.meet = undefined;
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
      ride, jets,
      vx: alive && !ride ? p.vx * c - p.vz * s : 0, vz: alive && !ride ? p.vx * s + p.vz * c : 0,
      time: t, fire: (p.firing && sim.weapon !== 'guns') || (sim.weapon === 'grenade' && p.loadT > 0), load: 1 - p.loadT / GRENADE.reload, swing: p.swing, swingDir: p.swingDir, move: swordMove(p).name, air: !p.grounded && !p.swimming, swim: p.swimming, dash: p.dashT > 0, aimPitch: this.pitch,
      free: sim.phase === 'won', alert: sim.active || sim.enemies.length > 0, happy: sim.phase === 'won' || (p.z < this.level.home.z + 30 && !sim.enemies.length),
      hug: this.meet && { open: this.meet.open, wrap: this.meet.wrap, sit: this.env.deep ? 0 : this.meet.sit, lift: this.meet.lift },
    });
    this.slash.update(bear.clawTime);
    g.updateWorldMatrix(true, true);
    this.jets.burn(sim, dt, rawDt);
    this.skate.after(sim, dt);
    this.steam(bear, dt);
    this.pressPrints(sim, p, dt);
    const blink = p.invuln > 0 && this.hurt > 0.05 ? 0.35 + 0.35 * Math.sin(t * 40) : 0;
    bear.uniforms.uFlash.value = blink * this.hurt;
    const speed = Math.hypot(p.vx, p.vz);
    if (ride && !this.level.moon) this.carve(p, speed);
    if (p.swimming) this.swimSpray(sim, p, speed);

    // Cyan beam.
    const from = bear.muzzle('R', V());
    for (const r of this.tracers) {
      r.t += dt;
      const k = r.t / 0.12;
      if (k >= 1) r.hide();
      else r.set(_p.lerpVectors(r.a, r.b, Math.max(0, k * 1.4 - 0.4)), _q.lerpVectors(r.a, r.b, Math.min(1, k * 1.4 + 0.05)), cam, 0.8);
    }
    for (const r of this.rounds) {
      r.t += dt;
      const k = r.t / (r.fat ? 0.16 : 0.085);
      r.width = r.fat ? 2.6 : 0.95;
      if (k >= 1) r.hide();
      else r.set(_p.lerpVectors(r.a, r.b, Math.max(0, k * 1.3 - 0.45)), _q.lerpVectors(r.a, r.b, Math.min(1, k * 1.3 + 0.1)), cam, r.fat ? 1.7 : 1.25);
    }
    if (sim.weapon === 'freeze' && p.firing && p.beamEnd) {
      const to = V(p.beamEnd.x, p.beamEnd.y, p.beamEnd.z);
      this.beamF.set(from, to, cam, 0.85);
      const len = to.distanceTo(from), dir = to.clone().sub(from).normalize();
      for (let i = 0; i < 2; i++) this.puffs.burst(from.clone().addScaledVector(dir, Math.random() * len), 1, { color: '#dff8ff', speed: 0.7, up: 0.2, size: 0.45, life: 0.5, gravity: 1, alpha: 0.35, grow: 1.4, spread: 0.2 });
      this.sparks.burst(to, 2, { color: FROSTY, power: 3, speed: 4, up: 2, size: 0.08, life: 0.5, spread: 0.5 });
    } else this.beamF.hide();
    const on = p.firing && p.beamEnd && sim.weapon === 'laser';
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
    this.boomLight(dt);
    const pulse = sim.pulse;
    this.wave.update(_p.set(p.x, Math.max(p.y, 0) + 0.05, p.z), pulse?.r ?? 0, BELT.radius);
    this.stars.update(sim.enemies.filter((e) => (e.shock > 0 || (['mammoth', 'lobster', 'dragon', 'duck', 'goalie', 'grinder', 'checker'].includes(e.type) && e.state === 'tired')) && !(e.frozen > 0)), t);
    this.lightning(sim, dt, t, cam);
    this.flight.update(sim.missiles, dt, t, cam, this.sparks, this.puffs);
    this.lightR.position.copy(from);
    const sword = sim.weapon === 'sword' && !p.riding;
    this.lightR.color.set(sword ? SWORD_COLOR : sim.weapon === 'mega' ? ORANGE : sim.weapon === 'icicle' ? FROSTY : CYAN);
    // The blade lights him up all the time, more so in a swing.
    this.lightR.intensity = damp(this.lightR.intensity, sword ? 2.2 + (p.swing > 0 ? 2.5 : 0) + Math.sin(t * 31) * 0.2 : p.firing && sim.weapon !== 'guns' ? (sim.weapon === 'mega' ? 7 + Math.random() * 14 : 6) : 0, 25, rawDt);

    // Magenta blast.
    this.blastT = Math.max(0, this.blastT - dt / 0.38);
    const fl = bear.muzzle('L', V());
    this.beamL.set(fl, this.blastEnd, cam, this.blastT ** 1.4 * 1.5);
    this.lightL.position.copy(fl);
    this.lightL.intensity = this.blastT * 26;
    if (this.blastT > 0.85) this.sparks.burst(fl, 8, { color: MAGENTA, power: 4, speed: 6, size: 0.08, life: 0.4 });
  }
  /** Lights up explosions. */
  boomLight(dt) {
    // One light does for laser hits and explosions, so no new light means no recompiled materials.
    this.boomT = Math.max(0, (this.boomT ?? 0) - dt * 5);
    if (this.boomT > 0) {
      this.lightE.position.copy(this.boomAt);
      this.lightE.color.set(this.boomColor);
      this.lightE.intensity = this.boomPower * this.boomT ** 2;
    } else this.lightE.color.set(CYAN);
  }

  /** Where they meet, and which way he faces: at home with the cubs, or where he was locked up. */
  meetAt(sim) {
    if (!sim.team) return { ...sim.player, facing: facing(sim.player, this.level.home) };
    return { ...this.crew.papa(sim), yaw: this.wonYaw ?? 0, facing: 0 };
  }
  /** Work out where everyone is in the reunion, and turn him towards the cubs the short way round. */
  reunite(sim, dt) {
    const p = this.meetAt(sim), to = p.facing;
    if (!this.meet) {
      this.meetT = 0;
      this.meetFrom = this.cubs.map((q) => ({ x: q.group.position.x, z: q.group.position.z }));
      if (sim.team)
        // However far they had strayed, they come running from just out of the picture.
        for (const q of this.meetFrom) {
          const d = Math.hypot(q.x - p.x, q.z - p.z) || 1, far = Math.min(6.5, Math.max(d, 3.2));
          Object.assign(q, { x: p.x + ((q.x - p.x) / d) * far, z: p.z + ((q.z - p.z) / d) * far });
        }
      this.wonYaw = to + Math.atan2(Math.sin(p.yaw - to), Math.cos(p.yaw - to));
    }
    const was = this.meet;
    this.meetT += dt;
    this.meet = reunion(this.meetT, p, to, this.meetFrom);
    this.wonYaw = this.meet.lift ? this.meet.yaw : damp(this.wonYaw, to, 6, dt);
    this.meet.cubs.forEach((q, i) => {
      if (!was || was.cubs[i].hold > 0 || !q.hold) return;
      const at = V(q.x, this.cubs[i].group.position.y + 0.3, q.z);
      if (this.env.deep) this.fizz(at, 18);
      else this.snowKick(at, 16);
      this.shake = Math.max(this.shake, 0.25);
      if (i === 2) this.audio.play('hug');
    });
  }

  /**
   * The launch, felt: heat that makes the picture shimmer and burn orange, the ground shaking as the engines spool up,
   * then the g-force of the climb: the lens kicks wide, he's squashed into his seat and the air streaks past.
   */
  launchFeel(sim, p, rocket, dt) {
    const T = takeoffTime(this.world), tk = p.takeoff, after = tk - LAUNCH.lift;
    const on = tk < T && !p.landing;
    const spool = on ? THREE.MathUtils.smoothstep(tk, LAUNCH.lift - 1.1, LAUNCH.lift) : 0;
    const g = on && after > 0 ? THREE.MathUtils.smoothstep(after, 0, 0.35) * (1 - THREE.MathUtils.smoothstep(after, 3.2, 5.2)) : 0;
    const heat = on ? Math.max(spool * 0.75, after > 0 ? 1 - THREE.MathUtils.smoothstep(after, 1.2, 4.5) : 0) : 0;
    this.heat = damp(this.heat ?? 0, heat, 6, dt);
    this.stage.grade.uniforms.uHeat.value = this.heat * 0.85;
    this.gKick = damp(this.gKick ?? 0, g, 10, dt);
    this.shake = Math.max(this.shake, spool * spool * 0.7, g * 0.85);
    this.bear.group.scale.set(1 + this.gKick * 0.07, 1 - this.gKick * 0.12, 1 + this.gKick * 0.07);
    if (g > 0.05) {
      // The air rushing past: streaks from up ahead of the nose sweeping back down past him.
      const back = V(0, 0, -1).applyQuaternion(rocket.quaternion).multiplyScalar(60 * g);
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 4;
        this.sparks.burst(rocket.localToWorld(V(Math.cos(a) * r, 0.6 + Math.sin(a) * r, 8 + Math.random() * 10)), 1, { color: '#fff6e8', power: 2.5, speed: 0, size: 0.05, life: 0.25, gravity: 0, dir: back });
      }
    }
  }
  /** How upright the rocket is: straight up on the pad, level by the end of the climb. */
  standing(p) {
    const T = takeoffTime(this.world);
    if (p.landing || !(p.takeoff < T)) return 0;
    return 1 - THREE.MathUtils.smootherstep(launchRise(p.takeoff / T), 0.55, 1);
  }
  /** Through the Martian air: the nose glows white-hot and sparks stream off it. */
  reentry(rocket, k) {
    const h = rocket.userData.heat, [shell, sheath] = h.children;
    h.visible = k > 0.01;
    if (!h.visible) return;
    const flick = 0.8 + Math.random() * 0.4;
    shell.material.opacity = k * 0.55 * flick;
    sheath.material.opacity = k * 0.22 * flick;
    shell.material.color.set('#ff8a3a').lerp(_c.set('#fff0d0'), Math.random() * 0.4);
    this.shake = Math.max(this.shake, k * 0.22);
    const nose = rocket.localToWorld(V(0, 0.6, 4.6)), back = V(0, 0, -1).applyQuaternion(rocket.quaternion).multiplyScalar(22);
    this.sparks.burst(nose, Math.round(k * 6), { color: Math.random() < 0.5 ? '#ffcf6a' : '#ff5a1a', power: 5, speed: 4, size: 0.12, life: 0.5, gravity: 0, spread: 1.2, dir: back });
  }
  /** Smoke and fire out of the back of the rocket, billowing off the pad at lift-off. */
  exhaust(p, rocket, power, up) {
    const tail = rocket.localToWorld(V(0, 0.6, -6));
    const back = V(0, 0, -1).applyQuaternion(rocket.quaternion);
    if (Math.random() < 0.9) this.sparks.burst(tail, 1 + Math.round(power * 3), { color: Math.random() < 0.5 ? '#ffb04a' : '#ff6a2a', power: 4, speed: 3, size: 0.14, life: 0.25, gravity: 0, spread: 0.3, dir: back.clone().multiplyScalar(12) });
    const ground = Math.max(0.3, landHeight(this.world, p.x, p.z));
    const low = tail.y - ground;
    if ((p.takeoff < takeoffTime(this.world) || (p.catching?.burn ?? 0) > 0.5) && low < 14) {
      // Fire blasting out sideways from under the pad, then clouds of steam rolling after it.
      const near = 1 - low / 14;
      for (let i = 0; i < Math.round(near * 5 * power); i++) {
        const a = Math.random() * Math.PI * 2;
        this.puffs.burst(V(p.x + Math.cos(a) * 1.5, ground + 0.5, p.z + Math.sin(a) * 1.5), 1, { color: Math.random() < 0.5 ? '#ffb84a' : '#ff6a1a', speed: 2, up: 0.8, size: 1.1, life: 0.7, gravity: -0.6, drag: 0.8, alpha: 0.85, grow: 2.4, dir: V(Math.cos(a) * 16, 0.6, Math.sin(a) * 16) });
      }
      if (Math.random() < near) this.sparks.burst(V(p.x, ground + 0.6, p.z), 6, { color: '#ffd27a', power: 5, speed: 12, up: 3, size: 0.1, life: 0.5, gravity: 6, spread: 1.5 });
      const n = Math.round(near * 6 * power);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        this.puffs.burst(V(p.x + Math.cos(a) * 2, ground + 0.6, p.z + Math.sin(a) * 2), 1, { color: '#f4f1ec', speed: 3, up: 1.5, size: 1.4, life: 2.2, gravity: -0.4, drag: 0.6, alpha: 0.55, grow: 2.2, dir: V(Math.cos(a) * 9, 0.5, Math.sin(a) * 9) });
      }
      this.shake = Math.max(this.shake, 0.25 * (1 - low / 14) * power);
    } else if (Math.random() < 0.5) this.puffs.burst(tail, 1, { color: '#cfd3da', speed: 0.6, size: 0.6, life: 0.7, gravity: 0, alpha: 0.3, grow: 1.6 });
  }
  /** Helmet and scarf on, or off. */
  aviator(on) {
    this.helmet.visible = this.scarf.group.visible = on;
    this.bear.helmeted = on;
  }
  /** In the cockpit: the plane pitches, banks, loops and rolls with him in it. */
  poseFlight(sim, dt) {
    const p = sim.player, plane = this.plane;
    this.dropBoard = null;
    const roll = p.roll ? p.rollDir * Math.PI * 2 * THREE.MathUtils.smootherstep(p.roll, 0, 1) : 0;
    const bank = THREE.MathUtils.clamp(p.lean, -1, 1) * (p.grounded ? 0.08 : 0.75);
    // The rocket stands on its tail on the pad and tips over into level flight as it climbs.
    const up = this.space ? (p.catching ? p.catching.upright : this.standing(p)) : 0;
    this.pitchV = damp(this.pitchV ?? 0, -(p.pitch ?? 0) * 0.9 * (this.space && p.takeoff < takeoffTime(this.world) ? 0.15 : 1), 8, dt);
    const base = _qa.setFromEuler(_e.set(this.pitchV + (p.flip ?? 0) - up * Math.PI / 2, p.heading, -bank + roll, 'YXZ')).clone();
    // Turn about the middle of the plane, not about its floats.
    const mid = V(p.x, p.y + PLANE_LIFT + 0.6 + Math.sin(up * Math.PI / 2) * (ROCKET_TAIL - 1.2), p.z);
    const foot = _q.set(0, -0.6, 0).applyQuaternion(base).add(mid);
    if (p.grounded) foot.y += Math.sin(shared.uTime.value * 2.3) * 0.05;
    plane.visible = true;
    plane.userData.waiting = false;
    plane.position.copy(foot);
    plane.quaternion.copy(base);
    const T = takeoffTime(this.world);
    const power = p.catching ? 0.15 + p.catching.burn * 1.35 : this.space && p.takeoff < T ? (p.takeoff < LAUNCH.lift ? 0.1 + (p.takeoff / LAUNCH.lift) * 0.4 : 1.2) : p.takeoff < T ? 0.25 + (p.takeoff / T) * 0.65 : p.landing && p.grounded ? 0.3 : p.boost > 0 ? 1 : 0.85;
    spinProp(plane, this.space && p.boost > 0 ? 1.4 : power, dt);
    this.aimTurret(sim, plane, dt);
    if (this.space) {
      this.launchFeel(sim, p, plane, dt);
      this.exhaust(p, plane, power, up);
      this.reentry(plane, this.env.trip.entry);
    }
    else this.flyWater(p, plane);
    const ya = Math.atan2(Math.sin(p.yaw - p.heading), Math.cos(p.yaw - p.heading));
    // On the turret he leans into it a little; it does the turning.
    const turn = sim.weapon === 'guns' ? THREE.MathUtils.clamp(ya, -TURRET_ARC, TURRET_ARC) * 0.3 : THREE.MathUtils.clamp(ya, -1.3, 1.3);
    this.stance = damp(this.stance ?? 0, (p.firing && sim.weapon !== 'guns') || Math.abs(ya) > 0.05 ? turn : 0, 12, dt);
    const g = this.bear.group;
    g.position.copy(foot);
    g.quaternion.copy(base).multiply(_qb.setFromAxisAngle(_p.set(0, 1, 0), this.stance));
    return { jet: plane.userData.grips, along: -this.stance, lean: p.lean * 0.5, grab: false };
  }
  /** Stand him on the board: tip with the slope, lean into turns, and spin or flip about his middle. */
  poseRide(sim, dt) {
    const p = sim.player;
    if (p.flying) return this.poseFlight(sim, dt);
    this.dropBoard = null;
    const n = _p.set(p.grounded ? -(p.tiltX ?? 0) : 0, 1, p.grounded ? -(p.tiltZ ?? 0) : 0.12).normalize();
    this.up = (this.up ?? V(0, 1, 0)).lerp(n, 1 - Math.exp(-(p.grounded ? 16 : 3) * dt)).normalize();
    const tip = _qa.setFromUnitVectors(_q.set(0, 1, 0), this.up);
    // On snow he lies right over into the turn, with the board's edge cutting in under him.
    const snow = !this.jet && !this.level.surf, slip = snow ? this.slip(p) : 0, face = p.heading + slip;
    const over = snow ? 0.62 + (p.load ?? 0) * 0.16 : 0.42;
    // Braking, he sits back up the hill, away from where he's going.
    const trick = _qb.setFromEuler(_e.set(p.flip, p.spin, -p.lean * over * (p.grounded ? 1 - Math.abs(p.skid ?? 0) * 0.7 : 0.4) + (snow ? Math.sign(slip) * -(p.skid ?? 0) * 0.42 : 0), 'YXZ'));
    const heading = _qc.setFromAxisAngle(_q.set(0, 1, 0), face);
    // Board first, then him on top of it, both turning about a point at his waist.
    const base = tip.clone().multiply(heading).multiply(trick);
    const c = V(p.x, p.y, p.z).addScaledVector(this.up, 1.15);
    const foot = _q.set(0, -1.15 + 0.1, 0).applyQuaternion(base).add(c);
    // In the air he turns about his middle; on snow it's the board that stays put, and he leans out from it.
    this.planted = damp(this.planted ?? 0, snow && p.grounded ? 1 : 0, 12, dt);
    foot.lerp(V(p.x, p.y, p.z).addScaledVector(this.up, 0.1), this.planted);
    this.board.visible = true;
    this.board.userData.waiting = false;
    if (this.jet) foot.addScaledVector(this.up, 0.16);
    this.board.position.copy(foot);
    this.board.quaternion.copy(base);
    const off = Math.atan2(Math.sin(p.yaw - p.heading), Math.cos(p.yaw - p.heading));
    const want = p.firing || Math.abs(off) > 0.05 ? Math.atan2(Math.sin(p.yaw - face), Math.cos(p.yaw - face)) : this.jet ? 0 : 0.62;
    this.stance = damp(this.stance ?? 0.62, want, 12, dt);
    const g = this.bear.group;
    g.position.copy(foot);
    g.quaternion.copy(base).multiply(_qa.setFromAxisAngle(_q.set(0, 1, 0), this.stance));
    if (this.jet) this.board.userData.uniforms.uCore.value = p.boost > 0 ? 9 : 2.4 + 1.2 * Math.random();
    return { jet: this.jet ? this.jetski.userData.grips : null, along: -this.stance, lean: p.lean, grab: p.grab > 0, low: snow && p.grounded ? Math.max(p.load ?? 0, p.tuck ?? 0, (p.skid ?? 0) * 0.6) : 0, drag: snow && p.grounded && p.load > 0.3 ? -Math.sign(p.edge) * Math.min(1, p.load * 1.4) : 0 };
  }
  /** How far round the board is from the way he's going: a touch into a carve, nearly square to it when he brakes. */
  slip(p) {
    return -(p.edge ?? 0) * 0.16 * (1 - (p.skid ?? 0)) - (p.skidSide ?? 1) * (p.skid ?? 0) * 1.2;
  }
  /** Swing the turret round to where he aims, tip the gun on to what it's shooting at, and put his paws on its grips. */
  aimTurret(sim, plane, dt) {
    const p = sim.player, u = plane.userData, t = u.turret.userData;
    const want = sim.weapon === 'guns' ? THREE.MathUtils.clamp(Math.atan2(Math.sin(p.yaw - p.heading), Math.cos(p.yaw - p.heading)), -TURRET_ARC, TURRET_ARC) : 0;
    t.yaw.rotation.y = damp(t.yaw.rotation.y, want, 10, dt);
    plane.updateMatrixWorld(true);
    let tip = 0.05;
    if (p.firing && p.beamEnd && sim.weapon === 'guns') {
      const at = t.yaw.worldToLocal(V(p.beamEnd.x, p.beamEnd.y, p.beamEnd.z)).sub(t.gun.position);
      tip = THREE.MathUtils.clamp(-Math.atan2(at.y, Math.hypot(at.x, at.z)), -0.9, 0.45);
    }
    t.kick = Math.max(0, (t.kick ?? 0) - dt * 14);
    t.gun.rotation.x = damp(t.gun.rotation.x, tip, 10, dt) - t.kick * 0.03;
    t.gun.position.z = -t.kick * 0.04;
    t.flash.visible = t.flashT > 0;
    if (t.flashT > 0) {
      t.flashT -= dt;
      t.flash.rotation.z = Math.random() * 6.3;
      t.flash.scale.setScalar(0.8 + Math.random() * 0.6);
    }
    t.gun.updateMatrixWorld(true);
    for (const side of ['L', 'R']) plane.worldToLocal(t.gun.localToWorld(u.grips[side].copy(t.grips[side])));
  }
  /** On the floats: sheets of water off both of them and a tail behind. Low over the sea: the prop whips up a mist. */
  flyWater(p, plane) {
    const h = p.y - this.seaY(p.x, p.z);
    const speed = Math.hypot(p.vx, p.vz);
    if (p.wet || (p.grounded && speed > 4)) {
      for (const s of [-1, 1]) {
        const bow = plane.localToWorld(V(s * 1.55, -1, 1.6)), tail = plane.localToWorld(V(s * 1.55, -1, -1.4));
        const out = V(s, 0, 0).applyQuaternion(plane.quaternion).setY(0).multiplyScalar(2);
        const wet = p.wet ? 1 : 0.5;
        this.puffs.burst(bow, Math.round(6 * wet), { color: '#fff4ec', speed: 4, up: 4 + speed * 0.25, size: 0.3, life: 0.9, gravity: 10, spread: 0.4, dir: out.multiplyScalar(1.6).add(V(0, 0.5, 0)) });
        this.puffs.burst(tail, Math.round(5 * wet), { color: '#ffffff', speed: 1.5, up: 5 + speed * 0.2, size: 0.32, life: 1, gravity: 9, spread: 0.4 });
        if (p.wet) this.puffs.burst(tail, 2, { color: '#d6eef7', speed: 1, up: 2, size: 1.1, life: 1.2, gravity: 2, spread: 0.8, alpha: 0.35, grow: 1.5 });
      }
    } else if (h < 3.2 && Math.random() < 0.8) {
      // The prop wash ruffles the water under her.
      const k = 1 - h / 3.2;
      this.puffs.burst(V(p.x + (Math.random() - 0.5) * 2, this.seaY(p.x, p.z) + 0.1, p.z), 1 + Math.round(k * 3), { color: '#e8f6fb', speed: 2 + k * 3, up: 0.8 + k * 1.5, size: 0.35, life: 0.6, gravity: 3, spread: 1, alpha: 0.4, grow: 1.5 });
    }
  }
  /** Snow thrown up by the edge: a plume in hard turns, a trickle in a straight line. */
  carve(p, speed) {
    if (this.jet || this.level.surf) return this.spray(p, speed);
    if (!p.grounded) return;
    const k = Math.min(1, Math.abs(p.lean)), go = Math.min(1, speed / 22), fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const at = V(p.x - fx * 0.9, p.y + 0.1, p.z - fz * 0.9);
    if (go < 0.12) return;
    const skid = p.skid ?? 0;
    if (skid > 0.15) {
      // The board shoved sideways: it ploughs up a great wall of snow in front of it.
      const h = p.heading + this.slip(p), bx = Math.sin(h), bz = Math.cos(h), push = V(fx, 0.75, fz);
      for (let i = 0; i < 5; i++) {
        const along = Math.random() * 2.2 - 1.1;
        this.puffs.burst(V(p.x + bx * along + fx * 0.3, p.y + 0.08, p.z + bz * along + fz * 0.3), 1 + Math.round(skid * go * 3), { wet: true, color: '#f6fafe', dir: push, cone: 0.4, speed: 2.5 + go * 6, up: 1.2 + go * 2.4, size: 0.24 + go * 0.12, life: 0.9, gravity: 8, drag: 0.8, alpha: 0.92, spread: 0.14 });
      }
      this.puffs.burst(V(p.x + fx * 0.6, p.y + 0.3, p.z + fz * 0.6), 1, { wisp: true, color: '#eef5fb', dir: push, cone: 0.5, speed: 3 + go * 5, up: 0.8, size: 0.7, life: 1, gravity: 0.8, drag: 1.2, alpha: 0.22 * skid, grow: 2, spread: 0.6 });
    }
    // In a turn his edge throws up a wall of it: a fan of loose snow off the outside of the board, peeling back as he goes.
    const out = -Math.sign(p.lean), throws = V(fz * out * (0.7 + k), 0.55 + k * 0.7, -fx * out * (0.7 + k)).addScaledVector(V(fx, 0, fz), 0.35);
    if (k > 0.12) {
      for (let i = 0; i < 3; i++) {
        const along = Math.random() * 1.9 - 1, side = out * 0.3;
        this.puffs.burst(V(p.x + fx * along + fz * side, p.y + 0.08, p.z + fz * along - fx * side), 1 + Math.round(k * go * 3), { wet: true, color: '#f6fafe', dir: throws, cone: 0.35, speed: 1.6 + k * go * 4.2, up: 0.8 + k * 1.6, size: 0.2 + k * 0.17, life: 0.85, gravity: 7.5, drag: 0.9, alpha: 0.9, spread: 0.12 });
      }
      this.puffs.burst(at, 1 + Math.round(k * go * 1.6), { wisp: true, color: '#eef5fb', dir: throws, cone: 0.4, speed: 1.2 + k * go * 2.4, up: 0.8, size: 0.5 + k * 0.4, life: 1.1, gravity: 0.8, drag: 1.7, alpha: 0.24, grow: 2, spread: 0.3 });
    }
    // Straight on it boils up round his knees and hangs in the air behind him.
    for (const s of [-1, 1]) if (Math.random() < 0.35 + go * 0.5) this.puffs.burst(V(p.x + fx * 0.7 + fz * s * 0.35, p.y + 0.06, p.z + fz * 0.7 - fx * s * 0.35), 1, { wet: true, color: '#f6fafe', dir: V(fz * s, 0.5, -fx * s), cone: 0.4, speed: 0.8 + go * 1.5, up: 0.7 + go, size: 0.15 + go * 0.08, life: 0.6, gravity: 6, alpha: 0.85, spread: 0.1 });
    if (Math.random() < 0.45 + go * 0.4) this.puffs.burst(at, 1, { wisp: true, color: '#eaf2fa', dir: V(-fx * 0.3, 0.25, -fz * 0.3), cone: 0.5, speed: 1.2, up: 0.5 + go * 0.8, size: 0.7 + go * 0.5, life: 1.9, gravity: 0.12, drag: 1.2, alpha: 0.34, grow: 2.6, spread: 0.35 });
    if (p.boost > 0) this.sparks.burst(at, 3, { color: '#5fe0ff', power: 4, speed: 2.5, up: 1.5, size: 0.09, life: 0.45, spread: 0.3 });
  }
  /** He comes down off a jump into deep snow, and disappears into it. */
  faceShot(at, p) {
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, dir = V(Math.cos(a) * 0.8 + fx * 0.9, 0.9, Math.sin(a) * 0.8 + fz * 0.9);
      this.puffs.burst(V(at.x + Math.cos(a) * 0.6, at.y + 0.1, at.z + Math.sin(a) * 0.6), 1, { wet: true, color: '#f8fbff', dir, cone: 0.4, speed: 4, up: 3, size: 0.32, life: 1.1, gravity: 8, drag: 0.8, alpha: 0.95 });
      if (i % 2) this.puffs.burst(V(at.x, at.y + 0.3, at.z), 1, { wisp: true, color: '#eef5fb', dir, cone: 0.5, speed: 3, up: 1.2, size: 1.1, life: 1.9, gravity: 0.6, drag: 1.6, alpha: 0.6, grow: 2.2, spread: 0.6 });
    }
  }
  /** Sheets of water off the bow, a rooster tail behind, and fire from the jets on a boost. */
  spray(p, speed) {
    const sx = Math.sin(p.heading), cz = Math.cos(p.heading), k = Math.min(1, speed / 20);
    if (p.boost > 0 && this.jet) this.sparks.burst(V(p.x - sx * 2, p.y + 0.15, p.z - cz * 2), 4, { color: ORANGE, power: 5, speed: 3, up: 1, size: 0.16, life: 0.3, dir: V(-sx * 2, 0, -cz * 2) });
    if (!p.grounded || speed < 3) return;
    for (const s of [-1, 1]) {
      const hard = Math.max(0, p.lean * s * -1);
      if (Math.random() < 0.5 * k + hard) this.puffs.burst(V(p.x + cz * s * 0.75 + sx * 0.5, p.y + 0.05, p.z - sx * s * 0.75 + cz * 0.5), 2 + Math.round(hard * 6), { color: this.level.surf ? '#eefafc' : '#fff4ec', wet: !!this.level.surf, speed: 1.5 + hard * 3, up: 1.6 + k * 1.6 + hard * 4, size: 0.15 + hard * 0.08, life: 0.6, gravity: 10, spread: 0.3, dir: V(cz * s * 1.4, 0.2, -sx * s * 1.4) });
    }
    if (Math.random() < k) this.puffs.burst(V(p.x - sx * 1.9, p.y, p.z - cz * 1.9), 3, { color: '#ffffff', wet: !!this.level.surf, speed: 1, up: 2.5 + k * 3, size: 0.17, life: 0.65, gravity: 10, spread: 0.2, dir: V(-sx * 0.8, 0.2, -cz * 0.8) });
  }
  /** A block of ice around anything frozen. */
  encase(e, v) {
    let m = this.shells.get(e.id);
    if (!(e.frozen > 0)) {
      if (m) this.scene.remove(m);
      this.shells.delete(e.id);
      return;
    }
    if (!m) {
      m = new THREE.Mesh(this.iceGeo, this.iceMat);
      m.scale.set(e.r * 1.15, e.r * (e.type === 'penguin' ? 1.2 : 0.95), e.r * 1.3);
      m.rotation.y = e.yaw;
      this.scene.add(m);
      this.shells.set(e.id, m);
    }
    const shiver = e.frozen < 0.8 ? Math.sin(shared.uTime.value * 70) * 0.04 : 0;
    m.position.set(e.x + shiver, e.y - (e.aquatic ? 0.9 * e.r : 0.15), e.z);
  }
  /** The model for something to find, made the first time it's seen. */
  pickupView(o) {
    let v = this.pickupViews.get(o.id);
    if (!v) {
      v = o.gear === 'sub' ? createSub() : o.gear === 'belt' ? createBelt() : o.gear === 'skates' ? createSkates() : o.gear ? createShades() : o.weapon === 'missile' ? createPod() : o.weapon === 'sword' ? createSword() : o.weapon === 'stick' ? createStick() : o.weapon === 'grenade' ? createLauncher() : createGun(o.weapon);
      v.userData.size = o.gear === 'sub' ? 1.45 : o.gear === 'belt' ? 1.1 : o.gear === 'skates' ? 1.7 : o.gear ? 2.1 : o.weapon === 'sword' ? 0.95 : 1.25;
      this.pickupViews.set(o.id, v);
      this.scene.add(v);
    }
    v.visible = true;
    v.scale.setScalar(v.userData.size);
    return v;
  }
  twinkle(o, x, y, z, n = 0.3) {
    if (Math.random() < n) this.sparks.burst(V(x, y, z), 1, { color: o.gear === 'belt' ? SHOCK : o.gear ? RED : ['freeze', 'icicle', 'sword'].includes(o.weapon) ? FROSTY : ORANGE, power: 3, speed: 0.6, up: 3, size: 0.08, life: 0.9, spread: 0.7, gravity: 0 });
  }
  /** Things he has to work for: frozen in ice, up in the roof, out past a jump, or carried by an enemy. */
  showHidden(sim, t, live) {
    const block = (o, x, y, z, sx, sy, sz) => {
      const id = `ice-${o.id}`;
      live.add(id);
      let m = this.pickupViews.get(id);
      if (!m) {
        this.pickupViews.set(id, (m = new THREE.Mesh(this.caseGeo, this.caseMat)));
        m.renderOrder = 30;
        this.scene.add(m);
      }
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      live.add(`halo-${o.id}`);
      let h = this.pickupViews.get(`halo-${o.id}`);
      if (!h) {
        this.pickupViews.set(`halo-${o.id}`, (h = new THREE.Sprite(this.haloMat)));
        h.renderOrder = 29;
        this.scene.add(h);
      }
      const at = this.pickupViews.get(o.id).position;
      h.position.copy(at);
      h.scale.setScalar(3.4 + Math.sin(t * 2.6) * 0.35);
      return m;
    };
    for (const o of sim.pickups) {
      if (!o.air && !o.fly && !o.roof && !o.ice) continue;
      live.add(o.id);
      const v = this.pickupView(o);
      if (o.ice) {
        const c = sim.level.obstacles.find((q) => q.find === o);
        if (!c) continue;
        // Each hit rattles it, and the more it has taken the more it shakes.
        v.userData.hit = c.hp < (v.userData.hp ?? c.hp) ? 1 : Math.max(0, (v.userData.hit ?? 0) - 0.12);
        v.userData.hp = c.hp;
        const k = v.userData.hit * (0.04 + 0.1 * (1 - c.hp / c.maxHp)), x = o.x + (Math.random() - 0.5) * k, z = o.z + (Math.random() - 0.5) * k;
        v.position.set(x, c.y + 1.4, z);
        v.rotation.set(-0.3, 0.7 + Math.sin(t * 0.7) * 0.5, 0.15, 'YXZ');
        v.scale.setScalar(v.userData.size * 1.25);
        block(o, x, c.y - 0.15, z, 1.12, 1.2, 1.05).rotation.y = o.x;
        this.twinkle(o, o.x + Math.sin(t * 2) * 1.3, c.y + 1.2, o.z + Math.cos(t * 2) * 1.3, 0.4);
        continue;
      }
      if (o.roof) {
        const top = roofAt(this.level, o.x, o.z) - 2.6, down = surfaceAt(this.world, o.x, o.z).height + 1.4, f = Math.min(1, (o.fall || 0) / FIND.fall);
        const y = top + (down - top) * f * f;
        v.position.set(o.x, y, o.z);
        v.rotation.set(-0.3, t * 0.6, 0, 'YXZ');
        v.scale.setScalar(v.userData.size * 1.3);
        block(o, o.x, y + 2.4, o.z, 0.95, 1.65, 0.95).rotation.set(Math.PI, 0.5, 0);
        this.twinkle(o, o.x, y - 1.6, o.z, 0.5);
        continue;
      }
      v.scale.setScalar(v.userData.size * (o.air ? 1.5 : 1));
      v.position.set(o.x, o.y + (o.air ? Math.sin(t * 2.4) * 0.2 : 0), o.z);
      v.rotation.set(-0.25, t * (o.fly ? 6 : 1.8), 0, 'YXZ');
      this.twinkle(o, o.x, v.position.y, o.z, 0.8);
    }
    // Built at the start of the level, not in the middle of a fight, and kept out of sight until someone turns up with it.
    for (const o of sim.finds) {
      live.add(o.id);
      this.pickupView(o).visible = false;
    }
    for (const e of sim.enemies) {
      const o = e.carries;
      if (!o || e.hp <= 0) continue;
      live.add(o.id);
      const v = this.pickupView(o), y = Math.max(e.y, e.aquatic && !this.env.deep ? -0.4 : -99) + e.def.center + e.r + 1.1;
      v.position.set(e.x, y + Math.sin(t * 3) * 0.1, e.z);
      v.rotation.set(-0.25, t * 2.2, 0, 'YXZ');
      this.twinkle(o, e.x, y, e.z, 0.5);
    }
  }
  /** Weapons and the snowboard wait in a pool of light, turning slowly. */
  showPickups(sim, t) {
    const live = new Set();
    this.board.userData.waiting = false;
    for (const o of sim.pickups) {
      if (o.board && (this.level.jets || this.level.moon)) continue; // the suit, the rocket and the buggy stand there themselves
      if (o.air || o.fly || o.roof || o.ice) continue;
      const y = this.env.deep ? DIVE.cruise - 0.3 : o.sunk ? o.y : surfaceAt(this.world, o.x, o.z).height;
      if (o.board && this.space) {
        // The rocket stands on its tail on the pad, venting a little steam.
        this.board.visible = this.board.userData.waiting = true;
        this.board.position.set(o.x, Math.max(0.6, landHeight(this.world, o.x, o.z)) + ROCKET_TAIL + 0.2, o.z);
        this.board.rotation.set(-Math.PI / 2, Math.PI, 0, 'YXZ');
        spinProp(this.board, 0, 1 / 60);
        if (Math.random() < 0.25) this.puffs.burst(V(o.x + (Math.random() - 0.5) * 2, y + 0.8, o.z), 1, { color: '#f4f1ec', speed: 1, up: 0.6, size: 0.8, life: 1.6, gravity: -0.3, alpha: 0.4, grow: 1.8 });
        continue;
      }
      if (o.board && this.flier) {
        // The plane rocks at its mooring, propeller ticking over.
        this.board.visible = this.board.userData.waiting = true;
        this.board.position.set(o.x, this.seaY(o.x, o.z) + PLANE_LIFT + Math.sin(t * 1.6) * 0.06, o.z);
        this.board.rotation.set(Math.sin(t * 1.3) * 0.02, Math.PI + 0.35, Math.sin(t * 1.1) * 0.03, 'YXZ');
        spinProp(this.board, 0, 1 / 60);
        if (Math.random() < 0.3) this.sparks.burst(V(o.x, y + 2.8, o.z), 1, { color: '#ffd27a', power: 3, speed: 0.8, up: 3, size: 0.08, life: 0.9, spread: 2, gravity: 0 });
        continue;
      }
      if (o.board) {
        this.board.visible = this.board.userData.waiting = true;
        this.board.position.set(o.x, y + (this.jet ? 1.2 : 1.5) + Math.sin(t * 2) * 0.12, o.z);
        if (this.jet) this.board.rotation.set(-0.1, t * 0.7, 0, 'YXZ');
        else this.board.rotation.set(-1.15, 0, Math.sin(t * 1.1) * 0.5, 'YXZ');
        if (Math.random() < 0.3) this.sparks.burst(V(o.x, y + 0.4, o.z), 1, { color: '#5fe0ff', power: 3, speed: 0.8, up: 3, size: 0.08, life: 0.9, spread: 1, gravity: 0 });
        continue;
      }
      live.add(o.id);
      const v = this.pickupView(o);
      v.position.set(o.x, y + 1.35 + Math.sin(t * 2.2 + o.x) * 0.14, o.z);
      v.rotation.set(-0.25, t * 1.3, 0, 'YXZ');
      this.twinkle(o, o.x, y + 0.3, o.z);
    }
    this.showHidden(sim, t, live);
    for (const [id, v] of this.pickupViews)
      if (!live.has(id)) {
        this.scene.remove(v);
        this.pickupViews.delete(id);
      }
    if (this.dropBoard && !sim.player.riding) {
      const { x, z } = this.dropBoard;
      if (this.space && this.dropBoard.caught) {
        // Left hanging in the tower's arms, just as it was caught.
        this.board.quaternion.setFromEuler(_e.set(-Math.PI / 2, Math.PI, 0, 'YXZ'));
        const mid = V(x, this.dropBoard.y + PLANE_LIFT + 0.6 + ROCKET_TAIL - 1.2, z);
        this.board.position.copy(_q.set(0, -0.6, 0).applyQuaternion(this.board.quaternion).add(mid));
        spinProp(this.board, 0, 1 / 60);
      } else if (this.space) {
        // Parked where it came down, standing on its fins again.
        this.board.position.set(x, Math.max(0.2, landHeight(this.world, x, z)) + ROCKET_TAIL + 0.2, z);
        this.board.rotation.set(-Math.PI / 2, 0.6, 0, 'YXZ');
        spinProp(this.board, 0, 1 / 60);
      } else if (this.flier) {
        this.board.position.set(x, this.seaY(x, z) + PLANE_LIFT, z);
        this.board.rotation.set(0, Math.PI + 0.6, 0);
        spinProp(this.board, 0, 1 / 60);
      } else {
        this.board.position.set(x, surfaceAt(this.world, x, z).height + (this.jet ? 0.5 : 0.08), z);
        this.board.rotation.set(0, 2.4, 0);
      }
      this.board.visible = true;
    }
  }

  /** Where lightning is about to strike, then the strike itself, and the Storm Eel's wave. */
  lightning(sim, dt, t, cam) {
    const lines = sim.enemies.filter((e) => e.state === 'charge' && !(e.frozen > 0) && !(e.shock > 0)).flatMap((e) => e.bolts ?? []);
    this.guides.forEach((g, i) => {
      const b = lines[i];
      if (b) g.set(_p.set(b.x0, b.y0, b.z0), _q.set(b.x1, b.y1, b.z1), cam, 0.45 + 0.2 * Math.sin(t * 50));
      else g.hide();
    });
    this.zaps = this.zaps.filter((z) => (z.t += dt) < 0.42);
    this.bolts.forEach((b, i) => {
      const z = this.zaps[i];
      if (z) b.set(z.a, z.b, cam, Math.min(1.2, (0.42 - z.t) * 5), t);
      else b.hide();
    });
    const boss = sim.enemies.find((e) => e.state === 'storm' || e.state === 'squeak');
    this.storm.update(boss ? _p.set(boss.x, boss.y + boss.def.center, boss.z) : _p, boss?.wave ?? 0, boss?.state === 'squeak' ? DUCK_BOSS.waveReach : STORM.radius);
  }

  /** Slide infrared sight over the picture, or lift it off. */
  look(infrared, dt) {
    this.ir = THREE.MathUtils.clamp((this.ir ?? 0) + (infrared ? dt : -dt) / 0.32, 0, 1);
    this.stage.infrared = this.ir;
  }

  finish(dt, rawDt, focus) {
    this.hurt = Math.max(0, this.hurt - rawDt * 1.6);
    this.stage.grade.uniforms.uHurt.value = this.hurt * 0.65;
    this.sparks.update(dt);
    this.puffs.update(dt);
    this.bubbles.update(dt);
    this.stage.grade.uniforms.uClock.value = shared.uTime.value;
    this.rings.update(dt);
    this.env.update(dt, focus, this.stage.camera);
    this.reflections.update(dt, this.level.id, this.sunk ? 'under' : this.env.place, focus, [this.env.root, this.undersea.root]);
    const cam = this.stage.camera, at = cam.position;
    this.air.update(dt, cam, { level: this.level, world: this.world, trip: this.env.trip, under: this.sunk || this.env.deep ? 1 : 0, high: at.y - Math.max(0, surfaceAt(this.world, at.x, at.z).height) });
  }

  // ── Breath ──────────────────────────────────────────────────────────────
  /** How thick breath hangs in the air here. */
  get cold() {
    return this.env.deep ? 0 : coldOf(this.air.kind);
  }
  /** Clouds from the mouth of the bear or a cub, and the blast when he roars. `size` how big he is. */
  steam(who, dt, { size = 1, wet = this.wet, faint = false } = {}) {
    const t = who.roarTime, at = _m, dir = _n;
    if (t >= 0) {
      const { blast } = roarShape(t);
      if (blast < 0.05 || t > ROAR.close + 0.12) return;
      who.mouth(at, dir);
      if (wet) return this.fizz(at, 4, { speed: 5 * size, dir, cone: 0.4, size: 0.2 * size, spread: 0.1 });
      const mars = this.air.kind === 'mars';
      roarBreath(this.puffs, at, dir, blast, { cold: mars ? 0.9 : Math.max(0.35, this.cold), size, tint: mars ? '#f3c7a6' : '#f6faff' });
      return;
    }
    // You hear him catch his breath after a run.
    if (who.lungs.puff && !faint && !wet && who.lungs.effort > 0.22) this.audio.play('huff', { gain: who.lungs.effort * size });
    if (wet || this.cold <= 0) return;
    // A few curls to each breath, thickest as it starts.
    const l = who.lungs;
    if (l.out > 0.05 && Math.random() < dt * (13 + l.effort * 15) * l.out) breathe(this.puffs, who.mouth(at, dir), dir, { k: 0.5 + l.effort * 0.8, cold: this.cold * (faint ? 0.6 : 1), size });
  }
  /** The animals breathe too, those with lungs, and harder when they are about to pounce. */
  beastBreath(e, v, dt, t) {
    if (this.cold <= 0 || e.aquatic || e.def.flies || e.skin || e.hidden || e.frozen > 0 || Math.abs(e.z - this.bear.group.position.z) > 28) return;
    const jaw = v.rig?.bones?.jaw;
    if (!jaw) return;
    const hot = e.state === 'windup' || (e.speed ?? 0) > 4, rate = hot ? 1.1 : 0.45, k = (t * rate + e.id * 0.37) % 1;
    if (k > 0.4 || Math.random() > dt * (hot ? 16 : 10)) return;
    const size = Math.min(2, e.r * 1.3);
    _n.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
    breathe(this.puffs, jaw.getWorldPosition(_m).addScaledVector(_n, size * 0.3), _n, { k: hot ? 1 : 0.5, cold: this.cold * 0.6, size });
  }
  /** The air shudders in a ring from where he roared. */
  shudder(bear, cam) {
    const u = this.stage.grade.uniforms.uRoar.value, t = bear.roarTime - ROAR.inhale;
    if (!(t > 0 && t < 0.75) || this.wet) return void (u.w = 0);
    bear.mouth(_m).project(cam);
    u.set(_m.x * 0.5 + 0.5, _m.y * 0.5 + 0.5, t * 1.5, _m.z < 1 ? (1 - t / 0.75) ** 1.5 : 0);
  }
  /** A foot comes down: a puff of whatever he walks on, and the sound of it. */
  footfall(at, { size = 1, hard = 0, quiet = 1 } = {}) {
    const kind = surfaceAt(this.world, at.x, at.z).kind, mars = this.dustAt(at.z);
    if (kind === 'water' || this.env.deep) return;
    const ground = mars ? 'dust' : this.level.surf ? 'sand' : this.env.fire ? 'crust' : 'snow';
    if (ground === 'sand') this.sand(at, 3 + hard * 10, size);
    else this.puffs.burst(at, Math.round((3 + hard * 12) * size), { color: mars ?? '#f1f7fb', speed: 1.3 + hard * 2, up: 1.6 + hard * 2, size: 0.09 * size, life: 0.55, gravity: 8, spread: 0.16 * size });
    if (ground !== 'sand') this.powder(at, (1 + hard * 6) * size * (mars ? 2 : 1), 0.6 + hard * 0.7);
    this.audio.play('step', { ground, hard, gain: quiet, size });
  }
  /** What a roar tears off the ground: loose snow, or dust, driven out all round him. */
  blowGround(p, k) {
    if (surfaceAt(this.world, p.x, p.z).kind === 'water') return this.splash(p, 1.2, 70);
    const color = this.dustAt(p.z) ?? this.level.surf ? '#e2d2ad' : '#e8f4fb';
    this.puffs.burst(V(p.x, p.y + 0.4, p.z), 44 * k, { wet: true, color, speed: 10, up: 3.5, size: 0.2 * k, life: 0.8, drag: 2, gravity: 7, alpha: 0.8 });
    for (let i = 0; i < 46 * k; i++) {
      const a = Math.random() * Math.PI * 2;
      this.puffs.burst(V(p.x + Math.sin(a), p.y + 0.25, p.z + Math.cos(a)), 1, { wisp: true, color, dir: V(Math.sin(a), 0.05, Math.cos(a)), speed: 6 + Math.random() * 5, cone: 0.1, up: 0.5, size: 0.6 * k, life: 1.4, drag: 2.2, gravity: 0.1, alpha: 0.5, grow: 3.4 });
    }
  }
  /** The fine stuff that hangs in the air after a kick, and drifts off on the wind. */
  powder(at, n, k = 1) {
    const mars = this.dustAt(at.z);
    if (mars && !this.space) return; // no air to hang in
    this.puffs.burst(_m.copy(at).setY(at.y + 0.12), Math.max(1, Math.round(n)), { wisp: true, color: mars ? '#d08a5c' : '#f4f9fd', speed: 1.1 * k, up: 0.9 * k, size: 0.34 * k, life: mars ? 1.7 : 1.1, gravity: 0.15, drag: 1.6, alpha: mars ? 0.5 : 0.38, grow: 2.6, spread: 0.3 * k });
  }
}
const _m = V(), _n = V();
const _c = new THREE.Color(), _p = V(), _q = V(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _e = new THREE.Euler();
