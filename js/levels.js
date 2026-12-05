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

   DECOR  { kind: 'plant'|'bone'|'hydrant', at:[x,y], rot?: degrees, flip?: true,
            ox?, oy?, scale? }
          Non-blocking floor decorations (plant, bone or hydrant). Drawn in list order
          (later on top) so stacks and clusters read correctly. ox/oy are tile offsets
          from the tile centre; scale is a size multiplier. They do not change collision
          or pathing. Keep them off coins, vents, lasers, the exit, hide spots, Toshi's
          start and the tiles guards walk. (Fish skeletons were removed — the guards
          are becoming bears.)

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
    decor: [                                                              // lobby clusters: plants in corners, hydrant + bone in the open room
      { kind: 'plant',   at: [1, 9],  ox: 0.14, oy: -0.12, scale: 1.02, rot: -4 },
      { kind: 'plant',   at: [2, 9],  ox: -0.05, oy: -0.08, scale: 0.82, rot: 6, flip: true },
      { kind: 'plant',   at: [18, 1], ox: -0.16, oy: 0.18, rot: 3 },
      { kind: 'hydrant', at: [18, 5], ox: -0.14, oy: 0.06 },
      { kind: 'bone',    at: [18, 5], ox: -0.22, oy: 0.32, scale: 0.88, rot: 28 },
    ],
    hints: [
      { at: [1, 1], r: 2.5, text: 'Drag anywhere to move (WASD / arrow keys on desktop).', textDesktop: 'Use WASD or arrow keys to move.' },
      { at: [3, 2], r: 1.6, text: 'Grab every Toshi coin — they count toward your paw rating.' },
      { at: [9, 5], r: 1.6, text: 'Guard dog ahead! Stay out of the yellow vision cone.' },
      { at: [14, 4], r: 1.3, text: 'Stand in a box and tap HIDE (Space) to vanish. Move to pop out.' },
      { at: [17, 8], r: 2.5, text: 'The green hatch is the EXIT. Escape!' },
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
    decor: [                                                              // Bone Street: plant in the corner, hydrant + bone pile in the big room
      { kind: 'plant',   at: [20, 1],  ox: -0.16, oy: 0.16 },
      { kind: 'plant',   at: [1, 11],  ox: 0.16, oy: -0.10, scale: 0.92, rot: -3 },
      { kind: 'hydrant', at: [6, 11],  ox: 0.14, oy: -0.08 },
      { kind: 'bone',    at: [6, 11],  ox: 0.08, oy: 0.30, scale: 0.95, rot: -18 },
      { kind: 'bone',    at: [6, 11],  ox: 0.32, oy: 0.22, scale: 0.78, rot: 40, flip: true },
      { kind: 'bone',    at: [18, 11], ox: 0, oy: -0.10, rot: -24, scale: 0.92 },
    ],
    hints: [
      { at: [4, 3], r: 1.4, text: 'Shelf! Tap KNOCK (E) to push the milk bottle off. Nearby dogs will go sniff it out.' },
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
    decor: [
      { kind: 'plant',   at: [6, 1],   ox: -0.08, oy: 0.16, rot: -2 },
      { kind: 'plant',   at: [5, 1],   ox: 0.12, oy: 0.18, scale: 0.80, rot: 8, flip: true },
      { kind: 'plant',   at: [1, 4],   ox: 0.16, oy: -0.06, scale: 0.92, rot: 4 },
      { kind: 'hydrant', at: [18, 12], ox: -0.06, oy: -0.10 },
      { kind: 'bone',    at: [18, 12], ox: 0.18, oy: 0.22, scale: 0.86, rot: 22 },
      { kind: 'bone',    at: [8, 12],  ox: 0, oy: -0.10, rot: -24 },
      { kind: 'bone',    at: [8, 12],  ox: 0.26, oy: 0.06, scale: 0.80, rot: 32, flip: true },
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
    decor: [                                                              // rooms only — the outer hall is a guard path
      { kind: 'plant',   at: [7, 3],  ox: -0.08, oy: 0.14, rot: -3 },
      { kind: 'plant',   at: [5, 3],  ox: 0.10, oy: 0.16, scale: 0.80, rot: 7, flip: true },
      { kind: 'plant',   at: [7, 11], ox: -0.10, oy: -0.12, scale: 0.92, rot: 3 },
      { kind: 'hydrant', at: [20, 6], ox: -0.14 },
      { kind: 'bone',    at: [20, 6], ox: -0.20, oy: 0.30, scale: 0.84, rot: 26 },
      { kind: 'bone',    at: [9, 3],  ox: 0.10, oy: 0.14, rot: -20, scale: 0.92 },
      { kind: 'bone',    at: [9, 3],  ox: 0.32, oy: 0.22, scale: 0.74, rot: 38, flip: true },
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
    decor: [                                                              // vault: hydrant + bone piles, a plant in the office corner
      { kind: 'hydrant', at: [7, 1],   oy: 0.18 },
      { kind: 'bone',    at: [7, 1],   ox: 0.22, oy: 0.32, scale: 0.90, rot: -16 },
      { kind: 'bone',    at: [7, 1],   ox: -0.16, oy: 0.28, scale: 0.76, rot: 34, flip: true },
      { kind: 'bone',    at: [21, 1],  ox: -0.08, oy: 0.16, rot: -18, scale: 0.92 },
      { kind: 'bone',    at: [21, 1],  ox: 0.18, oy: 0.24, scale: 0.74, rot: 30, flip: true },
      { kind: 'hydrant', at: [26, 4],  ox: -0.14, oy: -0.10, flip: true },
      { kind: 'bone',    at: [26, 4],  ox: -0.18, oy: 0.28, scale: 0.80, rot: 18 },
      { kind: 'bone',    at: [5, 15],  ox: -0.06, oy: -0.08, rot: -22, scale: 0.95 },
      { kind: 'bone',    at: [5, 15],  ox: 0.20, oy: 0.06, rot: 28, scale: 0.76, flip: true },
      { kind: 'plant',   at: [26, 14], ox: -0.16, oy: -0.12, scale: 0.95, rot: 4 },
    ],
    hints: [
      { at: [1, 13], r: 1.5, text: 'Big Dog\'s office is in the top-right. Rumor says a vent leads straight in…' },
    ],
  },
];
