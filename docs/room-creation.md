# Creating levels and rooms

How levels, rooms and tiles are stored, and the steps to add or change them. The design
behind it is in `docs/design-decisions.md` (D3 room border and doors, D11 layers, D12
holes, D13 rooms, D15 spawn points, D16 the room editor, D17 the master tile file).

## Where things live

```
levels/
  tiles.js           the master tile list, shared by every level (edited by hand)
  <level>/
    level.js         the level: name, start room, map, deep layer
    room-A.js        room A: one CSV grid of tiles
    room-B.js
    ...
```

- **Tiles are defined once, in `levels/tiles.js`**: what each character looks like and
  how it collides (walls, crates, floors, holes, guardrails).
- **A room is one grid** of those characters, 24 cells × 12 rows, written as CSV.
- `walls.js` reads the rooms and builds what collides; `floor.js` draws the tiles;
  `holes.js` handles falling.
- `CONFIG.startLevel` in `config.js` picks the level to play. The game starts in that
  level's `start` room.
- Every file is a classic `<script>` tag, in **both** `index.html` (between `holes.js`
  and `pathfinding.js`) and `editor.html` (before `editor.js`): `levels/tiles.js` first,
  then each level's `level.js`, then its room files.
- **The room editor** (`editor.html`, linked from the game's dev bar) paints rooms and
  downloads `room-<id>.js`. See [The room editor](#the-room-editor).

## The tile list: `levels/tiles.js`

```js
const TILES = {
  ".": { file: "04_armored_floor_512.png", size: 2 },                        // default floor
  "#": { size: 1, collider: { attributes: ["impassable", "block_shots"] } },  // default wall
  "x": { size: 1, hp: 40, becomes: "h",
         collider: { attributes: ["impassable", "block_shots", "breakable"] } },
  "K": { file: "01_rounded_shaft_512.png", size: 2,
         collider: { rect: [0.094, 0.137, 0.904, 0.863], attributes: ["trigger"], action: "fall" } },
  "Q": { file: "guardrail_open_shaft_01_512.png", size: 2, collider: { attributes: ["impassable"] } },
  ...
};
```

| Setting | Meaning |
|---|---|
| `file` | Its image in `Resources/Tiles/`; use the `_512` copies (D14). Optional: without one, the game draws a built-in look from the collider (a crate for `breakable`, a wall for `block_shots`). |
| `size` | Cells per side: 2 draws a 512 px tile at 96 px (2×2 cells), 1 at 48 px. The same file can appear twice with different sizes (`H` and `h`). |
| `collider` | Optional. How the tile collides (below). No collider: plain floor. |
| `hp` | Breakable tiles: hit points. Default 40. |
| `becomes` | Breakable tiles: the tile its cells turn into when destroyed. Default `.`. |

**Collider:**

| Setting | Meaning |
|---|---|
| `rect` | `[x0, y0, x1, y1]` in fractions 0–1 of the tile, as drawn unrotated. Default `[0, 0, 1, 1]`, the whole tile. Turns with the tile. |
| `attributes` | Any of: **`impassable`** (blocks walking: player, ground enemies, pathfinding), **`block_shots`** (stops shots), **`breakable`** (shots destroy it; needs `block_shots`), **`trigger`** (does its `action` on touch). |
| `action` | Triggers only: **`fall`** (an open hole: touching it means falling; enemies keep out; shots fly over). `damage` is reserved and does nothing yet. |

What the usual tiles are:

| Kind | Collider |
|---|---|
| Floor | none |
| Wall (`#`) | `impassable` + `block_shots` |
| Crate (`x`, `y`) | `impassable` + `block_shots` + `breakable`, with `hp` and `becomes` |
| Guardrail shaft (`Q`–`U`) | `impassable`: blocks walking, shots fly over |
| Open shaft (`K`–`N`, `P`) | `trigger`, `action: "fall"`, `rect` = the middle of the pit, `[0.4, 0.4, 0.6, 0.6]` |

**Characters:**
- One character per tile; not a comma, a space or a backtick.
- **Capital letters are 2×2 tiles, lowercase letters 1×1** (the same letter is the same
  image). The game warns when a letter's case doesn't match `size`. Other characters
  (`.`, `#`, digits, symbols) can be any size.
- Current letters follow the file numbers: floors `01`–`10` are `A`–`J` / `a`–`j`, open
  shafts `K`–`N` and `P` / `k`–`n` and `p`, guardrail shafts `Q`–`U` / `q`–`u`.
  `.` is the armored floor at 2×2 (like `D`), `#` the wall, `x` and `y` the crates.
- At 1×1 a 512 px tile shrinks about 10×: the simple floors (`F`–`J`) hold up best.

**Adding a tile:** add an entry to `TILES` with a free character. For a shaft, set the
collider `rect` to the area where touching means falling, as fractions of the tile
(left/width, top/height, right/width, bottom/height); the current shafts use the middle
of the pit, `[0.4, 0.4, 0.6, 0.6]`. Reload the game or editor to see it.

## The level file

`levels/<level>/level.js` registers the level. `rooms` starts empty; the room files fill
it in.

```js
LEVELS.mylevel = {
  name: "My level",
  start: "A",          // the room the player starts in

  // Level map: how the rooms are laid out. One character per room slot.
  // '.' = no room. Every other character is a room id.
  map: [
    "AB.",
    ".CD",
  ],

  // The deep layer seen through holes (see The deep layer).
  deep: { file: "deep_coolant_pipes.jpg", darken: 0, blur: 0 },   // dimmed in the image

  rooms: {},
};
```

- The level key (`mylevel`) is what `CONFIG.startLevel` names, and should match the
  folder name.
- Keep the map rectangular: every row the same length, padded with `.`.

### The deep layer

`deep` is one painted image per level, drawn under the floor so it shows through every
hole (D11):

| Setting | Meaning |
|---|---|
| `file` | Its image in `Resources/Backgrounds/`. Use the JPG copy (D14). |
| `darken` | 0–1: how much black is laid over it, so it reads as far below. Default 0.45. |
| `blur` | Blur in px, for the same reason. Default 0. |

- Paint it at 2:1, ideally 2304×1152 (2× the arena). It's drawn to cover the arena, so
  another shape gets cropped.
- Only small parts show, through the shafts, so a dark, low-contrast image works best.
  Either paint it dimmed (then `darken: 0, blur: 0`, as the sandbox does), or use a
  normal painting and tune `darken` and `blur`. Don't do both: dimming twice turns it
  nearly black.
- Without `deep`, holes show the plain dark background.

## Room ids

- **Use uppercase letters `A`–`Z` and digits `0`–`9`.** That gives 36 rooms per level.
- **Don't use two ids that differ only in case** (`a` and `A`): `room-a.js` and
  `room-A.js` are the same file on Windows.
- `.` can't be an id; it means "no room" in the map.

## The room file

`levels/<level>/room-<id>.js` holds one room: **12 lines of 24 cells**, separated by
commas, inside a multi-line string (backticks). It's a `.js` file, not a `.csv`, so it
also loads when the game is opened from disk.

```js
LEVELS.mylevel.rooms.A = `
#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#
#,.,.,.,.,.,.,.,.,.,K,K,.,.,.,.,.,.,.,.,.,.,.,#
#,.,.,.,.,.,.,.,.,.,K,K,.,.,.,x,.,.,.,.,.,.,.,#
...
#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#
`;
```

- **A cell is a tile character, optionally followed by a rotation in degrees**: `K`,
  `K90`, `K180`, `K270` (clockwise). Rotation turns the art and the collider.
- Blank lines are ignored; spaces around cells are fine. The CSV part can be pasted into
  a spreadsheet and back.
- **A 2×2 tile starts where you write it**: its upper-left cell is its anchor. Reading
  the grid left to right, top to bottom, a tile starts at the first cell of its
  character that no earlier tile covers, and takes the cells of that character in the
  2×2 block from there. Write its character in all four cells; the block uses the
  **rotation of the cell where it starts** (the game warns if the others differ).
- So a floor of `.` written from (1,1), inside the border walls, is drawn as whole tiles
  from (1,1). A lone cell, or a block cut short by other tiles, shows part of its tile.
- When a wall splits a floor area, the floor restarts after it, so its panels can be
  one cell off from the rows above or below. Painting the floor in 2×2 steps from where
  you want the pattern to start keeps it lined up.
- The editor writes the file with a legend of the tiles used at the top.

### Breakable tiles

- When a breakable tile is destroyed, its cells turn into its `becomes` tile, keeping
  the rotation: **floor**, **a shaft** (a revealed hole, deadly right away), or
  **another breakable** (a multi-stage wall, with its own `hp`).
- While a breakable tile without art stands, its `becomes` tile is drawn under it.
- `becomes` belongs to the tile, so crates that leave different things are different
  characters: in the sandbox `x` leaves small grating (`h`), `y` leaves a shaft (`K`).
- **A cover over a shaft** is a 2×2 block of a crate whose `becomes` is a 2×2 shaft
  tile. Each crate destroyed reveals a quarter of the shaft, and that cell becomes
  deadly.
- Destroyed tiles come back when the room is rebuilt: on a reset (player death) and
  with the **B** debug key.

### Holes

- **An open hole is a shaft tile** (`trigger`, `action: "fall"`); a guardrail shaft is
  an `impassable` tile. There's nothing else to set in the room.
- Each shaft tile is a complete pit with its own rim, so a hole is **exactly one
  tile**: a 2×2 block for `K`, one cell for `k`.
- The deadly area is the collider's `rect`: for the current shafts, the middle of the
  pit, so the player falls once the base reaches it. The editor's **Colliders** overlay
  shows it.

### Rules for a room

- **Walls on every border** (D3). Doors will be gaps in the border, 2 cells wide; with
  24×12 cells, a centered door uses columns 11–12 (top/bottom) or rows 5–6
  (left/right). New rooms in the editor start with the border walls.
- **Keep the spawn points clear** (D15), of walls and of holes. They're fixed positions
  for now, not cells in the room:
  - Player: the arena center, covering cells columns 11–12, rows 5–6.
  - Enemy: x 836, y 168, covering cells columns 16–17, row 3.
- **Leave gaps of at least 1 cell** where enemies should get through: the melee enemy is
  44 px across, so it fits a 1-cell gap; the player's base is 55 px, so the player
  needs 2 cells. That counts holes too: next to an open hole a 1-cell gap is a death
  trap for the player.
- Plain walls (`#`) that touch merge only when they form a rectangle; an L-shape becomes
  two blocks with a visible seam between them.

## The room editor

Open `editor.html` (or **Room editor** in the game's dev bar). It works opened from disk
too.

- **Level / Room** pick what to edit. **New room** asks for an id and starts an empty
  room with border walls.
- The palette on the left shows every tile in `levels/tiles.js`, grouped by size and
  then floors, walls, crates, guardrail shafts and open shafts.
- **Paint:** left click or drag, on the room or on the matrix below it. A 2×2 tile
  paints its whole block starting at the cell you click (its upper-left corner); the
  blue outline shows what a click paints and its
  arrow shows the rotation. **R** (or the Rotate button) turns the tiles you paint by
  90°. **Right click** picks the tile and rotation under the cursor. **Undo**
  (Ctrl+Z) steps back.
- **Colliders** shows what each tile does, as the game builds it: walls gray, crates
  orange, guardrails yellow, open holes red. **Grid** toggles the cell lines.
- **Problems** lists the same warnings the game logs, live.
- **Download** saves `room-<id>.js`. A dot on the button means changes not downloaded
  yet. Copy the file into `levels/<level>/`, replacing the old one; the editor writes
  a fresh header, so comments added by hand are lost.
- Edits live in the page until downloaded; leaving with changes asks first.
- The editor doesn't edit `levels/tiles.js`: add or change tiles there by hand, then
  reload.

## Adding a level

1. Create `levels/<level>/level.js` from the template above.
2. Make each room in the editor (or by hand) and save its `room-<id>.js`.
3. Add the `<script>` tags to `index.html` and `editor.html`, after `levels/tiles.js`:
   `level.js` first, then each `room-<id>.js`.
4. To play it, set `CONFIG.startLevel` in `config.js` to the level key.

## Adding a room to an existing level

1. Add its id to the level's `map` in `level.js`.
2. In the editor, **New room**, paint it, and download it into the level folder.
3. Add its `<script>` tag to `index.html` and `editor.html`, after that level's
   `level.js`.

Only the `start` room is played for now; moving between rooms comes with doors.

## Checking a room

- The editor's **Problems** list shows the same checks as the game, as you paint.
- In the game, check the console. When served over http, refresh the script cache
  first (see `CLAUDE.md`), or the browser may keep running the old room.
  - Size: `Room has N rows, expected 12`, `Room row R has N cells, expected 24`.
  - Cells: `unknown tile "?"`, a bad rotation (`use 0, 90, 180 or 270`), an empty
    cell, a 2×2 tile whose cells disagree on rotation.
  - Tiles (`levels/tiles.js`): a capital/lowercase letter that doesn't match `size`; an
    unknown attribute or action; a bad `rect`; a trigger without an action; a breakable
    tile that doesn't block shots; `becomes` unknown or looping; old settings
    (`dimension`, `hole`).
  - Levels: a missing room file (`room "B" isn't loaded`), a room in the old format, old
    settings (`cells`, `tiles`, `roomTiles`), a bad `deep` setting.
  - Images: `Floor tile not found: ...`, `Deep layer not found: ...` (a wrong `file`).
- The `walls N` count in the debug readout shows how many wall blocks were built.
- **G** shows the grid lines over the floor, to check where tiles and walls fall.
- **B** rebuilds the room from the files already loaded (restores broken tiles). After
  replacing a room file, reload the page.
