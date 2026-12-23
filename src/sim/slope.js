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
 * The giant wave, for a level with `surf`: a face across the course that rises from the trough on the left
 * (`trough`, across from the middle of the course) to the crest on the right (`crest`, `height` tall), and drops
 * away behind it. It builds up after the start (`from`) and runs out on the beach (`to`).
 */
export const SURF = { height: 30, trough: -32, crest: 46, back: 11 };
/** How tall the wave is at `z`, 0 to SURF.height. */
export function waveSize(level, z) {
  const w = level.surf;
  return SURF.height * smoothstep(w.from, w.from - 90, z) * smoothstep(w.to, w.to + 220, z);
}
/** 0 in the trough to 1 at the crest, for `u` across from the middle of the course. */
export function faceShape(u) {
  if (u > SURF.crest) return Math.exp(-(((u - SURF.crest) / SURF.back) ** 2));
  return clamp((u - SURF.trough) / (SURF.crest - SURF.trough), 0, 1) ** 2.2;
}
function surfHeight(level, x, z) {
  const u = x - courseX(level, z), k = faceShape(u);
  // Long ripples running down the face.
  return profileHeight(level.profile, z) + waveSize(level, z) * k + 0.25 * Math.sin(z * 0.3 + u * 0.05) * k;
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
