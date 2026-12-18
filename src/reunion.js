// The moment he gets home: the cubs run to him and he hugs them. Pure: no three.js, so it can be tested.
import { clamp, lerp, smoothstep } from './sim/math.js';

/**
 * The family, oldest first. `size` against their father, `head` how big it is for the body (the younger, the
 * bigger), `spot` where each waits, measured from `home` and far enough in that they have to run, `notice` when it
 * sets off and how fast it runs, `slot` where it ends up against him while he sits (to his side, out in front),
 * and `perch` where it is once he stands (to his side, out in front, and how far up he has lifted it).
 * The two older ones hug him from either side; the baby he picks up.
 */
export const CUBS = [
  { name: 'sister', size: 0.5, head: 1.2, spot: [-1.05, -5.2], notice: 0.25, speed: 5.6, hop: 0.42, slot: [-0.55, 0.95], perch: [-1.02, 0.28, 0] },
  { name: 'brother', size: 0.4, head: 1.3, spot: [1, -5.5], notice: 0.4, speed: 5, hop: 0.4, slot: [0.52, 0.9], perch: [1.0, 0.3, 0] },
  { name: 'baby', size: 0.29, head: 1.5, spot: [0.05, -6.4], notice: 0.6, speed: 3.6, hop: 0.26, slot: [0, 1.08], perch: [0.08, 1.0, 1.16] },
];
export const SPOTS = CUBS.map((c) => c.spot);
export const SLOTS = CUBS.map((c) => c.slot);
export const PERCH = CUBS.map((c) => c.perch);
const RAMP = 0.5; // seconds to reach full speed
const LEAP = 1.5; // the last stretch is a jump, this long
/** Then he stands up with the baby in his arms and swings round to us, the other two going round with him. */
export const TURN = -2;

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
    const { notice, speed: v, hop } = CUBS[i];
    const run = t - notice, arrive = notice + needed(far, v);
    const gone = run <= 0 ? 0 : Math.min(far, covered(run, v));
    const k = far > 1e-6 ? gone / far : 1, left = far - gone;
    const leap = Math.min(LEAP, far);
    const speed = run <= 0 || left <= 0 ? 0 : v * Math.min(1, run / RAMP);
    const j = leap > 0 ? clamp(1 - left / leap, 0, 1) : 1;
    return { x: a.x + dx * k, z: a.z + dz * k, yaw: Math.atan2(p.x - (a.x + dx * k), p.z - (a.z + dz * k)), speed, arrive, up: 0, hop: Math.sin(j * Math.PI) * hop, leaping: j > 0 && j < 1, hold: smoothstep(arrive - 0.12, arrive + 0.22, t) };
  });
  const when = cubs.map((q) => q.arrive).sort((a, b) => a - b), first = when[0], last = when.at(-1);
  // One arm's worth when the first lands, all the way round once they all have.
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
      q.up = PERCH[i][2] * lift;
      // Turned half towards us, so that we don't just see backs.
      q.yaw = Math.atan2(p.x - q.x, p.z - q.z) + (Math.sign(side) || 1) * (q.up ? 1.1 : 0.75) * lift;
    });
  }
  return { open, wrap, lift, yaw: turned, sit: smoothstep(0.25, 0.95, t) * (1 - lift), cubs, hugged };
}

/** Seconds from getting home to the "Home" screen: time to see the hug. */
export const REUNION_TIME = 7.8;
