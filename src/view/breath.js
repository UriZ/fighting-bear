// Breathing: the rhythm that moves a chest, opens a mouth a little, and clouds in the cold.
import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp, step = THREE.MathUtils.smoothstep;

/** How long a roar takes, and its parts in seconds: a breath in, the blast, and shaking it off. */
export const ROAR = { time: 1.5, inhale: 0.13, full: 0.24, close: 0.95 };

/** The shape of a roar `t` seconds in: `inhale` chest up and head back, `blast` everything thrown forward, `shake` the head after. */
export function roarShape(t) {
  if (!(t >= 0 && t < ROAR.time)) return { inhale: 0, blast: 0, shake: 0 };
  return {
    inhale: step(t, 0, ROAR.inhale * 0.75) * (1 - step(t, ROAR.inhale, ROAR.full)),
    blast: step(t, ROAR.inhale, ROAR.full) * (1 - step(t, ROAR.close - 0.15, ROAR.close + 0.25)),
    shake: step(t, ROAR.close, ROAR.close + 0.15) * (1 - step(t, ROAR.close + 0.2, ROAR.time)),
  };
}

/** Lungs. Slow and shallow at rest, deep and quick after running: he pants for a while when he stops. */
export class Lungs {
  constructor(offset = 0) {
    this.phase = offset;
    this.effort = 0;
    /** -1 empty to 1 full. */
    this.fill = 0;
    /** 0..1 while the air is going out. */
    this.out = 0;
    /** True on the frame a breath starts to come out. */
    this.puff = false;
  }
  update(dt, work) {
    // Quickly out of breath, slowly back.
    this.effort += (clamp(work, 0, 1) - this.effort) * (1 - Math.exp(-dt * (work > this.effort ? 0.9 : 0.28)));
    const was = this.phase;
    this.phase += dt * (0.3 + this.effort * 1.05);
    this.fill = Math.sin(this.phase * Math.PI * 2);
    const k = this.phase % 1;
    // Full at a quarter turn; out from there to three quarters.
    this.out = k > 0.27 && k < 0.7 ? Math.sin(((k - 0.27) / 0.43) * Math.PI) : 0;
    this.puff = Math.floor(was - 0.27) !== Math.floor(this.phase - 0.27);
    return this;
  }
}

const _d = new THREE.Vector3(), _p = new THREE.Vector3();
/** A cloud of breath out of a mouth at `at`, going `dir`. `k` how big a breath, `cold` how thick it hangs. */
export function breathe(puffs, at, dir, { k = 1, cold = 1, size = 1 } = {}) {
  if (cold <= 0) return;
  _d.copy(dir).setY(dir.y + 0.12);
  puffs.burst(at, 1, { wisp: true, color: '#f4f9ff', dir: _d, speed: (0.7 + k * 0.7) * size, cone: 0.16, up: 0.25, spread: 0.02 * size, size: 0.17 * size * (0.8 + k * 0.4), life: 1.1 + cold * 0.5, gravity: -0.35, drag: 1.7, alpha: 0.42 * cold * Math.min(1, 0.55 + k * 0.45), grow: 3.6 });
}
/** The blast of a roar, one frame of it: steam driven out hard, with flecks of spit in it. `tint` for a world where it carries dust. */
export function roarBreath(puffs, at, dir, k, { cold = 1, size = 1, tint = '#f6faff' } = {}) {
  const thick = 0.45 + 0.55 * cold;
  for (let i = 0; i < 3; i++)
    puffs.burst(_p.copy(at).addScaledVector(dir, i * 0.12 * size), 1, { wisp: true, color: tint, dir, speed: (6 + k * 4) * size, cone: 0.36, up: 1.1, spread: 0.05 * size, size: 0.26 * size, life: 1.3, gravity: -0.7, drag: 2.7, alpha: 0.4 * k * thick, grow: 6 });
  if (Math.random() < 0.5 * k) puffs.burst(at, 1, { color: '#ffffff', dir, speed: 7 * size, cone: 0.2, up: 1, spread: 0.05, size: 0.035 * size, life: 0.7, gravity: 9, drag: 0.8, alpha: 0.8 });
}
