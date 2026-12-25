// Weapons and gear, and what he must do to get each one. A level's `pickups` can be:
//   ice      frozen in a block of ice that has to be smashed
//   carrier  carried by that kind of enemy, who drops it (`after`: only once he's past this z, `wave`: not before this wave)
//   air      floating off the end of a ramp; miss it and it waits at the next ramp in the list
//   roof     frozen into the roof of a cave until a roar shakes it loose
//   sunk     lying on the sea floor: he has to dive for it
// and otherwise just lies there. `last` is where a thing on a ride ends up if he never caught it.
import { courseX } from './slope.js';
import { DIVE, FIND } from './tuning.js';
import { bedHeight } from './plunge.js';
import { halfAt, pushOut, surfaceAt } from './world.js';

const ground = (sim, o) => (sim.level.kind === 'deep' ? DIVE.cruise - 1.65 : Math.max(-0.2, surfaceAt(sim.level, o.x, o.z).height));
const owned = (sim, o) => (o.gear === 'shades' ? sim.shades : o.gear === 'belt' ? sim.belt : o.gear ? false : sim.weapons.includes(o.weapon));
/** True while he can walk up to it and take it. */
export const loose = (o) => !o.ice && !o.roof && !o.air && !o.sunk;

export function placeFinds(sim) {
  const all = (sim.source.pickups ?? []).map((o, i) => ({ ...o, id: `w${i}` })).filter((o) => !owned(sim, o));
  // Spots on a ride are measured from the middle of the course.
  const across = sim.source.kind === 'slope' ? (o) => ({ ...o, x: o.x + courseX(sim.level, o.z) }) : (o) => o;
  sim.finds = all.filter((o) => o.carrier);
  sim.pickups = all.filter((o) => !o.carrier).map((o) => (o.air ? { ...o, spots: o.air, air: true, n: -1 } : across(o)));
  for (const o of sim.pickups) {
    if (o.air) nextSpot(sim, o);
    if (o.sunk) o.y = bedHeight(sim.level, o.x, o.z);
  }
  addCases(sim);
}

/** Solid ice round everything still frozen. The level is rebuilt after a fall, so this runs again then. */
export function addCases(sim) {
  sim.pickups.forEach((o, i) => {
    if (o.ice) sim.level.obstacles.push({ id: `case-${o.id}`, kind: 'case', find: o, x: o.x, z: o.z, r: FIND.caseR, w: 2.6, d: 2.6, y: ground(sim, o), h: 2.9, hp: FIND.caseHp, maxHp: FIND.caseHp });
  });
}

function nextSpot(sim, o) {
  const r = sim.level.ramps.find((q) => q.z === o.spots[o.n + 1]);
  o.n++;
  if (!r) return settle(sim, o);
  o.z = r.z - r.len - FIND.airOut;
  o.x = r.x + courseX(sim.level, o.z);
  o.y = sim.source.kind === 'ocean' ? FIND.airUp : surfaceAt(sim.level, o.x, o.z).height + FIND.airUp;
}
/** He never caught it: leave it on the ground before the boss. */
function settle(sim, o) {
  delete o.air;
  delete o.y;
  Object.assign(o, { x: o.last.x + courseX(sim.level, o.last.z), z: o.last.z });
}

/** A new enemy may turn out to be carrying something. */
export function giveFind(sim, e) {
  if (e.def.boss) return;
  const f = sim.finds.find((o) => o.carrier === e.type && !(e.z > o.after) && sim.wave >= (o.wave ?? 0) && !sim.enemies.some((q) => q.carries === o && q.hp > 0));
  if (f) e.carries = f;
}
/** He's beaten, and lets go of it. On a ride it flies to the bear, who can't stop. */
export function dropFind(sim, e) {
  const o = e.carries;
  if (!o) return;
  e.carries = null;
  sim.finds = sim.finds.filter((q) => q !== o);
  const half = halfAt(sim.level, e.z) - 1.5;
  const at = { ...o, x: sim.level.spawns ? e.x : Math.max(-half, Math.min(half, e.x)), z: e.z };
  pushOut(sim.level, at, 1);
  if (sim.encounter && sim.active) at.z = Math.max(at.z, sim.encounter.gateZ + 3);
  if (sim.player.riding) Object.assign(at, { fly: true, y: e.y + 2 });
  sim.pickups.push(at);
  sim.emit('drop', { x: at.x, y: e.y, z: at.z });
}

/** A roar brings down anything frozen into the roof nearby. */
export function shakeFinds(sim, x, z) {
  for (const o of sim.pickups) if (o.roof && !o.fall && Math.hypot(o.x - x, o.z - z) < FIND.shake) o.fall = 1e-6;
}

export function updateFinds(sim, dt) {
  const p = sim.player;
  for (const o of sim.pickups) {
    if (o.ice) {
      if (!sim.level.obstacles.some((b) => b.find === o)) o.ice = false;
    } else if (o.fall) {
      o.fall += dt;
      if (o.fall > FIND.fall) {
        o.roof = o.fall = 0;
        sim.emit('iceFall', { x: o.x, y: ground(sim, o), z: o.z });
      }
    } else if (o.air) {
      if (p.z < o.z - 7) nextSpot(sim, o);
      // Over the wave it hangs the same height above the water as the wave rolls under it.
      else if (sim.level.surf && o.air) o.y = surfaceAt(sim.level, o.x, o.z).height + FIND.airUp;
    } else if (o.fly) {
      const k = 1 - Math.exp(-7 * dt);
      o.x += p.vx * dt + (p.x - o.x) * k;
      o.z += p.vz * dt + (p.z - o.z) * k;
      o.y += (p.y + 1 - o.y) * k;
    }
    // Say what to do, once, when he comes near and has a moment to read.
    if ((o.ice || o.roof || o.sunk) && !o.told && !sim.active && Math.hypot(o.x - p.x, o.z - p.z) < FIND.hint) {
      o.told = true;
      sim.emit('hint', { how: o.ice ? 'ice' : o.sunk ? 'sunk' : 'roof' });
    }
  }
  if (!p.riding) return;
  // Nobody who was carrying it ever got beaten.
  for (const o of sim.finds)
    if (o.last && p.z < o.last.z + 40 && !sim.enemies.some((e) => e.carries === o && e.hp > 0)) {
      sim.finds = sim.finds.filter((q) => q !== o);
      settle(sim, o);
      sim.pickups.push(o);
    }
}

/** Near enough to take? */
export function reaches(p, o) {
  if (o.ice || o.roof) return false;
  if (o.air && p.y < o.y - 2) return false;
  if (o.sunk && !(p.under && p.y < o.y + 2.6)) return false;
  return Math.hypot(o.x - p.x, o.z - p.z) < (o.ride || o.air || p.riding ? 3 : 1.9);
}
