// Game controllers: a PS5 DualSense, and any other pad the browser lays out in the "standard" mapping
// (Xbox, Switch Pro, PS4). No DOM here, so the tests can hand it pretend pads.

/** Standard-mapping button numbers, named as they are on a PlayStation pad. */
export const BTN = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, create: 8, options: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15, ps: 16 };

/** Buttons that act once per press, as the key or touch button they stand in for. */
const PRESS = { cross: 'Space', circle: 'ShiftLeft', square: 'KeyE', triangle: 'KeyQ', l2: 'Blast', up: 'KeyV', down: 'KeyB' };
const DEAD = 0.18; // a resting stick drifts this far
const AIM_DEAD = 0.35; // the right stick has to mean it before he turns
const TRIGGER = 0.3;

/** A stick reading to a move vector: nothing in the middle, full speed at the rim, any angle in between. */
export function stick(x, y, dead = DEAD) {
  const d = Math.hypot(x, y);
  if (d < dead) return { x: 0, z: 0 };
  const k = Math.min(1, (d - dead) / (0.92 - dead));
  return { x: (x / d) * k, z: (y / d) * k };
}

const down = (pad, b) => {
  const o = pad.buttons[BTN[b]];
  return !!o && (o.pressed || o.value > TRIGGER);
};

/** The first connected pad with something pressed or pushed, or else the first connected one. */
export function pickPad(pads) {
  const live = [...(pads ?? [])].filter((p) => p?.connected);
  return live.find((p) => p.buttons.some((b) => b.pressed) || p.axes.some((a) => Math.abs(a) > 0.5)) ?? live[0] ?? null;
}

/**
 * Reads one pad a frame. Presses are reported once, on the frame the button goes
 * down, so holding Cross is one jump; holds (fire, rise, sink) are read as they are.
 */
export class Pad {
  constructor() {
    this.was = new Set();
    this.reset();
  }
  reset() {
    this.move = { x: 0, z: 0 };
    this.dir = null;
    this.firing = false;
    this.up = this.down = this.burn = false;
    this.attack = 0;
    this.lock = 0;
    this.active = false;
  }
  /** `pads` is navigator.getGamepads(). Returns the codes pressed this frame, and menu moves. */
  poll(pads) {
    const pad = pickPad(pads);
    const now = new Set();
    if (!pad) {
      this.was = now;
      this.reset();
      this.id = this.live = null;
      return { codes: [], menu: [], used: false };
    }
    this.id = pad.id;
    this.live = pad;
    for (const b of Object.keys(BTN)) if (down(pad, b)) now.add(b);
    const fresh = [...now].filter((b) => !this.was.has(b));
    this.was = now;

    const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
    this.move = stick(lx, ly);
    const r = Math.hypot(rx, ry);
    this.dir = r > AIM_DEAD ? { x: rx / r, z: ry / r } : null;
    this.firing = now.has('r2');
    this.up = now.has('cross');
    this.burn = now.has('circle');
    this.down = now.has('l3') || now.has('r3');

    const codes = fresh.map((b) => PRESS[b]).filter(Boolean);
    if (fresh.includes('r1') || fresh.includes('right')) codes.push('Swap');
    if (fresh.includes('l1') || fresh.includes('left')) codes.push('SwapBack');
    if (fresh.includes('options')) codes.push('Pause');
    if (fresh.includes('create')) codes.push('KeyM');

    // In the menus: the D-pad or the left stick moves between buttons, Cross presses one.
    const menu = [];
    if (fresh.includes('cross')) menu.push('ok');
    if (fresh.includes('options')) menu.push('ok');
    const flick = this.flick(lx, ly);
    for (const [b, m] of [['up', 'up'], ['down', 'down'], ['left', 'up'], ['right', 'down']]) if (fresh.includes(b)) menu.push(m);
    if (flick) menu.push(flick);

    const used = now.size > 0 || Math.hypot(lx, ly) > 0.4 || r > 0.4;
    if (used) this.active = true;
    return { codes, menu, used };
  }
  /** The left stick pushed past halfway counts as one menu step, until it comes back. */
  flick(x, y) {
    if (Math.abs(y) < 0.5 && Math.abs(x) < 0.5) return (this.flicked = null);
    if (this.flicked) return null;
    this.flicked = Math.abs(y) >= Math.abs(x) ? (y < 0 ? 'up' : 'down') : x < 0 ? 'up' : 'down';
    return this.flicked;
  }
}

/** A short buzz in both motors, where the browser can do it (Chrome can, with a DualSense). */
export function rumble(pad, strength, ms = 160) {
  const v = pad?.vibrationActuator;
  if (!v || strength <= 0) return;
  const k = Math.min(1, strength);
  v.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: Math.min(1, k * 1.2) })?.catch?.(() => {});
}
