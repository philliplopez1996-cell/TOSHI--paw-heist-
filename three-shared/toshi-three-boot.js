/* =========================================================================
   TOSHI: PAW HEIST — Full 3D Three.js Boot (v4: Restored Sky Home + All-5-Levels Cloud-Dive Intro)
   ========================================================================= */
import { ToshiThreeRenderer } from './toshi-three-renderer.js';

const FILES = [
  'config', 'assets', 'save', 'input', 'audio', 'levels',
  'anticheat', 'online', 'daily', 'game', 'intro', 'ui', 'main'
];

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.body.appendChild(s);
  });
}

function getStageSize() {
  const portrait = window.innerHeight > window.innerWidth;
  document.body.classList.toggle('portrait-rotated', portrait);
  return portrait
    ? { w: window.innerHeight, h: window.innerWidth, portrait: true }
    : { w: window.innerWidth, h: window.innerHeight, portrait: false };
}

// Phone self-rotation pointer coordinate remap
['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(type => {
  window.addEventListener(type, e => {
    if (!document.body.classList.contains('portrait-rotated')) return;
    const sx = e.clientX, sy = e.clientY;
    try {
      Object.defineProperty(e, 'clientX', { value: sy, configurable: true });
      Object.defineProperty(e, 'clientY', { value: window.innerWidth - sx, configurable: true });
    } catch (_) {}
  }, true);
});

async function boot() {
  const threeCanvas = document.getElementById('three-stage');
  const renderer = new ToshiThreeRenderer(threeCanvas);
  window.ToshiThree = renderer;

  // Tap / Space / Enter skips active intro cleanly
  const skipAnyIntro = () => {
    if (window.App && App.state === 'diving' && TCB.Intro && TCB.Intro.dive) {
      TCB.Intro.dive.skip = true;
    } else if (renderer.isIntroActive()) {
      renderer.skipIntro();
    }
  };
  window.addEventListener('pointerdown', skipAnyIntro);
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if ((k === ' ' || k === 'enter' || k === 'escape') &&
        ((window.App && App.state === 'diving') || renderer.isIntroActive())) {
      skipAnyIntro();
    } else if (window.App && App.state === 'results' && (k === ' ' || k === 'enter')) {
      const nextBtn = document.querySelector('#screen [data-act="next"]');
      if (nextBtn) nextBtn.click();
    }
  });

  let v = String(Date.now());
  try {
    const res = await fetch('version.json?t=' + Date.now());
    if (res.ok) {
      const j = await res.json();
      if (j && j.v) v = String(j.v);
    }
  } catch (_) {}
  window.TCB_VERSION = v;

  for (let i = 0; i < FILES.length; i++) {
    const f = FILES[i];
    await loadScript('js/' + f + '.js?v=' + encodeURIComponent(v));
    if (window.TCB_BOOT) {
      TCB_BOOT.set(((i + 1) / FILES.length) * 0.25, 'Warming up 3D vault…');
    }
    if (f === 'game' && TCB.Game) {
      const origUpdate = TCB.Game.prototype.update;
      TCB.Game.prototype.update = function (dt, input, realDt) {
        if (renderer.isIntroActive()) {
          this.anim = (this.anim || 0) + dt;
          for (const l of this.lasers) this.updateLasers();
          return;
        }
        return origUpdate.call(this, dt, input, realDt);
      };
      TCB.Game.prototype.draw = function (_ctx, vw, vh, dt) {
        renderer.render(this, vw, vh, dt);
      };
    }
  }

  if (window.App) {
    const rotator = document.getElementById('viewport-rotator');
    App.resize = function () {
      const sz = getStageSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.vw = sz.w;
      this.vh = sz.h;
      if (rotator) {
        rotator.style.setProperty('--stage-w', sz.w + 'px');
        rotator.style.setProperty('--stage-h', sz.h + 'px');
      }
      this.canvas.width = Math.round(sz.w * dpr);
      this.canvas.height = Math.round(sz.h * dpr);
      this.canvas.style.width = sz.w + 'px';
      this.canvas.style.height = sz.h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.resize(sz.w, sz.h);
    };
    App.resize();

    const origSetState = App.setState.bind(App);
    App.setState = function (s) {
      origSetState(s);
      // Show live 3D stage during diving (right under the parting clouds!) as well as gameplay
      const showThree = ['diving', 'playing', 'paused', 'busted', 'results'].includes(s);
      document.body.classList.toggle('three-active', showThree);
      if (!showThree) {
        renderer.skipIntro();
        renderer.setDiveReveal(1);
        const av = document.getElementById('alarm-vignette');
        if (av) av.style.opacity = '0';
      }
    };

    const origStartLevel = App.startLevel.bind(App);

    // Unified Scout-Bee Cloud-Dive Intro for ANY level (Levels 1–5)
    App.diveIntoLevel = function (idx, fromSky) {
      if (this.state === 'diving') return;
      if (!TCB.Intro || !TCB.Intro.enabled) { origStartLevel(idx); return; }
      const L = TCB.LEVELS[idx];
      if (!L) { origStartLevel(idx); return; }
      const noop = () => {};
      const g = (fromSky && idx === 0 && this.warmGame && this.warmGame.modeKey === this.mode)
        ? this.warmGame
        : new TCB.Game(L, this.save, { onHint: noop, onSmoke: noop, onCaught: noop, onWin: noop }, this.mode);
      if (idx === 0) this.warmGame = null;
      this.introGame = g;
      this.introLevelIndex = idx;
      g.topPad = this.hudH || 54;
      if (fromSky) this.endDaily();
      this.levelIndex = idx;
      this.game = null;
      if (!fromSky) TCB.UI.hide();
      this.setState('diving');
      TCB.Intro.start(this, g, { levelIndex: idx, fromSky: !!fromSky });
    };

    App.playIntro = function () {
      this.diveIntoLevel(0, true);
    };

    App.finishDive = function () {
      const g = this.introGame;
      const idx = this.introLevelIndex !== undefined ? this.introLevelIndex : 0;
      this.introGame = null;
      origStartLevel(idx, g);
    };

    // Starting any level fresh (Vaults select, briefing, Next Heist) plays the Scout-Bee Cloud-Dive Intro!
    // Retries after getting busted jump right back into action.
    App.startLevel = function (i, reuse) {
      if (!reuse && this.state !== 'busted' && TCB.Intro && TCB.Intro.enabled) {
        this.diveIntoLevel(i, false);
        return;
      }
      origStartLevel(i, reuse);
    };

    // Route 'next' action from Results screen through the smooth curtain transition -> Next Level's Cloud-Dive Intro!
    const origAction = App.action.bind(App);
    App.action = function (act, data) {
      if (act === 'next') {
        window.ToshiTransitionToLevel(+(data && data.idx));
        return;
      }
      return origAction(act, data);
    };

    let transitioning = false;
    window.ToshiTransitionToLevel = function (nextIdx) {
      if (transitioning || nextIdx < 0 || nextIdx >= TCB.LEVELS.length) return;
      transitioning = true;
      const L = TCB.LEVELS[nextIdx];
      const curtain = document.getElementById('level-curtain');
      const kicker = document.getElementById('lc-kicker');
      const name = document.getElementById('lc-name');
      if (kicker) kicker.textContent = 'VAULT 1-' + (nextIdx + 1);
      if (name) name.textContent = L.name;
      if (curtain) curtain.classList.add('active');
      setTimeout(() => {
        App.diveIntoLevel(nextIdx, false);
        setTimeout(() => {
          if (curtain) curtain.classList.remove('active');
          transitioning = false;
        }, 280);
      }, 360);
    };

    const params = new URLSearchParams(window.location.search);
    const lvlParam = params.get('level');
    if (lvlParam !== null) {
      const waitForReady = setInterval(() => {
        if (!document.getElementById('boot') && TCB.Art && TCB.Art.images && TCB.Art.images.floorA) {
          clearInterval(waitForReady);
          let idx = parseInt(lvlParam, 10);
          if (Number.isNaN(idx)) idx = TCB.LEVELS.findIndex(l => l.id === lvlParam);
          if (idx >= 0 && idx < TCB.LEVELS.length) origStartLevel(idx);
        }
      }, 60);
    }
  }
}

boot().catch(err => {
  console.error(err);
  if (window.TCB_REPORT) window.TCB_REPORT(String(err && err.message || err));
});
