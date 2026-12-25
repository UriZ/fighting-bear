// The avalanche: a wall of snow coming down the mountain behind him, ice crashing down onto the course ahead,
// and the slope splitting open in cracks he has to jump. Only on a level with `avalanche` set.
import { clamp } from './math.js';
import { SECTION, SURF, SURF_ALONG, alongCrest, courseX, crestDist, sectionAt, slopeHeight, waveSize } from './slope.js';
import { laneHalf } from './sea.js';
import { RIDE } from './tuning.js';

/**
 * `gap` is how far behind the wall settles while he rides well, `base` the speed it never drops below, so if he
 * brakes or crashes it catches him. Inside it (`reach`) he's knocked about: `damage` every `every` seconds.
 * Ice falls every `seracEvery` seconds, landing `seracTime` later where he'll be, `seracR` across.
 * White water at the foot of the wave does `washDamage`. Hit by
 * the wave, he's carried clear of it for `shove` seconds, and it leaves him alone for `mercy`. Down in a crack costs `crackDamage`, and he's thrown out the far side.
 */
export const AVA = {
  gap: 24, base: 17.5, pull: 0.55, reach: 2.5, damage: 16, every: 0.7,
  seracEvery: 2.3, seracTime: 1.5, seracR: 2.6, seracDamage: 9, crackDamage: 18,
  washDamage: 10, mercy: 2.4, shove: 1.1,
};

/** How far ahead of the crest he starts on the wave: about where he'll ride it. */
export const WAVE_START = 24;
/** Wake the mountain: the wall starts up behind him. */
export function startAvalanche(sim, behind = AVA.gap + 16) {
  // On the wave, `z` is where the lip comes crashing down, with the crest `SURF.lip` behind it, and he starts on
  // the face where he'll ride it.
  const L = sim.level;
  if (L.surf) {
    // The crest where it puts him `WAVE_START` down its face.
    L.crest = sim.player.z;
    L.crest += (WAVE_START - crestDist(L, sim.player.x, sim.player.z)) * SURF_ALONG;
    behind = L.crest - SURF.lip * SURF_ALONG - sim.player.z;
  }
  sim.avalanche = { z: sim.player.z + behind, v: AVA.base, on: true, hitT: 0, seracT: AVA.seracEvery, done: false };
  sim.seracs = [];
  sim.emit('rumble', { z: sim.avalanche.z });
}

/** The ice and cracks the view should draw. */
export const crackAt = (L, z) => (L.crevasses ?? []).find((c) => z <= c.z && z > c.z - c.w);

export function updateAvalanche(sim, dt) {
  const L = sim.level, p = sim.player, a = sim.avalanche;
  updateSeracs(sim, dt);
  if (!a?.on) return;
  const stop = L.avalanche.stop;
  if (L.surf) a.v = SURF.speed * SURF_ALONG;
  else if (p.riding) {
    // Settle `gap` behind him; never slower than `base`, so stopping is never safe.
    const d = a.z - p.z;
    a.v = Math.max(AVA.base, -p.vz + (d - AVA.gap) * AVA.pull);
  } else a.v = AVA.base;
  // It runs out on the flat at the bottom.
  if (a.z < stop + 60) a.v *= clamp((a.z - stop) / 60, 0.1, 1);
  a.z -= a.v * dt;
  if (L.surf) L.crest = a.z + SURF.lip * SURF_ALONG;
  if (a.z <= stop + 0.5 && !a.done) {
    a.done = true;
    a.on = false;
    sim.emit('settle', { z: a.z });
    return;
  }
  // Caught: tumbled forward in the snow.
  a.hitT = Math.max(0, a.hitT - dt);
  // (A wave only breaks once it's grown big, and steep enough for him to get away down it.)
  const sec = L.surf && sectionAt(L, alongCrest(L, p.x, p.z));
  if (sec) warnSection(sim, a);
  const caught = L.surf ? crestDist(L, p.x, p.z) < sec.lip + AVA.reach && waveSize(L, L.crest) > SURF.breaks : a.z - p.z < AVA.reach;
  // (Ducked right under, it all goes over his head.)
  if (caught && !p.under && a.hitT <= 0 && sim.phase === 'playing') {
    a.hitT = L.surf ? AVA.mercy : AVA.every;
    p.invuln = 0;
    sim.hurtPlayer(AVA.damage, { x: p.x, z: a.z + 5 });
    if (p.riding) p.vz = Math.min(p.vz, -RIDE.boostSpeed);
    // The lip knocks him down the face, which is off to his left.
    if (p.riding && L.surf) {
      p.vx = Math.min(p.vx, -9);
      p.shove = { dir: 1, t: AVA.shove };
    }
    sim.emit('buried', { x: p.x, z: p.z });
  }
  // Too low when the white water closes in at the foot of the wave: it knocks him back up the face.
  if (sec && p.riding && !p.under && sec.heap > 0.4 && a.hitT <= 0 && crestDist(L, p.x, p.z) > sec.foot && p.y < heapTop(L, p) && sim.phase === 'playing') {
    a.hitT = AVA.mercy;
    p.shove = { dir: -1, t: AVA.shove };
    p.invuln = 0;
    sim.hurtPlayer(AVA.washDamage, { x: p.x, z: p.z - 3 });
    p.vz = -RIDE.slowest;
    p.vx = Math.max(p.vx, 6);
    sim.emit('washed', { x: p.x, z: p.z });
  }
  // Ice breaking off the walls ahead, aimed at where he'll be.
  // (On the wave, not while it's shutting down on him: one thing at a time.)
  if (p.riding && p.z > L.rideEnd + 80 && !(sec && (sec.heap || sec.lip > SURF.lip))) {
    a.seracT -= dt;
    if (a.seracT <= 0) {
      a.seracT = AVA.seracEvery * (0.75 + sim.rng() * 0.5);
      const z = p.z + p.vz * AVA.seracTime;
      const mid = courseX(L, z), half = laneHalf(L, z) - AVA.seracR;
      const x = clamp(p.x + p.vx * AVA.seracTime * 0.5 + (sim.rng() - 0.5) * 7, mid - half, mid + half);
      const o = { id: sim.nextId++, x, z, t: 0, r: AVA.seracR, side: sim.rng() < 0.5 ? -1 : 1 };
      sim.seracs.push(o);
      sim.emit('serac', { id: o.id, x, z, r: o.r, time: AVA.seracTime });
    }
  }
}

/** Clear over the white water, in the air: it can't touch him. */
const heapTop = (L, p) => slopeHeight(L, p.x, p.z) + 1.2;
/** Tell him what the wave is about to do, once, as it starts running along towards him. */
function warnSection(sim, a) {
  const L = sim.level;
  const i = (L.surf.sections ?? []).findIndex((s) => L.crest <= s.z + SECTION.warn && L.crest > s.z);
  if (i < 0 || (a.section ?? -1) >= i || !sim.player.riding) return;
  a.section = i;
  sim.emit('section', { kind: L.surf.sections[i].kind, n: i });
}

function updateSeracs(sim, dt) {
  const p = sim.player;
  for (const o of sim.seracs ?? []) {
    o.t += dt;
    if (o.t < AVA.seracTime) continue;
    sim.emit('seracFall', { x: o.x, z: o.z, r: o.r });
    if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + p.radius && p.grounded) sim.hurtPlayer(AVA.seracDamage, o);
  }
  if (sim.seracs) sim.seracs = sim.seracs.filter((o) => o.t < AVA.seracTime);
}

/** On the board, over a crack and not in the air: down he goes, and is thrown out the far side. */
export function crackCheck(sim) {
  const p = sim.player, c = crackAt(sim.level, p.z);
  if (!c || !p.grounded || !p.riding) return;
  sim.hurtPlayer(AVA.crackDamage, { x: p.x, z: c.z + 2 });
  p.z = c.z - c.w - 1;
  p.vy = RIDE.pop;
  p.grounded = false;
  sim.emit('crevasse', { x: p.x, z: c.z - c.w / 2 });
}
