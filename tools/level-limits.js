// Prints each level's anti-cheat limits as SQL rows for leaderboard/supabase-setup.sql.
// Run after changing a level: node tools/level-limits.js   (then paste the rows into the SQL file)
const fs = require('fs'), path = require('path');
global.window = global; global.TCB = {};
for (const f of ['config', 'levels', 'anticheat']) eval(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'));
const M = TCB.CONFIG.MODES, rows = [];
for (const L of TCB.LEVELS) {
  const lim = TCB.AntiCheat.limits(L);
  for (const mode of ['rookie', 'pro'])
    rows.push(`  ('${L.id}', '${mode}', ${lim.coins.length}, ${lim.exit.toFixed(2)}, array[${lim.coins.map(c => c.toFixed(2)).join(', ')}]::real[], ${(L.par * (mode === 'pro' ? M.pro.parMul : 1)).toFixed(2)}, ${mode === 'pro' ? 1.5 : 1})`);
}
console.log(rows.join(',\n'));
