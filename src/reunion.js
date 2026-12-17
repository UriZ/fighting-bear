// The moment he gets home: the cubs run to him and he hugs them. Pure: no three.js, so it can be tested.
import { clamp, lerp, smoothstep } from './sim/math.js';

/** Where the cubs wait, measured from `home`. Far enough in that they have to run. */
export const SPOTS = [[-0.95, -5.4], [0.95, -6.1]];
/** Where each one ends up against his chest: to his side, and out in front of him. */
export const SLOTS = [[-0.33, 0.86], [0.35, 0.8]];
/** They see him, hesitate for a blink, then run. The smaller one sets off later. */
const NOTICE = [0.3, 0.5];
const SPEED = [5.4, 5];
const RAMP = 0.5; // seconds to reach full speed
const LEAP = 1.5; // the last stretch is a jump, this long
const HOP = 0.42;
/** Then he stands up with one on each arm, beside his face where we can see them, and swings round to us. */
export const TURN = -2;
export const PERCH = [[-0.8, 0.62, 0.98], [0.78, 0.62, 1.12]]; // to his side, in front, and up

/** Metres covered `t` seconds after setting off. */
const covered = (t, v) => (t < RAMP ? (v * t * t) / (2 * RAMP) : v * (t - RAMP / 2));
const needed = (d, v) => (d < (v * RAMP) / 2 ? Math.sqrt((2 * RAMP * d) / v) : d / v + RAMP / 2);

/** Which way he faces: towards where the cubs were waiting. */
export const facing = (p, home) => Math.atan2(home.x - p.x, home.z - 6 - p.z);

/**
 * Everyone's place `t` seconds after he gets home.
 * @param p where he is, @param yaw which way he faces, @param from where each cub was
 * @returns `open` arms wide, `sit` down on the snow, `wrap` arms closed, `lift` up with them, all 0 to 1,
 *   the `yaw` he has swung to, and per cub its place, `speed`, `hop` above the ground, how far he has lifted it `up`, and `hold`
 *   (0 to 1, clinging to him).
 */
export function reunion(t, p, yaw, from) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const cubs = from.map((a, i) => {
    const [side, out] = SLOTS[i];
    const to = { x: p.x + s * out + c * side, z: p.z + c * out - s * side };
    const dx = to.x - a.x, dz = to.z - a.z, far = Math.hypot(dx, dz);
    const run = t - NOTICE[i], arrive = NOTICE[i] + needed(far, SPEED[i]);
    const gone = run <= 0 ? 0 : Math.min(far, covered(run, SPEED[i]));
    const k = far > 1e-6 ? gone / far : 1, left = far - gone;
    const leap = Math.min(LEAP, far);
    const speed = run <= 0 || left <= 0 ? 0 : SPEED[i] * Math.min(1, run / RAMP);
    const j = leap > 0 ? clamp(1 - left / leap, 0, 1) : 1;
    return { x: a.x + dx * k, z: a.z + dz * k, yaw: Math.atan2(p.x - (a.x + dx * k), p.z - (a.z + dz * k)), speed, arrive, up: 0, hop: Math.sin(j * Math.PI) * HOP, leaping: j > 0 && j < 1, hold: smoothstep(arrive - 0.12, arrive + 0.22, t) };
  });
  const [first, last] = cubs.map((q) => q.arrive).sort((a, b) => a - b);
  // One arm's worth when the first lands, all the way round once both have.
  const wrap = 0.35 * smoothstep(first, first + 0.3, t) + 0.65 * smoothstep(last, last + 0.5, t);
  const open = smoothstep(0.1, 0.55, t) * (1 - wrap);
  const hugged = last + 0.5;
  const lift = smoothstep(hugged + 0.05, hugged + 0.85, t);
  const turned = yaw + TURN * smoothstep(hugged + 0.15, hugged + 1.7, t);
  if (lift > 0) {
    const s2 = Math.sin(turned), c2 = Math.cos(turned);
    cubs.forEach((q, i) => {
      const side = lerp(SLOTS[i][0], PERCH[i][0], lift), out = lerp(SLOTS[i][1], PERCH[i][1], lift);
      q.x = p.x + s2 * out + c2 * side;
      q.z = p.z + c2 * out - s2 * side;
      // Turned in across his chest, so that they aren't all back.
      q.yaw = Math.atan2(p.x - q.x, p.z - q.z) + Math.sign(side) * 0.75 * lift;
      q.up = PERCH[i][2] * lift;
    });
  }
  return { open, wrap, lift, yaw: turned, sit: smoothstep(0.25, 0.95, t) * (1 - lift), cubs, hugged };
}

/** Seconds from getting home to the "Home" screen: time to see the hug. */
export const REUNION_TIME = 7.2;
