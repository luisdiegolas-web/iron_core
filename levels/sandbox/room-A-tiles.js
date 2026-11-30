// Sandbox level, room A: the art layer (which tile each cell draws).
// Its logic is in room-A.js.
//
// One tile character per cell, from the level's tiles in level.js. A tile with
// dimension 2 covers a 2x2 block starting on an even column and row.
// Under a breakable wall, paint what it leaves behind: it shows once the wall breaks.

LEVELS.sandbox.roomTiles.A = [
  "........................",  // 0
  "........................",  // 1
  "..........11............",  // 2
  "..........11...-........",  // 3
  "....66.........-....11..",  // 4
  "....66.........-....11..",  // 5
  "........................",  // 6
  "........................",  // 7
  "..,,,,..................",  // 8
  "..,,,,..................",  // 9
  "..............---.......",  // 10
  "........................",  // 11
];
