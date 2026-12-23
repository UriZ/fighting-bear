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
 * crest runs straight across the sea, as far as you can see, at `angle` to the course: away to his right and on
 * ahead of him, so that the way he goes is down and across the face, as a surfer rides. In front of the crest the
 * face falls away, steep at the top and flattening out into the trough `face` ahead of it; behind it the back slopes
 * off over `back`. The lip pitches out from the crest and crashes down `lip` ahead of it. It rolls in at `speed`.
 * He rides it where the drop pulls him down the face just as fast as the wave lifts him back up: `ride` of the way
 * between the flat (0) and the top (1) in steepness. Distances here are square to the crest.
 */
export const SURF = { height: 30, face: 60, back: 26, lip: 10, speed: 16, ride: 0.6, angle: 0.6 };
const COS = Math.cos(SURF.angle), SIN = Math.sin(SURF.angle);
/** How far along the course the wave gets for a metre it rolls in. */
export const SURF_ALONG = 1 / COS;
/**
 * Where the crest is: the `z` where it crosses the middle of the sea (x = 0). The sim keeps `level.crest` as the wave
 * rolls in; before that it's out to sea behind the start.
 */
export const crestZ = (level) => level.crest ?? level.surf.from + 40;
/** How far ahead of the crest (x, z) is, square to it: 0 on the crest, the face in front, the back behind (< 0). */
export const crestDist = (level, x, z) => (crestZ(level) - z) * COS - x * SIN;
/** How far along the crest (x, z) is, to the right and ahead, from where it crosses the middle of the sea. */
export const alongCrest = (level, x, z) => x * COS - (z - crestZ(level)) * SIN;
/** A point `d` ahead of the crest and `w` along it (to the right and ahead), as [x, z]. */
export const wavePoint = (level, w, d) => [w * COS - d * SIN, crestZ(level) - w * SIN - d * COS];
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
function surfHeight(level, x, z) {
  const k = faceShape(crestDist(level, x, z));
  // Chop across the face.
  return profileHeight(level.profile, z) + waveSize(level, crestZ(level)) * k + 0.25 * Math.sin(z * 0.3 + x * 0.05) * k;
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
    const d = r.z - z, out = Math.abs(x - courseX(level, r.z) - r.x) - r.w / 2;
    if (d <= 0 || d > r.len + back || out > side) continue;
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
