/* =========================================================================
   ART REGISTRY  —  swap placeholder shapes for your own art here
   -------------------------------------------------------------------------
   1. Drop a PNG into assets/sprites/ or assets/tiles/
   2. Put its path in TCB.ASSET_PATHS below (leave null to keep the placeholder)
   3. Reload. If an image fails to load, the placeholder is used instead.

   Sprites are drawn CENTRED on the character and flipped horizontally when
   the character faces left, so draw them FACING RIGHT.
   Tiles are drawn to fill exactly one tile square.
   ========================================================================= */
TCB.ASSET_PATHS = {
  // ---- animated hero sprite sheet (takes priority over the single `toshi` image)
  toshiSheet: 'assets/sprites/toshi-sheet.webp',
  // ---- animated guard: the flashlight bear (all guards; Big Dog is drawn bigger)
  bearSheet:  'assets/sprites/bear-guard-sheet.webp',
  // ---- OpenSea button on the home screen: drop OpenSea's official logo here (from their brand page) to use it
  openseaLogo: 'assets/ui/opensea-logo.png',   // OpenSea's logo (white on transparent), supplied by Coach

  // ---- sprites (square PNG, ~128x128, facing right, transparent background)
  toshi:   null,   // e.g. 'assets/sprites/toshi.png'
  dog:     null,   // Dog Syndicate guard
  bossDog: null,   // Big Dog (level 5)
  coin:    'assets/props/coin.webp',   // Toshi coin (rendered gold, cat-ear T + paw stamp)
  hat:     null,   // outfit overlays, same size/position as toshi.png
  mask:    null,
  collar:  null,
  vase:    null,   // the breakable on top of shelves

  // ---- home screen images (any size PNG/JPG; leave null for the built-in look)
  titleScreen:   'assets/ui/title-screen-rendered.webp',   // rendered-style remake of Coach's title (same layout; old: assets/ui/title-screen.jpg)
  titleToshiSheet: null, // Toshi blink + tail wiggle frames for the title portrait (see TCB.TITLE_TOSHI)   // Coach's full title screen art; its buttons become tappable (see UI.TITLE_HOTSPOTS)
  titleLogo:     null,   // the TOSHI wordmark, e.g. 'assets/ui/toshi-logo.png' (transparent PNG, wide)
  titlePortrait: null,   // round portrait of Toshi, e.g. 'assets/ui/toshi-portrait.png' (square)

  // ---- tiles (square PNG, 64x64)
  floor:   null,
  wall:    null,
  vent:    null,
  box:     'assets/props/crate.webp',  // hide spot (rendered wooden crate)
  table:   null,   // hide spot
  shelf:   null,
  exit:    null,

  // ---- rendered-style props/textures (Phill's look). Level floors/walls are pre-baked: see TCB.LEVEL_BG
  shelfFull: 'assets/props/shelf.webp',      // shelf with the milk bottle (drawn until it's knocked off)
  floorA:    'assets/props/floor_a.webp',    // stone floor tiles (checker tones)
  floorB:    'assets/props/floor_b.webp',
  laserPost: 'assets/props/laser_post.webp',
  camera:    'assets/props/camera.webp',
  wallTex:   'assets/props/wall_tex.webp',   // pale-blue stone, used around the map
  decorJar:         'assets/props/jar.webp',            // bear decor: honey jar, tipped honey jar
  decorJarTipped:   'assets/props/jarTipped.webp',
  decorBush:        'assets/props/bush.webp',           // berry bush, rustled bush
  decorBushRustled: 'assets/props/bushRustled.webp',
  decorHive:        'assets/props/hive.webp',           // beehive, broken beehive
  decorHiveBroken:  'assets/props/hiveBroken.webp',
};

TCB.DECOR = {   // top-down sprites (same camera as crates/walls); scale = longest side in tiles. Mirrors tools/bake_levels.py GSPEC
  jar:         { img: 'decorJar',         scale: 0.88, ao: 0.55 },
  jarTipped:   { img: 'decorJarTipped',   scale: 1.00, ao: 0.55 },
  bush:        { img: 'decorBush',        scale: 1.00, ao: 0.22 },
  bushRustled: { img: 'decorBushRustled', scale: 1.10, ao: 0.22 },
  hive:        { img: 'decorHive',        scale: 0.90, ao: 0.55 },
  hiveBroken:  { img: 'decorHiveBroken',  scale: 1.00, ao: 0.50 },
};

/* Pre-rendered level backgrounds (floor, walls, runner, decals, crates, beds, shelves, vents, exit) made by
   work/bake.py from levels.js. `sig` is a hash of the level map: if a map is edited and no longer matches,
   the game falls back to drawing tiles in code, so a stale picture can never disagree with the real walls. */
/** Add the live version to a file address so phones fetch the new file after an update (see index.html). */
TCB.v = url => (url && window.TCB_VERSION ? url + (url.indexOf('?') < 0 ? '?' : '&') + 'v=' + encodeURIComponent(window.TCB_VERSION) : url);

TCB.LEVEL_BG = {
  'kibble-bank':         { src: 'assets/levels/kibble-bank.webp',         sig: 2674491344 },
  'bone-street':         { src: 'assets/levels/bone-street.webp',         sig: 2107828846 },
  'kennel-club':         { src: 'assets/levels/kennel-club.webp',         sig: 2587619810 },
  'syndicate-safehouse': { src: 'assets/levels/syndicate-safehouse.webp', sig: 2961714955 },
  'big-dogs-vault':      { src: 'assets/levels/big-dogs-vault.webp',      sig: 2018618805 },
};

/* Layout of assets/sprites/toshi-sheet.png: 256x256 frames, one animation per row,
   feet anchored at (128, 236). To replace the hero, keep this grid or edit the table. */
TCB.TOSHI_SHEET = {
  frame: 256, anchorX: 128, anchorY: 236,
  walkCycle: [0, 1, 3, 4],   // the walk rows hold 4 distinct poses (frames 2 and 5 repeat 1 and 4)
  stride: 46,                // world units walked per full walk cycle (a tile is 32)
  drawSize: 70,          // world units the 256px frame is drawn at (a tile is 32) -> cat ~1.35 tiles tall
  anims: {               // v2 sheet: 15 moves x 6 frames
    idle:      { row: 0,  frames: 6, fps: 8,  loop: true },   // breathe, tail flick, blink
    down:      { row: 1,  frames: 6, fps: 12, loop: true },   // sneak toward camera
    up:        { row: 2,  frames: 6, fps: 12, loop: true },   // sneak away (back view)
    left:      { row: 3,  frames: 6, fps: 12, loop: true },
    right:     { row: 4,  frames: 6, fps: 12, loop: true },
    downLeft:  { row: 5,  frames: 6, fps: 12, loop: true },
    downRight: { row: 6,  frames: 6, fps: 12, loop: true },
    upLeft:    { row: 7,  frames: 6, fps: 12, loop: true },
    upRight:   { row: 8,  frames: 6, fps: 12, loop: true },
    hideIn:    { row: 9,  from: 0, frames: 2, fps: 8 },        // step into the crate
    hidden:    { row: 9,  from: 2, frames: 2, fps: 1.5, loop: true }, // eyes peeking, blink
    hideOut:   { row: 9,  from: 4, frames: 2, fps: 8 },        // pop out
    knock:     { row: 10, frames: 6, fps: 12 },                // raise, wind-up, swing, hit, recover, settle
    coin:      { row: 11, frames: 6, fps: 10 },                // crouch, rise, pounce, snatch, happy, hop
    spotted:   { row: 12, frames: 6, fps: 10 },                // "!" jump, land, puffed shake
    caught:    { row: 13, frames: 6, fps: 8 },                 // dizzy sway, sink, sad slump (holds last frame)
    win:       { row: 14, frames: 6, fps: 8 },                 // smug wave, crouch, jump, land
  },
};

/* Title-screen Toshi animation (blink + tail wiggle), drawn over the round portrait of the title image.
   Frames are read left-to-right, top-to-bottom from titleToshiSheet. Fill this in when the sheet arrives. */
/* Flashlight-bear guard sheet (Coach's v2 sheet, made with Muse): 6 columns × 10 rows of 256×256 frames.
   Every frame is lined up: feet on y=235, head centred on x=128.
   Walk rows (6 poses each): 0 down (toward camera), 1 up, 2 left, 3 right,
                             6 down-right, 7 down-left (down-right mirrored), 8 up-left, 9 up-right.
   Row 5 = standing guard (idle loop, facing the camera).
   Row 4 = blink frames made from the standing frames' own pixels:
     [front half-closed, front closed, left half, left closed, right half, right closed].            */
TCB.BEAR_SHEET = {
  frameW: 256, frameH: 256, cols: 6,
  rows: { down: 0, up: 1, left: 2, right: 3, downRight: 6, downLeft: 7, upLeft: 8, upRight: 9 },
  idleRow: 5, idleFps: 6,
  blink: { row: 4, down: 0, left: 2, right: 4 },          // first column of each facing's [half, closed] pair
  // where the flashlight sits in each facing's frames (frame pixels) — the light beam starts here
  lens: { down: [82, 128], up: [128, 112], left: [66, 138], right: [186, 140],
          downRight: [80, 135], downLeft: [176, 135], upLeft: [78, 138], upRight: [189, 133], idle: [82, 205] },
  feetY: 235,        // where the feet sit inside a frame
  drawSize: 76,      // world units a 256 frame is drawn at (Toshi is 70); Big Dog ×1.25
  stride: 28,        // world units walked per full 6-frame cycle (≈10 frames/s at patrol speed: feet don't slide)
  // every frame is lined up on the sheet: feet on y=235, head centred on x=128 (no sideways drift while walking)
};

TCB.TITLE_TOSHI = { frameW: 512, frameH: 512, frames: 8, fps: 8 };

(function () {
  const TAU = Math.PI * 2;

  /* --- small drawing helpers ------------------------------------------- */
  function rr(ctx, x, y, w, h, r) { // rounded rectangle path
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
  function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }

  /* --- Base-blue palette (from the restyle sheet) ---------------------- */
  const PAL = {
    floorA: '#0A47D6', floorB: '#0C4FE6', paw: '#3F7DFF',
    wallTop: '#A9DFFF', wallHatch: '#8CCDF5', wallFront: '#4E9CE8', outline: '#0F1627',
    orange: '#FB8308', coin: '#FFC933', exit: '#18C97A', laser: '#FF2D45', wood: '#8B5A2B', woodDark: '#6B4320',
  };
  const hash = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0);
  function pawPrint(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ellipse(ctx, x, y + r * 0.35, r * 0.55, r * 0.45); ctx.fill();
    [[-0.62, -0.25], [-0.22, -0.62], [0.22, -0.62], [0.62, -0.25]].forEach(([dx, dy]) => { ellipse(ctx, x + dx * r, y + dy * r, r * 0.22, r * 0.27); ctx.fill(); });
  }
  function fishbone(ctx, x, y, w, color) {
    ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.beginPath();
    ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y);
    for (let i = -1; i <= 1; i++) { ctx.moveTo(x + i * w / 5, y - w / 6); ctx.lineTo(x + i * w / 5, y + w / 6); }
    ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2 - w / 8, y - w / 7); ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2 - w / 8, y + w / 7);
    ctx.stroke();
  }
  function ears(ctx, x, y, w, h, fill, up = true) {   // two little cat ears along an edge
    const d = up ? -1 : 1;
    ctx.fillStyle = fill; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
    [x + w * 0.18, x + w * 0.62].forEach(ex => {
      ctx.beginPath(); ctx.moveTo(ex, y); ctx.lineTo(ex + w * 0.1, y + d * h); ctx.lineTo(ex + w * 0.2, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  }

  /* --- placeholder TILE painters: (ctx, px, py, size, info) -------------
     info: tx, ty, openBelow, vertical, and oN/oS/oE/oW (neighbour is open floor) */
  const tiles = {};
  tiles.floor = (ctx, px, py, s, info) => {
    const fimg = TCB.Art.images[((info.tx + info.ty) & 1) ? 'floorB' : 'floorA'];
    if (fimg) { ctx.drawImage(fimg, px, py, s, s); return; }
    ctx.fillStyle = ((info.tx + info.ty) & 1) ? PAL.floorB : PAL.floorA;
    ctx.fillRect(px, py, s, s);
    const h = hash(info.tx, info.ty);
    if (h % 6 === 0) pawPrint(ctx, px + s * (0.35 + (h % 5) * 0.06), py + s * 0.5, s * 0.16, 'rgba(63,125,255,0.75)');
    else if (h % 13 === 4) fishbone(ctx, px + s / 2, py + s / 2, s * 0.5, 'rgba(63,125,255,0.7)');
  };
  tiles.wall = (ctx, px, py, s, info) => {
    ctx.fillStyle = PAL.wallTop; ctx.fillRect(px, py, s, s);
    const h = hash(info.tx, info.ty);
    if (h % 3 === 0) {                                   // light hatching ///
      ctx.strokeStyle = PAL.wallHatch; ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px + s * (0.3 + i * 0.12), py + s * 0.62); ctx.lineTo(px + s * (0.38 + i * 0.12), py + s * 0.38); ctx.stroke(); }
    }
    if (info.openBelow) {                                // front face toward the camera
      ctx.fillStyle = PAL.wallFront; ctx.fillRect(px, py + s * 0.7, s, s * 0.3);
      ctx.fillStyle = PAL.outline; ctx.fillRect(px, py + s * 0.7 - 1, s, 1.5);
    }
    ctx.fillStyle = PAL.outline;                         // outline only where the wall meets floor
    if (info.oN) ctx.fillRect(px, py, s, 2);
    if (info.oS) ctx.fillRect(px, py + s - 2, s, 2);
    if (info.oW) ctx.fillRect(px, py, 2, s);
    if (info.oE) ctx.fillRect(px + s - 2, py, 2, s);
    if (info.oS && info.oE && info.oW && !info.oN) ears(ctx, px + s * 0.1, py + s * 0.7, s * 0.8, s * 0.22, PAL.wallTop, true); // wall end = cat ears
  };
  tiles.vent = (ctx, px, py, s, info) => {               // "cat flap"
    tiles.wall(ctx, px, py, s, info);
    ctx.fillStyle = '#DDF2FF'; rr(ctx, px + 4, py + 6, s - 8, s - 10, 4); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = PAL.outline; rr(ctx, px + 8, py + 10, s - 16, s - 18, 2); ctx.fill();
    ctx.strokeStyle = '#7FC3F5'; ctx.lineWidth = 1.8;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      if (info.vertical) { const y = py + 10 + i * (s - 18) / 4; ctx.moveTo(px + 10, y); ctx.lineTo(px + s - 10, y); }
      else { const x = px + 8 + i * (s - 16) / 4; ctx.moveTo(x, py + 12); ctx.lineTo(x, py + s - 10); }
      ctx.stroke();
    }
    ears(ctx, px + 6, py + 6, s - 12, s * 0.16, '#DDF2FF', true);
  };
  tiles.box = (ctx, px, py, s, info) => {                // fish crate
    tiles.floor(ctx, px, py, s, info);
    ctx.fillStyle = 'rgba(15,22,39,0.35)'; rr(ctx, px + 5, py + 6, s - 7, s - 7, 4); ctx.fill();
    ctx.fillStyle = '#1F66F2'; rr(ctx, px + 3, py + 3, s - 7, s - 7, 4); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; rr(ctx, px + 6, py + 6, s - 13, s - 13, 3); ctx.stroke();
    const cx = px + s / 2 - 1, cy = py + s / 2 - 1;      // white fish
    ctx.fillStyle = '#fff'; ellipse(ctx, cx + 1, cy, s * 0.2, s * 0.11); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - s * 0.16, cy); ctx.lineTo(cx - s * 0.3, cy - s * 0.1); ctx.lineTo(cx - s * 0.3, cy + s * 0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1F66F2'; circle(ctx, cx + s * 0.11, cy - 1, 1.6); ctx.fill();
  };
  tiles.table = (ctx, px, py, s, info) => {              // cat bed or yarn basket (both hide spots)
    tiles.floor(ctx, px, py, s, info);
    const cx = px + s / 2, cy = py + s / 2, r = s * 0.42;
    ctx.fillStyle = 'rgba(15,22,39,0.35)'; ellipse(ctx, cx + 1, cy + 3, r, r * 0.9); ctx.fill();
    if (hash(info.tx, info.ty) % 2) {
      ctx.fillStyle = PAL.orange; circle(ctx, cx, cy, r); ctx.fill(); ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#FFE7C2'; circle(ctx, cx, cy, r * 0.66); ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
      pawPrint(ctx, cx, cy, r * 0.32, 'rgba(251,131,8,0.55)');
    } else {
      ctx.fillStyle = PAL.wood; circle(ctx, cx, cy, r); ctx.fill(); ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = PAL.woodDark; circle(ctx, cx, cy, r * 0.72); ctx.fill();
      ctx.fillStyle = '#3F7DFF'; circle(ctx, cx - r * 0.18, cy + r * 0.05, r * 0.4); ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = '#A9DFFF'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx - r * 0.18, cy + r * 0.05, r * 0.25, 0.3, 2.6); ctx.stroke();
      ctx.fillStyle = PAL.orange; circle(ctx, cx + r * 0.32, cy - r * 0.2, r * 0.26); ctx.fill(); ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.2; ctx.stroke();
    }
  };
  tiles.shelf = (ctx, px, py, s, info) => {
    tiles.wall(ctx, px, py, s, info);
    ctx.fillStyle = PAL.wood; rr(ctx, px + 3, py + 3, s - 6, s - 6, 4); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = PAL.woodDark; ctx.fillRect(px + 6, py + s * 0.66, s - 12, 3); ctx.fillRect(px + 6, py + s * 0.36, s - 12, 3);
    ctx.fillStyle = '#FFC933'; circle(ctx, px + s - 8, py + s * 0.52, 1.6); ctx.fill();
  };
  tiles.exit = (ctx, px, py, s, info) => {               // cat door
    tiles.floor(ctx, px, py, s, info);
    ears(ctx, px + 4, py + 8, s - 8, s * 0.2, PAL.exit, true);
    ctx.fillStyle = PAL.exit; rr(ctx, px + 3, py + 7, s - 6, s - 9, 6); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#0E9F5F'; rr(ctx, px + 7, py + 11, s - 14, s - 17, 4); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 0; i < 2; i++) {
      const y = py + s * 0.5 + i * 7;
      ctx.beginPath(); ctx.moveTo(px + s * 0.32, y + 3); ctx.lineTo(px + s * 0.5, y - 4); ctx.lineTo(px + s * 0.68, y + 3); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  };

  /* --- the Art API used by the game ------------------------------------ */
  TCB.Art = {
    images: {}, _bgWait: {},
    /** Map + decor signature (same djb2-xor as tools/bake_levels.py). */
    mapSig(level) {
      let s = level.map.join('\n');
      if (level.decor && level.decor.length) {
        s += '\n' + level.decor.map(d => `${d.kind}:${d.at[0]},${d.at[1]}:${d.rot || 0}:${d.flip ? 1 : 0}:${(d.ox || 0).toFixed(2)}:${(d.oy || 0).toFixed(2)}:${(d.scale || 1).toFixed(2)}`).join('|');
      }
      let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h;
    },
    /** Baked background for a level, or null. If it's still loading, `later(img)` is called when it arrives. */
    levelBackground(level, later) {
      const e = TCB.LEVEL_BG[level.id];
      if (!e || this.mapSig(level) !== e.sig) return null;
      if (this.levelBg && this.levelBg[level.id]) return this.levelBg[level.id];
      (this._bgWait[level.id] = this._bgWait[level.id] || []).push(later);
      return null;
    },
    /** Stone pattern for the area around the map (cached per context). */
    stonePattern(ctx) {
      if (!this.images.wallTex) return null;
      if (this._pat && this._patCtx === ctx) return this._pat;
      this._patCtx = ctx; this._pat = ctx.createPattern(this.images.wallTex, 'repeat'); return this._pat;
    },
    /** Non-blocking floor decoration (bear set: honey jars, berry bushes, beehives) with a soft contact shadow. */
    drawDecor(ctx, d, tile) {
      const spec = TCB.DECOR[d.kind], img = spec && this.images[spec.img];
      if (!img) return;
      const T = tile || TCB.CONFIG.TILE, cx = (d.at[0] + 0.5 + (d.ox || 0)) * T, cy = (d.at[1] + 0.5 + (d.oy || 0)) * T;
      const sc = spec.scale * (d.scale || 1) * T / Math.max(img.width, img.height), w = img.width * sc, h = img.height * sc;
      ctx.save();
      ctx.translate(cx, cy);
      // soft base shadow on the floor (AO) + short cast shadow down-right, like the walls
      ctx.fillStyle = 'rgba(3,12,52,0.30)';
      this.ellipse(ctx, T * 0.06, h * (spec.ao - 0.5 + 0.3), w * 0.50, h * 0.26); ctx.fill();
      if (d.rot) ctx.rotate(d.rot * Math.PI / 180);
      if (d.flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    },
    rr, circle, ellipse, pawPrint, PAL,

    /** Load every image listed in ASSET_PATHS, then call done(). */
    /** Load every picture behind the loading screen: sprites, props, the title and all five level pictures.
        Each one is downloaded AND unpacked (decode) before the game starts, so nothing pops in or stutters later.
        `progress(fraction)` drives the loading bar. If the level pictures are slow, the game starts anyway
        once the essentials are in (they keep loading quietly, as before). */
    load(done, progress) {
      this.levelBg = {};
      const keys = Object.keys(TCB.ASSET_PATHS).filter(k => TCB.ASSET_PATHS[k]);
      const bgIds = Object.keys(TCB.LEVEL_BG);
      const total = keys.length + bgIds.length;
      let loaded = 0, essentials = keys.length, finished = false;
      const ready = img => (img.decode ? img.decode().catch(() => {}) : Promise.resolve());
      const tick = () => { loaded++; if (progress) progress(loaded / total); };
      const finish = () => { if (!finished) { finished = true; done(); } };
      const check = () => { if (essentials === 0 && loaded >= total) finish(); };
      bgIds.forEach(id => {
        const img = new Image();
        img.onload = () => ready(img).then(() => { this.levelBg[id] = img; (this._bgWait[id] || []).forEach(f => f(img)); delete this._bgWait[id]; tick(); check(); });
        img.onerror = () => { tick(); check(); };
        img.src = TCB.v(TCB.LEVEL_BG[id].src);
      });
      if (!keys.length) { essentials = 0; check(); }
      keys.forEach(k => {
        const img = new Image();
        img.onload = () => ready(img).then(() => {
          this.images[k] = img; tick();
          if (--essentials === 0) setTimeout(finish, 6000);    // essentials in: don't wait more than 6 s for level pictures
          check();
        });
        img.onerror = () => { console.warn('[Art] could not load', TCB.ASSET_PATHS[k], '- using placeholder'); tick(); if (--essentials === 0) setTimeout(finish, 6000); check(); };
        img.src = TCB.v(TCB.ASSET_PATHS[k]);
      });
    },

    /** Draw a centred sprite image if one is loaded. Returns false if not. */
    sprite(ctx, key, x, y, size, flip) {
      const img = this.images[key];
      if (!img) return false;
      ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      ctx.restore();
      return true;
    },

    /** Draw one map tile (image if supplied, else placeholder). */
    tile(ctx, key, px, py, s, info) {
      const img = this.images[key];
      if (img) ctx.drawImage(img, px, py, s, s);
      else tiles[key](ctx, px, py, s, info || {});
    },

    /** Draw one frame of the hero sheet with the feet at (x, feetY). Returns false if no sheet. */
    /** One row of a sprite sheet as its own small canvas (made once, on first use).
        The sheets are huge (Toshi's is 1536×3840 ≈ 24 MB unpacked); drawing out of a picture that big made the
        browser re-prepare it every frame. Small row pieces stay ready, so each sprite is a cheap copy. */
    sheetRow(key, row, fh) {
      const img = this.images[key]; if (!img) return null;
      const cache = this._rows || (this._rows = {}), list = cache[key] || (cache[key] = []);
      if (list[row]) return list[row];
      const c = document.createElement('canvas'); c.width = img.width; c.height = fh;
      c.getContext('2d').drawImage(img, 0, row * fh, img.width, fh, 0, 0, img.width, fh);
      return (list[row] = c);
    },
    drawToshiFrame(ctx, anim, frame, x, feetY, size) {
      const img = this.images.toshiSheet, S = TCB.TOSHI_SHEET, a = S.anims[anim];
      if (!img || !a) return false;
      const f = (a.from || 0) + Math.max(0, Math.min(a.frames - 1, frame));
      const k = size / S.frame, src = this.sheetRow('toshiSheet', a.row, S.frame);
      ctx.drawImage(src, f * S.frame, 0, S.frame, S.frame, x - S.anchorX * k, feetY - S.anchorY * k, size, size);
      return true;
    },
    /** Frame number for an animation that has been playing for `t` seconds. */
    toshiFrameAt(anim, t, speed = 1) {
      const a = TCB.TOSHI_SHEET.anims[anim];
      const n = Math.floor(t * a.fps * speed);
      return a.loop ? n % a.frames : Math.min(n, a.frames - 1);
    },
    animLength(anim) { const a = TCB.TOSHI_SHEET.anims[anim]; return a.frames / a.fps; },

    /* ---------------- TOSHI ----------------
       o: { t, face(1|-1), moving, outfit:{hat,mask,collar} }              */
    drawToshi(ctx, x, y, r, o = {}) {
      const t = o.t || 0, outfit = o.outfit || {};
      const bob = o.moving ? Math.abs(Math.sin(t * 12)) * -2 : Math.sin(t * 2) * 0.6;
      // ground shadow (not bobbing)
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ellipse(ctx, x, y + r * 0.95, r * 0.95, r * 0.32); ctx.fill();

      if (this.images.toshi) {
        const size = r * 2.8, flip = o.face < 0;
        this.sprite(ctx, 'toshi', x, y + bob, size, flip);
        ['collar', 'mask', 'hat'].forEach(k => { if (outfit[k]) this.sprite(ctx, k, x, y + bob, size, flip); });
        return;
      }

      ctx.save();
      ctx.translate(x, y + bob);
      if (o.face < 0) ctx.scale(-1, 1);

      // tail (behind body)
      ctx.strokeStyle = '#d9701b'; ctx.lineWidth = r * 0.38; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.45);
      ctx.quadraticCurveTo(-r * 1.55, r * 0.35, -r * 1.3 + Math.sin(t * 4) * r * 0.15, -r * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#a84f0e'; ctx.lineWidth = r * 0.12;
      ctx.beginPath(); ctx.moveTo(-r * 1.42, r * 0.05); ctx.lineTo(-r * 1.18, r * 0.12); ctx.stroke();

      // ears
      const ear = (sx) => {
        ctx.fillStyle = '#f08a2a';
        ctx.beginPath(); ctx.moveTo(sx * r * 0.82, -r * 0.35); ctx.lineTo(sx * r * 0.62, -r * 1.22); ctx.lineTo(sx * r * 0.1, -r * 0.8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffb3a7';
        ctx.beginPath(); ctx.moveTo(sx * r * 0.66, -r * 0.5); ctx.lineTo(sx * r * 0.58, -r * 1.0); ctx.lineTo(sx * r * 0.28, -r * 0.78); ctx.closePath(); ctx.fill();
      };
      ear(-1); ear(1);

      // chubby body/head
      ctx.fillStyle = '#f39233'; ellipse(ctx, 0, 0, r * 1.05, r); ctx.fill();
      ctx.strokeStyle = '#b85a12'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#ffd7a8'; ellipse(ctx, r * 0.12, r * 0.45, r * 0.55, r * 0.4); ctx.fill();   // muzzle/belly
      // forehead stripes
      ctx.strokeStyle = '#c8621a'; ctx.lineWidth = r * 0.12; ctx.lineCap = 'round';
      [-0.25, 0, 0.25].forEach(dx => { ctx.beginPath(); ctx.moveTo(r * dx, -r * 0.92); ctx.lineTo(r * dx * 1.1, -r * 0.6); ctx.stroke(); });

      // bandit mask (under the eyes so the eyes show through)
      if (outfit.mask) {
        ctx.fillStyle = '#15151c'; rr(ctx, -r * 0.95, -r * 0.42, r * 1.95, r * 0.48, r * 0.22); ctx.fill();
        ctx.fillStyle = '#15151c'; ctx.beginPath(); ctx.moveTo(-r * 0.92, -r * 0.25); ctx.lineTo(-r * 1.3, -r * 0.45); ctx.lineTo(-r * 1.25, -r * 0.1); ctx.fill();
      }
      // smug half-lidded eyes
      [[-0.35, 'l'], [0.4, 'r']].forEach(([ex]) => {
        ctx.fillStyle = '#fff'; ellipse(ctx, r * ex, -r * 0.18, r * 0.22, r * 0.2); ctx.fill();
        ctx.fillStyle = '#1b1b1b'; ellipse(ctx, r * ex + r * 0.08, -r * 0.14, r * 0.09, r * 0.13); ctx.fill();
        ctx.fillStyle = outfit.mask ? '#15151c' : '#f39233';                     // heavy eyelid = attitude
        ctx.fillRect(r * ex - r * 0.25, -r * 0.42, r * 0.5, r * 0.2);
        ctx.strokeStyle = '#7a3a08'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(r * ex - r * 0.24, -r * 0.22); ctx.lineTo(r * ex + r * 0.24, -r * 0.24); ctx.stroke();
      });
      // nose + smirk
      ctx.fillStyle = '#ff7f8a'; ctx.beginPath(); ctx.moveTo(r * 0.1, r * 0.18); ctx.lineTo(r * 0.28, r * 0.18); ctx.lineTo(r * 0.19, r * 0.3); ctx.fill();
      ctx.strokeStyle = '#5a2a06'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(r * 0.02, r * 0.42); ctx.quadraticCurveTo(r * 0.25, r * 0.55, r * 0.5, r * 0.34); ctx.stroke();
      // whiskers
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1;
      [[0.6, 0.25, 1.3, 0.15], [0.6, 0.33, 1.3, 0.4], [-0.3, 0.25, -1.0, 0.15], [-0.3, 0.33, -1.0, 0.4]].forEach(w => {
        ctx.beginPath(); ctx.moveTo(r * w[0], r * w[1]); ctx.lineTo(r * w[2], r * w[3]); ctx.stroke();
      });
      // gold collar
      if (outfit.collar) {
        ctx.strokeStyle = '#ffcf3a'; ctx.lineWidth = r * 0.2;
        ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.92, Math.PI * 0.22, Math.PI * 0.78); ctx.stroke();
        ctx.fillStyle = '#ffcf3a'; circle(ctx, 0, r * 0.98, r * 0.22); ctx.fill();
        ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = '#9a6b00'; ctx.font = `bold ${r * 0.28}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('T', 0, r * 0.99);
      }
      // burglar beanie
      if (outfit.hat) {
        ctx.fillStyle = '#1d1f2e';
        ctx.beginPath(); ctx.moveTo(-r * 0.78, -r * 0.6); ctx.quadraticCurveTo(0, -r * 1.65, r * 0.78, -r * 0.6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f39233'; ctx.fillRect(-r * 0.78, -r * 0.72, r * 1.56, r * 0.16);
        ctx.fillStyle = '#1d1f2e'; circle(ctx, 0, -r * 1.25, r * 0.16); ctx.fill();
      }
      ctx.restore();
      ctx.lineCap = 'butt';
    },

    /* ---------------- DOG SYNDICATE GUARD ----------------
       o: { t, face, boss, stunned, moving }                              */
    drawDog(ctx, x, y, r, o = {}) {
      const t = o.t || 0;
      if (this.images.bearSheet) {           // bear: ground shadow sized to his feet, same style as Toshi's
        const z0 = o.boss ? 1.25 : 1, fy = y + r * 0.95;
        const z = z0 * (o.moving && !o.stunned ? 1 - Math.abs(Math.sin((o.walk || 0) * 2 * Math.PI)) * 0.08 : 1);
        this.softShadow(ctx, x, fy - 1, 22 * z, 8 * z, 0.38);
        this.softShadow(ctx, x, fy - 1, 11 * z, 3.6 * z, 0.34);   // darker contact under the feet
      } else { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ellipse(ctx, x, y + r * 0.95, r, r * 0.32); ctx.fill(); }
      const bob = o.moving ? Math.abs(Math.sin(t * 9)) * -1.5 : 0;
      if (this.images.bearSheet && this.drawBear(ctx, x, y, r, o)) {
        if (o.stunned) {      // dizzy stars around the bear's head
          const hy = this.guardHeadY(y, r, o.boss) + 8;
          ctx.fillStyle = '#ffe066'; ctx.font = `${r * 0.8}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          for (let i = 0; i < 3; i++) { const a = t * 4 + i * TAU / 3; ctx.fillText('★', x + Math.cos(a) * r, hy + Math.sin(a) * r * 0.35); }
        }
        return;
      }
      const key = o.boss && this.images.bossDog ? 'bossDog' : 'dog';
      if (this.images[key]) { this.sprite(ctx, key, x, y + bob, r * 2.8, o.face < 0); return; }

      ctx.save(); ctx.translate(x, y + bob); if (o.face < 0) ctx.scale(-1, 1);
      const fur = o.boss ? '#5b463a' : '#9a8470', dark = o.boss ? '#2f231c' : '#5a4636';
      // floppy ears
      ctx.fillStyle = dark;
      ellipse(ctx, -r * 0.85, -r * 0.1, r * 0.32, r * 0.62); ctx.fill();
      ellipse(ctx, r * 0.65, -r * 0.15, r * 0.3, r * 0.58); ctx.fill();
      // head
      ctx.fillStyle = fur; ellipse(ctx, 0, 0, r, r * 0.95); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.stroke();
      // snout
      ctx.fillStyle = '#d8c3a8'; ellipse(ctx, r * 0.35, r * 0.35, r * 0.55, r * 0.38); ctx.fill();
      ctx.fillStyle = '#151515'; ellipse(ctx, r * 0.72, r * 0.2, r * 0.18, r * 0.13); ctx.fill();
      ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(r * 0.2, r * 0.58); ctx.quadraticCurveTo(r * 0.45, r * 0.68, r * 0.7, r * 0.52); ctx.stroke();
      // syndicate sunglasses
      ctx.fillStyle = '#0c0c12';
      rr(ctx, -r * 0.55, -r * 0.42, r * 0.55, r * 0.34, r * 0.12); ctx.fill();
      rr(ctx, r * 0.08, -r * 0.42, r * 0.55, r * 0.34, r * 0.12); ctx.fill();
      ctx.fillRect(-r * 0.05, -r * 0.34, r * 0.18, r * 0.07);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-r * 0.45, -r * 0.37, r * 0.14, r * 0.07); ctx.fillRect(r * 0.18, -r * 0.37, r * 0.14, r * 0.07);
      if (o.boss) { // gold chain + fedora
        ctx.strokeStyle = '#ffcf3a'; ctx.lineWidth = r * 0.12;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.95, Math.PI * 0.25, Math.PI * 0.75); ctx.stroke();
        ctx.fillStyle = '#1a1a22'; ctx.fillRect(-r * 1.0, -r * 0.95, r * 2.0, r * 0.18);
        rr(ctx, -r * 0.6, -r * 1.45, r * 1.2, r * 0.6, r * 0.2); ctx.fill();
        ctx.fillStyle = '#c0392b'; ctx.fillRect(-r * 0.6, -r * 1.02, r * 1.2, r * 0.12);
      }
      ctx.restore();
      if (o.stunned) { // dizzy stars
        ctx.fillStyle = '#ffe066'; ctx.font = `${r * 0.8}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 3; i++) { const a = t * 4 + i * TAU / 3; ctx.fillText('★', x + Math.cos(a) * r, y - r * 1.2 + Math.sin(a) * r * 0.35); }
      }
    },

    /** Which way the bear sprite faces for an aim angle. Keeps the current facing until the aim is clearly
        (~12°) past the halfway line, so the picture never flickers between two directions mid-turn. */
    bearFacing(angle, prev) {
      const Q = Math.PI / 4;
      const centre = { right: 0, downRight: Q, down: 2 * Q, downLeft: 3 * Q, left: 4 * Q, upLeft: -3 * Q, up: -2 * Q, upRight: -Q };
      const off = f => Math.abs(Math.atan2(Math.sin(angle - centre[f]), Math.cos(angle - centre[f])));
      if (prev && centre[prev] != null && off(prev) < Q / 2 + 0.14) return prev;     // 8 directions, with a little stickiness
      return Object.keys(centre).reduce((best, f) => (off(f) < off(best) ? f : best), 'right');
    },
    /** World position of the flashlight lens for a bear standing at (x, y). */
    bearLens(x, y, r, facing, boss, moving) {
      const B = TCB.BEAR_SHEET, S = B.drawSize * (boss ? 1.25 : 1), k = S / B.frameW;
      const L = (!moving && facing === 'down' ? B.lens.idle : B.lens[facing]) || B.lens.down;
      return [x - S / 2 + L[0] * k, y + r * 0.95 - (B.feetY - L[1]) * k];
    },
    /** Flashlight bear from the sprite sheet.
        o: { facing, walk, moving, boss, stunned, t, seed }. Standing still he breathes and blinks. */
    drawBear(ctx, x, y, r, o) {
      const B = TCB.BEAR_SHEET, img = this.images.bearSheet, facing = o.facing || 'down';
      let row = B.rows[facing], col = 0;
      const S = B.drawSize * (o.boss ? 1.25 : 1), feet = y + r * 0.95, k = S / B.frameW;
      let sx = 1, sy = 1, lift = 0, tilt = 0;
      if (o.moving || o.stunned) {
        col = Math.floor((o.walk || 0) * B.cols) % B.cols;
        if (o.moving && !o.stunned) {
          // Footsteps: the sheet's side-walk frames barely move the legs, so add the weight of each step —
          // two bounces per cycle (one per foot), a squash as each foot lands and a slight side-to-side rock.
          const side = facing === 'left' || facing === 'right';
          const wave = Math.sin((o.walk || 0) * 2 * Math.PI), hump = Math.abs(wave);
          lift = hump * (side ? 2.6 : 1.2);
          sy = 1 - (1 - hump) * (side ? 0.045 : 0.02); sx = 1 + (1 - hump) * (side ? 0.03 : 0.012);
          if (side) tilt = wave * 0.06;
        }
      }
      else {
        const t = (o.t || 0) + (o.seed || 0) * 7;
        const br = Math.sin(t * 2.1);                       // slow breathing: a little taller, a little narrower
        sy = 1 + 0.012 * br; sx = 1 - 0.006 * br;
        if (facing === 'down') { row = B.idleRow; col = Math.floor(t * B.idleFps) % B.cols; }   // standing-guard loop
        // blink every ~3.2 s (each bear on its own rhythm): half → closed → half
        const p = t % 3.2;
        if (B.blink[facing] != null && p < 0.24) {
          row = B.blink.row; col = B.blink[facing] + (p >= 0.06 && p < 0.18 ? 1 : 0);
        }
      }
      ctx.save(); ctx.translate(x, feet - lift); if (tilt) ctx.rotate(tilt); ctx.scale(sx, sy);
      ctx.drawImage(this.sheetRow('bearSheet', row, B.frameH), col * B.frameW, 0, B.frameW, B.frameH, -S / 2, -B.feetY * k, S, S);
      ctx.restore();
      return true;
    },
    /** Height above the guard's centre where its status icon goes (sprite-aware). */
    guardHeadY(y, r, boss) {
      if (!this.images.bearSheet) return y - r - (boss ? 18 : 12);
      const B = TCB.BEAR_SHEET, S = B.drawSize * (boss ? 1.25 : 1), k = S / B.frameW;
      return y + r * 0.95 - (B.feetY - 40) * k - 6;      // just above the ears (the bear's head starts ~40 px into a frame)
    },

    /* ---------------- TOSHI COIN ---------------- */
    /** Soft radial blob (cached tinted sprite): feathered ground shadows, glows and dust puffs. kind = shadow | glow | dust */
    soft(ctx, kind, x, y, rx, ry, alpha) {
      const K = this._soft || (this._soft = {});
      let c = K[kind];
      if (!c) {
        const tint = { shadow: '8,16,46', glow: '255,214,110', dust: '232,222,200' }[kind] || '0,0,0';
        c = K[kind] = document.createElement('canvas'); c.width = c.height = 64;
        const q = c.getContext('2d'), g = q.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(' + tint + ',1)'); g.addColorStop(0.45, 'rgba(' + tint + ',0.55)'); g.addColorStop(1, 'rgba(' + tint + ',0)');
        q.fillStyle = g; q.fillRect(0, 0, 64, 64);
      }
      const a = ctx.globalAlpha; ctx.globalAlpha = a * alpha; ctx.drawImage(c, x - rx, y - ry, rx * 2, ry * 2); ctx.globalAlpha = a;
    },
    softShadow(ctx, x, y, rx, ry, alpha) { this.soft(ctx, 'shadow', x, y, rx, ry, alpha); },

    drawCoin(ctx, x, y, r, t = 0, noShadow) {
      const cimg = this.images.coin;
      if (cimg) {                                   // rendered coin, with the same gentle spin
        const sq = Math.abs(Math.cos(t * 2.2)) * 0.55 + 0.45, s = r * 2.5;
        ctx.save(); ctx.translate(x, y);
        if (!noShadow) this.softShadow(ctx, 1, r * 1.05, r * 1.25 * sq, r * 0.45, 0.5);
        ctx.scale(sq, 1); ctx.drawImage(cimg, -s / 2, -s / 2, s, s); ctx.restore();
        return;
      }
      const squash = Math.abs(Math.cos(t * 2.2)) * 0.65 + 0.35; // spinning
      ctx.save(); ctx.translate(x, y); ctx.scale(squash, 1);
      ctx.fillStyle = PAL.coin; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
      [-1, 1].forEach(sx => { ctx.beginPath(); ctx.moveTo(sx * r * 0.78, -r * 0.42); ctx.lineTo(sx * r * 0.58, -r * 1.18); ctx.lineTo(sx * r * 0.16, -r * 0.86); ctx.closePath(); ctx.fill(); ctx.stroke(); }); // cat ears
      circle(ctx, 0, 0, r); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFDB66'; circle(ctx, 0, 0, r * 0.72); ctx.fill();
      ctx.strokeStyle = '#D99A00'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#B87900'; ctx.font = `900 ${r * 1.05}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('T', 0, r * 0.06);
      ctx.restore();
    },

    /* ---------------- breakable on a shelf ---------------- */
    drawVase(ctx, x, y, s, broken) {      // the knockable: a milk bottle (a cat's favourite thing to push off a shelf)
      if (!broken && this.sprite(ctx, 'vase', x, y, s)) return;
      ctx.strokeStyle = PAL.outline; ctx.lineWidth = 1.4;
      if (broken) {                         // spilled milk
        ctx.fillStyle = '#fff'; ellipse(ctx, x, y + s * 0.28, s * 0.34, s * 0.12); ctx.fill(); ctx.stroke();
        circle(ctx, x + s * 0.4, y + s * 0.22, 2); ctx.fill(); circle(ctx, x - s * 0.42, y + s * 0.32, 1.6); ctx.fill();
        return;
      }
      ctx.fillStyle = '#fff'; rr(ctx, x - s * 0.15, y - s * 0.12, s * 0.3, s * 0.42, s * 0.08); ctx.fill(); ctx.stroke();
      rr(ctx, x - s * 0.08, y - s * 0.3, s * 0.16, s * 0.2, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7FC3F5'; ctx.fillRect(x - s * 0.09, y - s * 0.36, s * 0.18, s * 0.08);
      ctx.fillStyle = '#3F7DFF'; ctx.fillRect(x - s * 0.15, y + s * 0.04, s * 0.3, s * 0.1);
    },
  };
})();
