// All sound is synthesised, so there are no files to load.
//
// effects, music, beam, wind → out → compressor → mix (ducks under the roar) ─┐
// cubs → voice → mix                                                          ├→ master (mute) → limiter
// roar → loud ────────────────────────────────────────────────────────────────┘
const CEILING = 0.89;
const curve = (f, n = 4097) => Float32Array.from({ length: n }, (_, i) => f((i / (n - 1)) * 2 - 1));
// Straight up to 0.6, then bends towards the ceiling; a shaper clamps its input, so nothing gets past it.
const softLimit = (x) => {
  const a = Math.abs(x), knee = 0.6, room = CEILING - knee;
  return Math.sign(x) * (a < knee ? a : knee + room * Math.tanh((a - knee) / room));
};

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
    const c = this.ctx, now = c.currentTime, end = now + 1.45;
    this.hush();
    // Everything else steps back, then returns under the echo.
    const m = this.mix.gain;
    m.cancelScheduledValues(now);
    m.setTargetAtTime(1 - 0.78 * Math.min(1, gain), now, 0.025);
    m.setTargetAtTime(1, now + 1.15, 0.28);

    // Vocal cords: rough saws that rise into the roar and sag out of it, plus breath.
    const cords = this.gain(0.5), breath = this.gain(0.55);
    for (const [k, g, type] of [[1, 0.5, 'sawtooth'], [1.013, 0.4, 'sawtooth'], [0.5, 0.5, 'square']]) {
      const o = this.source(now, end, type);
      this.env(o.frequency, now, [[0, 85 * k * pitch], [0.16, 148 * k * pitch], [0.55, 126 * k * pitch], ...(cat ? [[0.78, 84 * k], [0.92, 118 * k]] : []), [1.35, 56 * k * pitch]]);
      o.connect(this.gain(g)).connect(cords);
    }
    this.source(now, end).connect(this.filter('lowpass', 3800, 0.5)).connect(breath);
    // The growl: two uneven flutters chop the throat open and shut, again after the drive has flattened them.
    const growl = this.gain(0.62), rattle = this.gain(0.66);
    for (const [f, f2, g] of [[31, 21, 0.3], [47, 34, 0.17]]) {
      const l = this.source(now, end, 'triangle');
      this.env(l.frequency, now, [[0, f * rasp], [1.3, f2 * rasp]]);
      l.connect(this.gain(g)).connect(growl.gain);
      l.connect(this.gain(g * 1.1)).connect(rattle.gain);
    }
    cords.connect(growl);
    breath.connect(growl);
    // Throat: formants of a huge open mouth that slowly closes.
    const throat = this.gain(1);
    for (const [f, peak, f2, q, g] of [[330, 560, 260, 2.2, 1.5], [800, 1150, 620, 3, 1.5], [1900, 2500, 1500, 3, 1.1]]) {
      const b = this.filter('bandpass', f * mouth, q);
      this.env(b.frequency, now, [[0, f * mouth], [0.2, peak * mouth], [0.6, peak * 0.92 * mouth], [1.35, f2 * mouth]]);
      growl.connect(b).connect(this.gain(g)).connect(throat);
    }
    growl.connect(this.filter('lowpass', 260)).connect(this.gain(0.7)).connect(throat);
    // Saturation thickens it; the envelope comes after, so the tail stays rough but fades cleanly.
    const drive = c.createWaveShaper(), v = this.gain(0);
    drive.curve = curve((x) => Math.tanh(x * 3.2));
    drive.oversample = '2x';
    this.env(v.gain, now, cat ? [[0, 0], [0.09, 0.7], [0.24, 1], [0.62, 0.8], [0.8, 0.34], [0.94, 0.78], [1.15, 0.4], [1.42, 0]] : [[0, 0], [0.07, 0.8], [0.22, 1], [0.7, 0.85], [1.1, 0.3], [1.4, 0]]);
    throat.connect(drive).connect(this.filter('highpass', 75, 0.7)).connect(rattle).connect(v);
    v.connect(this.gain(0.86 * gain)).connect(this.loud);
    v.connect(this.gain(0.6 * gain)).connect(this.canyon);
    // Weight you feel: kept clear of the drive so that it doesn't smother the growl.
    const sub = this.source(now, end, 'sine'), sv = this.gain(0);
    this.env(sub.frequency, now, [[0, 78], [0.2, 62], [1.3, 34]]);
    this.env(sv.gain, now, [[0, 0], [0.05, 0.2], [0.7, 0.16], [1.35, 0]]);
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
  noise({ t = 0.3, f = 1000, f2 = f, q = 1, g = 0.3, type = 'bandpass', at = 0, attack = 0.005 }) {
    if (!this.ctx) return;
    const c = this.ctx, now = c.currentTime + at;
    const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain();
    s.buffer = this.noiseBuf;
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, now);
    b.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + t);
    v.gain.setValueAtTime(0.0001, now);
    v.gain.exponentialRampToValueAtTime(g, now + attack);
    v.gain.exponentialRampToValueAtTime(0.0001, now + t);
    s.connect(b).connect(v).connect(this.out);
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
    v.gain.exponentialRampToValueAtTime(g, now + attack);
    v.gain.exponentialRampToValueAtTime(0.0001, now + t);
    o.connect(b).connect(v).connect(this.out);
    o.start(now);
    o.stop(now + t + 0.05);
  }
  wind() {
    const c = this.ctx;
    const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    s.buffer = this.noiseBuf;
    s.loop = true;
    b.type = 'bandpass';
    b.frequency.value = 420;
    b.Q.value = 0.8;
    v.gain.value = 0.07;
    lfo.frequency.value = 0.13;
    lg.gain.value = 190;
    lfo.connect(lg).connect(b.frequency);
    s.connect(b).connect(v).connect(this.out);
    s.start();
    lfo.start();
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
    return v;
  }
  /** Beam hum plus a war-drum pulse while `fighting`. */
  update(firing, fighting, boss, { weapon = 'laser', carve = 0, engine = 0, prop = false } = {}) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.beamGain.gain.setTargetAtTime(firing && weapon === 'laser' ? 0.3 : 0, now, 0.03);
    this.frost.gain.setTargetAtTime(firing && weapon === 'freeze' ? 0.3 : 0, now, 0.04);
    this.edge.gain.setTargetAtTime(carve * 0.3, now, 0.05);
    this.motor.gain.gain.setTargetAtTime(engine ? 0.05 + engine * 0.05 : 0, now, 0.08);
    // The sea plane's engine is a deeper, steadier drone than the jet ski's.
    this.motor.notes.forEach((o, i) => o.frequency.setTargetAtTime(prop ? (34 + engine * 46) * (1 + i * 0.5) : (48 + engine * 95) * (1 + i * 0.507), now, 0.09));
    this.motor.cut.frequency.setTargetAtTime(prop ? 200 + engine * 520 : 260 + engine * 900, now, 0.09);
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
        for (const m of [1, 1.02]) t({ f: 230 * k * m, f2: 165 * k * m, t: 0.75, g: 0.26, cut: 1700, attack: 0.06 });
        n({ f: 800 * k, f2: 480 * k, t: 0.75, g: 0.5, q: 1.6, attack: 0.05 });
        break;
      }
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
        t({ f: 128, f2: 84, t: 0.34, g: 0.3, cut: 1100, attack: 0.04 });
        t({ f: 97, f2: 66, t: 0.34, g: 0.22, type: 'square', cut: 800, attack: 0.04 });
        n({ f: 620, f2: 380, t: 0.32, g: 0.4, q: 2.5, attack: 0.04 });
        break;
      case 'hit': n({ f: 1500, f2: 300, t: 0.13, g: 0.4 }); t({ f: 190, f2: 70, t: 0.14, g: 0.28, type: 'square', cut: 900 }); break;
      case 'hurt': t({ f: 210, f2: 85, t: 0.32, g: 0.4, cut: 900 }); n({ f: 420, t: 0.22, g: 0.35 }); break;
      case 'growl': t({ f: 88, f2: 122, t: 0.45, g: 0.2, cut: 600, attack: 0.1 }); n({ f: 320, f2: 520, t: 0.45, g: 0.18, q: 3, attack: 0.1 }); break;
      case 'splash': n({ f: 1400, f2: 240, t: 0.8, g: 0.4, q: 0.6 }); break;
      case 'slam': t({ f: 88, f2: 24, t: 1, g: 0.8, type: 'sine' }); n({ f: 900, f2: 70, t: 1.1, g: 0.7, q: 0.5 }); break;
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
      case 'shot': t({ f: 1500, f2: 190, t: 0.09, g: 0.2, type: 'square', cut: 4200 }); n({ f: 3400, f2: 700, t: 0.07, g: 0.22 }); t({ f: 150, f2: 60, t: 0.07, g: 0.3, type: 'sine' }); break;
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
      case 'boom': t({ f: 125, f2: 28, t: 0.6, g: 0.6, type: 'sine' }); n({ f: 1500, f2: 90, t: 0.7, g: 0.6, q: 0.5 }); n({ f: 4200, f2: 900, t: 0.12, g: 0.3 }); break;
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
      case 'air': n({ f: 500, f2: 1500, t: 0.6, g: 0.2, q: 0.6, attack: 0.15 }); break;
      case 'trick': [523.3, 784, 1046.5].forEach((f, i) => t({ f, t: 0.26, g: 0.15, type: 'triangle', at: i * 0.06 })); n({ f: 900, f2: 300, t: 0.2, g: 0.25 }); break;
      case 'dash': n({ f: 500, f2: 1900, t: 0.24, g: 0.26, q: 0.7 }); break;
      case 'overheat': t({ f: 620, f2: 150, t: 0.5, g: 0.2, type: 'square', cut: 1500 }); n({ f: 5000, t: 0.7, g: 0.12, type: 'highpass' }); break;
      case 'win': [261.6, 329.6, 392, 523.3, 659.3, 784].forEach((f, i) => t({ f, t: 1.9, g: 0.13, type: 'triangle', at: i * 0.17, attack: 0.03 })); break;
      case 'hug': // a deep, contented rumble, and two small squeals
        for (const [at, f] of [[0, 74], [1.05, 68]]) { t({ f, f2: f * 1.22, t: 0.95, g: 0.26, cut: 420, attack: 0.25, at }); n({ f: 210, f2: 260, t: 0.95, g: 0.16, q: 3, attack: 0.25, at }); }
        t({ f: 720, f2: 1080, t: 0.16, g: 0.07, type: 'triangle', at: 0.1 }); t({ f: 860, f2: 1240, t: 0.2, g: 0.07, type: 'triangle', at: 0.34 });
        break;
      case 'dead': this.hush(); t({ f: 190, f2: 42, t: 1.5, g: 0.35, cut: 700 }); break;
    }
  }
}
