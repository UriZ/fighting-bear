import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENEMY } from '../src/sim/tuning.js';
import { LAKE_Y } from '../src/sim/world.js';
import { CheckerView, GoalieView, GrinderView, WingerView } from '../src/view/lakefolk.js';
import { flipped, reflect } from '../src/view/mirror.js';
import { skatePose } from '../src/view/skatepose.js';

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const numbers = (o) => (typeof o === 'number' ? [o] : Object.values(o).flatMap(numbers));
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

describe('how he holds himself on skates', () => {
  it('is never lost, whatever he does at once', () => {
    for (const stride of [0, 1.3, 4]) for (const lean of [-0.6, 0, 0.6]) for (const stick of [0, 1])
      for (const move of [{}, { spin: 0.4 }, { hop: 0.5 }, { twirl: 0.3 }, { lace: 0.3 }, { stop: 1 }, { stop: -1 }, { turbo: 1 }, { glide: 1 }, { landed: 1 }, { wind: 1 }, { slap: 0.4 }, { cheer: 0.5 }, { back: 1 }])
        for (const v of numbers(skatePose({ stride, lean, stick, drive: 1, speed: 1, t: 2, ...move }))) expect(Number.isFinite(v)).toBe(true);
  });
  it('flows: no limb jumps from one moment to the next', () => {
    const flow = (name, sweep, most, n = 120) => {
      let was = null;
      for (const k of steps(n)) {
        const q = skatePose({ speed: 0.8, t: k * 2, ...sweep(k) });
        if (was) for (const part of ['hand', 'foot']) for (const s of ['L', 'R']) expect(dist(q[part][s], was[part][s]), `${name} ${part}${s} at ${k.toFixed(2)}`).toBeLessThan(most);
        was = q;
      }
    };
    flow('stride', (k) => ({ stride: k * Math.PI * 2, drive: 1 }), 0.12);
    flow('crossovers', (k) => ({ stride: k * Math.PI * 2, drive: 1, lean: 0.55 }), 0.14);
    flow('from one edge to the other', (k) => ({ lean: k * 1.2 - 0.6 }), 0.12);
    flow('into the glide', (k) => ({ glide: k }), 0.1);
    flow('spin', (k) => ({ spin: k }), 0.25);
    flow('hop', (k) => ({ hop: k }), 0.25);
    flow('pirouette', (k) => ({ twirl: k }), 0.25);
    flow('laces', (k) => ({ lace: k }), 0.3, 156);
  });
  it('glides on one leg, the other high behind him and his arms spread wide', () => {
    const q = skatePose({ glide: 1, speed: 0.7, t: 1 });
    expect(q.foot.L[1]).toBeGreaterThan(1.4);
    expect(q.foot.L[2]).toBeLessThan(-1);
    expect(q.foot.R[1]).toBeLessThan(0.2);
    expect(q.hand.L[0] - q.hand.R[0]).toBeGreaterThan(2.6);
  });
  it('spins with his arms drawn in, and comes out of it with them open', () => {
    const wide = (k) => { const q = skatePose({ spin: k }); return Math.abs(q.hand.L[0] - q.hand.R[0]); };
    expect(wide(0.5)).toBeLessThan(1);
    expect(wide(1)).toBeGreaterThan(1.8);
  });
  it('steps one foot over the other round a bend, and leans into it', () => {
    let crossed = 0;
    for (const k of steps(40)) {
      const q = skatePose({ stride: k * Math.PI * 2, drive: 1, speed: 0.8, lean: 0.55 });
      if (q.foot.L[0] < q.foot.R[0]) crossed++;
    }
    expect(crossed).toBeGreaterThan(2);
    expect(Math.sign(skatePose({ lean: 0.5 }).roll)).toBe(-Math.sign(skatePose({ lean: -0.5 }).roll));
  });
  it('draws the stick back, and follows right through', () => {
    const ready = skatePose({ stick: 1 }), drawn = skatePose({ stick: 1, wind: 1 }), after = skatePose({ stick: 1, slap: 0.5 });
    expect(drawn.hand.R[1]).toBeGreaterThan(ready.hand.R[1] + 0.6);
    expect(drawn.hand.R[0]).toBeLessThan(ready.hand.R[0] - 0.3);
    expect(after.hand.R[0]).toBeGreaterThan(0.2);
  });
});

describe('what the ice shows', () => {
  it('everything twice, the second time upside-down', () => {
    const root = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: '#f00' }));
    root.add(m);
    const twins = reflect(root);
    expect(twins).toHaveLength(1);
    let seen = 0;
    root.traverse((o) => o.isMesh && seen++);
    expect(seen).toBe(2);
    expect(flipped(new THREE.MeshLambertMaterial()).side).toBe(THREE.BackSide);
    // Doing it again to the same bear must not reflect the reflections.
    expect(reflect(root).length + twins.length).toBeLessThanOrEqual(2);
  });
});

describe('the team', () => {
  const VIEWS = { winger: [WingerView, ['skate', 'windup', 'follow', 'reel']], checker: [CheckerView, ['skate', 'windup', 'charge', 'tired', 'reel']], goalie: [GoalieView, ['skate', 'windup', 'sprawl', 'tired', 'sulk']], grinder: [GrinderView, ['drive', 'rev', 'charge', 'tired', 'blow', 'rear', 'donut']] };
  for (const [type, [View, states]] of Object.entries(VIEWS))
    it(`${type}: every state moves him, and none of them breaks him`, () => {
      const def = ENEMY[type], e = { id: 3, type, def, x: 1, y: LAKE_Y, z: -40, yaw: 0.4, r: def.r, hp: 10, maxHp: 100, speed: 5, vx: 2, vz: 4, lean: 0.2, stride: 0, side: 1, shots: 3, lunges: true, t: 0 }, v = new View(e);
      expect(v.group && v.rig && v.uniforms.uFlash).toBeTruthy();
      for (const state of states) for (let i = 0; i < 90; i++) {
        Object.assign(e, { state, t: i / 60, stride: e.stride + 0.05 });
        v.update(e, 1 / 60, i / 60);
        for (const b of Object.values(v.rig.bones)) for (const n of [...b.position.toArray(), b.rotation.x, b.rotation.y, b.rotation.z]) if (!Number.isFinite(n)) throw new Error(`${type} ${state} ${b.name}`);
      }
      expect(v.group.position.y).toBeGreaterThan(LAKE_Y - 0.3);
      expect(v.group.position.y).toBeLessThan(LAKE_Y + 2);
    }, 30000);
});

describe('the lake is wired up', () => {
  it('everything that happens on it is seen, and every sound it asks for exists', () => {
    const emits = [...(read('sim/skate.js') + read('sim/lakebeasts.js')).matchAll(/emit\('(\w+)'/g)].map((m) => m[1]);
    const trip = read('view/skating.js'), view = trip + read('view/gameview.js'), audio = read('audio.js');
    expect(emits.length).toBeGreaterThan(15);
    for (const e of new Set(emits)) expect(view.includes(`case '${e}'`), e).toBe(true);
    const sounds = [...trip.matchAll(/(?:audio|\ba)\.play\((?:[^)]*?\? )?'(\w+)'(?: : '(\w+)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean);
    expect(sounds.length).toBeGreaterThan(20);
    for (const k of sounds) expect(audio.includes(`case '${k}'`), k).toBe(true);
  });
  it('the hockey stick has a key and a place on the screen', () => {
    expect(read('input.js')).toContain("'stick'");
    expect(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).toContain('data-w="stick"');
  });
});
