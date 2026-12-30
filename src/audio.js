// All sound is synthesised, so there are no files to load.
//
// effects, music, beam, air → out → compressor → mix (ducks under the roar) ─┐
//                              └→ room (its echo: big in the cave) ─┘
// cubs → voice → mix                                                          ├→ master (mute) → limiter
// roar → loud ────────────────────────────────────────────────────────────────┘
const CEILING = 0.89;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const curve = (f, n = 4097) => Float32Array.from({ length: n }, (_, i) => f((i / (n - 1)) * 2 - 1));
// Straight up to 0.6, then bends towards the ceiling; a shaper clamps its input, so nothing gets past it.
const softLimit = (x) => {
  const a = Math.abs(x), knee = 0.6, room = CEILING - knee;
  return Math.sign(x) * (a < knee ? a : knee + room * Math.tanh((a - knee) / room));
};

/**
 * What each place sounds like when nothing happens. `low` and `high` are bands of wind: [Hz, how narrow, loudness];
 * `gust` how much they swell with the wind that carries the snow and dust; `echo` how much the place answers;
 * `now` the small sounds that come by themselves, every `gap` seconds or so.
 */
export const PLACES = {
  arctic: { low: [400, 0.8, 0.06], high: [2600, 0.7, 0.007], gust: 0.9, echo: 0.1, now: ['icegroan', 'icetick'], gap: 9 },
  slope: { low: [520, 0.7, 0.065], high: [3000, 0.6, 0.012], gust: 0.9, echo: 0.16, now: ['icetick'], gap: 11 },
  forest: { low: [300, 0.7, 0.03], high: [1500, 0.35, 0.02], gust: 1.2, echo: 0.1, now: ['bird', 'creak', 'bird'], gap: 5 },
  cave: { low: [130, 1.2, 0.07], high: [900, 2, 0.004], gust: 0.3, echo: 0.42, now: ['drip', 'drip', 'drip', 'icegroan'], gap: 2 },
  ocean: { low: [380, 0.4, 0.07], high: [2800, 0.4, 0.02], gust: 0.9, echo: 0.07, now: ['lap', 'lap', 'gull'], gap: 4 },
  sky: { low: [620, 0.5, 0.1], high: [2600, 0.5, 0.02], gust: 0.7, echo: 0.03, now: ['gull'], gap: 12 },
  cloud: { low: [210, 0.6, 0.09], high: [2100, 0.7, 0.012], gust: 1.1, echo: 0.12, now: ['farthunder', 'moan'], gap: 9 },
  surf: { low: [300, 0.35, 0.1], high: [3400, 0.4, 0.026], gust: 0.7, echo: 0.04, now: ['lap', 'gull'], gap: 5 },
  fire: { low: [75, 0.9, 0.16], high: [700, 0.5, 0.008], gust: 0.6, echo: 0.1, now: ['plop', 'plop', 'icetick'], gap: 1.8 },
  mars: { low: [240, 3.4, 0.17], high: [5200, 0.5, 0.017], gust: 1.8, echo: 0.12, now: ['moan'], gap: 10 },
  deep: { low: [90, 0.8, 0.12], high: [420, 1, 0.006], gust: 0.2, echo: 0.3, now: ['blub', 'blub', 'farwhale'], gap: 3.5 },
  lake: { low: [340, 0.8, 0.045], high: [2300, 0.6, 0.007], gust: 0.9, echo: 0.2, now: ['icegroan', 'icetick', 'laketwang', 'creak'], gap: 6 },
  none: { low: [58, 2, 0.12], high: [180, 4, 0.01], gust: 0.1, echo: 0, now: [], gap: 9 },
};
/** How big a throat each animal has: 1 is a large wolf's, higher is smaller and shriller. */
export const THROATS = { penguin: 2.6, walrus: 0.72, king: 0.55, wolf: 1.2, alpha: 0.85, seal: 1.5, hooded: 1.15, bull: 0.7, sabre: 0.8, lobster: 0.6, shark: 0.7, drake: 1.3, dragon: 0.5, green: 2.2 };

export class Audio {
  constructor() {
    this.muted = false;
  }
  /** `ctx` can be an OfflineAudioContext, to measure the mix. */
  start(ctx) {
    if (this.ctx) return this.ctx.resume();
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!ctx && !Ctx) return;
    const c = (this.ctx = ctx ?? new Ctx());
    const gain = (v, to) => {
      const g = c.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const limit = c.createWaveShaper();
    // The curve spans ±1, so scale the input down to give it room to bend.
    limit.curve = curve((x) => softLimit(x * 4));
    limit.connect(c.destination);
    // Under water everything sounds dull and close. Wide open otherwise.
    this.water = c.createBiquadFilter();
    this.water.type = 'lowpass';
    this.water.Q.value = 0.4;
    this.water.frequency.value = this.deep ? 1500 : 20000;
    this.water.connect(gain(0.25, limit));
    this.master = gain(this.muted ? 0 : 1, this.water);
    this.mix = gain(1, this.master);
    this.loud = gain(1, this.master);
    this.voice = gain(1, this.mix);
    const comp = c.createDynamicsCompressor();
    comp.connect(this.mix);
    this.out = gain(0.55, comp);
    this.canyon = this.echo(this.loud, [0.19, 0.34, 0.55, 0.83], 1.6);
    this.valley = this.echo(this.voice, [0.27, 0.46, 0.74], 1.8);
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // The place itself, answering back.
    this.room = gain(0.1, this.echo(comp, [0.043, 0.097, 0.171, 0.29, 0.46], 2.3));
    this.out.connect(this.room);
    this.wind();
    this.beamSetup();
    this.beat = 0;
    this.nextBeat = c.currentTime;
  }
  /** Duck the whole mix under water, or bring it up for air. */
  submerge(on) {
    this.deep = on;
    if (this.ctx) this.water.frequency.setTargetAtTime(on ? 1500 : 20000, this.ctx.currentTime, 0.1);
  }
  toggle() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.05);
    return this.muted;
  }
  /** Distinct slaps off the ice walls over a diffuse tail, duller the later they arrive. */
  echo(to, slaps, len) {
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * len);
    const buf = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.1 * Math.exp((-5 * i) / n) * Math.min(1, i / (sr * 0.05));
      slaps.forEach((s, k) => {
        const at = Math.floor(sr * (s + (ch ? 0.011 : 0)));
        for (let i = 0; i < sr * 0.012; i++) d[at + i] += (Math.random() * 2 - 1) * 0.9 * 0.62 ** k;
      });
      let y = 0;
      for (let i = 0; i < n; i++) d[i] = y += (d[i] - y) * (0.1 + 0.5 * Math.exp((-4 * i) / n));
    }
    const conv = c.createConvolver();
    conv.buffer = buf;
    conv.connect(to);
    return conv;
  }
  /** Envelope on a param: linear through [seconds, value] points. */
  env(param, at, points) {
    param.setValueAtTime(points[0][1], at + points[0][0]);
    for (const [t, v] of points.slice(1)) param.linearRampToValueAtTime(v, at + t);
  }
  filter(type, f, q = 1) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }
  gain(v) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }
  /** Oscillator or (without `type`) looped noise, running from `at` to `end`. */
  source(at, end, type) {
    const c = this.ctx, s = type ? c.createOscillator() : c.createBufferSource();
    if (type) s.type = type;
    else {
      s.buffer = this.noiseBuf;
      s.loop = true;
    }
    s.start(at, ...(type ? [] : [Math.random()]));
    s.stop(end);
    return s;
  }
  /** Cut a cub off mid-call. */
  hush() {
    this.voice.gain.cancelScheduledValues(this.ctx.currentTime);
    this.voice.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
  }
  /** The bear's roar. `cat` makes it the sabre-tooth's: a smaller throat, a faster rasp, and a second snarl on the way out. */
  roar({ cat = false, gain = 1 } = {}) {
    const pitch = cat ? 0.84 : 1, mouth = cat ? 1.28 : 1, rasp = cat ? 1.35 : 1;
    // First he fills his lungs: `lead` is how long, to match what his body does (see `ROAR` in breath.js).
    const c = this.ctx, lead = cat ? 0 : 0.1, now = c.currentTime + lead, end = now + (cat ? 1.45 : 1.95), last = cat ? 1.35 : 1.85;
    // No two alike: higher or lower, and it breaks at a different moment.
    const mood = 0.95 + Math.random() * 0.1, turn = 0.5 + Math.random() * 0.2;
    if (lead) {
      const gasp = this.gain(0);
      this.env(gasp.gain, c.currentTime, [[0, 0], [lead * 0.8, 0.5 * gain], [lead + 0.03, 0]]);
      this.source(c.currentTime, now + 0.05).connect(this.filter('bandpass', 950, 0.8)).connect(gasp).connect(this.loud);
    }
    this.hush();
    // Everything else steps back, then returns under the echo.
    const m = this.mix.gain;
    m.cancelScheduledValues(now);
    m.setTargetAtTime(1 - 0.78 * Math.min(1, gain), now, 0.025);
    m.setTargetAtTime(1, now + last - 0.35, 0.3);

    // Vocal cords: rough saws that rise into the roar and sag out of it, plus breath.
    const cords = this.gain(0.5), breath = this.gain(0.55);
    for (const [k, g, type] of [[1, 0.5, 'sawtooth'], [1.013, 0.4, 'sawtooth'], [0.5, 0.5, 'square']]) {
      const o = this.source(now, end, type);
      this.env(o.frequency, now, cat ? [[0, 85 * k * pitch], [0.16, 148 * k * pitch], [0.55, 126 * k * pitch], [0.78, 84 * k], [0.92, 118 * k], [1.35, 56 * k * pitch]]
        : [[0, 74 * k], [0.13, 150 * k], [0.3, 138 * k], [turn, 146 * k], [turn + 0.12, 112 * k], [1.2, 78 * k], [last, 44 * k]].map(([x, hz]) => [x, hz * mood]));
      o.connect(this.gain(g)).connect(cords);
    }
    this.source(now, end).connect(this.filter('lowpass', 3800, 0.5)).connect(breath);
    // The growl: two uneven flutters chop the throat open and shut, again after the drive has flattened them.
    const growl = this.gain(0.62), rattle = this.gain(0.66);
    for (const [f, f2, g] of [[31, 21, 0.3], [47, 34, 0.17]]) {
      const l = this.source(now, end, 'triangle');
      this.env(l.frequency, now, [[0, f * rasp], [last - 0.05, f2 * rasp * (cat ? 1 : 0.8)]]);
      l.connect(this.gain(g)).connect(growl.gain);
      l.connect(this.gain(g * 1.1)).connect(rattle.gain);
    }
    cords.connect(growl);
    breath.connect(growl);
    // Throat: formants of a huge open mouth that slowly closes.
    const throat = this.gain(1);
    for (const [f, peak, f2, q, g] of [[330, 560, 260, 2.2, 1.5], [800, 1150, 620, 3, 1.5], [1900, 2500, 1500, 3, 1.1]]) {
      const b = this.filter('bandpass', f * mouth, q);
      this.env(b.frequency, now, [[0, f * mouth], [0.2, peak * mouth], [cat ? 0.6 : 0.85, peak * 0.92 * mouth], [last, f2 * mouth]]);
      growl.connect(b).connect(this.gain(g)).connect(throat);
    }
    growl.connect(this.filter('lowpass', 260)).connect(this.gain(0.7)).connect(throat);
    // Saturation thickens it; the envelope comes after, so the tail stays rough but fades cleanly.
    const drive = c.createWaveShaper(), v = this.gain(0);
    drive.curve = curve((x) => Math.tanh(x * 3.2));
    drive.oversample = '2x';
    this.env(v.gain, now, cat ? [[0, 0], [0.09, 0.7], [0.24, 1], [0.62, 0.8], [0.8, 0.34], [0.94, 0.78], [1.15, 0.4], [1.42, 0]] : [[0, 0], [0.05, 0.85], [0.16, 1], [turn, 0.92], [0.95, 0.72], [1.2, 0.34], [1.5, 0.16], [last, 0]]);
    throat.connect(drive).connect(this.filter('highpass', 75, 0.7)).connect(rattle).connect(v);
    v.connect(this.gain(0.86 * gain)).connect(this.loud);
    v.connect(this.gain(0.6 * gain)).connect(this.canyon);
    if (!cat) {
      // The wet crackle at the back of it, loudest as it dies away: he runs out of roar before he runs out of breath.
      const spit = this.gain(0), chop = this.gain(0);
      const l = this.source(now, end, 'square');
      this.env(l.frequency, now, [[0, 27], [last, 13]]);
      l.connect(this.gain(0.5)).connect(chop.gain);
      chop.gain.value = 0.5;
      this.source(now, end).connect(this.filter('bandpass', 1700, 1.1)).connect(chop).connect(spit);
      this.env(spit.gain, now, [[0, 0], [0.12, 0.14 * gain], [0.9, 0.2 * gain], [1.3, 0.16 * gain], [last, 0]]);
      spit.connect(this.loud);
      spit.connect(this.canyon);
    }
    // Weight you feel: kept clear of the drive so that it doesn't smother the growl.
    const sub = this.source(now, end, 'sine'), sv = this.gain(0);
    this.env(sub.frequency, now, [[0, 78], [0.2, 62], [last - 0.05, 32]]);
    this.env(sv.gain, now, [[0, 0], [0.05, 0.24 * gain], [0.8, 0.18 * gain], [last, 0]]);
    sub.connect(sv).connect(this.loud);
  }
  /** A cub shouts "Pa-PA!". See `heard` in calls.js for the distance settings. */
  papa({ cub = 0, happy = false, gain = 1, cut = 9000, wet = 0.1, pan = 0 }) {
    const c = this.ctx, now = c.currentTime + 0.02;
    const vary = (x, by) => x * (1 + (Math.random() * 2 - 1) * by);
    // Big sister, middle brother, baby: each its own pitch, and the younger, the shorter the throat.
    const f0 = vary([372, 336, 450][cub] ?? 360, 0.035) * (happy ? 1.06 : 1);
    const size = [1.04, 1, 1.2][cub] ?? 1;
    const pace = vary(happy ? 0.85 : 1, 0.07);
    this.voice.gain.cancelScheduledValues(c.currentTime);
    this.voice.gain.setTargetAtTime(1, c.currentTime, 0.003);

    const bus = this.gain(gain), far = this.filter('lowpass', cut, 0.5), side = c.createStereoPanner();
    side.pan.value = Math.max(-1, Math.min(1, pan + ([-0.1, 0.1, 0][cub] ?? 0)));
    bus.connect(far).connect(side);
    side.connect(this.gain(1 - wet * 0.45)).connect(this.voice);
    side.connect(this.gain(wet)).connect(this.valley);

    // Two syllables: [lips open, voice ends, pitch points, loudness].
    const a = 0.17 * pace, b = a + 0.085, long = vary(happy ? 0.42 : 0.62, 0.1) * pace;
    const syllables = [
      { at: 0, t: a, g: 0.75, pitch: [[0, 0.98], [1, 1.06]] },
      { at: b, t: long, g: 1, pitch: happy ? [[0, 1.12], [0.35, 1.3], [1, 1.1]] : [[0, 1.06], [0.5, vary(1.22, 0.03)], [0.75, 1.2], [1, 1.04]] },
    ];
    const end = now + b + long + 0.1;
    const o = this.source(now, end, 'sawtooth'), vib = this.source(now, end, 'sine'), depth = this.gain(0);
    vib.frequency.value = vary(5.8, 0.1);
    this.env(depth.gain, now, [[b, 0], [b + long * 0.4, f0 * 0.022]]);
    vib.connect(depth).connect(o.frequency);
    const glottis = this.gain(0), air = this.gain(0), mouth = this.gain(1);
    o.connect(this.filter('lowpass', 2600, 0.5)).connect(glottis).connect(mouth);
    const hiss = this.source(now, end);
    hiss.connect(air).connect(mouth);
    const puff = this.gain(0);
    hiss.connect(this.filter('bandpass', 1300 * size, 0.6)).connect(puff).connect(bus);
    const formants = [[1000, 620, 5, 1.05], [1600, 1050, 8, 0.55], [3200, 2700, 10, 0.55]].map(([f, lips, q, g]) => {
      const p = this.filter('bandpass', f * size, q);
      mouth.connect(p).connect(this.gain(g * 1.6)).connect(bus);
      return { p, f: f * size, lips: lips * size };
    });
    for (const { at, t, g, pitch } of syllables) {
      const s = now + at, von = 0.028; // the voice starts just after the lips part
      this.env(puff.gain, s, [[0, 0], [0.003, 0.5 * g], [0.012, 0.22 * g], [0.035, 0]]);
      this.env(air.gain, s, [[0, 0], [0.01, 0.2 * g], [von + 0.04, 0.04 * g], [t * 0.9, 0.05 * g], [t, 0]]);
      this.env(glottis.gain, s, [[von, 0], [von + 0.025, g], [von + (t - von) * 0.65, 0.85 * g], [t, 0]]);
      this.env(o.frequency, s, pitch.map(([k, m]) => [von + (t - von) * k, f0 * m]));
      for (const { p, f, lips } of formants) this.env(p.frequency, s, [[0, lips], [von + 0.045, f]]);
    }
  }
  /**
   * Any animal's voice: vocal cords, breath, and a mouth that changes shape.
   * `f` pitch and `vowel` the two notes of the mouth, as [seconds, ...Hz] points; `rasp` 0..1 how torn it is, `flutter`
   * how fast it growls, `air` how much breath is in it, `loud` its shape as [seconds, 0..1] points.
   */
  throat({ f, vowel = [[0, 600, 1100]], t = 0.4, g = 0.4, rasp = 0.4, flutter = 34, air = 0.3, loud = [[0, 0], [0.03, 1], [t * 0.6, 0.7], [t, 0]], at = 0, sub = 0.35, pitch = 1, bright = 1 }) {
    if (!this.ctx) return;
    const c = this.ctx, now = c.currentTime + at, end = now + t + 0.05, vary = pitch * (0.95 + Math.random() * 0.1);
    const cords = this.gain(1), mouth = this.gain(1);
    for (const [k, v, type] of [[1, 0.5, 'sawtooth'], [1.011, 0.36, 'sawtooth'], [0.5, sub, 'square']]) {
      const o = this.source(now, end, type);
      this.env(o.frequency, now, f.map(([x, hz]) => [x, hz * k * vary]));
      o.connect(this.gain(v)).connect(cords);
    }
    this.source(now, end).connect(this.filter('lowpass', 4200 * bright, 0.5)).connect(this.gain(air)).connect(cords);
    // Two uneven flutters tear it up.
    const torn = this.gain(1 - rasp * 0.5);
    for (const [k, v] of [[1, 0.32], [1.47, 0.2]]) {
      const l = this.source(now, end, 'triangle');
      this.env(l.frequency, now, [[0, flutter * k], [t, flutter * k * 0.7]]);
      l.connect(this.gain(v * rasp)).connect(torn.gain);
    }
    cords.connect(torn);
    // A smaller animal has a shorter throat, too.
    const size = pitch ** 0.55;
    for (const [i, q, v] of [[1, 2.4, 1.5], [2, 3.4, 1.05]]) {
      const b = this.filter('bandpass', vowel[0][i] * size, q);
      this.env(b.frequency, now, vowel.map((p) => [p[0], p[i] * size]));
      torn.connect(b).connect(this.gain(v)).connect(mouth);
    }
    torn.connect(this.filter('bandpass', 2900 * size * bright, 2)).connect(this.gain(0.5 * bright)).connect(mouth);
    torn.connect(this.filter('lowpass', 240 * size)).connect(this.gain(0.5)).connect(mouth);
    const drive = c.createWaveShaper(), v = this.gain(0);
    drive.curve = this.grit ??= curve((x) => Math.tanh(x * 2.4));
    this.env(v.gain, now, loud.map(([x, k]) => [x, k * g * 0.55]));
    mouth.connect(drive).connect(v).connect(this.to);
  }
  noise({ t = 0.3, f = 1000, f2 = f, q = 1, g = 0.3, type = 'bandpass', at = 0, attack = 0.005 }) {
    if (!this.ctx) return;
    const c = this.ctx, now = c.currentTime + at;
    const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain();
    s.buffer = this.noiseBuf;
    b.type = type;
    b.Q.value = q;
    // Never quite the same twice.
    const vary = 0.93 + Math.random() * 0.14;
    b.frequency.setValueAtTime(f * vary, now);
    b.frequency.exponentialRampToValueAtTime(Math.max(20, f2 * vary), now + t);
    v.gain.setValueAtTime(0.0001, now);
    v.gain.exponentialRampToValueAtTime(Math.max(0.0001, g), now + attack); // (a ramp to nothing is an error)
    v.gain.exponentialRampToValueAtTime(0.0001, now + t);
    s.connect(b).connect(v).connect(this.to);
    s.start(now, Math.random());
    s.stop(now + t + 0.05);
  }
  tone({ t = 0.3, f = 200, f2 = f, g = 0.2, type = 'sawtooth', at = 0, attack = 0.005, cut = 6000 }) {
    if (!this.ctx) return;
    const c = this.ctx, now = c.currentTime + at;
    const o = c.createOscillator(), v = c.createGain(), b = c.createBiquadFilter();
    o.type = type;
    b.type = 'lowpass';
    b.frequency.value = cut;
    o.frequency.setValueAtTime(f, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + t);
    v.gain.setValueAtTime(0.0001, now);
    v.gain.exponentialRampToValueAtTime(Math.max(0.0001, g), now + attack); // (a ramp to nothing is an error)
    v.gain.exponentialRampToValueAtTime(0.0001, now + t);
    o.connect(b).connect(v).connect(this.to);
    o.start(now);
    o.stop(now + t + 0.05);
  }
  /** The air of the place: two bands of wind, retuned from world to world. */
  wind() {
    this.airLow = this.hiss(400, 0.8);
    this.airHigh = this.hiss(2600, 0.7);
    this.nextNow = this.ctx.currentTime + 3;
  }
  /** Tune the air to a place and its gusts, and let its small sounds come by. `rush` 0..1 is the wind of his own speed. */
  place(kind, gust = 0, rush = 0) {
    const w = PLACES[this.deep ? 'deep' : kind] ?? PLACES.arctic, now = this.ctx.currentTime, swell = 1 + w.gust * (gust - 0.35);
    const set = (param, v, slow = 0.5) => param.setTargetAtTime(v, now, slow);
    for (const [v, [f, q, g], up] of [[this.airLow, w.low, 0.9], [this.airHigh, w.high, 0.5]]) {
      set(v.band.frequency, f * (0.82 + gust * 0.5 + rush * up));
      set(v.band.Q, q);
      set(v.gain, g * Math.max(0.3, swell) * (1 + rush * 1.6));
    }
    set(this.room.gain, w.echo);
    if (now < this.nextNow) return;
    this.nextNow = now + w.gap * (0.4 + Math.random() * 1.2);
    if (w.now.length) this.play(w.now[Math.floor(Math.random() * w.now.length)], { pan: Math.random() * 1.6 - 0.8, far: 0.35 + Math.random() * 0.4 });
  }
  /** Where the next sounds come from: `pan` -1 left to 1 right, `far` 0 here to 1 a long way off. Nothing: all round. */
  from(pan = 0, far = 0) {
    this.side = pan || far ? { pan: clamp(pan, -1, 1), far: clamp(far, 0, 1) } : null;
  }
  /** What a sound plays into: the mix, by way of its place to the left or right. */
  get to() {
    return this.spot ?? this.out;
  }
  beamSetup() {
    const c = this.ctx;
    const v = (this.beamGain = c.createGain());
    v.gain.value = 0;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1900;
    for (const [hz, type, g] of [[92, 'sawtooth', 0.35], [184.8, 'square', 0.14], [741, 'sawtooth', 0.07]]) {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type;
      o.frequency.value = hz;
      og.gain.value = g;
      o.connect(og).connect(f);
      o.start();
    }
    f.connect(v).connect(this.out);
    this.frost = this.hiss(3800, 1.4);
    this.edge = this.hiss(950, 0.5);
    // The jet ski: two rough notes a little apart, brighter as he speeds up.
    this.motor = { gain: c.createGain(), cut: c.createBiquadFilter(), notes: [] };
    this.motor.gain.gain.value = 0;
    this.motor.cut.type = 'lowpass';
    for (const type of ['sawtooth', 'square']) {
      const o = c.createOscillator();
      o.type = type;
      o.connect(this.motor.cut);
      o.start();
      this.motor.notes.push(o);
    }
    this.motor.cut.connect(this.motor.gain).connect(this.out);
    // The jet suit: a roar low down, the tearing sound of the flame above it, and four little turbines whining, each
    // a hair out of tune with the next.
    this.jets = { roar: this.hiss(170, 0.5), tear: this.hiss(1100, 0.6), whine: this.gain(0, this.out), notes: [] };
    for (const k of [1, 1.013, 1.5, 1.52]) {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.connect(this.jets.whine);
      o.start();
      this.jets.notes.push([o, k]);
    }
  }
  /** A steady band of noise, silent until its gain is raised: the ice ray, and the board's edge on snow. */
  hiss(hz, q) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain();
    s.buffer = this.noiseBuf;
    s.loop = true;
    b.type = 'bandpass';
    b.frequency.value = hz;
    b.Q.value = q;
    v.gain.value = 0;
    s.connect(b).connect(v).connect(this.out);
    s.start();
    v.band = b;
    return v;
  }
  /** Beam hum plus a war-drum pulse while `fighting`. */
  update(firing, fighting, boss, { weapon = 'laser', carve = 0, engine = 0, prop = false, air = 'arctic', gust = 0, rush = 0, jets = 0 } = {}) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.place(air, gust, rush);
    this.beamGain.gain.setTargetAtTime(firing && weapon === 'laser' ? 0.3 : 0, now, 0.03);
    this.frost.gain.setTargetAtTime(firing && weapon === 'freeze' ? 0.3 : 0, now, 0.04);
    this.edge.gain.setTargetAtTime(carve * 0.3, now, 0.05);
    this.motor.gain.gain.setTargetAtTime(engine ? 0.05 + engine * 0.05 : 0, now, 0.08);
    // The sea plane's engine is a deeper, steadier drone than the jet ski's.
    this.motor.notes.forEach((o, i) => o.frequency.setTargetAtTime(prop ? (34 + engine * 46) * (1 + i * 0.5) : (48 + engine * 95) * (1 + i * 0.507), now, 0.09));
    this.motor.cut.frequency.setTargetAtTime(prop ? 200 + engine * 520 : 260 + engine * 900, now, 0.09);
    // `jets` is how hard they are burning: about 0.7 cruising, 1.6 in a rocket punch.
    const flutter = 0.88 + Math.random() * 0.24;
    this.jets.roar.gain.setTargetAtTime(jets * 0.34 * flutter, now, 0.05);
    this.jets.roar.band.frequency.setTargetAtTime(110 + jets * 150, now, 0.06);
    this.jets.tear.gain.setTargetAtTime(jets * jets * 0.075 * flutter, now, 0.05);
    this.jets.tear.band.frequency.setTargetAtTime(480 + jets * 620, now, 0.06);
    this.jets.whine.gain.setTargetAtTime(jets ? 0.004 + jets * 0.004 : 0, now, 0.08);
    for (const [o, k] of this.jets.notes) o.frequency.setTargetAtTime((420 + jets * 620) * k, now, 0.12);
    if (!fighting) {
      this.nextBeat = Math.max(this.nextBeat, now);
      this.beat = 0;
      return;
    }
    if (this.nextBeat < now - 0.5) this.nextBeat = now;
    while (this.nextBeat < now + 0.15) {
      const at = Math.max(0, this.nextBeat - now);
      const i = this.beat % 16;
      if ([0, 3, 6, 8, 11, 14].includes(i)) this.tone({ f: i % 8 ? 92 : 74, f2: 40, t: 0.3, g: i % 8 ? 0.22 : 0.42, type: 'sine', at });
      if (i % 4 === 2) this.noise({ f: 5200, t: 0.05, g: 0.04, type: 'highpass', at });
      if (i % 2 === 0) {
        const root = [55, 55, 65.4, 49][Math.floor(this.beat / 16) % 4] * (boss ? 0.943 : 1);
        this.tone({ f: root * (i % 8 === 6 ? 1.5 : 1), t: 0.2, g: 0.11, cut: boss ? 620 : 420, at });
      }
      this.nextBeat += boss ? 0.135 : 0.15;
      this.beat++;
    }
  }
  play(name, opts) {
    if (!this.ctx) return;
    // Off to one side, or further off: quieter and duller.
    const side = opts?.pan !== undefined && opts.far !== undefined ? opts : this.side;
    if (side && !this.spot) {
      const p = this.ctx.createStereoPanner(), v = this.gain(1 - side.far * 0.75), dull = this.filter('lowpass', 15000 * (1 - side.far) ** 2 + 1100, 0.5);
      p.pan.value = side.pan;
      v.connect(dull).connect(p).connect(this.out);
      this.spot = v;
    }
    try {
      this.sound(name, opts);
    } finally {
      this.spot = null;
    }
  }
  sound(name, opts) {
    const n = (o) => this.noise(o), t = (o) => this.tone(o);
    switch (name) {
      case 'blast': t({ f: 900, f2: 60, t: 0.55, g: 0.4 }); n({ f: 2600, f2: 180, t: 0.6, g: 0.5 }); t({ f: 120, f2: 34, t: 0.5, g: 0.5, type: 'sine' }); break;
      case 'roar': this.roar(); break;
      case 'papa': this.papa(opts ?? {}); break;
      case 'toss': {
        const g = opts?.gain ?? 1, f = [1500, 950, 2000][opts?.who ?? 0];
        n({ f: f * 0.6, f2: f * 1.8, t: 0.12, g: 0.22 * g, q: 1.2 });
        break;
      }
      case 'snowhit': {
        const g = opts?.gain ?? 1;
        n({ f: opts?.big ? 900 : 2300, f2: opts?.big ? 90 : 500, t: opts?.big ? 0.6 : 0.12, g: (opts?.big ? 0.7 : 0.32) * g, q: 0.6 });
        t({ f: opts?.big ? 120 : 260, f2: 60, t: opts?.big ? 0.4 : 0.08, g: 0.25 * g, type: 'sine' });
        break;
      }
      // A marmot's alarm: one piercing note, bent up at the end. The king's is longer, and lower.
      case 'whistle': {
        const k = opts?.king ? 0.72 : 1;
        for (let i = 0; i < (opts?.king ? 3 : 1); i++) t({ f: 2250 * k, f2: 2750 * k, t: opts?.king ? 0.3 : 0.24, g: 0.2, type: 'sine', at: i * 0.34, attack: 0.02 });
        break;
      }
      case 'squeak': {
        const k = opts?.low ? 0.4 : 1, m = opts?.short ? 1 : 3;
        for (let i = 0; i < m; i++) t({ f: (1500 + Math.random() * 500) * k, f2: (2500 + Math.random() * 600) * k, t: 0.07, g: 0.13, type: 'triangle', at: i * 0.08 });
        break;
      }
      case 'chitter': {
        const k = opts?.king ? 0.3 : 1;
        for (let i = 0; i < 6; i++) t({ f: 900 * k, f2: 620 * k, t: 0.055, g: 0.24, type: 'square', cut: 2400 * k, at: i * 0.07 });
        if (opts?.king) t({ f: 82, f2: 128, t: 0.6, g: 0.3, cut: 500, attack: 0.1 });
        break;
      }
      case 'cubroar': {
        // Trying to sound like their father, and very nearly managing.
        const k = [1, 0.85, 1.35][opts?.who ?? 0];
        // A gulp of air, then "Raaa-aow!", and it cracks in the middle.
        n({ f: 1500 * k, f2: 2300 * k, t: 0.11, g: 0.16, q: 1, attack: 0.07 });
        this.throat({ at: 0.1, t: 0.85, g: 0.85, rasp: 0.75, flutter: 41, air: 0.4, sub: 0.25, pitch: k, f: [[0, 215], [0.12, 330], [0.4, 300], [0.44, 455], [0.52, 330], [0.85, 190]], vowel: [[0, 420, 1000], [0.15, 950, 1650], [0.55, 880, 1500], [0.85, 420, 900]], loud: [[0, 0], [0.05, 0.9], [0.5, 1], [0.7, 0.55], [0.85, 0]] });
        break;
      }
      // ── Down the drain ──
      // Water going round a hole too small for it: a run of falling, bubbling notes.
      case 'gurgle': {
        const m = opts?.long ? 16 : 7;
        for (let i = 0; i < m; i++) { const f = 170 + Math.random() * 190; t({ f, f2: f * (1.5 + Math.random()), t: 0.09 + Math.random() * 0.06, g: 0.3, type: 'sine', at: i * 0.105 + Math.random() * 0.05, attack: 0.012 }); }
        n({ f: 420, f2: opts?.long ? 1300 : 500, t: m * 0.11, g: opts?.long ? 0.34 : 0.14, q: 1.4, attack: 0.2 });
        break;
      }
      case 'plugPop': t({ f: 210, f2: 980, t: 0.08, g: 0.6, type: 'sine' }); n({ f: 1800, f2: 500, t: 0.12, g: 0.4 }); t({ f: 90, f2: 45, t: 0.4, g: 0.5, type: 'sine', at: 0.06 }); break;
      case 'whoosh': n({ f: 300, f2: 2600, t: 0.9, g: 0.5, q: 0.8, attack: 0.3 }); t({ f: 70, f2: 150, t: 0.9, g: 0.3, type: 'sine', attack: 0.3 }); break;
      // Rushing water, laid end to end for as long as it goes on.
      case 'sluice': { const g = opts?.k ?? 1; n({ f: 900 + Math.random() * 500, f2: 700, t: 0.55, g: 0.2 * g, q: 0.5, attack: 0.16 }); n({ f: 230, f2: 180, t: 0.55, g: 0.3 * g, q: 0.9, attack: 0.16 }); if (Math.random() < 0.4) t({ f: 260, f2: 520, t: 0.08, g: 0.12 * g, type: 'sine' }); break; }
      // Each pearl in a row a step higher.
      case 'pearl': { const f = 880 * 2 ** ([0, 2, 4, 7, 9][(opts?.n ?? 1) % 5] / 12); t({ f, t: 0.35, g: 0.2, type: 'sine' }); t({ f: f * 2.01, t: 0.22, g: 0.1, type: 'sine', at: 0.03 }); t({ f: f * 0.5, f2: f * 0.9, t: 0.05, g: 0.2, type: 'sine' }); break; }
      case 'snap': n({ f: 3200, f2: 900, t: 0.045, g: 0.5, q: 1 }); t({ f: 520, f2: 160, t: 0.07, g: 0.35, type: 'triangle' }); n({ f: 500, f2: 1500, t: 0.16, g: 0.22, at: 0.03 }); break;
      case 'claws': for (const at of [0, 0.09, 0.15]) n({ f: 3400, f2: 2200, t: 0.025, g: 0.32, q: 3, at }), t({ f: 900, f2: 500, t: 0.03, g: 0.14, type: 'square', cut: 2500, at }); break;
      case 'inflate': for (let i = 0; i < 5; i++) n({ f: 500 + i * 160, f2: 900 + i * 220, t: 0.13, g: 0.24, q: 2, at: i * 0.17, attack: 0.05 }), t({ f: 130 + i * 38, f2: 170 + i * 46, t: 0.14, g: 0.2, type: 'triangle', at: i * 0.17, attack: 0.03 }); break;
      case 'spines': n({ f: 1400, f2: 5200, t: 0.22, g: 0.5, q: 1.2 }); for (let i = 0; i < 4; i++) t({ f: 1900 + i * 420, f2: 900, t: 0.09, g: 0.09, type: 'triangle', at: i * 0.018 }); t({ f: 300, f2: 70, t: 0.3, g: 0.35, type: 'sine' }); break;
      // Clockwork: a key being turned; and the spring running down, slower and slower.
      case 'windKey': for (let i = 0; i < 5; i++) n({ f: 2700, f2: 1700, t: 0.022, g: 0.3, q: 4, at: i * 0.055 }), t({ f: 640, f2: 420, t: 0.025, g: 0.12, type: 'square', cut: 2000, at: i * 0.055 }); break;
      case 'rundown': for (let i = 0, at = 0; i < 12; i++, at += 0.045 + i * 0.013) n({ f: 2500 - i * 110, f2: 1500, t: 0.025, g: 0.28, q: 4, at }), t({ f: 560 - i * 28, f2: 330, t: 0.04, g: 0.12, type: 'square', cut: 1700, at }); t({ f: 210, f2: 74, t: 1, g: 0.14, type: 'triangle', at: 0.1 }); break;
      case 'sproing': for (let i = 0; i < 9; i++) t({ f: 340 + (i % 2) * 230 - i * 12, f2: 240 + (i % 2) * 260, t: 0.09, g: 0.26 * (1 - i / 10), type: 'triangle', at: i * 0.055 }); n({ f: 3600, f2: 1200, t: 0.1, g: 0.3 }); break;
      case 'harpoon': n({ f: 2600, f2: 500, t: 0.09, g: 0.55 }); t({ f: 480, f2: 90, t: 0.16, g: 0.35, type: 'triangle' }); t({ f: 1500, f2: 1100, t: 0.25, g: 0.07, type: 'sine', at: 0.02 }); break;
      case 'fizz': n({ f: 6200, f2: 8200, t: 0.75, g: 0.22, q: 0.7, attack: 0.1 }); for (let i = 0; i < 9; i++) t({ f: 1700 + Math.random() * 2200, f2: 2600, t: 0.03, g: 0.06, type: 'sine', at: Math.random() * 0.7 }); break;
      case 'fizzBoom':
        t({ f: 150, f2: 38, t: 0.5, g: 0.65, type: 'sine' });
        n({ f: 1200, f2: 130, t: 0.45, g: 0.6 });
        n({ f: 7000, f2: 3500, t: 1, g: 0.2, q: 0.7, at: 0.06, attack: 0.05 });
        for (let i = 0; i < 6; i++) t({ f: 1050 * 2 ** ([0, 4, 7, 12, 16, 19][i] / 12), t: 0.3, g: 0.055, type: 'sine', at: 0.08 + i * 0.045 });
        break;
      // Rubber. The toy, the big one breathing in, letting go, and the end of him.
      case 'squeakToy': { const k = opts?.small ? 1.5 : 1, L = opts?.long ? 0.34 : 0.13; t({ f: 780 * k, f2: 1420 * k, t: L, g: 0.22, type: 'triangle', attack: 0.015 }); t({ f: 1560 * k, f2: 2870 * k, t: L, g: 0.08, type: 'sine', attack: 0.015 }); t({ f: 1240 * k, f2: 690 * k, t: L * 0.8, g: 0.18, type: 'triangle', at: L * 1.05 }); break; }
      case 'squeezeIn': t({ f: 520, f2: 170, t: 0.75, g: 0.22, type: 'triangle' }); n({ f: 1500, f2: 420, t: 0.75, g: 0.3, q: 1.6, attack: 0.1 }); break;
      case 'squeal': t({ f: 460, f2: 1650, t: 0.2, g: 0.45, type: 'sawtooth', cut: 4200 }); t({ f: 1650, f2: 1050, t: 0.6, g: 0.34, type: 'triangle', at: 0.18 }); t({ f: 3280, f2: 2080, t: 0.6, g: 0.1, type: 'sine', at: 0.18 }); t({ f: 110, f2: 46, t: 0.6, g: 0.5, type: 'sine' }); break;
      case 'quack': {
        const k = opts?.last ? 1.25 : 0.62;
        for (let i = 0; i < (opts?.last ? 1 : 2); i++) this.throat({ at: i * 0.27, t: 0.25, g: 0.9, rasp: 0.85, flutter: 58, air: 0.15, sub: 0.3, pitch: k, f: [[0, 330], [0.05, 420], [0.25, 250]], vowel: [[0, 700, 1300], [0.06, 1150, 1900], [0.25, 620, 1150]] });
        break;
      }
      case 'duckBoing': { const f = 125 + (opts?.n ?? 1) * 24; for (let i = 0; i < 5; i++) t({ f: f * (i % 2 ? 1.75 : 1), f2: f * (i % 2 ? 1 : 1.75), t: 0.08, g: 0.46 * (1 - i / 6), type: 'triangle', at: i * 0.075 }); t({ f: 74, f2: 40, t: 0.3, g: 0.55, type: 'sine' }); t({ f: 900, f2: 1500, t: 0.09, g: 0.16, type: 'triangle', at: 0.05 }); break; }
      case 'spit': t({ f: 300, f2: 900, t: 0.09, g: 0.36, type: 'sine' }); n({ f: 900, f2: 2600, t: 0.12, g: 0.25 }); break;
      case 'raspberry': { const k = 1 + (opts?.k ?? 0) * 1.1; for (let i = 0; i < 9; i++) t({ f: (120 + Math.random() * 46) * k, f2: 100 * k, t: 0.032, g: 0.3, type: 'sawtooth', cut: 1500, at: i * 0.034 }); n({ f: 1700 * k, f2: 1300, t: 0.32, g: 0.16, q: 1.2 }); break; }
      case 'knock': t({ f: 240, f2: 130, t: 0.09, g: 0.35, type: 'triangle' }); n({ f: 1100, f2: 400, t: 0.07, g: 0.22 }); break;
      case 'thud': t({ f: 120, f2: 42, t: 0.28, g: 0.5, type: 'sine' }); n({ f: 700, f2: 120, t: 0.25, g: 0.3, q: 0.6 }); break;
      case 'rumble': t({ f: 46, f2: 70, t: 0.8, g: 0.5, type: 'sine', attack: 0.15 }); n({ f: 160, f2: 340, t: 0.8, g: 0.35, q: 0.8, attack: 0.2 }); break;
      case 'timber':
        // Fibres giving way, then the long groan of it going over.
        for (let i = 0; i < 6; i++) n({ f: 1800 + Math.random() * 1500, f2: 500, t: 0.05, g: 0.45, at: i * 0.07 + Math.random() * 0.03 });
        t({ f: 150, f2: 70, t: 0.8, g: 0.2, cut: 700, attack: 0.15, at: 0.15 });
        n({ f: 300, f2: 1400, t: 0.85, g: 0.3, q: 0.7, attack: 0.4, at: 0.1 });
        break;
      case 'claw':
        // One rip per paw, the slap where they land, and a short snarl behind them.
        for (const [at, f, g] of [[0, 1100, 0.9], [0.075, 800, 1.1]]) {
          n({ f, f2: f * 4.2, t: 0.15, g, q: 0.9, at });
          n({ f: f * 4, f2: f * 2, t: 0.09, g: g * 0.45, q: 2.5, at: at + 0.03 });
        }
        t({ f: 170, f2: 48, t: 0.2, g: 0.5, type: 'triangle', at: 0.13 });
        this.throat({ t: 0.36, g: 0.4, rasp: 0.9, flutter: 38, air: 0.5, f: [[0, 105], [0.1, 142], [0.36, 80]], vowel: [[0, 450, 950], [0.12, 720, 1250], [0.36, 380, 800]] });
        break;
      case 'hit': n({ f: 1500, f2: 300, t: 0.13, g: 0.4 }); t({ f: 190, f2: 70, t: 0.14, g: 0.28, type: 'square', cut: 900 }); t({ f: 105, f2: 42, t: 0.17, g: 0.34, type: 'sine' }); n({ f: 4600, f2: 2600, t: 0.03, g: 0.16, q: 0.8 }); break;
      // The bear takes one: "Hungh!", the wind knocked out of him. A cub's is a yelp.
      case 'hurt':
        t({ f: 120, f2: 48, t: 0.2, g: 0.42, type: 'sine' });
        if (opts?.cub !== undefined) this.throat({ t: 0.3, g: 0.45, rasp: 0.2, air: 0.25, pitch: [1, 0.88, 1.3][opts.cub], f: [[0, 420], [0.06, 640], [0.3, 380]], vowel: [[0, 900, 1700], [0.3, 600, 1300]] });
        else this.throat({ t: 0.42, g: 0.6, rasp: 0.7, flutter: 36, air: 0.55, f: [[0, 165], [0.06, 138], [0.42, 82]], vowel: [[0, 640, 1050], [0.1, 560, 980], [0.42, 330, 760]] });
        break;
      // Breath: a huff out through the nose, deeper when he's been running.
      case 'huff': { const g = 2.2 * Math.min(1, opts?.gain ?? 1); n({ f: 620, f2: 330, t: 0.3 + g * 0.06, g: 0.075 * g, q: 0.8, attack: 0.05 }); n({ f: 1900, f2: 1100, t: 0.22, g: 0.018 * g, q: 0.7, attack: 0.04 }); break; }
      // Up he goes, with a grunt.
      case 'hup': this.throat({ t: 0.17, g: 0.17, rasp: 0.5, air: 0.7, f: [[0, 108], [0.07, 134], [0.17, 112]], vowel: [[0, 480, 900], [0.17, 420, 800]] }); n({ f: 900, f2: 1600, t: 0.12, g: 0.07, attack: 0.03 }); break;
      case 'step': {
        const g = 1.7 * (opts?.gain ?? 1) * (0.8 + Math.random() * 0.4) * (1 + (opts?.hard ?? 0)) * Math.min(1, 0.45 + (opts?.size ?? 1) * 0.55), hi = 1.5 - (opts?.size ?? 1) * 0.5;
        // Snow squeaks and packs, sand scuffs, dust hardly speaks at all. Always two parts: heel, then toes.
        if (opts?.ground === 'sand') { n({ f: 1300 * hi, f2: 500, t: 0.1, g: 0.1 * g, q: 0.6, attack: 0.015 }); n({ f: 2400 * hi, f2: 1500, t: 0.09, g: 0.045 * g, q: 0.6, at: 0.05, attack: 0.02 }); }
        else if (opts?.ground === 'dust') { n({ f: 620 * hi, f2: 240, t: 0.13, g: 0.17 * g, q: 0.7, attack: 0.01 }); n({ f: 3600, f2: 2200, t: 0.12, g: 0.022 * g, q: 0.6, at: 0.04, attack: 0.03 }); }
        else {
          n({ f: 2300 * hi, f2: 1000, t: 0.07, g: 0.13 * g, q: 0.9 });
          n({ f: 3300 * hi, f2: 1700, t: 0.05, g: 0.085 * g, q: 1.4, at: 0.035 + Math.random() * 0.015 });
          if (opts?.ground === 'crust') n({ f: 5200, f2: 3000, t: 0.03, g: 0.06 * g, q: 3, at: 0.02 });
        }
        t({ f: 92 * hi, f2: 46, t: 0.09, g: 0.15 * g, type: 'sine' });
        break;
      }
      case 'land': { const g = opts?.gain ?? 1; t({ f: 98, f2: 36, t: 0.26, g: 0.45 * g, type: 'sine' }); n({ f: 1500, f2: 260, t: 0.2, g: 0.26 * g, q: 0.6 }); n({ f: 3200, f2: 1600, t: 0.16, g: 0.08 * g, q: 0.8, at: 0.05, attack: 0.03 }); break; }
      // A wolf's last yelp; bigger animals groan.
      case 'yelp': { const k = opts?.pitch ?? 1; if (k > 0.8) this.throat({ t: 0.42, g: 0.34, rasp: 0.25, air: 0.2, sub: 0.1, pitch: k, f: [[0, 330], [0.07, 620], [0.16, 480], [0.42, 210]], vowel: [[0, 700, 1500], [0.42, 420, 950]] }); else this.throat({ t: 0.95, g: 0.5, rasp: 0.8, flutter: 24, air: 0.4, pitch: k, f: [[0, 150], [0.15, 190], [0.95, 62]], vowel: [[0, 620, 1100], [0.95, 280, 640]] }); break; }
      // ── What the places say by themselves.
      case 'drip': { const f = 900 + Math.random() * 900; t({ f, f2: f * 1.7, t: 0.055, g: 0.22, type: 'sine', attack: 0.002 }); if (Math.random() < 0.4) t({ f: f * 1.2, f2: f * 1.9, t: 0.05, g: 0.12, type: 'sine', at: 0.16 }); break; }
      case 'icetick': for (let i = 0; i < 3; i++) n({ f: 3200 + Math.random() * 2600, f2: 1500, t: 0.03, g: 0.1, q: 5, at: i * 0.05 * Math.random() }); break;
      case 'icegroan': t({ f: 118, f2: 64, t: 1.7, g: 0.11, cut: 380, attack: 0.5 }); t({ f: 121, f2: 71, t: 1.6, g: 0.08, cut: 420, attack: 0.6 }); break;
      case 'bird': { const f = 2600 + Math.random() * 900; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) t({ f: f * (i % 2 ? 0.84 : 1), f2: f * (i % 2 ? 0.8 : 1.06), t: 0.1, g: 0.055, type: 'sine', at: i * 0.15, attack: 0.02 }); break; }
      case 'creak': for (let i = 0; i < 7; i++) t({ f: 230 + i * 9, f2: 205, t: 0.035, g: 0.07, cut: 1100, at: i * 0.055 + Math.random() * 0.02 }); break;
      case 'lap': n({ f: 480, f2: 900, t: 0.7, g: 0.12, q: 0.6, attack: 0.3 }); n({ f: 2600, f2: 1500, t: 0.5, g: 0.03, q: 0.5, at: 0.3, attack: 0.15 }); break;
      case 'gull': for (let i = 0; i < 3; i++) t({ f: 1250, f2: 860, t: 0.24, g: 0.05, cut: 2600, at: i * 0.32, attack: 0.05 }); break;
      case 'plop': t({ f: 70 + Math.random() * 50, f2: 190, t: 0.16, g: 0.3, type: 'sine', attack: 0.03 }); n({ f: 500, f2: 220, t: 0.18, g: 0.09, q: 0.8, at: 0.1 }); break;
      case 'moan': t({ f: 196, f2: 240, t: 2.6, g: 0.045, type: 'sine', attack: 1 }); t({ f: 293, f2: 262, t: 2.4, g: 0.03, type: 'sine', attack: 1.1, at: 0.3 }); break;
      case 'blub': for (let i = 0; i < 5; i++) t({ f: 330 + Math.random() * 420, f2: 850 + Math.random() * 500, t: 0.07, g: 0.1, type: 'sine', at: i * 0.07 + Math.random() * 0.05 }); break;
      case 'farwhale': t({ f: 210, f2: 390, t: 1.3, g: 0.07, type: 'sine', attack: 0.4 }); t({ f: 390, f2: 160, t: 1.7, g: 0.07, type: 'sine', at: 1.2, attack: 0.2 }); break;
      case 'growl': {
        // It gathers in the chest with the teeth shut, then the lip lifts. Small throats bark it out quicker.
        const k = opts?.pitch ?? 1, T = k > 1.4 ? 0.42 : 0.8;
        this.throat({ t: T, g: 0.5, rasp: 1, flutter: 25 * Math.min(1.6, k), air: 0.45, pitch: k, f: [[0, 72], [T * 0.55, 92], [T * 0.75, 128], [T, 84]], vowel: [[0, 280, 720], [T * 0.6, 380, 950], [T * 0.78, 640, 1500], [T, 340, 900]], loud: [[0, 0], [0.12, 0.5], [T * 0.6, 0.7], [T * 0.78, 1], [T, 0]] });
        break;
      }
      // A slap, the water thrown up, and drops coming down after.
      case 'splash': n({ f: 1400, f2: 240, t: 0.8, g: 0.36, q: 0.6 }); t({ f: 130, f2: 52, t: 0.2, g: 0.26, type: 'sine' }); n({ f: 5200, f2: 2600, t: 0.6, g: 0.09, q: 0.6, at: 0.06, attack: 0.08 }); for (let i = 0; i < 6; i++) t({ f: 700 + Math.random() * 900, f2: 1500 + Math.random() * 700, t: 0.04, g: 0.05, type: 'sine', at: 0.3 + Math.random() * 0.55 }); break;
      case 'slam': t({ f: 88, f2: 24, t: 1, g: 0.8, type: 'sine' }); n({ f: 900, f2: 70, t: 1.1, g: 0.7, q: 0.5 }); n({ f: 3800, f2: 900, t: 0.07, g: 0.35, q: 0.7 }); for (let i = 0; i < 6; i++) n({ f: 900 + Math.random() * 1800, f2: 400, t: 0.06, g: 0.12, q: 2, at: 0.25 + Math.random() * 0.7 }); break;
      case 'shatter': for (let i = 0; i < 9; i++) t({ f: 1700 + Math.random() * 3600, f2: 900, t: 0.25, g: 0.06, type: 'triangle', at: i * 0.055 }); n({ f: 3200, f2: 320, t: 1.1, g: 0.5, q: 0.5 }); break;
      case 'crack': for (let i = 0; i < 4; i++) n({ f: 2400 + Math.random() * 2600, f2: 700, t: 0.07, g: 0.34, q: 2, at: i * 0.035 + Math.random() * 0.02 }); t({ f: 240, f2: 60, t: 0.22, g: 0.3, type: 'triangle' }); break;
      case 'bolt': t({ f: 1250, f2: 240, t: 0.2, g: 0.16, type: 'square', cut: 3200 }); break;
      case 'charge': t({ f: 130, f2: 1150, t: 1.1, g: 0.2, attack: 0.5 }); break;
      case 'laser': t({ f: 155, f2: 118, t: 1.9, g: 0.34, cut: 2300 }); t({ f: 311, f2: 233, t: 1.9, g: 0.18, type: 'square', cut: 1800 }); break;
      case 'whale': t({ f: 330, f2: 720, t: 0.7, g: 0.22, type: 'sine', attack: 0.15 }); t({ f: 720, f2: 190, t: 1.1, g: 0.22, type: 'sine', at: 0.65, attack: 0.1 }); break;
      case 'bigcat': this.roar({ cat: true, gain: 0.9, ...opts }); break;
      case 'spike': n({ f: 5200, f2: 1900, t: 0.07, g: 0.2, q: 1.5 }); t({ f: 2300, f2: 620, t: 0.08, g: 0.1, type: 'triangle' }); t({ f: 170, f2: 70, t: 0.06, g: 0.22, type: 'sine' }); break;
      case 'spikeHit': t({ f: 2900 + Math.random() * 900, f2: 1700, t: 0.12, g: 0.09, type: 'triangle' }); n({ f: 3200, f2: 900, t: 0.06, g: 0.2, q: 1.5 }); break;
      case 'eat': t({ f: 520, f2: 790, t: 0.1, g: 0.14, type: 'triangle' }); t({ f: 790, f2: 1050, t: 0.13, g: 0.14, type: 'triangle', at: 0.09 }); break;
      case 'trumpet':
        // A great brassy blare that climbs, wavers at the top, and cracks on the way down.
        t({ f: 260, f2: 560, t: 0.45, g: 0.26, cut: 2600, attack: 0.08 });
        t({ f: 560, f2: 470, t: 0.9, g: 0.26, cut: 2400, at: 0.42, attack: 0.03 });
        t({ f: 280, f2: 236, t: 1.1, g: 0.16, type: 'square', cut: 1500, at: 0.2, attack: 0.1 });
        t({ f: 470, f2: 300, t: 0.45, g: 0.18, cut: 1800, at: 1.25 });
        n({ f: 900, f2: 1700, t: 1.4, g: 0.16, q: 1.2, attack: 0.1 });
        break;
      case 'swing': {
        // The blade's hum dipping and rising as it whips through the air: deeper for the chop and the somersault.
        const m = opts?.move, deep = m === 'chop' || m === 'leap' ? 0.7 : m === 'thrust' || m === 'fence' ? 1.3 : m === 'slash' || m === 'reel' ? 0.85 : 1;
        // One whoosh per time round: a spin goes round twice, quickly; a twirl five times as the blade whirls;
        // three for the blade overhead, one for each of the fencer's stabs.
        const turns = m === 'spin' ? 4 : m === 'twirl' ? 5 : m === 'wheel' ? 3 : m === 'fence' || m === 'reel' ? 2 : 1, gap = m === 'twirl' ? 0.11 : 0.16;
        const len = m === 'spin' ? 0.17 : m === 'twirl' ? 0.12 : m === 'chop' ? 0.32 : m === 'leap' ? 0.5 : m === 'thrust' || m === 'fence' ? 0.18 : m === 'slash' ? 0.34 : 0.26;
        for (let i = 0; i < turns; i++) {
          const at = i * gap;
          t({ f: 96 * deep, f2: 150 * deep, t: len, g: 0.38, cut: 1400, attack: 0.03, at });
          t({ f: 192 * deep, f2: 300 * deep, t: len, g: 0.13, type: 'square', cut: 1700, attack: 0.03, at });
          n({ f: 600 * deep, f2: (m === 'rise' ? 3400 : 2600) * deep, t: len - 0.02, g: 0.2, q: 1.4, attack: 0.05, at });
        }
        if (m === 'chop') n({ f: 300, f2: 120, t: 0.3, g: 0.18, q: 0.8, attack: 0.08 });
        break;
      }
      case 'swordslam': t({ f: 140, f2: 30, t: 0.6, g: 0.7, type: 'sine' }); n({ f: 1800, f2: 200, t: 0.5, g: 0.45, q: 0.7 }); t({ f: 900, f2: 300, t: 0.35, g: 0.12, type: 'square', cut: 2500 }); break;
      case 'slice': {
        const big = ['chop', 'spin', 'leap', 'thrust', 'reel'].includes(opts?.move);
        n({ f: 3400, f2: 900, t: 0.16, g: 0.4, q: 1.2 }); t({ f: 330, f2: 110, t: 0.2, g: 0.25, cut: 2200 }); t({ f: big ? 50 : 60, f2: 34, t: big ? 0.25 : 0.15, g: big ? 0.5 : 0.38, type: 'sine' });
        break;
      }
      case 'deflect': t({ f: 1800, f2: 1500, t: 0.3, g: 0.1, type: 'triangle' }); n({ f: 4200, f2: 1600, t: 0.12, g: 0.22, q: 2 }); break;
      case 'sizzle': n({ f: 5200, f2: 2400, t: 0.5, g: 0.22, q: 0.7, attack: 0.02 }); n({ f: 700, f2: 300, t: 0.3, g: 0.18, q: 1 }); break;
      case 'gun': n({ f: 2200, f2: 500, t: 0.05, g: 0.2 }); t({ f: 120, f2: 45, t: 0.06, g: 0.35, type: 'square', cut: 900 }); break;
      case 'shot': {
        // Lower and heavier than a laser: a crack, a chug, and a kick in the chest. No two quite alike.
        const k = 0.94 + Math.random() * 0.12;
        t({ f: 1150 * k, f2: 130, t: 0.1, g: 0.19, type: 'square', cut: 3400 }); n({ f: 2900 * k, f2: 420, t: 0.09, g: 0.27 }); t({ f: 128 * k, f2: 40, t: 0.11, g: 0.46, type: 'sine' });
        break;
      }
      case 'slug': t({ f: 210, f2: 28, t: 0.5, g: 0.85, type: 'sine' }); t({ f: 760, f2: 70, t: 0.32, g: 0.26, type: 'sawtooth', cut: 1900 }); n({ f: 2600, f2: 110, t: 0.45, g: 0.6, q: 0.6 }); n({ f: 6200, f2: 1500, t: 0.1, g: 0.3 }); break;
      case 'press': n({ f: 2200, t: 0.04, g: 0.4, q: 3, at: 0.17 }); t({ f: 180, f2: 900, t: 0.2, g: 0.14, type: 'square', cut: 2500, attack: 0.08 }); break;
      case 'pulse':
        t({ f: 210, f2: 26, t: 0.9, g: 0.75, type: 'sine' });
        n({ f: 900, f2: 4200, t: 0.55, g: 0.5, q: 0.6 });
        for (let i = 0; i < 9; i++) n({ f: 3000 + Math.random() * 3500, t: 0.04, g: 0.35, q: 3, at: 0.05 + i * 0.05 + Math.random() * 0.03 });
        t({ f: 1400, f2: 90, t: 0.6, g: 0.2, type: 'sawtooth', cut: 3500 });
        break;
      case 'swoosh': n({ f: 260, f2: 900, t: 0.4, g: 0.5, q: 0.7, attack: 0.06 }); for (let i = 0; i < 4; i++) t({ f: 320 + Math.random() * 400, f2: 900 + Math.random() * 500, t: 0.07, g: 0.1, type: 'sine', at: 0.08 + i * 0.06 }); break;
      case 'crackle': {
        const T = opts?.t ?? 1.2;
        t({ f: 90, f2: 420, t: T, g: 0.3, type: 'sawtooth', cut: 1600, attack: T * 0.7 });
        for (let i = 0; i < 14; i++) n({ f: 900 + Math.random() * 1600, t: 0.035, g: 0.2 + i * 0.03, q: 3, at: T * Math.sqrt(i / 14) });
        break;
      }
      case 'thunder': n({ f: 2400, f2: 200, t: 0.35, g: 1, q: 0.5 }); t({ f: 1100, f2: 60, t: 0.3, g: 0.5, type: 'square', cut: 3000 }); t({ f: 95, f2: 30, t: 0.8, g: 0.7, type: 'sine' }); break;
      case 'zap': t({ f: 900, f2: 130, t: 0.18, g: 0.16, type: 'square', cut: 3200 }); n({ f: 4200, f2: 1800, t: 0.16, g: 0.25, q: 2 }); break;
      case 'locking': t({ f: 1150, t: 0.045, g: 0.12, type: 'square', cut: 4000 }); break;
      case 'locked': [0, 0.075].forEach((at) => t({ f: 1900, t: 0.06, g: 0.15, type: 'square', cut: 5000, at })); break;
      case 'launch': n({ f: 500, f2: 2600, t: 0.55, g: 0.5, q: 0.6, attack: 0.02 }); n({ f: 1800, f2: 350, t: 0.9, g: 0.2, q: 0.8, attack: 0.1, at: 0.15 }); t({ f: 170, f2: 55, t: 0.25, g: 0.4, type: 'sine' }); break;
      case 'boom': n({ f: 300, f2: 60, t: 1.6, g: 0.3, q: 0.5, at: 0.05, attack: 0.05 }); t({ f: 125, f2: 28, t: 0.6, g: 0.6, type: 'sine' }); n({ f: 1500, f2: 90, t: 0.7, g: 0.6, q: 0.5 }); n({ f: 4200, f2: 900, t: 0.12, g: 0.3 }); break;
      // The launcher: a hollow thoonk, the barrel dropping open, the brass, a round pushed home, the swing, and the clack.
      case 'thump': t({ f: 190, f2: 52, t: 0.26, g: 0.95, type: 'sine' }); t({ f: 420, f2: 130, t: 0.14, g: 0.4, type: 'triangle' }); n({ f: 900, f2: 160, t: 0.3, g: 0.6, q: 0.8 }); n({ f: 2600, f2: 700, t: 0.09, g: 0.3 }); break;
      case 'gl': {
        const s = opts?.step;
        if (s === 'open') { n({ f: 1900, t: 0.04, g: 0.42, q: 4 }); t({ f: 210, f2: 130, t: 0.09, g: 0.24, type: 'triangle', at: 0.03 }); [2700, 3350, 2500].forEach((f, i) => t({ f, t: 0.2, g: 0.06, type: 'sine', at: 0.42 + i * 0.13 })); }
        else if (s === 'load') { n({ f: 800, f2: 1500, t: 0.09, g: 0.3, q: 2 }); t({ f: 170, f2: 95, t: 0.1, g: 0.38, type: 'sine', at: 0.05 }); }
        else if (s === 'flip') n({ f: 420, f2: 1500, t: 0.34, g: 0.34, q: 1.3, attack: 0.16 });
        else { n({ f: 2300, t: 0.05, g: 0.55, q: 3 }); n({ f: 1200, t: 0.07, g: 0.5, q: 3, at: 0.035 }); t({ f: 240, f2: 110, t: 0.11, g: 0.4, type: 'triangle' }); }
        break;
      }
      case 'clink': t({ f: 1500 + Math.random() * 300, f2: 1300, t: 0.12, g: 0.13, type: 'triangle' }); n({ f: 1800, t: 0.04, g: 0.25, q: 3 }); break;
      case 'grenade': t({ f: 105, f2: 22, t: 1, g: 0.95, type: 'sine' }); n({ f: 2200, f2: 70, t: 1, g: 0.85, q: 0.45 }); n({ f: 5000, f2: 900, t: 0.12, g: 0.45 }); n({ f: 260, f2: 50, t: 2.3, g: 0.45, q: 0.5, at: 0.08, attack: 0.08 }); for (let i = 0; i < 6; i++) n({ f: 1600 + Math.random() * 2200, t: 0.03, g: 0.1, q: 3, at: 0.5 + Math.random() * 0.9 }); break;
      case 'pickup': [392, 523.3, 659.3, 1046.5].forEach((f, i) => t({ f, t: 0.32, g: 0.15, type: 'triangle', at: i * 0.07 })); break;
      case 'shadesOn': t({ f: 240, f2: 1900, t: 0.34, g: 0.12, type: 'sine', attack: 0.05 }); t({ f: 1960, t: 0.14, g: 0.08, type: 'sine', at: 0.32 }); n({ f: 1800, t: 0.05, g: 0.25, q: 4 }); break;
      case 'shadesOff': t({ f: 1500, f2: 260, t: 0.22, g: 0.1, type: 'sine' }); n({ f: 1400, t: 0.05, g: 0.22, q: 4, at: 0.14 }); break;
      case 'equip': n({ f: 2600, t: 0.05, g: 0.3, q: 4 }); n({ f: 1500, t: 0.07, g: 0.34, q: 4, at: 0.08 }); t({ f: 300, f2: 620, t: 0.16, g: 0.12, at: 0.08 }); break;
      case 'frozen': for (let i = 0; i < 7; i++) t({ f: 2100 + i * 370, f2: 1500 + i * 330, t: 0.3, g: 0.06, type: 'sine', at: i * 0.03 }); n({ f: 5200, f2: 1800, t: 0.35, g: 0.25, q: 2 }); break;
      // Gulls: a harsh descending cry, twice. Eagles: a long thin scream. The Thunder Eagle: that, and thunder.
      case 'squawk': [0, 0.16].forEach((at) => t({ f: 1250 + Math.random() * 200, f2: 700, t: 0.14, g: 0.12, type: 'sawtooth', cut: 3400, at, attack: 0.01 })); break;
      case 'screech': t({ f: 2300, f2: 1500, t: 0.7, g: 0.13, type: 'sawtooth', cut: 4200, attack: 0.04 }); n({ f: 3000, f2: 1800, t: 0.6, g: 0.18, q: 3 }); break;
      case 'thunderbird': t({ f: 1500, f2: 700, t: 1.1, g: 0.2, type: 'sawtooth', cut: 2600, attack: 0.05 }); t({ f: 2100, f2: 950, t: 1, g: 0.1, type: 'square', cut: 3000, at: 0.05 }); n({ f: 2400, f2: 200, t: 0.4, g: 0.6, q: 0.5, at: 0.3 }); t({ f: 90, f2: 30, t: 0.9, g: 0.6, type: 'sine', at: 0.3 }); break;
      case 'gust': n({ f: 300, f2: 1400, t: 0.9, g: 0.7, q: 0.5, attack: 0.15 }); t({ f: 70, f2: 40, t: 0.8, g: 0.4, type: 'sine' }); break;
      case 'takeoff': n({ f: 400, f2: 1800, t: 1, g: 0.3, q: 0.5, attack: 0.3 }); [392, 587.3, 784].forEach((f, i) => t({ f, t: 0.4, g: 0.1, type: 'triangle', at: 0.2 + i * 0.09 })); break;
      // The countdown: a mission-control beep. Lift-off: a long rolling roar, a thump and a rising whine.
      // The mountain letting go: a deep roar that swells and rolls on, with snow hissing over it.
      case 'avalanche': { const g = opts?.gain ?? 1; n({ f: 160, f2: 90, t: 2.4, g: 0.9 * g, q: 0.4, attack: 0.5 }); t({ f: 34, f2: 26, t: 2.4, g: 0.7 * g, type: 'sine', attack: 0.4 }); n({ f: 2600, f2: 1400, t: 2.2, g: 0.12 * g, q: 0.3, attack: 0.6 }); break; }
      case 'count': t({ f: 880, t: 0.16, g: 0.16, type: 'sine', attack: 0.005 }); t({ f: 1760, t: 0.1, g: 0.05, type: 'sine' }); break;
      case 'ignite': n({ f: 120, f2: 500, t: 2.6, g: 0.7, q: 0.5, attack: 2.2 }); t({ f: 38, f2: 55, t: 2.6, g: 0.6, type: 'sine', attack: 2 }); break;
      case 'liftoff':
        // A crack of ignition, then a long roar that shakes the room, and the whine of the engine climbing.
        n({ f: 3000, f2: 200, t: 0.6, g: 0.9, q: 0.4 }); t({ f: 90, f2: 26, t: 1.2, g: 1, type: 'sine' });
        n({ f: 700, f2: 140, t: 6, g: 1, q: 0.35, attack: 0.05 }); n({ f: 1800, f2: 500, t: 5, g: 0.35, q: 0.5, attack: 0.4 });
        t({ f: 45, f2: 28, t: 5, g: 0.8, type: 'sine' }); t({ f: 110, f2: 1100, t: 5, g: 0.06, type: 'sawtooth', cut: 2200, attack: 1.5 });
        break;
      // Martians: a wobbly ray-gun whoop and a burbling chatter.
      case 'raygun': [0, 0.07, 0.14].forEach((at) => t({ f: 2200, f2: 400, t: 0.09, g: 0.14, type: 'sine', at })); t({ f: 2400, f2: 500, t: 0.22, g: 0.06, type: 'square', cut: 4000 }); break;
      // A martian shriek: a warbling scream that climbs and cracks, over a wet, low snarl.
      case 'martian': {
        const f = 700 + Math.random() * 300;
        for (let i = 0; i < 6; i++) t({ f: f + i * 140, f2: f * 1.9 + i * 60, t: 0.08, g: 0.07, type: 'sawtooth', cut: 3600, at: i * 0.055 });
        t({ f: f * 2.2, f2: f * 0.8, t: 0.42, g: 0.08, type: 'square', cut: 3000, at: 0.3 });
        n({ f: 2200, f2: 900, t: 0.5, g: 0.18, q: 3, attack: 0.04 });
        t({ f: 95, f2: 60, t: 0.6, g: 0.3, cut: 380, type: 'sawtooth' });
        break;
      }
      // ── The jet suit. A piece snapping on: magnets pull, metal claps, a lock turns, one note higher each time.
      case 'clamp': {
        const k = 1.12 ** (opts?.n ?? 0);
        t({ f: 180 * k, f2: 420 * k, t: 0.1, g: 0.09, type: 'triangle' });
        n({ f: 2600, f2: 900, t: 0.06, g: 0.5, q: 1.5, at: 0.02 }); t({ f: 150, f2: 62, t: 0.16, g: 0.5, type: 'sine', at: 0.02 });
        for (const [m, g] of [[1, 0.09], [2.76, 0.05], [5.4, 0.025]]) t({ f: 520 * k * m, t: 0.34, g, type: 'sine', at: 0.02 });
        n({ f: 4200, t: 0.03, g: 0.22, q: 4, at: 0.15 }); t({ f: 1040 * k, t: 0.13, g: 0.05, type: 'sine', at: 0.18 });
        break;
      }
      // A click, a cough, and then they catch.
      case 'jetsOn': for (const at of [0, 0.09]) n({ f: 3200, t: 0.03, g: 0.3, q: 5, at }); n({ f: 500, f2: 150, t: 0.16, g: 0.5, q: 0.6, at: 0.1 }); n({ f: 180, f2: 1500, t: 0.7, g: 0.55, q: 0.5, at: 0.24, attack: 0.12 }); t({ f: 110, f2: 44, t: 0.5, g: 0.6, type: 'sine', at: 0.24 }); t({ f: 240, f2: 1250, t: 1.1, g: 0.05, type: 'triangle', at: 0.2, attack: 0.5 }); break;
      case 'jetLift': n({ f: 2800, f2: 260, t: 0.5, g: 0.8, q: 0.4 }); t({ f: 105, f2: 27, t: 1.1, g: 0.95, type: 'sine' }); n({ f: 900, f2: 170, t: 2.4, g: 0.7, q: 0.4, attack: 0.04 }); t({ f: 300, f2: 1500, t: 1.6, g: 0.05, type: 'triangle', attack: 0.6 }); break;
      // Every jet flat out at once, with a shout behind it.
      case 'rocketPunch':
        n({ f: 420, f2: 3000, t: 0.36, g: 1.3, q: 0.6, attack: 0.02 }); n({ f: 1500, f2: 260, t: 0.7, g: 0.6, q: 0.6, at: 0.16, attack: 0.05 }); t({ f: 140, f2: 44, t: 0.42, g: 1, type: 'sine' }); t({ f: 380, f2: 1700, t: 0.34, g: 0.06, type: 'sawtooth', cut: 2600 });
        this.throat({ t: 0.5, g: 0.85, rasp: 0.85, flutter: 34, air: 0.4, f: [[0, 120], [0.09, 205], [0.5, 128]], vowel: [[0, 450, 900], [0.1, 860, 1350], [0.5, 520, 950]] });
        break;
      case 'punchHit': n({ f: 3400, f2: 500, t: 0.09, g: 1.1, q: 0.6 }); n({ f: 1100, f2: 110, t: 0.42, g: 1, q: 0.5 }); t({ f: 165, f2: 34, t: 0.5, g: 0.9, type: 'sine' }); for (const f of [430, 1190]) t({ f, f2: f * 0.94, t: 0.3, g: 0.06, type: 'sine' }); break;
      // Rings: up a scale of five notes, for as long as he doesn't miss.
      case 'halo': {
        const i = Math.max(0, Math.min(14, (opts?.n ?? 1) - 1)), f = 523.3 * 2 ** (Math.floor(i / 5) + [0, 2, 4, 7, 9][i % 5] / 12);
        for (const [m, g, at] of [[1, 0.15, 0], [2, 0.07, 0.02], [1.5, 0.08, 0.07], [3, 0.03, 0.09]]) t({ f: f * m, t: 0.6, g: g * 1.7, type: 'sine', at });
        n({ f: 1200, f2: 5200, t: 0.3, g: 0.1, q: 1, attack: 0.05 });
        break;
      }
      case 'corkscrew': for (let i = 0; i < 3; i++) n({ f: 420 + i * 120, f2: 1900 + i * 260, t: 0.17, g: 0.75, q: 1, at: i * 0.12, attack: 0.05 }); this.sound('hup'); break;
      case 'jetsOff': n({ f: 1300, f2: 90, t: 0.8, g: 0.35, q: 0.5 }); t({ f: 900, f2: 90, t: 1.3, g: 0.045, type: 'triangle' }); for (let i = 0; i < 5; i++) t({ f: 1900 + Math.random() * 900, t: 0.03, g: 0.035, type: 'triangle', at: 0.7 + i * 0.17 + Math.random() * 0.08 }); break;
      // ── The white dragons. A ball of splinters, spat.
      case 'frost': n({ f: 700, f2: 3600, t: 0.2, g: 0.5, q: 0.9, attack: 0.03 }); for (let i = 0; i < 4; i++) t({ f: 2300 + i * 460, f2: 1700 + i * 380, t: 0.16, g: 0.04, type: 'sine', at: 0.03 + i * 0.025 }); break;
      // The whole sky drawn in through his teeth; then out again, as cold as it goes.
      case 'inhale': { const T = opts?.t ?? 1.4; n({ f: 260, f2: 2300, t: T, g: 0.6, q: 1.1, attack: T * 0.85 }); t({ f: 58, f2: 118, t: T, g: 0.4, type: 'sine', attack: T * 0.8 }); t({ f: 700, f2: 2100, t: T, g: 0.04, type: 'sine', attack: T * 0.9 }); break; }
      case 'breath': {
        const T = opts?.t ?? 2;
        n({ f: 2600, f2: 1700, t: T, g: 0.6, q: 0.5, attack: 0.05 }); n({ f: 340, f2: 190, t: T, g: 0.8, q: 0.5, attack: 0.05 });
        for (let i = 0; i < T * 9; i++) t({ f: 2400 + Math.random() * 2800, f2: 1500, t: 0.09, g: 0.03, type: 'triangle', at: Math.random() * T * 0.9 });
        this.throat({ t: T, g: 0.5, rasp: 1, flutter: 19, air: 0.6, pitch: 0.5, f: [[0, 190], [0.2, 240], [T * 0.8, 200], [T, 120]], vowel: [[0, 600, 1100], [0.2, 900, 1500], [T, 420, 800]], loud: [[0, 0], [0.08, 1], [T * 0.8, 0.8], [T, 0]] });
        break;
      }
      // Two throats a little apart, one torn and low, the other high and thin above it, and the hills answering.
      case 'dragon': {
        const k = opts?.pitch ?? 1, T = opts?.soft ? 0.8 : 1.7, g = opts?.soft ? 0.45 : 0.75;
        this.throat({ t: T, g, rasp: 1, flutter: 23 * Math.min(1.5, k), air: 0.5, sub: 0.5, pitch: k * 0.62, f: [[0, 130], [T * 0.16, 235], [T * 0.6, 205], [T, 96]], vowel: [[0, 380, 800], [T * 0.2, 900, 1450], [T * 0.6, 780, 1300], [T, 360, 760]], loud: [[0, 0], [T * 0.12, 1], [T * 0.6, 0.85], [T, 0]] });
        this.throat({ at: 0.05, t: T * 0.85, g: g * 0.42, rasp: 0.6, flutter: 41, air: 0.3, sub: 0, pitch: k, f: [[0, 520], [T * 0.2, 900], [T * 0.5, 760], [T * 0.85, 400]], vowel: [[0, 1100, 2300], [T * 0.85, 800, 1700]] });
        if (!opts?.soft) { t({ f: 62, f2: 34, t: T, g: 0.55, type: 'sine', attack: 0.1 }); n({ f: 500, f2: 160, t: 1.6, g: 0.14, q: 0.6, at: T * 0.7, attack: 0.4 }); }
        break;
      }
      // ── The Moon. The bolts of a hatch.
      case 'hatch': n({ f: 700, f2: 300, t: 0.35, g: 0.25, q: 0.8, attack: 0.1 }); for (const at of [0.3, 0.42]) { n({ f: 1800, f2: 700, t: 0.06, g: 0.4, q: 2, at }); t({ f: 130, f2: 60, t: 0.14, g: 0.4, type: 'sine', at }); } break;
      // Explosive bolts, and then the next engine catches.
      case 'stage': n({ f: 3400, f2: 200, t: 0.35, g: 0.9, q: 0.5 }); t({ f: 120, f2: 34, t: 0.5, g: 0.9, type: 'sine' }); n({ f: 220, f2: 900, t: 1.6, g: 0.7, q: 0.5, at: 0.9, attack: 0.15 }); t({ f: 60, f2: 40, t: 1.4, g: 0.5, type: 'sine', at: 0.9 }); break;
      // All the noise stops at once, and there is only him and a slow high note.
      case 'hushNow': n({ f: 900, f2: 60, t: 0.8, g: 0.3, q: 0.5 }); for (const [f, at] of [[392, 0.2], [587.3, 0.7], [784, 1.2]]) t({ f, t: 3, g: 0.05, type: 'sine', at, attack: 0.8 }); break;
      case 'bang': n({ f: 4200, f2: 90, t: 1.3, g: 1.3, q: 0.4 }); t({ f: 130, f2: 20, t: 1.4, g: 1.1, type: 'sine' }); t({ f: 70, f2: 30, t: 2.2, g: 0.5, type: 'sine', at: 0.1 }); n({ f: 700, f2: 180, t: 2.6, g: 0.35, q: 0.7, at: 0.2, attack: 0.1 }); for (let i = 0; i < 9; i++) t({ f: 380 + Math.random() * 900, f2: 300, t: 0.4, g: 0.05, type: 'triangle', at: 0.2 + Math.random() * 1.6 }); break;
      case 'alarm': for (let i = 0; i < 8; i++) t({ f: i % 2 ? 660 : 880, t: 0.26, g: 0.09, type: 'square', cut: 2400, at: 0.7 + i * 0.3 }); break;
      case 'rcs': n({ f: 3000, f2: 1700, t: 0.15, g: 0.3, q: 0.7, attack: 0.01 }); break;
      case 'offCourse': t({ f: 330, f2: 240, t: 0.3, g: 0.25, type: 'square', cut: 1200 }); break;
      // Behind the Moon the radio hisses and goes; then two notes, and a third as home comes up.
      case 'farSide': n({ f: 2600, f2: 700, t: 2.2, g: 0.16, q: 0.8 }); for (let i = 0; i < 6; i++) n({ f: 1800 + Math.random() * 1500, t: 0.05, g: 0.14, q: 3, at: Math.random() * 1.8 }); t({ f: 65.4, t: 5, g: 0.22, type: 'sine', attack: 1.6 }); t({ f: 98, t: 5, g: 0.1, type: 'sine', at: 0.4, attack: 1.6 }); break;
      case 'earthrise': for (const [f, at] of [[261.6, 0], [329.6, 0.5], [392, 1], [523.3, 1.6], [659.3, 2.2], [784, 2.8]]) for (const [m, g] of [[1, 0.08], [2, 0.025]]) t({ f: f * m, t: 4.4 - at, g, type: 'sine', at, attack: 0.6 }); break;
      // Springs, struts and four wheels snapping out one after another.
      case 'unfold': n({ f: 500, f2: 1300, t: 1.2, g: 0.2, q: 1.2, attack: 0.4 }); for (let i = 0; i < 4; i++) { const at = 0.6 + i * 0.17; n({ f: 2600, f2: 900, t: 0.05, g: 0.45, q: 2, at }); t({ f: 220 + i * 60, f2: 420 + i * 70, t: 0.16, g: 0.16, type: 'triangle', at }); } t({ f: 1046, t: 0.5, g: 0.1, type: 'sine', at: 1.5 }); break;
      case 'buggyOn': t({ f: 70, f2: 240, t: 0.7, g: 0.2, cut: 900, attack: 0.1 }); [392, 523.3, 784].forEach((f, i) => t({ f, t: 0.22, g: 0.12, type: 'triangle', at: 0.35 + i * 0.09 })); break;
      case 'boing': t({ f: 120, f2: 420, t: 0.28, g: 0.32, type: 'triangle' }); t({ f: 240, f2: 830, t: 0.24, g: 0.08, type: 'sine', at: 0.02 }); n({ f: 600, f2: 200, t: 0.12, g: 0.3 }); this.sound('hup'); break;
      case 'buggyLand': { const g = opts?.gain ?? 1; t({ f: 110, f2: 38, t: 0.3, g: 0.6 * g, type: 'sine' }); n({ f: 900, f2: 200, t: 0.25, g: 0.4 * g, q: 0.6 }); for (let i = 0; i < 3; i++) t({ f: 300 - i * 40, f2: 210, t: 0.09, g: 0.09 * g, type: 'triangle', at: 0.08 + i * 0.09 }); n({ f: 3400, f2: 1500, t: 0.09, g: 0.12 * g, q: 2, at: 0.03 }); break; }
      case 'fenceOff': t({ f: 900, f2: 40, t: 0.8, g: 0.2, type: 'square', cut: 2400 }); for (let i = 0; i < 6; i++) n({ f: 3600, f2: 1800, t: 0.05, g: 0.3, q: 2, at: i * 0.08 * Math.random() * 2 }); break;
      // Little green men: a quick high gabble, all question marks. `bye` is one long one going away.
      case 'gibber': {
        const k = opts?.pitch ?? 1;
        if (opts?.bye) { t({ f: 1500, f2: 500, t: 0.7, g: 0.12, type: 'triangle' }); t({ f: 1540, f2: 520, t: 0.7, g: 0.05, type: 'square', cut: 2400 }); break; }
        for (let i = 0; i < 5; i++) { const f = (520 + Math.random() * 520) * k; this.throat({ at: i * 0.085, t: 0.09, g: 0.2, rasp: 0.1, air: 0.05, sub: 0, pitch: 2, f: [[0, f * 0.4], [0.09, f * (i === 4 ? 0.75 : 0.42)]], vowel: [[0, 500 + Math.random() * 500, 1500 + Math.random() * 1200], [0.09, 800, 2200]] }); t({ f, f2: f * (i === 4 ? 1.7 : 0.9), t: 0.08, g: 0.05, type: 'sine', at: i * 0.085 }); }
        break;
      }
      // The saw and the spinning top: a wavering note that every flying saucer has made since the first one.
      case 'ufo': {
        const b = opts?.big ? 0.42 : opts?.pitch ?? 1, T = opts?.big ? 1.7 : 0.9, n0 = opts?.big ? 13 : 9;
        for (let i = 0; i < n0; i++) { const f = 900 * b * (opts?.down ? 1.6 - i / n0 : opts?.dive ? 1 + i / n0 : 1), d = T / n0; t({ f: f * (i % 2 ? 1.16 : 1), f2: f * (i % 2 ? 1 : 1.16), t: d * 1.5, g: 0.09, type: 'sine', at: i * d, attack: d * 0.4 }); if (opts?.big) t({ f: f * 0.25, t: d * 1.4, g: 0.14, type: 'triangle', at: i * d, attack: d * 0.4 }); }
        break;
      }
      // A long thin voice with nobody in it.
      case 'eerie': { const line = [659, 784, 740, 494, 587]; line.forEach((f, i) => { t({ f, f2: line[i + 1] ?? f * 0.8, t: 0.62, g: 0.09, type: 'sine', at: i * 0.5, attack: 0.12 }); t({ f: f * 2.01, f2: (line[i + 1] ?? f * 0.8) * 2, t: 0.6, g: 0.02, type: 'sine', at: i * 0.5, attack: 0.15 }); }); break; }
      case 'beam': for (let i = 0; i < 16; i++) t({ f: 300 + (i % 4) * 110, f2: 360 + (i % 4) * 130, t: 0.17, g: 0.09, type: 'sine', at: i * 0.12, attack: 0.04 }); t({ f: 92, f2: 110, t: 2, g: 0.24, type: 'triangle', attack: 0.2 }); break;
      case 'abduct': t({ f: 200, f2: 1700, t: 1.1, g: 0.18, type: 'sine', attack: 0.05 }); t({ f: 300, f2: 2500, t: 1.1, g: 0.06, type: 'triangle', attack: 0.05 }); this.sound('hup'); break;
      case 'plopBomb': t({ f: 640, f2: 150, t: 0.24, g: 0.4, type: 'sine' }); break;
      case 'servo': n({ f: 1900, f2: 900, t: 0.12, g: 0.3, q: 4 }); t({ f: 160, f2: 420, t: 0.4, g: 0.12, type: 'square', cut: 1400 }); [0.12, 0.24].forEach((at) => t({ f: 880, t: 0.06, g: 0.09, type: 'square', cut: 3000, at })); break;
      case 'farthunder': n({ f: 150, f2: 60, t: 2.6, g: 0.5, q: 0.5, attack: 0.25 }); n({ f: 260, f2: 90, t: 1.5, g: 0.25, q: 0.6, at: 0.7, attack: 0.3 }); t({ f: 48, f2: 31, t: 2.2, g: 0.28, type: 'sine', attack: 0.4 }); break;
      // ── The frozen lake ──
      // A blade bites and lets go: a dry rip, up a little and down. Left and right aren't quite the same.
      case 'blade': { const k = opts?.k ?? 0.7, u = (opts?.n ?? 0) % 2 ? 1 : 0.86; n({ f: 1500 * u, f2: 4300 * u, t: 0.1 + k * 0.05, g: 0.05 + k * 0.1, q: 1.3, attack: 0.03 }); n({ f: 4200 * u, f2: 2100, t: 0.17, g: 0.03 + k * 0.05, q: 2, at: 0.08, attack: 0.03 }); break; }
      // Through a ring of fire: a rush past both ears and a rising chord; and the jets coughing, empty.
      case 'jetRing': { const f = 392 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][((opts?.n ?? 1) - 1) % 8] / 12); n({ f: 500, f2: 3600, t: 0.45, g: 0.36, q: 0.8, attack: 0.06 }); [1, 1.5, 2, 3].forEach((q, i) => t({ f: f * q, t: 0.55, g: 0.12 - i * 0.02, type: 'triangle', at: i * 0.045 })); break; }
      case 'sputter': for (let i = 0; i < 4; i++) n({ f: 700 - i * 120, f2: 160, t: 0.09, g: 0.34 - i * 0.06, q: 0.8, at: i * 0.11 }); t({ f: 120, f2: 48, t: 0.5, g: 0.2, type: 'sawtooth', cut: 500 }); break;
      case 'jetskate': {
        const k = opts?.big ? 1.3 : 1;
        n({ f: 260, f2: 2400, t: 0.34 * k, g: 0.42, q: 0.7, attack: 0.02 }); n({ f: 900, f2: 140, t: 0.6 * k, g: 0.3, q: 0.6, at: 0.1 }); t({ f: 70, f2: 150, t: 0.4 * k, g: 0.3, type: 'triangle' });
        if (opts?.gold) [1046.5, 1568].forEach((f, i) => t({ f, t: 0.35, g: 0.07, type: 'sine', at: i * 0.05 }));
        this.sound('hup');
        break;
      }
      // Both blades sideways: a long tearing scrape, falling as he slows.
      case 'iceStop': { const k = opts?.k ?? 1; n({ f: 5200, f2: 1300, t: 0.3 + k * 0.3, g: 0.16 + k * 0.26, q: 0.7, attack: 0.02 }); n({ f: 2300, f2: 700, t: 0.26 + k * 0.26, g: 0.1 + k * 0.16, q: 2.2, attack: 0.03 }); t({ f: 140, f2: 60, t: 0.2, g: 0.16 * k, type: 'sine' }); break; }
      case 'jumpOff': n({ f: 1800, f2: 5200, t: 0.1, g: 0.24, q: 1 }); t({ f: 150, f2: 280, t: 0.14, g: 0.18, type: 'sine' }); if (opts?.spin) this.sound('whirl', { n: 1 }); break;
      // Air going round him, faster and higher with every turn.
      case 'whirl': { const m = opts?.long ? 6 : 3, u = 1 + ((opts?.n ?? 1) - 1) * 0.22; for (let i = 0; i < m; i++) n({ f: 620 * u * (1 + i * 0.05), f2: 1500 * u, t: 0.15, g: 0.16 * (1 - i / (m + 3)), q: 1.8, at: i * 0.12, attack: 0.06 }); break; }
      case 'bladeLand': { const k = opts?.k ?? 0.6; n({ f: 3800, f2: 900, t: 0.2 + k * 0.16, g: 0.14 + k * 0.16, q: 0.8 }); t({ f: 130, f2: 52, t: 0.18, g: 0.2 + k * 0.16, type: 'sine' }); t({ f: 2100, f2: 1900, t: 0.09, g: 0.05, type: 'triangle' }); break; }
      // Wood and ice taking a great weight: a boom, a rattle.
      case 'boards': {
        const k = opts?.k ?? 0.7;
        t({ f: 150, f2: 46, t: 0.26, g: 0.32 + k * 0.32, type: 'sine' }); n({ f: 620, f2: 160, t: 0.18, g: 0.3 + k * 0.25, q: 0.8 });
        for (let i = 0; i < 4; i++) n({ f: 1300 - i * 120, f2: 700, t: 0.045, g: 0.16 * k * (1 - i / 5), q: 3, at: 0.05 + i * 0.045 + Math.random() * 0.015 });
        if (opts?.hit) this.sound('hit');
        break;
      }
      case 'windUp': t({ f: 190, f2: 330, t: 0.5, g: 0.06, type: 'triangle', attack: 0.2 }); n({ f: 500, f2: 1100, t: 0.4, g: 0.1, q: 1, attack: 0.18 }); break;
      // Stick on ice, puck on stick, all in a twentieth of a second.
      case 'slapshot': { const k = opts?.k ?? 0.7; n({ f: 2600, f2: 900, t: 0.05, g: 0.3 + k * 0.3, q: 1.4 }); t({ f: 760, f2: 300, t: 0.07, g: 0.26 + k * 0.2, type: 'triangle' }); t({ f: 170, f2: 56, t: 0.18, g: 0.2 + k * 0.34, type: 'sine' }); n({ f: 1700, f2: 4600, t: 0.3, g: 0.06 + k * 0.13, q: 1.6, at: 0.04 }); break; }
      case 'puck': { const k = opts?.k ?? 0.7; t({ f: 940, f2: 520, t: 0.06, g: 0.3 * k, type: 'triangle' }); n({ f: 1900, f2: 800, t: 0.05, g: 0.4 * k, q: 2 }); break; }
      // The horn on the roof of the goal: three notes that aren't quite friends.
      case 'goalHorn': for (const at of [0, 0.82]) for (const f of [233, 293.7, 349.2]) { t({ f, f2: f * 0.985, t: at ? 1.3 : 0.7, g: 0.13, type: 'sawtooth', cut: 1900, at, attack: 0.04 }); t({ f: f * 1.006, t: at ? 1.3 : 0.7, g: 0.07, type: 'square', cut: 1300, at, attack: 0.04 }); } break;
      // A few hundred seals, gulls and snowmen, somewhere behind the trees.
      case 'crowd': {
        const T = opts?.big ? 2.6 : 1.5;
        n({ f: 800, f2: 1150, t: T, g: 0.24, q: 0.7, attack: 0.25 }); n({ f: 1700, f2: 1300, t: T * 0.85, g: 0.12, q: 0.9, attack: 0.3 });
        for (let i = 0; i < 26; i++) n({ f: 1500 + Math.random() * 1500, f2: 1100, t: 0.03, g: 0.07, q: 2, at: 0.25 + Math.random() * T * 0.8 });
        for (let i = 0; i < 3; i++) t({ f: 1500 + i * 260, f2: 2300 + i * 200, t: 0.3, g: 0.035, type: 'sine', at: 0.3 + i * 0.36, attack: 0.05 });
        break;
      }
      case 'perfect': [523.3, 659.3, 784, 1046.5, 1318.5, 1568, 2093].forEach((f, i) => { t({ f, t: 0.9, g: 0.1, type: 'triangle', at: i * 0.075 }); t({ f: f * 2, t: 0.7, g: 0.03, type: 'sine', at: i * 0.075 + 0.02 }); }); break;
      case 'chug': { const k = opts?.k ?? 0.5; t({ f: 62 + k * 30, f2: 38, t: 0.09, g: 0.2 + k * 0.16, type: 'square', cut: 420 + k * 500 }); n({ f: 240 + k * 260, f2: 130, t: 0.08, g: 0.16 + k * 0.14, q: 1 }); break; }
      case 'revUp': { const T = opts?.short ? 0.5 : 0.95; t({ f: 55, f2: 230, t: T, g: 0.3, type: 'sawtooth', cut: 1100, attack: 0.08 }); t({ f: 83, f2: 346, t: T, g: 0.16, type: 'square', cut: 900, attack: 0.08 }); n({ f: 300, f2: 1500, t: T, g: 0.24, q: 0.9, attack: 0.15 }); break; }
      // Teeth of steel through ice.
      case 'grinder': t({ f: 118, f2: 74, t: 1.2, g: 0.34, type: 'sawtooth', cut: 900, attack: 0.03 }); for (let i = 0; i < 12; i++) n({ f: 2600 - i * 90, f2: 900, t: 0.09, g: 0.24 * (1 - i / 15), q: 1.8, at: i * 0.085 }); n({ f: 420, f2: 200, t: 1.2, g: 0.3, q: 0.6 }); break;
      case 'crunchMetal': { const k = opts?.soft ? 0.45 : 1; n({ f: 900, f2: 180, t: 0.4, g: 0.55 * k, q: 0.7 }); [311, 467, 739, 1108].forEach((f, i) => t({ f, f2: f * 0.94, t: 0.5 - i * 0.08, g: 0.1 * k, type: 'square', cut: 3200, at: i * 0.018 })); for (let i = 0; i < 6; i++) t({ f: 900 + Math.random() * 1500, t: 0.05, g: 0.07 * k, type: 'triangle', at: 0.2 + i * 0.07 }); break; }
      case 'snowblow': n({ f: 500, f2: 1700, t: 0.3, g: 0.34, q: 0.7 }); t({ f: 170, f2: 90, t: 0.14, g: 0.2, type: 'sine' }); break;
      // The whole lake answers, out to the far shore and back.
      case 'iceGroan': t({ f: 210, f2: 44, t: 1.5, g: 0.26, type: 'sine', attack: 0.02 }); t({ f: 640, f2: 90, t: 0.8, g: 0.1, type: 'sine', at: 0.08 }); n({ f: 3000, f2: 500, t: 0.6, g: 0.14, q: 1.4 }); break;
      // Black ice sings when it shifts: a bolt of sound that starts high and drops away.
      case 'laketwang': t({ f: 2300, f2: 130, t: 0.5, g: 0.08, type: 'sine', attack: 0.004 }); t({ f: 1500, f2: 85, t: 0.9, g: 0.06, type: 'sine', at: 0.13 }); break;
      case 'whistleBlow': for (const at of [0, 0.24]) for (let i = 0; i < (at ? 9 : 4); i++) t({ f: i % 2 ? 2350 : 2180, t: 0.05, g: 0.1, type: 'sine', at: at + i * 0.04 }); break;
      case 'air': n({ f: 500, f2: 1500, t: 0.6, g: 0.2, q: 0.6, attack: 0.15 }); break;
      case 'trick': [523.3, 784, 1046.5].forEach((f, i) => t({ f, t: 0.26, g: 0.15, type: 'triangle', at: i * 0.06 })); n({ f: 900, f2: 300, t: 0.2, g: 0.25 }); break;
      case 'carve': {
        // Snow torn off by the edge, rising, and the thump of the board springing straight.
        const k = opts?.power ?? 0.7;
        n({ f: 700, f2: 3200, t: 0.2 + k * 0.12, g: 0.16 + k * 0.14, q: 0.6 }); t({ f: 120, f2: 62, t: 0.12, g: 0.16 * k, type: 'sine' });
        break;
      }
      case 'dash': n({ f: 500, f2: 1900, t: 0.24, g: 0.26, q: 0.7 }); this.sound('hup'); break;
      case 'overheat': t({ f: 620, f2: 150, t: 0.5, g: 0.2, type: 'square', cut: 1500 }); n({ f: 5000, t: 0.7, g: 0.12, type: 'highpass' }); break;
      case 'win': [261.6, 329.6, 392, 523.3, 659.3, 784].forEach((f, i) => t({ f, t: 1.9, g: 0.13, type: 'triangle', at: i * 0.17, attack: 0.03 })); break;
      case 'hug': // a deep, contented rumble, and two small squeals
        for (const [at, f] of [[0, 74], [1.05, 68]]) { t({ f, f2: f * 1.22, t: 0.95, g: 0.26, cut: 420, attack: 0.25, at }); n({ f: 210, f2: 260, t: 0.95, g: 0.16, q: 3, attack: 0.25, at }); }
        // Giggling.
        for (let i = 0; i < 5; i++) this.throat({ at: 0.15 + i * 0.15 + (i > 2 ? 0.35 : 0), t: 0.11, g: 0.13, rasp: 0, air: 0.35, sub: 0, pitch: i % 2 ? 1.25 : 1, f: [[0, 520], [0.05, 610 - i * 14], [0.11, 480]], vowel: [[0, 850, 1700], [0.11, 700, 1500]] });
        break;
      case 'dead': this.hush(); this.throat({ t: 1.6, g: 0.55, rasp: 0.6, flutter: 22, air: 0.5, f: [[0, 150], [0.2, 132], [1.6, 48]], vowel: [[0, 600, 1000], [0.5, 460, 880], [1.6, 240, 600]], loud: [[0, 0], [0.06, 1], [0.8, 0.6], [1.6, 0]] }); t({ f: 90, f2: 34, t: 0.5, g: 0.4, type: 'sine', at: 1.0 }); break;
    }
  }
}
