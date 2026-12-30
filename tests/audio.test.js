import { describe, expect, it } from 'vitest';
import { Audio } from '../src/audio.js';

/** An audio context as strict as a browser's: an exponential ramp may not go to nothing. */
const strict = () => {
  const ramps = [], param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime(x) { if (!(x > 0)) throw new RangeError(`ramp to ${x}`); ramps.push(x); } });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), detune: param(), connect: (o) => o, start() {}, stop() {} });
  return { ramps, currentTime: 0, createGain: node, createOscillator: node, createBufferSource: node, createBiquadFilter: node };
};

describe('sounds', () => {
  it('can be asked for at no volume at all, as the water in the pipe is when he first drops in', () => {
    const a = new Audio(), ctx = strict();
    Object.assign(a, { ctx, master: {}, noiseBuf: {} });
    expect(() => a.noise({ g: 0 })).not.toThrow();
    expect(() => a.tone({ g: 0 })).not.toThrow();
    expect(ctx.ramps.length).toBe(6);
    expect(Math.min(...ctx.ramps)).toBeGreaterThan(0);
  });
});
