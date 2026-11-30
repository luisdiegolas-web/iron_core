// Sandbox level, room A: the logic layer (what each cell does).
// Its art is in room-A-tiles.js.
//
// A room is a CONFIG.arenaRows x CONFIG.arenaCols grid (12 rows of 24), one character per cell.
// Logic characters (built in, plus the level's cells in level.js):
//   .  floor
//   #  solid wall (indestructible; neighbouring cells merge into one block)
//   x  breakable wall (1x1, breaks on its own)
//   y  tough breakable wall (80 HP); becomes an open hole, so build it in 2x2 blocks
//   o  open hole: touching it means falling
//   O  bordered hole (guardrail): blocks movement, shots fly over

LEVELS.sandbox.rooms.A = [
  "########################",  // 0
  "#......................#",  // 1
  "#.........oo...........#",  // 2
  "#......#..oo...x.......#",  // 3
  "#...OO.#.......x....yy.#",  // 4
  "#...OO.#.......x....yy.#",  // 5
  "#......#...............#",  // 6
  "#......#...........#####",  // 7
  "#......#...........#####",  // 8
  "#......................#",  // 9
  "#.........####xxx......#",  // 10
  "########################",  // 11
];
