// Sandbox level, room A: the art layer (which tile each cell draws).
// Its logic is in room-A.js.
//
// One tile character per cell, from the level's tiles in level.js: capitals are 2x2
// tiles (each covers a 2x2 block starting on an even column and row), lowercase 1x1.
// Under a breakable wall, paint what it leaves behind: it shows once the wall breaks.

LEVELS.sandbox.roomTiles.A = [
  "........................",  // 0
  "........................",  // 1
  "..........KK............",  // 2
  "..........KK...h........",  // 3
  "....QQ.........h....KK..",  // 4
  "....QQ.........h....KK..",  // 5
  "........................",  // 6
  "........................",  // 7
  "..EEEE..................",  // 8
  "..EEEE..................",  // 9
  "..............hhh.......",  // 10
  "........................",  // 11
];
