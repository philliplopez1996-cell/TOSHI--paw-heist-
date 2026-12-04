/* =========================================================================
   Save system — everything persistent lives in one localStorage object.
   Bump `version` and add a migration in load() if you change the shape.
   ========================================================================= */
TCB.Save = {
  data: null,

  defaults() {
    return {
      version: 1,
      coins: 0,                                   // wallet (banked coins)
      lives: TCB.CONFIG.STARTING_LIVES,
      unlocked: 0,                                // highest unlocked level index
      best: {},                                   // levelId -> { paws, coins, time }
      gadgets: { speed: 0, distract: 0, smoke: 0 },
      outfits: { owned: {}, equipped: {} },       // e.g. owned.hat = true
      settings: { sound: true, music: true, mode: 'rookie' },   // mode: 'rookie' | 'pro'
      profile: { name: 'Agent Toshi' },
      daily: { done: null, streak: 0 },           // date (YYYY-MM-DD) of the last completed daily challenge
    };
  },

  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(TCB.CONFIG.SAVE_KEY)); } catch (e) { /* private mode etc. */ }
    const d = this.defaults();
    if (saved && typeof saved === 'object') {
      Object.assign(d, saved);
      d.gadgets = Object.assign(this.defaults().gadgets, saved.gadgets);
      d.outfits = Object.assign(this.defaults().outfits, saved.outfits);
      d.settings = Object.assign(this.defaults().settings, saved.settings);
      d.profile = Object.assign(this.defaults().profile, saved.profile);
      d.daily = Object.assign(this.defaults().daily, saved.daily);
    }
    this.data = d;
    return d;
  },

  write() {
    try { localStorage.setItem(TCB.CONFIG.SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* storage full / blocked */ }
  },

  wipe() {
    this.data = this.defaults();
    this.write();
  },
};
