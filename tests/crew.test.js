import { expect, it, vi } from 'vitest';
import { Crew } from '../src/view/crew.js';

it('leaving the forest before reaching the cage brings the bear back for the other levels', () => {
  const thing = () => ({ visible: true });
  const bear = { group: { visible: false, add: vi.fn() } };
  const crew = Object.assign(Object.create(Crew.prototype), {
    balls: [thing()], cones: [], ring: thing(), scarves: [{ group: thing() }], on: true, view: { bear, cubs: [], slash: { mesh: {} } },
  });
  crew.start({ team: false });
  expect(bear.group.visible).toBe(true);
  expect(crew.on).toBe(false);
  expect(crew.ring.visible).toBe(false);
});
