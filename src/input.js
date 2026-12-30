import { Pad, rumble } from './pad.js';
import { Touch } from './touch.js';

const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export class Input {
  constructor(el, touchRoot) {
    this.keys = new Set();
    this.pointer = { x: 0, y: 0.1 };
    this.fire = false;
    this.travel = 0;
    this.clicked = false;
    this.pressed = new Set();
    this.touch = new Touch(el, touchRoot, (code) => this.pressed.add(code));
    this.pad = new Pad();
    this.byPad = false;
    this.setTouch(matchMedia('(pointer: coarse)').matches);
    // Follow whichever is in use, for tablets with a mouse and laptops with a touchscreen.
    addEventListener('pointerdown', (e) => this.setTouch(e.pointerType !== 'mouse'), true);
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey) return;
      this.byPad = false;
      if (e.code in MOVE || e.code === 'Space') e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    // Losing focus mid-press would otherwise leave the bear running forever.
    addEventListener('blur', () => this.release());
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.setTouch(false);
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.byPad = false;
      if (this.px !== undefined) this.travel += Math.hypot(e.clientX - this.px, e.clientY - this.py);
      this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      this.pointer.y = 1 - (e.clientY / innerHeight) * 2;
      this.px = e.clientX;
      this.py = e.clientY;
    });
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.clicked = true;
      if (e.button === 0) this.fire = true;
      if (e.button === 2) this.pressed.add('Blast');
    });
    addEventListener('wheel', (e) => Math.abs(e.deltaY) > 8 && this.spin(Math.sign(e.deltaY)), { passive: true });
    addEventListener('pointerup', (e) => e.pointerType === 'mouse' && e.button === 0 && (this.fire = false));
    addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** One weapon per flick of the wheel, however many events it sends. */
  spin(dir) {
    const now = performance.now();
    if (now - (this.spunAt ?? 0) > 220) this.swap = dir;
    this.spunAt = now;
  }
  setTouch(on) {
    if (on === this.byTouch) return;
    this.byTouch = on;
    document.body.classList.toggle('touch', on);
    this.release();
  }
  release() {
    this.keys.clear();
    this.fire = false;
    this.touch.release();
    this.pad.reset();
  }
  /**
   * Read the game controller, once a frame. Its presses join the keyboard's; the
   * ones that aren't the bear's to act on (pause, sound, menu moves) are returned.
   */
  pollPad() {
    const { codes, menu, used } = this.pad.poll(navigator.getGamepads?.() ?? []);
    if (used && !this.byPad) {
      this.byPad = true;
      this.setTouch(false);
      this.release();
    }
    const own = [];
    for (const c of codes) {
      if (c === 'Pause' || c === 'KeyM') own.push(c);
      else if (c === 'SwapBack') this.swap = -1;
      else this.pressed.add(c);
    }
    return { own, menu };
  }
  /** Shake the controller, if one is in use. */
  rumble(strength, ms) {
    if (this.byPad) rumble(this.pad.live, strength, ms);
  }
  /** Mouse use since the last call. */
  takeMouse() {
    const m = { travel: this.travel, clicked: this.clicked, down: this.fire };
    this.travel = 0;
    this.clicked = false;
    return m;
  }
  /** Direction to walk: the thumb stick, or the held keys with each axis -1, 0 or 1. */
  walk() {
    if (this.touch.move.x || this.touch.move.z) return this.touch.move;
    if (this.byPad && (this.pad.move.x || this.pad.move.z)) return this.pad.move;
    let x = 0, z = 0;
    for (const k of this.keys) if (MOVE[k]) { x += MOVE[k][0]; z += MOVE[k][1]; }
    return { x: Math.sign(x), z: Math.sign(z) };
  }
  /** Presses are held until a sim step consumes them, so none are dropped at high frame rates. */
  read(aim) {
    const { x, z } = this.walk();
    const hit = (...c) => c.some((k) => this.pressed.has(k));
    const held = (...c) => c.some((k) => this.keys.has(k));
    const out = {
      moveX: x, moveZ: z, aimX: aim.x, aimZ: aim.z, fire: this.fire || this.touch.firing || (this.byPad && this.pad.firing) || this.keys.has('KeyJ'),
      blast: hit('Blast', 'KeyF', 'KeyK'), claw: hit('KeyE'), roar: hit('KeyQ'), jump: hit('Space'), dash: hit('ShiftLeft', 'ShiftRight'), jets: held('ShiftLeft', 'ShiftRight') || this.touch.burn || (this.byPad && this.pad.burn),
      weapon: hit('Digit1') ? 'laser' : hit('Digit2') ? 'mega' : hit('Digit3') ? 'freeze' : hit('Digit4') ? 'missile' : hit('Digit5') ? 'icicle' : hit('Digit6') ? 'guns' : hit('Digit7') ? 'sword' : hit('Digit8') ? 'grenade' : hit('Digit9') ? 'stick' : null,
      swap: hit('KeyR', 'Swap') ? 1 : (this.swap ?? 0), aiming: !!this.aiming, shades: hit('KeyV'), belt: hit('KeyB'),
      rise: (held('Space') || this.touch.up || (this.byPad && this.pad.up) ? 1 : 0) - (held('KeyC', 'KeyX') || this.touch.down || (this.byPad && this.pad.down) ? 1 : 0),
    };
    this.swap = 0;
    this.pressed.clear();
    return out;
  }
}
