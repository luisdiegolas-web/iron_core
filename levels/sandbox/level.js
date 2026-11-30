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
//   rooms, roomTiles — filled in by the room files.

LEVELS.sandbox = {
  name: "Sandbox",
  start: "A",       // the room the player starts in

  map: [
    "A",
  ],

  cells: {
    "y": { kind: "breakable", hp: 80, destroyed: "o" },   // tough crate hiding a shaft
  },

  tiles: {
    // Floors, detailed
    ".": { file: "04_armored_floor_512.png", dimension: 2 },
    ",": { file: "05_metal_grating_512.png", dimension: 2 },
    "c": { file: "01_coolant_walkway_512.png", dimension: 2 },
    "h": { file: "02_maintenance_hatch_512.png", dimension: 2 },
    "g": { file: "03_glass_floor_512.png", dimension: 2 },
    // Floors, simple
    "A": { file: "06_simple_armored_floor_512.png", dimension: 2 },
    "H": { file: "07_simple_maintenance_hatch_512.png", dimension: 2 },
    "R": { file: "08_simple_grating_512.png", dimension: 2 },
    "G": { file: "09_simple_glass_floor_512.png", dimension: 2 },
    "C": { file: "10_simple_coolant_floor_512.png", dimension: 2 },
    "-": { file: "08_simple_grating_512.png", dimension: 1 },   // small grating, 1 cell
    // Open shafts (logic "o")
    "1": { file: "01_rounded_shaft_512.png", dimension: 2, hole: "open" },
    "2": { file: "02_reinforced_shaft_512.png", dimension: 2, hole: "open" },
    "3": { file: "03_thin_shaft_512.png", dimension: 2, hole: "open" },
    "4": { file: "04_vented_shaft_512.png", dimension: 2, hole: "open" },
    "5": { file: "05_angular_shaft_512.png", dimension: 2, hole: "open" },
    // Guardrail shafts (logic "O")
    "6": { file: "guardrail_open_shaft_01_512.png", dimension: 2, hole: "bordered" },
    "7": { file: "guardrail_open_shaft_02_512.png", dimension: 2, hole: "bordered" },
    "8": { file: "guardrail_open_shaft_03_512.png", dimension: 2, hole: "bordered" },
    "9": { file: "guardrail_open_shaft_04_512.png", dimension: 2, hole: "bordered" },
    "0": { file: "guardrail_open_shaft_05_512.png", dimension: 2, hole: "bordered" },
  },

  rooms: {},
  roomTiles: {},
};
