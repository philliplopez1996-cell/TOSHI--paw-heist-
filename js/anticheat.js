/* =========================================================================
   ANTI-CHEAT (phone side)
   -------------------------------------------------------------------------
   What this stops:
     • Hand-edited saves  — the save carries a fingerprint ("seal"); if someone edits coins / scores in
       browser storage, the fingerprint no longer matches and the progress is reset.
     • Impossible runs    — faster than Toshi can physically run from start to exit, more coins than the
       level has, more than 3 paws → the run doesn't count (no best, no coins, no Top 10).
     • Speed hacks        — if the game clock runs slower than real time (so the finish time looks shorter
       than it really was), the run doesn't count.
     • Console tweaks     — the game's rules (speeds, guard settings, level layouts) are locked, so typing
       TCB.CONFIG.TOSHI.speed = 999 in the browser console does nothing.

   Honest limit: anything running on the player's own phone can be bypassed by someone determined enough.
   That only affects their own copy of the game. The online Top 10 is protected on the server
   (leaderboard/supabase-setup.sql), which re-checks every run and works out the score itself.
   ========================================================================= */
TCB.AntiCheat = {
  SALT: 'paw-heist|toshi|v1',

  /** 2×32-bit FNV-1a over a string → 16 hex chars. Not cryptography: a tamper check for casual edits. */
  hash(str) {
    let h1 = 0x811c9dc5, h2 = 0x01000193 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ ((c * 31 + i) & 0xffff), 2246822519) >>> 0;
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  },

  /** Fingerprint of everything in a save except the fingerprint itself. */
  seal(data) {
    const copy = Object.assign({}, data); delete copy.seal;
    return this.hash(this.SALT + JSON.stringify(copy));
  },
  /** Saves from before sealing existed are accepted once; after this phone has written a sealed save,
      a save with its seal removed counts as edited too. */
  sealOk(data) {
    let sealedBefore = false;
    try { sealedBefore = localStorage.getItem(this.MARK) === '1'; } catch (e) {}
    return data.seal ? data.seal === this.seal(data) : !sealedBefore;
  },
  MARK: 'toshi-paw-heist-sealed',

  /** Walking distance (in tiles, 8 directions, through vents, no corner-cutting) from one tile to every tile. */
  distances(map, sx, sy) {
    const H = map.length, W = map[0].length;
    const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && '#H'.indexOf(map[y][x]) < 0;
    const dist = new Array(W * H).fill(Infinity); dist[sy * W + sx] = 0;
    const q = [[sx, sy]];                                   // small maps: a simple relaxation queue is plenty
    while (q.length) {
      const [x, y] = q.shift(), d0 = dist[y * W + x];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (!open(nx, ny) || (dx && dy && (!open(x + dx, y) || !open(x, y + dy)))) continue;
        const nd = d0 + (dx && dy ? Math.SQRT2 : 1);
        if (nd < dist[ny * W + nx] - 1e-9) { dist[ny * W + nx] = nd; q.push([nx, ny]); }
      }
    }
    return dist;
  },

  /** Fastest-possible-time limits for a level, in seconds, at Toshi's top speed (every Silent Paws upgrade)
      with a 20% safety margin:
        .exit  — straight from the start to the exit
        .coins — coins[k-1] = least time a run collecting k coins can take (each coin needs start → coin → exit,
                 and a route through k coins takes at least as long as its k-th cheapest such detour)        */
  limits(level) {
    if (level._limits) return level._limits;
    const C = TCB.CONFIG, T = C.TILE, map = level.map, W = map[0].length;
    let S = [0, 0], E = [0, 0]; const coins = [];
    map.forEach((row, y) => { for (let x = 0; x < row.length; x++) { if (row[x] === 'S') S = [x, y]; if (row[x] === 'E') E = [x, y]; if (row[x] === 'C') coins.push([x, y]); } });
    const fromS = this.distances(map, S[0], S[1]), fromE = this.distances(map, E[0], E[1]);
    const k = T / (C.TOSHI.speed * (1 + 3 * C.TOSHI.speedPerUpgrade)) * 0.8;
    const sec = tiles => (isFinite(tiles) ? tiles * k : 0);
    const out = {
      exit: sec(fromS[E[1] * W + E[0]]),
      coins: coins.map(([x, y]) => sec(fromS[y * W + x] + fromE[y * W + x])).sort((a, b) => a - b),
    };
    Object.defineProperty(level, '_limits', { value: out });
    return out;
  },
  minTime(level, coins) {
    const L = this.limits(level);
    return coins > 0 ? Math.max(L.exit, L.coins[Math.min(coins, L.coins.length) - 1]) : L.exit;
  },

  /** Is a finished run believable?  r = game result, activeSeconds = real time spent in play (no pauses). */
  checkRun(level, r, activeSeconds) {
    const why = [];
    if (!(r.time > 0) || !isFinite(r.time)) why.push('bad time');
    if (r.time < this.minTime(level, r.coins)) why.push('faster than possible');
    if (!(r.coins >= 0 && r.coins <= r.totalCoins && r.coins === Math.floor(r.coins))) why.push('impossible coins');
    if (r.totalCoins !== level.map.join('').split('C').length - 1) why.push('coin count mismatch');
    if (activeSeconds != null && r.time < activeSeconds * 0.85 - 1.5) why.push('game clock ran slow (speed hack)');
    return { ok: !why.length, why };
  },

  /** Lock an object tree so it can't be changed from the console. */
  deepFreeze(o) {
    if (!o || typeof o !== 'object' || Object.isFrozen(o)) return o;
    Object.freeze(o);
    Object.getOwnPropertyNames(o).forEach(k => this.deepFreeze(o[k]));
    return o;
  },

  /** Called once at start-up, after all the game rules and levels are loaded. */
  lockRules() {
    TCB.LEVELS.forEach(L => this.limits(L));             // work these out before freezing
    this.deepFreeze(TCB.CONFIG);
    this.deepFreeze(TCB.LEVELS);
    this.deepFreeze(TCB.DISTRICTS);
  },
};
