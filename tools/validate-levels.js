#!/usr/bin/env node
/* =========================================================================
   Level validator — run after adding or editing levels:
       node tools/validate-levels.js
   Checks: row lengths, border walls, start/exit, every coin and the exit
   reachable by Toshi, dog waypoints walkable and connected, lasers valid.
   ========================================================================= */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const sandbox = { window: {}, console };
sandbox.TCB = sandbox.window.TCB = {};
vm.createContext(sandbox);
for (const f of ['js/config.js', 'js/levels.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
}
const { LEVELS } = sandbox.TCB;

const TOSHI_OK = '.SECBTV';
const DOG_OK = '.SEC';
let errors = 0;
const fail = (lvl, msg) => { errors++; console.log(`  ✗ [${lvl.id}] ${msg}`); };

function bfs(map, sx, sy, ok) {
  const h = map.length, w = map[0].length, seen = new Set([sx + ',' + sy]), q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen.has(k) || !ok.includes(map[ny][nx])) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return seen;
}

LEVELS.forEach((lvl, i) => {
  const m = lvl.map, w = m[0].length, h = m.length;
  console.log(`Level ${i + 1}: ${lvl.name} (${w}x${h})`);
  m.forEach((row, y) => { if (row.length !== w) fail(lvl, `row ${y} has length ${row.length}, expected ${w}`); });
  for (let x = 0; x < w; x++) if (m[0][x] !== '#' || m[h - 1][x] !== '#') fail(lvl, `border not closed at column ${x}`);
  for (let y = 0; y < h; y++) if (m[y][0] !== '#' || m[y][w - 1] !== '#') fail(lvl, `border not closed at row ${y}`);

  let start = null; const coins = [], exits = [];
  m.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === 'S') { if (start) fail(lvl, 'more than one S'); start = [x, y]; }
    if (c === 'C') coins.push([x, y]);
    if (c === 'E') exits.push([x, y]);
    if (!'#.SECBTHV'.includes(c)) fail(lvl, `unknown tile '${c}' at ${x},${y}`);
  }));
  if (!start) return fail(lvl, 'no start S');
  if (!exits.length) fail(lvl, 'no exit E');

  const reach = bfs(m, start[0], start[1], TOSHI_OK);
  coins.forEach(([x, y]) => { if (!reach.has(x + ',' + y)) fail(lvl, `coin at ${x},${y} unreachable`); });
  exits.forEach(([x, y]) => { if (!reach.has(x + ',' + y)) fail(lvl, `exit at ${x},${y} unreachable`); });

  const pro = lvl.pro || {};
  [...(lvl.dogs || []), ...(pro.dogs || [])].forEach((d, di) => {
    d.path.forEach(([x, y]) => { if (!DOG_OK.includes((m[y] || '')[x])) fail(lvl, `dog ${di} waypoint ${x},${y} is not dog-walkable ('${(m[y] || '')[x]}')`); });
    const r = bfs(m, d.path[0][0], d.path[0][1], DOG_OK);
    d.path.forEach(([x, y]) => { if (!r.has(x + ',' + y)) fail(lvl, `dog ${di} cannot reach waypoint ${x},${y}`); });
  });

  (lvl.lasers || []).forEach((l, li) => {
    const [ax, ay] = l.from, [bx, by] = l.to;
    if (ax !== bx && ay !== by) fail(lvl, `laser ${li} must be horizontal or vertical`);
    if (m[ay][ax] !== '#' || m[by][bx] !== '#') fail(lvl, `laser ${li} emitters must sit on walls`);
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 1; k < n; k++) {
      const x = ax + Math.sign(bx - ax) * k, y = ay + Math.sign(by - ay) * k;
      if (!TOSHI_OK.includes(m[y][x])) fail(lvl, `laser ${li} beam passes through '${m[y][x]}' at ${x},${y}`);
    }
  });

  const reserved = new Set();
  m.forEach((row, y) => [...row].forEach((c, x) => { if ('SHCBTEV'.includes(c)) reserved.add(x + ',' + y); }));
  [...(lvl.dogs || []), ...((lvl.pro || {}).dogs || [])].forEach(d => {
    const path = d.path;
    path.forEach(([x, y]) => reserved.add(x + ',' + y));
    const seq = path.length > 1 ? path.concat([path[0]]) : path;
    for (let i = 0; i < seq.length - 1; i++) {
      let [x, y] = seq[i], [tx, ty] = seq[i + 1];
      while (x !== tx || y !== ty) {
        if (x < tx) x++; else if (x > tx) x--; else if (y < ty) y++; else y--;
        reserved.add(x + ',' + y);
      }
    }
  });
  (lvl.lasers || []).forEach(l => {
    const [ax, ay] = l.from, [bx, by] = l.to, n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 0; k <= n; k++) reserved.add((ax + Math.sign(bx - ax) * k) + ',' + (ay + Math.sign(by - ay) * k));
  });
  const KINDS = { jar: 1, jarTipped: 1, bush: 1, bushRustled: 1, hive: 1, hiveBroken: 1 };
  (lvl.decor || []).forEach((d, di) => {
    if (!KINDS[d.kind]) fail(lvl, `decor ${di} has unknown kind '${d.kind}'`);
    const [x, y] = d.at || [];
    if (m[y] == null || m[y][x] !== '.') fail(lvl, `decor ${di} (${d.kind}) must sit on open floor, got '${(m[y] || '')[x]}' at ${x},${y}`);
    if (reserved.has(x + ',' + y)) fail(lvl, `decor ${di} (${d.kind}) at ${x},${y} overlaps a reserved tile (coin, hide, vent, exit, spawn, laser or guard path)`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (m[y + dy] || '')[x + dx];
      if (n && 'CSEV'.includes(n)) fail(lvl, `decor ${di} (${d.kind}) at ${x},${y} is next to '${n}' at ${x + dx},${y + dy}`);
    }
  });

  const FACE = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  (pro.cameras || []).forEach((c, ci) => {
    const [x, y] = c.at, f = FACE[c.face];
    if (!f) return fail(lvl, `pro camera ${ci} has bad face '${c.face}'`);
    if ((m[y] || '')[x] !== '#') fail(lvl, `pro camera ${ci} must be mounted on a wall (${x},${y})`);
    if (!TOSHI_OK.includes((m[y + f[1]] || '')[x + f[0]])) fail(lvl, `pro camera ${ci} faces into a non-walkable tile`);
  });

  console.log(`  ${coins.length} coins, ${(lvl.dogs || []).length} dogs, ${(lvl.lasers || []).length} lasers, par ${lvl.par}s · Pro: +${(pro.cameras || []).length} cameras, +${(pro.dogs || []).length} dogs`);
});

console.log(errors ? `\n${errors} problem(s) found.` : '\nAll levels OK ✓');
process.exit(errors ? 1 : 0);
