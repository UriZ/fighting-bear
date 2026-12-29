// How he flies with a jet on each paw: where every limb goes, and how hard its jet burns, for whatever he is asked to do.
// To go one way a jet has to blow the other way, so the arm on the outside of a turn swings out and pushes, the legs
// swing like a rudder, and to climb everything pushes down. Points are in his own space, standing: y runs up his body,
// so when he lies flat in the air that is forwards, and z, out of his chest, is down. His left is +x.
import { clamp, lerp, smoothstep } from '../sim/math.js';
import { JETS } from '../sim/tuning.js';

const ease = (x) => smoothstep(0, 1, x);
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const hold = (x) => clamp(x, 0, 1);

/** One limb, as an amount of each pose laid over the last. */
const layer = (base, ...over) => over.reduce((p, [q, k]) => (k > 0 ? mix(p, q, hold(k)) : p), base);

/**
 * @param f hover 0..1, sx/sy the stick (right, up), boost/punch 0..1, roll 0..1 through a corkscrew and `rollDir`, brake
 *   0..1, fire/blast how far the right/left arm is out shooting, burn the engine as a whole, land 0..1 coming down and
 *   `kneel` 0..1 once he's down, suit 0..1 standing in it before lift-off, tumble 0..1 knocked out of the air, forth how fast he goes forwards in a fight, t time.
 */
export function jetPose(f) {
  const { hover: h = 0, sx = 0, sy = 0, boost = 0, punch = 0, roll = 0, rollDir = 1, fire = 0, blast = 0, burn = 0.7, land = 0, kneel = 0, suit = 0, forth = 0, tumble = 0, t = 0 } = f;
  const up = Math.max(0, sy), down = Math.max(0, -sy), c = 1 - h, calm = (1 - punch) * (1 - suit) * (1 - kneel);
  const spin = roll > 0 ? Math.sin(Math.PI * roll) : 0, flare = land * (1 - kneel);
  const hand = {}, foot = {}, jet = {}, pole = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    // Turning right (sx > 0), his left is the outside.
    const out = Math.max(0, s * sx), inn = Math.max(0, -s * sx), wob = Math.sin(t * 2.3 + s * 1.7) * 0.05, wob2 = Math.sin(t * 3.1 + s) * 0.04;
    // Flat out: arms swept back in a wide V, hands off his hips.
    const cruise = layer([0.98 * s, 1.02 + wob, -0.1],
      [[0.86 * s, 1.24, 0.8], up * 0.95],              // push down
      [[0.72 * s, 0.94, -0.42], down * 0.95],          // pinned, blowing up
      [[1.5 * s, 1.78, -0.12], out * 0.95],            // straight out, blowing sideways
      [[0.66 * s, 1.02, 0.3], inn * 0.9],              // tucked in
      [[0.74 * s, 0.9, -0.12], boost * 0.9]);
    // Hanging in the air: arms out and down, like holding himself up on two ropes.
    const hang = layer([1.18 * s, 1.24 + wob, 0.2 + wob2],
      [[0.78 * s, 0.86, 0.16], up],
      [[1.42 * s, 2.24, -0.05], down * 0.95],          // arms up, falling
      [[1.52 * s, 1.84, 0.02], out * 0.95],
      [[0.7 * s, 0.95, 0.1], inn * 0.85],
      [[1.0 * s, 1.2, -0.5], hold(forth / 14) * (1 - out)],
      [[0.95 * s, 1.35, 0.95], hold(-forth / 14) * (1 - out)]);
    let p = mix(cruise, hang, h);
    // Into the corkscrew arms wide, through it wrapped tight, out of it wide again to stop.
    if (roll > 0) p = layer(p, [[1.46 * s, 1.7, 0], hold(1 - spin * 1.7)], [[0.44 * s, 1.18, 0.62], spin * 1.1]);
    p = layer(p, [[0.86 * s, 1.12, 0.62], flare * 0.85]);
    // Rocket punch: right fist out in front, the other arm full power behind.
    p = layer(p, [s < 0 ? [-0.36, 2.9, 0.26] : [0.8, 0.92, -0.28], punch]);
    // Standing in it, waiting for the jets to bite: arms held away from his sides, braced and shaking.
    p = layer(p, [[(1.06 + suit * burn * 0.04 * Math.sin(t * 47 + s)) * s, 1.12, 0.22], suit]);
    // Down on one knee: left fist on the snow, right arm flung up behind.
    p = layer(p, [s > 0 ? [0.5, 0.42, 1.05] : [-1.24, 2.02, -0.42], kneel]);
    // Knocked spinning: everything flung out, windmilling.
    if (tumble > 0) p = layer(p, [[1.45 * s, 2.0 + 0.55 * Math.sin(t * 13 + s * 1.6), 0.15 + 0.6 * Math.cos(t * 13 + s * 1.6)], tumble]);
    hand[side] = p;
    // Elbows out to the side and a little back, whichever way he's lying.
    pole[side] = [s, -0.1 - 0.4 * h, -0.5 + 0.2 * h];

    const swing = -sx * c * 0.5 + sx * h * 0.62; // flat: a rudder; upright: blowing him along
    const legs = layer([0.32 * s + swing, 0.13 + s * 0.03 + wob2, -0.14 + s * 0.05 + wob],
      [[0.36 * s + swing, 0.3, 0.42 + s * 0.06], up * 0.85],
      [[0.27 * s + swing, 0.26, -0.55 + s * 0.05], down * 0.95],
      [[0.2 * s + swing * 0.4, 0.11, -0.08], boost * 0.9]);
    const stand = layer([0.42 * s + swing, 0.2 + (s > 0 ? 0.2 : 0) + wob2, (s > 0 ? -0.24 : 0.06) + wob],
      [[0.26 * s + swing, 0.12, -0.04], up],
      [[0.5 * s + swing, 0.5, 0.26 + s * 0.08], down * 0.9],
      [[0.4 * s, 0.26, -0.5], hold(forth / 14)],
      [[0.4 * s, 0.3, 0.55], hold(-forth / 14)]);
    let q = mix(legs, stand, h);
    if (roll > 0) q = layer(q, [[0.16 * s, 0.12, s * 0.06], spin]);
    q = layer(q, [[0.36 * s, 0.26, 0.4 + s * 0.12], flare * 0.9], [[0.17 * s, 0.1, -0.06 + s * 0.05], punch], [[0.44 * s, 0.14, 0.03], suit], [s > 0 ? [0.46, 0.14, 0.52] : [-0.42, 0.2, -0.5], kneel]);
    if (tumble > 0) q = layer(q, [[0.6 * s, 0.42, 0.55 * Math.sin(t * 11 + s * 1.5)], tumble]);
    foot[side] = q;

    // Whoever pushes hardest burns brightest. An arm that's busy shooting shuts its jet, and the rest make up for it.
    const busy = s < 0 ? fire : blast, other = s < 0 ? blast : fire;
    const flick = 1 + 0.06 * Math.sin(t * 31 + s * 2) + 0.05 * Math.sin(t * 53 + s);
    const push = 1 + (0.75 * out - 0.6 * inn + 0.35 * up - 0.35 * down) * calm;
    jet[`arm${side}`] = Math.max(0, burn * push * flick * (1 - 0.92 * Math.max(busy, s < 0 ? punch : 0)) * (1 + 0.3 * other) * (1 - kneel));
    jet[`leg${side}`] = Math.max(0, burn * (1.08 + (0.3 * up - 0.3 * down + 0.2 * out) * calm + 0.25 * Math.max(busy, other)) * flick * (1 - kneel));
  }
  // His whole body: `pitch` from standing (0) to flat (about 1.35), `bank` into the turn.
  const flat = lerp(1.24 - 0.2 * up + 0.12 * down + 0.1 * boost, 0.16 + clamp(forth, -14, 14) * 0.028 + 0.06 * down, h);
  const pitch = lerp(lerp(lerp(flat, 1.46, punch), lerp(0.1, -0.24, flare), Math.max(land, suit)), 0.34, kneel);
  const bank = (sx * lerp(0.72, 0.4, h) + 0.02 * Math.sin(t * 1.3)) * calm * (1 - land) + (roll > 0 ? rollDir * Math.PI * 2 * smooth(roll) : 0);
  return {
    hand, foot, jet, pole, pitch, bank,
    /** Bends down his back: hips against chest, sideways into the turn and back against the climb. */
    bend: [(-0.16 * c - 0.1 * up + 0.12 * down) * calm + 0.42 * kneel, sx * 0.2 * calm, -sx * lerp(0.12, 0.2, h) * calm],
    twist: 0.32 * fire * h - 0.32 * blast * h - 0.36 * punch,
    /** How far he has to lift his head to see where he's going. */
    lift: pitch - 0.14 - 0.22 * up + 0.16 * down,
    /** How much of the bank he takes back with his neck, to keep the horizon level. */
    level: roll > 0 ? 0 : clamp(bank * 0.55, -0.5, 0.5),
    sink: 0.52 * kneel, kneel,
  };
}
const smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10);

/** 0..1 through each stage of getting off the ground, from `p.takeoff`. */
export const suitStage = (takeoff) => ({
  suit: 1 - ease((takeoff - JETS.suit) / (JETS.lift * 0.45)),
  lit: hold((takeoff - JETS.catch) / 0.25),
});

/** A weight on a spring: limbs swing past where they're going and come back. */
export class Follow {
  constructor(k = 95, d = 13) {
    Object.assign(this, { k, d, x: null, v: [0, 0, 0] });
  }
  step(to, dt, stiff = 1) {
    if (!this.x) return (this.x = [...to]);
    // Small steps, so a slow frame can't throw it off.
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      for (let i = 0; i < 3; i++) {
        this.v[i] += ((to[i] - this.x[i]) * this.k * stiff - this.v[i] * this.d * Math.sqrt(stiff)) * h;
        this.x[i] += this.v[i] * h;
      }
    }
    return this.x;
  }
}
