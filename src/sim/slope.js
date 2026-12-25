import { clamp, smoothstep } from './math.js';

/** Half-pipe cross-section: radius, lip position and how much its curve is flattened. */
export const PIPE = { r: 9, lip: 8.1, squash: 0.7 };
const pipeCurve = (u) => (PIPE.r - Math.sqrt(PIPE.r ** 2 - Math.min(u, PIPE.lip) ** 2)) * PIPE.squash;

/** Middle of the course at `z`; it winds between its straight ends. */
export function courseX(level, z) {
  const b = level.bend;
  if (!b) return 0;
  return Math.sin((z - b.from) / b.length) * b.size * smoothstep(b.from, b.from - 70, z) * smoothstep(b.to, b.to + 90, z);
}

/** How fully formed the half-pipe is at `z`, 0 to 1. */
export function pipeAt(level, z) {
  let k = 0;
  for (const p of level.pipes) k = Math.max(k, smoothstep(p.from, p.from - 16, z) * smoothstep(p.to, p.to + 16, z));
  return k;
}

function profileHeight(pts, z) {
  let i = 0;
  while (i < pts.length - 2 && z < pts[i + 1][0]) i++;
  const [z0, h0] = pts[i], [z1, h1] = pts[i + 1];
  const slope = (j) => {
    const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const w = z1 - z0, t = clamp((z - z0) / w, 0, 1), t2 = t * t, t3 = t2 * t;
  return h0 * (2 * t3 - 3 * t2 + 1) + slope(i) * w * (t3 - 2 * t2 + t) + h1 * (3 * t2 - 2 * t3) + slope(i + 1) * w * (t3 - t2);
}

/**
 * The giant wave, for a level with `surf`: a swell rolling in to the beach with him riding down its front. Its
 * crest runs across the sea, as far as you can see, at `angle` to the course: away to his right and on
 * ahead of him, so that the way he goes is down and across the face, as a surfer rides. In front of the crest the
 * face falls away, steep at the top and flattening out into the trough `face` ahead of it; behind it the back slopes
 * off over `back`. The lip pitches out from the crest and crashes down `lip` ahead of it. It rolls in at `speed`.
 * He rides it where the drop pulls him down the face just as fast as the wave lifts him back up: `ride` of the way
 * between the flat (0) and the top (1) in steepness. It doesn't break until it's `breaks` tall. Distances here are square to the crest where it's straight (see BOWL for how it bends).
 */
export const SURF = { height: 30, face: 60, back: 26, lip: 10, speed: 16, ride: 0.6, angle: 0.6, breaks: 18 };
const COS = Math.cos(SURF.angle), SIN = Math.sin(SURF.angle);
/** How far along the course the wave gets for a metre it rolls in. */
export const SURF_ALONG = 1 / COS;
/**
 * Where the crest is: the `z` where it crosses the middle of the sea (x = 0). The sim keeps `level.crest` as the wave
 * rolls in; before that it's out to sea behind the start.
 */
export const crestZ = (level) => level.crest ?? level.surf.from + 40;
/**
 * The wave closes in. Its crest is only straight where he rides (`flat` either side of `mid`); away to his right
 * and left it bends round and reaches out in front of him, like the ends of a horseshoe, `right` and `left` metres
 * ahead of the straight line at the most, over the next `turn` metres of crest. It starts out nearly straight and
 * draws in as he nears the beach, opening and closing again on the way every `pulse` metres or so, with smaller
 * kinks running along it all the time.
 */
export const BOWL = { mid: 16, flat: 20, turn: 110, right: 96, left: 70, pulse: 190, kink: 5, shoulder: 0.3 };
/** How far the wave has closed in with its crest at `c`: 0 a straight line, 1 the ends right round him. */
export function closing(level, c) {
  const { from, to } = level.surf, q = clamp((from - c) / (from - to), 0, 1);
  return smoothstep(0, 0.1, q) * (0.45 + 0.55 * q) * (0.8 - 0.2 * Math.cos(((c - from) / BOWL.pulse) * Math.PI * 2));
}
/** The crest's own bend: how far ahead of the straight line it is, `w` along it. */
const bowl = { level: null, c: 0, mid: 0, k: 0 };
export function crestBend(level, w) {
  const c = crestZ(level);
  // The same for every point of the wave, and there are thousands a frame.
  if (bowl.level !== level || bowl.c !== c) Object.assign(bowl, { level, c, mid: BOWL.mid + courseX(level, c - 28) * COS, k: closing(level, c) });
  const v = w - bowl.mid, out = Math.abs(v) - BOWL.flat;
  if (out <= 0) return 0;
  const { k } = bowl, t = Math.min(1, out / BOWL.turn);
  return k * ((v > 0 ? BOWL.right : BOWL.left) * t * t * (3 - 2 * t) + BOWL.kink * Math.min(1, out / 30) ** 2 * Math.sin(w * 0.06 + c * 0.035));
}
/** How far along the crest (x, z) is, to the right and ahead, from where it crosses the middle of the sea. */
export const alongCrest = (level, x, z) => x * COS - (z - crestZ(level)) * SIN;
/** How far ahead of the crest (x, z) is, the way the wave is rolling: 0 on the crest, the face in front, the back behind (< 0). */
export const crestDist = (level, x, z) => (crestZ(level) - z) * COS - x * SIN - crestBend(level, alongCrest(level, x, z));
/** A point `d` ahead of the crest and `w` along it (to the right and ahead), as [x, z]. */
export function wavePoint(level, w, d) {
  const s = d + crestBend(level, w);
  return [w * COS - s * SIN, crestZ(level) - w * SIN - s * COS];
}
/**
 * How tall the wave stands `w` along its crest, against where he rides (1): it heaves up taller where it bends round
 * him, and past that its shoulders slope down to `BOWL.shoulder` of the height, as the ends of a wave do.
 */
export function crestRise(level, w) {
  const out = Math.abs(w - BOWL.mid) - BOWL.flat - 10;
  if (out <= 0) return 1;
  const heave = smoothstep(0, 60, out) * (0.08 + 0.09 * Math.sin(w * 0.031 - crestZ(level) * 0.012));
  return (1 + heave) * (1 - (1 - BOWL.shoulder) * smoothstep(55, 210, out));
}
/** How tall the wave is with its crest at `c`, 0 to SURF.height: it builds after the start and runs out on the beach. */
export function waveSize(level, c) {
  const w = level.surf;
  return SURF.height * smoothstep(w.from, w.from - 90, c) * smoothstep(w.to, w.to + 220, c);
}
/** 0 on the flat to 1 at the crest, `d` ahead of the crest (behind it, `d` < 0). */
export function faceShape(d) {
  if (d < 0) return Math.exp(-((d / SURF.back) ** 2));
  return Math.max(0, 1 - d / SURF.face) ** 2.2;
}
/** How steep the face is `d` ahead of the crest: 1 at the top, 0 on the flat. */
export const faceSteep = (d) => (d < 0 ? 1 : Math.max(0, 1 - d / SURF.face) ** 1.2);
/**
 * Where the wave shuts down on him. As the crest gets to `z`, either the lip throws right out over the face (`drop`:
 * he has to be further down it than `reach`), or white water surges up from the foot of the wave (`climb`: he has to
 * be higher up it than `reach`). It holds for `hold` metres of the wave's run each side of `z`, building and dying
 * away over `ease`, and it doesn't come all at once: it starts far out to his right and runs along the wave to him,
 * `lag` metres of run behind for each metre along the crest, so he can see it coming. He's told `warn` metres before.
 */
export const SECTION = { hold: 17, ease: 24, lag: 0.3, warn: 68, foot: 76, heap: 5.5, heapFront: 5, heapBack: 20 };
const calm = { lip: SURF.lip, foot: SECTION.foot, heap: 0 };
/** How the wave stands `w` along its crest: how far out the `lip` lands, where the white water at its `foot` starts, and how high that is. */
export function sectionAt(level, w, c = crestZ(level)) {
  const list = level.surf.sections;
  if (!list?.length) return calm;
  const at = c - clamp(w - BOWL.mid, -70, 170) * SECTION.lag;
  for (const s of list) {
    const off = Math.abs(at - s.z);
    if (off >= SECTION.hold + SECTION.ease) continue;
    const k = smoothstep(SECTION.hold + SECTION.ease, SECTION.hold, off);
    return s.kind === 'drop'
      ? { lip: SURF.lip + (s.reach - SURF.lip) * k, foot: SECTION.foot, heap: 0 }
      : { lip: SURF.lip, foot: SECTION.foot + (s.reach - SECTION.foot) * k, heap: k };
  }
  return calm;
}
/** Height of the white water heaped at the foot of the wave, `d` ahead of the crest: steep towards him, trailing off away from him. */
export function heapHeight(sec, d) {
  if (!sec.heap) return 0;
  const u = d - sec.foot - SECTION.heapFront;
  const t = u < 0 ? -u / SECTION.heapFront : u / SECTION.heapBack;
  return t >= 1 ? 0 : SECTION.heap * sec.heap * (0.5 + 0.5 * Math.cos(Math.PI * t));
}
/** The roll of white water the lip throws up where it crashes down on the face: `height` tall, `back` and `front` of where it lands. */
export const ROLL = { height: 2.4, back: 6, front: 5 };
export function rollHeight(sec, d, size) {
  const u = d - sec.lip, t = u < 0 ? -u / ROLL.back : u / ROLL.front;
  return t >= 1 ? 0 : ROLL.height * smoothstep(SURF.breaks, SURF.breaks + 4, size) * (0.5 + 0.5 * Math.cos(Math.PI * t));
}
/** How lumpy the white water is: tumbling heaps, not a smooth roll. */
export const churn = (x, z) => 0.86 + 0.16 * Math.sin(x * 0.55 + z * 0.31) + 0.13 * Math.sin(x * 0.93 - z * 0.71 + 1.3) + 0.1 * Math.sin(z * 1.37 + x * 0.24);
/** The chop on the wave: long wrinkles running along it. */
export const chop = (x, z, k) => 0.25 * Math.sin(z * 0.3 + x * 0.05) * k;
/** The wave alone, above the sea: its face, chop, and the white water where the lip lands and at its foot. What he rides and what is drawn. */
export function waveHeight(level, x, z) {
  const size = waveSize(level, crestZ(level));
  if (size <= 0) return 0;
  const w = alongCrest(level, x, z), d = crestDist(level, x, z), k = faceShape(d);
  const sec = sectionAt(level, w);
  return size * crestRise(level, w) * k + chop(x, z, k) + ((heapHeight(sec, d) * size) / SURF.height + rollHeight(sec, d, size)) * churn(x, z);
}
function surfHeight(level, x, z) {
  return profileHeight(level.profile, z) + waveHeight(level, x, z);
}

/** Snow height without ramps: what the terrain mesh shows. */
export function snowHeight(level, x, z) {
  if (level.surf) return surfHeight(level, x, z);
  const u = Math.abs(x - courseX(level, z));
  const k = pipeAt(level, z);
  const side = Math.max(0, u - 15);
  const open = u < 15 ? 0.05 * Math.max(0, u - 8.5) ** 2 : 2.11 + side * 0.65;
  const pipe = pipeCurve(u) + Math.max(0, u - 12.5) * 0.5;
  const rugged = Math.min(1, side / 8) * (1.3 * Math.sin(x * 0.31 + z * 0.11) + 1.1 * Math.sin(z * 0.23 - x * 0.12));
  return profileHeight(level.profile, z) + (open * (1 - k) + pipe * k) + rugged - Math.max(0, u - 45) * 0.28;
}

/** On the wave a boil is a mound of water, not a box: how far past its edge it slopes away, at the sides and behind its top. */
export const BOIL_SIDE = 3.5, BOIL_BACK = 6;
/**
 * Height a ramp adds at a point: a kicker that curves up and ends in mid-air. On the wave it is a boil: the same
 * kicker up the middle, but its sides slope away, and behind its crest the water drops away at once (so he still
 * flies) and curves down smoothly into the face, as water would.
 */
export function rampLift(level, x, z) {
  const side = level.surf ? BOIL_SIDE : 0, back = level.surf ? BOIL_BACK : 0;
  let lift = 0;
  for (const r of level.ramps) {
    const d = r.z - z;
    if (d <= 0 || d > r.len + back) continue;
    const out = Math.abs(x - courseX(level, r.z) - r.x) - r.w / 2;
    if (out > side) continue;
    const t = d / r.len;
    const up = t <= 1 ? r.h * (0.35 * t + 0.65 * t * t) : r.h * (1 - (d - r.len) / back) ** 2;
    lift = Math.max(lift, out <= 0 ? up : up * (0.5 + 0.5 * Math.cos((Math.PI * out) / side)));
  }
  return lift;
}
/** Whether going from `z0` to `z` took him over the crest of a ramp: where he leaves it, even when the water behind slopes. */
export function overCrest(level, x, z0, z) {
  return level.ramps.some((r) => z0 >= r.z - r.len && z < r.z - r.len && Math.abs(x - courseX(level, r.z) - r.x) <= r.w / 2);
}
export const slopeHeight = (level, x, z) => snowHeight(level, x, z) + rampLift(level, x, z);
