// Sandbox level: a single room, used for testing.
//
// A level file holds the level's name, start room, map and deep layer. Each room is a
// file next to it, loaded after this one: room-<id>.js, one CSV grid of tiles from the
// master tile list, levels/tiles.js (see docs/design-decisions.md, D13 and D17).
//
//   map    — the level's room layout, one character per room slot ('.' = no room).
//            Each character is a room id.
//   deep   — the deep layer seen through holes (see floor.js): file = image in
//            Resources/Backgrounds/, darken = 0..1 black over it, blur = px.
//   rooms  — filled in by the room files.

LEVELS.sandbox = {
  name: "Sandbox",
  start: "A",       // the room the player starts in

  map: [
    "A",
  ],

  deep: { file: "deep_coolant_pipes.jpg", darken: 0, blur: 0 },   // already dimmed in the image

  rooms: {},
};
