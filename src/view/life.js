// Small signs of life that every animal shares: weight on a spring, a wandering eye, a blink, a flinch.
import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp, step = THREE.MathUtils.smoothstep;

/** A weight on a spring: give `v` a knock, or move its target, and it overshoots and settles. */
export class Spring {
  constructor(k, c) {
    Object.assign(this, { k, c, x: 0, v: 0 });
  }
  step(dt, to = 0) {
    // In short steps: a slow frame must not throw it off to infinity.
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.v += ((to - this.x) * this.k - this.v * this.c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
/** How far shut the eyes are at `t`: a blink every few seconds, now and then two in a row. */
export function blinkAt(t) {
  const i = Math.floor(t / 3.7), at = 0.6 + hash(i) * 2.2, k = t - i * 3.7 - at;
  const one = (q) => (q > 0 && q < 0.2 ? Math.sin((q / 0.2) * Math.PI) ** 0.6 : 0);
  return Math.max(one(k), hash(i + 50) > 0.7 ? one(k - 0.28) : 0);
}

/** Looking about: he picks something, turns to it, holds it a while, and an ear flicks. */
export class Glances {
  constructor(seed = 0) {
    this.t = seed;
    this.out = { yaw: 0, pitch: 0, tilt: 0, flick: 0, side: 1 };
  }
  update(dt, k) {
    this.t += dt;
    const o = this.out, i = Math.floor(this.t / 2.3), q = this.t / 2.3 - i, e = 1 - Math.exp(-dt * 5);
    const away = hash(i) > 0.42 ? 1 : 0;
    o.yaw += ((hash(i + 9) - 0.5) * 1.15 * away * k - o.yaw) * e;
    o.pitch += ((hash(i + 17) - 0.6) * 0.32 * away * k - o.pitch) * e;
    o.tilt += ((hash(i + 23) - 0.5) * 0.3 * away * k - o.tilt) * e;
    o.side = hash(i + 31) > 0.5 ? 1 : -1;
    // Two quick flicks of one ear.
    const f = q - 0.3 - hash(i + 5) * 0.4;
    o.flick = hash(i + 3) > 0.45 && f > 0 && f < 0.12 ? Math.abs(Math.sin((f / 0.12) * Math.PI * 2)) : 0;
    return o;
  }
}

const ease = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // past the mark and back
/**
 * The body language every enemy shares, laid over its own animation and taken off again before the next frame:
 * leaning into turns, flinching from a blow, sinking into a landing, and springing up when it arrives.
 */
export class Life {
  constructor(big = false) {
    this.big = big;
    this.flinch = new Spring(big ? 170 : 240, big ? 17 : 13);
    this.squash = new Spring(260, 14);
    this.bank = 0;
    this.age = 0;
    this.dir = { x: 0, z: 1 };
    this.on = { x: 0, z: 0, sx: 1, sy: 1 };
  }
  /** A blow travelling (dx, dz). `power` 1 is an ordinary shot. */
  hit(dx, dz, power = 1) {
    const l = Math.hypot(dx, dz) || 1;
    this.dir = { x: dx / l, z: dz / l };
    this.flinch.v = Math.min(this.flinch.v + 3.4 * power, 7);
    this.squash.v = Math.min(this.squash.v + 1.8 * power, 4);
  }
  /** Undo last frame's: some animals set their own tilt and size every frame, and some never do. */
  off(group) {
    const o = this.on;
    group.rotation.x -= o.x;
    group.rotation.z -= o.z;
    group.scale.set(group.scale.x / o.sx, group.scale.y / o.sy, group.scale.z / o.sx);
    this.on = { x: 0, z: 0, sx: 1, sy: 1 };
  }
  lay(group, e, dt, { walks = true, pop = true } = {}) {
    if (dt <= 0) return;
    this.age += dt;
    const wasYaw = this.yaw ?? e.yaw, wasY = this.y ?? e.y;
    let d = e.yaw - wasYaw;
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    const vy = (e.y - wasY) / dt;
    this.yaw = e.yaw;
    this.y = e.y;
    if (walks) {
      const lean = clamp((-d / dt) * 0.05, -0.24, 0.24) * Math.min(1, (e.speed ?? 0) / 4) * (this.big ? 0.4 : 1);
      this.bank += (lean - this.bank) * (1 - Math.exp(-dt * 8));
      // It was falling, and now it isn't.
      if (this.vy < -3 && vy > -0.8) this.squash.v += Math.min(3.2, -this.vy * 0.28) * (this.big ? 0.5 : 1);
    }
    this.vy = vy;
    const f = this.flinch.step(dt) * (this.big ? 0.3 : 1), q = clamp(this.squash.step(dt), -0.12, 0.2) * (this.big ? 0.35 : 1);
    // The blow in its own space: tipped over away from it.
    const c = Math.cos(e.yaw), s = Math.sin(e.yaw), side = this.dir.x * c - this.dir.z * s, along = this.dir.x * s + this.dir.z * c;
    const grow = pop && this.age < 0.34 ? Math.max(0.3, ease(this.age / 0.34)) : 1;
    const o = (this.on = { x: along * f * 1.6, z: this.bank - side * f * 1.6, sx: (1 + q * 0.5) * grow, sy: (1 - q) * grow });
    group.rotation.x += o.x;
    group.rotation.z += o.z;
    group.scale.set(group.scale.x * o.sx, group.scale.y * o.sy, group.scale.z * o.sx);
  }
}

/** How a small enemy goes down: knocked off its feet, one bounce, and still. Height above the ground, and how far it has tipped (0..1). */
export function tumble(t) {
  const first = 0.46, up = t < first ? Math.sin((t / first) * Math.PI) * 0.75 : t < first + 0.24 ? Math.sin(((t - first) / 0.24) * Math.PI) * 0.14 : 0;
  return { up, tip: step(t, 0, first * 0.95) + (t > first ? Math.sin(Math.min(1, (t - first) / 0.4) * Math.PI * 2) * 0.05 : 0), down: t >= first };
}
