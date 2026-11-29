# Creating levels and rooms

How levels and rooms are stored, and the steps to add or change one. The design behind
it is in `docs/design-decisions.md` (D3 room border and doors, D12 holes, D13 rooms and
levels as matrices).

## Where things live

```
levels/
  <level>/
    level.js       the level: name, start room, level map
    room-A.js      one file per room, named after its id in the map
    room-B.js
    ...
```

- `walls.js` defines the `LEVELS` registry and the cell characters (`ROOM_CELLS`), and
  builds the walls of the current room.
- `CONFIG.startLevel` in `game.js` picks the level to play. The game starts in that
  level's `start` room.
- Each file is a classic `<script>` in `index.html`: **the level file first, then its
  room files**, all between `walls.js` and `pathfinding.js`.

## The level file

`levels/<level>/level.js` registers the level and its map. `rooms` starts empty; the
room files fill it in.

```js
LEVELS.mylevel = {
  name: "My level",
  start: "A",          // the room the player starts in

  // Level map: how the rooms are laid out. One character per room slot.
  // '.' = no room. Every other character is a room id with its own room-<id>.js.
  map: [
    "AB.",
    ".CD",
  ],

  // Floor tiles: which image each floor character draws (files in Resources/Tiles/).
  // dimension = how many cells per side one tile image covers.
  floor: {
    ".": { file: "04_armored_floor_512.png", dimension: 2 },   // default floor
    ",": { file: "05_metal_grating_512.png", dimension: 2 },
  },

  rooms: {},
};
```

- The level key (`mylevel`) is what `CONFIG.startLevel` names, and should match the folder
  name.
- Keep the map rectangular: every row the same length, padded with `.`.

### Floor tiles

- `floor` maps each floor character to a tile image in `Resources/Tiles/` and its
  `dimension`: how many cells per side the image covers. Use the 512×512 tiles;
  dimension 2 draws each one at 96 px (2×2 cells).
- **`.` is required** and is the default floor. It's also drawn under walls (so a
  destroyed breakable wall leaves floor) and under unknown characters.
- Other floor characters are free to choose, but not `#`, `x` or any other built-in
  cell (the game warns about a clash). Suggested: `,` `:` `;` `-` `~` `=`.
- **Tiles are anchored to the room grid.** Cell (column, row) shows part
  (column % dimension, row % dimension) of its tile. For whole tiles at dimension 2,
  paint each floor character in 2×2 blocks starting on an even column and an even row
  (counting from 0). A block that's off that grid, or a single cell, shows a cut-off
  part of the tile.
- Without a `floor` entry the level has no tiles, and the floor is plain dark.

### Holes

A hole is a floor tile with a `hole` setting (D12):

```js
"o": { file: "01_rounded_shaft_512.png", dimension: 2, hole: "open" },
"O": { file: "guardrail_open_shaft_01_512.png", dimension: 2, hole: "bordered" },
```

- **`open`**: touching it means falling. The player dies; an enemy knocked in by a hit
  dies too. Use the `*_shaft_512.png` tiles (rim only).
- **`bordered`**: the guardrail blocks movement like a wall. Use the
  `guardrail_open_shaft_*_512.png` tiles.
- Shots fly over both, and enemies route around both.
- Each shaft tile is a complete pit with its own rim, so paint a hole as **exactly one
  tile**: a 2×2 block starting on an even column and row at dimension 2. Two shaft
  tiles side by side show a rim through the middle.

## Room ids

- **Use uppercase letters `A`–`Z` and digits `0`–`9`.** That gives 36 rooms per level.
- **Don't use two ids that differ only in case** (`a` and `A`): `room-a.js` and
  `room-A.js` are the same file on Windows.
- `.` can't be an id; it means "no room" in the map.

## The room file

`levels/<level>/room-<id>.js` adds one room to its level:

```js
LEVELS.mylevel.rooms.A = [
  "########################",  // 0
  "#......................#",  // 1
  "#......................#",  // 2
  "#......................#",  // 3
  "#......................#",  // 4
  "#......................#",  // 5
  "#......................#",  // 6
  "#......................#",  // 7
  "#......................#",  // 8
  "#......................#",  // 9
  "#......................#",  // 10
  "########################",  // 11
];
```

- **Exactly 12 rows of 24 characters** (`CONFIG.arenaRows` × `CONFIG.arenaCols`), one
  character per 48 px cell. The row-number comments are optional but help.
- Start from the empty template above: it already has the border walls.

### Cell characters

| Char | Cell | Notes |
|---|---|---|
| `.` | Floor | The level's default floor tile. |
| others | Floor | Any extra floor character from the level's `floor` tiles, like `,`. |
| `#` | Solid wall | Indestructible. Neighbouring `#` cells merge into rectangles, so a wall draws as one block. |
| `x` | Breakable wall | Always a separate 1×1 block, so each one breaks on its own. |
| level's holes | Hole | Floor tiles with `hole: "open"` or `"bordered"`, like `o` and `O` in the sandbox. See [Holes](#holes). |

**Not implemented yet:** doors, 2 cells wide (D3). Their character is chosen when
they're implemented.

An unknown character logs a console warning and is treated as floor.

### Rules for a room

- **Walls on every border** (D3). Doors will be gaps in the border, 2 cells wide;
  with 24×12 cells, a centered door uses columns 11–12 (top/bottom) or rows 5–6
  (left/right).
- **Keep the spawn points clear**, of walls and of holes. They're fixed positions for
  now, not cells in the room:
  - Player: the arena center, covering cells columns 11–12, rows 5–6.
  - Enemy: x 836, y 168, covering cells columns 16–17, row 3.
- **Leave gaps of at least 1 cell** where enemies should get through: the melee enemy is
  44 px across, so it fits a 1-cell gap; the player's base is 55 px, so the player needs
  2 cells. That counts holes too: next to an open hole a 1-cell gap is a death trap for
  the player.
- Solid blocks that touch each other merge only when they form a rectangle; an L-shape
  becomes two blocks with a visible seam between them.

## Adding a level

1. Create `levels/<level>/level.js` from the template above.
2. Create one `room-<id>.js` per room in the map.
3. In `index.html`, add the `<script>` tags after `walls.js`: `level.js` first, then its
   room files.
4. To play it, set `CONFIG.startLevel` in `game.js` to the level key.

## Adding a room to an existing level

1. Add its id to the level's `map` in `level.js`.
2. Create `room-<id>.js` from the empty template.
3. Add its `<script>` tag in `index.html`, after that level's `level.js`.

Only the `start` room is played for now; moving between rooms comes with doors.

## Checking a room

- Serve the game and open it (see `CLAUDE.md`). Refresh the script cache first, including
  the level and room files, or the browser may keep running the old room.
- Check the console. These warnings point at mistakes:
  - `Room has N rows, expected 12` or `Room row R has N cells, expected 24`: wrong size.
  - `unknown cell "?"`: a character that isn't in the table.
  - `room "B" isn't loaded (missing room-B.js?)`: a room named in the map with no
    file loaded, or its `<script>` tag is missing or comes before `level.js`.
- Other warnings: `Floor tile not found: ...` (a wrong file name in `floor`) and
  `floor tile "#" clashes with the solid cell` (a floor character that's a built-in one),
  and `has hole "..."; use "open" or "bordered"` (a misspelled hole setting).
- The `walls N` count in the debug readout shows how many wall blocks were built.
- **G** shows the grid lines over the floor, to check where tiles and walls fall.
- **B** rebuilds the room's walls (restores broken ones). It uses the room already in
  memory, so after editing a room file, reload the page.
