// Every gameplay number lives here.
export const PLAYER = {
  hp: 100, radius: 0.8, speed: 8, swimSpeed: 4.8, accel: 55, gravity: 22, jump: 9,
  dashSpeed: 20, dashTime: 0.28, dashCooldown: 1.1, hurtInvuln: 0.7,
};
export const BEAM = { dps: 42, range: 38, heat: 0.28, cool: 0.5, resumeAt: 0.3, width: 0.45, assist: 0.035 };
export const BLAST = { damage: 48, range: 42, cooldown: 1.7, width: 1.0, knock: 9 };
/** `windup` is press to impact, matched by the swing in view/bear.js. `lunge` is a speed, held for `lungeTime`. */
export const CLAW = { damage: 48, reach: 4.1, arc: 1.35, cooldown: 0.6, knock: 14, windup: 0.13, lunge: 5.5, lungeTime: 0.18 };
export const ROAR = { radius: 10, stun: 2.2, cooldown: 10, damage: 8 };
export const FISH = { heal: 9, life: 14 };

export const ICE = {
  coverHp: 130, bergHpPerMetre: 30, boltDamage: 14, laserDps: 55,
  /** Landings on one spot before it gives way, and how close counts as "one spot". */
  spotLandings: 3, spotRadius: 1.9, holeRadius: 1.9,
  /** Small floes break up entirely after this many landings anywhere on them. */
  floeLandings: 4, smallFloe: 7,
  crackLife: 22, refreeze: 16, slamHole: 2.7,
};

export const ENEMY = {
  wolf: { hp: 62, r: 0.75, speed: 7.2, damage: 11, windup: 0.5, lunge: 15, lungeTime: 0.46, recover: 0.85, center: 0.9, scale: 1.25, fish: 1 },
  alpha: { hp: 170, r: 1.05, speed: 7.8, damage: 17, windup: 0.42, lunge: 17, lungeTime: 0.5, recover: 0.7, center: 1.25, scale: 1.75, fish: 2 },
  shark: { hp: 95, r: 1.25, speed: 8.5, damage: 16, windup: 0.75, leapSpeed: 15, peak: 3.7, center: 0, fish: 2 },
  raider: {
    hp: 120, r: 1.35, speed: 8, damage: 18, windup: 0.8, leapSpeed: 14, peak: 4, center: 0.2, fish: 2,
    aim: 0.85, shots: 3, shotGap: 0.22, boltDamage: 8, boltSpeed: 19,
  },
  orca: {
    hp: 1000, r: 2.3, speed: 10, center: 0.4, fish: 0, orbit: 19.5,
    slamDamage: 26, slamRadius: 5, slamWarn: 1.25, leapTime: 0.95, beached: 2.3,
    laserDamage: 15, laserCharge: 1.1, laserTime: 1.9, laserSweep: 0.6, laserWidth: 0.95,
  },
};
export const MAX_WOLF_ATTACKERS = 2;
