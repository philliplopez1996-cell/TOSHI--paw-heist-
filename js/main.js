/* =========================================================================
   MAIN — boot, game loop and screen state machine.
   States: title | hideout | levels | briefing | playing | paused | busted
           | results | gameover
   ========================================================================= */
(function () {
  const C = TCB.CONFIG;

  const App = {
    state: 'title',
    game: null,
    levelIndex: 0,
    last: 0,

    init() {
      this.canvas = document.getElementById('game');
      this.ctx = this.canvas.getContext('2d');
      this.save = TCB.Save.load();
      TCB.AntiCheat.lockRules();                  // game rules + levels can't be changed from the console
      TCB.Sfx.enabled = this.save.settings.sound;
      TCB.Input.init();
      TCB.UI.init(this);

      this.resize();
      window.addEventListener('resize', () => this.resize());
      document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(); });
      TCB.Music.enabled = this.save.settings.music;
      const wake = () => { TCB.Sfx.unlock(); setTimeout(() => TCB.Music.start(), 60); };   // audio may only start after a tap
      window.addEventListener('pointerdown', wake);
      window.addEventListener('touchstart', wake, { passive: true });
      window.addEventListener('keydown', wake);
      document.addEventListener('visibilitychange', () => { if (document.hidden) TCB.Music.stop(); else TCB.Music.start(); });

      // menu backdrop: drifting coins
      this.bgCoins = Array.from({ length: 18 }, () => ({ x: Math.random(), y: Math.random(), s: 6 + Math.random() * 8, v: 0.02 + Math.random() * 0.04, p: Math.random() * 6 }));

      const labels = ['Picking the lock…', 'Dodging the guards…', 'Counting Toshi coins…', 'Cracking the vault…'];
      TCB.Art.load(() => {
        const A = TCB.Art;                         // cut the sprite sheets into row pieces now, behind the loading screen
        if (A.images.toshiSheet) for (let r = 0; r * TCB.TOSHI_SHEET.frame < A.images.toshiSheet.height; r++) A.sheetRow('toshiSheet', r, TCB.TOSHI_SHEET.frame);
        if (A.images.bearSheet) for (let r = 0; r * TCB.BEAR_SHEET.frameH < A.images.bearSheet.height; r++) A.sheetRow('bearSheet', r, TCB.BEAR_SHEET.frameH);
        TCB.UI.title();
        if (TCB.Save.tampered) TCB.UI.flash('<b>Save reset</b><span>Your save data was changed outside the game, so progress was reset.</span>', 'red', 3500);
        requestAnimationFrame(t => { this.loop(t); requestAnimationFrame(() => window.TCB_BOOT && TCB_BOOT.done()); });   // reveal after the first frame is drawn
      }, f => window.TCB_BOOT && TCB_BOOT.set(0.15 + f * 0.85, labels[Math.min(labels.length - 1, Math.floor(f * labels.length))]));
    },

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      this.vw = window.innerWidth; this.vh = window.innerHeight;
      this.canvas.width = Math.round(this.vw * dpr); this.canvas.height = Math.round(this.vh * dpr);
      this.canvas.style.width = this.vw + 'px'; this.canvas.style.height = this.vh + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },

    /* ---------------- main loop ---------------- */
    loop(now) {
      const raw = Math.min(1, (now - (this.last || now)) / 1000);   // real elapsed time (for the on-screen/result timer)
      // a second, independent clock (wall time) for the speed-hack check
      const wallNow = Date.now(), wallDt = Math.min(1, Math.max(0, (wallNow - (this.lastWall || wallNow)) / 1000));
      this.lastWall = wallNow;
      if (this.state === 'playing') this.activeT = (this.activeT || 0) + wallDt;
      const dt = Math.min(0.05, raw);                              // simulation step stays clamped for stability
      this.last = now;
      const t = now / 1000;

      if (TCB.Input.consume('pause')) {
        if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
      }

      if (this.game && ['playing', 'paused', 'busted', 'results'].includes(this.state)) {
        if (this.state === 'playing') {
          this.game.update(dt, TCB.Input, raw);
          if (this.state === 'playing') TCB.UI.hud(this.game, this.save, this.levelIndex);
        }
        if (this.game) {                                       // measuring the HUD forces a page layout: twice a second is plenty
          this.hudMeasureT = (this.hudMeasureT || 0) - dt;
          if (this.hudMeasureT <= 0 || !this.hudH) { this.hudMeasureT = 0.5; this.hudH = TCB.UI.hudEl.offsetHeight || C.HUD_HEIGHT; }
          this.game.topPad = this.hudH;
        }
        if (this.game && this.state === 'playing') {          // music gets tense while guards are onto Toshi
          const g = this.game, danger = g.alarmT > 0 || g.dogs.some(d => d.stun <= 0 && (d.seeing || d.suspicion >= C.DETECT.investigateAt));
          this.dangerHold = danger ? 2.5 : Math.max(0, (this.dangerHold || 0) - dt);
          TCB.Music.setIntensity(this.dangerHold > 0 ? 2 : 1);
        } else TCB.Music.setIntensity(this.state === 'paused' ? 0 : 1);
        if (this.game) this.game.draw(this.ctx, this.vw, this.vh, this.state === 'playing' ? dt : 0);
        else this.drawBackdrop(t, dt);      // game ended this frame (e.g. game over)
      } else {
        if (this.state !== 'diving' && !(TCB.Intro && TCB.Intro.covers())) this.drawBackdrop(t, dt);   // (the sky home / dive paints its own picture)
        TCB.Music.setIntensity(0);                            // menus: mellow version
        this.dangerHold = 0;
      }
      if (TCB.Intro) TCB.Intro.frame(t, dt, this);
      TCB.UI.animate(t);
      TCB.Input.endFrame();
      requestAnimationFrame(n => this.loop(n));
    },

    drawBackdrop(t, dt) {
      const ctx = this.ctx, w = this.vw, h = this.vh;
      const pat = this.stoneFloor(ctx);
      if (pat) {                                   // rendered look: beveled blue stone floor with embossed paws
        ctx.fillStyle = pat; ctx.fillRect(0, 0, w, h);
        const v = ctx.createRadialGradient(w * 0.45, h * 0.35, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
        v.addColorStop(0, 'rgba(0,30,120,0.22)'); v.addColorStop(1, 'rgba(0,8,40,0.55)');
        ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
      } else {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0052FE'); g.addColorStop(1, '#0046DC');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        for (let y = 20, row = 0; y < h + 40; y += 64, row++) for (let x = (row % 2) * 40 + 20; x < w + 40; x += 80) {
          TCB.Art.pawPrint(ctx, x, y, 9, 'rgba(63,125,255,0.55)');
        }
      }
      // sweeping searchlight
      const a = Math.sin(t * 0.6) * 0.6 + Math.PI / 2;
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath(); ctx.moveTo(w / 2, -20);
      ctx.lineTo(w / 2 + Math.cos(a - 0.25) * h * 1.4, -20 + Math.sin(a - 0.25) * h * 1.4);
      ctx.lineTo(w / 2 + Math.cos(a + 0.25) * h * 1.4, -20 + Math.sin(a + 0.25) * h * 1.4);
      ctx.fill();
      for (const c of this.bgCoins) {
        c.y += c.v * dt; if (c.y > 1.05) { c.y = -0.05; c.x = Math.random(); }
        ctx.globalAlpha = 0.95;
        TCB.Art.drawCoin(ctx, c.x * w, c.y * h, c.s, t + c.p);
        ctx.globalAlpha = 1;
      }
    },

    /** Menu backdrop tile (built once): 2x2 checker of the rendered floor stones, embossed paw on two of them. */
    stoneFloor(ctx) {
      const I = TCB.Art.images;
      if (!I.floorA || !I.floorB) return null;
      if (this._floorPat && this._floorPatCtx === ctx) return this._floorPat;
      const S = 56, cv = document.createElement('canvas'); cv.width = cv.height = S * 2;
      const c = cv.getContext('2d');
      c.drawImage(I.floorA, 0, 0, S, S); c.drawImage(I.floorB, S, 0, S, S); c.drawImage(I.floorB, 0, S, S, S); c.drawImage(I.floorA, S, S, S, S);
      for (const [x, y] of [[S * 0.5, S * 0.55], [S * 1.5, S * 1.55]]) {        // embossed: dark below-right, light above-left
        TCB.Art.pawPrint(c, x + 1.2, y + 1.2, 11, 'rgba(0,10,50,0.45)');
        TCB.Art.pawPrint(c, x - 0.8, y - 0.8, 11, 'rgba(170,210,255,0.28)');
        TCB.Art.pawPrint(c, x, y, 11, 'rgba(20,70,190,0.9)');
      }
      this._floorPatCtx = ctx; this._floorPat = ctx.createPattern(cv, 'repeat');
      return this._floorPat;
    },

    /* ---------------- flow ---------------- */
    get mode() { return this.modeOverride || (this.save.settings.mode === 'pro' ? 'pro' : 'rookie'); },
    /** Leaving a daily-challenge run (to menus or the next heist) goes back to the player's own mode. */
    endDaily() { this.dailyRun = null; this.modeOverride = null; },
    /** Rookie and Pro keep separate best ratings (and coin banking). */
    bestKey(id, mode = this.mode) { return mode === 'pro' ? id + '@pro' : id; },

    nextLevelIndex() {
      const s = this.save;
      for (let i = 0; i <= Math.min(s.unlocked, TCB.LEVELS.length - 1); i++) if (!s.best[this.bestKey(TCB.LEVELS[i].id)]) return i;
      return Math.min(s.unlocked, TCB.LEVELS.length - 1);
    },

    setState(s) {
      this.state = s;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // so Space doesn't re-press a menu button
      const inLevel = s === 'playing';
      TCB.Input.setEnabled(inLevel);
      TCB.UI.showHud(['playing', 'paused', 'busted'].includes(s));
      document.body.classList.toggle('in-level', inLevel);
      document.body.classList.toggle('pro', this.mode === 'pro');
    },

    /** Play on the home screen: scatter the menu into sparks and let the scout bee dive into Level 1. */
    playIntro() {
      if (this.state === 'diving') return;
      if (!TCB.Intro || !TCB.Intro.canDive()) { this.startLevel(0); return; }
      const g = (this.warmGame && this.warmGame.modeKey === this.mode) ? this.warmGame : this.makeIntroGame();   // usually built + painted while the home idled
      this.warmGame = null; this.introGame = g;
      g.topPad = this.hudH || C.HUD_HEIGHT;
      this.endDaily(); this.levelIndex = 0; this.game = null;
      this.setState('diving');
      TCB.Intro.start(this, g);
    },
    makeIntroGame() {
      const noop = () => {};
      return new TCB.Game(TCB.LEVELS[0], this.save, { onHint: noop, onSmoke: noop, onCaught: noop, onWin: noop }, this.mode);
    },
    /** The dive is over (or was skipped): hand Toshi over, full normal control. The very same level that was on screen
        carries on (no rebuild = no hitch at the hand-over). */
    finishDive() { const g = this.introGame; this.introGame = null; this.startLevel(0, g); },

    goHideout() { this.endDaily(); this.game = null; TCB.UI.clearHint(); this.setState('hideout'); TCB.UI.hideout(this.save); },

    briefing(i) {
      this.endDaily();
      this.levelIndex = i; this.game = null;
      this.setState('briefing'); TCB.UI.briefing(i, this.save); TCB.Sfx.play('brief');
    },

    startLevel(i, reuse) {
      TCB.UI.clearHint();                  // don't carry a tutorial banner over from the previous vault
      this.levelIndex = i;
      this.activeT = 0;
      this.runTicket = TCB.Online.startRun(TCB.LEVELS[i].id, this.mode);   // server-timed ticket for the Top 10 (if online)
      const events = {
        onHint: text => TCB.UI.hint(text),
        onSmoke: () => { this.save.gadgets.smoke = Math.max(0, this.save.gadgets.smoke - 1); TCB.Save.write(); },
        onCaught: cause => this.onCaught(cause),
        onWin: r => this.onWin(r),
      };
      if (reuse && reuse.def === TCB.LEVELS[i] && reuse.time === 0) { reuse.events = events; this.game = reuse; }
      else this.game = new TCB.Game(TCB.LEVELS[i], this.save, events, this.mode);
      TCB.UI.hide();
      this.setState('playing');
      TCB.UI.hud(this.game, this.save, i);
    },

    pause() { if (this.state !== 'playing') return; this.setState('paused'); TCB.UI.pause(); },
    resume() { if (this.state !== 'paused') return; TCB.UI.hide(); this.setState('playing'); },

    onCaught(cause) {
      const s = this.save;
      s.lives = Math.max(0, s.lives - 1);
      TCB.Save.write();
      if (s.lives <= 0) {
        // all 9 lives gone: back to the start of this district
        const d = TCB.DISTRICTS[TCB.UI.districtIndex(this.levelIndex)];
        s.unlocked = d.levels[0];
        s.lives = C.STARTING_LIVES;
        TCB.Save.write();
        this.game = null;
        this.setState('gameover');
        TCB.UI.gameOver(d.name);
        return;
      }
      this.setState('busted');
      TCB.UI.flash(`<b>BUSTED!</b><span>${cause === 'laser' ? 'Tripped a laser' : 'A guard dog caught you'} · 😼 ×${s.lives} left</span>`, 'red', 1500);
      setTimeout(() => { if (this.state === 'busted') this.startLevel(this.levelIndex); }, 1500);
    },

    onWin(r) {
      const s = this.save, i = this.levelIndex, L = TCB.LEVELS[i];
      const fair = TCB.AntiCheat.checkRun(L, r, this.activeT);
      if (!fair.ok) {                              // impossible run: nothing counts
        console.warn('[anti-cheat] run not counted:', fair.why.join(', '));
        this.setState('results');
        TCB.UI.results({ index: i, paws: 0, allCoins: false, ghost: false, coins: 0, totalCoins: r.totalCoins, time: r.time, par: r.par, mode: r.mode,
          spotted: r.spotted, newCoins: 0, wallet: s.coins, newBest: false, daily: null, hasNext: false, rejected: true });
        return;
      }
      const allCoins = r.coins === r.totalCoins;
      const ghost = !r.spotted && r.time <= r.par;
      const paws = 1 + (allCoins ? 1 : 0) + (ghost ? 1 : 0);
      const key = this.bestKey(L.id, r.mode);
      const best = s.best[key] || { paws: 0, coins: 0, time: null };
      const newCoins = Math.max(0, r.coins - best.coins);      // only coins beyond your best are banked (no farming)
      s.coins += newCoins;
      s.best[key] = {
        paws: Math.max(best.paws, paws),
        coins: Math.max(best.coins, r.coins),
        time: best.time == null ? r.time : Math.min(best.time, r.time),
      };
      s.unlocked = Math.max(s.unlocked, Math.min(i + 1, TCB.LEVELS.length - 1));
      let daily = null;
      if (this.dailyRun && this.dailyRun.level === i) {
        const d = TCB.Daily.complete(s, r);
        daily = { met: d.met, reward: d.reward, goal: this.dailyRun.goal.text };
      }
      TCB.Save.write();
      TCB.Online.finishRun(this.runTicket, s, r);     // world Top 10: the server re-checks the run and scores it
      this.setState('results');
      TCB.UI.results({
        index: i, paws, allCoins, ghost, coins: r.coins, totalCoins: r.totalCoins, time: r.time, par: r.par, mode: r.mode,
        spotted: r.spotted, newCoins, wallet: s.coins, newBest: paws > best.paws && best.paws > 0, daily,
        hasNext: i + 1 < TCB.LEVELS.length,
      });
      if (paws === 3) setTimeout(() => TCB.Sfx.play('buy'), 900);
    },

    buyGadget(id) {
      const g = C.SHOP.gadgets.find(x => x.id === id), s = this.save;
      const lvl = s.gadgets[id];
      const price = g.consumable ? (lvl < g.max ? g.price : null) : g.prices[lvl];
      if (price == null || s.coins < price) return;
      s.coins -= price; s.gadgets[id] = lvl + 1;
      TCB.Save.write(); TCB.Sfx.play('buy');
      TCB.UI.hideout(s);
    },

    buyOutfit(id) {
      const o = C.SHOP.outfits.find(x => x.id === id), s = this.save;
      if (s.outfits.owned[id] || s.coins < o.price) return;
      s.coins -= o.price; s.outfits.owned[id] = true; s.outfits.equipped[id] = true;
      TCB.Save.write(); TCB.Sfx.play('buy');
      TCB.UI.hideout(s);
    },

    /* ---------------- button router ---------------- */
    action(act, data = {}) {
      const s = this.save;
      switch (act) {
        case 'play': this.playIntro(); break;
        case 'title': this.endDaily(); this.game = null; this.setState('title'); TCB.UI.title(); break;
        case 'menu': TCB.UI.toggleMenu(); break;
        case 'profile': TCB.UI.profile(s); break;
        case 'save-profile': {
          const el = document.getElementById('profile-name');
          const name = (el ? el.value : '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
          s.profile.name = name || 'Agent Toshi'; TCB.Save.write(); TCB.UI.profile(s);
          TCB.Online.rename(s);                   // update the name on the world board
          break;
        }
        case 'settings': TCB.UI.settingsPanel(s); break;
        case 'toggle-sound': s.settings.sound = !s.settings.sound; TCB.Sfx.enabled = s.settings.sound; TCB.Save.write(); TCB.UI.settingsPanel(s); break;
        case 'toggle-music': s.settings.music = !s.settings.music; TCB.Save.write(); TCB.Music.setEnabled(s.settings.music); TCB.UI.settingsPanel(s); break;
        case 'leaderboard': TCB.UI.leaderboard(s); TCB.UI.worldTop(s); break;
        case 'daily': TCB.UI.daily(s); break;
        case 'daily-play': {
          const ch = TCB.Daily.today(s);
          this.dailyRun = ch; this.modeOverride = ch.mode; this.startLevel(ch.level);
          break;
        }
        case 'about': TCB.UI.about(); break;
        case 'howto': TCB.UI.howTo('title'); break;
        case 'howto-hideout': TCB.UI.howTo('hideout'); break;
        case 'hideout': this.goHideout(); break;
        case 'levels': this.game = null; this.setState('levels'); TCB.UI.levels(s); break;
        case 'brief': this.briefing(+data.idx); break;
        case 'start': this.startLevel(+data.idx); break;
        case 'pause': this.pause(); break;
        case 'resume': this.resume(); break;
        case 'restart': this.startLevel(this.levelIndex); break;
        case 'quit': this.goHideout(); break;
        case 'buy': this.buyGadget(data.id); break;
        case 'buy-outfit': this.buyOutfit(data.id); break;
        case 'equip': s.outfits.equipped[data.id] = !s.outfits.equipped[data.id]; TCB.Save.write(); TCB.UI.hideout(s); break;
        case 'wipe': TCB.UI.confirmWipe(); break;
        case 'mode':
          s.settings.mode = data.mode === 'pro' ? 'pro' : 'rookie'; TCB.Save.write();
          document.body.classList.toggle('pro', this.mode === 'pro');
          if (data.from === 'levels') TCB.UI.levels(s); else TCB.UI.hideout(s);
          break;
        case 'wipe-yes': TCB.Save.wipe(); this.save = TCB.Save.data; TCB.Sfx.enabled = true; this.goHideout(); break;
        case 'sound': {
          s.settings.sound = !s.settings.sound; TCB.Sfx.enabled = s.settings.sound; TCB.Save.write();
          const b = document.querySelector('[data-act="sound"]');
          if (b && b.classList.contains('hot')) {              // title image: show an overlay only when muted
            b.classList.toggle('muted', !s.settings.sound); b.textContent = s.settings.sound ? '' : '🔇 Sound off';
          } else if (b) b.textContent = TCB.UI.soundLabel();
          break;
        }
      }
    },
  };

  window.App = App;
  // scripts are added by the loader in index.html, so the page may already be ready by now
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', () => App.init());
  else App.init();
})();
