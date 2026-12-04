/* =========================================================================
   Sfx — tiny synthesized sound effects (no audio files needed).
   To use real sounds later, replace play() with <audio>/WebAudio buffers.
   ========================================================================= */
TCB.Sfx = {
  ctx: null,
  enabled: true,

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
    const c = this.ctx, t0 = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },

  noise(dur, vol = 0.15, filter = 1200, delay = 0) {
    const c = this.ctx, t0 = c.currentTime + delay;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = filter; g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start(t0);
  },

  play(name) {
    if (!this.enabled || !this.ctx) return;
    switch (name) {
      case 'coin':   this.tone(988, 0.08, 'square', 0.06); this.tone(1480, 0.14, 'square', 0.06, null, 0.06); break;
      case 'click':  this.tone(660, 0.05, 'triangle', 0.08); break;
      case 'buy':    [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 'square', 0.06, null, i * 0.07)); break;
      case 'hide':   this.tone(300, 0.12, 'sine', 0.12, 180); break;
      case 'squeeze':this.tone(500, 0.15, 'triangle', 0.08, 900); break;
      case 'knock':  this.noise(0.35, 0.3, 2500); this.tone(140, 0.2, 'sine', 0.25, 60); break;
      case 'alert':  this.tone(700, 0.08, 'square', 0.08); this.tone(1050, 0.12, 'square', 0.08, null, 0.08); break;
      case 'hmm':    this.tone(420, 0.18, 'triangle', 0.08, 520); break;
      case 'smoke':  this.noise(0.6, 0.25, 900); break;
      case 'caught': this.tone(220, 0.15, 'sawtooth', 0.12); this.tone(180, 0.15, 'sawtooth', 0.12, null, 0.15); this.tone(140, 0.4, 'sawtooth', 0.12, 90, 0.3); break;
      case 'bark':   this.tone(330, 0.07, 'sawtooth', 0.14, 200); this.tone(330, 0.09, 'sawtooth', 0.14, 180, 0.12); break;
      case 'win':    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'square', 0.07, null, i * 0.1)); break;
      case 'alarm':  [0, 0.25, 0.5].forEach(d => { this.tone(880, 0.2, 'square', 0.07, 660, d); }); break;
      case 'brief':  [196, 196, 233, 262].forEach((f, i) => this.tone(f, 0.16, 'square', 0.06, null, i * 0.18)); break;
    }
  },
};

/* =========================================================================
   Music — a quiet, sneaky bass loop (synthesized, no files).
   TCB.Music.setEnabled(true/false); starts after the first tap (browser rule).
   ========================================================================= */
TCB.Music = {
  enabled: true, playing: false, timer: null, step: 0, nextT: 0, BPM: 104,
  // 16 eighth notes per bar; 0 = rest. E minor "spy" bass + a light pluck line
  BASS: [82.4, 0, 82.4, 98.0, 0, 82.4, 110.0, 98.0, 82.4, 0, 82.4, 98.0, 0, 123.5, 116.5, 110.0],
  LEAD: [0, 0, 0, 0, 329.6, 0, 0, 0, 0, 0, 0, 0, 392.0, 0, 370.0, 0],
  setEnabled(on) { this.enabled = on; if (on) this.start(); else this.stop(); },
  start() {
    const c = TCB.Sfx.ctx;
    if (!this.enabled || !c || this.playing || c.state !== 'running') return;
    this.playing = true; this.step = 0; this.nextT = c.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), 60);
  },
  stop() { clearInterval(this.timer); this.timer = null; this.playing = false; },
  note(freq, t, dur, type, vol) {
    const c = TCB.Sfx.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  },
  tick() {
    const c = TCB.Sfx.ctx; if (!c) return;
    const eighth = 60 / this.BPM / 2;
    while (this.nextT < c.currentTime + 0.25) {
      const i = this.step % 16, t = this.nextT;
      if (this.BASS[i]) this.note(this.BASS[i], t, eighth * 0.9, 'triangle', 0.09);
      if (this.LEAD[i] && (this.step >> 4) % 2) this.note(this.LEAD[i], t, eighth * 1.6, 'square', 0.018);
      if (i % 2 === 1) {                       // soft hi-hat on the off-beats
        const len = Math.floor(c.sampleRate * 0.03), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
        for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / len);
        const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        src.buffer = buf; f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = 0.025;
        src.connect(f).connect(g).connect(c.destination); src.start(t);
      }
      this.nextT += eighth; this.step++;
    }
  },
};
