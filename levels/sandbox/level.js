// Sandbox level: a single room, used for testing.
//
// A level file holds the level map; each room is its own file next to it
// (room-<id>.js), loaded after this one (see docs/design-decisions.md, D13).
//   map   — the level's room layout, one character per room slot ('.' = no room).
//           Each character is a room id; that room lives in room-<id>.js.
//   rooms — filled in by the room files.

LEVELS.sandbox = {
  name: "Sandbox",
  start: "A",       // the room the player starts in

  map: [
    "A",
  ],

  rooms: {},
};
