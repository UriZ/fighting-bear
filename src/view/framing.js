const tan = (deg) => Math.tan((deg * Math.PI) / 360);

/**
 * Fit a shot composed for a wide screen onto any shape. Upright screens get a
 * taller lens, up to `maxFov` before it distorts, then a camera further back.
 * `wide` is the narrowest aspect that needs no help.
 */
export function framing(fov, aspect, { wide = 1.2, maxFov = 68, maxBack = 1.35 } = {}) {
  if (aspect >= wide) return { fov, back: 1 };
  const need = tan(fov) * wide;
  const lens = Math.min(tan(maxFov), need / aspect);
  return { fov: (Math.atan(lens) * 360) / Math.PI, back: Math.min(maxBack, need / (lens * aspect)) };
}
