// Sandbox level: a single room, used for testing.
//
// A level file holds the level map and the level's cells and tiles. Each room is two
// files next to it, loaded after this one (see docs/design-decisions.md, D13):
//   room-<id>.js        the logic layer: what each cell does
//   room-<id>-tiles.js  the art layer: which tile each cell draws
//
//   map    — the level's room layout, one character per room slot ('.' = no room).
//            Each character is a room id.
//   cells  — logic characters (see walls.js, DEFAULT_CELLS). Built in: "." floor,
//            "#" solid wall, "x" breakable wall, "o" open hole, "O" bordered hole.
//            An entry here adds a character or is merged over a built-in one:
//              kind = "floor", "solid", "breakable" or "hole"; hole = "open" / "bordered"
//              hp, destroyed = breakables: hit points, and the logic character the
//              cell becomes when destroyed (default ".")
//   tiles  — art characters (see floor.js): file = image in Resources/Tiles/,
//            dimension = how many cells per side one tile image covers,
//            hole = "open" / "bordered" for shaft art. "." is the default tile.
//            Capital letters are 2x2 tiles, lowercase letters 1x1.
//   deep   — the deep layer seen through holes (see floor.js): file = image in
//            Resources/Backgrounds/, darken = 0..1 black over it, blur = px.
//   rooms, roomTiles — filled in by the room files.

LEVELS.sandbox = {
  name: "Sandbox",
  start: "A",       // the room the player starts in

  map: [
    "A",
  ],

  deep: { file: "deep_coolant_pipes.jpg", darken: 0, blur: 0 },   // already dimmed in the image

  cells: {
    "y": { kind: "breakable", hp: 80, destroyed: "o" },   // tough crate hiding a shaft
  },

  tiles: {
    // "." is the default tile: new rooms and unknown characters draw it.
    ".": { file: "04_armored_floor_512.png", dimension: 2 },

    // Capitals are 2x2 cells; the same letter in lowercase is that tile at 1x1.
    // Letters follow the file numbers (O is skipped: it means a bordered hole in the
    // logic layer).
    // Floors
    "A": { file: "01_coolant_walkway_512.png", dimension: 2 },
    "a": { file: "01_coolant_walkway_512.png", dimension: 1 },
    "B": { file: "02_maintenance_hatch_512.png", dimension: 2 },
    "b": { file: "02_maintenance_hatch_512.png", dimension: 1 },
    "C": { file: "03_glass_floor_512.png", dimension: 2 },
    "c": { file: "03_glass_floor_512.png", dimension: 1 },
    "D": { file: "04_armored_floor_512.png", dimension: 2 },
    "d": { file: "04_armored_floor_512.png", dimension: 1 },
    "E": { file: "05_metal_grating_512.png", dimension: 2 },
    "e": { file: "05_metal_grating_512.png", dimension: 1 },
    "F": { file: "06_simple_armored_floor_512.png", dimension: 2 },
    "f": { file: "06_simple_armored_floor_512.png", dimension: 1 },
    "G": { file: "07_simple_maintenance_hatch_512.png", dimension: 2 },
    "g": { file: "07_simple_maintenance_hatch_512.png", dimension: 1 },
    "H": { file: "08_simple_grating_512.png", dimension: 2 },
    "h": { file: "08_simple_grating_512.png", dimension: 1 },
    "I": { file: "09_simple_glass_floor_512.png", dimension: 2 },
    "i": { file: "09_simple_glass_floor_512.png", dimension: 1 },
    "J": { file: "10_simple_coolant_floor_512.png", dimension: 2 },
    "j": { file: "10_simple_coolant_floor_512.png", dimension: 1 },
    // Open shafts (logic "o")
    "K": { file: "01_rounded_shaft_512.png", dimension: 2, hole: "open" },
    "k": { file: "01_rounded_shaft_512.png", dimension: 1, hole: "open" },
    "L": { file: "02_reinforced_shaft_512.png", dimension: 2, hole: "open" },
    "l": { file: "02_reinforced_shaft_512.png", dimension: 1, hole: "open" },
    "M": { file: "03_thin_shaft_512.png", dimension: 2, hole: "open" },
    "m": { file: "03_thin_shaft_512.png", dimension: 1, hole: "open" },
    "N": { file: "04_vented_shaft_512.png", dimension: 2, hole: "open" },
    "n": { file: "04_vented_shaft_512.png", dimension: 1, hole: "open" },
    "P": { file: "05_angular_shaft_512.png", dimension: 2, hole: "open" },
    "p": { file: "05_angular_shaft_512.png", dimension: 1, hole: "open" },
    // Guardrail shafts (logic "O")
    "Q": { file: "guardrail_open_shaft_01_512.png", dimension: 2, hole: "bordered" },
    "q": { file: "guardrail_open_shaft_01_512.png", dimension: 1, hole: "bordered" },
    "R": { file: "guardrail_open_shaft_02_512.png", dimension: 2, hole: "bordered" },
    "r": { file: "guardrail_open_shaft_02_512.png", dimension: 1, hole: "bordered" },
    "S": { file: "guardrail_open_shaft_03_512.png", dimension: 2, hole: "bordered" },
    "s": { file: "guardrail_open_shaft_03_512.png", dimension: 1, hole: "bordered" },
    "T": { file: "guardrail_open_shaft_04_512.png", dimension: 2, hole: "bordered" },
    "t": { file: "guardrail_open_shaft_04_512.png", dimension: 1, hole: "bordered" },
    "U": { file: "guardrail_open_shaft_05_512.png", dimension: 2, hole: "bordered" },
    "u": { file: "guardrail_open_shaft_05_512.png", dimension: 1, hole: "bordered" },
  },

  rooms: {},
  roomTiles: {},
};
