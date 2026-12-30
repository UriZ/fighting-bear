import { approach, clamp, smoothstep } from './math.js';
import { courseX } from './slope.js';
import { laneHalf } from './sea.js';
import { CARVE, RIDE } from './tuning.js';

/** Whether the board carves here: on snow, out of the half-pipe. (Water has its own ways, in ride.js.) */
export const carves = (L, pipe) => L.kind === 'slope' && !L.surf && pipe <= 0.5;

/** Off the snow, or on something else: the edge lets go. */
export function letGo(p, dt) {
  p.edge = approach(p.edge ?? 0, 0, 4 * dt);
  p.load = approach(p.load ?? 0, 0, 2 * dt);
  p.skid = approach(p.skid ?? 0, 0, 5 * dt);
  p.linkT = Math.max(0, (p.linkT ?? 0) - dt);
}

/**
 * One step on the snow. The board has a direction, `a` off straight down, and only ever goes where it points: across the
 * hill the fall line pulls less, so turning costs speed. A turn held hard loads the board up (`load`), and coming out of
 * it springs him on; one turn after another links up. Up tucks: fast, but he can't turn as tight. Down throws the board
 * sideways (`skid`) until he has almost stopped, and with a direction held it is a slash.
 */
export function carveSnow(sim, dt, mx, mz, drift) {
  const p = sim.player, C = CARVE;
  const tuck = clamp(-mz, 0, 1), brake = smoothstep(0.15, 0.8, mz), boost = p.boost > 0;
  p.tuck = tuck;
  let side = p.vx - drift, s = Math.hypot(side, p.vz), a = Math.atan2(side, Math.max(0.01, -p.vz));

  // Pressed right out against the bank there is no turning further into it.
  const u = p.x + side * 0.25 - courseX(sim.level, p.z), half = laneHalf(sim.level, p.z);
  const room = mx * u > 0 ? smoothstep(half, half - 3.5, Math.abs(u)) : 1;
  const steer = mx * room;
  p.edge = (p.edge ?? 0) + (steer - (p.edge ?? 0)) * (1 - Math.exp(-C.bite * dt));

  // Hard over, and moving: the board bends and stores it up.
  const hard = Math.abs(p.edge) > 0.55 && s > 11 && !brake;
  const was = Math.sign(p.loadSide ?? 0), now = Math.sign(p.edge);
  p.linkT = Math.max(0, (p.linkT ?? 0) - dt);
  if (hard && (was === now || !(p.load > 0))) {
    p.loadSide = now;
    p.load = Math.min(1, (p.load ?? 0) + dt / C.loadTime);
  } else if (p.load > C.least && was && (mx * was < 0.25 || room < 0.3) && !brake) {
    // Let go, or thrown over to the other edge: it springs back.
    p.links = p.linkT > 0 && p.lastSide === -was ? (p.links ?? 0) + 1 : 1;
    p.lastSide = was;
    p.linkT = C.linkTime;
    const power = p.load;
    s = Math.max(s, Math.min(C.top, s + C.spring * power));
    p.load = 0;
    sim.emit('carve', { side: was, power, links: p.links });
    if (p.links >= 3) sim.score += C.points * p.links;
  } else if (!hard) p.load = approach(p.load ?? 0, 0, 2.5 * dt);

  const most = boost ? C.angleFast : C.angle + (C.angleFast - C.angle) * tuck + (C.angleSlash - C.angle) * brake;
  const grip = C.grip + (C.gripFast - C.grip) * tuck + C.gripBrake * brake;
  a += (steer * most - a) * (1 - Math.exp(-grip * dt));

  const free = boost ? RIDE.boostSpeed : RIDE.cruise + (C.tuck - RIDE.cruise) * tuck;
  const top = brake > 0.05 ? free + (C.stop - free) * brake : free * (1 - C.across * (1 - Math.cos(a)));
  if (s < top) s = Math.min(top, s + (boost ? 24 : RIDE.push + C.tuckPush * tuck) * dt);
  else s = approach(s, top, (C.coast + C.scrub * Math.abs(p.edge) * (1 - tuck * 0.6) + (C.brake - C.coast) * brake) * dt);

  // Sideways on to the hill: whichever way he is turning, or was turning last.
  if (Math.abs(p.edge) > 0.2) p.skidSide = Math.sign(p.edge);
  p.skid = (p.skid ?? 0) + (brake * smoothstep(1, 7, s) - (p.skid ?? 0)) * (1 - Math.exp(-9 * dt));

  p.vx = drift + Math.sin(a) * s;
  p.vz = -Math.cos(a) * s;
}
