# iron_core

A dual-stick browser game on a 2D canvas: WASD drives a square base, the mouse aims a triangle cockpit, and left click shoots. Plain HTML/CSS/JS with no build step and no dependencies.

## Run
- Serve the folder: `python -m http.server 8080` (also the `robokill` entry in `.claude/launch.json`), then open `http://localhost:8080`.
- Opening `index.html` straight from disk isn't supported; always use the server.

## How the scripts fit together
- These are classic `<script>` tags, not modules, so every top-level name is a global shared across files.
- **Load order (in `index.html`) matters:** `config.js` → `sprites.js` → `game.js` → `shots.js` → `walls.js` → `floor.js` → `holes.js` → `levels/tiles.js` → each level's `level.js` then its `room-<id>.js` files → `pathfinding.js` → `enemy.js`.
- **The room editor (`editor.html`) loads** `config.js` → `walls.js` → `floor.js` → `levels/tiles.js` and the same level files → `editor.js`. So `config.js`, `walls.js` and `floor.js` must not touch game-only globals (`ctx`, `player`, the game's DOM) at load time.
  - Code may call another file's functions while running (inside functions).
  - Code must not use them at load time (top-level statements), unless that file is earlier in the order.
- The loop starts on the window `load` event (bottom of `game.js`), after every script has loaded. The first `resetGame()` runs there too.

## Where things live
- `sprites.js`: the `SPRITES` registry (image file, drawn size, rotation per object), plus `spriteReady()` and `drawSprite()`. Images live in `Resources/`, and `Resources/SPRITES.md` documents which sprite goes on which object; keep it in sync with `SPRITES`.
- `config.js`: `CONFIG` (player size, grid size, the frame size in cells, `startLevel`), shared by the game and the editor.
- `game.js`: canvas setup, input, the player (`player.stats`: hp/speed/armor), `takeDamage()`, player death and `resetGame()`, the main `update()`/`render()` loop, and the HUD and dev-bar stats.
- `shots.js`: firing and shot visuals (glow, trail, muzzle flash, sparks). Tuning is in `SHOT`, including `damage`.
- `walls.js`: the `LEVELS` registry; tile lookups (`tileSpec()`, `tileSize()`, `tileHas()`, `becomesChar()`); the checks (`tileProblems()`, `levelProblems()`, `parseRoom()` / `roomGridProblems()`, which return messages); the live room (`liveRoom` and `liveRotation`, copies of the parsed CSV grid that change as breakable tiles are destroyed); building what collides from it (`roomColliders()`, `buildColliders()`): `walls` (stop shots, solid or breakable), `barriers` (impassable only, guardrails) and triggers; `destroyWall()` (cells turn into `becomes`); segment-vs-box and circle-vs-box collision, and debris (`spawnDebris()`).
- `levels/tiles.js`: the master tile list (`TILES`), shared by every level and edited by hand: each tile's image, `size`, and optional `collider` (`rect`, `attributes`, `action`), plus `hp`/`becomes` for breakable ones.
- `levels/<level>/`: `level.js` registers the level in `LEVELS` with its name, start room, map and `deep` layer. Each room is `room-<id>.js`: one CSV grid of tile characters with optional rotations (`K90`), where `<id>` is the room's character in the map. Each file needs a `<script>` tag in both `index.html` and `editor.html`. `levels/sandbox/` is the single-room testing sandbox; `CONFIG.startLevel` picks the level. How to create levels and rooms: `docs/room-creation.md` (the `room-creation` skill).
- `floor.js`: the floor art and the deep layer under it. Loads tile images from `Resources/Tiles/` and deep images from `Resources/Backgrounds/`; `renderFloor(grid, dpr)` draws a room grid (`{ chars, rot }`, tiles turned per cell), `renderDeep(level, dpr)` the level's `deep` image (darkened, blurred), and `renderRoomBase()` both together (used by the game and the editor). The game draws its floor once into a cache (`floorCache`) and redraws it only when the room is rebuilt, a breakable tile is destroyed, a tile loads, or the pixel density changes (`invalidateFloor()`, which also calls `floorListeners`).
- `holes.js`: `triggers` (every trigger collider) and `openHoles` (triggers with action `fall`: touching one means falling), filled by `buildColliders()`; plus the fall helpers used by the player and enemies.
- `pathfinding.js`: the flow field over the 48px grid, rebuilt from `walls` and both kinds of hole every frame, plus `hasClearPath()` line-of-sight.
- `enemy.js`: `ENEMY_TYPES` (data per type), one enemy at a time, spawn/death/respawn, chase AI, melee attack, and the Start/Stop and Respawn controls.
- `index.html` / `style.css`: the page is top dev bar (help, debug readout, Room editor link) | the game frame, centered | bottom dev bar (enemy stats, Start/Respawn). The frame holds the canvas (the arena) and the HUD panel on its right (player stats). The dev bars are tooling and sit outside the frame.
- `editor.html` / `editor.css` / `editor.js`: the room editor. Paints a room's grid from the `TILES` palette, with rotation (R) and a collider overlay (rendered room, matrix, live problems), and downloads `room-<id>.js`. Edits stay in the page until downloaded; it doesn't edit `levels/tiles.js`.

## Design rules
- **Design decisions** (platform, frame and HUD layout, rooms, hosting, and what's still open) are logged in `docs/design-decisions.md`. The `design-decisions` skill reads it before design work and records new decisions there.
- **Enemy behavior comes from the type's `attack`:** `"melee"` chases the player; anything else stays still (meant for ranged enemies later).
- **Movement is separate:** `"ground"` follows the flow field and collides with walls; `"flying"` (planned) heads straight at the player and ignores walls.
- **Enemy attributes** live in `type.stats` (`maxHp`, `damage`, `speed`). Each enemy gets its own copy in `enemy.stats`, so always read and change `enemy.stats`, never the type.
- **Collision comes from tile colliders** (`levels/tiles.js`): `impassable` blocks walking, `block_shots` stops shots, `breakable` tiles have `hp` and turn into `becomes`, and `trigger` tiles do their `action`. Only `fall` is implemented (open holes): the player falls on touching one; shots fly over; enemies route around harmful triggers and never walk into an open hole, but knockback can drop them in. Nothing reads image pixels at runtime (the game must work opened from disk).
- **All damage to the player goes through `takeDamage()`**, which applies armor as a percentage (capped at 90%).
- **A room is one CSV grid of tiles.** A cell is a tile character plus an optional rotation (`K`, `K90`); a 2×2 tile starts where it's written (its upper-left cell is its anchor, `tileAnchors()`), and that cell's rotation turns its art and collider. Read tiles with `tileSpec()` / `tileHas()`, and read the room being played from `liveRoom` / `liveRotation`, never the room file. Capital letters are 2×2 tiles and lowercase letters 1×1 (`tileProblems()` warns otherwise).
- **Walls stay aligned to the 48px grid** (`CONFIG.gridSize`); pathfinding depends on it. They come from the room matrix (24×12 characters); a wrong size or unknown character logs a console warning.
- **The game frame is a fixed size and isn't scaled.** It's the arena (`CONFIG.arenaCols` × `arenaRows`, 24×12 cells = 1152×576) plus the HUD (`CONFIG.hudCols`, 4 cells = 192px) on the right. `game.js` passes these sizes to the CSS as `--arena-w`, `--arena-h` and `--hud-w`. The window size doesn't affect the game; a window smaller than the frame scrolls.
- **The room's border is made of wall objects** inside the arena, not extra space around it. Doors are 2 cells wide.
- **The HUD shows player info only.** Enemy and debug info goes in the dev bars.
- **Any player death goes through `resetGame()`**, which leaves enemies stopped.
- **Debug keys:** K (take 20 damage), R (restore HP), B (rebuild the room from its file, restoring destroyed tiles), G (toggle grid lines), P (toggle respawn).

## Testing
- There's no test suite. Changes are checked in the Browser pane with frame-stepped tests and screenshots.
- **The pane pauses `requestAnimationFrame` while it isn't being painted.**
  - To step the game deterministically, swap in a no-op: `window.__realUpdate = update; window.update = () => {}`.
  - Then call `__realUpdate(1/60)` in a loop.
  - Restore `window.update = __realUpdate` when done.
- A screenshot forces a paint, and that paint lets real frames run. Pause the loop before setting up a frozen frame.
- **The dev server lets the browser cache scripts,** so `location.reload()` can keep running old code. Refresh the cache first: `for (const f of [...]) await fetch(f, {cache: 'reload'})`, then reload.

## Git
- Remote: `https://luisdiegolas-web@github.com/luisdiegolas-web/iron_core.git`. The username in the URL makes Git Credential Manager use the personal GitHub account, not the work account that's also saved on this machine.
- This repo has its own commit identity (`luisdiegolas@gmail.com`) in its local Git config. Don't change it, and don't touch the global Git config.
- Commit and push only when asked.
