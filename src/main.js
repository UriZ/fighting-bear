import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800-italic.css';
import './style.css';
import * as THREE from 'three';
import { Sim, STEP } from './sim/sim.js';
import { botInput } from './sim/bot.js';
import { level1 } from './levels/level1.js';
import { Stage } from './view/stage.js';
import { GameView } from './view/gameview.js';
import { Audio } from './audio.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { Steering } from './steer.js';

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
const ray = new THREE.Raycaster();
const aim = new THREE.Vector3();
const mark = new THREE.Vector3();

function updateAim(dt) {
  if (input.byTouch) {
    const t = input.touch.aim(dt, sim);
    const at = steering.update(dt, { travel: 0, clicked: !!t, down: false }, input.walk(), sim.player, t ?? aim);
    if (!t) steering.hold = 0;
    aim.set(at.x, Math.max(0, sim.player.y) + 1.2, at.z);
    return;
  }
  const cam = stage.camera;
  ray.setFromCamera(input.pointer, cam);
  const { origin: o, direction: d } = ray.ray;
  const plane = Math.max(0, sim.player.y) + 1.2;
  // Above the horizon the ray never meets the ground, so aim far along its heading instead.
  const k = d.y < -0.03 ? Math.min((plane - o.y) / d.y, 80) : 80;
  aim.copy(o).addScaledVector(d, k);
  const at = steering.update(dt, input.takeMouse(), input.walk(), sim.player, aim);
  aim.set(at.x, plane, at.z);
}

/** Where to draw the crosshair: on the pointer, or ahead of the bear when he's facing forward. */
function reticle() {
  if (steering.byMouse && !input.byTouch) return { x: input.px ?? innerWidth / 2, y: input.py ?? innerHeight / 2 };
  mark.copy(aim).project(stage.camera);
  return { x: (mark.x * 0.5 + 0.5) * canvas.clientWidth, y: (0.5 - mark.y * 0.5) * canvas.clientHeight };
}

function start() {
  audio.start();
  sim = new Sim(level1, { seed: (Math.random() * 1e9) | 0 });
  view.env.gates.forEach((g) => (g.t = -1));
  view.beginPlay(sim);
  resume();
  hud.banner('The way home', 'Follow the orange light');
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
      if (ev.type === 'won') overT = 2.6;
    }
  }
  view.play(sim, dt, raw, aim);
  const boss = sim.enemies.some((e) => e.type === 'orca');
  audio.update(sim.player.firing, sim.active && sim.phase === 'playing', boss);
  hud.update(sim, reticle(), !!sim.player.beamEnd?.id);
  if (sim.phase !== 'playing' && mode === 'playing') {
    overT -= raw;
    if (overT <= 0) {
      mode = 'over';
      hud.hideBanner();
      if (sim.phase === 'won') {
        const s = sim.stats;
        const m = Math.floor(s.time / 60), sec = String(Math.floor(s.time % 60)).padStart(2, '0');
        $('#result').textContent = `${m}:${sec} on the ice, ${s.kills} hunters beaten${s.deaths ? `, ${s.deaths} ${s.deaths === 1 ? 'fall' : 'falls'}` : ', never knocked down'}.`;
      }
      hud.show(sim.phase === 'won' ? 'won' : 'dead');
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  // rAF timestamps can predate performance.now() taken after a long task.
  const raw = Math.max(0, (now - last) / 1000);
  last = now;
  tick(Math.min(raw, 0.05));
  stage.render();
  stage.adapt(raw);
}

$('#play').onclick = () => {
  // Phones have little height to spare; iPhones don't offer this, and that's fine.
  if (input.byTouch) document.documentElement.requestFullscreen?.().catch(() => {});
  start();
};
$('#pausebtn').onclick = pause;
$('#soundbtn').onclick = () => setSound();
function setSound() {
  document.body.classList.toggle('muted', audio.toggle());
}
$('#again').onclick = start;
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
    view = new GameView(stage, level1, audio);
  } catch (err) {
    console.error(err);
    $('#play').textContent = 'WebGL 2 is needed to play';
    return;
  }
  $('#play').disabled = false;
  $('#play').textContent = 'Start the journey';
  window.__ready = true;
  last = performance.now();
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) {
    // Dev handle for tests and screenshots.
    window.__game = {
      get sim() { return sim; }, input, audio, get mode() { return mode; }, view, stage, start, tick,
      advance(s) { for (let i = 0; i < s * 60; i++) tick(1 / 60); stage.render(); },
      bot(s, until = () => false) {
        for (let i = 0; i < s * 60 && !until(sim); i++) {
          sim.update(STEP, botInput(sim));
          for (const ev of sim.drainEvents()) view.handle(ev, sim, hud);
          view.play(sim, STEP, STEP, aim.set(sim.player.x + Math.sin(sim.player.yaw) * 9, 0, sim.player.z + Math.cos(sim.player.yaw) * 9));
          hud.update(sim, reticle(), false);
        }
        stage.render();
      },
      /** Jump to encounter `i`. */
      goto(i) {
        sim.cleared = i;
        sim.enemies = [];
        sim.active = false;
        sim.placePlayer(level1.encounters[i]?.checkpoint ?? { x: 0, z: -190 });
        view.beginPlay(sim);
      },
      freeze() { mode = 'frozen'; },
    };
  }
  if (auto) start();
}, 60);
