import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { botInput } from '../src/sim/bot.js';
import { crests, glacierHalf, glacierHeight, onGlacier } from '../src/sim/glacier.js';
import { LAKE_Y, landHeight, surfaceAt } from '../src/sim/world.js';
import { level15 } from '../src/levels/level15.js';
import { GLIDE, SKATE } from '../src/sim/tuning.js';

const { run } = level15;
const go = (s, seconds, input, each = () => {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    s.update(STEP, { ...NO_INPUT, ...(typeof input === 'function' ? input(s) : input) });
    if (each(s) === false) return;
  }
};
/** Skates on, somewhere on the open ice, with nothing in the way. */
const glider = (z = 1300, bare = true) => {
  const s = new Sim(level15, { seed: 4 });
  s.pickups = [];
  s.skates = true;
  if (bare) s.level.obstacles = s.level.rings = s.level.stars = [];
  s.placePlayer({ x: 0, z });
  s.drainEvents();
  return s;
};
const seen = (s, type) => s.drainEvents().filter((e) => e.type === type);

describe('the open ice above the lake', () => {
  it('goes up and down all the way, and comes out level with the lake', () => {
    const tops = crests(level15);
    expect(tops.length).toBeGreaterThan(9);
    for (const c of tops) expect(glacierHeight(level15, 0, c) - glacierHeight(level15, 0, c - 50), `${c}`).toBeGreaterThan(5);
    expect(landHeight(level15, 0, run.top - 30)).toBeGreaterThan(60);
    for (const x of [-15, 0, 15]) expect(landHeight(level15, x, 0)).toBeCloseTo(LAKE_Y, 1);
  });
  it('no dip is lower than the lake, none is water, and there are no steps in it', () => {
    for (let z = level15.shore + 1; z < level15.start.z; z += 1)
      for (const x of [-38, -14, 0, 14, 38]) {
        const h = landHeight(level15, x, z);
        expect(h, `${x},${z}`).toBeGreaterThan(LAKE_Y - 0.02);
        expect(surfaceAt(level15, x, z).kind).toBe('land');
        if (Math.abs(x) < glacierHalf(level15, z) - 2 && z < run.top - 20) expect(Math.abs(landHeight(level15, x, z + 1) - h), `${x},${z}`).toBeLessThan(0.6);
      }
  });
  it('is wide open, twice the width of the lake, and he stays on it', () => {
    expect(glacierHalf(level15, 700)).toBeGreaterThan(level15.halfWidth * 1.7);
    const s = glider(900);
    go(s, 6, { moveX: 1, moveZ: -0.4, jets: true }, (q) => expect(q.player.x).toBeLessThanOrEqual(run.half + 0.01));
    expect(s.player.x).toBeGreaterThan(run.half - 1);
  });
  it('can\'t be cracked open, however hard he lands', () => {
    const s = glider(800);
    for (let i = 0; i < 9; i++) s.crackAt(0, 800);
    s.openHole(0, 800, 2);
    for (const z of [30, 6, level15.shore]) s.crackAt(0, z), s.openHole(0, z, 1.5);
    expect([s.level.cracks.length, s.level.holes.length]).toEqual([0, 0]);
  });
});

describe('the jets, held', () => {
  it('burn for as long as there is something in them, far faster than he skates, and fill up again', () => {
    const top = (input) => { const s = glider(); let v = 0; go(s, 3, input, (q) => void (v = Math.max(v, q.player.sk.v))); return [v, s]; };
    const [slow] = top({ moveZ: -1 }), [fast, s] = top({ moveZ: -1, jets: true });
    expect(fast).toBeGreaterThan(slow + 9);
    expect(fast).toBeGreaterThan(38);
    expect(seen(s, 'ignite')).toHaveLength(1);
    go(s, GLIDE.burn - 2.5, { moveZ: -1, jets: true });
    expect(seen(s, 'flameout')).toHaveLength(1);
    expect(s.player.sk.burning).toBe(false);
    go(s, GLIDE.refill + 0.1, { moveZ: -1 });
    expect(s.player.sk.fuel).toBe(1);
  });
  it('light again by themselves if he just keeps holding on', () => {
    const s = glider(1380);
    go(s, GLIDE.burn + GLIDE.refill + 1, { moveZ: -1, jets: true });
    expect(seen(s, 'ignite').length).toBe(2);
  });
  it('never run dry on golden skates', () => {
    const s = glider();
    go(s, GLIDE.burn + 1, { moveZ: -1, jets: true }, (q) => void (q.gold = 5));
    expect(s.player.sk.burning).toBe(true);
  });
  it('are the short burst they always were once he is on the lake', () => {
    const s = glider(-20);
    go(s, 1.2, { moveZ: -1, jets: true });
    expect(seen(s, 'ignite')).toHaveLength(0);
    expect(s.player.sk.v).toBeLessThanOrEqual(SKATE.speed + 0.1);
  });
});

describe('up and down', () => {
  const ride = (input, from = crests(level15)[2] + 45) => {
    const s = glider(from);
    let air = 0, best = 0;
    go(s, 5, input, (q) => { air = q.player.grounded ? 0 : air + STEP; best = Math.max(best, air); });
    return [best, s];
  };
  it('with the jets lit he flies off the top of a hill; just skating, he stays on the ice', () => {
    expect(ride({ moveZ: -1, jets: true })[0]).toBeGreaterThan(0.7);
    expect(ride({ moveZ: -1 })[0]).toBeLessThan(0.35);
  });
  it('on the ice he is exactly on it, uphill and down', () => {
    go(glider(1250), 8, { moveZ: -1 }, ({ player: p }) => { if (p.grounded) expect(p.y).toBeCloseTo(landHeight(level15, p.x, p.z), 2); });
  });
  it('downhill is faster than uphill', () => {
    const c = crests(level15)[4], at = (z) => { const s = glider(z); Object.assign(s.player, { vz: -15 }); go(s, 0.8, {}); return s.player.sk.v; };
    expect(at(c - 14)).toBeGreaterThan(at(c + 40) + 3);
  });
  it('in the air he can still begin a spin, and lands square and is paid for it', () => {
    let hit = false;
    const [, s] = ride((q) => { const now = !hit && !q.player.grounded && q.player.sk?.air > 0.2; hit ||= now; return { moveZ: -1, jets: true, jump: now }; });
    expect(hit).toBe(true);
    expect(s.drainEvents().some((e) => e.type === 'trick' && /Axel/.test(e.name))).toBe(true);
  });
});

describe('what he meets on the way', () => {
  it('a ring fills the jets and pushes him on; each counts once', () => {
    const s = glider(900, false), r = s.level.rings[4];
    s.level.obstacles = [];
    Object.assign(s.player, { x: r.x, z: r.z + 1, y: r.y - 1.2, vz: -25, grounded: false });
    s.player.sk = undefined;
    s.update(STEP, NO_INPUT);
    s.player.sk.fuel = 0.1;
    go(s, 0.2, {});
    const got = seen(s, 'jetRing');
    expect(got).toHaveLength(1);
    expect(got[0].id).toBe(r.id);
    expect(s.player.sk.fuel).toBeGreaterThan(0.95);
    expect(s.player.sk.v).toBeGreaterThan(28);
  });
  it('at speed he bursts through the ice; slowly, he bumps into it', () => {
    const meet = (v) => { const s = glider(900), o = { id: 7, kind: 'cover', x: 0, z: 894, r: 1.4, y: landHeight(level15, 0, 894), h: 2.6, hp: 100, maxHp: 100, w: 2, d: 2 }; s.level.obstacles = [o]; s.player.vz = -v; go(s, 1.2, { moveZ: v > 10 ? -1 : -0.3 }); return s; };
    expect(seen(meet(30), 'burstIce')).toHaveLength(1);
    expect(seen(meet(3), 'burstIce')).toHaveLength(0);
  });
  it('rings and stars hang over the ice, inside it, and are there again next time', () => {
    const { rings, stars } = glider(900, false).level;
    expect(rings.length).toBe(crests(level15).length);
    for (const o of [...rings, ...stars]) {
      expect(Math.abs(o.x)).toBeLessThan(glacierHalf(level15, o.z) - 3);
      expect(o.y - landHeight(level15, o.x, o.z)).toBeGreaterThan(1);
      expect(o.got).toBe(false);
    }
  });
  it.each([1, 2])('takes about half a minute, with every ring within reach (seed %i)', (seed) => {
    const s = new Sim(level15, { seed });
    let t0 = 0, rings = 0, up = 0, n = 0;
    go(s, 90, (q) => botInput(q), (q) => {
      if (!t0 && q.player.sk && !q.player.sk.lace) t0 = q.time;
      if (t0) n++, (up += q.player.grounded ? 0 : 1);
      rings += seen(q, 'jetRing').length;
      return onGlacier(level15, q.player.z);
    });
    expect(s.time - t0).toBeGreaterThan(24);
    expect(s.time - t0).toBeLessThan(45);
    expect(rings).toBeGreaterThan(9);
    // On the ice as much as over it.
    expect(up / n).toBeGreaterThan(0.25);
    expect(up / n).toBeLessThan(0.62);
  });
});
