/* =========================================================================
   Input — keyboard (desktop) + floating virtual joystick & buttons (mobile)
   -------------------------------------------------------------------------
   Game code only ever calls:
     Input.getMove()        -> { x, y, mag }   (x,y = unit direction, mag 0..1)
     Input.consume(action)  -> true once per press of 'hide' | 'knock' | 'pause'
   ========================================================================= */
TCB.Input = {
  keys: {},
  pressed: {},
  enabled: false,          // joystick only listens while a level is being played
  joy: { id: null, ox: 0, oy: 0, dx: 0, dy: 0 },
  JOY_RADIUS: 52,
  DEAD: 0.12,

  KEYMAP: {
    hide:  [' ', 'h', 'c'],
    knock: ['e', 'k', 'f'],
    pause: ['escape', 'p'],
  },

  init() {
    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (!this.keys[k]) this.pressed[k] = true;
      this.keys[k] = true;
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k) && this.enabled) e.preventDefault();
    });
    window.addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.release(); });

    // ---- floating joystick: touch/drag anywhere on the game canvas
    const cv = document.getElementById('game');
    const joyEl = document.getElementById('joy');
    const knob = document.getElementById('joy-knob');
    this.joyEl = joyEl; this.knob = knob;

    cv.addEventListener('pointerdown', e => {
      if (!this.enabled || this.joy.id !== null) return;
      if (e.pointerType === 'touch') this.showTouch(true);
      this.joy.id = e.pointerId;
      this.joy.ox = e.clientX; this.joy.oy = e.clientY; this.joy.dx = this.joy.dy = 0;
      joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px';
      joyEl.classList.remove('hidden');
      knob.style.transform = 'translate(-50%,-50%)';
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });
    cv.addEventListener('pointermove', e => {
      if (e.pointerId !== this.joy.id) return;
      let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
      const d = Math.hypot(dx, dy), R = this.JOY_RADIUS;
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      this.joy.dx = dx; this.joy.dy = dy;
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const end = e => { if (e.pointerId === this.joy.id) this.release(); };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);

    // ---- older iPhones (iOS 12 and earlier) have no pointer events: same joystick with touch events
    if (!window.PointerEvent) {
      const move = (x, y) => {
        let dx = x - this.joy.ox, dy = y - this.joy.oy;
        const d = Math.hypot(dx, dy), R = this.JOY_RADIUS;
        if (d > R) { dx = dx / d * R; dy = dy / d * R; }
        this.joy.dx = dx; this.joy.dy = dy;
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      };
      cv.addEventListener('touchstart', e => {
        if (!this.enabled || this.joy.id !== null) return;
        const t = e.changedTouches[0];
        this.showTouch(true);
        this.joy.id = 't' + t.identifier; this.joy.ox = t.clientX; this.joy.oy = t.clientY; this.joy.dx = this.joy.dy = 0;
        joyEl.style.left = t.clientX + 'px'; joyEl.style.top = t.clientY + 'px';
        joyEl.classList.remove('hidden'); knob.style.transform = 'translate(-50%,-50%)';
        e.preventDefault();
      }, { passive: false });
      cv.addEventListener('touchmove', e => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if ('t' + t.identifier === this.joy.id) { move(t.clientX, t.clientY); e.preventDefault(); }
        }
      }, { passive: false });
      const tEnd = e => { for (let i = 0; i < e.changedTouches.length; i++) if ('t' + e.changedTouches[i].identifier === this.joy.id) this.release(); };
      cv.addEventListener('touchend', tEnd);
      cv.addEventListener('touchcancel', tEnd);
    }

    // ---- on-screen action buttons
    const bind = (id, action) => {
      const b = document.getElementById(id);
      const press = e => { e.preventDefault(); e.stopPropagation(); this.pressed['@' + action] = true; };
      b.addEventListener(window.PointerEvent ? 'pointerdown' : 'touchstart', press, { passive: false });
    };
    bind('btn-hide', 'hide');
    bind('btn-knock', 'knock');

    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) this.showTouch(true);
    window.addEventListener('touchstart', () => this.showTouch(true), { passive: true, once: true });
  },

  touchMode: false,
  showTouch(on) { this.touchMode = on; document.body.classList.toggle('touch', on); },

  release() {
    this.joy.id = null; this.joy.dx = this.joy.dy = 0;
    if (this.joyEl) this.joyEl.classList.add('hidden');
  },

  setEnabled(on) { this.enabled = on; if (!on) this.release(); },

  getMove() {
    const k = this.keys;
    let x = (k.arrowright || k.d ? 1 : 0) - (k.arrowleft || k.a ? 1 : 0);
    let y = (k.arrowdown || k.s ? 1 : 0) - (k.arrowup || k.w ? 1 : 0);
    if (x || y) { const d = Math.hypot(x, y); return { x: x / d, y: y / d, mag: k.shift ? TCB.CONFIG.NOISE.sneakMag : 1 }; }  // hold Shift to sneak
    if (this.joy.id !== null) {
      const d = Math.hypot(this.joy.dx, this.joy.dy);
      const m = d / this.JOY_RADIUS;
      if (m > this.DEAD) return { x: this.joy.dx / d, y: this.joy.dy / d, mag: Math.min(1, (m - this.DEAD) / (1 - this.DEAD) * 1.15) };
    }
    return { x: 0, y: 0, mag: 0 };
  },

  /** True once per press of the named action (keyboard or button). */
  consume(action) {
    if (this.pressed['@' + action]) { this.pressed['@' + action] = false; return true; }
    for (const key of this.KEYMAP[action]) {
      if (this.pressed[key]) { this.pressed[key] = false; return true; }
    }
    return false;
  },

  endFrame() { this.pressed = {}; },
};
