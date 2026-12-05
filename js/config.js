/* =========================================================================
   Toshi: Paw Heist — global config & tunables
   -------------------------------------------------------------------------
   Everything you might want to balance lives here, so you never have to
   dig through game code to make dogs faster or gadgets cheaper.
   ========================================================================= */
window.TCB = window.TCB || {};

TCB.CONFIG = {
  TILE: 32,                 // world units per tile (art is scaled to this)
  MIN_TILE_PX: 27,          // smallest on-screen tile size; below this the camera follows Toshi
  TILES_ACROSS_PHONE: 11,   // on narrow screens, zoom so roughly this many tiles fit across
  HUD_HEIGHT: 54,           // screen px reserved at the top for the HUD
  STARTING_LIVES: 9,
  SAVE_KEY: 'toshi-cat-burglar-save-v1',   // (old internal name kept on purpose: changing it would wipe everyone's saves)

  TOSHI: {
    radius: 11,             // collision radius (world units)
    speed: 112,             // base sneak speed (world units / second)
    speedPerUpgrade: 0.12,  // +12% per "Silent Paws" level
    coinPickup: 18,         // pickup distance
  },

  DOG: {
    radius: 13,
    speed: 55,              // default patrol speed (each dog can override)
    turnRate: 4.5,          // radians / second
    fov: 70,                // default vision cone angle (degrees)
    range: 5,               // default vision range (tiles)
    wait: 1.0,              // pause at each waypoint (seconds)
    sweep: 0.6,             // how far they look left/right while waiting (radians)
    investigateSpeedMul: 1.4,
    searchTime: 2.5,        // seconds spent sniffing around a noise
    touchDistance: 22,      // bumping into a dog = caught
  },

  DETECT: {
    fastFill: 0.22,         // seconds to fully spot Toshi when he is right in front
    slowFill: 0.7,          // ...and at the edge of the cone
    decay: 0.7,             // suspicion lost per second when out of sight
    spottedAt: 0.35,        // suspicion that counts as "spotted" for scoring
    investigateAt: 0.2,     // suspicion that makes a dog come and check
    closeSense: 0.85,       // tiles: dogs sense you this close even from behind
  },

  // Bear-set props (from each level's decor list): bushes hide Toshi, honey jars are thrown, hives release bees
  HONEY: {
    pickRange: 1.25,        // tiles: how close Toshi must be to grab a jar / use a hive
    throwRange: 5,          // tiles: how far a jar flies (stops short of walls)
    flight: 0.45,           // seconds in the air
    radius: 7,              // tiles: bears within this range smell the honey and go for it
    lick: 3.5,              // seconds a bear stands licking (flashlight off, can't spot Toshi)
  },
  BEES: {
    radius: 6,              // tiles: bears within this range get chased by the swarm
    panic: 4,               // seconds they run around in a panic (can't see, can't catch)
    panicSpeedMul: 1.6,
  },
  BUSH: { range: 0.8 },     // tiles from a bush's centre where HIDE works

  DISTRACT: {
    radius: 7,              // tiles: dogs within this range hear a knock
    radiusPerUpgrade: 2,
    searchPerUpgrade: 1.5,  // extra seconds dogs stay distracted per "Loud Yarn" level
    interactRange: 1.6,     // tiles: how close Toshi must be to a shelf
  },

  /* ---------------- Difficulty modes ----------------
     Rookie = the original game. Pro = harder, more strategic rules for adults.
     Each level can also add Pro-only cameras/guards in its `pro: {}` block (levels.js). */
  MODES: {
    rookie: {
      name: 'Rookie', icon: '🐾',
      desc: 'The classic heist. Learn the ropes.',
      dogSpeed: 1, dogRange: 1, fovBonus: 0, fillMul: 1, decayMul: 1, closeSense: 0.85,
      laserOffMul: 1, parMul: 1,
      noise: false, alarm: false, seenHide: false, extras: false,
    },
    pro: {
      name: 'Pro', icon: '🔥',
      desc: 'Faster, sharper guards. Running is noisy. Guards radio each other. Cameras.',
      dogSpeed: 1.15, dogRange: 1.15, fovBonus: 10, fillMul: 0.82, decayMul: 0.75, closeSense: 1.2,
      laserOffMul: 0.8, parMul: 0.85,
      noise: true,      // running makes footsteps dogs can hear (sneak = half-push joystick / hold Shift)
      alarm: true,      // when spotted, every guard in radio range rushes to the spot
      seenHide: true,   // hide while a guard is watching and he'll come check your box
      extras: true,     // use each level's pro.cameras and pro.dogs
    },
  },

  NOISE: {
    runThreshold: 0.72,     // joystick push (0..1) above this = running = noisy
    sneakMag: 0.55,         // what Shift (sneak key) caps keyboard movement to
    radius: 3,              // tiles a footstep carries
    wallMul: 0.5,           // ...halved through walls
    stepEvery: 0.38,        // seconds between footsteps while running
    hearCooldown: 2.5,      // a dog won't re-react to steps for this long
  },

  ALARM: { duration: 8, radioRadius: 12, speedMul: 1.25 },

  // fill = seconds in view before the alarm (a quick dash through a cone is allowed); radio = tiles a camera alarm reaches
  CAMERA: { range: 5.5, fov: 50, sweep: 0.75, speed: 0.6, fill: 1.1, cooldown: 4, radio: 9 },

  SMOKE: { stunTime: 3, graceTime: 1.2 },
  LASER: { warnTime: 0.45 }, // beams flicker this long before switching on

  /* ---------------- Hideout shop ---------------- */
  SHOP: {
    gadgets: [
      { id: 'speed',    icon: '🐾', name: 'Silent Paws',  desc: 'Sneak 12% faster per level.',                     prices: [10, 20, 35] },
      { id: 'distract', icon: '🧶', name: 'Loud Yarn',    desc: 'Knocks reach further and keep dogs busy longer.', prices: [12, 25] },
      { id: 'smoke',    icon: '💨', name: 'Smoke Bomb',   desc: 'One free escape when spotted. Holds up to 3.',    price: 8, consumable: true, max: 3 },
    ],
    outfits: [
      { id: 'hat',    icon: '🧢', name: 'Burglar Beanie', desc: 'Classic heist headwear.',      price: 10 },
      { id: 'mask',   icon: '🦝', name: 'Bandit Mask',    desc: 'Nobody will ever know.',       price: 15 },
      { id: 'collar', icon: '📿', name: 'Gold Collar',    desc: 'With a solid Toshi coin tag.', price: 25 },
    ],
  },
};
