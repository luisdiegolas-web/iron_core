# Sprite mapping

Which image in `Resources/` draws which game object. The code side of this table is `SPRITES` in `sprites.js`; keep the two in sync.

## Sprites (`Resources/Sprites/`)

| Object | Key in `SPRITES` | File | Drawn size | Art faces | Drawn by |
|---|---|---|---|---|---|
| Player turret (cockpit) | `playerTurret` | `Symmetrical Red Sci-Fi Turret Core.png` | 46.1×46.1 px | Up | `drawCockpit()` in `game.js` |
| Player base (chassis), walk cycle | `playerBase` | `base_move_sheet_v02.png` (sheet) | 69.9×69.9 px per frame | Up | `drawBase()` in `game.js` |

### Sprite sheets

| Key | Grid | Frame size | Play order (`col,row`) | Rest pose | Plays |
|---|---|---|---|---|---|
| `playerBase` | 4 columns × 2 rows | 512×512 px | 0,0 → 1,0 → 2,0 → 3,0 → 0,1 → 1,1 → 2,1 → 3,1, then loops | 0,0 (idle) | At 12 fps while a move key is held; snaps to 0,0 on release |

### Not used

| File | Notes |
|---|---|
| `Crimson Vanguard Quadruped Chassis.png` | Earlier single-image base, replaced by `base_move_sheet_v02.png`. |
| `base_move_sheet.png` | Earlier version of the walk-cycle sheet, replaced by `base_move_sheet_v02.png`. |
| `Crimson Vanguard Walker Joint Map.png` | Reference art for the walker's joints; not drawn in the game. |

## Floor tiles (`Resources/Tiles/`)

Floor tiles aren't in `SPRITES`: they're listed once for every level in `levels/tiles.js` (`TILES`), each room's CSV grid places them, and `floor.js` draws them. See `docs/room-creation.md`. Every tile below is in `TILES`, so all of them are available in the room editor.

A capital letter is the tile at 2×2 and the same letter in lowercase is it at 1×1.

| File | Size | Chars (2×2 / 1×1) | Placed in the sandbox room |
|---|---|---|---|
| `01_coolant_walkway_512.png` | 512×512 | `A` / `a` | No |
| `02_maintenance_hatch_512.png` | 512×512 | `B` / `b` | No |
| `03_glass_floor_512.png` | 512×512 | `C` / `c` | No |
| `04_armored_floor_512.png` | 512×512 | `D` / `d`, and `.` (default, 2×2) | `.`: most of the floor |
| `05_metal_grating_512.png` | 512×512 | `E` / `e` | `E`: one 4×2 patch |
| `06_simple_armored_floor_512.png` | 512×512 | `F` / `f` | No (calmer version of 04) |
| `07_simple_maintenance_hatch_512.png` | 512×512 | `G` / `g` | No |
| `08_simple_grating_512.png` | 512×512 | `H` / `h` | `h`: left by the crates (`x`) |
| `09_simple_glass_floor_512.png` | 512×512 | `I` / `i` | No |
| `10_simple_coolant_floor_512.png` | 512×512 | `J` / `j` | No |

### Hole tiles

Transparent in the middle; what shows through is the level's deep layer (see Backgrounds). In `TILES`, open shafts have a `trigger` collider with `action: "fall"` whose `rect` is the middle of the pit (`[0.4, 0.4, 0.6, 0.6]`); guardrail shafts have an `impassable` collider (blocks walking, not shots).

| File | Size | Kind | Chars (2×2 / 1×1) | Placed in the sandbox room |
|---|---|---|---|---|
| `01_rounded_shaft_512.png` | 512×512 | Open (rim only) | `K` / `k` | `K`: the open shaft, and left by the tough crates (`y`) |
| `02_reinforced_shaft_512.png` | 512×512 | Open | `L` / `l` | No |
| `03_thin_shaft_512.png` | 512×512 | Open | `M` / `m` | No |
| `04_vented_shaft_512.png` | 512×512 | Open | `N` / `n` | No |
| `05_angular_shaft_512.png` | 512×512 | Open | `P` / `p` | No |
| `guardrail_open_shaft_01_512.png` | 512×512 | Bordered (guardrail) | `Q` / `q` | `Q`: the guardrail shaft |
| `guardrail_open_shaft_02_512.png` … `_05_512.png` | 512×512 | Bordered | `R`–`U` / `r`–`u` | No |

### Originals

The 1254×1254 files are the originals: the five Spanish-named floors, `06`–`10`
without `_512`, and `guardrail_open_shaft_01`–`05` without `_512`. The `_512` copies
were made from them (high-quality bicubic, transparency kept). The game uses only the
`_512` files. The guardrail originals' frames are about 99% opaque (alpha 251–253), and
some corners are partly transparent.

## Backgrounds (`Resources/Backgrounds/`)

Deep layer images: each level picks one in `level.js` (`deep`), and `floor.js` draws it under the floor, darkened and blurred, so it shows through the holes.

| File | Size | Used by |
|---|---|---|
| `deep_coolant_pipes.jpg` | 1774×887, 91 KB | Sandbox `deep` (darken 0, blur 0: the dimming is in the image) |
| `Dimmed Industrial Coolant Network.png` | 1774×887, 1.4 MB | The original of `deep_coolant_pipes.jpg`; not loaded by the game |
| `Industrial Blue-Pipe Coolant Network.png` | 1774×887, 2 MB | The bright version, kept as an original; not used (it needs darken 0.45, blur 1 to look like the dimmed one) |

## Objects still drawn with shapes

| Object | Shape | Drawn by |
|---|---|---|
| Enemy (Grunt) | Red circle, radius 22 | `drawEnemy()` in `enemy.js` |
| Solid wall | Gray box | `drawWalls()` in `walls.js` |
| Breakable wall | Brown crate with cracks | `drawWalls()` in `walls.js` |
| Shots and effects | Glow, trail, sparks, flashes | `drawShots()` in `shots.js` |

## Adding a sprite

1. Put the PNG (transparent background) in `Resources/Sprites/`.
2. Add an entry to `SPRITES` in `sprites.js`:
   - `file`: the file name.
   - `size`: drawn width and height in px of one frame, including its transparent margin.
   - `rotation`: extra radians so the art lines up with the object. Game angle 0 points right, so art drawn facing up needs `Math.PI / 2`.
   - For a sprite sheet, also `cols` and `rows` (grid of equal-size frames), `frames` (play order as `[col, row]` pairs, with the rest pose first) and `fps`.
3. In the object's draw function, call `drawSprite(SPRITES.<key>, tint, frame)` after translating and rotating to the object, and keep the shape as a fallback with `spriteReady()`.
   - `tint` is optional, `{ color, alpha }` drawn over the sprite (e.g. for a hit flash), or `null`.
   - `frame` is an index into `frames`. `spriteFrameAt(sprite, seconds)` picks it from how long the animation has been playing (0 seconds gives the rest pose).
4. Add a row to the tables above.

## Notes

- **Player base:** frames are 512 px squares with the body centered. The idle frame's visible art, legs included, is 356×403 px. At 69.9 px per frame (55 × 512 / 403), its taller side matches the 55 px collision square (`CONFIG.baseSize`). Mid-stride frames are up to 450 px tall, so the legs reach a few px past the collider while walking. If you change `baseSize`, set the size to `baseSize × 512 / 403`. The animation clock is `player.walkTime`. While the player is hit (`player.hitTimer`), the sprite gets a red tint.
- **Player turret:** the nose tip is 560 px above the center of the 1254 px image, so at 46.1 px it lands 20.6 px from the center. That's `CONFIG.cockpitLength`, where shots come out. If you change the turret size, change `cockpitLength` to match (560 / 1254 × size). The muzzle flash (`SHOT.muzzleFlashSize`, 9.75) and recoil (`SHOT.recoil`, 2.4) are scaled to the turret.
- Sprites are visual only. Collision still uses the shapes (the base square, the enemy circle, the wall boxes).
