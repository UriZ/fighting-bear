/** Where a ray from the camera meets the snow, `rise` above it. On a mountain that's far from where a level plane would put it. */
export function meetGround(o, d, heightAt, { rise = 1.2, reach = 80 } = {}) {
  const over = (k) => o.y + d.y * k - heightAt(o.x + d.x * k, o.z + d.z * k) - rise;
  const at = (k) => ({ x: o.x + d.x * k, z: o.z + d.z * k });
  let from = 0;
  for (let k = 1; k <= reach; k++) {
    if (over(k) > 0) {
      from = k;
      continue;
    }
    let to = k;
    for (let i = 0; i < 8; i++) {
      const mid = (from + to) / 2;
      if (over(mid) > 0) from = mid;
      else to = mid;
    }
    return at(to);
  }
  return at(reach);
}

/** The mark nearest the pointer, within `radius` pixels. `current` is held a little longer, so the lock doesn't flicker. */
export function pickOnScreen(marks, x, y, radius, current = 0) {
  let best = null, score = radius;
  for (const m of marks) {
    const d = Math.hypot(m.x - x, m.y - y) * (m.id === current ? 0.65 : 1);
    if (d < score) [best, score] = [m, d];
  }
  return best;
}
