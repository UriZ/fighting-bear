/** Facing -Z, towards home. Yaw is measured as atan2(x, z). */
export const FORWARD = Math.PI;
/** Seconds the bear keeps following the mouse after it was last used. */
export const MOUSE_HOLD = 1.2;
const NUDGE = 18; // pixels; less than this is a bumped desk, not aiming
const REACH = 14;

/**
 * Decides where the bear looks: the way he walks, or at the pointer while the
 * mouse is in use. He starts facing home, and returns to that after aiming. A
 * pointer merely resting behind him can't make him walk backwards.
 */
export class Steering {
  constructor() {
    this.reset();
  }
  reset() {
    this.hold = 0;
    this.travel = 0;
    this.yaw = FORWARD;
    this.heading = FORWARD;
  }
  get byMouse() {
    return this.hold > 0;
  }
  /**
   * `mouse` is { travel: pixels moved since last call, clicked, down }, `walk` the
   * movement keys as { x, z }. Returns the point to aim at.
   */
  update(dt, mouse, walk, player, pointer) {
    this.hold = Math.max(0, this.hold - dt);
    this.travel = this.travel * Math.exp(-4 * dt) + mouse.travel;
    if (mouse.clicked || mouse.down || this.travel > NUDGE || (this.byMouse && mouse.travel > 0)) this.hold = MOUSE_HOLD;
    // Riding, rest facing the way he's going, not whichever way he last walked before he got on.
    if (walk.ride) this.heading = Number.isFinite(player.heading) ? player.heading : FORWARD;
    else if (walk.x || walk.z) this.heading = Math.atan2(walk.x, walk.z);
    else if (this.byMouse) this.heading = FORWARD;
    if (this.byMouse) {
      const x = pointer.x - player.x, z = pointer.z - player.z;
      if (Math.hypot(x, z) > 0.3) this.yaw = Math.atan2(x, z);
      return { x: pointer.x, z: pointer.z };
    }
    // Swing round the short way.
    const off = Math.atan2(Math.sin(this.heading - this.yaw), Math.cos(this.heading - this.yaw));
    this.yaw += off * (1 - Math.exp(-11 * dt));
    return { x: player.x + Math.sin(this.yaw) * REACH, z: player.z + Math.cos(this.yaw) * REACH };
  }
}
