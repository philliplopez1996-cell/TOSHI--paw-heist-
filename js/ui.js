/* =========================================================================
   UI — HTML overlay screens + HUD.  Buttons use data-act="..." and are
   routed to App.action(act, dataset) in main.js.
   ========================================================================= */
TCB.UI = {
  init(app) {
    this.app = app;
    this.screen = document.getElementById('screen');
    this.hudEl = document.getElementById('hud');
    this.hintEl = document.getElementById('hint');
    this.flashEl = document.getElementById('flash');
    this.btnHide = document.getElementById('btn-hide');
    this.btnKnock = document.getElementById('btn-knock');
    this.screen.addEventListener('click', e => {
      const menu = this.screen.querySelector('.title-menu.open');
      if (menu && !menu.contains(e.target)) this.toggleMenu(false);
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      TCB.Sfx.unlock(); TCB.Sfx.play('click');
      app.action(b.dataset.act, b.dataset);
    });
    document.getElementById('btn-pause').addEventListener('click', () => app.action('pause'));
  },

  /* ---------------- helpers ---------------- */
  show(html, cls = '') {
    this.screen.innerHTML = html;
    this.screen.className = 'screen show ' + cls;
    this.screen.scrollTop = 0;
  },
  hide() { this.screen.className = 'screen'; this.screen.innerHTML = ''; },
  fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
  coin(n) { return `<span class="coin-num"><i class="coin-ico"></i>${n}</span>`; },
  paws(n, anim) {
    return `<div class="paws">${[0, 1, 2].map(i => `<span class="paw ${i < n ? 'on' : ''} ${anim ? 'anim' : ''}" style="animation-delay:${0.25 + i * 0.3}s" role="img" aria-label="paw"></span>`).join('')}</div>`;
  },
  levelCode(i) { return `${this.districtIndex(i) + 1}-${this.districtPos(i) + 1}`; },
  districtIndex(i) { return Math.max(0, TCB.DISTRICTS.findIndex(d => d.levels.includes(i))); },
  districtPos(i) { return TCB.DISTRICTS[this.districtIndex(i)].levels.indexOf(i); },
  mode() { return TCB.CONFIG.MODES[this.app.mode]; },
  best(save, id) { return save.best[this.app.bestKey(id)]; },
  modeToggle(from) {
    const m = this.app.mode;
    return `
      <div class="mode-toggle">
        ${['rookie', 'pro'].map(k => `<button class="seg ${k === m ? 'on' : ''} ${k}" data-act="mode" data-mode="${k}" data-from="${from}">${TCB.CONFIG.MODES[k].icon} ${TCB.CONFIG.MODES[k].name}</button>`).join('')}
      </div>
      <p class="mode-desc">${this.mode().desc}</p>`;
  },
  soundLabel() { return TCB.Save.data.settings.sound ? '🔊 Sound on' : '🔇 Sound off'; },

  /** Animated Toshi previews on menu screens (<canvas data-toshi>). */
  animate(t) {
    if (!this.screen.firstChild) return;              // no menu on screen (e.g. in a level): skip the per-frame DOM queries
    const tt = this.screen.querySelector('canvas[data-title-toshi]');
    if (tt && TCB.Art.images.titleToshiSheet) {          // Toshi's blink + tail wiggle on the title, looping
      const img = TCB.Art.images.titleToshiSheet, C = TCB.TITLE_TOSHI, cols = Math.max(1, Math.floor(img.width / C.frameW));
      const f = Math.floor(t * C.fps) % C.frames, ctx = tt.getContext('2d');
      ctx.clearRect(0, 0, tt.width, tt.height);
      ctx.drawImage(img, (f % cols) * C.frameW, Math.floor(f / cols) * C.frameH, C.frameW, C.frameH, 0, 0, tt.width, tt.height);
    }
    const cvs = this.screen.querySelectorAll('canvas[data-toshi]');
    cvs.forEach(cv => {
      const ctx = cv.getContext('2d'), w = cv.width, h = cv.height;
      ctx.clearRect(0, 0, w, h);
      if (cv.dataset.toshi === 'portrait') {     // home screen: big Toshi in the round frame
        TCB.Art.pawPrint(ctx, w * 0.2, h * 0.25, w * 0.06, 'rgba(169,223,255,0.25)');
        TCB.Art.pawPrint(ctx, w * 0.8, h * 0.3, w * 0.05, 'rgba(169,223,255,0.25)');
        TCB.Art.drawToshi(ctx, w / 2, h * 0.56, w * 0.24, { t, face: 1, outfit: TCB.Save.data.outfits.equipped });
        return;
      }
      if (TCB.Art.images.toshiSheet) {           // hideout / game over: the animated hero
        const sad = cv.classList.contains('sad');
        const anim = sad ? 'caught' : 'idle', fr = sad ? TCB.TOSHI_SHEET.anims.caught.frames - 1 : TCB.Art.toshiFrameAt('idle', t);
        TCB.Art.drawToshiFrame(ctx, anim, fr, w / 2, h * 0.93, h * 1.05);
        return;
      }
      // spotlight
      const g = ctx.createRadialGradient(w / 2, h * 0.62, 4, w / 2, h * 0.62, w * 0.5);
      g.addColorStop(0, 'rgba(255,207,58,0.35)'); g.addColorStop(1, 'rgba(255,207,58,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const r = w * 0.2;
      TCB.Art.drawToshi(ctx, w / 2, h * 0.55, r, { t, face: Math.sin(t * 0.5) > -0.7 ? 1 : -1, outfit: TCB.Save.data.outfits.equipped });
    });
  },

  /* ---------------- screens ---------------- */
  /* Where the buttons sit on the title-screen image, in % of its width/height.
     If you swap in a new title image, measure its buttons and update these. */
  TITLE_HOTSPOTS: {
    play:  { left: 21.8, top: 68.7, width: 56.4, height: 4.8, label: 'Play' },          // measured on title-screen-rendered.webp
    howto: { left: 12.0, top: 76.1, width: 35.6, height: 4.5, label: 'How to play' },
    sound: { left: 50.1, top: 76.1, width: 37.7, height: 4.5, label: 'Sound' },
  },

  /* Parts of the title image, in the image's own pixels [x, y, width, height]. */
  TITLE_REGIONS: {
    logo:  [148, 561, 874, 377],   // TOSHI wordmark + PAW HEIST (gently "breathes")
    toshi: [314, 927, 536, 536],   // round Toshi portrait (tap twice to visit toshithecat.com)
  },
  TOSHI_SITE: 'https://www.toshithecat.com/',
  // Toshi's NFToshis 2.0 collection (by ToshiTheCat, on Base) — linked from the official toshithecat.com site
  OPENSEA_COLLECTION: 'https://opensea.io/collection/nftoshis-2-0-7',

  esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },

  /* Menu icons: flat, navy-outlined, cat-eared — matches the Toshi look (no emojis). 24x24 */
  ICONS: (() => {
    const O = 'stroke="#0F1627" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
    const ears = (x1, x2, y, h, fill) => `<path d="M${x1} ${y} l1.6 -${h} l2.2 ${h}z M${x2} ${y} l2.2 -${h} l1.6 ${h}z" fill="${fill}" ${O}/>`;
    const svg = body => `<svg class="mi" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
    return {
      paw: svg(`<ellipse cx="12" cy="15.5" rx="4.6" ry="3.8" fill="#fff" ${O}/><circle cx="6.2" cy="10.2" r="2" fill="#fff" ${O}/><circle cx="9.6" cy="6.8" r="2" fill="#fff" ${O}/><circle cx="14.4" cy="6.8" r="2" fill="#fff" ${O}/><circle cx="17.8" cy="10.2" r="2" fill="#fff" ${O}/>`),
      profile: svg(`<path d="M4.5 9.5 L5.5 3 L10 6.8 H14 L18.5 3 L19.5 9.5 C20.5 16 16.8 21 12 21 C7.2 21 3.5 16 4.5 9.5Z" fill="#A9DFFF" ${O}/><path d="M8 16.5 C9 19 15 19 16 16.5 C15 14.5 9 14.5 8 16.5Z" fill="#fff"/><path d="M7.6 11.6 q1.4 -1.2 2.8 0 M13.6 11.6 q1.4 -1.2 2.8 0" fill="none" ${O}/><path d="M11 14.6 h2 l-1 1.2z" fill="#FF8FA3" ${O} stroke-width="1"/>`),
      leaderboard: svg(`${ears(7.2, 13, 5, 3.2, '#FFC933')}<path d="M6.5 5 h11 v4.5 a5.5 5.5 0 0 1 -11 0z" fill="#FFC933" ${O}/><path d="M6.5 7 h-2.2 a2.2 2.6 0 0 0 2.6 3.6 M17.5 7 h2.2 a2.2 2.6 0 0 1 -2.6 3.6" fill="none" ${O}/><path d="M10.5 14.8 h3 v3 h-3z M8 17.8 h8 v2.7 h-8z" fill="#FFC933" ${O}/><path d="M12 7.2 v3.6" fill="none" stroke="#B87900" stroke-width="1.6" stroke-linecap="round"/>`),
      daily: svg(`${ears(5.2, 15, 7, 3.4, '#FB8308')}<rect x="4" y="7" width="16" height="13.5" rx="2.5" fill="#fff" ${O}/><path d="M4 11 h16" ${O}/><path d="M4 9.5 a2.5 2.5 0 0 1 2.5 -2.5 h11 a2.5 2.5 0 0 1 2.5 2.5 v1.5 h-16z" fill="#FB8308" ${O}/><path d="M8.6 15.6 l2.2 2.2 l4.6 -4.6" fill="none" stroke="#18C97A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`),
      howto: svg(`${ears(5.6, 14.6, 8, 3.6, '#A9DFFF')}<circle cx="12" cy="13.5" r="7.8" fill="#A9DFFF" ${O}/><path d="M9.6 11.6 a2.5 2.4 0 1 1 3.6 2.2 c-0.9 0.5 -1.2 1 -1.2 1.9" fill="none" stroke="#0F1627" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="18.2" r="1.15" fill="#0F1627"/>`),
      settings: svg(`${ears(5.4, 14.8, 7.2, 3.4, '#A9DFFF')}${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="10.4" y="5.6" width="3.2" height="4" rx="0.9" fill="#A9DFFF" ${O} transform="rotate(${a} 12 14)"/>`).join('')}<circle cx="12" cy="14" r="5.6" fill="#A9DFFF" ${O}/><circle cx="12" cy="14" r="2.2" fill="#fff" ${O}/>`),
      collection: svg(`${ears(5.4, 14.8, 5.6, 3.2, '#FFC933')}<rect x="3.5" y="5.6" width="17" height="15" rx="3" fill="#FFC933" ${O}/><rect x="6.3" y="8.4" width="11.4" height="9.4" rx="1.6" fill="#0052FE" ${O}/><path d="M8.6 16.6 c0 -3 1.4 -4.6 3.4 -4.6 s3.4 1.6 3.4 4.6z M9.4 13.2 l0.6 -2.2 l1.6 1.3 M14.6 13.2 l-0.6 -2.2 l-1.6 1.3" fill="#fff" ${O}/>`),
      about: svg(`${ears(5.6, 14.6, 8, 3.6, '#fff')}<circle cx="12" cy="13.5" r="7.8" fill="#fff" ${O}/><circle cx="12" cy="9.9" r="1.3" fill="#0052FE"/><path d="M12 12.8 v5" stroke="#0052FE" stroke-width="2.4" stroke-linecap="round"/>`),
    };
  })(),

  titleMenu() {
    const s = TCB.Save.data, daily = TCB.Daily.today(s), I = this.ICONS;
    return `
      <div class="title-menu">
        <button class="menu-pill" data-act="menu" aria-expanded="false" aria-label="Menu">${I.paw} Menu</button>
        <div class="menu-list" role="menu">
          <button role="menuitem" data-act="profile">${I.profile} Profile <span class="menu-sub">${this.esc(s.profile.name)}</span></button>
          <button role="menuitem" data-act="leaderboard">${I.leaderboard} Leaderboard</button>
          <button role="menuitem" data-act="daily">${I.daily} Daily Challenge ${daily.done ? '<span class="menu-sub">done</span>' : '<span class="menu-dot"></span>'}</button>
          <button role="menuitem" data-act="howto">${I.howto} How to Play</button>
          <button role="menuitem" data-act="settings">${I.settings} Settings</button>
          <button role="menuitem" data-act="about">${I.about} About</button>
        </div>
      </div>`;
  },
  toggleMenu(open) {
    const m = this.screen.querySelector('.title-menu'); if (!m) return;
    const on = open === undefined ? !m.classList.contains('open') : open;
    m.classList.toggle('open', on);
    m.querySelector('.menu-pill').setAttribute('aria-expanded', on);
  },

  title() {
    const P = TCB.ASSET_PATHS, img = TCB.Art.images;
    if (TCB.Intro && TCB.Intro.enabled) { this.skyTitle(); return; }          // the sky home with the scout bee
    if (img.titleScreen) {                       // the provided title art, with tappable buttons on top
      const IW = img.titleScreen.naturalWidth, IH = img.titleScreen.naturalHeight;
      const H = this.TITLE_HOTSPOTS, pos = k => `left:${H[k].left}%;top:${H[k].top}%;width:${H[k].width}%;height:${H[k].height}%`;
      const reg = k => { const [x, y, w, h] = this.TITLE_REGIONS[k]; return `left:${x / IW * 100}%;top:${y / IH * 100}%;width:${w / IW * 100}%;height:${h / IH * 100}%`; };
      const [lx, ly, lw, lh] = this.TITLE_REGIONS.logo;
      // the logo layer is a crop of the same image, so it lines up exactly and only ever grows (never reveals a gap)
      const logoBg = `background-image:url('${P.titleScreen}');background-size:${IW / lw * 100}% auto;background-position:${lx / (IW - lw) * 100}% ${ly / (IH - lh) * 100}%`;
      const muted = !TCB.Save.data.settings.sound;
      this.show(`
        <div class="title-art" style="--r:${(IW / IH).toFixed(4)};aspect-ratio:${IW}/${IH}">
          <img src="${P.titleScreen}" alt="Toshi: Paw Heist — Top secret, Base chain. The Dog Syndicate stole the Toshi treasury and locked it in vaults across the city. Time to steal it back.">
          <div class="logo-pulse" style="${reg('logo')};${logoBg}" aria-hidden="true"></div>
          ${img.titleToshiSheet ? `<canvas class="title-toshi" data-title-toshi width="${TCB.TITLE_TOSHI.frameW}" height="${TCB.TITLE_TOSHI.frameH}" style="${reg('toshi')}" aria-hidden="true"></canvas>` : ''}
          <a class="toshi-link" href="${this.TOSHI_SITE}" target="_blank" rel="noopener" style="${reg('toshi')}" aria-label="Toshi — visit toshithecat.com"></a>
          <div class="toshi-toast hidden" role="status">Leaving the game for toshithecat.com. Tap again to go.</div>
          <button class="hot" style="${pos('play')}" data-act="play" aria-label="Play"></button>
          <button class="hot" style="${pos('howto')}" data-act="howto" aria-label="How to play"></button>
          <button class="hot ${muted ? 'muted' : ''}" style="${pos('sound')}" data-act="sound" aria-label="Sound">${muted ? '🔇 Sound off' : ''}</button>
        </div>
        ${this.titleMenu()}
        ${this.openseaButton()}`, 'title-full');
      this.bindToshiLink();
      this.bindLeaveLink(this.screen.querySelector('.opensea-pill'), this.screen.querySelector('.opensea-toast'));
      return;
    }
    const logo = img.titleLogo ? `<img class="logo-img" src="${P.titleLogo}" alt="TOSHI">` : `<span class="logo-text">TOSHI</span>`;
    const portrait = img.titlePortrait ? `<img src="${P.titlePortrait}" alt="Toshi">` : `<canvas data-toshi="portrait" width="420" height="420"></canvas>`;
    this.show(`
      <div class="title-wrap">
        <div class="stamp">TOP SECRET · BASE CHAIN</div>
        <h1 class="logo">${logo}<small>PAW HEIST</small></h1>
        <div class="portrait">${portrait}</div>
        <p class="tag">The Dog Syndicate stole the Toshi treasury and locked it in vaults across the city.<b>Time to steal it back.</b></p>
        <button class="btn big" data-act="play">▶ PLAY</button>
        <div class="row">
          <button class="btn alt" data-act="howto">How to play</button>
          <button class="btn ghost" data-act="sound">${this.soundLabel()}</button>
        </div>
      </div>`, 'title');
  },

  /** Top-right button to Toshi's NFToshis 2.0 collection on OpenSea. Uses OpenSea's official logo if the file
      assets/ui/opensea-logo.png is added (ASSET_PATHS.openseaLogo); otherwise a Toshi-style collection icon. */
  openseaButton() {
    const logo = TCB.Art.images.openseaLogo;
    const icon = logo ? `<img class="mi os-logo" src="${TCB.v(TCB.ASSET_PATHS.openseaLogo)}" alt="">` : this.ICONS.collection;
    return `
      <div class="opensea-wrap">
        <a class="menu-pill opensea-pill${logo ? ' icon-only' : ''}" href="${this.OPENSEA_COLLECTION}" target="_blank" rel="noopener" aria-label="NFToshis 2.0 on OpenSea" title="NFToshis 2.0 on OpenSea">${icon}${logo ? '' : ' OpenSea'}</a>
        <div class="opensea-toast hidden" role="status">Leaving the game for the NFToshis 2.0 collection on OpenSea. Tap again to go.</div>
      </div>`;
  },

  /** First tap warns, second tap (within 5 s) follows the link in a new tab. */
  bindLeaveLink(link, toast) {
    if (!link || !toast) return;
    let armed = false, timer = null;
    const disarm = () => { armed = false; toast.classList.add('hidden'); };
    link.addEventListener('click', e => {
      TCB.Sfx.unlock(); TCB.Sfx.play('click');
      if (!armed) { e.preventDefault(); armed = true; toast.classList.remove('hidden'); clearTimeout(timer); timer = setTimeout(disarm, 5000); }
      else { clearTimeout(timer); disarm(); }
    });
  },

  /** Home screen: the menu hangs in the sky (clouds, mountains, flowers, bees are painted by TCB.Intro behind it). */
  skyTitle() {
    const P = TCB.ASSET_PATHS, img = TCB.Art.images, v = TCB.v;
    let badge = '';
    if (img.titleScreen) {                         // Toshi's round portrait, cropped from the title art (tap twice to visit toshithecat.com)
      const IW = img.titleScreen.naturalWidth, IH = img.titleScreen.naturalHeight, [rx, ry, rw, rh] = this.TITLE_REGIONS.toshi;
      badge = `<a class="toshi-link sh-badge" href="${this.TOSHI_SITE}" target="_blank" rel="noopener" aria-label="Toshi — visit toshithecat.com" style="background-image:url('${v(P.titleScreen)}');background-size:${IW / rw * 100}% auto;background-position:${rx / (IW - rw) * 100}% ${ry / (IH - rh) * 100}%"></a>
        <div class="toshi-toast hidden" role="status">Leaving the game for toshithecat.com. Tap again to go.</div>`;
    }
    this.show(`
      <div class="sky-home">
        <img class="sh-logo" data-spark src="${v('assets/ui/intro/logo.png')}" alt="Toshi: Paw Heist — Top secret, Base chain">
        <div class="sh-planks">
          <button class="plank play" data-act="play" data-spark>Play<img class="jar" src="${v('assets/props/jar.webp')}" alt=""></button>
          <button class="plank" data-act="hideout" data-spark>Hideout<img class="hive" src="${v('assets/props/hive.webp')}" alt=""></button>
          <button class="plank" data-act="howto" data-spark>How to play</button>
          <button class="plank sound" data-act="sound" data-spark>${this.soundLabel()}</button>
        </div>
        ${badge}
      </div>
      ${this.titleMenu()}
      ${this.openseaButton()}`, 'title-full sky');
    this.bindToshiLink();
    this.bindLeaveLink(this.screen.querySelector('.opensea-pill'), this.screen.querySelector('.opensea-toast'));
  },

  /** First tap on Toshi warns, second tap (within 5 s) follows the link in a new tab. */
  bindToshiLink() {
    const link = this.screen.querySelector('.toshi-link'), toast = this.screen.querySelector('.toshi-toast');
    if (!link) return;
    let armed = false, timer = null;
    const disarm = () => { armed = false; toast.classList.add('hidden'); };
    link.addEventListener('click', e => {
      TCB.Sfx.unlock(); TCB.Sfx.play('click');
      if (!armed) {
        e.preventDefault();
        armed = true; toast.classList.remove('hidden');
        clearTimeout(timer); timer = setTimeout(disarm, 5000);
      } else { clearTimeout(timer); disarm(); }     // let the browser open the link
    });
  },

  backBtn() { return `<button class="btn alt" data-act="title">◀ Back</button>`; },

  profile(s) {
    const best = Object.entries(s.best);
    const paws = best.reduce((n, [, b]) => n + b.paws, 0);
    const cracked = k => best.filter(([id]) => k === 'pro' ? id.endsWith('@pro') : !id.endsWith('@pro')).length;
    this.show(`
      <div class="panel small">
        <h2>Profile</h2>
        <canvas data-toshi width="150" height="140" class="hideout-cv"></canvas>
        <label class="field">Agent name
          <input id="profile-name" maxlength="16" autocomplete="off" value="${this.esc(s.profile.name)}">
        </label>
        <button class="btn" data-act="save-profile">Save name</button>
        <div class="stats wide">
          <div>Vaults cracked <b>${cracked('rookie')} Rookie · ${cracked('pro')} Pro</b></div>
          <div>Total paws <b>🐾 ${paws}</b></div>
          <div>Wallet ${this.coin(s.coins)}</div>
          <div>Daily streak <b>🔥 ${s.daily.streak}</b></div>
        </div>
        ${this.backBtn()}
      </div>`);
  },

  settingsPanel(s) {
    const row = (act, label, on) => `
      <button class="toggle-row" data-act="${act}" role="switch" aria-checked="${on}">
        <span>${label}</span><span class="switch ${on ? 'on' : ''}"><i></i></span>
      </button>`;
    this.show(`
      <div class="panel small">
        <h2>Settings</h2>
        ${row('toggle-sound', '🔊 Sound effects', s.settings.sound)}
        ${row('toggle-music', '🎵 Music', s.settings.music)}
        ${this.backBtn()}
      </div>`);
  },

  leaderboard(s) {
    const cell = b => b ? `<b class="lb-paws">🐾 ${b.paws}/3</b><small>${this.fmt(b.time)} · ${b.coins} coins</small>` : '<small>—</small>';
    const rows = TCB.LEVELS.map((L, i) => `
      <tr><td><b>${this.levelCode(i)}</b> ${L.name}</td><td>${cell(s.best[L.id])}</td><td>${cell(s.best[L.id + '@pro'])}</td></tr>`).join('');
    const total = Object.values(s.best).reduce((n, b) => n + b.paws, 0);
    this.show(`
      <div class="panel">
        <h2>Leaderboard</h2>
        <h3 class="lb-head">🌍 World Top 10</h3>
        <div id="world-top">${TCB.Online.enabled() ? '<p class="note">Loading…</p>' : '<p class="note">The online Top 10 isn\'t switched on yet.</p>'}</div>
        <h3 class="lb-head">Your best runs</h3>
        <p><b>${this.esc(s.profile.name)}</b> · ⭐ ${TCB.Online.totalScore(s).toLocaleString()} pts · 🐾 ${total} paws</p>
        <table class="lb"><thead><tr><th>Vault</th><th>🐾 Rookie</th><th>🔥 Pro</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="note">Score: 1000 per escape, +100 per coin, +500 per paw, +20 per second under par. Pro ×1.5. Change your name in Profile.</p>
        ${this.backBtn()}
      </div>`);
  },

  /** Fill the World Top 10 box (after the panel is on screen). */
  worldTop(s) {
    const box = () => document.getElementById('world-top');
    if (!TCB.Online.enabled()) return;
    TCB.Online.top10(s).then(rows => {
      if (!box()) return;
      rows = Array.isArray(rows) ? rows : [];
      if (!rows.length) { box().innerHTML = '<p class="note">No scores yet. Finish a vault to be the first!</p>'; return; }
      const medal = r => (r <= 3 ? ['🥇', '🥈', '🥉'][r - 1] : '#' + r);
      box().innerHTML = `<table class="lb world"><tbody>${rows.map(r => `
        <tr class="${r.is_you ? 'you' : ''}${r.rank > 10 ? ' below' : ''}"><td class="rk">${medal(r.rank)}</td>
        <td>${this.esc(r.name)}${r.is_you ? ' <small>(you)</small>' : ''}</td><td class="pts">${Number(r.score).toLocaleString()}</td></tr>`).join('')}</tbody></table>`;
    }).catch(() => { if (box()) box().innerHTML = '<p class="note">Couldn\'t reach the online board. Check your connection and try again.</p>'; });
  },

  daily(s) {
    const ch = TCB.Daily.today(s), L = TCB.LEVELS[ch.level], M = TCB.CONFIG.MODES[ch.mode];
    this.show(`
      <div class="panel small daily">
        <div class="stamp">DAILY CHALLENGE · ${ch.date}</div>
        <h2>${this.levelCode(ch.level)} ${L.name}</h2>
        <div class="mode-chip ${ch.mode}">${M.icon} ${M.name} mode</div>
        <p class="brief-text">🎯 ${ch.goal.text}</p>
        <div class="brief-stats">
          <span>Reward ${this.coin(TCB.Daily.REWARD)}</span>
          <span>🔥 Streak ${ch.streak}</span>
        </div>
        ${ch.done ? '<p class="newbest">✓ Done for today. Come back tomorrow for a new one!</p>' : ''}
        <button class="btn big ${ch.mode}" data-act="daily-play">${ch.done ? '↻ Play again' : '▶ Play today\'s challenge'}</button>
        ${this.backBtn()}
      </div>`);
  },

  about() {
    this.show(`
      <div class="panel small">
        <h2>About</h2>
        <p class="brief-text"><b>Toshi: Paw Heist</b> is a fan-made game, not affiliated with Toshi.</p>
        <p class="note">Version ${this.esc(String(window.TCB_VERSION || 'dev'))}</p>
        <p>Sneak through the Dog Syndicate's vaults and take the Toshi treasury back. Made for the Toshi community on Base.</p>
        ${this.backBtn()}
      </div>`);
  },

  howTo(back) {
    this.show(`
      <div class="panel">
        <h2>How to play</h2>
        <ul class="howto">
          <li><b>Move:</b> drag anywhere on screen (joystick) · WASD / arrow keys</li>
          <li><b>Coins:</b> grab the Toshi coins, then reach the green <b>EXIT</b> hatch.</li>
          <li><b>Dogs:</b> stay out of their vision cones. Yellow = calm, orange = curious, red = they see you!</li>
          <li><b>HIDE</b> (Space): stand in a box, under a table or in a berry bush and vanish.</li>
          <li><b>KNOCK</b> (E): push a milk bottle off a shelf. Nearby guards run to check the noise.</li>
          <li><b>Honey jars:</b> walk up and tap <b>GRAB</b>, then <b>THROW</b> (E) — it flies the way you face (the dashed arc shows where). Nearby bears go lick the honey for a few seconds with their flashlight off.</li>
          <li><b>Beehives:</b> <b>GRAB</b> a hive and <b>THROW</b> it like a jar. It smashes where it lands and the swarm chases the bears near that spot — they run around blind for 4 seconds and can't catch you.</li>
          <li><b>SQUEEZE:</b> walk into vents. Dogs can't follow — or see you in there.</li>
          <li><b>Lasers</b> blink on and off. They flicker just before switching on.</li>
          <li><b>9 lives:</b> getting caught costs a life and restarts the vault. Lose all 9 and the district starts over.</li>
          <li><b>Paws:</b> 🐾 escape · 🐾 all coins · 🐾 under par time without being spotted.</li>
        </ul>
        <h3>🔥 Pro mode</h3>
        <ul class="howto">
          <li><b>Footsteps:</b> running is noisy and nearby guards come to check. Push the joystick only to the dashed ring (or hold <b>Shift</b>) to sneak silently.</li>
          <li><b>Radio:</b> if a guard spots you, every guard nearby rushes to that spot and the vault goes on ALERT (guards move faster).</li>
          <li><b>Blown cover:</b> hide while a guard is watching and he'll come and check your box. Break line of sight first.</li>
          <li><b>Cameras:</b> they sweep rooms and can't be fooled by a knock. They can't catch you, but they sound the alarm.</li>
          <li>Guards are faster and see further, lasers stay on longer, par times are tighter. Pro ratings and coins are tracked separately.</li>
        </ul>
        <button class="btn" data-act="${back || 'title'}">Got it</button>
      </div>`);
  },

  hideout(save) {
    const C = TCB.CONFIG, next = this.app.nextLevelIndex();
    const gad = C.SHOP.gadgets.map(g => {
      const lvl = save.gadgets[g.id];
      let status, price = null, can = false;
      if (g.consumable) {
        status = `Owned: ${lvl}/${g.max}`;
        if (lvl < g.max) { price = g.price; can = save.coins >= price; }
      } else {
        status = `Level ${lvl}/${g.prices.length}`;
        if (lvl < g.prices.length) { price = g.prices[lvl]; can = save.coins >= price; }
      }
      return `
        <div class="card">
          <div class="card-ico">${g.icon}</div>
          <div class="card-body"><b>${g.name}</b><small>${g.desc}</small><em>${status}</em></div>
          ${price === null ? '<span class="maxed">MAX</span>' : `<button class="btn sm" data-act="buy" data-id="${g.id}" ${can ? '' : 'disabled'}>${this.coin(price)}</button>`}
        </div>`;
    }).join('');
    const outfits = C.SHOP.outfits.map(o => {      // (not shown while outfits are "coming soon"; ready for when outfit art arrives)
      const owned = save.outfits.owned[o.id], on = save.outfits.equipped[o.id];
      if (TCB.Art.images.toshiSheet) {     // outfit art for the animated hero isn't made yet
        return `
        <div class="card soon">
          <div class="card-ico">${o.icon}</div>
          <div class="card-body"><b>${o.name}</b><small>${o.desc}</small><em>Coming soon for the new Toshi</em></div>
          <span class="maxed">SOON</span>
        </div>`;
      }
      const btn = owned
        ? `<button class="btn sm ${on ? '' : 'alt'}" data-act="equip" data-id="${o.id}">${on ? 'Wearing' : 'Wear'}</button>`
        : `<button class="btn sm" data-act="buy-outfit" data-id="${o.id}" ${save.coins >= o.price ? '' : 'disabled'}>${this.coin(o.price)}</button>`;
      return `
        <div class="card">
          <div class="card-ico">${o.icon}</div>
          <div class="card-body"><b>${o.name}</b><small>${o.desc}</small></div>
          ${btn}
        </div>`;
    }).join('');

    this.show(`
      <div class="panel hideout">
        <h2>Toshi's Hideout</h2>
        <div class="hideout-top">
          <canvas data-toshi width="150" height="140" class="hideout-cv"></canvas>
          <div class="stats">
            <div>Wallet ${this.coin(save.coins)}</div>
            <div>Lives <b>😼 ×${save.lives}</b></div>
            <div>Smoke bombs <b>💨 ×${save.gadgets.smoke}</b></div>
          </div>
        </div>
        ${this.modeToggle('hideout')}
        <div class="row">
          <button class="btn big ${this.app.mode}" data-act="brief" data-idx="${next}">▶ Next heist: ${this.levelCode(next)} ${this.mode().icon}</button>
        </div>
        <div class="row"><button class="btn alt" data-act="levels">🗺 Heist board</button></div>
        <h3>Gadgets</h3><div class="cards">${gad}</div>
        <h3>Outfits <span class="soon-badge">COMING SOON</span></h3>
        <div class="cards"><div class="card soon-card">
          <div class="card-body"><b>New looks for Toshi are on the way</b><small>Disguises and heist gear for Toshi. Stay tuned!</small></div>
        </div></div>
        <div class="row foot">
          <button class="btn ghost sm" data-act="title">Title</button>
          <button class="btn ghost sm" data-act="howto-hideout">How to play</button>
          <button class="btn ghost sm" data-act="sound">${this.soundLabel()}</button>
          <button class="btn ghost sm danger" data-act="wipe">Reset save</button>
        </div>
      </div>`);
  },

  levels(save) {
    const districts = TCB.DISTRICTS.map((d, di) => {
      const cards = d.levels.map(i => {
        const L = TCB.LEVELS[i], best = this.best(save, L.id), locked = i > save.unlocked;
        return `
          <button class="lvl ${locked ? 'locked' : ''}" data-act="${locked ? 'noop' : 'brief'}" data-idx="${i}" ${locked ? 'disabled' : ''}>
            <span class="lvl-num">${di + 1}-${d.levels.indexOf(i) + 1}</span>
            <span class="lvl-name">${locked ? '🔒 Locked' : L.name}</span>
            ${locked ? '' : this.paws(best ? best.paws : 0)}
          </button>`;
      }).join('');
      return `<h3>District ${di + 1} · ${d.name}</h3><div class="lvl-grid">${cards}</div>`;
    }).join('');
    this.show(`
      <div class="panel">
        <h2>Heist Board</h2>
        ${this.modeToggle('levels')}
        ${districts}
        <p class="soon">More districts coming soon…</p>
        <button class="btn alt" data-act="hideout">◀ Hideout</button>
      </div>`);
  },

  briefing(i, save) {
    const L = TCB.LEVELS[i], best = this.best(save, L.id), M = this.mode(), pro = M.extras && L.pro ? L.pro : {};
    const guards = L.dogs.length + (pro.dogs || []).length, cams = (pro.cameras || []).length;
    this.show(`
      <div class="panel brief">
        <div class="stamp">MISSION ${this.levelCode(i)} · CLASSIFIED</div>
        <div class="mode-chip ${this.app.mode}">${M.icon} ${M.name} mode</div>
        <h2>${L.name}</h2>
        <p class="brief-text">${L.brief}</p>
        <div class="brief-stats">
          <span><i class="coin-ico"></i>${TCB.LEVELS[i].map.join('').split('C').length - 1} coins</span>
          <span>🐕 ${guards} guard${guards === 1 ? '' : 's'}</span>
          <span>⏱ par ${this.fmt(L.par * M.parMul)}</span>
          ${L.lasers.length ? `<span>🔴 ${L.lasers.length} lasers</span>` : ''}
          ${cams ? `<span>📹 ${cams} camera${cams === 1 ? '' : 's'}</span>` : ''}
        </div>
        ${M.noise ? `<p class="pro-rules">🔥 <b>Pro rules:</b> running is noisy (sneak = joystick inside the dashed ring / hold Shift) · guards radio each other · a guard who sees you hide will check the box · cameras sound the alarm.</p>` : ''}
        ${best ? `<p class="best">Best: ${this.paws(best.paws)} ${best.coins} coins · ${this.fmt(best.time)}</p>` : ''}
        <p class="accept">Your mission, should you choose to accept it…</p>
        <button class="btn big" data-act="start" data-idx="${i}">ACCEPT MISSION</button>
        <button class="btn ghost" data-act="levels">Back</button>
      </div>`);
  },

  pause() {
    this.show(`
      <div class="panel small">
        <h2>Paused</h2>
        <button class="btn big" data-act="resume">▶ Resume</button>
        <button class="btn alt" data-act="restart">↻ Restart vault</button>
        <button class="btn alt" data-act="quit">🏠 Back to hideout</button>
        <button class="btn ghost" data-act="sound">${this.soundLabel()}</button>
        <p class="note">Restarting or quitting doesn't cost a life.</p>
      </div>`);
  },

  results(r) {
    if (r.rejected) {                                   // failed the fairness check (anti-cheat)
      this.show(`
        <div class="panel results">
          <div class="stamp">RUN NOT COUNTED</div>
          <h2>${TCB.LEVELS[r.index].name}</h2>
          <p class="brief-text">Something about that run didn't add up (impossible time, coins or game speed), so it doesn't count toward your best, your wallet or the Top 10.</p>
          <div class="row">
            <button class="btn big" data-act="start" data-idx="${r.index}">↻ Try again</button>
            <button class="btn alt" data-act="hideout">🏠 Hideout</button>
          </div>
        </div>`);
      return;
    }
    const nextBtn = r.hasNext
      ? `<button class="btn big" data-act="brief" data-idx="${r.index + 1}">▶ Next heist</button>`
      : `<p class="cleared">🏆 District cleared! The Dog Syndicate is shaking in its collars.</p>`;
    this.show(`
      <div class="panel results">
        <div class="stamp green">VAULT CRACKED · ${TCB.CONFIG.MODES[r.mode].name.toUpperCase()}</div>
        <h2>${TCB.LEVELS[r.index].name}</h2>
        ${this.paws(r.paws, true)}
        <ul class="checks">
          <li class="ok">Escaped the vault</li>
          <li class="${r.allCoins ? 'ok' : 'no'}">All coins (${r.coins}/${r.totalCoins})</li>
          <li class="${r.ghost ? 'ok' : 'no'}">Ghost run: unseen & under ${this.fmt(r.par)} <small>(${this.fmt(r.time)}${r.spotted ? ', spotted' : ''})</small></li>
        </ul>
        <p class="bank">${r.newCoins > 0 ? `+${r.newCoins} new coins banked!` : 'No new coins (beat your best coin count to earn more)'} · Wallet ${this.coin(r.wallet)}</p>
        ${r.newBest ? '<p class="newbest">★ New best rating!</p>' : ''}
        ${r.daily ? (r.daily.met ? `<p class="newbest">📅 Daily challenge complete!${r.daily.reward ? ` +${r.daily.reward} coins` : ''}</p>` : `<p class="note">📅 Daily goal missed: ${r.daily.goal}</p>`) : ''}
        ${nextBtn}
        <div class="row">
          <button class="btn alt" data-act="start" data-idx="${r.index}">↻ Replay</button>
          <button class="btn alt" data-act="hideout">🏠 Hideout</button>
        </div>
      </div>`);
  },

  gameOver(districtName) {
    this.show(`
      <div class="panel gameover">
        <div class="stamp red">CASE CLOSED</div>
        <h2>Nine lives… gone.</h2>
        <canvas data-toshi width="150" height="130" class="hideout-cv sad"></canvas>
        <p>The Dog Syndicate dragged Toshi back to the start of <b>${districtName}</b>.</p>
        <p class="note">Your coins, gadgets and outfits are safe in the hideout. Lives restored to 9.</p>
        <button class="btn big" data-act="hideout">🏠 Regroup at the hideout</button>
      </div>`);
  },

  confirmWipe() {
    this.show(`
      <div class="panel small">
        <h2>Reset save?</h2>
        <p>This deletes all coins, gadgets, outfits and progress.</p>
        <button class="btn danger-fill" data-act="wipe-yes">Yes, reset everything</button>
        <button class="btn alt" data-act="hideout">Cancel</button>
      </div>`);
  },

  /* ---------------- in-game HUD ---------------- */
  showHud(on) {
    this.hudEl.classList.toggle('hidden', !on);
    document.getElementById('hud2').classList.toggle('hidden', !on);
    document.body.classList.toggle('playing', on);
    if (!on) { this.hintEl.classList.add('hidden'); this._hud = {}; this._btn = null; }
  },

  hud(game, save, index) {
    const v = {
      level: `${this.levelCode(index)} ${TCB.LEVELS[index].name}`,
      lives: `😼 ×${save.lives}`,
      coins: `<i class="coin-ico"></i>${game.collected}/${game.coins.length}`,
      time: `⏱ ${this.fmt(game.clock)}`,
      smoke: game.smokes > 0 ? `💨 ×${game.smokes}` : '',
      stance: game.mode.noise ? (game.toshi.hidden ? '🙈' : game.toshi.inVent ? '🕳️' : game.toshi.running ? '👣 loud' : '🤫') : '',
      alert: game.alarmT > 0 ? `🚨 ${Math.ceil(game.alarmT)}` : '',
    };
    this._hud = this._hud || {};
    for (const k in v) {
      if (this._hud[k] !== v[k]) {
        this._hud[k] = v[k];
        const el = document.getElementById('hud-' + k);
        el.innerHTML = v[k];
        el.classList.toggle('hidden', !v[k]);
      }
    }
    // contextual action buttons
    const hideReady = game.canHide || game.toshi.hidden;
    const knockReady = !game.toshi.hidden && !!(game.nearShelf || game.carrying || game.nearProp);
    const actTxt = game.carrying ? 'THROW' : game.nearShelf ? 'KNOCK' : game.nearProp ? 'GRAB' : 'KNOCK';
    const hideTxt = game.toshi.hidden ? 'UNHIDE' : 'HIDE';
    if (this._btn !== hideReady + hideTxt + knockReady + actTxt) {      // only touch the page when something changed
      this._btn = hideReady + hideTxt + knockReady + actTxt;
      this.btnKnock.textContent = actTxt;
      this.btnHide.classList.toggle('ready', hideReady);
      this.btnHide.textContent = hideTxt;
      this.btnKnock.classList.toggle('ready', knockReady);
    }
  },

  clearHint() { clearTimeout(this._hintT); this.hintEl.classList.add('hidden'); },

  hint(text) {
    clearTimeout(this._hintT);
    this.hintEl.textContent = text;
    this.hintEl.classList.remove('hidden');
    this._hintT = setTimeout(() => this.hintEl.classList.add('hidden'), 6500);
  },

  flash(html, cls, ms = 1200) {
    clearTimeout(this._flashT);
    this.flashEl.innerHTML = html;
    this.flashEl.className = 'flash ' + (cls || '');
    this._flashT = setTimeout(() => this.flashEl.classList.add('hidden'), ms);
  },
};
