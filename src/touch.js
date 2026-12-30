import { targetable } from './sim/enemies.js';

const RADIUS = 38; // pixels of thumb travel for full speed
const AIM_SLOP = 16; // a thumb resting on Fire wobbles; less than this isn't aiming
const LOCK_RANGE = 34;
const LINGER = 0.6; // seconds he keeps facing a target after an attack
const PRESS = { blast: 'Blast', claw: 'KeyE', roar: 'KeyQ', jump: 'Space', dash: 'ShiftLeft', swap: 'Swap', shades: 'KeyV', belt: 'KeyB', sink: 'KeyC' };

/** Thumb offset in pixels to a movement vector: dead in the middle, full speed before the rim. */
export function stickVector(dx, dy, radius = RADIUS) {
  const d = Math.hypot(dx, dy);
  const k = Math.min(1, Math.max(0, (d / radius - 0.16) / 0.6));
  return k ? { x: (dx / d) * k, z: (dy / d) * k } : { x: 0, z: 0 };
}

/** The enemy a thumb most likely means: the nearest, but loyal to `current` so the beam doesn't flicker. */
export function pickTarget(enemies, p, current, cases = []) {
  let best = null, score = LOCK_RANGE;
  for (const e of enemies) {
    if (!targetable(e)) continue;
    const d = Math.hypot(e.x - p.x, e.z - p.z) * (e.id === current ? 0.7 : 1);
    if (d < score) [best, score] = [e, d];
  }
  // With nobody to fight, he means the ice that something is frozen in.
  if (!best) for (const o of cases) if (Math.hypot(o.x - p.x, o.z - p.z) < 16) return o;
  return best;
}

/**
 * Thumb controls. The left thumb puts a stick wherever it lands. On the right,
 * holding Fire shoots the nearest enemy, and dragging from it aims by hand.
 */
export class Touch {
  constructor(canvas, root, press) {
    this.stick = root.querySelector('#stick');
    this.knob = this.stick.querySelector('i');
    this.fireEl = root.querySelector('[data-t=fire]');
    this.release();

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || this.moveId !== null || e.clientX > innerWidth * 0.5) return;
      this.moveId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      this.origin = { x: e.clientX, y: e.clientY };
      this.stick.classList.add('held');
      this.stick.style.left = `${e.clientX}px`;
      this.stick.style.top = `${e.clientY}px`;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.moveId) return;
      const dx = e.clientX - this.origin.x, dy = e.clientY - this.origin.y;
      this.move = stickVector(dx, dy);
      const k = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
      this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    });
    const letGo = (e) => e.pointerId === this.moveId && this.dropStick();
    canvas.addEventListener('pointerup', letGo);
    canvas.addEventListener('pointercancel', letGo);

    const f = this.fireEl;
    f.addEventListener('pointerdown', (e) => {
      if (this.fireId !== null) return;
      this.fireId = e.pointerId;
      f.setPointerCapture(e.pointerId);
      this.fireFrom = { x: e.clientX, y: e.clientY };
      this.firing = true;
      f.classList.add('down');
    });
    f.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.fireId) return;
      const dx = e.clientX - this.fireFrom.x, dy = e.clientY - this.fireFrom.y, d = Math.hypot(dx, dy);
      if (d > AIM_SLOP) this.dir = { x: dx / d, z: dy / d };
    });
    const cease = (e) => e.pointerId === this.fireId && this.dropFire();
    f.addEventListener('pointerup', cease);
    f.addEventListener('pointercancel', cease);

    for (const [name, code] of Object.entries(PRESS)) {
      const b = root.querySelector(`[data-t=${name}]`);
      b.addEventListener('pointerdown', () => {
        press(code);
        this.hold(name, true);
        if (name === 'blast' || name === 'claw') this.attack = LINGER;
        b.classList.add('down');
      });
      for (const up of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(up, () => (b.classList.remove('down'), this.hold(name, false)));
    }
  }
  /** Under water, Up and Down work for as long as they're held; so do the jets on his skates, out on the open ice. */
  hold(name, on) {
    if (name === 'jump') this.up = on;
    if (name === 'sink') this.down = on;
    if (name === 'dash') this.burn = on;
  }
  dropStick() {
    this.moveId = null;
    this.move = { x: 0, z: 0 };
    this.stick.classList.remove('held');
    this.stick.style.left = this.stick.style.top = this.knob.style.transform = '';
  }
  dropFire() {
    this.fireId = null;
    this.firing = false;
    this.dir = null;
    this.fireEl.classList.remove('down');
  }
  release() {
    this.dropStick();
    this.dropFire();
    this.attack = 0;
    this.lock = 0;
    this.up = this.down = this.burn = false;
  }
  /** Where the thumbs say to aim, or null to look where he walks. */
  aim(dt, sim) {
    return thumbAim(this, dt, sim);
  }
}

/**
 * Aiming without a pointer, for thumbs and game controllers alike. `s` has `dir` (a
 * direction pushed by hand, or null), `firing`, and the `attack` and `lock` it keeps.
 * Pushing aims that way; otherwise firing turns him on the nearest enemy for a moment.
 */
export function thumbAim(s, dt, sim) {
  const p = sim.player;
  if (s.dir) return { x: p.x + s.dir.x * 14, z: p.z + s.dir.z * 14 };
  s.attack = s.firing ? LINGER : Math.max(0, s.attack - dt);
  const e = s.attack > 0 ? pickTarget(sim.enemies, p, s.lock, sim.level.obstacles.filter((o) => o.kind === 'case')) : null;
  s.lock = e?.id ?? 0;
  return e && { x: e.x, z: e.z };
}
