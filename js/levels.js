/* =========================================================================
   LEVELS  —  add a vault by copying one of the objects below
   -------------------------------------------------------------------------
   MAP LEGEND (one character = one tile, every row the same length,
               surround the map with walls)
     #  wall                    .  floor
     S  Toshi's start (exactly one)
     E  exit hatch (at least one)
     C  Toshi coin
     B  box   (hide spot)       T  table (hide spot)
     H  shelf with a breakable — stand next to it and KNOCK to distract dogs
     V  vent  — only Toshi fits; dogs can't pass or see into it

   DECOR  { kind: 'jar'|'jarTipped'|'bush'|'bushRustled'|'hive'|'hiveBroken', at:[x,y], rot?: degrees, flip?: true,
            ox?, oy?, scale? }
          Non-blocking floor decorations (bear set: honey jars, berry bushes, beehives; tipped / rustled / broken
          variants are just for life). Drawn in list order
          (later on top) so stacks and clusters read correctly. ox/oy are tile offsets
          from the tile centre; scale is a size multiplier. They do not change collision
          or pathing. Keep them off coins, vents, lasers, the exit, hide spots, Toshi's
          start and the tiles guards walk.

   DOGS   { path: [[x,y], ...] }        tile coordinates, x = column, y = row
          optional: speed, range (tiles), fov (deg), wait (s),
                    loop:false (ping-pong instead of loop),
                    face:'left'|'right'|'up'|'down' (for single-point guards),
                    sweep (radians to look around), boss:true
          A dog with a single point is a stationary guard that looks around.

   LASERS { from:[x,y], to:[x,y], on: s, off: s, phase: s }
          from/to are the WALL tiles holding the emitters (same row or column).
          The beam covers the tiles between them.

   HINTS  { at:[x,y], r: tiles, text }  shows a banner when Toshi gets close.

   par  = target time in seconds for the 3rd paw (together with "unseen").

   PRO    { cameras: [...], dogs: [...] }   extra challenge used only in Pro mode.
          camera: { at:[x,y], face:'up'|'down'|'left'|'right', sweep, speed, range, fov, phase }
          `at` is the WALL tile it is mounted on; it looks into the room it faces.
          Cameras can't catch Toshi, but they sound the alarm and every guard rushes over.

   After editing, run:  node tools/validate-levels.js
   ========================================================================= */

TCB.DISTRICTS = [
  { id: 'downtown', name: 'Downtown', levels: [0, 1, 2, 3, 4] },
  // { id: 'docks', name: 'The Docks', levels: [5, 6, 7, 8, 9] },   <- room to grow
];

TCB.LEVELS = [
  /* ---------------------------------------------------------- 1-1 */
  {
    id: 'kibble-bank',
    name: 'Kibble Bank Lobby',
    par: 45,
    brief: 'A sleepy little bank branch. One lazy guard. Perfect for warming up those paws.',
    map: [
      '####################',
      '#S.................#',
      '#..C.....#.....C...#',
      '#........#.........#',
      '#..C.....#....B....#',
      '#..................#',
      '#....C...#.....C...#',
      '#........#.........#',
      '#........#....C..E.#',
      '#........#.........#',
      '####################',
    ],
    dogs: [
      { path: [[12, 3], [16, 3], [16, 6], [12, 6]], speed: 42, range: 3.5, wait: 1.2 },
    ],
    lasers: [],
    pro: {
      cameras: [{ at: [19, 2], face: 'left', sweep: 1.0, speed: 0.5 }],
    },
    decor: [                                                              // bear set: honey jars, berry bushes, beehives
      { kind: 'bush',      at: [18, 1], ox: 0.04, oy: -0.04, rot: 2 },
      { kind: 'jar',       at: [11, 1], oy: -0.04, rot: 7, flip: true },
      { kind: 'hive',      at: [1, 9], ox: -0.04, oy: 0.04, rot: -6 },
      { kind: 'jar',       at: [8, 9], ox: 0.04, oy: 0.04, rot: 4, flip: true },
      { kind: 'jarTipped', at: [18, 3], ox: 0.04, rot: 10 },
      { kind: 'bushRustled', at: [1, 3], ox: -0.04, rot: -136 },
    ],
    hints: [
      { at: [1, 1], r: 2.5, text: 'Drag anywhere to move (WASD / arrow keys on desktop).', textDesktop: 'Use WASD or arrow keys to move.' },
      { at: [3, 2], r: 1.6, text: 'Grab every Toshi coin — they count toward your paw rating.' },
      { at: [9, 5], r: 1.6, text: 'Guard dog ahead! Stay out of the yellow vision cone.' },
      { at: [14, 4], r: 1.3, text: 'Stand in a box and tap HIDE (Space) to vanish. Move to pop out.' },
      { at: [17, 8], r: 2.5, text: 'Stand on the green VAULT to crack it, then escape back to START!' },
    ],
  },

  /* ---------------------------------------------------------- 1-2 */
  {
    id: 'bone-street',
    name: 'Bone Street Savings',
    par: 60,
    brief: 'A guard is parked right by the door. Make some noise elsewhere — and look for a way he can\'t follow.',
    map: [
      '######################',
      '#S...#.......#.......#',
      '#....#..C....#..C..C.#',
      '#.C..H.......#.......#',
      '#....#...........B...#',
      '#....#.......#.......#',
      '#............#####V###',
      '#....#.......#..C.C..#',
      '##V###.......#.......#',
      '#C..C#...C...V......E#',
      '#....#.......#.......#',
      '#...T#.......#.......#',
      '######################',
    ],
    dogs: [
      { path: [[9, 6]], face: 'left', range: 5, sweep: 0.5 },              // door guard
      { path: [[14, 3], [20, 3]], speed: 50, range: 4.5, wait: 1.2 },
    ],
    lasers: [],
    pro: {
      cameras: [{ at: [21, 2], face: 'left', sweep: 0.7 }],
    },
    decor: [                                                              // bear set: honey jars, berry bushes, beehives
      { kind: 'bush',      at: [20, 1], ox: 0.04, oy: -0.04, rot: -137 },
      { kind: 'hive',      at: [6, 11], ox: -0.04, oy: 0.04, rot: -7, flip: true },
      { kind: 'jarTipped', at: [12, 8], ox: 0.04, rot: 4 },
      { kind: 'bushRustled', at: [1, 7], ox: -0.04, oy: 0.04, rot: -178 },
      { kind: 'jar',       at: [3, 11], oy: 0.04, rot: -3 },
      { kind: 'hive',      at: [15, 5], oy: 0.04, rot: 2, flip: true },
      { kind: 'bush',      at: [14, 11], ox: -0.04, oy: 0.04, rot: 131 },
    ],
    hints: [
      { at: [4, 3], r: 1.4, text: 'Shelf! Tap KNOCK (E) to push the honey jar off. Nearby dogs will go sniff it out.' },
      { at: [2, 7], r: 1.3, text: 'That grate is a vent. SQUEEZE through — dogs can\'t follow or see you inside.' },
      { at: [12, 9], r: 1.5, text: 'Another vent… where does this one lead?' },
    ],
  },

  /* ---------------------------------------------------------- 1-3 */
  {
    id: 'kennel-club',
    name: 'The Kennel Club Vault',
    par: 85,
    brief: 'Laser tripwires protect the vault wing. Watch them blink — then go.',
    map: [
      '########################',
      '#S.....#...........#...#',
      '#...C..#..C.....C..#.C.#',
      '#......V...........#...#',
      '#......#...B...T...#...#',
      '###.####...........#...#',
      '#.....##...C....C..#...#',
      '#.C...........B........#',
      '#.....##...........#...#',
      '########....C......#.C.#',
      '#.....#............#...#',
      '#.C..........T.....#...#',
      '#..C..#............#..E#',
      '########################',
    ],
    dogs: [
      { path: [[9, 2], [17, 2], [17, 8], [9, 8]], speed: 55, range: 5 },
      { path: [[7, 10], [18, 10]], speed: 60, range: 4.5, wait: 0.8 },
      { path: [[21, 1], [21, 8]], speed: 45, range: 4, wait: 1.4 },
    ],
    lasers: [
      { from: [2, 5],  to: [4, 5],  on: 1.6, off: 1.6 },
      { from: [19, 6], to: [19, 8], on: 2.0, off: 1.4, phase: 0.8 },
      { from: [19, 10], to: [23, 10], on: 1.4, off: 1.8 },
      { from: [6, 10], to: [6, 12], on: 1.5, off: 1.5, phase: 0.7 },
    ],
    pro: {
      cameras: [{ at: [23, 3], face: 'left', sweep: 0.5, phase: 2 }],   // vault wing only (a hall camera made Pro 1-3 unbeatable in testing)
    },
    decor: [                                                              // bear set: honey jars, berry bushes, beehives
      { kind: 'bush',      at: [6, 1], ox: 0.04, oy: -0.04, rot: 119 },
      { kind: 'bushRustled', at: [1, 4], ox: -0.04, oy: 0.04, rot: 100 },
      { kind: 'hive',      at: [8, 1], ox: -0.04, oy: -0.04, rot: 4 },
      { kind: 'jarTipped', at: [18, 5], ox: 0.04, flip: true },
      { kind: 'jar',       at: [13, 7], rot: -4 },
      { kind: 'jar',       at: [7, 12], ox: -0.04, oy: 0.04, rot: -6, flip: true },
      { kind: 'hive',      at: [18, 12], ox: 0.04, oy: 0.04, rot: -4 },
    ],
    hints: [
      { at: [3, 4], r: 1.5, text: 'Laser tripwire! Beams flicker right before they switch back on.' },
    ],
  },

  /* ---------------------------------------------------------- 1-4 */
  {
    id: 'syndicate-safehouse',
    name: 'Syndicate Safehouse',
    par: 105,
    brief: 'Two guards circle the outer hallway in opposite directions. The loot is in the rooms. Don\'t linger in the open.',
    map: [
      '########################',
      '#S.........C..........C#',
      '#.####V#######V#######.#',
      '#.#C....#......#...C.#.#',
      '#.#.....#..CC..#..B..#.#',
      '#.#..T..H......#.....#.#',
      '#.#.....#......#.....#.#',
      '#......................#',
      '#.#.....#......#.....#.#',
      '#.#..C..#......#..T..#.#',
      '#.#.....#..CC..#.....#.#',
      '#.#B....#......#...C.#.#',
      '#.####V#######V#######.#',
      '#C..........C.........E#',
      '########################',
    ],
    dogs: [
      { path: [[22, 1], [22, 13], [1, 13], [1, 1]], speed: 68, range: 5, wait: 0.3 },   // clockwise
      { path: [[1, 13], [22, 13], [22, 1], [1, 1]], speed: 60, range: 5, wait: 0.3 },   // counter-clockwise
      { path: [[10, 5], [13, 5], [13, 9], [10, 9]], speed: 45, range: 4 },
      { path: [[17, 3], [17, 11]], speed: 50, range: 4.5, wait: 1.2 },
    ],
    lasers: [
      { from: [8, 6],  to: [8, 8],  on: 1.4, off: 1.6 },
      { from: [15, 6], to: [15, 8], on: 1.4, off: 1.6, phase: 1.5 },
    ],
    pro: {
      cameras: [{ at: [0, 7], face: 'right', sweep: 0.8, speed: 0.5 }, { at: [23, 7], face: 'left', sweep: 0.8, speed: 0.5, phase: 3 }],
    },
    decor: [                                                              // bear set: honey jars, berry bushes, beehives
      { kind: 'bush',      at: [7, 3], ox: 0.04, oy: -0.04, rot: 99 },
      { kind: 'hive',      at: [9, 3], ox: -0.04, oy: -0.04, rot: -7, flip: true },
      { kind: 'jarTipped', at: [14, 4], ox: 0.04, rot: 6 },
      { kind: 'jar',       at: [18, 5], flip: true },
      { kind: 'bushRustled', at: [7, 11], ox: 0.04, oy: 0.04, rot: 134 },
      { kind: 'bush',      at: [9, 11], ox: -0.04, oy: 0.04, rot: 130 },
      { kind: 'hive',      at: [16, 11], ox: -0.04, oy: 0.04, rot: -1 },
    ],
    hints: [
      { at: [1, 1], r: 1.5, text: 'Two hallway guards. Duck into a vent or a room — fast!' },
    ],
  },

  /* ---------------------------------------------------------- 1-5 */
  {
    id: 'big-dogs-vault',
    name: 'Big Dog\'s Mega Vault',
    par: 150,
    brief: 'The Syndicate boss keeps the biggest stash in his private office. Lasers everywhere. Big Dog himself on patrol. This is the big one.',
    map: [
      '############################',
      '#.C...#.......C.......#...E#',
      '#.....#...............#.C..#',
      '#..B..V.......T.......V....#',
      '#.....#..........C....#....#',
      '###.###########.####H##....#',
      '#.....#.....C.......C.#....#',
      '#..C.....B.......B....#....#',
      '#.....#......C.............#',
      '#######...T......T....#.C..#',
      '#######...............#....#',
      '##############.########....#',
      '#.....#C..............#....#',
      '#S...........C.............#',
      '#..C..#..............C#.C..#',
      '#.B...######################',
      '############################',
    ],
    dogs: [
      { path: [[25, 6], [25, 13], [23, 13], [23, 6]], speed: 45, range: 5, fov: 80, wait: 1.2, boss: true },
      { path: [[8, 2], [20, 2]], speed: 55, range: 5, wait: 1.0 },
      { path: [[7, 6], [21, 6]], speed: 65, range: 4.5, wait: 0.8 },
      { path: [[8, 10], [20, 10], [20, 8], [8, 8]], speed: 55, range: 4.5 },
    ],
    lasers: [
      { from: [11, 11], to: [11, 15], on: 1.5, off: 1.5 },
      { from: [17, 11], to: [17, 15], on: 1.5, off: 1.5, phase: 1.5 },
      { from: [20, 11], to: [20, 15], on: 1.0, off: 1.2, phase: 0.5 },
      { from: [22, 7],  to: [22, 9],  on: 1.0, off: 2.0 },
      { from: [22, 11], to: [27, 11], on: 2.0, off: 1.5, phase: 0.3 },
      { from: [22, 5],  to: [27, 5],  on: 1.5, off: 2.0, phase: 1.0 },
    ],
    pro: {
      cameras: [{ at: [27, 2], face: 'left', sweep: 0.6 }],             // office only (a gallery camera over the one kennel door was unfair)
      dogs: [{ path: [[1, 6], [5, 6], [5, 8], [1, 8]], speed: 45, range: 3.5 }],
    },
    decor: [                                                              // bear set: honey jars, berry bushes, beehives
      { kind: 'bush',      at: [5, 1], ox: 0.04, oy: -0.04 },
      { kind: 'hive',      at: [7, 1], ox: -0.04, oy: -0.04, rot: 1, flip: true },
      { kind: 'jarTipped', at: [13, 4], oy: 0.04, rot: -5 },
      { kind: 'bush',      at: [21, 1], ox: 0.04, oy: -0.04, rot: 150 },
      { kind: 'hiveBroken', at: [26, 3], ox: 0.04, rot: -3, scale: 1.25 },
      { kind: 'jar',       at: [1, 15], ox: -0.04, oy: 0.04, rot: 2, flip: true },
      { kind: 'bushRustled', at: [8, 14], oy: 0.04, rot: 39 },
    ],
    hints: [
      { at: [1, 13], r: 1.5, text: 'Big Dog\'s office is in the top-right. Rumor says a vent leads straight in…' },
    ],
  },
];
