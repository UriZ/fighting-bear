// When the cubs call "Papa!" and how far away it sounds. Pure: no WebAudio, no three.js.
const FIRST = [4, 7], GAP = [12, 25], ANSWER = [1.5, 2.4];
export const ROAR_QUIET = 2.4; // the roar and its echo
export const CUBS = 3; // big sister, brother, baby
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** How a call from `home` sounds to a bear at `p`: `near` runs from 0 at `start` to 1 at home. */
export function heard(p, home, start) {
  const dx = home.x - p.x, dz = home.z - p.z;
  const far = Math.hypot(home.x - start.x, home.z - start.z);
  const d = Math.hypot(dx, dz);
  const near = clamp(1 - d / far);
  return {
    near,
    gain: 0.16 * 5 ** near,
    cut: 2100 * 4.2 ** near,
    wet: 0.9 - 0.75 * near,
    // The camera always faces home, so right on screen is +x. Widened, or it would be inaudible from afar.
    pan: clamp((dx / Math.max(d, 6)) * 2.5, -0.8, 0.8),
  };
}

export class Calls {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.reset();
  }
  between([lo, hi]) {
    return lo + (hi - lo) * this.rng();
  }
  reset() {
    this.wait = this.between(FIRST);
    this.quiet = 0;
    this.queue = []; // answers and victory shouts: { in, cub, happy }
  }
  roar() {
    this.quiet = ROAR_QUIET;
  }
  win() {
    this.queue = [0.35, 0.6, 0.9, 2.1, 2.35, 2.6].map((t, i) => ({ in: t, cub: [0, 1, 2, 1, 0, 2][i], happy: true }));
  }
  /** Advance by `dt` seconds; returns the calls that start now. Only call while the game runs. */
  update(dt, phase) {
    if (phase === 'dead') {
      this.queue = [];
      return [];
    }
    // Timers hold during a roar, so a delayed call and its answer keep their spacing.
    if (this.quiet > 0) {
      this.quiet -= dt;
      return [];
    }
    const due = [];
    if (phase === 'playing' && (this.wait -= dt) <= 0) {
      const cub = Math.min(CUBS - 1, Math.floor(this.rng() * CUBS));
      due.push({ cub, happy: false });
      // Answered by one of the others.
      if (this.rng() < 0.4) this.queue.push({ in: this.between(ANSWER), cub: (cub + 1 + (this.rng() < 0.5 ? 0 : 1)) % CUBS, happy: false });
      this.wait = this.between(GAP);
    }
    this.queue = this.queue.filter((q) => {
      if ((q.in -= dt) > 0) return true;
      due.push({ cub: q.cub, happy: q.happy });
      return false;
    });
    return due;
  }
}
