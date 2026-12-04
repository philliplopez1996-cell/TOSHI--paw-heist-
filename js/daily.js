/* =========================================================================
   DAILY CHALLENGE — one vault + goal per day, the same for everyone on that date.
   Beat the goal once per day for a coin reward; consecutive days build a streak.
   (Local for now; the future online version can fetch the day's challenge instead.)
   ========================================================================= */
TCB.Daily = {
  REWARD: 5,
  GOALS: {
    allCoins: { text: 'Escape with every coin',               check: (r) => r.coins === r.totalCoins },
    ghost:    { text: 'Ghost run: never spotted, under par',  check: (r) => !r.spotted && r.time <= r.par },
    speedy:   { text: 'Escape in under 75% of par time',      check: (r) => r.time <= r.par * 0.75 },
  },
  dateKey(d = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  },
  hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; },
  /** Today's challenge, picked from the vaults this player has unlocked. */
  today(save) {
    const date = this.dateKey(), h = this.hash('toshi-' + date);
    const pool = []; for (let i = 0; i <= Math.min(save.unlocked, TCB.LEVELS.length - 1); i++) pool.push(i);
    const level = pool[h % pool.length];
    const mode = (h >>> 4) % 3 === 0 ? 'pro' : 'rookie';
    const goalKey = Object.keys(this.GOALS)[(h >>> 8) % 3];
    return { date, level, mode, goalKey, goal: this.GOALS[goalKey], done: save.daily.done === date, streak: save.daily.streak };
  },
  /** Called after a daily-challenge run is won. Returns { met, reward }. */
  complete(save, result) {
    const ch = this.today(save);
    const met = ch.goal.check(result);
    if (!met || ch.done) return { met, reward: 0 };
    const y = new Date(); y.setDate(y.getDate() - 1);
    save.daily.streak = save.daily.done === this.dateKey(y) ? save.daily.streak + 1 : 1;
    save.daily.done = ch.date;
    save.coins += this.REWARD;
    return { met: true, reward: this.REWARD };
  },
};
