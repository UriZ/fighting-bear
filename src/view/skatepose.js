// How he skates. Long low strides with the arms swinging across, one foot over the other round a bend, a crouch with the
// jets lit, a stop thrown sideways; and, when nobody's looking, arms out and a leg up behind him like a champion. Points
// are in his own space, standing: his left is +x, out of his chest is +z, y is up from the ice under his blades.
import { clamp, lerp, smoothstep } from '../sim/math.js';

const TAU = Math.PI * 2;
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const hold = (x) => clamp(x, 0, 1);
const layer = (base, ...over) => over.reduce((p, [q, k]) => (k > 0 ? mix(p, q, hold(k)) : p), base);
/** Up to 1 between `a` and `b`, and down again between `c` and `d`. */
const hump = (x, a, b, c, d) => smoothstep(a, b, x) * (1 - smoothstep(c, d, x));

/** How a jump of `turns` turns is held, `t` (0..1) of the way through it: how tightly he's wrapped, and how far open. */
export const spinShape = (t) => ({ wrap: hump(t, 0.06, 0.26, 0.78, 0.94), open: 1 - hump(t, 0.02, 0.2, 0.8, 0.98) });
/** A pirouette: first the leg flung out level, then everything drawn in and the arms going up, then out of it. */
export const twirlShape = (t) => ({ camel: hump(t, 0, 0.09, 0.3, 0.45), tall: hump(t, 0.32, 0.52, 0.8, 0.95), out: smoothstep(0.8, 0.97, t) });

/**
 * @param f stride (radians, 2π for a left and a right), drive 0..1 how hard he's pushing, speed 0..1, lean (rad, left is
 *   +), back 0..1 going backwards, stop -1..1 (which way he's thrown himself), turbo, glide, coast (rolling along, 0..1);
 *   spin (0..1 through a jump with turns in it) or -1, hop 0..1 through a plain one or -1, landed 0..1 fading after a
 *   landing; twirl (0..1) or -1; lace (0..1 through pulling them on) or -1; stick 0/1, wind 0..1, slap 0..1 through the
 *   follow-through or -1, look (rad) how far the aim is off his chest, fire, blast, cheer 0..1, hurt, t
 */
export function skatePose(f) {
  const { stride = 0, drive = 0, speed = 0, lean = 0, back = 0, stop = 0, turbo = 0, glide = 0, spin = -1, hop = -1, landed = 0, twirl = -1, lace = -1, stick = 0, wind = 0, slap = -1, look = 0, fire = 0, blast = 0, cheer = -1, t = 0 } = f;
  const air = spin >= 0 || hop >= 0, show = twirl >= 0 || spin >= 0, halt = Math.abs(stop), bend = Math.abs(lean), round = Math.sign(lean) || 1;
  const push = drive * (1 - turbo) * (1 - halt) * (air || show ? 0 : 1) * (1 - glide), over = push * smoothstep(0.24, 0.5, bend) * (1 - back), straight = push - over;
  const free = (1 - glide) * (1 - halt), low = 0.2 + 0.07 * speed;
  const hand = {}, foot = {}, pole = {}, flat = {}, out = {};
  const swing = Math.sin(stride);
  let curl = 0.3 + 0.1 * speed, sink = low, twist = -swing * 0.22 * straight, pitch = 0.02 + 0.05 * speed, roll = -swing * 0.09 * straight, shift = -swing * 0.13 * straight, tip = 0, yaw = 0, raise = 0;

  const S = spin >= 0 ? spinShape(spin) : null, W = twirl >= 0 ? twirlShape(twirl) : null;
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    // ── Legs ──
    // Each leg pushes out and back till it's straight, comes off the ice, and swings in again under him.
    const a = stride + (s > 0 ? 0 : Math.PI), ext = Math.max(0, Math.sin(a)) ** 1.4, up = Math.max(0, -Math.sin(2 * a)) * (Math.sin(a) > 0 ? 1 : 0);
    let q = [0.24 * s, 0.1, (s > 0 ? 0.1 : -0.08) * (1 - speed * 0.5)];
    q = layer(q, [[(0.13 + 0.8 * ext) * s, 0.1 + 0.32 * up, 0.16 - 0.82 * ext - 0.12 * up], straight * (1 - back)]);
    // Backwards: hips swinging, each foot carving a letter C.
    const c = Math.sin(a) * 0.5 + 0.5;
    q = layer(q, [[(0.2 + 0.42 * c) * s, 0.1, 0.32 * Math.cos(a)], push * back]);
    // Round a bend the outside foot steps right over the inside one, which pushes away underneath.
    const cross = Math.max(0, Math.sin(stride)) ** 1.3, step = Math.max(0, Math.sin(2 * stride)) * (Math.sin(stride) > 0 ? 1 : 0), outside = s !== round;
    q = layer(q, [outside ? [(0.42 - 1.0 * cross) * s, 0.1 + 0.34 * step, -0.05 + 0.5 * cross] : [(0.2 - 0.72 * cross) * s, 0.1, 0.12 - 0.62 * cross], over]);
    // Rolling through a bend: the inside foot leads.
    q = layer(q, [outside ? [0.42 * s, 0.1, -0.28] : [0.2 * s, 0.1, 0.42], (1 - push) * smoothstep(0.15, 0.45, bend) * free]);
    q = layer(q, [[0.19 * s, 0.1, s * 0.4], turbo]);
    // Thrown sideways: knees deep, both blades across the way he was going, and well out in front of him.
    q = layer(q, [[0.36 * s - stop * 0.24, 0.1, s * Math.sign(stop || 1) * 0.16 + 0.06], halt]);
    // One leg up behind, long, toe pointed; the other quite still.
    const held = Math.max(glide, landed);
    q = layer(q, [s > 0 ? [0.12, lerp(0.62, 1.66, glide), lerp(-1.12, -1.3, glide)] : [-0.05, 0.1, 0.1], held]);
    if (hop >= 0) q = layer(q, [s > 0 ? [0.16, 0.78, 1.25] : [-0.16, 0.86, -1.2], hump(hop, 0.05, 0.4, 0.62, 0.98)]);
    if (S) q = layer(q, [s > 0 ? [0.16, 0.5, -0.85] : [-0.14, 0.14, 0.16], S.open], [s > 0 ? [-0.03, 0.14, 0.13] : [0.02, 0.06, -0.06], S.wrap]);
    if (W) q = layer([0.14 * s, 0.1, 0], [s > 0 ? [0.4, 1.3, -1.3] : [-0.02, 0.1, 0.02], W.camel], [s > 0 ? [0.05, 0.62, 0.34] : [-0.03, 0.1, 0], W.tall], [s > 0 ? [0.3, 0.55, -1.0] : [-0.08, 0.1, 0.08], W.out]);
    if (lace >= 0) {
      // Sat down with his legs out, first one foot in his lap and then the other.
      const mine = s > 0 ? hump(lace, 0.04, 0.12, 0.42, 0.5) : hump(lace, 0.48, 0.56, 0.84, 0.92);
      q = layer([0.36 * s, 0.24, 1.02], [[0.24 * s, 0.82 + 0.03 * Math.sin(t * 17), 0.78], mine], [[0.22 * s, 0.1, 0.02], smoothstep(0.93, 1, lace)]);
    }
    if (cheer >= 0) q = layer(q, [s > 0 ? [0.34, 0.1, 0.62] : [-0.28, 0.16, -0.62], hump(cheer, 0, 0.12, 0.72, 1)]);
    foot[side] = q;
    const off = smoothstep(0.16, 0.42, q[1]);
    flat[side] = lace >= 0 ? 0.6 : air ? 0.15 : 1 - off;
    out[side] = s * (0.12 + 0.75 * ext * straight * (1 - back)) * (1 - over);

    // ── Arms ──
    // They swing right across him, against the legs.
    const go = -Math.sin(a) * s * s, fwd = Math.max(0, go), aft = Math.max(0, -go);
    let p = [0.82 * s, 1.16 + 0.03 * Math.sin(t * 2 + s), 0.3];
    p = layer(p, [[(0.82 - 0.62 * fwd + 0.42 * aft) * s, 1.16 + 0.3 * fwd + 0.16 * aft, 0.3 + 0.72 * fwd - 0.88 * aft], straight * (1 - back * 0.7)]);
    // Leaning hard, the inside hand goes down to the ice and the outside one up and away, to balance him.
    const lay = smoothstep(0.18, 0.62, bend);
    p = layer(p, [outside ? [1.34 * s, 1.92, -0.1] : [1.12 * s, 0.52, 0.42], lay * free]);
    p = layer(p, [[1.22 * s, 1.5 + 0.1 * Math.sin(t * 3 + s), 0.1], back * 0.55 * (1 - push)]);
    // Jets on: chest on his knees, arms laid back along his sides.
    p = layer(p, [[0.62 * s, 1.36, -0.92], turbo]);
    p = layer(p, [[1.3 * s, 1.5 + s * Math.sign(stop || 1) * 0.36, 0.3], halt]);
    p = layer(p, [[1.5 * s, lerp(1.7, 1.52, glide) + 0.05 * Math.sin(t * 1.6 + s), lerp(0.2, 0.5, glide) - (s > 0 ? 0.14 : 0)], held]);
    if (hop >= 0) p = layer(p, [[1.42 * s, 1.95, s * -0.3], hump(hop, 0.04, 0.35, 0.68, 0.98)]);
    if (S) p = layer(p, [[1.36 * s, 1.78, 0.28], S.open], [[0.2 * s, 1.36 + s * 0.09, 0.66], S.wrap]);
    if (W) p = layer([1.38 * s, 1.72, 0.2], [[1.44 * s, 1.5, 0.42], W.camel], [[0.16 * s, 3.06, 0.12], W.tall], [[1.46 * s, 1.84, -0.1], W.out]);
    if (lace >= 0) {
      const l = hump(lace, 0.04, 0.12, 0.42, 0.5), r = hump(lace, 0.48, 0.56, 0.84, 0.92), tug = Math.max(0, Math.sin(lace * 58)) * 0.17;
      p = layer([0.7 * s, 0.62, -0.3], [[0.24 + 0.17 * s, 1.0 + tug, 0.92 - tug * 0.5], l], [[-0.24 + 0.17 * s, 1.0 + tug, 0.92 - tug * 0.5], r], [[0.9 * s, 1.2, 0.3], smoothstep(0.92, 1, lace)]);
    }
    if (cheer >= 0) p = layer(p, [s < 0 ? [-0.62, 2.62 + 0.3 * Math.sin(t * 19), 0.42] : [1.02, 1.26, 0.1], hump(cheer, 0, 0.12, 0.72, 1)]);
    hand[side] = p;
    pole[side] = [s, -0.35, -0.6];
  }

  // ── With a stick in his paws ──
  // Left hand at the top of it, right hand half-way down; the blade is wherever the two of them point.
  const hold2 = stick * (1 - glide * 0.9) * (1 - landed * 0.7) * (show || lace >= 0 || cheer >= 0 ? 0 : 1);
  if (hold2 > 0) {
    // On the move he plays the puck from side to side, without looking.
    const dangle = Math.sin(t * 5.2) * (0.5 + 0.5 * speed) * (1 - wind);
    let L = [0.24 + dangle * 0.05, 1.12, 0.62 - turbo * 0.1], R = [-0.2 + dangle * 0.2, 0.66, 0.96];
    if (wind > 0) {
      const k = smoothstep(0, 1, wind);
      (L = mix(L, [-0.3, 1.34, 0.6], k)), (R = mix(R, [-0.98, 1.72, 0.0], k));
      twist -= 0.62 * k;
      sink += 0.1 * k;
      foot.L = mix(foot.L, [0.3, 0.1, 0.5], k * (1 - push * 0.6));
      foot.R = mix(foot.R, [-0.38, 0.1, -0.34], k * (1 - push * 0.6));
    }
    if (slap >= 0) {
      // Down, through it, and up over his other shoulder.
      const hit = 1 - smoothstep(0, 0.16, slap), high = hump(slap, 0.08, 0.38, 0.62, 1);
      (L = mix(L, [0.02, 1.02, 0.7], hit)), (R = mix(R, [-0.32, 0.6, 0.98], hit));
      (L = mix(L, [0.56, 1.16, 0.42], high)), (R = mix(R, [0.5, 1.6, 0.86], high));
      twist += 0.6 * high - 0.1 * hit;
      foot.R = mix(foot.R, [-0.3, 0.55, -0.95], high * (1 - push));
      flat.R *= 1 - high * 0.8;
      foot.L = mix(foot.L, [0.08, 0.1, 0.28], high * (1 - push));
    }
    hand.L = mix(hand.L, L, hold2);
    hand.R = mix(hand.R, R, hold2);
    curl += 0.1 * hold2;
  }

  // ── The rest of him ──
  curl = lerp(curl, 0.82, turbo);
  sink = lerp(sink, 0.44, turbo);
  sink += 0.1 * smoothstep(0.2, 0.6, bend) * free;
  if (halt) (curl = lerp(curl, 0.34, halt)), (sink = lerp(sink, 0.38, halt)), (tip = -stop * 0.42);
  curl = lerp(curl, 0.12, back * 0.8);
  // Chest down as the leg goes up, all one line from his heel to his nose.
  curl = lerp(curl, 0.88, glide);
  sink = lerp(sink, 0.04, glide);
  pitch = lerp(pitch, 0.12, glide);
  (curl = lerp(curl, 0.16, landed)), (sink = lerp(sink, 0.3, landed));
  if (hop >= 0) (curl = lerp(curl, 0.02, hump(hop, 0, 0.3, 0.7, 1))), (sink = 0.02);
  if (S) (curl = lerp(0.1, -0.04, S.wrap)), (sink = 0), (pitch = 0), (roll = -0.05 * S.wrap);
  if (W) (curl = 0.72 * W.camel - 0.08 * W.tall + 0.1 * W.out), (sink = 0.06 + 0.06 * W.camel), (pitch = 0), (roll = 0);
  if (lace >= 0) {
    const on = smoothstep(0.92, 1, lace);
    (curl = lerp(0.34 + 0.06 * Math.sin(lace * 58), 0.3, on)), (sink = lerp(0.68, 0.2, on)), (pitch = 0);
  }
  if (cheer >= 0) {
    const k = hump(cheer, 0, 0.12, 0.72, 1);
    (sink = lerp(sink, 0.5, k)), (curl = lerp(curl, -0.12, k)), (raise = 0.3 * k);
  }
  twist += clamp(look, -1.3, 1.3) * 0.62 * (show || lace >= 0 ? 0 : 1);
  const still = show ? 0 : 1;
  return {
    hand, foot, pole, flat, out, pitch, bank: 0,
    /** Leaning into the bend from the blades up; and how far over the foot he's standing on. */
    roll: -lean * still + roll + tip, shift, yaw,
    bend: [curl, clamp(lean, -0.8, 0.8) * -0.3 * still, 0],
    twist, lift: pitch + curl * 0.3 + raise - (W ? 0.45 * W.tall : 0) * -1 - (lace >= 0 ? 0.75 : 0) - 0.05,
    /** His eyes stay level, however far over he is. */
    level: clamp((lean * -0.8 + tip) * 0.8, -0.6, 0.6) * still,
    sink, kneel: 0,
  };
}
export { TAU };
