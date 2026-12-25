import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { level10 } from '../src/levels/level10.js';
import { LEVELS } from '../src/levels/index.js';
import { botInput } from '../src/sim/bot.js';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { BOIL_BACK, BOIL_SIDE, ROLL, SECTION, rollHeight, SURF, heapHeight, sectionAt, courseX, alongCrest, closing, crestDist, crestRise, crestZ, faceShape, rampLift, slopeHeight, wavePoint, waveSize } from '../src/sim/slope.js';
import { buildWorld } from '../src/sim/world.js';
import { Face, Lip, TRAIL_LIFE, Trail, gridNormals, lipCurve, waterHeight } from '../src/view/surfworld.js';
import { SURFBOARD, surfHalfWidth } from '../src/view/arctic.js';

const run = (s, sec, input = {}) => {
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    s.update(STEP, typeof input === 'function' ? input(s) : { ...NO_INPUT, ...input });
    s.drainEvents();
  }
};

describe('Big Wave', () => {
  it('is the tenth level: a run along a wave that builds after the start and dies on the beach', () => {
    expect(LEVELS[9]).toBe(level10);
    expect(waveSize(level10, 8)).toBe(0);
    expect(waveSize(level10, -400)).toBeCloseTo(SURF.height);
    // Before he sets off, it's still out to sea behind him and the water's flat.
    expect(waveSize(level10, crestZ(buildWorld(level10)))).toBe(0);
    expect(waveSize(level10, level10.rideEnd)).toBe(0);
    // The break runs out in the shallows, before he steps on to the sand.
    expect(level10.avalanche.stop).toBeGreaterThan(level10.rideEnd);
  });

  it('rolls in to the beach with its crest slanting across the course, so his way is down the face', () => {
    // From the crest the face falls all the way to the flat; behind it, the back slopes off.
    expect(faceShape(0)).toBe(1);
    for (let d = 0; d < SURF.face; d += 2) expect(faceShape(d + 2)).toBeLessThan(faceShape(d));
    expect(faceShape(SURF.face)).toBe(0);
    expect(faceShape(-SURF.back * 2)).toBeLessThan(0.02);
    const L = buildWorld(level10);
    L.crest = -400;
    // Where he rides, ahead is downhill and to his right is uphill, towards the crest.
    const x = 0, z = L.crest - 26;
    expect(crestDist(L, x, z)).toBeGreaterThan(SURF.lip + 5);
    expect(slopeHeight(L, x, z - 3)).toBeLessThan(slopeHeight(L, x, z) - 0.5);
    expect(slopeHeight(L, x + 3, z)).toBeGreaterThan(slopeHeight(L, x, z) + 0.5);
    // The crest stands a long way above him.
    expect(waveSize(L, L.crest) + 1.8 - slopeHeight(L, x, z)).toBeGreaterThan(12);
  });

  it('what you see is what he rides, wherever the wave has got to', () => {
    const L = buildWorld(level10);
    for (const c of [-150, -400, -900])
      for (const z of [c - 5, c - 20, c - 45])
        for (const x of [-18, -5, 0, 7, 18]) {
          L.crest = c;
          expect(waterHeight(L, x, z) - slopeHeight(L, x, z)).toBeCloseTo(-0.05, 1);
        }
  });

  it('closes in: straight at the start, then its ends bend round in front of him, more and more', () => {
    const L = buildWorld(level10);
    /** How far ahead of the crest beside him the crest is, 120 m along it to each side of him. */
    const reach = (c) => {
      L.crest = c;
      const at = (w) => { const [x, z] = wavePoint(L, w, 0); return (crestZ(L) - z) * Math.cos(SURF.angle) - x * Math.sin(SURF.angle); };
      const w = alongCrest(L, courseX(L, c - 28), c - 28);
      return { right: at(w + 125) - at(w), left: at(w - 125) - at(w) };
    };
    expect(Math.abs(reach(-10).right)).toBeLessThan(3);
    for (let c = -150; c > -1100; c -= 25) {
      expect(reach(c).right, `right at ${c}`).toBeGreaterThan(20);
      expect(reach(c).left, `left at ${c}`).toBeGreaterThan(15);
    }
    // It opens and closes on the way, but by the end it is drawn in much tighter than it was.
    const tight = (from) => Math.max(...Array.from({ length: 20 }, (_, i) => reach(from - i * 10).right));
    expect(tight(-900)).toBeGreaterThan(tight(-100) * 1.4);
    expect(closing(L, -300)).not.toBeCloseTo(closing(L, -400), 1);
    // Never bent over the water he rides in, and the ways of saying where a point is agree with each other.
    for (const c of [-200, -500, -1000]) {
      L.crest = c;
      for (const w of [-200, -90, 0, 16, 60, 140, 300])
        for (const d of [-20, 0, 25, 70]) {
          const [x, z] = wavePoint(L, w, d);
          expect(crestDist(L, x, z)).toBeCloseTo(d, 6);
          expect(alongCrest(L, x, z)).toBeCloseTo(w, 6);
        }
    }
    // Its shoulders slope away: lower far out than where he rides.
    expect(crestRise(L, 16)).toBe(1);
    expect(crestRise(L, 300)).toBeLessThan(0.45);
    expect(crestRise(L, -300)).toBeLessThan(0.45);
  });

  it('the wave drawn is the wave ridden, all along its bend, with normals pointing up out of the water', () => {
    const L = buildWorld(level10), face = new Face(L, { uTime: { value: 0 } });
    L.crest = -700;
    face.place(0, -728, new THREE.Vector3(0, 10, -720));
    const pos = face.mesh.geometry.attributes.position.array, n = face.mesh.geometry.attributes.normal.array;
    for (let i = 0; i < pos.length; i += 3 * 37) {
      expect(pos[i + 1]).toBeCloseTo(waterHeight(L, pos[i], pos[i + 2]), 3);
      expect(n[i + 1]).toBeGreaterThan(0);
      expect(Math.hypot(n[i], n[i + 1], n[i + 2])).toBeCloseTo(1, 4);
    }
    // The quick way agrees with three's own.
    const g = new THREE.PlaneGeometry(4, 4, 8, 8);
    for (let i = 0; i < 81; i++) g.attributes.position.setZ(i, Math.sin(g.attributes.position.getX(i)) * 0.3);
    const own = g.clone();
    gridNormals(g, 9, 9);
    // (A plane runs down its rows, so its grid faces the other way.)
    const mid = 40 * 3, a = g.attributes.normal.array, b = own.computeVertexNormals() ?? own.attributes.normal.array;
    for (let k = 0; k < 3; k++) expect(Math.abs(a[mid + k])).toBeCloseTo(Math.abs(b[mid + k]), 1);
  });

  it('goes on far out to both sides of him: no edge to ride off', () => {
    const L = buildWorld(level10), face = new Face(L, { uTime: { value: 0 }, uBreak: { value: 0 }, uFog: { value: new THREE.Color() } });
    L.crest = -400;
    for (const x of [-25, 0, 25]) {
      face.place(x, -420, new THREE.Vector3(x, 10, -410));
      const pos = face.mesh.geometry.attributes.position.array;
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        expect(Number.isFinite(pos[i + 1])).toBe(true);
        lo = Math.min(lo, pos[i]);
        hi = Math.max(hi, pos[i]);
      }
      expect(lo).toBeLessThan(x - 200);
      expect(hi).toBeGreaterThan(x + 200);
    }
  });

  describe('riding it', () => {
    /** On the wave, riding with `input` once it's grown, where he is on the face over a stretch of the ride. */
    const ride = (input, sec = 14) => {
      const s = new Sim(level10, { seed: 1 });
      s.level.obstacles = [];
      s.level.ramps = [];
      s.level.surf = { ...s.level.surf, sections: [] };
      s.placePlayer({ x: level10.board.x, z: level10.board.z + 1 });
      run(s, STEP * 2);
      run(s, 6);
      let lo = Infinity, hi = -Infinity, wipe = 0, sum = 0, n = 0;
      for (let t = 0; t < sec; t += STEP) {
        s.update(STEP, { ...NO_INPUT, ...input });
        wipe += s.drainEvents().filter((e) => e.type === 'buried').length;
        const d = crestDist(s.level, s.player.x, s.player.z);
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
        // Where he settles: the second half of the ride.
        if (t > sec / 2) [sum, n] = [sum + d, n + 1];
      }
      return { lo, hi, wipe, s, settled: sum / n };
    };
    it('left alone, he rides the face: the drop keeps pace with the wave, never left behind and never over the lip', () => {
      const r = ride({});
      expect(r.lo).toBeGreaterThan(SURF.lip + 3);
      expect(r.hi).toBeLessThan(SURF.face * 0.6);
      expect(r.wipe).toBe(0);
      expect(waveSize(r.s.level, crestZ(r.s.level))).toBeCloseTo(SURF.height);
    });
    it('up climbs the face as far as the lip but not into it, and down drops him nearly to the flat', () => {
      const free = ride({}), high = ride({ moveZ: -1 }), low = ride({ moveZ: 1 });
      expect(low.settled).toBeGreaterThan(free.settled + 12);
      expect(low.hi).toBeLessThan(SURF.face);
      expect(high.settled).toBeLessThan(free.settled - 3);
      expect(high.lo).toBeGreaterThan(SURF.lip);
      expect(high.wipe + low.wipe).toBe(0);
    });
    it('the water carries him up with it: he is always on it, not under it', () => {
      const r = ride({ moveX: 1 }, 6), p = r.s.player;
      expect(Math.abs(p.y - slopeHeight(r.s.level, p.x, p.z))).toBeLessThan(0.4);
    });
  });

  it('has no icebergs up its banks', () => {
    expect(buildWorld(level10).obstacles.every((o) => o.kind === 'cover')).toBe(true);
  });

  it('pitches its lip out over the face and down on to it, clear of him where he rides', () => {
    const q = new THREE.Vector2(), size = SURF.height;
    for (const k of [0.6, 0.8, 1]) {
      expect(lipCurve(k, 0, size, q).x).toBe(0);
      expect(q.y).toBeCloseTo(size);
      for (let t = 0.05; t < 0.95; t += 0.05) {
        lipCurve(k, t, size, q);
        // Out in front of the crest and above the water, all the way out.
        expect(q.x).toBeGreaterThan(0);
        expect(q.y, `k ${k} t ${t}`).toBeGreaterThan(size * faceShape(q.x));
      }
      // Its tip comes down on the face, no further out than where it wipes him out.
      lipCurve(k, 1, size, q);
      expect(q.x).toBeLessThanOrEqual(SURF.lip + 1e-9);
      expect(Math.abs(q.y - size * faceShape(q.x))).toBeLessThan(1);
    }
  });

  it('the bot rides it to the beach and wins, on every seed', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = new Sim(level10, { seed, weapons: ['laser'] });
      for (let i = 0; i < 60 * 240 && s.phase !== 'won'; i++) {
        s.update(STEP, botInput(s));
        s.drainEvents();
        if (s.phase === 'dead') s.respawn();
      }
      expect(s.phase, `seed ${seed}`).toBe('won');
    }
  }, 60000);
});

describe('the surfboard', () => {
  it('is a long gun: pointed at the nose, a narrow pin at the tail, widest just ahead of the middle', () => {
    const { tail, nose, wide } = SURFBOARD;
    expect(nose - tail).toBeGreaterThan(2.6);
    expect(surfHalfWidth(nose)).toBe(0);
    expect(surfHalfWidth(nose - 0.1)).toBeLessThan(wide * 0.45);
    expect(surfHalfWidth(tail + 0.05)).toBeLessThan(wide * 0.4);
    let best = tail;
    for (let z = tail; z <= nose; z += 0.01) if (surfHalfWidth(z) > surfHalfWidth(best)) best = z;
    expect(surfHalfWidth(best)).toBeCloseTo(wide, 2);
    expect(best).toBeGreaterThan(tail + (nose - tail) * 0.4);
    expect(best).toBeLessThan(tail + (nose - tail) * 0.55);
    // No wiggles in the outline: it only widens to the widest point, then only narrows.
    for (let z = tail; z < nose - 0.01; z += 0.01) {
      const d = surfHalfWidth(z + 0.01) - surfHalfWidth(z);
      if (z + 0.01 < best) expect(d).toBeGreaterThanOrEqual(-1e-9);
      else if (z > best) expect(d).toBeLessThanOrEqual(1e-9);
    }
  });
});

describe('the foam trail', () => {
  const level = buildWorld(level10);
  const rider = (z) => ({ x: courseX(level, z), z, vx: 0, vz: -30, riding: true, grounded: true, flying: false, airT: 0 });
  const ride = (trail, p, sec) => {
    for (let t = 0; t < sec; t += STEP) { p.z += p.vz * STEP; p.x = courseX(level, p.z); trail.update(p, STEP); }
  };
  it('is laid on the water behind him, spreads as it ages, and fades out', () => {
    const trail = new Trail(level), p = rider(-300);
    ride(trail, p, 1.5);
    expect(trail.pts.length).toBeGreaterThan(40);
    const pos = trail.mesh.geometry.attributes.position.array;
    expect(pos.every(Number.isFinite)).toBe(true);
    // Its newest point sits on the water at the board.
    const last = trail.pts.at(-1);
    expect(Math.abs(last.z - p.z)).toBeLessThan(1.5);
    const i = trail.pts.length - 1, y = pos[i * 6 + 1];
    expect(y).toBeCloseTo(waterHeight(level, pos[i * 6], pos[i * 6 + 2]) + 0.06, 3);
    // Older is wider.
    const width = (k) => Math.hypot(pos[k * 6] - pos[k * 6 + 3], pos[k * 6 + 2] - pos[k * 6 + 5]);
    expect(width(0)).toBeGreaterThan(width(i) * 1.5);
    // Stop laying it and it is gone once its life is up.
    p.riding = false;
    ride(trail, p, TRAIL_LIFE + 0.1);
    expect(trail.pts.length).toBe(0);
  });
  it('is cut by a real jump, but not by a hop off the chop', () => {
    const trail = new Trail(level), p = rider(-300);
    ride(trail, p, 0.5);
    Object.assign(p, { grounded: false, airT: 0.1 });
    ride(trail, p, 0.1);
    expect(trail.pts.some((q) => q.end)).toBe(false);
    p.airT = 0.5;
    ride(trail, p, 0.1);
    expect(trail.pts.at(-1).end).toBe(true);
  });
});

describe('the boils', () => {
  it('are a kicker up the middle, but round mounds of water with no walls round them', () => {
    for (const r of level10.ramps) {
      const cx = courseX(level10, r.z) + r.x;
      // Up the middle, the same kicker as ever, so he still gets his air.
      for (let d = 0.5; d <= r.len; d += 0.5) {
        const t = d / r.len;
        for (const dx of [-r.w / 2 + 0.1, 0, r.w / 2 - 0.1]) expect(rampLift(level10, cx + dx, r.z - d)).toBeCloseTo(r.h * (0.35 * t + 0.65 * t * t), 6);
      }
      // Everywhere round it, no step bigger than a slope: no cliffs at the sides or behind the top.
      for (let d = -2; d < r.len + BOIL_BACK + 2; d += 0.2)
        for (let dx = -r.w / 2 - BOIL_SIDE - 1; dx < r.w / 2 + BOIL_SIDE + 1; dx += 0.2) {
          const h = rampLift(level10, cx + dx, r.z - d);
          expect(Math.abs(rampLift(level10, cx + dx + 0.2, r.z - d) - h)).toBeLessThan(0.3);
          expect(Math.abs(rampLift(level10, cx + dx, r.z - d - 0.1) - h)).toBeLessThan(0.15);
        }
      // And it is gone again a little way past it.
      expect(rampLift(level10, cx, r.z - r.len - BOIL_BACK - 0.5)).toBe(0);
      expect(rampLift(level10, cx + r.w / 2 + BOIL_SIDE + 0.5, r.z - r.len / 2)).toBe(0);
    }
  });

  it('still throw him into the air at speed', () => {
    const s = new Sim(level10, { seed: 3 }), r = s.level.ramps[1];
    s.placePlayer({ x: 0, z: level10.board.z + 1 });
    s.level.obstacles = [];
    let best = 0;
    for (let i = 0; i < 60 * 60 && s.player.z > r.z - 45; i++) {
      // Straight at the second one.
      const to = courseX(s.level, r.z) + r.x - s.player.x;
      s.player.invuln = 1e9;
      s.update(STEP, { ...NO_INPUT, moveX: Math.max(-1, Math.min(1, to / 2)) });
      s.drainEvents();
      if (s.player.z < r.z && !s.player.grounded) best = Math.max(best, s.player.airT);
    }
    expect(best).toBeGreaterThan(0.7);
  });
});

describe('where the wave shuts down on him', () => {
  const { sections } = level10.surf, REACT = 0.7;
  /** Ride through section `i`, holding `moveZ` from when he's had time to take the warning in; who got hit, and how. */
  const through = (i, moveZ) => {
    const s = new Sim(level10, { seed: 1 }), z = sections[i].z;
    s.level.obstacles = [];
    s.level.ramps = [];
    s.level.surf = { ...s.level.surf, sections: [sections[i]] };
    s.placePlayer({ x: level10.board.x, z: level10.board.z + 1 });
    let warned = 0, since = 0, hits = [];
    for (let k = 0; k < 60 * 90 && !(s.level.crest < z - 60); k++) {
      const p = s.player;
      s.player.hp = 100;
      s.update(STEP, { ...NO_INPUT, moveX: Math.max(-1, Math.min(1, (courseX(s.level, p.z) - p.x) / 4)), moveZ: warned && s.time - since > REACT ? moveZ : 0 });
      for (const e of s.drainEvents()) {
        if (e.type === 'section') [warned, since, s.kind] = [1, s.time, e.kind];
        if (e.type === 'buried' || e.type === 'washed') hits.push({ how: e.type, t: s.time });
      }
    }
    return { kind: s.kind, hits };
  };

  it('takes turns: down from above, then up from below, with time to get from one to the other', () => {
    sections.forEach((c, i) => {
      expect(c.kind).toBe(i % 2 ? 'climb' : 'drop');
      // There's always water left to ride, clear of the lip and clear of the flat.
      if (c.kind === 'drop') expect(c.reach).toBeLessThan(SURF.face * 0.75);
      else expect(c.reach).toBeGreaterThan(SURF.lip + 9);
      // It's letting go by the time he's told about the next, so he's never sent into it.
      if (i) expect(sections[i - 1].z - c.z).toBeGreaterThanOrEqual(SECTION.warn + SECTION.hold + 12);
    });
  });

  it('he is told in time, and going where he is told gets him through; staying put does not', () => {
    sections.forEach((c, i) => {
      const right = c.kind === 'drop' ? 1 : -1, good = through(i, right), bad = through(i, -right);
      expect(good.kind).toBe(c.kind);
      expect(good.hits, `section ${i}, doing it`).toEqual([]);
      expect(bad.hits.length, `section ${i}, doing the opposite`).toBeGreaterThan(0);
      expect(bad.hits[0].how).toBe(c.kind === 'drop' ? 'buried' : 'washed');
      // Knocked down, he always gets a moment to put it right.
      for (let k = 1; k < bad.hits.length; k++) expect(bad.hits[k].t - bad.hits[k - 1].t).toBeGreaterThan(2);
    });
  }, 30000);

  it('starts out to his right and runs along the wave to him', () => {
    const L = buildWorld(level10), c = sections[0].z + SECTION.hold + SECTION.ease / 2;
    expect(sectionAt(L, 100, c).lip).toBeGreaterThan(sectionAt(L, 16, c).lip + 3);
  });

  it('starts him off again only where the wave is quiet', () => {
    for (const c of level10.checkpoints)
      for (let ahead = 26; ahead < 36; ahead++) expect(sectionAt(level10, 0, c.z + ahead), `checkpoint ${c.z}`).toMatchObject({ lip: SURF.lip, heap: 0 });
  });

  it('and gives him time there too: started off again, he can still get clear of the next one', () => {
    for (const c of level10.checkpoints) {
      const s = new Sim(level10, { seed: 1 }), next = sections.find((o) => o.z < c.z + 29);
      s.placePlayer({ x: 0, z: c.z - 1 });
      s.check = c;
      s.phase = 'dead';
      s.respawn();
      expect(s.player.z).toBe(c.z);
      expect(s.player.riding).toBe(true);
      s.level.obstacles = [];
      s.level.ramps = [];
      const hits = [];
      let since = null;
      for (let k = 0; k < 60 * 15 && !(s.level.crest < next.z - 45); k++) {
        s.player.hp = 100;
        s.update(STEP, { ...NO_INPUT, moveZ: since !== null && s.time - since > REACT ? (next.kind === 'drop' ? 1 : -1) : 0 });
        for (const e of s.drainEvents()) {
          if (e.type === 'section') since = s.time;
          if (e.type === 'buried' || e.type === 'washed') hits.push(e.type + Math.round(s.level.crest));
        }
      }
      expect(since, `checkpoint ${c.z}`).not.toBeNull();
      expect(hits, `checkpoint ${c.z}`).toEqual([]);
    }
  });

  it('the lip drawn comes down where it hits him, and the white water drawn is the white water he rides', () => {
    const q = new THREE.Vector2();
    for (const c of sections) {
      const L = buildWorld(level10);
      L.crest = c.z;
      const sec = sectionAt(L, 0);
      if (c.kind === 'drop') expect(lipCurve(1, 1, SURF.height, q, sec.lip).x).toBeCloseTo(c.reach);
      else {
        expect(heapHeight(sec, c.reach - 1)).toBe(0);
        expect(heapHeight(sec, c.reach + SECTION.heapFront)).toBeCloseTo(SECTION.heap);
        const face = new Face(L, { uFog: { value: null } });
        face.place(0, c.z - 26, { x: 0, z: 0 });
        const pos = face.mesh.geometry.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3 * 37) expect(pos[i + 1]).toBeCloseTo(waterHeight(L, pos[i], pos[i + 2]), 3);
      }
    }
  });
});

describe('the lip and the wave are one water', () => {
  /** The lip at crest `c`: for each column along it, its points from the back of the wave to its tip. */
  const lipAt = (c) => {
    const L = buildWorld(level10);
    L.crest = c;
    const lip = new Lip(L, { uFog: { value: null } });
    lip.place(0, c - 26, 3);
    const { position: p, aFoam } = lip.mesh.geometry.attributes, rows = 110, cols = p.count / rows;
    const at = (r, j) => ({ x: p.getX(r * cols + j), y: p.getY(r * cols + j), z: p.getZ(r * cols + j), foam: aFoam.getX(r * cols + j) });
    return { L, rows, cols, at };
  };
  it('it grows out of the back of the wave, under the water there, and rolls over the crest with no step or kink', () => {
    const { L, rows, at } = lipAt(-400);
    for (let r = 30; r < rows - 30; r++) {
      const root = at(r, 0);
      expect(root.y).toBeLessThan(waterHeight(L, root.x, root.z));
      expect(root.y).toBeGreaterThan(waterHeight(L, root.x, root.z) - 0.6);
      // Column to column over the top, how steep it is changes only gently.
      let last = null;
      for (let j = 0; j < 14; j++) {
        const a = at(r, j), b = at(r, j + 1), steep = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
        if (last !== null) expect(Math.abs(steep - last)).toBeLessThan(0.45);
        last = steep;
      }
    }
  });
  it('it comes down inside the white water it throws up, and both are white there: no bare edge between them', () => {
    for (const c of [-300, level10.surf.sections[4].z]) {
      const { L, rows, cols, at } = lipAt(c), face = new Face(L, { uFog: { value: null } });
      for (let r = 30; r < rows - 30; r++) {
        const tip = at(r, cols - 1);
        expect(tip.y).toBeLessThan(waterHeight(L, tip.x, tip.z));
        expect(tip.foam).toBeGreaterThan(0.95);
        expect(at(r, 8).foam).toBe(0);
      }
      face.place(0, c - 26, { x: 0, z: 0 });
      const { position: p, aFoam } = face.mesh.geometry.attributes;
      let n = 0;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), sec = sectionAt(L, alongCrest(L, x, z));
        if (Math.abs(x) > 40 || Math.abs(crestDist(L, x, z) - sec.lip) > 1) continue;
        expect(aFoam.getX(i)).toBeGreaterThan(0.7);
        n++;
      }
      expect(n).toBeGreaterThan(20);
    }
  });
  it('the white water it throws up is only where it lands, and only once the wave breaks', () => {
    const sec = { lip: 10, heap: 0 };
    expect(rollHeight(sec, 10, SURF.height)).toBeCloseTo(ROLL.height);
    expect(rollHeight(sec, 10 + ROLL.front, SURF.height)).toBe(0);
    expect(rollHeight(sec, 10, SURF.breaks)).toBe(0);
  });
});
