import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800-italic.css';
import './style.css';
import * as THREE from 'three';
import { Sim, STEP } from './sim/sim.js';
import { botInput } from './sim/bot.js';
import { LEVELS } from './levels/index.js';
import { meetGround, pickOnScreen } from './aim.js';
import { landHeight } from './sim/world.js';
import { GRENADE, MISSILE } from './sim/tuning.js';
import { targetable } from './sim/enemies.js';
import { pickTarget, thumbAim } from './touch.js';
import { Stage } from './view/stage.js';
import { GameView } from './view/gameview.js';
import { Audio } from './audio.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { Steering } from './steer.js';
import { REUNION_TIME } from './reunion.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const auto = params.has('autoplay');

const hud = new Hud();
const audio = new Audio();
const canvas = $('#view');
const input = new Input(canvas, $('#touch'));
const steering = new Steering();
let stage, view, sim;
let mode = 'title'; // title | playing | paused | over
let acc = 0;
let last = 0;
let overT = 0;
let current = 0; // index into LEVELS
let arsenal = ['laser']; // weapons carried from one level to the next
let shades = false; // and the infrared shades
let belt = false; // and the shock belt
const ray = new THREE.Raycaster();
const aim = new THREE.Vector3();
const mark = new THREE.Vector3();

/** On the snowboard the keys steer instead of turning him round. */
// On a board, jet ski or rocket the keys steer it, so they don't say where to look: he looks where it's going.
const walk = () => (sim.player.riding ? { x: 0, z: 0, ride: true } : input.walk());

/** On the board everything moves too fast to aim by hand, so shots snap to whatever is nearest the pointer, or nearest the bear. */
let lock = null;
function lockOn() {
  const p = sim.player;
  if (!p.riding) return (lock = null);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const marks = [];
  for (const e of sim.enemies) {
    if (!targetable(e) || Math.hypot(e.x - p.x, e.z - p.z) > 45) continue;
    mark.set(e.x, e.y + e.def.center, e.z).project(stage.camera);
    if (mark.z < 1 && Math.abs(mark.x) < 1.05 && Math.abs(mark.y) < 1.05) marks.push({ id: e.id, e, x: (mark.x * 0.5 + 0.5) * w, y: (0.5 - mark.y * 0.5) * h });
  }
  lock = !input.byTouch && steering.byMouse
    ? (pickOnScreen(marks, (input.pointer.x * 0.5 + 0.5) * w, (0.5 - input.pointer.y * 0.5) * h, Math.min(w, h) * 0.24, lock?.id)?.e ?? null)
    : (input.byPad ? input.pad : input.touch).dir ? null : pickTarget(marks.map((m) => m.e), p, lock?.id);
  if (lock) aim.set(lock.x, lock.y + lock.def.center, lock.z);
  return lock;
}

function updateAim(dt) {
  if (input.byTouch || input.byPad) {
    // Thumbs and controllers aim the same way: push to aim, or fire to face the nearest.
    const t = thumbAim(input.byPad ? input.pad : input.touch, dt, sim);
    const at = steering.update(dt, { travel: 0, clicked: !!t, down: false }, walk(), sim.player, t ?? aim);
    input.aiming = !!t;
    if (!t) steering.hold = 0;
    aim.set(at.x, Math.max(0, sim.player.y) + 1.2, at.z);
    lockOn();
    return;
  }
  const cam = stage.camera;
  ray.setFromCamera(input.pointer, cam);
  const { origin: o, direction: d } = ray.ray;
  const plane = Math.max(0, sim.player.y) + 1.2;
  // Above the horizon the ray never meets the ground, so aim far along its heading instead.
  const k = d.y < -0.03 ? Math.min((plane - o.y) / d.y, 80) : 80;
  if (sim.level.kind === 'slope') aim.copy({ y: 0, ...meetGround(o, d, (x, z) => landHeight(sim.level, x, z)) });
  else aim.copy(o).addScaledVector(d, k);
  const at = steering.update(dt, input.takeMouse(), walk(), sim.player, aim);
  input.aiming = steering.byMouse;
  aim.set(at.x, sim.level.kind === 'slope' ? landHeight(sim.level, at.x, at.z) + 1.2 : plane, at.z);
  lockOn();
}

/** Where to draw the crosshair: on the pointer, or ahead of the bear when he's facing forward. */
function reticle() {
  if (steering.byMouse && !input.byTouch && !input.byPad && !lock) return { x: input.px ?? innerWidth / 2, y: input.py ?? innerHeight / 2 };
  mark.copy(aim).project(stage.camera);
  return { x: (mark.x * 0.5 + 0.5) * canvas.clientWidth, y: (0.5 - mark.y * 0.5) * canvas.clientHeight };
}

/** Put brackets round everything the missiles are locked on to or chasing. */
function drawLocks() {
  const p = sim.player, cam = stage.camera;
  const hunted = new Set(sim.missiles.map((m) => m.target));
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const marks = [];
  for (const e of sim.enemies) {
    const l = sim.locks.find((o) => o.id === e.id);
    if ((!l && !hunted.has(e.id)) || !targetable(e)) continue;
    mark.set(e.x, e.y + e.def.center, e.z);
    const far = mark.distanceTo(cam.position);
    mark.project(cam);
    if (mark.z > 1) continue;
    const size = (e.r * 2.7 * h) / (2 * Math.tan((cam.fov * Math.PI) / 360) * far);
    marks.push({
      x: (mark.x * 0.5 + 0.5) * w, y: (0.5 - mark.y * 0.5) * h, size: Math.max(34, Math.min(size, h * 0.5)),
      k: !l || l.on ? 1 : l.t / l.need, on: !l || l.on, hunted: hunted.has(e.id), dist: Math.round(Math.hypot(e.x - p.x, e.z - p.z)),
    });
  }
  const armed = sim.weapon === 'missile';
  const lobbing = sim.weapon === 'grenade';
  hud.locks(marks, armed ? p.ammo : lobbing ? (p.loadT > 0 ? 0 : 4) : null, lobbing ? 1 - p.loadT / GRENADE.reload : 1 - p.reload / MISSILE.reload, lobbing);
}

function start(n = current) {
  audio.start();
  current = n;
  const level = LEVELS[n];
  view.setLevel(level);
  audio.submerge(level.kind === 'deep' && !level.bath);
  sim = new Sim(level, { seed: (Math.random() * 1e9) | 0, weapons: arsenal, shades, belt });
  view.env.gates.forEach((g) => (g.t = -1));
  view.beginPlay(sim);
  resume();
  hud.banner(...level.intro);
}
function resume() {
  audio.start(); // phones stop the sound whenever the page is left
  mode = 'playing';
  acc = 0;
  input.release();
  input.pressed.clear();
  input.takeMouse();
  steering.reset();
  hud.show(null);
  document.activeElement?.blur();
}
function pause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  audio.update(false, false);
  hud.show('pause');
}

/** Advance everything by `raw` seconds of wall time. */
function tick(raw) {
  if (mode === 'title') return view.title(raw, raw);
  if (mode === 'paused' || mode === 'frozen') return;
  const dt = view.timeScale(raw);
  updateAim(raw);
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    sim.update(STEP, auto ? botInput(sim) : input.read(aim));
    for (const ev of sim.drainEvents()) {
      view.handle(ev, sim, hud);
      if (ev.type === 'dead') overT = 1.7;
      if (ev.type === 'won') overT = REUNION_TIME;
    }
  }
  view.play(sim, dt, raw, aim);
  // Every knock the screen feels, the controller feels too.
  if (view.shake > shook + 0.05) input.rumble(view.shake, 90 + view.shake * 160);
  shook = view.shake;
  const p = sim.player;
  const boss = sim.enemies.some((e) => e.def.boss);
  const jet = p.riding && sim.level.kind === 'ocean' && !sim.level.moon;
  audio.update(p.firing, (sim.active || p.riding) && sim.phase === 'playing', boss, {
    weapon: sim.weapon, prop: !!p.flying && !p.jets, jets: sim.phase !== 'playing' ? 0 : p.jets ? p.burn : view.lunar.power || view.skate.power || 0, air: view.env.deep ? 'deep' : view.air.kind, gust: view.air.gust, rush: p.riding && sim.phase === 'playing' ? Math.min(1, Math.hypot(p.vx, p.vz) / 32) : 0,
    engine: p.jets ? 0 : p.buggy ? 0.16 + Math.min(1, Math.hypot(p.vx, p.vz) / 30) * 0.45 + (p.grounded ? 0 : 0.2) : p.flying ? 0.35 + Math.min(1, Math.hypot(p.vx, p.vz) / 31) * 0.65 : jet ? 0.3 + Math.min(1, Math.hypot(p.vx, p.vz) / 27) * 0.7 + (p.grounded ? 0 : 0.35) : 0,
    carve: p.riding && p.grounded && !p.flying && !p.voyage ? Math.min(1, -p.vz / 26) * (0.4 + 0.6 * Math.abs(p.lean) + 1.1 * (p.skid ?? 0)) : view.skate.edge,
  });
  hud.update(sim, reticle(), !!sim.player.beamEnd?.id);
  drawLocks();
  document.body.classList.toggle('reunion', sim.phase === 'won'); // nothing over the hug
  if (sim.phase !== 'playing' && mode === 'playing') {
    overT -= raw;
    if (overT <= 0) {
      mode = 'over';
      hud.hideBanner();
      if (sim.phase === 'won') {
        // The cubs carry nothing; what the bear has found is still his.
        if (!sim.team) {
          arsenal = [...sim.weapons];
          shades = sim.shades;
          belt = sim.belt;
        }
        $('#won h2').textContent = sim.team ? 'Papa is free!' : 'Home';
        const next = current + 1 < LEVELS.length;
        $('#again').textContent = next ? `Next: ${LEVELS[current + 1].name}` : 'Play again';
        $('#again').onclick = () => launch($('#again'), next ? current + 1 : 0, start);
        const s = sim.stats;
        const m = Math.floor(s.time / 60), sec = String(Math.floor(s.time % 60)).padStart(2, '0');
        $('#result').textContent = `${m}:${sec}, ${s.kills} ${sim.team ? 'rascals' : 'hunters'} beaten${s.deaths ? `, ${s.deaths} ${s.deaths === 1 ? 'fall' : 'falls'}` : ', never knocked down'}.`;
        if (sim.score) $('#result').textContent += ` ${sim.score} points for tricks!`;
      }
      $('#dead h2').textContent = sim.team ? 'All tuckered out' : sim.level.moon ? 'The Moon took you' : 'The ice took you';
      $('#dead p').textContent = sim.team ? 'Papa is still in the cage.' : 'The cubs are still waiting.';
      hud.show(sim.phase === 'won' ? 'won' : 'dead');
    }
  }
}

let shook = 0;

/** The controller: pause and sound any time, and in the menus, move between buttons and press them. */
function padFrame() {
  const { own, menu } = input.pollPad();
  document.body.classList.toggle('pad', input.byPad);
  if (own.includes('KeyM')) setSound();
  if (mode === 'playing') {
    if (own.includes('Pause')) pause();
    return;
  }
  if (!menu.length) return;
  const screen = [...document.querySelectorAll('.screen')].find((s) => !s.hidden);
  const buttons = [...(screen?.querySelectorAll('button') ?? [])].filter((b) => !b.disabled && b.offsetParent);
  if (!buttons.length) return;
  let i = buttons.indexOf(document.activeElement);
  for (const m of menu) {
    if (m === 'ok') return (buttons[Math.max(0, i)]).click();
    i = i < 0 ? 0 : (i + (m === 'down' ? 1 : -1) + buttons.length) % buttons.length;
  }
  buttons[i].focus({ preventScroll: true, focusVisible: true });
}

function frame(now) {
  requestAnimationFrame(frame);
  padFrame();
  // rAF timestamps can predate performance.now() taken after a long task.
  const raw = Math.max(0, (now - last) / 1000);
  last = now;
  tick(Math.min(raw, 0.05));
  stage.render();
  stage.adapt(raw);
}

const begin = (n) => {
  // Phones have little height to spare; iPhones don't offer this, and that's fine.
  if (input.byTouch) document.documentElement.requestFullscreen?.().catch(() => {});
  start(n);
};
/** Building a world takes a few seconds the first time: let the button say so before it starts. */
const launch = (button, n, go = begin) => {
  const label = button.textContent;
  button.textContent = LEVELS[n].loading ?? 'Waking the bear…';
  setTimeout(() => {
    go(n);
    button.textContent = label;
  }, 50);
};
$('#play').onclick = () => begin(0);
const picks = LEVELS.map((level, i) => {
  const b = document.createElement('button');
  b.textContent = `${i + 1} ${level.name}`;
  b.disabled = true;
  b.onclick = () => launch(b, i);
  $('.levels').append(b);
  return b;
});
$('#pausebtn').onclick = pause;
$('#soundbtn').onclick = () => setSound();
function setSound() {
  document.body.classList.toggle('muted', audio.toggle());
}
$('#resume').onclick = resume;
$('#retry').onclick = () => {
  sim.respawn();
  view.reset();
  view.snapCamera(sim);
  resume();
};
addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' || e.code === 'Escape') mode === 'paused' ? resume() : pause();
  if (e.code === 'KeyM') setSound();
});
addEventListener('blur', () => auto || pause());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  pause();
  audio.ctx?.suspend();
});

// Let the title paint before the sculpting blocks the main thread.
setTimeout(() => {
  try {
    stage = new Stage(canvas);
    view = new GameView(stage, LEVELS[0], audio);
  } catch (err) {
    console.error(err);
    $('#play').textContent = 'WebGL 2 is needed to play';
    return;
  }
  for (const b of [$('#play'), ...picks]) b.disabled = false;
  $('#play').textContent = 'Start the journey';
  window.__ready = true;
  last = performance.now();
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) {
    // Dev handle for tests and screenshots.
    window.__game = {
      get sim() { return sim; }, input, audio, get mode() { return mode; }, view, stage, start, tick,
      advance(s) { for (let i = 0; i < s * 60; i++) tick(1 / 60); stage.render(); },
      /** Let the bot play for `s` seconds, or until `until`. `edit` can change its input each step. */
      bot(s, until = () => false, edit = (input) => input) {
        for (let i = 0; i < s * 60 && !until(sim); i++) {
          sim.update(STEP, edit(botInput(sim), sim));
          for (const ev of sim.drainEvents()) view.handle(ev, sim, hud);
          view.play(sim, STEP, STEP, aim.set(sim.player.x + Math.sin(sim.player.yaw) * 9, 0, sim.player.z + Math.cos(sim.player.yaw) * 9));
          hud.update(sim, reticle(), false);
          drawLocks();
        }
        stage.render();
      },
      /** Jump to encounter `i`. */
      goto(i) {
        sim.cleared = i;
        sim.enemies = [];
        sim.active = false;
        sim.placePlayer(LEVELS[current].encounters[i]?.checkpoint ?? { x: 0, z: LEVELS[current].home.z + 22 });
        view.beginPlay(sim);
      },
      freeze() { mode = 'frozen'; },
    };
  }
  if (auto) start(Number(params.get('level') ?? 1) - 1);
}, 60);
