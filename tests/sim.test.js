import { describe, expect, it } from 'vitest';
import { NO_INPUT, STEP, Sim } from '../src/sim/sim.js';
import { botInput } from '../src/sim/bot.js';
import { level1 } from '../src/levels/level1.js';
import { floeRadius, isWater, rayBlock, surfaceAt } from '../src/sim/world.js';
import { BEAM, ENEMY, PLAYER } from '../src/sim/tuning.js';

const run = (sim, seconds, input = {}) => {
  const fn = typeof input === 'function' ? input : () => ({ ...NO_INPUT, ...input });
  for (let i = 0; i < seconds * 60 && sim.phase === 'playing'; i++) sim.update(STEP, fn(sim));
};
// An encounter far away keeps test enemies from being counted as "cleared".
const sandbox = () => new Sim(level1);

describe('world', () => {
  it('has land, then water with floes, then home on land', () => {
    expect(surfaceAt(level1, 0, 0).kind).toBe('land');
    expect(surfaceAt(level1, 0, -150).kind).toBe('floe');
    expect(surfaceAt(level1, 15, -100).kind).toBe('water');
    expect(surfaceAt(level1, level1.home.x, level1.home.z).kind).toBe('land');
  });
  it('spawns and checkpoints sit on the right surface', () => {
    for (const enc of level1.encounters) {
      expect(isWater(level1, enc.checkpoint.x, enc.checkpoint.z)).toBe(false);
      expect(enc.checkpoint.z).toBeGreaterThan(enc.triggerZ);
      for (const s of enc.waves.flat())
        expect(isWater(level1, s.x, s.z), `${s.type} ${s.x},${s.z}`).toBe(!['wolf', 'alpha'].includes(s.type));
    }
  });
  it('keeps consecutive floes inside jump range', () => {
    const jump = PLAYER.speed * ((2 * PLAYER.jump) / PLAYER.gravity);
    const f = level1.floes.filter((o) => o.z > -126);
    for (let i = 1; i < f.length; i++) {
      const gaps = f.slice(0, i).map((b) => {
        const a = Math.atan2(b.z - f[i].z, b.x - f[i].x);
        return Math.hypot(b.x - f[i].x, b.z - f[i].z) - floeRadius(f[i], a) - floeRadius(b, a + Math.PI);
      });
      expect(Math.min(...gaps)).toBeLessThan(jump);
    }
  });
  it('solid ice blocks rays', () => {
    const o = level1.obstacles[0];
    expect(rayBlock(level1, o.x, o.z + 10, 0, -1, 40)).toBeCloseTo(10 - o.r);
    expect(rayBlock(level1, o.x, o.z + 10, 0, 1, 40)).toBe(40);
  });
});

describe('bear', () => {
  it('walks, and diagonals are not faster', () => {
    const a = sandbox();
    run(a, 0.5, { moveX: 1, moveZ: 1 });
    expect(Math.hypot(a.player.vx, a.player.vz)).toBeCloseTo(PLAYER.speed, 1);
  });
  it('jumps and lands', () => {
    const s = sandbox();
    s.update(STEP, { ...NO_INPUT, jump: true });
    run(s, 0.3);
    expect(s.player.grounded).toBe(false);
    run(s, 1);
    expect(s.player.grounded).toBe(true);
  });
  it('swims in open water and can haul out onto a floe without jumping', () => {
    const s = sandbox();
    s.cleared = 1;
    s.placePlayer({ x: 0, z: -134.6 });
    s.cleared = 3;
    run(s, 0.5);
    expect(s.player.swimming).toBe(true);
    run(s, 2, { moveZ: -1 });
    expect(s.player.grounded).toBe(true);
    expect(s.player.y).toBeGreaterThan(0.5);
  });
  it('cannot pass a closed gate', () => {
    const s = sandbox();
    s.placePlayer({ x: 0, z: -50 });
    s.player.hp = 1e6;
    run(s, 4, { moveZ: -1 });
    expect(s.player.z).toBeGreaterThan(level1.encounters[0].gateZ);
  });
  it('overheats, then recovers', () => {
    const s = sandbox();
    run(s, 1 / BEAM.heat + 0.1, { fire: true });
    expect(s.player.overheated).toBe(true);
    run(s, 1.6);
    expect(s.player.overheated).toBe(false);
  });
  it('has brief invulnerability after being hurt', () => {
    const s = sandbox();
    s.player.invuln = 0;
    expect(s.hurtPlayer(10, { x: 0, z: 0 })).toBe(true);
    expect(s.hurtPlayer(10, { x: 0, z: 0 })).toBe(false);
    expect(s.player.hp).toBe(90);
  });
});

describe('weapons', () => {
  const withWolf = (x, z) => {
    const s = sandbox();
    const w = s.spawn({ type: 'wolf', x, z });
    w.stun = 99;
    return [s, w];
  };
  it('beam hits what it points at and nothing behind the bear', () => {
    const [s, w] = withWolf(0, -2);
    run(s, 0.5, { fire: true });
    expect(w.hp).toBeLessThan(ENEMY.wolf.hp);
    const [s2, w2] = withWolf(0, -2);
    run(s2, 0.5, { fire: true, aimZ: 100 });
    expect(w2.hp).toBe(ENEMY.wolf.hp);
  });
  it('blast pierces, respects its cooldown', () => {
    const [s, a] = withWolf(0, -1);
    const b = s.spawn({ type: 'wolf', x: 0, z: -8 });
    b.stun = 99;
    run(s, 0.5, { blast: true });
    expect(a.hp).toBeLessThan(ENEMY.wolf.hp);
    expect(b.hp).toBe(a.hp);
  });
  it('submerged sharks cannot be hit', () => {
    const s = sandbox();
    const e = s.spawn({ type: 'shark', x: 0, z: 0 });
    e.y = -2.3;
    expect(s.alongRay(0, -1, 40, 1)).toHaveLength(0);
    e.y = -0.5;
    expect(s.alongRay(0, -1, 40, 1)).toHaveLength(1);
  });
});

describe('raider orcas', () => {
  it('shoot a bear that stands still, and a moving bear can avoid the bolt', () => {
    const hitBy = (input) => {
      const s = sandbox();
      s.player.invuln = 0;
      s.shoot({ x: 0, z: -6, y: 0, def: ENEMY.raider });
      run(s, 2.6, input);
      expect(s.bolts).toHaveLength(0);
      return s.player.hp < PLAYER.hp;
    };
    expect(hitBy({})).toBe(true);
    expect(hitBy({ moveX: 1 })).toBe(false);
  });
});

describe('breakable ice', () => {
  const jumps = (s, n) => {
    for (let i = 0; i < n; i++) {
      s.update(STEP, { ...NO_INPUT, jump: true });
      run(s, 1.2);
    }
  };
  it('a cover block cracks, shatters, drops a fish and stops blocking', () => {
    const s = sandbox();
    const b = s.level.obstacles[0];
    s.placePlayer({ x: b.x, z: b.z + 6 });
    s.player.invuln = 99;
    run(s, 1, { fire: true, aimX: b.x, aimZ: b.z });
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(s.player.beamEnd.block).toBe(b.id);
    for (let i = 0; i < 12 && b.hp > 0; i++) {
      run(s, 1, { fire: true, aimX: b.x, aimZ: b.z });
      run(s, 2);
    }
    expect(s.level.obstacles).not.toContain(b);
    expect(s.drainEvents().some((e) => e.type === 'iceBreak' && e.id === b.id)).toBe(true);
    expect(rayBlock(s.level, b.x, b.z + 6, 0, -1, 10)).toBe(10);
    expect(level1.obstacles).toHaveLength(6);
  });
  it('three jumps on one spot drop the bear into the water, and it refreezes', () => {
    const s = sandbox();
    jumps(s, 2);
    expect(s.player.grounded).toBe(true);
    expect(s.level.cracks[0].n).toBe(2);
    jumps(s, 1);
    expect(s.player.swimming).toBe(true);
    run(s, 17);
    expect(s.level.holes).toHaveLength(0);
    expect(s.player.grounded).toBe(true);
  });
  it('the bear can climb out of a hole by walking', () => {
    const s = sandbox();
    jumps(s, 3);
    run(s, 2, { moveX: 1 });
    expect(s.player.grounded).toBe(true);
  });
  it('spread-out jumps do not break thick ice', () => {
    const s = sandbox();
    for (let i = 0; i < 4; i++) {
      s.placePlayer({ x: -9 + i * 5, z: 8 });
      jumps(s, 1);
    }
    expect(s.level.holes).toHaveLength(0);
  });
  it('a small floe breaks up under repeated landings and comes back', () => {
    const s = sandbox();
    const f = s.level.floes[2];
    s.cleared = 3;
    s.placePlayer(f);
    s.player.invuln = 99;
    jumps(s, 4);
    expect(f.gone).toBeGreaterThan(0);
    expect(s.player.swimming).toBe(true);
    run(s, 17);
    expect(f.gone).toBe(0);
    expect(surfaceAt(s.level, f.x, f.z).kind).toBe('floe');
  });
  it('a wolf on breaking ice is lost; respawning restores the ice', () => {
    const s = sandbox();
    const w = s.spawn({ type: 'wolf', x: 5, z: 0 });
    s.openHole(5, 0, 2);
    expect(w.hp).toBe(0);
    s.player.invuln = 0;
    s.hurtPlayer(999, { x: 0, z: 0 });
    s.respawn();
    expect(s.level.holes).toHaveLength(0);
    expect(s.level.obstacles.every((o) => o.hp === o.maxHp)).toBe(true);
  });
});

describe('encounters', () => {
  it('a player who stands still dies, and respawns at the checkpoint with a fresh encounter', () => {
    const s = sandbox();
    s.placePlayer({ x: 0, z: -20 });
    run(s, 90);
    expect(s.phase).toBe('dead');
    s.respawn();
    expect(s.phase).toBe('playing');
    expect(s.enemies).toHaveLength(0);
    expect(s.player.hp).toBe(PLAYER.hp);
    expect(s.player.z).toBe(level1.encounters[0].checkpoint.z);
  });
  it('the orca hurts a passive bear with both attacks', () => {
    const s = sandbox();
    s.cleared = 2;
    s.placePlayer({ x: 0, z: -147 });
    const hits = new Set();
    for (let i = 0; i < 60 * 40; i++) {
      s.player.hp = 100;
      s.update(STEP, NO_INPUT);
      for (const e of s.drainEvents()) if (e.type === 'hurt') hits.add(e.damage);
    }
    expect(hits).toContain(ENEMY.orca.slamDamage);
    expect(hits).toContain(ENEMY.orca.laserDamage);
  });
  it.each([1, 2, 3, 4, 5, 6])('can be finished start to home (seed %i)', (seed) => {
    const s = new Sim(level1, { seed });
    for (let i = 0; i < 60 * 600 && s.phase !== 'won'; i++) {
      s.update(STEP, botInput(s));
      if (s.phase === 'dead') s.respawn();
      const p = s.player;
      expect(Number.isFinite(p.x + p.y + p.z + p.hp)).toBe(true);
    }
    console.log(`seed ${seed}: ${s.phase} ${s.stats.time.toFixed(0)}s, deaths ${s.stats.deaths}, kills ${s.stats.kills}`);
    expect(s.phase).toBe('won');
  });
});
