/* =========================================================================
   ONLINE — world Top 10 leaderboard (Supabase) + future "Weekly Vault"
   -------------------------------------------------------------------------
   Leaderboard setup (once):
     1. Create a free Supabase project, open SQL Editor and run
        leaderboard/supabase-setup.sql.
     2. Paste the Project URL and the public "anon"/publishable key below.
   Until both are filled in, the Leaderboard screen just says the online
   board isn't switched on, and the game works exactly as before.

   Every heist is checked by the server (start ticket + finish), which works out the score itself — the
   phone can't just send a big number. Setup: leaderboard/supabase-setup.sql.
   Score = sum of a player's best score on every vault (Rookie + Pro):
     1000 for escaping + 100 per coin + 500 per paw
     + 20 per second under par, × 1.5 on Pro.
   Plain fetch + promises only (no async/await) so older Safari can run it.
   ========================================================================= */
TCB.Online = {
  SUPABASE_URL: '',          // e.g. 'https://abcdefghijkl.supabase.co'
  SUPABASE_KEY: '',          // the public anon / publishable key (safe to ship)

  enabled() { return !!(this.SUPABASE_URL && this.SUPABASE_KEY); },

  /** Score for one vault run (from the saved best paws/coins/time). */
  heistScore(level, best, pro) {
    if (!best || !best.paws) return 0;
    const par = level.par * (pro ? TCB.CONFIG.MODES.pro.parMul : 1);
    const timeBonus = best.time == null ? 0 : Math.max(0, Math.round((par - best.time) * 20));
    const raw = 1000 + best.coins * 100 + best.paws * 500 + timeBonus;
    return Math.round(raw * (pro ? 1.5 : 1));
  },

  /** A player's total score across every vault and both modes. */
  totalScore(save) {
    let total = 0;
    TCB.LEVELS.forEach(L => {
      total += this.heistScore(L, save.best[L.id], false);
      total += this.heistScore(L, save.best[L.id + '@pro'], true);
    });
    return total;
  },

  /** Random id that identifies this phone's player (never shown to anyone). */
  playerId(save) {
    if (!save.profile.id) {
      const b = new Uint8Array(16);
      (window.crypto || window.msCrypto).getRandomValues(b);
      b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
      const h = Array.prototype.map.call(b, x => (x + 0x100).toString(16).slice(1)).join('');
      save.profile.id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
      TCB.Save.write();
    }
    return save.profile.id;
  },

  rpc(fn, body) {
    const ctrl = window.AbortController ? new AbortController() : null;
    const timer = ctrl && setTimeout(() => ctrl.abort(), 8000);
    return fetch(`${this.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: this.SUPABASE_KEY, Authorization: `Bearer ${this.SUPABASE_KEY}` },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined,
    }).then(res => {
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.status === 204 ? null : res.json();
    }, err => { if (timer) clearTimeout(timer); throw err; });
  },

  /** Ask the server for a ticket when a heist starts. The server notes the start time, so a run can't be
      finished faster than real time allows. Returns a promise of the ticket id (or null when offline). */
  startRun(levelId, mode) {
    if (!this.enabled()) return Promise.resolve(null);
    const save = TCB.Save.data;
    return this.rpc('toshi_start_run', { p_id: this.playerId(save), p_level: levelId, p_mode: mode })
      .then(id => id || null, () => null);
  },

  /** Report a finished heist. The phone only sends what happened (time, coins, spotted) — the server checks it
      against the level's limits and its own clock, works out the paws and score itself, and keeps the best. */
  finishRun(ticket, save, r) {
    if (!this.enabled() || !ticket) return Promise.resolve(false);
    return Promise.resolve(ticket).then(id => {
      if (!id) return false;
      return this.rpc('toshi_finish_run', {
        p_run: id, p_id: this.playerId(save), p_name: save.profile.name,
        p_time: Math.round(r.time * 100) / 100, p_coins: r.coins, p_spotted: !!r.spotted,
      }).then(() => true, () => false);
    });
  },

  /** Update the player's name on the board (score untouched). */
  rename(save) {
    if (!this.enabled() || !save.profile.id) return Promise.resolve(false);
    return this.rpc('toshi_rename', { p_id: save.profile.id, p_name: save.profile.name }).then(() => true, () => false);
  },

  /** Top 10 rows [{ rank, name, score, is_you }] (+ your own row if you're lower). */
  top10(save) {
    if (!this.enabled()) return Promise.reject(new Error('off'));
    return this.rpc('toshi_top10', { p_id: save.profile.id || null });
  },

  // ---- future: Weekly Vault Challenge (a level JSON published once a week) ----
  WEEKLY_URL: null,
  getWeeklyVault() {
    if (!this.WEEKLY_URL) return Promise.resolve(null);
    return fetch(this.WEEKLY_URL, { cache: 'no-store' }).then(res => (res.ok ? res.json() : null));
  },
};
