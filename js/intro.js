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
  const sm5 = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * x * (x * (x * 6 - 15) + 10); };   // quintic: silky start AND stop
  const easeOut5 = x => 1 - Math.pow(1 - clamp(x), 5);
  const hash = n => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const TAU = Math.PI * 2;
  const T_END = 4.3;                       // seconds from the Play press to full control of Toshi
  const D_MAX = 3.4;                       // dive depth, in screen heights
  const depthAt = tp => D_MAX * sm5(0.5, 3.4, tp);

  const Intro = TCB.Intro = {
    enabled: true, img: {}, loaded: false, visible: false,
    sky: null, fx: null, W: 0, H: 0, dpr: 1, layers: null, clouds: null,
    t0: null, dive: null, carry: null, parts: null, comp: null, lastBeePos: null,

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
        const host = document.getElementById('viewport-rotator') || document.body;
        const mk = (id, z) => { const c = document.createElement('canvas'); c.id = id; c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:' + z + ';display:none'; host.appendChild(c); return c; };
        this.sky = mk('sky', 5); this.fx = mk('fx', 40);
        this.sctx = this.sky.getContext('2d'); this.fctx = this.fx.getContext('2d');
        const skip = () => { if (window.App && App.state === 'diving') { if (this.dive) this.dive.skip = true; if (this.carry) this.carry.skip = true; } };
        window.addEventListener('pointerdown', skip); window.addEventListener('keydown', skip);
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w !== this.W || h !== this.H || dpr !== this.dpr) {
        this.W = w; this.H = h; this.dpr = dpr;
        for (const c of [this.sky, this.fx]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
        this.build(w, h, dpr);
      }
    },

/* ---------- static layers (rebuilt on resize): everything below is painted ONCE, per-frame work is just drawImage ---------- */
    build(w, h, dpr) {
      const ls = Math.min(dpr, 1.25);                              // scenery pictures are soft: no need for full retina pixels
      const mk = (cw, ch) => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(cw)); c.height = Math.max(2, Math.round(ch)); return c; };
      const S = Math.max(0.7, Math.min(w, h) / 720), HL = h * 1.3;
      const ridge = (x, seed, base, amp) => {                       // seeded mountain outline (ridged noise)
        let y = 0, f = 1, a = 1, tot = 0;
        for (let o = 0; o < 4; o++) { y += a * (1 - Math.abs(Math.sin(x * 0.0042 * f + hash(seed + o) * 40))); tot += a; f *= 2.3; a *= 0.45; }
        return base - amp * (y / tot);
      };
      const L = this.layers = {};
      // ---- sky: warm sunlit gradient ----
      { const c = mk(w * ls, h * ls), g = c.getContext('2d'); g.scale(ls, ls);
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#2f78dc'); gr.addColorStop(0.35, '#5aa9ee'); gr.addColorStop(0.62, '#a6d6f5'); gr.addColorStop(0.85, '#f6ebcf'); gr.addColorStop(1, '#ffdfae');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        const vg = g.createRadialGradient(w * 0.8, h * 0.05, 0, w * 0.8, h * 0.05, w * 0.7);   // slightly deeper blue away from the sun
        vg.addColorStop(0, 'rgba(20,70,170,0.22)'); vg.addColorStop(1, 'rgba(20,70,170,0)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
        L.sky = c; }
      // ---- sun glow + soft god-rays (drawn with a gentle shimmer) ----
      { const c = mk(w * ls, h * ls), g = c.getContext('2d'); g.scale(ls, ls);
        const sx = w * 0.22, sy = h * 0.2;
        const sg = g.createRadialGradient(sx, sy, 0, sx, sy, h * 0.6);
        sg.addColorStop(0, 'rgba(255,250,224,1)'); sg.addColorStop(0.1, 'rgba(255,240,190,0.7)'); sg.addColorStop(0.35, 'rgba(255,226,160,0.24)'); sg.addColorStop(1, 'rgba(255,226,160,0)');
        g.fillStyle = sg; g.fillRect(0, 0, w, h);
        const rg = g.createRadialGradient(sx, sy, h * 0.05, sx, sy, h * 1.25);
        rg.addColorStop(0, 'rgba(255,244,205,0.30)'); rg.addColorStop(0.5, 'rgba(255,240,200,0.10)'); rg.addColorStop(1, 'rgba(255,240,200,0)');
        g.fillStyle = rg;
        for (let i = 0; i < 12; i++) {
          const a = -0.05 + i * 0.135 + (hash(i * 3.7) - 0.5) * 0.08, hw = 0.014 + hash(i * 5.1) * 0.032, len = h * 1.9;
          g.globalAlpha = 0.45 + hash(i * 9.3) * 0.55;
          g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a - hw) * len, sy + Math.sin(a - hw) * len); g.lineTo(sx + Math.cos(a + hw) * len, sy + Math.sin(a + hw) * len); g.closePath(); g.fill();
        }
        L.sun = c; L.sunX = sx; L.sunY = sy; }
      // ---- mountain ranges: sunlit slopes, shaded slopes, sunlit snow caps, atmospheric haze (more haze = farther away) ----
      const mount = (seed, base, amp, o) => {
        const c = mk(w * ls, HL * ls), g = c.getContext('2d'); g.scale(ls, ls);
        const path = () => { g.beginPath(); g.moveTo(-5, HL); for (let x = -5; x <= w + 5; x += 4) g.lineTo(x, ridge(x, seed, base, amp)); g.lineTo(w + 5, HL); g.closePath(); };
        const gr = g.createLinearGradient(0, base - amp, 0, HL);
        gr.addColorStop(0, o.top); gr.addColorStop(0.4, o.mid); gr.addColorStop(1, o.bot);
        g.fillStyle = gr; path(); g.fill();
        g.save(); path(); g.clip();
        const facets = (lit, shade, k) => {                         // slopes facing the sun (left) glow, the others fall into shade
          for (let x = 0; x < w; x += 2) {
            const y0 = ridge(x, seed, base, amp), s = ridge(x + 4, seed, base, amp) - y0;
            const col = s < 0 ? lit : shade, a = Math.min(col[3], Math.abs(s) * (s < 0 ? 0.05 : 0.06) * k); if (a < 0.01) continue;
            const fg = g.createLinearGradient(0, y0, 0, y0 + amp * 0.6);
            fg.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + a + ')'); fg.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
            g.fillStyle = fg; g.fillRect(x, y0 - 1, 2.2, amp * 0.6 + 1);
          }
        };
        facets(o.lit, o.shade, 1);
        if (o.snow) {                                               // snow caps, sunlit on the left faces, lilac in the shade
          const lim = base - amp * 0.6;
          g.beginPath(); g.moveTo(-5, base - amp - 30); g.lineTo(w + 5, base - amp - 30);
          for (let x = w + 5; x >= -5; x -= 5) g.lineTo(x, lim + ((Math.floor(x / 5) % 2) ? 10 : -2) + 12 * Math.sin(x * 0.05 + seed));
          g.closePath(); g.fillStyle = 'rgba(250,252,255,0.98)'; g.fill();
          g.save(); g.clip(); facets([255, 222, 160, 0.55], [128, 150, 214, 0.62], 2.2); g.restore();
        }
        const hz = g.createLinearGradient(0, base - amp, 0, base + h * 0.55);   // haze thickens toward the valley floor
        hz.addColorStop(0, 'rgba(' + o.haze + ',0)'); hz.addColorStop(1, 'rgba(' + o.haze + ',' + o.hazeA + ')');
        g.fillStyle = hz; g.fillRect(0, base - amp, w, HL); g.restore();
        if (o.trees) {                                              // pine treeline riding the ridge
          const tree = (x, yb, th, tw, main, lit) => {
            g.fillStyle = main; g.fillRect(x - tw * 0.06, yb - th * 0.08, tw * 0.12, th * 0.1);
            for (let k = 0; k < 3; k++) {
              const ay = yb - th + k * th * 0.26, by = ay + th * 0.46, hw = tw * (0.30 + k * 0.17);
              g.fillStyle = main; g.beginPath(); g.moveTo(x, ay); g.lineTo(x + hw, by); g.lineTo(x - hw, by); g.closePath(); g.fill();
              g.fillStyle = lit; g.beginPath(); g.moveTo(x, ay); g.lineTo(x - hw, by); g.lineTo(x - hw * 0.1, by); g.closePath(); g.fill();
            }
          };
          for (const row of o.trees) {
            let x = -8; let i = 0;
            while (x < w + 8) { const y = ridge(x, seed, base, amp) + row.dy * S, th = (row.h + hash(seed * 7 + i * 1.9 + row.dy) * row.h * 0.9) * S;
              tree(x, y + th * 0.18, th, th * 0.46, row.main, row.lit); x += (row.gap + hash(i * 2.3 + seed) * row.gap * 0.8) * S; i++; }
          }
          const hz2 = g.createLinearGradient(0, base - amp, 0, base + h * 0.4);
          hz2.addColorStop(0, 'rgba(' + o.haze + ',0)'); hz2.addColorStop(1, 'rgba(' + o.haze + ',' + (o.hazeA * 0.5) + ')');
          g.fillStyle = hz2; g.fillRect(0, base - amp - 40 * S, w, HL);
        }
        // the colour of the picture's last row (used to fill below it while the camera dives past)
        const px = mk(1, 1).getContext('2d'); px.drawImage(c, 0, c.height - 2, c.width, 2, 0, 0, 1, 1);
        const d = px.getImageData(0, 0, 1, 1).data;
        return { c, bot: 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')' };
      };
      const far = mount(3, h * 0.55, h * 0.30, { top: '#b9c9e6', mid: '#8fa9d4', bot: '#a9c0dc', haze: '214,230,246', hazeA: 0.7, lit: [255, 236, 190, 0.34], shade: [70, 90, 170, 0.30], snow: true });
      const mid = mount(9, h * 0.63, h * 0.17, { top: '#7d9fc4', mid: '#6b95b3', bot: '#8db0c4', haze: '206,226,240', hazeA: 0.62, lit: [255, 236, 190, 0.2], shade: [40, 70, 130, 0.26], snow: false });
      const near = mount(17, h * 0.71, h * 0.13, { top: '#4f8f6e', mid: '#3f8062', bot: '#4a8d68', haze: '200,224,226', hazeA: 0.34, lit: [255, 240, 160, 0.26], shade: [10, 50, 60, 0.3], snow: false,
        trees: [{ dy: 10, h: 17, gap: 8, main: '#3d7d68', lit: '#5a9a7c' }, { dy: 22, h: 25, gap: 12, main: '#25583f', lit: '#3d7d55' }] });
      L.far = far.c; L.farBot = far.bot; L.mid = mid.c; L.midBot = mid.bot; L.near = near.c; L.nearBot = near.bot; L.ls = ls; L.HL = HL;
      // ---- meadow: rolling hills + flowers (drawn once at full resolution) ----
      const mh = h * 0.30, mc = mk(w * dpr, mh * dpr), g = mc.getContext('2d'); g.scale(dpr, dpr);
      const hill = (yb, col1, col2, ph, am, crest) => { const gr = g.createLinearGradient(0, yb - am, 0, mh); gr.addColorStop(0, col1); gr.addColorStop(1, col2);
        const yAt = x => yb + Math.sin(x * 0.006 + ph) * am + Math.sin(x * 0.017 + ph * 2) * am * 0.3;
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, mh); for (let x = 0; x <= w; x += 8) g.lineTo(x, yAt(x)); g.lineTo(w, mh); g.closePath(); g.fill();
        g.strokeStyle = crest; g.lineWidth = 3 * S; g.beginPath(); for (let x = 0; x <= w; x += 8) { if (x) g.lineTo(x, yAt(x) + 1.5); else g.moveTo(x, yAt(x) + 1.5); } g.stroke(); };
      hill(mh * 0.18, '#86c96c', '#4e9a45', 1.0, mh * 0.05, 'rgba(255,248,170,0.35)');
      hill(mh * 0.42, '#62b552', '#3f8a3c', 3.0, mh * 0.06, 'rgba(236,255,170,0.28)');
      hill(mh * 0.68, '#4a9d3f', '#2f7a33', 5.0, mh * 0.05, 'rgba(210,250,150,0.22)');
      const pal = [['#ffffff', '#ffd54a'], ['#ff8fb8', '#ffd54a'], ['#ffd23f', '#d9822b'], ['#b48cff', '#ffe27a'], ['#ff9a4d', '#ffe27a'], ['#ff6b81', '#ffe27a'], ['#7fb6ff', '#fff3a0']];
      const fl = [];
      for (let i = 0; i < 170; i++) { const r = Math.pow(hash(i * 3.3 + 1), 0.8); fl.push({ x: hash(i * 7.1 + 2) * w, r, p: pal[Math.floor(hash(i * 5.3) * pal.length)], k: Math.floor(hash(i * 2.9) * 3) }); }
      fl.sort((a, b) => a.r - b.r);
      for (const f of fl) {
        const y = mh * (0.3 + f.r * 0.7), sz = (6 + f.r * 15) * Math.max(0.7, S);
        g.strokeStyle = '#2f7a33'; g.lineWidth = Math.max(1.5, sz * 0.14); g.beginPath(); g.moveTo(f.x, y + sz * 1.7); g.quadraticCurveTo(f.x + sz * 0.3, y + sz * 0.9, f.x, y); g.stroke();
        g.fillStyle = 'rgba(10,50,20,0.18)'; g.beginPath(); g.ellipse(f.x + sz * 0.1, y + sz * 1.75, sz * 0.5, sz * 0.14, 0, 0, TAU); g.fill();
        g.fillStyle = f.p[0];
        const np = f.k === 1 ? 6 : f.k === 2 ? 7 : 5;
        for (let p = 0; p < np; p++) { const a = p / np * TAU; g.beginPath(); g.ellipse(f.x + Math.cos(a) * sz * 0.5, y + Math.sin(a) * sz * 0.5, sz * 0.38, sz * 0.26, a, 0, TAU); g.fill(); }
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.arc(f.x - sz * 0.12, y - sz * 0.14, sz * 0.4, 0, TAU); g.fill();   // sun-catching sheen
        g.fillStyle = f.p[1]; g.beginPath(); g.arc(f.x, y, sz * 0.28, 0, TAU); g.fill();
      }
      L.meadow = mc; L.meadowH = mh; L.S = S;
      // ---- swaying foreground: wildflower sprites (several kinds, sizes, petal counts) + grass blade list ----
      { const FW = 64, FH = 120, pk = [
          { np: 10, R: 16, pet: '#ffffff', mid: '#ffd54a', shape: 0 }, { np: 5, R: 15, pet: '#e8453c', mid: '#3b2a2a', shape: 1 }, { np: 8, R: 17, pet: '#ff8fc0', mid: '#ffd23f', shape: 0 },
          { np: 5, R: 12, pet: '#ffd23f', mid: '#d9822b', shape: 1 }, { np: 0, R: 0, pet: '#9b7be0', mid: '#6a4cc0', shape: 2 }, { np: 12, R: 15, pet: '#6aa8ff', mid: '#fff3a0', shape: 0 },
          { np: 6, R: 14, pet: '#ff9a4d', mid: '#ffe27a', shape: 1 } ];
        L.fsp = pk.map(k => {
          const c = mk(FW * dpr, FH * dpr), q = c.getContext('2d'); q.scale(dpr, dpr);
          const cx = FW / 2, by = FH - 2, ty = k.shape === 2 ? 30 : 26 + k.R * 0.2;
          q.strokeStyle = '#2d7a30'; q.lineWidth = 3; q.lineCap = 'round'; q.beginPath(); q.moveTo(cx, by); q.quadraticCurveTo(cx - 4, (by + ty) / 2, cx, ty + 4); q.stroke();
          q.fillStyle = '#3f9a3c'; q.beginPath(); q.ellipse(cx + 9, by - 34, 11, 4.5, -0.7, 0, TAU); q.fill(); q.beginPath(); q.ellipse(cx - 9, by - 52, 10, 4, 0.7, 0, TAU); q.fill();
          if (k.shape === 2) {                                         // lavender spike
            for (let i = 0; i < 9; i++) { const yy = ty + i * 5.2, ww = 5.2 - i * 0.18; q.fillStyle = i % 2 ? k.pet : '#b79af0'; q.beginPath(); q.ellipse(cx + (i % 2 ? 3 : -3), yy, ww, 3.6, 0, 0, TAU); q.fill(); }
            q.fillStyle = 'rgba(255,255,255,0.25)'; q.beginPath(); q.ellipse(cx - 3, ty + 4, 2, 6, 0, 0, TAU); q.fill();
          } else {
            const R = k.R;
            for (let p = 0; p < k.np; p++) { const a = p / k.np * TAU;
              q.fillStyle = k.pet; q.beginPath();
              if (k.shape === 0) q.ellipse(cx + Math.cos(a) * R * 0.58, ty + Math.sin(a) * R * 0.58, R * 0.52, R * 0.2, a, 0, TAU); else q.arc(cx + Math.cos(a) * R * 0.5, ty + Math.sin(a) * R * 0.5, R * 0.48, 0, TAU);
              q.fill(); q.strokeStyle = 'rgba(0,0,0,0.10)'; q.lineWidth = 0.8; q.stroke(); }
            q.fillStyle = 'rgba(255,255,255,0.3)'; q.beginPath(); q.arc(cx - R * 0.15, ty - R * 0.2, R * 0.55, 0, TAU); q.fill();
            q.fillStyle = k.mid; q.beginPath(); q.arc(cx, ty, R * 0.3, 0, TAU); q.fill();
            q.fillStyle = 'rgba(255,255,255,0.45)'; q.beginPath(); q.arc(cx - R * 0.08, ty - R * 0.1, R * 0.1, 0, TAU); q.fill();
          }
          return c; });
        L.FW = FW; L.FH = FH;
        L.flowers = []; for (let i = 0; i < 30; i++) { const e = hash(i * 4.4 + 3) < 0.7 ? 1 : 0, xr = hash(i * 6.1 + 8);
          L.flowers.push({ x: (e ? (xr < 0.5 ? xr * 0.5 : 1 - (1 - xr) * 0.5) : xr) * w, dy: hash(i * 1.3 + 5), k: Math.floor(hash(i * 8.7 + 1) * pk.length), s: 0.75 + hash(i * 2.2 + 9) * 0.8, ph: hash(i * 9.1) * TAU }); }
        L.flowers.sort((a, b) => a.dy - b.dy);
        L.blades = []; for (let i = 0; i < 170; i++) L.blades.push({ x: hash(i * 1.9 + 3) * w, dy: hash(i * 3.7 + 1), hgt: 20 + hash(i * 5.9 + 2) * 46, ph: hash(i * 7.7) * TAU, c: i % 3 }); }
      // ---- cloud sprites: sun-warmed tops, lavender-blue undersides (made once, drawn at 2x so they stay soft but crisp) ----
      if (!this.clouds) {
        this.clouds = [];
        for (let v = 0; v < 6; v++) {
          const cw = 920, ch = 400, c = mk(cw, ch), q = c.getContext('2d');
          const n = 11 + (v % 3) * 2;
          for (let i = 0; i < n; i++) {
            const u = i / (n - 1), x = 140 + u * (cw - 280), r = 70 + Math.sin(u * Math.PI) * 76 + hash(v * 31 + i) * 34, y = ch * 0.62 - Math.sin(u * Math.PI) * 56 - hash(v * 17 + i) * 36;
            const gr = q.createRadialGradient(x - r * 0.28, y - r * 0.36, r * 0.05, x, y, r);
            gr.addColorStop(0, 'rgba(255,252,240,1)'); gr.addColorStop(0.45, 'rgba(250,251,255,0.97)'); gr.addColorStop(0.8, 'rgba(234,240,254,0.86)'); gr.addColorStop(1, 'rgba(222,230,250,0)');
            q.fillStyle = gr; q.beginPath(); q.arc(x, y, r, 0, TAU); q.fill();
          }
          q.globalCompositeOperation = 'source-atop';
          const sh = q.createLinearGradient(0, ch * 0.42, 0, ch * 0.9); sh.addColorStop(0, 'rgba(150,150,214,0)'); sh.addColorStop(1, 'rgba(142,150,216,0.55)');
          q.fillStyle = sh; q.fillRect(0, 0, cw, ch);
          const wm = q.createLinearGradient(0, ch * 0.08, 0, ch * 0.5); wm.addColorStop(0, 'rgba(255,226,160,0.42)'); wm.addColorStop(1, 'rgba(255,226,160,0)');
          q.fillStyle = wm; q.fillRect(0, 0, cw, ch);
          this.clouds.push(c);
        }
      }
    },

    /* ---------- the sky scene ---------- */
    drawClouds(g, w, h, t, list, camD, k, alpha, part) {
      const base = g.globalAlpha;
      for (const c of list) {
        const sc = c.s * Math.max(0.55, w / 1100);
        const cw = 460 * sc, ch = 200 * sc;
        let x = ((c.x + t * c.v) % 1.5 + 1.5) % 1.5 * (w + cw) - cw;
        if (part > 0) { const side = x + cw / 2 - w / 2; x += Math.sign(side || 1) * part * (w * 0.5 + Math.abs(side) * 0.9) * (0.7 + c.a * 0.5); }   // the cloud bank parts like curtains
        const y = (c.y - camD * k) * h - ch * 0.6;
        if (y > h || y + ch < 0 || x > w || x + cw < 0) continue;
        g.globalAlpha = base * alpha * c.a; g.drawImage(this.clouds[c.i], x, y, cw, ch);
      }
      g.globalAlpha = base;
    },
    cloudSet(seed, n, y0, y1, s0, s1) {
      const l = []; for (let i = 0; i < n; i++) l.push({ i: Math.floor(hash(seed + i) * 6), x: hash(seed + i * 2.1), y: lerp(y0, y1, hash(seed + i * 3.7)), s: lerp(s0, s1, hash(seed + i * 5.3)), v: 0.004 + hash(seed + i * 7.7) * 0.01, a: 0.75 + hash(seed + i * 9.1) * 0.25 });
      return l;
    },
    drawSky(g, w, h, t, D, alpha, part) {
      if (!this.sets) this.sets = {
        far: this.cloudSet(1, 7, 0.1, 0.42, 0.35, 0.7), mid: this.cloudSet(40, 5, 0.34, 0.6, 0.5, 0.9),
        deckA: this.cloudSet(100, 22, 1.7, 3.8, 1.3, 2.1), deckB: this.cloudSet(200, 24, 2.0, 4.6, 1.5, 2.4), deckC: this.cloudSet(300, 20, 2.3, 5.6, 1.9, 2.9),
      };
      const S = this.sets, L = this.layers, fog = sm(1.6, 2.7, D), HL = L.HL;
      part = part || 0;
      g.save(); g.globalAlpha = alpha;
      g.drawImage(L.sky, 0, 0, w, h);
      // sun + shimmering god-rays
      { const oy = -D * h * 0.15, sh = 0.78 + 0.22 * Math.sin(t * 0.45), rot = Math.sin(t * 0.12) * 0.035;
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * sh * 0.68 * (1 - fog * 0.6);
        g.translate(L.sunX, L.sunY + oy); g.rotate(rot); g.translate(-L.sunX, -L.sunY); g.drawImage(L.sun, 0, 0, w, h); g.restore(); }
      if (fog > 0) { g.fillStyle = 'rgba(204,226,246,' + fog * 0.78 + ')'; g.fillRect(0, 0, w, h); }
      this.drawClouds(g, w, h, t, S.far, D, 0.25, 0.9, 0);
      const layer = (c, bot, k) => { const y = -D * k * h; g.drawImage(c, 0, y, w, HL); if (y + HL < h) { g.fillStyle = bot; g.fillRect(0, y + HL - 1, w, h - (y + HL) + 2); } };
      layer(L.far, L.farBot, 0.5);
      this.drawClouds(g, w, h, t, S.mid, D, 0.5, 0.85, 0);
      layer(L.mid, L.midBot, 0.66);
      layer(L.near, L.nearBot, 0.8);
      // meadow with its bees, swaying flowers and grass
      const my = h * 0.74 - D * 1.15 * h;
      if (my < h) {
        g.drawImage(L.meadow, 0, my, w, L.meadowH);
        if (my + L.meadowH < h) { g.fillStyle = '#2f7a33'; g.fillRect(0, my + L.meadowH - 1, w, h - (my + L.meadowH) + 2); }
        this.drawRoamBees(g, w, h, t, my);
        this.drawFore(g, w, h, t, my + L.meadowH);
      }
      this.drawMotes(g, w, h, t, 1 - fog);
      this.drawClouds(g, w, h, t, S.deckA, D, 0.9, 0.95, part * 0.7);
      this.drawClouds(g, w, h, t, S.deckB, D, 1.15, 1, part * 0.9);
      this.drawClouds(g, w, h, t, S.deckC, D, 1.45, 1, part);
      const ov = sm(2.2, 3.0, D) * 0.72 * (1 - part * 0.6);            // thick white-out while we pass through the cloud deck (thins as the clouds part)
      if (ov > 0) { g.fillStyle = 'rgba(238,246,255,' + ov + ')'; g.fillRect(0, 0, w, h); }
      g.restore();
    },
    /** foreground wildflowers + grass blades, swaying with a travelling wind wave (by = bottom of the meadow on screen) */
    drawFore(g, w, h, t, by) {
      const L = this.layers, S = L.S, wind = 0.55 + 0.45 * Math.sin(t * 0.37);
      const band = h * 0.085;
      for (const f of L.flowers) {
        const x = f.x, y = by - 4 - f.dy * band, sw = (Math.sin(t * 1.25 + x * 0.011 + f.ph) * 0.05 + Math.sin(t * 0.5 + x * 0.004) * 0.05) * (0.5 + wind);
        const sw_ = L.FW * f.s * S * 0.8, sh_ = L.FH * f.s * S * 0.8;
        g.save(); g.translate(x, y); g.rotate(sw); g.drawImage(L.fsp[f.k], -sw_ / 2, -sh_, sw_, sh_); g.restore();
      }
      const cols = ['#2f8a34', '#3fa13c', '#58b848'];
      for (let c = 0; c < 3; c++) {
        g.strokeStyle = cols[c]; g.lineWidth = 2.6 * Math.max(0.8, S); g.lineCap = 'round'; g.beginPath();
        for (const b of L.blades) { if (b.c !== c) continue;
          const bx = b.x, bb = by + 2 - b.dy * band * 0.9, hh = b.hgt * S, s = (Math.sin(t * 1.7 + b.x * 0.013 + b.ph) * 0.45 + wind * 0.5) * hh * 0.28;
          g.moveTo(bx, bb); g.quadraticCurveTo(bx + s * 0.35, bb - hh * 0.6, bx + s, bb - hh); }
        g.stroke();
      }
    },
    /** drifting golden pollen motes */
    drawMotes(g, w, h, t, vis) {
      if (vis <= 0.02) return;
      const gl = this.glow || (this.glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const q = c.getContext('2d'), r = q.createRadialGradient(16, 16, 0, 16, 16, 16);
        r.addColorStop(0, 'rgba(255,246,190,1)'); r.addColorStop(0.35, 'rgba(255,214,110,0.55)'); r.addColorStop(1, 'rgba(255,200,80,0)'); q.fillStyle = r; q.fillRect(0, 0, 32, 32); return c; })());
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 46; i++) {
        const sp = 5 + hash(i * 3.1) * 11, x = (((hash(i * 7.3) * w + t * sp + Math.sin(t * 0.4 + i) * 22) % (w + 40)) + w + 40) % (w + 40) - 20;
        const y = h * (0.12 + 0.8 * ((hash(i * 5.7) + Math.sin(t * 0.07 * (1 + hash(i)) + i) * 0.04 + 1) % 1)) + Math.cos(t * 0.6 + i * 1.7) * 14;
        const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.2 + hash(i * 2.1)) + i * 2.3), 2), s = 5 + hash(i * 9.7) * 9;
        g.globalAlpha = vis * tw * 0.8; g.drawImage(gl, x - s, y - s, s * 2, s * 2);
      }
      g.restore();
    },
    drawRoamBees(g, w, h, t, my) {
      const sz = clamp(Math.min(w, h) * 0.055, 28, 52);
      for (let i = 0; i < 5; i++) {
        const cx = w * (0.12 + 0.19 * i) + Math.sin(t * 0.3 + i) * 30, cy = my + h * 0.04 - (i % 2) * h * 0.1;
        const a = t * (0.7 + i * 0.13) + i * 2.1, x = cx + Math.cos(a) * w * 0.07 * (1 + (i % 3) * 0.4), y = cy + Math.sin(a * 1.6) * h * 0.06 - h * 0.05;
        const vx = -Math.sin(a), vy = Math.cos(a * 1.6) * 0.6;
        g.save(); g.fillStyle = 'rgba(30,70,30,0.16)'; g.beginPath(); g.ellipse(x, my + h * 0.2 + (i % 3) * h * 0.02, sz * 0.32, sz * 0.09, 0, 0, TAU); g.fill(); g.restore();   // soft shadow on the grass
        this.bee(g, x, y, sz * (0.75 + (i % 3) * 0.12), vx, vy, t + i, 0);
      }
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
      const b3 = B(3.0), u = sm5(3.0, 4.0, tp), hv = { x: S.x, y: S.y - Math.min(h * 0.1, 70) };
      return { x: lerp(b3.x, hv.x, u), y: lerp(b3.y, hv.y, u) + Math.sin(u * Math.PI) * -h * 0.04 + Math.sin((tp - 3.0) * 8) * (1 - u) * h * 0.012 };
    },

    /* ---------- called every frame by the game loop ---------- */
    frame(t, dt, app) {
      const home = document.querySelector('.sky-home');
      const diving = app.state === 'diving';
      const inGameBee = (app.state === 'playing' || app.state === 'results') && app.game;
      if (!home && !diving && !inGameBee) {
        this.idleSince = null; app.warmGame = null;
        if (this.visible) { this.sky.style.display = this.fx.style.display = 'none'; this.visible = false; }
        return;
      }
      const w = app.vw, h = app.vh; this.ensure(w, h);
      const sg = this.sctx, fg = this.fctx, dpr = this.dpr;
      const needSky = !!(home || diving);
      if (!this.visible) { this.visible = true; }
      this.sky.style.display = needSky ? 'block' : 'none';
      this.fx.style.display = 'block';
      sg.setTransform(dpr, 0, 0, dpr, 0, 0); fg.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (needSky) sg.clearRect(0, 0, w, h);
      fg.clearRect(0, 0, w, h);
      const sz = clamp(Math.min(w, h) * 0.07, 34, 64);

      // ---- live in-game companion scout bee (arrival zip, escape beacon cheer, victory orbit) ----
      if (!home && !diving && inGameBee) {
        this.drawCompanion(fg, w, h, t, dt, app, sz);
        return;
      }

      // ---- continuous scout-bee level-to-level carry transition ----
      if (diving && this.carry) {
        this.frameCarry(sg, fg, w, h, t, dt, app, sz);
        return;
      }

      const dive = this.dive;
      if (!diving || !dive) {
        // ---- home idle ----
        this.drawSky(sg, w, h, t, 0, 1, 0);
        this.warmUp(app, t);
        const p = this.perch(home, sz);
        if (p) this.bee(sg, p.x, p.y, sz, -1, Math.sin(t * 3) * 0.2, t, 0.35 + 0.15 * Math.sin(t * 2), 0);
        return;
      }
      if (dive.t0 === null) { dive.t0 = t; }
      const tp = t - dive.t0 + (dive.skipTo || 0);
      if (dive.skip || tp >= T_END) { this.finish(app); return; }
      const D = depthAt(tp), reveal = sm5(2.45, 3.55, tp), part = sm5(2.15, 3.5, tp);
      // ---- the real 3D Three.js level under the parting clouds ----
      const game = dive.game;
      if (window.ToshiThree && ToshiThree.setDiveReveal) ToshiThree.setDiveReveal(reveal);
      game.anim += dt;
      game.draw(app.ctx, w, h, dt);
      if (window.ToshiThree && ToshiThree.projectToshi) {
        const pt = ToshiThree.projectToshi(w, h);
        if (pt) { dive.land.x = pt.x; dive.land.y = pt.y; }
      }
      // Show per-level heist banner cleanly during the cloud dive
      const card = document.getElementById('level-intro-card');
      if (card) {
        const showCard = tp >= 0.75 && tp <= 3.75;
        card.classList.toggle('show', showCard);
      }
      // ---- the sky above it ----
      this.drawSky(sg, w, h, t, D, 1 - reveal, part);
      // menu: press, then fade
      const scr = TCB.UI.screen;
      if (scr) { scr.style.opacity = String(1 - sm(0.1, 0.7, tp)); scr.style.pointerEvents = "none"; }
      const pl = home && home.querySelector('.plank.play'); if (pl) pl.classList.toggle('pressed', tp < 0.22);
      // ---- scout bee + trail + sparks on the fx layer ----
      const bp = this.beePath(tp), bp2 = this.beePath(tp + 0.02), vx = bp2.x - bp.x, vy = bp2.y - bp.y;
      const bsz = sz * lerp(1, 1.35, sm(0.5, 1.2, tp)) * lerp(1, 0.85, sm(3.0, 4.0, tp));
      this.drawStreaks(fg, tp);
      this.drawTrail(fg, tp, D);
      this.drawSparks(fg, tp, bp, D);
      const diveAng = tp > 0.6 && tp < 3.0 ? (-Math.PI / 2 + Math.cos((tp - 0.6) * 2.5) * 0.55) : null;
      let ang = null, flip = vx;
      if (diveAng !== null) { ang = diveAng; }
      else if (tp >= 3.0) { const u = sm5(3.0, 4.0, tp); ang = lerp(-Math.PI / 2 + Math.cos(2.4 * 2.5) * 0.55, 0, u); }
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
    toStageRect(el) {
      const r = el.getBoundingClientRect();
      if (!document.body.classList.contains('portrait-rotated')) return r;
      const vw = window.innerWidth;
      return { left: r.top, top: vw - r.right, right: r.bottom, bottom: vw - r.left, width: r.height, height: r.width };
    },
    perch(home, sz) {
      const p = home && home.querySelector('.plank.sound'); if (!p) return null;
      const r = this.toStageRect(p); return { x: r.right - r.width * 0.1, y: r.top - sz * 0.12 };
    },
    /** soft speed-streaks rushing past while the bee dives (strength follows the dive speed) */
    drawStreaks(g, tp) {
      const sp = (depthAt(tp + 0.04) - depthAt(tp - 0.04)) / 0.08, k = clamp(sp / 1.6);
      if (k < 0.03) return;
      const w = this.W, h = this.H; g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (let i = 0; i < 30; i++) {
        const x = hash(i * 2.7 + 1) * w, len = h * (0.05 + hash(i * 4.3) * 0.12) * (0.4 + k), span = h * 1.5;
        const y = ((hash(i * 6.1 + 2) * span - tp * h * (1.4 + hash(i * 8.9) * 1.6) * k) % span + span) % span - h * 0.25;
        const gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, 'rgba(255,244,214,0)'); gr.addColorStop(1, 'rgba(255,244,214,' + (0.1 + hash(i * 1.1) * 0.16) * k + ')');
        g.strokeStyle = gr; g.lineWidth = 1 + hash(i * 3.3) * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len); g.stroke();
      }
      g.restore();
    },
    drawTrail(g, tp, D) {
      if (tp < 0.5) return; g.save(); g.globalCompositeOperation = 'lighter';
      const h = this.H, A = TCB.Art;
      for (let i = 0; i < 70; i++) {
        const a = i * 0.022, ts = tp - a; if (ts < 0.45) break;
        const p = this.beePath(ts), up = (D - depthAt(ts)) * h * 0.9, u = 1 - a / 1.5; if (u <= 0) continue;
        const x = p.x + (hash(i * 1.3 + Math.floor(tp * 30)) - 0.5) * 16, y = p.y - up + a * 18 + (hash(i * 2.9) - 0.5) * 10, s = 3 + 3 * u;
        if (A && A.soft) A.soft(g, 'glow', x, y, s * 1.6, s * 1.6, Math.pow(u, 1.5) * 0.85); else { g.fillStyle = 'rgba(255,214,110,' + Math.pow(u, 1.5) * 0.85 + ')'; g.fillRect(x - 1.5, y - 1.5, s, s); }
        if (i % 5 === 0) {                                          // twinkling four-point stars
          const tw = 0.5 + 0.5 * Math.sin(tp * 14 + i * 2.1), r = (5 + 7 * u) * tw;
          g.fillStyle = 'rgba(255,248,220,' + u * 0.8 * tw + ')';
          g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.16, y - r * 0.16); g.lineTo(x + r, y); g.lineTo(x + r * 0.16, y + r * 0.16); g.lineTo(x, y + r); g.lineTo(x - r * 0.16, y + r * 0.16); g.lineTo(x - r, y); g.lineTo(x - r * 0.16, y - r * 0.16); g.closePath(); g.fill();
        }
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

    /** While the home idles, build Level 1 and paint it once (hidden under the opaque sky) so the dive never hitches. */
    warmUp(app, t) {
      if (this.idleSince == null) this.idleSince = t;
      if (app.warmGame && app.warmGame.warmed) return;
      if (t - this.idleSince < 0.8) return;
      if (!app.warmGame) { app.warmGame = app.makeIntroGame(); return; }       // one frame: build the level
      const g = app.warmGame; g.topPad = app.hudH || TCB.CONFIG.HUD_HEIGHT;     // next frame: paint it (caches the pre-scaled picture)
      g.draw(app.ctx, app.vw, app.vh, 0); g.warmed = true;
    },

    /* ---------- Play pressed or next level: set up the scout-bee cloud dive ---------- */
    start(app, game, opts) {
      opts = opts || {};
      const home = document.querySelector('.sky-home'), w = app.vw, h = app.vh;
      const fromSky = opts.fromSky !== undefined ? !!opts.fromSky : !!home;
      const lvlIdx = opts.levelIndex !== undefined ? opts.levelIndex : (app.levelIndex || 0);
      const L = game.def || (TCB.LEVELS && TCB.LEVELS[lvlIdx]);
      const sz = clamp(Math.min(w, h) * 0.07, 34, 64);
      game.draw(app.ctx, w, h, 0);
      let land = { x: w * 0.5, y: h * 0.52 };
      if (window.ToshiThree && ToshiThree.projectToshi) {
        const pt = ToshiThree.projectToshi(w, h);
        if (pt) land = pt;
      }
      const perch = (fromSky && this.perch(home, sz)) || { x: w * 0.5, y: h * 0.24 };
      const parts = []; let n = 0;
      if (fromSky && home && home.querySelector('.plank.play')) {
        const pc = this.toStageRect(home.querySelector('.plank.play')), pcx = pc.left + pc.width / 2, pcy = pc.top + pc.height / 2;
        home.querySelectorAll('[data-spark]').forEach(el => {
          const r = this.toStageRect(el), cnt = clamp(Math.round(r.width * r.height / 45), 40, 320);
          for (let i = 0; i < cnt; i++, n++) {
            const x = r.left + hash(n * 1.7 + 1) * r.width, y = r.top + hash(n * 2.9 + 2) * r.height;
            parts.push({ x, y, td: 0.14 + Math.hypot(x - pcx, y - pcy) / 2400 + hash(n * 0.7) * 0.06, h1: hash(n * 3.1 + 1), h2: hash(n * 5.7 + 2), h3: hash(n * 7.3 + 3), h4: hash(n * 11.9 + 4),
              att: hash(n * 13.3) < 0.45, life: 0.9 + hash(n * 17.1) * 1.2 });
          }
        });
      } else {
        // Golden sky-dive spark burst around the scout bee for Levels 2–5 / direct Vault dives
        for (let i = 0; i < 90; i++, n++) {
          const x = w * (0.28 + hash(n * 1.7 + 1) * 0.44), y = h * (0.14 + hash(n * 2.9 + 2) * 0.30);
          parts.push({ x, y, td: 0.62 + hash(n * 0.7) * 0.25, h1: hash(n * 3.1 + 1), h2: hash(n * 5.7 + 2), h3: hash(n * 7.3 + 3), h4: hash(n * 11.9 + 4),
            att: hash(n * 13.3) < 0.55, life: 0.8 + hash(n * 17.1) * 1.1 });
        }
      }
      // Populate per-level heist banner
      const badge = document.getElementById('lic-kicker');
      const title = document.getElementById('lic-title');
      const sub = document.getElementById('lic-sub');
      if (badge) badge.textContent = 'VAULT 1-' + (lvlIdx + 1) + ' · SCOUT BEE DROP-IN';
      if (title) title.textContent = L ? L.name : 'Vault Heist';
      if (sub) sub.textContent = 'Crack the green vault · Escape back to START';
      if (TCB.UI.screen) TCB.UI.screen.classList.add('diving');
      this.dive = { game, levelIndex: lvlIdx, t0: null, skipTo: fromSky ? 0 : 0.62, perch, land, parts, skip: false };
    },
    finish(app) {
      const scr = TCB.UI.screen; if (scr) { scr.style.opacity = ''; scr.style.pointerEvents = ''; scr.classList.remove('diving'); }
      const card = document.getElementById('level-intro-card');
      if (card) card.classList.remove('show');
      if (window.ToshiThree && ToshiThree.setDiveReveal) ToshiThree.setDiveReveal(1);
      const landPos = this.dive ? { x: this.dive.land.x, y: this.dive.land.y - 36 } : null;
      this.dive = null;
      this.fctx.clearRect(0, 0, this.W, this.H);
      app.finishDive();
      this.enterArrival(landPos);
    },

    /* ---------- Live in-game companion scout bee ---------- */
    enterArrival(startPos) {
      this.comp = { mode: 'arrival', t: 0, startPos: startPos || null, trail: [] };
    },
    drawCompanion(fg, w, h, t, dt, app, sz) {
      const g = app.game;
      if (!g) return;
      const bsz = sz * 0.78;
      const toshiPt = (window.ToshiThree && ToshiThree.projectToshi) ? ToshiThree.projectToshi(w, h) : { x: w * 0.5, y: h * 0.52 };
      const vaultPt = (window.ToshiThree && ToshiThree.projectTile && g.exit) ? ToshiThree.projectTile(g.exit.x, g.exit.y, w, h) : { x: w * 0.85, y: h * 0.2 };
      const startPt = (window.ToshiThree && ToshiThree.projectTile && g.start) ? ToshiThree.projectTile(g.start.x, g.start.y, w, h) : toshiPt;

      const isVictory = app.state === 'results' || g.state === 'won';
      const isEscape = !isVictory && !!g.vaultLooted;

      if (!this.comp) this.comp = { mode: 'idle', t: 0, trail: [] };
      if (isVictory && this.comp.mode !== 'victory') {
        this.comp = { mode: 'victory', t: 0, trail: [] };
      } else if (isEscape && this.comp.mode !== 'escape') {
        this.comp = { mode: 'escape', t: 0, trail: [] };
      }

      const c = this.comp;
      c.t += Math.min(dt, 0.05);
      let x = null, y = null, vx = 1, vy = 0, alpha = 1, glow = 0.55;

      if (c.mode === 'arrival') {
        if (c.t < 0.95) {
          // Cheerful flutter around 3D Toshi right after the clouds part
          const a = c.t * 5.2;
          const r = 34 + Math.sin(c.t * 4) * 6;
          x = toshiPt.x + Math.cos(a) * r;
          y = toshiPt.y - 38 + Math.sin(a * 1.4) * 14;
          vx = -Math.sin(a); vy = Math.cos(a * 1.4) * 0.4;
        } else if (c.t < 2.25) {
          // Zip off toward the Green Vault direction as a charming visual cue!
          const u = sm5(0.95, 2.25, c.t);
          const dx = vaultPt.x - toshiPt.x, dy = vaultPt.y - toshiPt.y;
          const dist = Math.hypot(dx, dy) || 1;
          const tx = toshiPt.x + (dx / dist) * Math.min(dist, Math.max(w, h) * 0.62);
          const ty = toshiPt.y + (dy / dist) * Math.min(dist, Math.max(w, h) * 0.62) - Math.sin(u * Math.PI) * 55;
          const sx = toshiPt.x + Math.cos(0.95 * 5.2) * 34;
          const sy = toshiPt.y - 38 + Math.sin(0.95 * 5.2 * 1.4) * 14;
          x = lerp(sx, tx, u);
          y = lerp(sy, ty, u);
          vx = tx - sx; vy = ty - sy;
          alpha = 1 - sm(1.85, 2.25, c.t);
        } else {
          c.mode = 'idle';
          return;
        }
      } else if (c.mode === 'escape') {
        // Hover & cheer above the glowing START / Escape beacon once the vault is cracked
        const introFade = sm(0, 0.5, c.t);
        const a = t * 2.6;
        x = startPt.x + Math.cos(a) * 38;
        y = startPt.y - 44 + Math.sin(a * 1.7) * 12 - (1 - introFade) * 90;
        vx = -Math.sin(a); vy = Math.cos(a * 1.7) * 0.35;
        alpha = introFade;
        glow = 0.65;
      } else if (c.mode === 'victory') {
        // Swoop in and orbit 3D Toshi happily on victory!
        const swoop = sm5(0, 0.55, c.t);
        const a = c.t * 3.8;
        const ox = toshiPt.x + Math.cos(a) * 52;
        const oy = toshiPt.y - 42 + Math.sin(a) * 20;
        x = lerp(w * 0.88, ox, swoop);
        y = lerp(h * 0.14, oy, swoop);
        vx = -Math.sin(a); vy = Math.cos(a) * 0.4;
        glow = 0.78;
      } else {
        return;
      }

      this.lastBeePos = { x, y, vx, vy };
      c.trail.push({ x, y, t });
      while (c.trail.length > 26) c.trail.shift();

      // Golden stardust trail behind the live companion bee
      fg.save();
      fg.globalCompositeOperation = 'lighter';
      for (let i = 0; i < c.trail.length; i++) {
        const pt = c.trail[i], u = (i + 1) / c.trail.length;
        const r = (1.5 + 3.0 * u) * alpha;
        fg.fillStyle = 'rgba(255,222,120,' + (u * u * 0.65 * alpha) + ')';
        fg.beginPath(); fg.arc(pt.x, pt.y, r, 0, TAU); fg.fill();
      }
      fg.restore();

      fg.save();
      fg.globalAlpha = alpha;
      this.bee(fg, x, y, bsz, vx || 1, vy, t, glow, null);
      fg.restore();
    },

    /* ---------- Continuous Scout-Bee Level-to-Level Carry Transition (Zero Dark Curtain!) ---------- */
    startCarry(app, nextIdx) {
      const w = app.vw, h = app.vh;
      const oldGame = app.game;
      const L = TCB.LEVELS[nextIdx];
      if (!L) return;
      const toshiPt = (window.ToshiThree && ToshiThree.projectToshi) ? ToshiThree.projectToshi(w, h) : { x: w * 0.5, y: h * 0.52 };
      const startPos = this.lastBeePos ? { x: this.lastBeePos.x, y: this.lastBeePos.y } : { x: toshiPt.x + 42, y: toshiPt.y - 40 };

      // Populate per-level banner cleanly with the REAL level number (1-1 .. 1-5)
      const kicker = document.getElementById('lic-kicker');
      const title = document.getElementById('lic-title');
      const sub = document.getElementById('lic-sub');
      if (kicker) kicker.textContent = 'VAULT 1-' + (nextIdx + 1) + ' · SCOUT BEE DROP-IN';
      if (title) title.textContent = L.name;
      if (sub) sub.textContent = 'Crack the green vault · Escape back to START';

      if (TCB.UI.screen) TCB.UI.screen.classList.add('diving');
      app.introLevelIndex = nextIdx;
      app.setState('diving');
      this.dive = null;
      this.carry = {
        t0: null,
        oldGame,
        nextIdx,
        nextGame: null,
        swapped: false,
        startPos,
        toshiPt,
        land: { x: w * 0.5, y: h * 0.52 },
        trail: [],
        skip: false,
      };
    },

    frameCarry(sg, fg, w, h, t, dt, app, sz) {
      const c = this.carry;
      if (c.t0 === null) c.t0 = t;
      const tp = t - c.t0;
      const T_CARRY = 2.55;
      if (c.skip || tp >= T_CARRY) { this.finishCarry(app); return; }

      // Fade out results screen cleanly in the first 0.25s
      const scr = TCB.UI.screen;
      if (scr) { scr.style.opacity = String(1 - sm(0, 0.25, tp)); scr.style.pointerEvents = 'none'; }

      // Phase B swap: once clouds 100% blanket the screen (tp >= 0.85s), silently build & render the next 3D level underneath!
      if (!c.swapped && tp >= 0.85) {
        c.swapped = true;
        const noop = () => {};
        const L = TCB.LEVELS[c.nextIdx];
        c.nextGame = new TCB.Game(L, app.save, { onHint: noop, onSmoke: noop, onCaught: noop, onWin: noop }, app.mode);
        c.nextGame.topPad = app.hudH || 54;
        app.introGame = c.nextGame;
        if (scr) TCB.UI.hide();
      }

      // Cloud curtain & reveal envelope:
      // Phase A (0.00 -> 0.85): clouds sweep IN from edges (part 1 -> 0, alpha 0 -> 1)
      // Phase B (0.85 -> 1.50): full sunlit cloud glide (part 0, alpha 1)
      // Phase C (1.50 -> 2.55): clouds part OUT over the new 3D vault (part 0 -> 1, reveal 0 -> 1)
      let skyAlpha = 0, part = 1, D = 2.55, reveal = 1;
      if (tp < 0.85) {
        const uIn = sm5(0.15, 0.82, tp);
        skyAlpha = uIn;
        part = 1 - uIn;
        D = lerp(3.15, 2.55, uIn);
        reveal = 1 - uIn;
      } else if (tp < 1.50) {
        skyAlpha = 1;
        part = 0;
        D = 2.55 - Math.sin(((tp - 0.85) / 0.65) * Math.PI) * 0.22;
        reveal = 0;
      } else {
        const uOut = sm5(1.50, 2.38, tp);
        skyAlpha = 1 - uOut;
        part = uOut;
        D = lerp(2.55, 3.35, uOut);
        reveal = uOut;
      }

      // Render active 3D level underneath the clouds (old vault during Phase A, new vault during Phase B/C)
      const activeGame = c.swapped ? c.nextGame : c.oldGame;
      if (activeGame) {
        if (window.ToshiThree && ToshiThree.setDiveReveal) ToshiThree.setDiveReveal(c.swapped ? reveal : 1);
        activeGame.anim = (activeGame.anim || 0) + dt;
        activeGame.draw(app.ctx, w, h, dt);
        if (c.swapped && window.ToshiThree && ToshiThree.projectToshi) {
          const pt = ToshiThree.projectToshi(w, h);
          if (pt) { c.land.x = pt.x; c.land.y = pt.y; }
        }
      }

      // Draw painted sunlit sky & parting/sweeping cloud bank on #sky
      if (skyAlpha > 0.005) {
        this.drawSky(sg, w, h, t, D, skyAlpha, part);
      }

      // Show per-level banner during cloud glide & early reveal
      const card = document.getElementById('level-intro-card');
      if (card) card.classList.toggle('show', tp >= 0.78 && tp <= 2.28);

      // Compute continuous Scout Bee flight path across all 3 phases!
      let bx, by, vx, vy, bsz = sz;
      if (tp < 0.85) {
        // Phase A: celebratory loop around old Toshi then smooth climb into upper sky
        const u = sm5(0, 0.85, tp);
        const loopAng = tp * 6.5;
        const loopR = (1 - u) * 44;
        const tx = lerp(c.startPos.x, w * 0.24, u) + Math.cos(loopAng) * loopR;
        const ty = lerp(c.startPos.y, h * 0.28, u) - Math.sin(u * Math.PI) * h * 0.14 + Math.sin(loopAng) * loopR * 0.45;
        bx = tx; by = ty;
        vx = (w * 0.24 - c.startPos.x) * 0.4 - Math.sin(loopAng) * loopR * 0.2;
        vy = -120;
        bsz = sz * lerp(0.82, 1.18, u);
      } else if (tp < 1.50) {
        // Phase B: joyful sunlit glide left-to-right across the clouds
        const u = sm5(0.85, 1.50, tp);
        bx = lerp(w * 0.24, w * 0.72, u);
        by = h * 0.30 + Math.sin(u * Math.PI * 1.6) * h * 0.07;
        vx = 1; vy = Math.cos(u * Math.PI * 1.6) * 0.25;
        bsz = sz * 1.22;
      } else {
        // Phase C: bank downward and dive straight onto new 3D Toshi!
        const u = sm5(1.50, 2.48, tp);
        const hx = c.land.x, hy = c.land.y - Math.min(h * 0.09, 56);
        bx = lerp(w * 0.72, hx, u) + Math.sin(u * Math.PI) * w * 0.06;
        by = lerp(h * 0.30, hy, u) - Math.sin(u * Math.PI) * h * 0.05;
        vx = hx - w * 0.72; vy = hy - h * 0.30;
        bsz = sz * lerp(1.22, 0.85, u);
      }

      c.trail.push({ x: bx, y: by });
      while (c.trail.length > 48) c.trail.shift();

      // Draw golden sparkle trail + twinkling four-point stars
      fg.save();
      fg.globalCompositeOperation = 'lighter';
      for (let i = 0; i < c.trail.length; i++) {
        const pt = c.trail[i], u = (i + 1) / c.trail.length;
        const s = 2.5 + 4.5 * u;
        fg.fillStyle = 'rgba(255,216,115,' + (u * u * 0.85) + ')';
        fg.beginPath(); fg.arc(pt.x, pt.y, s, 0, TAU); fg.fill();
        if (i % 6 === 0) {
          const r = (4 + 7 * u) * (0.6 + 0.4 * Math.sin(t * 14 + i));
          fg.fillStyle = 'rgba(255,248,220,' + (u * 0.75) + ')';
          fg.beginPath();
          fg.moveTo(pt.x, pt.y - r); fg.lineTo(pt.x + r * 0.18, pt.y - r * 0.18);
          fg.lineTo(pt.x + r, pt.y); fg.lineTo(pt.x + r * 0.18, pt.y + r * 0.18);
          fg.lineTo(pt.x, pt.y + r); fg.lineTo(pt.x - r * 0.18, pt.y + r * 0.18);
          fg.lineTo(pt.x - r, pt.y); fg.lineTo(pt.x - r * 0.18, pt.y - r * 0.18);
          fg.closePath(); fg.fill();
        }
      }
      fg.restore();

      // Draw the exact same Scout Bee!
      this.bee(fg, bx, by, bsz, vx || 1, vy, t, 0.78, null);
      this.lastBeePos = { x: bx, y: by, vx, vy };

      // Warm golden landing burst right as the bee arrives at the new 3D Toshi
      const rb = sm(2.15, 2.52, tp);
      if (rb > 0) {
        fg.save(); fg.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 18; i++) {
          const a = i / 18 * TAU + hash(i) * 0.4, r = rb * (36 + hash(i * 3) * 48);
          fg.fillStyle = 'rgba(255,214,110,' + (1 - rb) * 0.9 + ')';
          fg.beginPath(); fg.arc(c.land.x + Math.cos(a) * r, c.land.y - 24 + Math.sin(a) * r, 3, 0, TAU); fg.fill();
        }
        fg.restore();
      }
    },

    finishCarry(app) {
      const c = this.carry;
      const scr = TCB.UI.screen; if (scr) { scr.style.opacity = ''; scr.style.pointerEvents = ''; scr.classList.remove('diving'); }
      const card = document.getElementById('level-intro-card');
      if (card) card.classList.remove('show');
      if (window.ToshiThree && ToshiThree.setDiveReveal) ToshiThree.setDiveReveal(1);
      if (c && !c.swapped) {
        const noop = () => {};
        const L = TCB.LEVELS[c.nextIdx];
        c.nextGame = new TCB.Game(L, app.save, { onHint: noop, onSmoke: noop, onCaught: noop, onWin: noop }, app.mode);
        c.nextGame.topPad = app.hudH || 54;
        app.introGame = c.nextGame;
      }
      const landPos = c ? { x: c.land.x, y: c.land.y - 36 } : null;
      this.carry = null;
      this.fctx.clearRect(0, 0, this.W, this.H);
      app.finishDive();
      this.enterArrival(landPos);
    },
  };

  function lerpCol(a, b, t) { return 'rgb(' + Math.round(lerp(a[0], b[0], t)) + ',' + Math.round(lerp(a[1], b[1], t)) + ',' + Math.round(lerp(a[2], b[2], t)) + ')'; }
  Intro.load();
})();
