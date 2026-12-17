/* =========================================================================
   TOSHI: PAW HEIST — Shared Three.js Boot (3D Perspective & 2D Orthographic)
   Loads the untouched core game scripts from ../js/ and mounts Three.js.
   ========================================================================= */
import { ToshiThreeRenderer } from './toshi-three-renderer.js';

const MODE = window.TOSHI_THREE_MODE === '2d' ? '2d' : '3d';
const FILES = [
  'config', 'assets', 'save', 'input', 'audio', 'levels',
  'anticheat', 'online', 'daily', 'game', 'ui', 'main'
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

function patchAssetPaths() {
  if (!window.TCB) return;
  if (TCB.ASSET_PATHS) {
    for (const k of Object.keys(TCB.ASSET_PATHS)) {
      const v = TCB.ASSET_PATHS[k];
      if (typeof v === 'string' && v && !v.startsWith('../') && !v.startsWith('http')) {
        TCB.ASSET_PATHS[k] = '../' + v;
      }
    }
  }
  if (TCB.LEVEL_BG) {
    for (const k of Object.keys(TCB.LEVEL_BG)) {
      const entry = TCB.LEVEL_BG[k];
      if (entry && typeof entry.src === 'string' && !entry.src.startsWith('../')) {
        entry.src = '../' + entry.src;
      }
    }
  }
}

// Phone self-rotation: remap pointer coordinates into the rotated landscape stage, so the
// floating joystick appears under the finger and drags the right way.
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
  const renderer = new ToshiThreeRenderer(threeCanvas, MODE);
  window.ToshiThree = renderer;

  // Load version string for cache-busting (same as root index.html)
  let v = String(Date.now());
  try {
    const res = await fetch('../version.json?t=' + Date.now());
    if (res.ok) {
      const j = await res.json();
      if (j && j.v) v = String(j.v);
    }
  } catch (_) {}
  window.TCB_VERSION = v;

  // Load scripts sequentially so we can hook right after assets.js and game.js
  for (let i = 0; i < FILES.length; i++) {
    const f = FILES[i];
    await loadScript('../js/' + f + '.js?v=' + encodeURIComponent(v));
    if (window.TCB_BOOT) {
      TCB_BOOT.set(((i + 1) / FILES.length) * 0.25, MODE === '3d' ? 'Warming up 3D vault…' : 'Warming up 2D Ortho vault…');
    }
    if (f === 'assets') {
      patchAssetPaths();
    }
    if (f === 'game' && TCB.Game) {
      // Replace Canvas 2D world rendering with 100% Three.js rendering!
      TCB.Game.prototype.draw = function (_ctx, vw, vh, dt) {
        renderer.render(this, vw, vh, dt);
      };
    }
  }

  // Patch App resize & setState for portrait self-rotation and Three.js visibility
  if (window.App) {
    App.resize = function () {
      const sz = getStageSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      this.vw = sz.w;
      this.vh = sz.h;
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
      const showThree = ['playing', 'paused', 'busted', 'results'].includes(s);
      document.body.classList.toggle('three-active', showThree);
    };

    // Optional ?level=0..4 (or level id) auto-launch once Art finishes loading
    const params = new URLSearchParams(window.location.search);
    const lvlParam = params.get('level');
    if (lvlParam !== null) {
      const waitForArt = setInterval(() => {
        if (!document.getElementById('boot') && TCB.Art && TCB.Art.images && TCB.Art.images.floorA && TCB.Art.images.toshiSheet && TCB.Art.images.bearSheet) {
          clearInterval(waitForArt);
          let idx = parseInt(lvlParam, 10);
          if (Number.isNaN(idx)) {
            idx = TCB.LEVELS.findIndex(l => l.id === lvlParam);
          }
          if (idx >= 0 && idx < TCB.LEVELS.length) {
            App.startLevel(idx);
          }
        }
      }, 60);
    }
  }
}

boot().catch(err => {
  console.error(err);
  if (window.TCB_REPORT) window.TCB_REPORT(String(err && err.message || err));
});
