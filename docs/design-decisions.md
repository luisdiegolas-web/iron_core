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
  - Each level maps art characters to tile images in `level.js` (`tiles`, D13), with
    files in `Resources/Tiles/`. Each room's art layer says which tile every cell draws
    (D13). `.` is the default tile.
  - **Each tile sets its own `dimension`:** how many cells per side one tile image covers.
    Tiles are anchored to the room grid, so a block of `dimension`×`dimension` cells
    starting on a multiple of `dimension` shows one whole tile.
  - The tiles in use are the 512×512 ones, mostly at dimension 2 (96 px). The sandbox
    lists every tile, so all of them are available in the room editor (D16).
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

**Details** (decided 2026-11-29):
- **A hole is a logic cell** (decided 2026-11-30, with the two layers in D13): the
  built-in `o` (open) and `O` (bordered), or a level's own with `kind: "hole"`. **Its
  look is shaft art** in the art layer: tiles marked `hole: "open"` or
  `hole: "bordered"`. The two must match, and the game and editor warn when they don't.
  **Previously** (2026-11-29): a hole was a floor tile with a `hole` setting, art and
  behavior in one character.
- **Falling happens on touch:** any overlap between the player's base and an open hole
  kills the player. The hole's outer 8 px count as floor, matching the rim in the shaft
  art.
- **Shots fly over** both kinds of hole.
- **Enemies can fall** into open holes; it counts as a kill. **Pathfinding avoids**
  both kinds, and an enemy's own walking stops at an open hole's edge. What drops an
  enemy in is knockback: shots, and the recoil after its own melee hit.
- **Melee recoil counts** (decided 2026-11-30): an enemy that hits a player standing at
  a shaft's edge can bounce in. That's intended, a tactic for the player.
- **What shows through** a hole is the level's painted deep layer (D11). Until
  2026-11-30 it was the plain dark background.
- Each hole tile is a complete pit with its own rim, so one hole is one tile
  (2×2 cells at dimension 2). Bigger or irregular holes would need edge and corner
  tiles.

**Still open:**
- The planned `"flying"` enemies presumably ignore holes.

## D13. Rooms and levels as matrices

**Status:** Decided, 2026-11-28

- **A room** is matrices of `CONFIG.arenaRows` × `CONFIG.arenaCols` (12×24) cells, one
  character per cell.
- **Every room has two layers** (decided 2026-11-30), each its own grid and file:
  - **Logic layer** (`room-<id>.js`): what each cell does. Built-in characters: `.`
    floor, `#` solid wall, `x` breakable wall, `o` open hole, `O` bordered hole. The
    level's **`cells`** adds more, or changes a built-in one (merged over it); each has a
    `kind` (`"floor"`, `"solid"`, `"breakable"` or `"hole"`).
  - **Art layer** (`room-<id>-tiles.js`): which tile each cell draws. The level's
    **`tiles`** maps art characters to images (D11).
  - **Art letters say the size** (decided 2026-11-30): a capital letter is a 2×2 tile,
    the same letter in lowercase is that image at 1×1. `.` stays the default tile.
    The game warns when a letter's case doesn't match its `dimension`. In the sandbox
    every image is available in both sizes, lettered in file-number order: floors
    `01`–`10` are `A`–`J`, open shafts `K`–`N` and `P` (`O` is skipped, it means a
    bordered hole in the logic layer), guardrail shafts `Q`–`U`.
  - The two layers use their own characters, so any floor can go under any wall.
  - **The game warns when they disagree:** a hole without matching shaft art, or shaft
    art on something that isn't a hole. Under a breakable wall what counts is what the
    wall ends up as once destroyed. Solid walls are skipped.
- **Breakable walls** (decided 2026-11-30):
  - Each breakable cell type sets its own `hp` (default 40).
  - **`destroyed`** names the logic character its cell becomes when the wall is
    destroyed (default `.`): floor, a hole (revealing a shaft, deadly right away), or
    another breakable (a multi-stage wall). The room's logic changes during play: the
    game keeps a live copy, and a reset or the B key restores it from the file.
  - **The art doesn't change:** the art layer already holds what's under each wall, and
    it shows once the wall breaks.
- **"Actions"** are just `destroyed` for now. If more come (switches, doors, triggers),
  they belong with the logic, possibly in a third file per room.
- The sandbox: its crates (`x`) sit on small 1-cell grating (`h`), and a 2×2 block of
  tougher crates (`y`, 80 HP, becomes `o`) sits on a shaft.
- **A level** has its own matrix, the level map: one character per room slot, `.` for
  an empty slot. It describes how the level's rooms are laid out.
- **Each level and each room layer is its own file**, in a folder per level:
  `levels/<level>/level.js` holds the level map, `cells` and `tiles`; each room is
  `room-<id>.js` (logic) plus `room-<id>-tiles.js` (art), where `<id>` is the room's
  character in the map. The level file registers the level in `LEVELS`; each room file
  adds itself to that level (`rooms` / `roomTiles`).
- The first level is `levels/sandbox/`: a single room (A) with border walls, used as the
  testing sandbox.

**Why:** a room reads like a map and is easy to edit by hand; holes and doors fit as
more cell kinds. One file per room keeps levels with many rooms manageable.

**Alternatives considered:** for `destroyed`, a separate list in the level
(`destroyed: { "x": "," }`): smaller, but only one kind of breakable wall. For the
layers: one grid with art and logic split only in the level's definitions (smaller, but
each character still ties a look to a behavior).

**Previously:** walls were listed as rectangles in `LAYOUT`, positioned relative to the
player's start. On 2026-11-30, before the two layers, one grid held both: the level's
`tiles` list gave each character its art and its behavior together (and before that it
was called `floor`, with `#` and `x` fixed built-ins).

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
- **It paints both layers**, with a switch: art (tiles) and logic (cells). Select an
  entry, then click or drag on the room or the matrix.
- **A tile covering 2×2 cells paints its whole aligned block**, so tiles stay whole.
- **The palette shows the level's tiles** from `level.js`, grouped by size (2×2, then
  1×1) and then floors, open shafts and guardrail shafts. The sandbox lists every tile
  in `Resources/Tiles/` in both sizes so all are available; new tiles are added to
  `level.js` by hand.
- **Download** saves `room-<id>-tiles.js` and `room-<id>.js`, to copy into the level
  folder. It can also start a new room (border walls, D3).
- It's public on GitHub Pages along with the game (D7).

**Why:** painting two 24×12 grids by hand is slow and error-prone, and the editor shows
the result and the layer mismatches as you go.

**Alternatives considered:** a mode inside the game page (one page, but game and editor
code mixed); painting only the art layer; a palette of every image in the folder (needs
a folder listing, which GitHub Pages doesn't give).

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
