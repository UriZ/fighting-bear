import { describe, expect, it, vi } from 'vitest';
import { BTN, Pad, pickPad, rumble, stick } from '../src/pad.js';
import { thumbAim } from '../src/touch.js';

/** A pretend PS5 controller, as navigator.getGamepads() reports one. */
function ps5({ held = [], axes = [0, 0, 0, 0], r2 = 0, connected = true } = {}) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  for (const b of held) buttons[BTN[b]] = { pressed: true, value: 1 };
  if (r2) buttons[BTN.r2] = { pressed: r2 > 0.5, value: r2 };
  return { id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', connected, mapping: 'standard', buttons, axes };
}

describe('the sticks', () => {
  it('ignore a stick resting a little off centre', () => {
    expect(stick(0.1, -0.12)).toEqual({ x: 0, z: 0 });
  });
  it('give full speed at the rim, in the direction pushed', () => {
    const v = stick(0, -1);
    expect(v.x).toBeCloseTo(0);
    expect(v.z).toBeCloseTo(-1);
    const d = stick(0.7, 0.7);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
  });
  it('walk slower when pushed half way', () => {
    const v = stick(0.5, 0);
    expect(v.x).toBeGreaterThan(0.3);
    expect(v.x).toBeLessThan(0.6);
  });
  it('push the bear forward with the left stick up, and aim with the right', () => {
    const p = new Pad();
    p.poll([ps5({ axes: [0, -1, 1, 0] })]);
    expect(p.move.z).toBeCloseTo(-1);
    expect(p.dir).toEqual({ x: 1, z: 0 });
  });
  it("don't aim from a nudged right stick", () => {
    const p = new Pad();
    p.poll([ps5({ axes: [0, 0, 0.2, 0.1] })]);
    expect(p.dir).toBeNull();
  });
});

describe('the buttons', () => {
  it('jump once per press of Cross, however long it is held', () => {
    const p = new Pad();
    expect(p.poll([ps5({ held: ['cross'] })]).codes).toEqual(['Space']);
    expect(p.poll([ps5({ held: ['cross'] })]).codes).toEqual([]);
    expect(p.up).toBe(true); // still swimming up while held
    p.poll([ps5()]);
    expect(p.poll([ps5({ held: ['cross'] })]).codes).toEqual(['Space']);
  });
  it('map each button to the key it stands in for', () => {
    const at = (b) => new Pad().poll([ps5({ held: [b] })]).codes;
    expect(at('square')).toEqual(['KeyE']);
    expect(at('triangle')).toEqual(['KeyQ']);
    expect(at('circle')).toEqual(['ShiftLeft']);
    expect(at('l2')).toEqual(['Blast']);
    expect(at('r1')).toEqual(['Swap']);
    expect(at('l1')).toEqual(['SwapBack']);
    expect(at('up')).toEqual(['KeyV']);
    expect(at('down')).toEqual(['KeyB']);
    expect(at('options')).toEqual(['Pause']);
    expect(at('create')).toEqual(['KeyM']);
  });
  it('fire while R2 is squeezed, even only part way', () => {
    const p = new Pad();
    p.poll([ps5({ r2: 0.45 })]);
    expect(p.firing).toBe(true);
    p.poll([ps5({ r2: 0.1 })]);
    expect(p.firing).toBe(false);
  });
  it('swim down while a stick is pressed in', () => {
    const p = new Pad();
    p.poll([ps5({ held: ['l3'] })]);
    expect(p.down).toBe(true);
  });
});

describe('the menus', () => {
  it('step once per flick of the stick, and press with Cross', () => {
    const p = new Pad();
    expect(p.poll([ps5({ axes: [0, 0.9, 0, 0] })]).menu).toEqual(['down']);
    expect(p.poll([ps5({ axes: [0, 0.9, 0, 0] })]).menu).toEqual([]);
    p.poll([ps5()]);
    expect(p.poll([ps5({ axes: [0, -0.9, 0, 0] })]).menu).toEqual(['up']);
    expect(p.poll([ps5({ held: ['cross'] })]).menu).toEqual(['ok']);
  });
  it('step with the D-pad too', () => {
    expect(new Pad().poll([ps5({ held: ['down'] })]).menu).toEqual(['down']);
  });
});

describe('finding the controller', () => {
  it('copes with no controller, and with empty slots', () => {
    const p = new Pad();
    expect(p.poll([null, null]).used).toBe(false);
    expect(p.poll(undefined).used).toBe(false);
    expect(p.move).toEqual({ x: 0, z: 0 });
  });
  it('lets go of everything when the controller is unplugged mid-press', () => {
    const p = new Pad();
    p.poll([ps5({ held: ['cross'], r2: 1, axes: [0, -1, 0, 0] })]);
    p.poll([]);
    expect(p.firing).toBe(false);
    expect(p.up).toBe(false);
    expect(p.move).toEqual({ x: 0, z: 0 });
  });
  it('listens to the controller being used, when two are plugged in', () => {
    const idle = ps5(), busy = ps5({ held: ['square'] });
    expect(pickPad([null, idle, busy])).toBe(busy);
    expect(pickPad([ps5({ connected: false }), idle])).toBe(idle);
  });
});

describe('aiming with a controller', () => {
  const sim = (enemies) => ({ player: { x: 0, z: 0 }, enemies, level: { obstacles: [] } });
  const wolf = (id, x, z) => ({ id, x, z, hp: 50, def: {}, r: 1 });
  it('aims where the right stick points', () => {
    const p = new Pad();
    p.poll([ps5({ axes: [0, 0, -1, 0] })]);
    const at = thumbAim(p, 1 / 60, sim([wolf(1, 5, -5)]));
    expect(at.x).toBeLessThan(-10);
    expect(Math.abs(at.z)).toBeLessThan(0.01);
  });
  it('turns on the nearest enemy when firing without aiming', () => {
    const p = new Pad();
    p.poll([ps5({ r2: 1 })]);
    expect(thumbAim(p, 1 / 60, sim([wolf(1, 20, 0), wolf(2, 0, -6)]))).toEqual({ x: 0, z: -6 });
  });
});

describe('rumble', () => {
  it('buzzes both motors, gently for small knocks', () => {
    const playEffect = vi.fn(() => Promise.resolve());
    rumble({ vibrationActuator: { playEffect } }, 0.3, 100);
    expect(playEffect).toHaveBeenCalledWith('dual-rumble', expect.objectContaining({ duration: 100, strongMagnitude: 0.3 }));
  });
  it('does nothing on a pad or browser that cannot', () => {
    expect(() => rumble({}, 1)).not.toThrow();
    expect(() => rumble(null, 1)).not.toThrow();
    expect(() => rumble({ vibrationActuator: { playEffect: () => Promise.reject(new Error('no')) } }, 1)).not.toThrow();
  });
});
