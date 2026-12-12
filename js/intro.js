/* =========================================================================
   INTRO — sky home screen + the scout-bee dive into Level 1.
   Home: painted-in-code sky (clouds, mountains, flower meadow, roaming bees) behind the real menu buttons.
   Play: the menu bursts into golden sparks, the scout bee dives down through the clouds and mountains, the
   camera follows, and the clouds part over the REAL Level 1 (drawn by the game itself) with Toshi ready.
   Tap / press any key during the dive to skip. Characters are never redrawn: Toshi and the guards are drawn
   by the game exactly as in play.
   ========================================================================= */
(function () {
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const hash = n => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const TAU = Math.PI * 2;
  const T_END = 4.3;                       // seconds from the Play press to full control of Toshi
  const D_MAX = 3.4;                       // dive depth, in screen heights
  const depthAt = tp => D_MAX * sm(0, 1, (tp - 0.5) / 2.9);

  const Intro = TCB.Intro = {
    enabled: true, img: {}, loaded: false, visible: false,
    sky: null, fx: null, W: 0, H: 0, dpr: 1, layers: null, clouds: null,
    t0: null, dive: null, parts: null,

    load() {
      const files = { bee: 'assets/ui/intro/bee.webp', logo: 'assets/ui/intro/logo.png', plank: 'assets/ui/intro/plank.webp' };
      let n = 0; const keys = Object.keys(files);
      keys.forEach(k => { const im = new Image(); im.onload = () => { if (++n === keys.length) this.loaded = true; }; im.onerror = () => { this.enabled = false; };
        im.src = TCB.v(files[k]); this.img[k] = im; });
    },
    canDive() { return this.enabled && !!document.querySelector('.sky-home'); },
    covers() { return this.visible; },

    /* ---------- canvases ---------- */
    ensure(w, h) {
      if (!this.sky) {
        const mk = (id, z) => { const c = document.createElement('canvas'); c.id = id; c.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:' + z + ';display:none'; document.body.appendChild(c); return c; };
        this.sky = mk('sky', 5); this.fx = mk('fx', 40);
        this.sctx = this.sky.getContext('2d'); this.fctx = this.fx.getContext('2d');
        const skip = () => { if (window.App && App.state === 'diving' && this.dive) this.dive.skip = true; };
        window.addEventListener('pointerdown', skip); window.addEventListener('keydown', skip);
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w !== this.W || h !== this.H || dpr !== this.dpr) {
        this.W = w; this.H = h; this.dpr = dpr;
        for (const c of [this.sky, this.fx]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
        this.build(w, h, dpr);
      }
    },

    /* ---------- static layers (rebuilt on resize) ---------- */
    build(w, h, dpr) {
      const mk = (cw, ch) => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(cw)); c.height = Math.max(2, Math.round(ch)); return c; };
      const ridge = (x, seed, base, amp) => {                       // sharp seeded mountain outline (ridged noise)
        let y = 0, f = 1, a = 1, tot = 0;
        for (let o = 0; o < 4; o++) { y += a * (1 - Math.abs(Math.sin(x * 0.0042 * f + hash(seed + o) * 40))); tot += a; f *= 2.3; a *= 0.45; }
        return base - amp * (y / tot);
      };
      const mount = (seed, base, amp, topCol, botCol, snow, scale) => {
        const cw = w * scale, ch = h * 3.6 * scale, c = mk(cw, ch), g = c.getContext('2d');
        g.scale(scale, scale);
        const gr = g.createLinearGradient(0, base - amp, 0, h * 3.6);
        gr.addColorStop(0, topCol); gr.addColorStop(0.35, botCol[0]); gr.addColorStop(1, botCol[1]);
        g.fillStyle = gr; g.beginPath(); g.moveTo(-5, h * 3.6);
        for (let x = -5; x <= w + 5; x += 5) g.lineTo(x, ridge(x, seed, base, amp));
        g.lineTo(w + 5, h * 3.6); g.closePath(); g.fill();
        if (snow) {                                                // snow caps on the high peaks (clipped to the mountain)
          g.save(); g.clip();
          const lim = base - amp * 0.62;
          g.fillStyle = 'rgba(247,251,255,0.96)'; g.beginPath(); g.moveTo(-5, base - amp - 20);
          g.lineTo(w + 5, base - amp - 20);
          for (let x = w + 5; x >= -5; x -= 7) g.lineTo(x, lim + ((Math.floor(x / 7) % 2) ? 12 : -2) + 10 * Math.sin(x * 0.05));
          g.closePath(); g.fill(); g.restore();
        }
        g.save(); g.beginPath(); g.moveTo(-5, h * 3.6); for (let x = -5; x <= w + 5; x += 5) g.lineTo(x, ridge(x, seed, base, amp)); g.lineTo(w + 5, h * 3.6); g.closePath(); g.clip();
        for (let x = 0; x < w; x += 5) { const y0 = ridge(x, seed, base, amp), y1 = ridge(x + 5, seed, base, amp); if (y1 < y0 - 1.5) { g.fillStyle = 'rgba(20,40,80,0.16)'; g.fillRect(x, y0, 5, h * 0.5); } }
        const hz = g.createLinearGradient(0, base, 0, base + h * 1.2);
        hz.addColorStop(0, 'rgba(190,215,240,0)'); hz.addColorStop(1, 'rgba(206,226,244,0.55)');
        g.fillStyle = hz; g.fillRect(0, base - amp, w, h * 3.6); g.restore();
        return c;
      };
      this.layers = {
        far: mount(3, h * 0.56, h * 0.30, '#8fa9cf', ['#5f86ad', '#9bb9d3'], true, 0.5),
        near: mount(17, h * 0.70, h * 0.16, '#4f8a6e', ['#3f7a5e', '#4d8f6a'], false, 0.5),
        s: 0.5,
      };
      // meadow: rolling hills + flowers (drawn once at full resolution)
      const mh = h * 0.30, mc = mk(w * dpr, mh * dpr), g = mc.getContext('2d'); g.scale(dpr, dpr);
      const hill = (yb, col1, col2, ph, am) => { const gr = g.createLinearGradient(0, yb - am, 0, mh); gr.addColorStop(0, col1); gr.addColorStop(1, col2);
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, mh); for (let x = 0; x <= w; x += 8) g.lineTo(x, yb + Math.sin(x * 0.006 + ph) * am + Math.sin(x * 0.017 + ph * 2) * am * 0.3); g.lineTo(w, mh); g.closePath(); g.fill(); };
      hill(mh * 0.18, '#7fc267', '#4e9a45', 1.0, mh * 0.05);
      hill(mh * 0.42, '#5fb050', '#3f8a3c', 3.0, mh * 0.06);
      hill(mh * 0.68, '#4a9d3f', '#2f7a33', 5.0, mh * 0.05);
      const pal = [['#ffffff', '#ffd54a'], ['#ff8fb8', '#ffd54a'], ['#ffd23f', '#d9822b'], ['#b48cff', '#ffe27a'], ['#ff9a4d', '#ffe27a'], ['#ff6b81', '#ffe27a']];
      const fl = [];
      for (let i = 0; i < 150; i++) { const r = Math.pow(hash(i * 3.3 + 1), 0.8); fl.push({ x: hash(i * 7.1 + 2) * w, r, p: pal[Math.floor(hash(i * 5.3) * pal.length)], k: Math.floor(hash(i * 2.9) * 3) }); }
      fl.sort((a, b) => a.r - b.r);
      const S = Math.min(w, h) / 720;
      for (const f of fl) {
        const y = mh * (0.3 + f.r * 0.7), sz = (6 + f.r * 15) * Math.max(0.7, S);
        g.strokeStyle = '#2f7a33'; g.lineWidth = Math.max(1.5, sz * 0.14); g.beginPath(); g.moveTo(f.x, y + sz * 1.7); g.quadraticCurveTo(f.x + sz * 0.3, y + sz * 0.9, f.x, y); g.stroke();
        g.fillStyle = f.p[0];
        const np = f.k === 1 ? 6 : 5;
        for (let p = 0; p < np; p++) { const a = p / np * TAU; g.beginPath(); g.ellipse(f.x + Math.cos(a) * sz * 0.5, y + Math.sin(a) * sz * 0.5, sz * 0.38, sz * 0.26, a, 0, TAU); g.fill(); }
        g.fillStyle = f.p[1]; g.beginPath(); g.arc(f.x, y, sz * 0.28, 0, TAU); g.fill();
      }
      for (let i = 0; i < 90; i++) { const x = hash(i * 1.7 + 4) * w, bh = (10 + hash(i * 2.3) * 26) * Math.max(.7, S), lean = (hash(i * 4.1) - .5) * 14;
        g.strokeStyle = i % 2 ? '#2d7a30' : '#3f9a3c'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, mh); g.quadraticCurveTo(x + lean * .3, mh - bh * .6, x + lean, mh - bh); g.stroke(); }
      this.layers.meadow = mc; this.layers.meadowH = mh;
      // cloud sprites
      if (!this.clouds) {
        this.clouds = [];
        for (let v = 0; v < 6; v++) {
          const cw = 460, ch = 200, c = mk(cw, ch), q = c.getContext('2d');
          const n = 9 + (v % 3) * 2;
          for (let i = 0; i < n; i++) {
            const u = i / (n - 1), x = 70 + u * (cw - 140), r = 34 + Math.sin(u * Math.PI) * 38 + hash(v * 31 + i) * 16, y = ch * 0.62 - Math.sin(u * Math.PI) * 28 - hash(v * 17 + i) * 18;
            const gr = q.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
            gr.addColorStop(0, 'rgba(255,255,255,0.98)'); gr.addColorStop(0.7, 'rgba(244,249,255,0.9)'); gr.addColorStop(1, 'rgba(226,238,252,0)');
            q.fillStyle = gr; q.beginPath(); q.arc(x, y, r, 0, TAU); q.fill();
          }
          const sh = q.createLinearGradient(0, ch * 0.45, 0, ch * 0.85); sh.addColorStop(0, 'rgba(160,185,220,0)'); sh.addColorStop(1, 'rgba(160,185,220,0.35)');
          q.globalCompositeOperation = 'source-atop'; q.fillStyle = sh; q.fillRect(0, 0, cw, ch);
          this.clouds.push(c);
        }
      }
    },

    /* ---------- the sky scene ---------- */
    drawClouds(g, w, h, t, list, camD, k, alpha) {
      const base = g.globalAlpha;
      for (const c of list) {
        const sc = c.s * Math.max(0.55, w / 1100);
        const cw = 460 * sc, ch = 200 * sc;
        let x = ((c.x + t * c.v) % 1.5 + 1.5) % 1.5 * (w + cw) - cw;
        const y = (c.y - camD * k) * h - ch * 0.6;
        if (y > h || y + ch < 0) continue;
        g.globalAlpha = base * alpha * c.a; g.drawImage(this.clouds[c.i], x, y, cw, ch);
      }
      g.globalAlpha = base;
    },
    cloudSet(seed, n, y0, y1, s0, s1) {
      const l = []; for (let i = 0; i < n; i++) l.push({ i: Math.floor(hash(seed + i) * 6), x: hash(seed + i * 2.1), y: lerp(y0, y1, hash(seed + i * 3.7)), s: lerp(s0, s1, hash(seed + i * 5.3)), v: 0.004 + hash(seed + i * 7.7) * 0.01, a: 0.75 + hash(seed + i * 9.1) * 0.25 });
      return l;
    },
    drawSky(g, w, h, t, D, alpha) {
      if (!this.sets) this.sets = {
        far: this.cloudSet(1, 7, 0.1, 0.42, 0.35, 0.7), mid: this.cloudSet(40, 5, 0.34, 0.6, 0.5, 0.9),
        deckA: this.cloudSet(100, 40, 1.7, 3.8, 1.4, 2.4), deckB: this.cloudSet(200, 44, 2.0, 4.6, 1.7, 2.8), deckC: this.cloudSet(300, 34, 2.3, 5.6, 2.2, 3.4),
      };
      const S = this.sets, L = this.layers, fog = sm(1.6, 2.7, D);
      g.save(); g.globalAlpha = alpha;
      // sky gradient (deeper = paler, cloudier)
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, lerpCol([52, 128, 222], [176, 208, 240], fog)); gr.addColorStop(0.55, lerpCol([140, 205, 245], [214, 232, 248], fog)); gr.addColorStop(1, lerpCol([255, 232, 190], [236, 244, 252], fog));
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // sun glow
      const sx = w * 0.22, sy = h * 0.2 - D * h * 0.15, sg = g.createRadialGradient(sx, sy, 0, sx, sy, h * 0.55);
      sg.addColorStop(0, 'rgba(255,248,214,0.95)'); sg.addColorStop(0.15, 'rgba(255,240,190,0.55)'); sg.addColorStop(1, 'rgba(255,240,190,0)');
      g.fillStyle = sg; g.fillRect(0, 0, w, h);
      this.drawClouds(g, w, h, t, S.far, D, 0.25, 0.9);
      g.drawImage(L.far, 0, -D * 0.55 * h, w, h * 3.6);
      this.drawClouds(g, w, h, t, S.mid, D, 0.5, 0.85);
      g.drawImage(L.near, 0, -D * 0.8 * h, w, h * 3.6);
      // meadow with its bees
      const my = h * 0.74 - D * 1.15 * h;
      if (my < h) {
        g.drawImage(L.meadow, 0, my, w, L.meadowH);
        this.drawRoamBees(g, w, h, t, my);
      }
      this.drawClouds(g, w, h, t, S.deckA, D, 0.9, 0.95);
      this.drawClouds(g, w, h, t, S.deckB, D, 1.15, 1);
      this.drawClouds(g, w, h, t, S.deckC, D, 1.45, 1);
      const ov = sm(2.2, 3.0, D) * 0.96;                              // thick white-out while we pass through the cloud deck
      if (ov > 0) { g.fillStyle = 'rgba(238,246,255,' + ov + ')'; g.fillRect(0, 0, w, h); }
      g.restore();
    },
    drawRoamBees(g, w, h, t, my) {
      const sz = clamp(Math.min(w, h) * 0.055, 28, 52);
      for (let i = 0; i < 5; i++) {
        const cx = w * (0.12 + 0.19 * i) + Math.sin(t * 0.3 + i) * 30, cy = my + h * 0.04 - (i % 2) * h * 0.1;
        const a = t * (0.7 + i * 0.13) + i * 2.1, x = cx + Math.cos(a) * w * 0.07 * (1 + (i % 3) * 0.4), y = cy + Math.sin(a * 1.6) * h * 0.06 - h * 0.05;
        const vx = -Math.sin(a), vy = Math.cos(a * 1.6) * 0.6;
        this.bee(g, x, y, sz * (0.75 + (i % 3) * 0.12), vx, vy, t + i, 0);
      }
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) { const px = (hash(i * 3.1) * w + Math.sin(t * 0.5 + i) * 20 + t * 8) % w, py = my - h * 0.18 + hash(i * 5.7) * h * 0.3 + Math.cos(t * 0.7 + i) * 14, o = 0.3 + 0.3 * Math.sin(t * 2 + i * 1.3);
        g.fillStyle = 'rgba(255,238,160,' + o + ')'; g.beginPath(); g.arc(px, py, 2.2, 0, TAU); g.fill(); }
      g.restore();
    },
    bee(g, x, y, w, vx, vy, t, glow, force) {
      const im = this.img.bee; if (!im || !im.complete || !im.naturalWidth) return;
      const hh = im.naturalHeight * w / im.naturalWidth;
      if (glow > 0) { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 0, x, y, w * 1.4); gr.addColorStop(0, 'rgba(255,196,70,' + glow * 0.8 + ')'); gr.addColorStop(1, 'rgba(255,190,60,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, w * 1.4, 0, TAU); g.fill(); g.restore(); }
      const dir = vx > 0 ? 1 : -1, tilt = force !== undefined && force !== null ? force : Math.atan2(vy, Math.abs(vx) + 0.0001) * 0.5;
      g.save(); g.translate(x, y); g.rotate(dir > 0 ? tilt : -tilt); g.scale(dir > 0 ? -1 : 1, 1);
      const fl = Math.sin(t * 150 + x * 0.01);
      g.drawImage(im, -w / 2, -hh / 2, w, hh * (1 + fl * 0.03));
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.save(); g.translate(-w * 0.12, -hh * 0.36); g.rotate(fl * 0.5 - 0.2); g.ellipse(0, -w * 0.05, w * 0.22, w * 0.09, -0.5, 0, TAU); g.fill(); g.restore();
      g.restore();
    },

    /* ---------- scout bee path during the dive (screen coords) ---------- */
    beePath(tp) {
      const d = this.dive, w = this.W, h = this.H, P = d.perch, S = d.land;
      const B = tt => ({ x: w * (0.5 + 0.17 * Math.sin((tt - 0.6) * 2.5)), y: lerp(h * 0.3, h * 0.5, sm(0, 1, (tt - 0.6) / 2.4)) + Math.sin(tt * 7) * 5 });
      if (tp < 0.12) return { x: P.x, y: P.y };
      if (tp < 0.6) { const u = sm(0.12, 0.6, tp); return { x: lerp(P.x, w * 0.5, u) + Math.sin(u * Math.PI) * w * 0.06, y: lerp(P.y, h * 0.3, u) - Math.sin(u * Math.PI) * h * 0.06 }; }
      if (tp < 3.0) return B(tp);
      const b3 = B(3.0), u = sm(3.0, 4.0, tp), hv = { x: S.x, y: S.y - Math.min(h * 0.1, 70) };
      return { x: lerp(b3.x, hv.x, u), y: lerp(b3.y, hv.y, u) + Math.sin(u * Math.PI) * -h * 0.04 };
    },

    /* ---------- called every frame by the game loop ---------- */
    frame(t, dt, app) {
      const home = document.querySelector('.sky-home');
      const diving = app.state === 'diving';
      if (!home && !diving) { if (this.visible) { this.sky.style.display = this.fx.style.display = 'none'; this.visible = false; } return; }
      const w = app.vw, h = app.vh; this.ensure(w, h);
      const sg = this.sctx, fg = this.fctx, dpr = this.dpr;
      if (!this.visible) { this.sky.style.display = this.fx.style.display = 'block'; this.visible = true; }
      sg.setTransform(dpr, 0, 0, dpr, 0, 0); fg.setTransform(dpr, 0, 0, dpr, 0, 0);
      sg.clearRect(0, 0, w, h); fg.clearRect(0, 0, w, h);
      const sz = clamp(Math.min(w, h) * 0.07, 34, 64);
      const dive = this.dive;
      if (!diving || !dive) {
        // ---- home idle ----
        this.drawSky(sg, w, h, t, 0, 1);
        const p = this.perch(home, sz);
        if (p) this.bee(sg, p.x, p.y, sz, -1, Math.sin(t * 3) * 0.2, t, 0.35 + 0.15 * Math.sin(t * 2), 0);
        return;
      }
      if (dive.t0 === null) { dive.t0 = t; }
      const tp = t - dive.t0 + (dive.skipTo || 0);
      if (dive.skip || tp >= T_END) { this.finish(app); return; }
      const D = depthAt(tp), reveal = sm(2.85, 3.4, D);
      // ---- the real Level 1 under the sky: zoom in from far away while the clouds hide it ----
      const game = dive.game, zoom = lerp(0.6, 1, 1 - Math.pow(1 - clamp((tp - 2.2) / 1.8), 3));
      const ctx = app.ctx;
      if (reveal > 0) {
        ctx.save();
        const sur = game.surround(w, h, ctx.canvas.width / w);
        ctx.drawImage(sur, 0, 0, w, h);
        ctx.translate(dive.land.x, dive.land.y); ctx.scale(zoom, zoom); ctx.translate(-dive.land.x, -dive.land.y);
        game.anim += dt; game.draw(ctx, w, h, 0);
        ctx.restore();
      }
      // ---- the sky above it ----
      this.drawSky(sg, w, h, t, D, 1 - reveal);
      // menu: press, then fade
      const scr = TCB.UI.screen;
      if (scr) { scr.style.opacity = String(1 - sm(0.1, 0.7, tp)); scr.style.pointerEvents = "none"; }
      const pl = home && home.querySelector('.plank.play'); if (pl) pl.classList.toggle('pressed', tp < 0.22);
      // ---- scout bee + trail + sparks on the fx layer ----
      const bp = this.beePath(tp), bp2 = this.beePath(tp + 0.02), vx = bp2.x - bp.x, vy = bp2.y - bp.y;
      const bsz = sz * lerp(1, 1.35, sm(0.5, 1.2, tp)) * lerp(1, 0.85, sm(3.0, 4.0, tp));
      this.drawTrail(fg, tp, D);
      this.drawSparks(fg, tp, bp, D);
      const diveAng = tp > 0.6 && tp < 3.0 ? (-Math.PI / 2 + Math.cos((tp - 0.6) * 2.5) * 0.55) : null;
      let ang = null, flip = vx;
      if (diveAng !== null) { ang = diveAng; }
      else if (tp >= 3.0) { const u = sm(3.0, 4.0, tp); ang = lerp(-Math.PI / 2 + Math.cos(2.4 * 2.5) * 0.55, 0, u); }
      if (ang !== null) { this.beeAt(fg, bp.x, bp.y, bsz, ang, t, 0.7); }
      else this.bee(fg, bp.x, bp.y, bsz, vx || 1, vy, t, 0.4 + 0.5 * sm(0, 0.5, tp), null);
      // ready burst when the bee reaches Toshi
      const rb = sm(3.7, 4.2, tp);
      if (rb > 0) { fg.save(); fg.globalCompositeOperation = 'lighter'; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + hash(i) * 0.4, r = rb * (40 + hash(i * 3) * 50); fg.fillStyle = 'rgba(255,214,110,' + (1 - rb) * 0.9 + ')'; fg.beginPath(); fg.arc(dive.land.x + Math.cos(a) * r, dive.land.y - 20 + Math.sin(a) * r, 3, 0, TAU); fg.fill(); } fg.restore(); }
    },
    beeAt(g, x, y, w, rot, t, glow) {          // bee drawn pointing along an explicit rotation (nose = left of the picture)
      const im = this.img.bee; if (!im || !im.naturalWidth) return;
      const hh = im.naturalHeight * w / im.naturalWidth;
      g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 0, x, y, w * 1.5); gr.addColorStop(0, 'rgba(255,196,70,' + glow + ')'); gr.addColorStop(1, 'rgba(255,190,60,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, w * 1.5, 0, TAU); g.fill(); g.restore();
      g.save(); g.translate(x, y); g.rotate(rot); const fl = Math.sin(t * 150);
      g.drawImage(im, -w / 2, -hh / 2, w, hh * (1 + fl * 0.03));
      g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.ellipse(-w * 0.1, -hh * 0.42, w * 0.22, w * 0.09, fl * 0.5 - 0.4, 0, TAU); g.fill();
      g.restore();
    },
    perch(home, sz) {
      const p = home && home.querySelector('.plank.sound'); if (!p) return null;
      const r = p.getBoundingClientRect(); return { x: r.right - r.width * 0.1, y: r.top - sz * 0.12 };
    },
    drawTrail(g, tp, D) {
      if (tp < 0.5) return; g.save(); g.globalCompositeOperation = 'lighter';
      const h = this.H;
      for (let i = 0; i < 70; i++) {
        const a = i * 0.022, ts = tp - a; if (ts < 0.45) break;
        const p = this.beePath(ts), up = (D - depthAt(ts)) * h * 0.9, u = 1 - a / 1.5; if (u <= 0) continue;
        const x = p.x + (hash(i * 1.3 + Math.floor(tp * 30)) - 0.5) * 16, y = p.y - up + a * 18 + (hash(i * 2.9) - 0.5) * 10;
        g.fillStyle = 'rgba(255,214,110,' + Math.pow(u, 1.5) * 0.85 + ')'; g.fillRect(x - 1.5, y - 1.5, 3 + 2 * u, 3 + 2 * u);
        if (i % 6 === 0) { const gr = g.createRadialGradient(x, y, 0, x, y, 12); gr.addColorStop(0, 'rgba(255,190,70,' + u * 0.5 + ')'); gr.addColorStop(1, 'rgba(255,190,70,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill(); }
      }
      g.restore();
    },
    drawSparks(g, tp, bp, D) {
      const ps = this.dive.parts; if (!ps) return; g.save(); g.globalCompositeOperation = 'lighter';
      for (const p of ps) {
        const a = tp - p.td; if (a < 0 || a > p.life) continue;
        const ang = p.h2 * TAU, sp = 40 + p.h3 * 170;
        let x = p.x + Math.cos(ang) * sp * a * 0.8 + 16 * Math.sin(a * 5 + p.h1 * 6);
        let y = p.y + Math.sin(ang) * sp * a * 0.5 - a * (30 + p.h4 * 50) + 16 * Math.cos(a * 4 + p.h4 * 6) + a * a * 10;
        y -= (D - depthAt(p.td)) * this.H * 0.9;
        let al = Math.pow(1 - a / p.life, 1.3);
        if (p.att && a > 0.3) { const e = sm(0.3, 0.85, a); x = lerp(x, bp.x, e); y = lerp(y, bp.y, e); if (a > 0.85) continue; al = Math.min(1, al * 1.6); }
        const s = (a < 0.12 ? 3.4 : 2.2) + p.h1 * 1.6;
        g.fillStyle = 'rgba(' + (a < 0.12 ? '255,246,200' : a < 0.5 ? '255,205,90' : '255,150,40') + ',' + Math.min(1, al * 1.1) + ')';
        g.fillRect(x - s / 2, y - s / 2, s, s);
      }
      g.restore();
    },

    /* ---------- Play pressed: set up the dive ---------- */
    start(app, game) {
      const home = document.querySelector('.sky-home'), w = app.vw, h = app.vh;
      const sz = clamp(Math.min(w, h) * 0.07, 34, 64);
      game.draw(app.ctx, w, h, 0);                                       // lays out the level camera so we know where Toshi stands
      const t = game.toshi, top = game.topPad || 54;
      const land = { x: (t.x - game.cam.x) * game.scale, y: top + (t.y - game.cam.y) * game.scale };
      const perch = this.perch(home, sz) || { x: w * 0.7, y: h * 0.7 };
      // sparks from the menu: logo + planks
      const parts = []; let n = 0;
      const pc = home.querySelector('.plank.play').getBoundingClientRect(), pcx = pc.left + pc.width / 2, pcy = pc.top + pc.height / 2;
      home.querySelectorAll('[data-spark]').forEach(el => {
        const r = el.getBoundingClientRect(), cnt = clamp(Math.round(r.width * r.height / 45), 40, 320);
        for (let i = 0; i < cnt; i++, n++) {
          const x = r.left + hash(n * 1.7 + 1) * r.width, y = r.top + hash(n * 2.9 + 2) * r.height;
          parts.push({ x, y, td: 0.14 + Math.hypot(x - pcx, y - pcy) / 2400 + hash(n * 0.7) * 0.06, h1: hash(n * 3.1 + 1), h2: hash(n * 5.7 + 2), h3: hash(n * 7.3 + 3), h4: hash(n * 11.9 + 4),
            att: hash(n * 13.3) < 0.45, life: 0.9 + hash(n * 17.1) * 1.2 });
        }
      });
      TCB.UI.screen.classList.add('diving');
      this.dive = { game, t0: null, perch, land, parts, skip: false };
    },
    finish(app) {
      const scr = TCB.UI.screen; if (scr) { scr.style.opacity = ''; scr.style.pointerEvents = ''; }
      this.dive = null;
      this.fctx.clearRect(0, 0, this.W, this.H);
      app.finishDive();
    },
  };

  function lerpCol(a, b, t) { return 'rgb(' + Math.round(lerp(a[0], b[0], t)) + ',' + Math.round(lerp(a[1], b[1], t)) + ',' + Math.round(lerp(a[2], b[2], t)) + ')'; }
  Intro.load();
})();
