# Design decisions

The decision log for iron_core: what was chosen, why, and what else was considered.
Code-level rules (load order, damage through `takeDamage()`, and so on) live in
`CLAUDE.md`; this file records the *choices* behind the game's shape.

**Status:** **Decided** is in effect. **Deferred** was discussed and parked on purpose.
**Open** still needs a decision; ask before picking one.

When a decision changes, edit its entry (keep the old choice under "Previously") rather
than adding a contradicting one.

---

## D1. Platform: desktop browser only (for now)

**Status:** Decided, 2026-11-28

- The game targets desktop browsers with keyboard and mouse.
- Tablets and phones are deferred; see [Deferred: tablet and phone support](#deferred-tablet-and-phone-support).

**Why:** keeps the frame, HUD and input simple while the game takes shape.

## D2. Game frame: fixed 1344×576, not scaled

**Status:** Decided, 2026-11-28

- One fixed-size frame holds the play area and the HUD.
  - **Arena (play area):** 24×12 cells = 1152×576 px.
  - **HUD:** 4×12 cells = 192×576 px, on the **right** of the arena.
  - **Total:** 28×12 cells = 1344×576 px (7:3).
- Cells are 48 px (`CONFIG.gridSize`). The sizes are set in `CONFIG`
  (`arenaCols`, `arenaRows`, `hudCols`).
- **The frame isn't scaled.** It's drawn 1:1 and centered in the window. A window
  smaller than the frame scrolls.
- The window size never affects the game: resizing doesn't reset or rebuild anything.
- The canvas still matches the screen's pixel density (high-DPI screens, browser zoom).

**Why:**
- Background art needs a known, fixed size to be drawn for.
- Before this, the arena was "whatever the window left over", so a resize rebuilt the
  level and the same level looked different on different screens.
- 7:3 suits a maximized desktop browser window, which is about 2:1 after the tabs and
  address bar.

**Alternatives considered:**
- 1440×810 frame (30×15-cell play area + 90 px HUD strip): bigger rooms.
- 1920×1080 frame (40×20 cells + 120 px HUD): too small on anything but big screens.
- Scaling the frame evenly to fit the window: possible later; it would need the mouse
  position divided by the scale and sprite art at about 2× its drawn size to stay sharp.

## D3. Room border and doors

**Status:** Decided, 2026-11-28

- The 24×12 arena is the whole room. Its border is made of **wall objects** inside it,
  not extra space around the frame.
- **Doors are 2 cells wide.** With even cell counts (24×12) no single cell sits in the
  middle of a wall, so a centered door spans the 2 middle cells.

The sandbox room (`levels/sandbox/room-A.js`) has border walls on all four sides.

## D4. HUD shows player info only

**Status:** Decided, 2026-11-28

- The HUD panel (inside the frame) shows the player's stats: HP bar, speed, armor.
- Enemy stats are development info and go in the dev bar, not the HUD.
- Later the HUD can hold things like the weapon and ammo.

## D5. Dev tools stay outside the frame

**Status:** Decided, 2026-11-28

- **Top dev bar:** key help and the debug readout.
- **Bottom dev bar:** enemy stats, the Start/Stop button and the Respawn toggle.
- Neither is part of the game frame; both can be removed or hidden for a release
  without touching the frame.

## D6. Aiming works outside the arena

**Status:** Decided, 2026-11-28

- The mouse is tracked over the whole window, so the turret keeps following the cursor
  when it's over the HUD or outside the frame.

## D7. Hosting: GitHub Pages

**Status:** Decided, live (checked 2026-11-30)

- The game is static files with relative paths, so it runs on GitHub Pages as is.
- Pages deploys from **`main` / `(root)`** (repo **Settings → Pages**). The game is at
  `https://luisdiegolas-web.github.io/iron_core/`, and every push to `main` updates it.
  Anything pushed is public right away.
- File names are case-sensitive on Pages (not on Windows): keep sprite names in
  `sprites.js` matching the files exactly.
- Pages on a private repo needs a paid plan, and the site is public either way.

## D8. Custom domain

**Status:** Open (no custom domain, checked 2026-11-30)

- Any domain you own can point at Pages; GitHub doesn't provide one.
- **Subdomain** (for example `play.yourname.com`): a `CNAME` record to
  `luisdiegolas-web.github.io`.
- **Whole domain:** `A` records to `185.199.108.153`, `185.199.109.153`,
  `185.199.110.153`, `185.199.111.153` (optionally `AAAA` to
  `2606:50c0:8000::153` … `2606:50c0:8003::153`), plus a `www` CNAME.
- Then set it in **Settings → Pages → Custom domain**, enforce HTTPS, and verify the
  domain in the account settings so nobody else can claim it.
- Use a personal domain, not one tied to a work account.

## D9. Public repository

**Status:** Decided (the repo is public)

- Public means anyone can read, download and fork. Only the owner and invited
  collaborators can push; outside changes arrive as pull requests that need merging.
- Worth doing: two-factor authentication on the account, restrict or turn off the wiki
  (public wikis are editable by any GitHub user by default), and optionally a ruleset on
  `main` that blocks force-pushes and deletion.
- Review pull requests before merging, especially anything under `.github/workflows/`.

## D10. License

**Status:** Open (no `LICENSE` file, checked 2026-11-30)

- No `LICENSE` file means "all rights reserved": people can view and fork on GitHub but
  have no right to reuse the code or art.
- Add a license only if reuse should be allowed. The art in `Resources/` may need
  different terms from the code.

## D11. Room layers: painted deep layer, tiled floor

**Status:** Decided, 2026-11-28

- A room is drawn in layers, bottom to top:
  1. **Deep background:** what lies below the room, seen through holes in the floor.
     **Painted** (one 1152×576 image), and reusable across rooms since it doesn't
     depend on the walls.
  2. **Floor:** where the robots walk. **Tiled** on the 48 px grid, so it follows each
     room's holes.
  3. Wall objects (D3), then actors and effects.
- Art is drawn 1:1 (D2), so make it at 2× for high-density screens: 2304×1152 for the
  deep layer, 96 px for floor tiles.
- **Floor tiles** (decided 2026-11-29):
  - Tiles are defined once for every level in `levels/tiles.js` (D17), with images in
    `Resources/Tiles/`. Each room's grid says which tile every cell draws, and can turn
    it (D13). `.` is the default tile.
  - **Each tile sets its own `size`** (called `dimension` until 2026-12-11): how many
    cells per side one tile image covers. Where a tile starts is set in D13.
  - The tiles in use are the 512×512 ones, mostly at size 2 (96 px). The master list
    has every tile, so all of them are available in the room editor (D16).
  - The debug grid lines are hidden by default; **G** shows them over the floor.
- **Deep layer** (decided 2026-11-30):
  - **One painted image per level**, set in `level.js` as
    `deep: { file, darken, blur }`, with files in `Resources/Backgrounds/`. It's drawn
    to cover the arena, under the floor, so it shows through every hole.
  - **It's darkened and blurred in code** so it reads as far below, and so the depth
    can be tuned without editing the image: `darken` (0–1, black laid over it, default
    0.45) and `blur` (px, default 0).
  - **Dimming can be painted into the image instead** (decided 2026-11-30): then
    `darken` and `blur` are 0. The sandbox does this: `deep_coolant_pipes.jpg` is made
    from a dimmed painting of blue coolant pipes, which keeps its cyan lights glowing
    (code darkening dims everything evenly) and needs no canvas blur (older Safari
    ignores it). Measured, the dimmed image matches what darken 0.45 + blur 1 made of
    the bright one. **Previously:** the bright painting with darken 0.45, blur 1.
  - The image is 1774×887: below the 2× size suggested above but above 1:1, so it's
    sharp on normal screens and slightly soft on high-density ones. It's drawn as a
    side view of a pipe wall; through the small shaft openings that doesn't show.
  - The room editor shows it too.

**Why:** holes (D12) change the floor's shape from room to room, which tiles handle
naturally; the deep layer is independent of the layout, so a painted image costs little.

**Alternatives considered:** one painted image per room for the floor (looks better, but
must be repainted for every layout); a tiled deep layer. For tile size: one tile per
48 px cell (the 512 px art shrinks about 10× and its heavy frames make a busy
checkerboard); one dimension per level instead of per tile (simpler, but every tile the
same size).

**Still open:**
- Painted decals over the floor tiles (stains, panels, cables) to break up repetition.
- An overhead layer drawn above the actors (pipes, beams, catwalks).
- How to sell depth without a camera: a slight shift of the deep layer opposite to the
  player (fake parallax, which needs the image a little bigger than the arena, or drawn
  enlarged), and visible floor thickness and shadows at hole edges. (Darkening and
  blurring are in.)
- A per-room `deep` override, if rooms in one level need different depths.
- The HUD panel (192×576) needs its own background art.

## D12. Holes in the floor

**Status:** Decided, 2026-11-28

- Floors can have holes that show the deep layer. There are two kinds:
  - **Open hole** (no border): ground units can walk into it. The player falls and dies.
  - **Bordered hole**: the border blocks ground movement, like a wall, so it can't be
    crossed.
- Holes are cells of the room matrix (D13), aligned to the grid like walls.

**Details:**
- **An open hole is a tile whose collider is a `trigger` with action `"fall"`**
  (decided 2026-12-11, D17). **A guardrail shaft is a tile with an `impassable`
  collider** (a barrier: blocks walking, not shots). There's no separate hole layer or
  hole setting, so nothing has to match.
  **Previously:** a hole was a logic cell (`o` / `O`) that needed matching shaft art in
  a separate art layer (2026-11-30); before that, a floor tile with a `hole` setting
  (2026-11-29).
- **Falling happens on touch:** any overlap between the player's base and an open hole
  kills the player.
- **The deadly area is the collider's `rect`**, set per tile in `levels/tiles.js` as
  fractions of the tile (decided 2026-12-11). **For the open shafts it's the middle of
  the pit, `[0.4, 0.4, 0.6, 0.6]`**: about 19 px square at 2×2, 10 px at 1×1. The
  player falls only once the base reaches the middle, roughly 30 px into the visible
  pit. Where only part of a shaft tile is open (one crate of a cover destroyed), each
  open cell gets its part of the rect.
  - Enemies' own walking stops at the rect's edge too, so they can step onto the outer
    part of the pit (in testing, an enemy's center came within 37 px of a shaft's center,
    about 2 px inside the pit's edge). Pathfinding still treats the shaft's cells as
    blocked.
  - **Previously** (earlier on 2026-12-11): the rect was each image's whole see-through
    pit (e.g. `[0.094, 0.137, 0.904, 0.863]` for the rounded shaft), so touching any of
    the pit meant falling. Before that, the pit was measured from the image's pixels
    while the game ran.
    That fails when the page is opened from disk (`file://`), where the browser won't
    let the game read pixels, and the holes stopped working. Before that, every open
    hole was its cells minus a fixed 8 px rim: at 2×2, 15–19% of the deadly area was
    visible rim; at 1×1, 17–35% of the visible pit didn't count.
  - **Alternatives considered:** the exact see-through pixels (matches the corners too,
    but needs pixel reading); measuring at runtime with a fallback (fails from disk).
- **Shots fly over** both kinds of hole.
- **Enemies can fall** into open holes; it counts as a kill. **Pathfinding avoids**
  open holes and guardrails (harmful triggers and impassable tiles), and an enemy's own
  walking stops at an open hole's edge. What drops an
  enemy in is knockback: shots, and the recoil after its own melee hit.
- **Melee recoil counts** (decided 2026-11-30): an enemy that hits a player standing at
  a shaft's edge can bounce in. That's intended, a tactic for the player.
- **What shows through** a hole is the level's painted deep layer (D11). Until
  2026-11-30 it was the plain dark background.
- Each hole tile is a complete pit with its own rim, so one hole is one tile
  (2×2 cells at size 2, or 1 cell at size 1). Bigger or irregular holes would need edge
  and corner tiles.

**Still open:**
- The planned `"flying"` enemies presumably ignore holes.

## D13. Rooms and levels as matrices

**Status:** Decided, 2026-11-28 (rooms reworked 2026-12-11, see D17)

- **A room is one grid** of `CONFIG.arenaRows` × `CONFIG.arenaCols` (12×24) cells, written
  as **CSV** in `room-<id>.js`: one line per row, cells separated by commas. **A cell is
  a tile character from `levels/tiles.js` (D17) with an optional rotation** in degrees:
  `K`, `K90`, `K180`, `K270`. It stays a `.js` file (a multi-line string), because a
  `.csv` file can't be loaded when the game is opened from disk.
- **A 2×2 tile starts where it's written: its upper-left corner is its anchor**
  (decided 2026-12-11). Reading the grid left to right, top to bottom, a tile starts at
  the first cell of its character that no earlier tile covers, and covers the cells of
  that character in the 2×2 block from there. So a floor written from (1,1), just inside
  the border walls, starts with a whole tile at (1,1), and a 2×2 tile can go anywhere.
  - Anchors come from what's drawn, so a 2×2 cover of crates over a shaft is anchored as
    that shaft, whichever crate breaks first.
  - When a wall splits a floor area, the floor's tiles can restart one cell over on the
    other side, so panel seams don't always line up across walls (accepted).
  - **Previously:** tiles were anchored to a fixed grid of even columns and rows,
    counted from the room's corner, so the floor's first tile started at (0,0), under
    the border wall.
  - **Alternatives considered:** a fixed grid starting at (1,1) (seams always line up,
    but every 2×2 tile must sit on odd columns and rows).
- **Rotation is set per cell, in the room**, not per tile, so one tile serves all four
  directions. A 2×2 tile uses the rotation of the cell where it starts; the game warns
  when its other cells disagree. Rotation turns the art and the collider.
- **Breakable tiles** (decided 2026-11-30, reworked 2026-12-11): each sets its `hp`
  (default 40) and **`becomes`**, the tile its cells turn into when destroyed (default
  `.`): floor, a shaft (revealing a hole, deadly right away), or another breakable (a
  multi-stage wall). The new tile keeps the cell's rotation. While a breakable tile
  without art stands, its `becomes` tile is drawn under it. The game plays a live copy
  of the room; a reset or the B key restores it from the file.
  - `becomes` is per tile, so crates that leave different things need different
    characters (the sandbox's `x` leaves small grating, `y` leaves a shaft).
- **"Actions":** triggers carry an `action` (D17). Only `fall` does something so far.
- **Art letters say the size** (decided 2026-11-30): a capital letter is a 2×2 tile, the
  same letter in lowercase is that image at 1×1. `.` is the default tile. The game warns
  when a letter's case doesn't match the tile's `size`. Floors `01`–`10` are `A`–`J`,
  open shafts `K`–`N` and `P`, guardrail shafts `Q`–`U`.
- **A level** has its own matrix, the level map: one character per room slot, `.` for
  an empty slot. It describes how the level's rooms are laid out.
- **Each level and each room is its own file**, in a folder per level:
  `levels/<level>/level.js` holds the level's name, start room, map and deep layer;
  each room is `room-<id>.js`, where `<id>` is the room's character in the map.
- The first level is `levels/sandbox/`: a single room (A) with border walls, used as the
  testing sandbox.

**Why:** a room reads like a map and is easy to edit by hand or in a spreadsheet; with
behavior on the tiles, one grid says everything about a room.

**Alternatives considered:** for rotation, a second grid in the room file, a separate
rotation file, or a rotation on each tile entry (needs a character per direction).

**Previously:**
- Walls were listed as rectangles in `LAYOUT`, positioned relative to the player's start.
- 2026-11-30 to 2026-12-11: every room was **two grids**: a logic layer (`room-<id>.js`:
  `.` floor, `#` wall, `x` crate, `o` / `O` holes, plus the level's `cells` with `kind`,
  `hp`, `destroyed`) and an art layer (`room-<id>-tiles.js`, the level's `tiles`). The
  game warned when they disagreed.
- Before that, one grid whose level `tiles` gave each character art and behavior
  together.

## D14. Art files: originals kept, 512 px copies in the game

**Status:** Decided, 2026-11-30

- **The game uses 512×512 tiles**, named with a `_512` suffix (D11).
- **Originals stay in the repo** next to their copies, at whatever size they came in
  (so far 1254×1254). Everything in `Resources/` is committed.
- **Copies are made from the originals** with high-quality bicubic resizing that keeps
  transparency (Windows' built-in .NET imaging, no extra tools needed).
- **Deep layer images** (`Resources/Backgrounds/`) need no transparency, so the game
  uses a **JPG copy** at the original's size (88% quality). The dimmed coolant pipes
  went from a 1.4 MB PNG to a 91 KB JPG.
- `Resources/SPRITES.md` lists every art file and where it's used.

**Why:** the originals keep full detail for later (other sizes, edits), and the
512 px copies keep the game's downloads small, which matters on GitHub Pages (D7).

**Alternatives considered:** keeping only the 512 px copies in the repo, or leaving
the large originals out (ignored).

**Still open:**
- A naming scheme for new art: number prefixes repeat across sets (`01_coolant_walkway`,
  `01_rounded_shaft`), and the Spanish-named originals have spaces and a special hyphen.
- Some guardrail originals aren't fully opaque at the frame (alpha 251–253) and have
  partly transparent corners.

## D15. Spawn points

**Status:** Open (noted 2026-11-30)

- The player and the enemy spawn at fixed positions, not at cells in the room: the
  player at the arena's center (cells columns 11–12, rows 5–6), the enemy at x 836,
  y 168 (columns 16–17, row 3).
- Every room has to keep those spots clear of walls and holes
  (`docs/room-creation.md`), and a room can't choose its own spawn points.
- Rooms will need their own spawn points once there are several rooms, doors and more
  enemies: for example a cell character for the player's start and one per enemy
  spawn, plus where the player enters through each door.

## D16. Room editor

**Status:** Decided, 2026-11-30

- A separate page, **`editor.html`**, next to the game (linked from its dev bar). It
  shares `config.js`, `walls.js` (cell rules and checks), `floor.js` (tile drawing) and
  the level files with the game.
- It shows the rendered room in the middle, the level's tiles or cell types as a
  palette, the room matrix below, and a live list of problems.
- **It paints the room's one grid** (D13, since 2026-12-11; before that it had a switch
  between the art and logic layers). Select a tile, then click or drag on the room or
  the matrix. **R** turns the tiles you paint by 90°; right click picks a tile with its
  rotation. A **Colliders** toggle shows what each tile blocks or triggers, as the game
  builds it.
- **A tile covering 2×2 cells paints its whole block, starting at the clicked cell**
  (its upper-left corner, D13), so tiles stay whole.
- **The palette shows the master tile list** (`levels/tiles.js`, D17), grouped by size
  and then floors, walls, crates, guardrail shafts and open shafts. Tiles are added and
  changed in `tiles.js` by hand; the editor doesn't edit them.
- **Download** saves `room-<id>.js`, to copy into the level folder. It can also start a
  new room (border walls, D3).
- It's public on GitHub Pages along with the game (D7).

**Why:** painting two 24×12 grids by hand is slow and error-prone, and the editor shows
the result and the layer mismatches as you go.

**Alternatives considered:** a mode inside the game page (one page, but game and editor
code mixed); painting only the art layer; a palette of every image in the folder (needs
a folder listing, which GitHub Pages doesn't give).

## D17. Master tile file: tiles carry art, size and collision

**Status:** Decided, 2026-12-11

- **One master list of tiles, `levels/tiles.js`, shared by every level** and edited by
  hand. Each tile has:
  - its **character** (the key; used in the room grids),
  - **`file`**: its image in `Resources/Tiles/`, optional. Without one, the game draws
    a built-in look from the collider: a crate for `breakable`, a wall for
    `block_shots`.
  - **`size`**: cells per side (2 = a 2×2 tile),
  - an optional **`collider`**:
    - **`rect`**: `[x0, y0, x1, y1]` in fractions 0–1 of the tile, as drawn unrotated
      (default the whole tile). It turns with the tile.
    - **`attributes`**, any of: **`impassable`** (blocks walking: player, ground enemies,
      pathfinding), **`block_shots`** (stops shots), **`breakable`** (shots destroy it;
      needs `block_shots`, `hp`, `becomes`), **`trigger`** (does its `action` on touch).
    - **`action`** for triggers: **`fall`** (an open hole, D12) works; **`damage`** is
      reserved and does nothing yet. Hazards and holes are both triggers; enemies and
      pathfinding keep clear of harmful actions.
  - **`hp`** and **`becomes`** for breakable tiles (D13).
- **Walls are tiles:** the default wall is `#` (`impassable` + `block_shots`, no art).
  Neighbouring plain walls merge into one block. Crates are `x` and `y`.
- **Rotation isn't part of a tile**: it's set per cell in the room (D13).
- **The logic layer is gone**: the level's `cells`, `tiles` and `roomTiles` and the
  separate `room-<id>-tiles.js` files are no longer used (the game warns if a level
  still has them).
- **Nothing reads image pixels at runtime any more**, so the game works the same opened
  from disk (`file://`), from the local server, or on GitHub Pages.

**Why:** one place defines what a tile looks like and how it behaves, rooms become a
single grid with nothing to keep in sync, and hole shapes are data instead of
measurements.

**Alternatives considered:** keeping a separate objects layer for crates on top of the
tile grid; separate `hole` and `hazard` attributes instead of triggers with actions;
collider rects in image pixels.

**Still open:**
- What `trigger` actions besides `fall` do (`damage`, exits, switches, doors).
- Editing `tiles.js` in the editor (dragging a collider rect, choosing attributes).

---

## Deferred: tablet and phone support

Parked on 2026-11-28. Notes for when it comes back:

**Frame size**
- No single aspect ratio fits every device: phones are about 2.1:1 landscape, iPads
  about 4:3, Android tablets 16:10. 16:9 sits in the middle.
- What matters is how many cells are visible. On a phone (about 390 px tall) a 30×15
  view gives about 23 px cells, too small. A 24×12 view gives about 29 px.
- Bigger rooms on phones would need a camera that follows the player around a room
  larger than the screen.
- Portrait: show a "rotate your device" message instead of supporting it.

**HUD**
- Must be designed for the small screen: large text (about 28 px or more in game units),
  bars and icons rather than rows of text.

**Touch controls (dual joystick)**
- Use Pointer Events. Each finger has its own `pointerId`, so two thumbs are tracked
  independently.
- Floating sticks: the left half of the screen moves, the right half aims; pushing the
  aim stick past a small dead zone fires.
- Set `touch-action: none` on the canvas, plus `user-select: none` and
  `-webkit-touch-callout: none`. Keep touch zones away from the screen edges (iOS uses
  them for system gestures).
- iPhone Safari has no fullscreen or orientation lock for pages; a web app manifest
  ("add to home screen") removes the browser bar. `navigator.vibrate()` works on
  Android only.
- The Gamepad API also works, for Bluetooth controllers.

**Testing**
- DevTools and the Browser pane only simulate one finger; dual-stick needs a real
  device.
- Serve on the network with `python -m http.server 8080 --bind 0.0.0.0` and open
  `http://<PC's IP>:8080` on the device (Windows Firewall may need to allow port 8080).
