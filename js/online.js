/* =========================================================================
   ONLINE — placeholder for the future "Weekly Vault Challenge"
   -------------------------------------------------------------------------
   Nothing here runs yet. The idea:
     1. A server (or a JSON file on GitHub / IPFS) publishes one level per week
        in exactly the same format as the objects in js/levels.js.
     2. getWeeklyVault() fetches it; the game plays it like any other level.
     3. submitRun() posts the result (time, coins, paws) to a leaderboard —
        optionally signed by a Base wallet so scores are tied to holders.
   Because levels are plain JSON-able objects, no game code needs to change:
       const lvl = await TCB.Online.getWeeklyVault();
       if (lvl) App.playCustomLevel(lvl);
   ========================================================================= */
TCB.Online = {
  enabled: false,
  WEEKLY_URL: null,          // e.g. 'https://your-domain/weekly-vault.json'

  getWeeklyVault() {          // promise-based (no async/await, for older Safari)
    if (!this.enabled || !this.WEEKLY_URL) return Promise.resolve(null);
    return fetch(this.WEEKLY_URL, { cache: 'no-store' }).then(res => (res.ok ? res.json() : null));
  },

  submitRun(/* { levelId, time, coins, paws, wallet } */) {
    // TODO: POST to leaderboard API
    return Promise.resolve({ ok: false, reason: 'not implemented' });
  },
};
