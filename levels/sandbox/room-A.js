// Sandbox level, room A.
//
// A room is a CONFIG.arenaRows x CONFIG.arenaCols grid (12 rows of 24), one character per cell.
// Cell characters (walls.js, ROOM_CELLS, plus the level's floor tiles in level.js):
//   .  floor (default tile)
//   ,  floor (second tile)
//   o  open hole (shaft): touching it means falling
//   O  bordered hole (guardrail shaft): blocks movement, shots fly over
//   #  solid wall (indestructible; neighbouring cells merge into one block)
//   x  breakable wall (1x1, breaks on its own)

LEVELS.sandbox.rooms.A = [
  "########################",  // 0
  "#......................#",  // 1
  "#.........oo...........#",  // 2
  "#......#..oo...x.......#",  // 3
  "#...OO.#.......x.......#",  // 4
  "#...OO.#.......x.......#",  // 5
  "#......#...............#",  // 6
  "#......#...........#####",  // 7
  "#.,,,,.#...........#####",  // 8
  "#.,,,,.................#",  // 9
  "#.........####xxx......#",  // 10
  "########################",  // 11
];
