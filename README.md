# Toshi: Cat Burglar 🐱💰

A mobile-friendly 2D stealth puzzle game. The Dog Syndicate stole the Toshi treasury and locked it in vaults around the city. Toshi, the chubby orange mascot of the Toshi meme coin on Base, sneaks in to steal it back.

Plain HTML5 canvas + JavaScript. No build step, no dependencies, works offline, and runs on GitHub Pages as-is.

## Play locally

Open `index.html` in a browser. That's it.
(If your browser is fussy about local files, run `python3 -m http.server` in this folder and open http://localhost:8000.)

## Deploy to GitHub Pages

1. Create a new repository on GitHub, e.g. `toshi-cat-burglar`.
2. Upload everything in this folder to the repository root (drag and drop on github.com works, or `git push`).
3. Go to **Settings → Pages**, set **Source: Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
4. After a minute the game is live at `https://<your-username>.github.io/toshi-cat-burglar/`.

## Controls

| Action | Mobile | Desktop |
|---|---|---|
| Move | drag anywhere (floating joystick) | WASD / arrow keys |
| Sneak (Pro) | push the joystick only to the dashed ring | hold Shift |
| Hide (box / table) | HIDE button | Space or H |
| Knock (shelf) | KNOCK button | E or F |
| Squeeze (vent) | just walk in | just walk in |
| Pause | ❚❚ button | Esc or P |

## Title screen

The title is Coach's own image (`assets/ui/title-screen.jpg`), brought to life without redrawing it:
- The TOSHI logo gently "breathes" (a soft-edged copy of that part of the image scales 100–104.5%).
- Tapping Toshi's portrait once shows "Leaving the game for toshithecat.com. Tap again to go."; a second tap opens https://www.toshithecat.com/ in a new tab.
- Toshi's blink + tail wiggle: drop the sprite sheet in `assets/ui/`, set `titleToshiSheet` in `TCB.ASSET_PATHS` and its frame size/count in `TCB.TITLE_TOSHI` (js/assets.js). It loops over the portrait.
- Top-left **☰ Menu**: Profile (agent name + stats), Settings (sound effects, music), How to Play, Leaderboard (best runs on this device), Daily Challenge (one vault + goal per day, +5 coins, streaks; js/daily.js), About ("Fan-made game, not affiliated with Toshi").
- Positions of the logo, portrait and buttons on the image: `UI.TITLE_REGIONS` and `UI.TITLE_HOTSPOTS` in js/ui.js.

## Difficulty modes

Switch on the Heist Board or in the Hideout.

- **🐾 Rookie:** the classic game.
- **🔥 Pro (for adults):** guards are faster, see further and spot you quicker; lasers stay on longer; par times are 15% tighter. Plus new rules:
  - **Footsteps:** running is noisy and nearby guards come to check. Sneak by pushing the joystick only to the dashed ring, or hold **Shift**.
  - **Radio:** if a guard spots you, every guard nearby rushes to that spot and the vault goes on ALERT for 8 seconds (guards move faster).
  - **Blown cover:** hide while a guard is watching and he'll come and check your box.
  - **Security cameras:** they sweep rooms and can't be distracted. They can't catch you, but they sound the alarm.
  - Pro ratings and coin banking are tracked separately from Rookie, so you can earn coins again.

Each level's Pro-only cameras and guards live in its `pro: {}` block in `js/levels.js`; the mode settings are in `TCB.CONFIG.MODES`.

## Rules

- **Coins:** collect Toshi coins, then reach the green EXIT hatch.
- **Dogs:** stay out of their vision cones. Yellow means calm, orange means curious, red means they've seen you. They need a split second to fully spot you, so you have a moment to escape.
- **Lasers:** switch on and off on a timer, and flicker just before switching on.
- **9 lives:** getting caught costs a life and restarts the vault. Lose all 9 and progress resets to the start of the district. Coins, gadgets and outfits are kept.
- **Paws (1–3):** 🐾 escaped · 🐾 all coins · 🐾 "ghost run": under par time *and* never spotted.
- **Coins are banked** only beyond your best coin count for that vault, so replays can't be farmed.

## Project structure

```
index.html            entry point
css/style.css         menus, HUD, touch controls
js/config.js          ALL tunables: speeds, vision, detection, shop prices
js/assets.js          art registry: placeholder drawings + slots for your PNGs
js/save.js            localStorage save (key: toshi-cat-burglar-save-v1)
js/input.js           keyboard, virtual joystick, action buttons
js/audio.js           synthesized sound effects
js/levels.js          the 5 vaults (ASCII maps) + districts
js/online.js          stub for the future weekly vault challenge
js/game.js            gameplay engine (Toshi, dogs, cones, lasers, scoring)
js/ui.js              screens: title, hideout, heist board, briefing, pause, results, game over
js/main.js            boot, game loop, state machine, shop logic
assets/               put your art here (see assets/README.md)
tools/validate-levels.js   checks that levels are solvable
```

## Adding a level

1. Open `js/levels.js` and copy an existing level object to the end of `TCB.LEVELS`.
2. Draw the map with the legend at the top of the file (`#` wall, `S` start, `E` exit, `C` coin, `B` box, `T` table, `H` shelf, `V` vent).
3. Add dogs (`path` waypoints in `[column, row]`), lasers and optional hints.
4. Add the new level's index to a district in `TCB.DISTRICTS` (or start a new district).
5. Run `node tools/validate-levels.js` to check row lengths, reachability, dog paths and lasers.

## Swapping in your own art

See `assets/README.md`. In short: drop PNGs into `assets/sprites/` or `assets/tiles/`, then put the path in `TCB.ASSET_PATHS` at the top of `js/assets.js`. Anything left as `null` keeps its placeholder.

## Tuning

Everything balance-related is in `js/config.js`: Toshi's speed, dog speed and vision, how fast suspicion builds, distraction radius, smoke-bomb stun time, and shop prices.

## Roadmap (room left for)

- **Weekly vault challenge:** levels are plain JSON-able objects, so a weekly vault can be fetched from a server and played with no engine changes. See `js/online.js`.
- **More districts:** add entries to `TCB.DISTRICTS`; the heist board and the 9-lives reset already work per district.
- Music, real sprites, animations, leaderboards and wallet sign-in on Base.
