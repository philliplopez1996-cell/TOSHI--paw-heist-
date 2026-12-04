# Art guide

Every visual in the game is drawn by a placeholder function in `js/assets.js`.
To replace one with your own image:

1. Save the PNG in `assets/sprites/` (characters, items) or `assets/tiles/` (map tiles).
2. Open `js/assets.js` and set its path in `TCB.ASSET_PATHS`, e.g.
   ```js
   toshi: 'assets/sprites/toshi.png',
   ```
3. Reload the game. If the file can't be loaded, the placeholder is used and a warning appears in the console.

## Animated hero (sprite sheet)

`assets/sprites/toshi-sheet.png` holds every hero animation: 256×256 frames, one animation per row, feet anchored at (128, 236), transparent background. It was cut from Coach's brown-cat sprite sheet v2 (15 moves × 6 frames). The row/frame/speed table is `TCB.TOSHI_SHEET` at the top of `js/assets.js`:

| Row | Animation | Frames | Used when |
|---|---|---|---|
| 0 | idle | 6 | standing still |
| 1–4 | sneak down / up / left / right | 6 each | moving (plays faster when running) |
| 5–8 | sneak down-left / down-right / up-left / up-right | 6 each | moving diagonally |
| 9 | hide | 6 | 0–1 step into the crate, 2–3 peeking (loops), 4–5 pop out |
| 10 | knock | 6 | knocking a bottle off a shelf |
| 11 | coin grab | 6 | picking up a coin while standing still |
| 12 | spotted | 6 | a guard spots you |
| 13 | caught | 6 | busted |
| 14 | escape / win | 6 | reaching the exit |

To swap in a new hero, replace the PNG with the same grid, or edit the table to match your sheet.

## Sprite specs

| Key | What | Size | Notes |
|---|---|---|---|
| `toshi` | Toshi the cat | 128×128 | facing **right**, transparent background, centred; the game flips it for left |
| `hat`, `mask`, `collar` | outfit overlays | 128×128 | same framing as `toshi.png`, transparent everywhere except the item |
| `dog` | Dog Syndicate guard | 128×128 | facing right |
| `bossDog` | Big Dog (level 5) | 128×128 | facing right (drawn 30% larger) |
| `coin` | Toshi coin | 64×64 | |
| `vase` | breakable on a shelf | 64×64 | |

## Home screen images

| Key | What | Notes |
|---|---|---|
| `titleLogo` | the TOSHI wordmark | transparent PNG, wide; replaces the built-in "TOSHI" text |
| `titlePortrait` | round portrait of Toshi | square image; it's cropped to a circle |

Put them in `assets/ui/` and set the paths in `TCB.ASSET_PATHS`.

## Tile specs (64×64, fill the whole square)

| Key | Map char | Notes |
|---|---|---|
| `floor` | `.` | |
| `wall` | `#` | |
| `vent` | `V` | sits inside a wall |
| `box` | `B` | hide spot (fish crate), include floor in the image |
| `table` | `T` | hide spot (cat bed / yarn basket), include floor in the image |
| `shelf` | `H` | the milk bottle (`vase` key) is drawn on top separately |
| `exit` | `E` | a glow is added on top automatically |

Tip: the game renders at whatever size fits the screen, so higher-resolution art (e.g. 256×256 sprites) stays crisp on phones.

## Palette (Base-blue restyle)

Floor A `#0A47D6` · Floor B `#0C4FE6` · Paw print `#3F7DFF` · Wall top `#A9DFFF` · Wall front `#4E9CE8` · Outline `#0F1627` · Cat bed / PLAY orange `#FB8308` · Cat coin `#FFC933` · Exit `#18C97A` · Laser `#FF2D45` · Vision cone `#FFD62E` · Title background `#0052FE`
