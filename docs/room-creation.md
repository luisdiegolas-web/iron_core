# Creating levels and rooms

How levels and rooms are stored, and the steps to add or change one. The design behind
it is in `docs/design-decisions.md` (D3 room border and doors, D12 holes, D13 rooms and
levels as matrices, D15 spawn points, D16 the room editor).

## Where things live

```
levels/
  <level>/
    level.js           the level: name, start room, map, cells (logic), tiles (art)
    room-A.js          room A's logic layer: what each cell does
    room-A-tiles.js    room A's art layer: which tile each cell draws
    room-B.js
    room-B-tiles.js
    ...
```

- **Every room is two grids** of the same size: the **logic layer** (walls, crates,
  holes, floor) and the **art layer** (which tile image each cell shows). They use their
  own characters: `#` means a wall in the logic layer, while in the art layer characters
  name tiles.
- `walls.js` defines the `LEVELS` registry and the built-in logic characters
  (`DEFAULT_CELLS`), and builds the walls of the current room. `floor.js` draws the art
  layer.
- `CONFIG.startLevel` in `config.js` picks the level to play. The game starts in that
  level's `start` room.
- Each file is a classic `<script>`: **the level file first, then its room files**. They
  go in **both** `index.html` (between `holes.js` and `pathfinding.js`) and
  `editor.html` (before `editor.js`).
- **The room editor** (`editor.html`, linked from the game's dev bar) paints both layers
  and downloads the two room files. See [The room editor](#the-room-editor).

## The level file

`levels/<level>/level.js` registers the level. `rooms` and `roomTiles` start empty; the
room files fill them in.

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

  // Logic characters beyond the built-in ones (see Cells).
  cells: {
    "y": { kind: "breakable", hp: 80, destroyed: "o" },   // tough crate hiding a shaft
  },

  // Art characters (see Tiles): images in Resources/Tiles/.
  tiles: {
    ".": { file: "04_armored_floor_512.png", dimension: 2 },   // default tile
    "E": { file: "05_metal_grating_512.png", dimension: 2 },    // capital: 2x2
    "e": { file: "05_metal_grating_512.png", dimension: 1 },    // lowercase: 1x1
    "K": { file: "01_rounded_shaft_512.png", dimension: 2, hole: "open" },
  },

  rooms: {},
  roomTiles: {},
};
```

- The level key (`mylevel`) is what `CONFIG.startLevel` names, and should match the folder
  name.
- Keep the map rectangular: every row the same length, padded with `.`.

### Cells (logic)

**Built in**, no entry needed:

| Char | Cell | Notes |
|---|---|---|
| `.` | Floor | |
| `#` | Solid wall | Indestructible. Neighbouring solid cells merge into rectangles, so a wall draws as one block. |
| `x` | Breakable wall | 40 HP, becomes `.` when destroyed. Always a separate 1×1 block, so each one breaks on its own. |
| `o` | Open hole | Touching it means falling (D12). Needs open shaft art. |
| `O` | Bordered hole | A guardrail: blocks movement like a wall; shots fly over. Needs guardrail shaft art. |

A level's `cells` adds characters, or changes a built-in one (its entry is merged over
it, so `"x": { hp: 60 }` keeps `x` breakable). Every entry can have:

| Setting | For | Meaning |
|---|---|---|
| `kind` | all | `"floor"` (the default), `"solid"`, `"breakable"` or `"hole"`. |
| `hole` | holes | `"open"` or `"bordered"`. |
| `hp` | breakable | Hit points. Default 40. |
| `destroyed` | breakable | The logic character the cell becomes when the wall is destroyed. Default `.`. |

**Not implemented yet:** doors, 2 cells wide (D3). Their character is chosen when
they're implemented. An unknown logic character logs a warning and acts as floor.

### Tiles (art)

| Setting | Meaning |
|---|---|
| `file` | Its image in `Resources/Tiles/`. Use the `_512` tiles (D14). |
| `dimension` | How many cells per side the image covers: 2 draws a 512 px tile at 96 px (2×2 cells), 1 at 48 px. The same file can appear twice with different dimensions (the sandbox's `H` and `h`). |
| `hole` | `"open"` or `"bordered"` marks shaft art. It must sit on a hole of the same kind in the logic layer. |

- **`.` is the default tile:** drawn for unknown characters, and everywhere in a room
  without an art layer. Give it a `file`.
- **Letters say the size: capitals are 2×2 tiles, lowercase letters 1×1.** The same
  letter in both cases is the same image (`E` is the grating at 2×2, `e` at 1×1). The
  game and the editor warn when a letter's case doesn't match its `dimension`. Other
  characters (like `.`) can be any size.
- The sandbox lists every tile in `Resources/Tiles/` in both sizes, lettered in
  file-number order: floors `01`–`10` are `A`–`J`, open shafts `01`–`05` are `K`–`N`
  and `P` (`O` is skipped: it means a bordered hole in the logic layer), guardrail
  shafts `01`–`05` are `Q`–`U`. `.` is the armored floor at 2×2, like `D`.
- At 1×1 a 512 px tile shrinks about 10×: the simple floors (`F`–`J`) hold up best;
  the detailed ones lose their fine detail. A 1×1 shaft is a valid 1-cell hole.
- **Tiles are anchored to the room grid.** Cell (column, row) shows part
  (column % dimension, row % dimension) of its tile. At dimension 2 a whole tile is a
  2×2 block starting on an even column and an even row (counting from 0); a block off
  that grid, or a single cell, shows a cut-off part. At dimension 1 every cell shows a
  whole tile. The editor always paints whole aligned blocks.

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
  normal painting and tune `darken` and `blur`, watching it in the editor. Don't do
  both: dimming twice turns it nearly black.
- Without `deep`, holes show the plain dark background.

### Holes

- A hole is a **logic** cell (`o`, `O`, or a level's own with `kind: "hole"`), drawn by
  **shaft art** in the art layer (tiles with `hole`).
- **The two must match:** an open hole needs open shaft art, a bordered hole needs
  guardrail art, and shaft art anywhere else is a mistake. The game and the editor warn
  about both.
- Each shaft tile is a complete pit with its own rim, so a hole is **exactly one tile**:
  a 2×2 block of `o` in the logic layer under one 2×2 shaft tile.

### Breakable walls and `destroyed`

- When a breakable wall is destroyed, its logic cell becomes its `destroyed` character:
  - **floor** (the default `.`),
  - **a hole**: destroying the cover reveals a shaft, deadly right away,
  - **another breakable**: a multi-stage wall (crate → damaged crate → rubble). The new
    wall starts with its own `hp`.
- **The art doesn't change.** Paint what the wall leaves behind in the art layer, under
  the wall: it shows once the wall breaks. A crate hiding a shaft is shaft art under
  the crate plus `destroyed: "o"` (the game checks the art matches what the wall ends up
  as).
- A cover over a shaft should be a 2×2 block of walls over exactly one shaft tile. Each
  wall destroyed reveals a quarter of the shaft, and that cell becomes deadly.
- Destroyed walls come back when the room is rebuilt: on a reset (player death) and with
  the **B** debug key.

## Room ids

- **Use uppercase letters `A`–`Z` and digits `0`–`9`.** That gives 36 rooms per level.
- **Don't use two ids that differ only in case** (`a` and `A`): `room-a.js` and
  `room-A.js` are the same file on Windows.
- `.` can't be an id; it means "no room" in the map.

## The room files

`room-<id>.js` (logic) and `room-<id>-tiles.js` (art), each exactly **12 rows of 24
characters** (`CONFIG.arenaRows` × `CONFIG.arenaCols`), one character per 48 px cell:

```js
LEVELS.mylevel.rooms.A = [            // room-A.js
  "########################",  // 0
  "#......................#",  // 1
  ...
  "########################",  // 11
];

LEVELS.mylevel.roomTiles.A = [        // room-A-tiles.js
  "........................",  // 0
  ...
];
```

The editor writes both, with a legend of the characters used at the top. The row-number
comments are optional but help when editing by hand.

### Rules for a room

- **Walls on every border** (D3). Doors will be gaps in the border, 2 cells wide;
  with 24×12 cells, a centered door uses columns 11–12 (top/bottom) or rows 5–6
  (left/right). New rooms in the editor start with the border walls.
- **Keep the spawn points clear** (D15), of walls and of holes. They're fixed positions
  for now, not cells in the room:
  - Player: the arena center, covering cells columns 11–12, rows 5–6.
  - Enemy: x 836, y 168, covering cells columns 16–17, row 3.
- **Leave gaps of at least 1 cell** where enemies should get through: the melee enemy is
  44 px across, so it fits a 1-cell gap; the player's base is 55 px, so the player needs
  2 cells. That counts holes too: next to an open hole a 1-cell gap is a death trap for
  the player.
- Solid blocks that touch each other merge only when they form a rectangle; an L-shape
  becomes two blocks with a visible seam between them.

## The room editor

Open `http://localhost:8080/editor.html` (or **Room editor** in the game's dev bar).

- **Level / Room** pick what to edit. **New room** asks for an id and starts an empty
  room with border walls.
- **Art / Logic** (keys **1** / **2**) switch the layer being painted. The palette on
  the left shows the level's tiles (art), grouped by size and kind, or cell types
  (logic).
- **Paint:** left click or drag, on the room or on the matrix below it. A tile covering
  2×2 cells paints its whole aligned block; the blue outline shows what a click paints.
  **Right click** picks the character under the cursor. **Undo** (Ctrl+Z) steps back.
- **Show logic** overlays walls, crates and holes while painting art. **Grid** toggles
  the cell lines.
- **Problems** lists the same warnings the game logs, live: size, unknown characters,
  and art and logic that don't match.
- **Download** saves `room-<id>-tiles.js` and `room-<id>.js`. A dot on the button means
  changes not downloaded yet. Copy the files into `levels/<level>/`, replacing the old
  ones; the editor writes a fresh header, so comments added by hand are lost.
- Edits live in the page until downloaded; leaving with changes asks first.
- The editor only edits rooms. New tiles and cell types are added to `level.js` by hand,
  then show up in the palette after a reload.

## Adding a level

1. Create `levels/<level>/level.js` from the template above.
2. Make each room in the editor (or by hand) and save both files per room.
3. Add the `<script>` tags to `index.html` and `editor.html`: `level.js` first, then
   each room's `room-<id>.js` and `room-<id>-tiles.js`.
4. To play it, set `CONFIG.startLevel` in `config.js` to the level key.

## Adding a room to an existing level

1. Add its id to the level's `map` in `level.js`.
2. In the editor, **New room**, paint it, and download both files into the level folder.
3. Add both files' `<script>` tags to `index.html` and `editor.html`, after that level's
   `level.js`.

Only the `start` room is played for now; moving between rooms comes with doors.

## Checking a room

- The editor's **Problems** list shows the same checks as the game, as you paint.
- In the game, check the console. Refresh the script cache first (see `CLAUDE.md`), or
  the browser may keep running the old room.
  - Size: `Room has N rows, expected 12`, `Art layer row R has N cells, expected 24`.
  - Unknown characters: `unknown cell "?"` (logic), `unknown tile "?"` (art).
  - Layers that don't match: `open hole "o" without open shaft art`,
    `open shaft art (tile "1") on ".", which isn't a hole`.
  - Missing files: `room "B" isn't loaded (missing room-B.js?)`,
    `room "B" has no art layer (missing room-B-tiles.js?)`.
  - Level mistakes: a bad `kind` or `hole`; `destroyed`/`hp` on a cell that isn't
    breakable; `destroyed into unknown cell`; `destroyed in a loop`; a tile with logic
    settings (those go in `cells`); `"deep" has no file`, or a `darken` / `blur` out of
    range; `Deep layer not found: ...` (a wrong deep `file`); `capital letters are 2x2 tiles` /
    `lowercase letters are 1x1 tiles` (a letter whose case doesn't match its
    `dimension`); `Floor tile not found: ...` (a wrong `file`).
- The `walls N` count in the debug readout shows how many wall blocks were built.
- **G** shows the grid lines over the floor, to check where tiles and walls fall.
- **B** rebuilds the room from the files already loaded (restores broken walls). After
  replacing a room file, reload the page.
