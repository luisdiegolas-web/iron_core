// Sandbox level: a single room, used for testing.
//
// A level file holds the level map; each room is its own file next to it
// (room-<id>.js), loaded after this one (see docs/design-decisions.md, D13).
//   map   — the level's room layout, one character per room slot ('.' = no room).
//           Each character is a room id; that room lives in room-<id>.js.
//   floor — floor tiles: which image each floor character draws (files in Resources/Tiles/).
//           dimension = how many cells per side one tile image covers (2 = 2x2 cells).
//           "." is the default floor, also drawn under walls.
//   rooms — filled in by the room files.

LEVELS.sandbox = {
  name: "Sandbox",
  start: "A",       // the room the player starts in

  map: [
    "A",
  ],

  floor: {
    ".": { file: "04_armored_floor_512.png", dimension: 2 },
    ",": { file: "05_metal_grating_512.png", dimension: 2 },
  },

  rooms: {},
};
