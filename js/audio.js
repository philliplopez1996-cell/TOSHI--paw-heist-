/* =========================================================================
   AUDIO — synthesized sound effects + music (no audio files needed).
   -------------------------------------------------------------------------
   Everything is built from Web Audio oscillators and noise, routed through:
       sfx bus ─┐
     music bus ─┼─► compressor ─► speakers
     reverb ────┘   (a small generated "room" for snaps, keys and vibes)
   Written for old Safari too: webkitAudioContext, no .connect() chaining.
   To use recorded sounds later, swap a case in Sfx.play() for a buffer.
   ========================================================================= */
TCB.Audio = {
  midi(m) { return 440 * Math.pow(2, (m - 69) / 12); },
  link() { for (let i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); },

  /** Build the mixer for an audio context (live or offline). */
  buses(c) {
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
    const master = c.createGain(); master.gain.value = 0.8;
    this.link(comp, master, c.destination);
    const music = c.createGain(); music.gain.value = 0.7; music.connect(comp);
    const sfx = c.createGain(); sfx.gain.value = 0.9; sfx.connect(comp);
    // reverb: 1.4 s of decaying stereo noise
    const verb = c.createConvolver(), len = Math.floor(c.sampleRate * 1.4), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    verb.buffer = ir;
    const verbIn = c.createGain(); verbIn.gain.value = 0.3;
    this.link(verbIn, verb, comp);
    // shared white-noise buffer
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return { c, music, sfx, verb: verbIn, noiseBuf: nb };
  },

  /** One oscillator note. o = { f, f2, type, t, dur, vol, attack, out, send, filter, detune } */
  osc(B, o) {
    const c = B.c, t = o.t, dur = o.dur, a = o.attack || 0.005;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.slide || dur));
    if (o.detune) osc.detune.setValueAtTime(o.detune, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let head = osc;
    if (o.filter) {
      const f = c.createBiquadFilter(); f.type = o.filter.type || 'lowpass'; f.Q.value = o.filter.q || 0.7;
      f.frequency.setValueAtTime(o.filter.f, t);
      if (o.filter.f2) f.frequency.exponentialRampToValueAtTime(o.filter.f2, t + (o.filter.time || dur));
      osc.connect(f); head = f;
    }
    if (o.trem) {                                   // tremolo (vibraphone shimmer)
      const lfo = c.createOscillator(), depth = c.createGain(), tg = c.createGain();
      lfo.frequency.value = o.trem; depth.gain.value = 0.35; tg.gain.value = 0.65;
      this.link(lfo, depth, tg.gain); head.connect(tg); head = tg;
      lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    head.connect(g); g.connect(o.out);
    if (o.send) g.connect(B.verb);
    osc.start(t); osc.stop(t + dur + 0.05);
  },

  /** A burst of filtered noise. o = { t, dur, vol, type, f, f2, q, out, send, attack } */
  noise(B, o) {
    const c = B.c, t = o.t;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = B.noiseBuf;
    f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.8; f.frequency.setValueAtTime(o.f, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol, t + (o.attack || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    this.link(src, f, g, o.out);
    if (o.send) g.connect(B.verb);
    src.start(t, Math.random() * 1.5); src.stop(t + o.dur + 0.05);
  },
};

/* =========================================================================
   Sfx — sound effects, tuned to the music's key (D minor) so they sit in it.
   ========================================================================= */
TCB.Sfx = {
  ctx: null, bus: null, enabled: true,

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { this.ctx = new AC(); this.bus = TCB.Audio.buses(this.ctx); }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  play(name) {
    if (!this.enabled || !this.ctx) return;
    this.render(this.bus, name, this.ctx.currentTime + 0.01);
  },

  /** Draw a sound onto a bus at time t (also used for offline previews). */
  render(B, name, t) {
    const A = TCB.Audio, m = A.midi, out = B.sfx;
    const ping = (n, d, dt, vol) => {               // soft bell: sine + bright partial
      A.osc(B, { f: m(n), t: t + d, dur: dt, vol, out, send: true });
      A.osc(B, { f: m(n) * 3, t: t + d, dur: dt * 0.4, vol: vol * 0.25, out });
    };
    switch (name) {
      case 'coin':                                  // "ding-ding!" A5 → D6
        ping(81, 0, 0.18, 0.16); ping(86, 0.07, 0.32, 0.16); break;
      case 'click':                                 // little wood tap
        A.osc(B, { f: 1100, f2: 700, slide: 0.03, t, dur: 0.05, vol: 0.13, type: 'triangle', out }); break;
      case 'buy':                                   // cash-register chime up the D major-ish arpeggio
        [74, 78, 81, 86].forEach((n, i) => ping(n, i * 0.06, 0.28, 0.12));
        A.noise(B, { t: t + 0.24, dur: 0.12, vol: 0.05, type: 'highpass', f: 6000, out }); break;
      case 'hide':                                  // slip into the crate: cardboard rustle + soft thump
        A.noise(B, { t, dur: 0.16, vol: 0.18, type: 'bandpass', f: 900, f2: 500, q: 1.2, out });
        A.osc(B, { f: 160, f2: 70, t: t + 0.05, dur: 0.18, vol: 0.3, out }); break;
      case 'squeeze':                               // rubbery "boing" through the cat flap
        A.osc(B, { f: 300, f2: 620, t, dur: 0.16, vol: 0.12, type: 'triangle', out, filter: { f: 1800 } });
        A.osc(B, { f: 620, f2: 420, t: t + 0.13, dur: 0.12, vol: 0.08, type: 'triangle', out }); break;
      case 'knock':                                 // milk bottle clatter: knock, clink, roll
        A.osc(B, { f: 180, f2: 70, t, dur: 0.14, vol: 0.4, out });
        A.noise(B, { t, dur: 0.08, vol: 0.25, type: 'bandpass', f: 2500, q: 1.5, out });
        [0.09, 0.2, 0.29].forEach((d, i) => A.osc(B, { f: [2350, 2790, 2500][i], t: t + d, dur: 0.12, vol: 0.07 - i * 0.015, out, send: true }));
        break;
      case 'alert':                                 // spotted! sharp jazzy stab (tritone)
        A.noise(B, { t, dur: 0.05, vol: 0.12, type: 'highpass', f: 3000, out });
        [62, 68, 74].forEach(n => A.osc(B, { f: m(n), t, dur: 0.32, vol: 0.07, type: 'sawtooth', out, send: true, filter: { f: 3200, f2: 900, time: 0.3 } }));
        break;
      case 'grab':                                  // pick up a jar: little "pop" up
        A.osc(B, { f: m(69), f2: m(81), slide: 0.08, t, dur: 0.12, vol: 0.12, type: 'triangle', out });
        ping(86, 0.08, 0.18, 0.08); break;
      case 'throw':                                 // whoosh
        A.noise(B, { t, dur: 0.3, vol: 0.18, type: 'bandpass', f: 700, f2: 2600, q: 1.2, attack: 0.04, out }); break;
      case 'splat':                                 // jar breaks + sticky splat
        A.noise(B, { t, dur: 0.09, vol: 0.25, type: 'bandpass', f: 2600, q: 1.4, out });
        [0.02, 0.08, 0.15].forEach((d, i) => A.osc(B, { f: [2400, 2900, 2100][i], t: t + d, dur: 0.1, vol: 0.06, out, send: true }));
        A.noise(B, { t: t + 0.05, dur: 0.25, vol: 0.2, type: 'lowpass', f: 900, f2: 200, out });
        A.osc(B, { f: 120, f2: 60, t: t + 0.04, dur: 0.18, vol: 0.25, out }); break;
      case 'bees':                                  // angry buzzing swarm
        [0, 0.04, 0.09].forEach((d, i) => A.osc(B, { f: 210 + i * 23, f2: 260 + i * 19, t: t + d, dur: 1.3, vol: 0.05, attack: 0.08, type: 'sawtooth', out,
          filter: { type: 'bandpass', f: 900 + i * 300, q: 2 }, trem: 28 + i * 7 }));
        break;
      case 'rustle':                                // leaves shuffling
        A.noise(B, { t, dur: 0.22, vol: 0.14, type: 'bandpass', f: 3200, f2: 1800, q: 0.9, attack: 0.02, out });
        A.noise(B, { t: t + 0.1, dur: 0.16, vol: 0.09, type: 'bandpass', f: 2600, q: 0.9, out }); break;
      case 'hmm':                                   // a dog's curious "hrrm?"
        A.osc(B, { f: 150, f2: 210, t, dur: 0.28, vol: 0.14, type: 'sawtooth', out, filter: { type: 'bandpass', f: 600, q: 3 } });
        A.osc(B, { f: 210, f2: 260, t: t + 0.22, dur: 0.16, vol: 0.1, type: 'sawtooth', out, filter: { type: 'bandpass', f: 700, q: 3 } });
        break;
      case 'smoke':                                 // pfffsh
        A.noise(B, { t, dur: 0.7, vol: 0.28, type: 'bandpass', f: 3500, f2: 400, q: 0.7, attack: 0.02, out, send: true }); break;
      case 'caught':                                // sad trombone "wah-wah-waaah"
        [[62, 0, 0.2], [61, 0.22, 0.2], [60, 0.44, 0.55]].forEach(x => {
          A.osc(B, { f: m(x[0]), f2: x[2] > 0.3 ? m(x[0] - 1) : null, t: t + x[1], dur: x[2], vol: 0.12, attack: 0.03, type: 'sawtooth', out,
            filter: { f: 500, f2: 1400, time: x[2] * 0.6, q: 2 } });
        });
        break;
      case 'bark':                                  // "ruff-ruff!"
        [0, 0.15].forEach(d => {
          A.osc(B, { f: 260, f2: 170, t: t + d, dur: 0.11, vol: 0.2, type: 'sawtooth', out, filter: { type: 'bandpass', f: 900, q: 2 } });
          A.noise(B, { t: t + d, dur: 0.07, vol: 0.12, type: 'bandpass', f: 1400, q: 2, out });
        });
        break;
      case 'win':                                   // little jazz fanfare: D – F – A – D, then a Dmaj9 shimmer
        [62, 65, 69, 74].forEach((n, i) => A.osc(B, { f: m(n), t: t + i * 0.09, dur: 0.2, vol: 0.1, type: 'triangle', out, send: true }));
        [62, 66, 69, 73, 76].forEach(n => A.osc(B, { f: m(n + 12), t: t + 0.4, dur: 1.1, vol: 0.05, trem: 6, out, send: true }));
        break;
      case 'alarm':                                 // two-tone siren, twice
        [0, 0.36].forEach(d => {
          A.osc(B, { f: 880, t: t + d, dur: 0.17, vol: 0.07, type: 'square', out, filter: { f: 2500 } });
          A.osc(B, { f: 660, t: t + d + 0.18, dur: 0.17, vol: 0.07, type: 'square', out, filter: { f: 2500 } });
        });
        break;
      case 'brief':                                 // spy sting: low pluck walk + vibes answer
        [38, 41, 44, 45].forEach((n, i) => A.osc(B, { f: m(n + 12), t: t + i * 0.14, dur: 0.22, vol: 0.18, type: 'sawtooth', out, filter: { f: 1400, f2: 300, time: 0.18 } }));
        A.osc(B, { f: m(74), t: t + 0.6, dur: 0.7, vol: 0.07, trem: 5.5, out, send: true });
        break;
    }
  },
};

/* =========================================================================
   Music — "sneaky lounge" groove: swung upright bass, brushed drums,
   finger snaps, electric-piano stabs and a vibraphone spy melody.
   D minor, 108 BPM, an 8-bar loop:  Dm9 Dm9 Bbmaj9 A7 | Dm9 Dm9 Gm9 A7(b9)
   Three moods (setIntensity):
     0  menus     — mellow: no kick, quieter, melody every other loop
     1  heist     — the full groove
     2  danger    — spotted / alarm: kick on every beat + a tense pulse
   TCB.Music.setEnabled(true/false); starts after the first tap (browser rule).
   ========================================================================= */
TCB.Music = {
  enabled: true, playing: false, timer: null, step: 0, nextT: 0,
  BPM: 108, SWING: 0.2, intensity: 0,

  ROOTS: [38, 38, 34, 33, 38, 38, 43, 33],                      // bass roots per bar
  CHORDS: [[65, 69, 72, 76], [65, 69, 72, 76], [62, 65, 69, 72], [61, 64, 67, 69],
           [65, 69, 72, 76], [65, 69, 72, 76], [58, 62, 65, 69], [61, 64, 67, 70]],
  BASS: [0, null, 7, null, 12, 10, 7, 'app'],                    // per eighth, intervals from the root
  // vibraphone melody: [bar, eighth, midi, length in eighths]
  LEAD: [[1, 6, 74, 1], [1, 7, 72, 1], [3, 5, 69, 1], [3, 6, 70, 1], [3, 7, 73, 1],
         [4, 0, 69, 1], [4, 1, 72, 1], [4, 2, 74, 3], [4, 6, 72, 1], [4, 7, 74, 1],
         [5, 0, 77, 2], [5, 2, 76, 1], [5, 3, 74, 2], [5, 6, 69, 2],
         [6, 0, 70, 1], [6, 1, 74, 1], [6, 2, 77, 3], [6, 6, 79, 1], [6, 7, 77, 1],
         [7, 0, 76, 2], [7, 2, 73, 2], [7, 4, 70, 1], [7, 5, 69, 3]],

  setEnabled(on) { this.enabled = on; if (on) this.start(); else this.stop(); },
  setIntensity(n) { this.intensity = n; },

  start() {
    const c = TCB.Sfx.ctx;
    if (!this.enabled || !c || this.playing || c.state !== 'running') return;
    this.playing = true; this.step = 0; this.nextT = c.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), 50);
  },
  stop() { clearInterval(this.timer); this.timer = null; this.playing = false; },

  tick() {
    const c = TCB.Sfx.ctx; if (!c) return;
    const eighth = 60 / this.BPM / 2;
    if (this.nextT < c.currentTime - 0.5) this.nextT = c.currentTime + 0.05;   // tab was asleep: don't fire a backlog
    while (this.nextT < c.currentTime + 0.3) {
      this.schedule(TCB.Sfx.bus, this.step, this.nextT, this.intensity);
      this.nextT += eighth; this.step++;
    }
  },

  /** Play everything that falls on one eighth-note step (live or offline). */
  schedule(B, step, t0, mood) {
    const A = TCB.Audio, m = A.midi, out = B.music;
    const eighth = 60 / this.BPM / 2, i = step % 8, bar = (step >> 3) % 8, loop = step >> 6;
    const t = t0 + (i % 2 ? this.SWING * eighth : 0);             // swing the off-beats
    const vol = mood === 0 ? 0.75 : 1;

    // --- upright bass (sawtooth through a closing filter: audible on phone speakers)
    const iv = this.BASS[i];
    if (iv !== null) {
      const root = this.ROOTS[bar], next = this.ROOTS[(bar + 1) % 8];
      const n = iv === 'app' ? next + (next > root ? -1 : 1) + 12 : root + iv;
      const len = (i === 0 || i === 4 ? 1.6 : 0.85) * eighth;
      A.osc(B, { f: m(n), t, dur: len, vol: 0.26 * vol, type: 'sawtooth', attack: 0.006, out, filter: { f: 1700, f2: 420, time: 0.14, q: 1.6 } });
      A.osc(B, { f: m(n), t, dur: len, vol: 0.09 * vol, out });
    }

    // --- drums
    if (mood > 0 && (i === 0 || i === 5 || (mood === 2 && i % 2 === 0))) {       // kick
      A.osc(B, { f: 140, f2: 45, slide: 0.1, t, dur: 0.22, vol: 0.4, out });
      A.noise(B, { t, dur: 0.015, vol: 0.08, type: 'highpass', f: 2500, out });
    }
    if (i === 2 || i === 6) {                                                     // finger snap on 2 & 4
      A.noise(B, { t, dur: 0.07, vol: 0.22 * vol, type: 'bandpass', f: 2100, q: 2.2, out, send: true });
      A.noise(B, { t: t + 0.008, dur: 0.05, vol: 0.12 * vol, type: 'highpass', f: 4000, out });
    }
    const accent = i % 2 === 1;                                                   // brushed hats
    A.noise(B, { t, dur: accent ? 0.09 : 0.05, vol: (accent ? 0.07 : 0.035) * vol, type: 'highpass', f: 7000, out });
    if (i === 2 || i === 6) A.noise(B, { t, dur: 0.22, vol: 0.03 * vol, type: 'bandpass', f: 5000, q: 0.6, attack: 0.03, out }); // brush swish

    // --- electric piano stabs ("and of 2", beat 4, push into the turnaround)
    if (i === 3 || i === 6 || (i === 7 && (bar === 3 || bar === 7))) {
      const chord = this.CHORDS[i === 7 ? (bar + 1) % 8 : bar];
      const len = i === 6 ? eighth * 1.6 : eighth * 0.8;
      chord.forEach(n => {
        A.osc(B, { f: m(n), t, dur: len, vol: 0.035 * vol, out, send: true, attack: 0.008 });
        A.osc(B, { f: m(n), t, dur: len * 0.7, vol: 0.02 * vol, type: 'triangle', detune: 7, out, attack: 0.008 });
      });
    }

    // --- vibraphone melody (menus: only every other loop)
    if (mood > 0 || loop % 2 === 0) {
      this.LEAD.forEach(L => {
        if (L[0] === bar && L[1] === i) {
          const len = Math.max(0.35, L[3] * eighth * 1.1);
          A.osc(B, { f: m(L[2]), t, dur: len + 0.3, vol: 0.075 * vol, trem: 5.5, out, send: true, attack: 0.004 });
          A.osc(B, { f: m(L[2]) * 4, t, dur: 0.18, vol: 0.012 * vol, out });
        }
      });
    }

    // --- danger: a tense muted pulse on every eighth, high above the chords
    if (mood === 2) {
      const top = this.CHORDS[bar][this.CHORDS[bar].length - 1] + 12;
      A.osc(B, { f: m(i % 2 ? top - 5 : top), t, dur: eighth * 0.5, vol: 0.022, type: 'square', out, filter: { f: 2200 } });
    }
  },

  /** Render `bars` bars to an OfflineAudioContext buffer (for previews/tests). */
  renderOffline(bars, mood, sampleRate) {
    const sr = sampleRate || 44100, secs = bars * 8 * (60 / this.BPM / 2) + 1.5;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const c = new OAC(2, Math.ceil(sr * secs), sr), B = TCB.Audio.buses(c);
    const eighth = 60 / this.BPM / 2;
    for (let s = 0; s < bars * 8; s++) this.schedule(B, s, 0.05 + s * eighth, typeof mood === 'function' ? mood(s) : mood);
    return c.startRendering();
  },
};
