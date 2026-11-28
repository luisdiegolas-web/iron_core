// Sandbox level, room A.
//
// A room is a CONFIG.arenaRows x CONFIG.arenaCols grid (12 rows of 24), one character per cell.
// Cell characters (walls.js, ROOM_CELLS):
//   .  floor
//   #  solid wall (indestructible; neighbouring cells merge into one block)
//   x  breakable wall (1x1, breaks on its own)

LEVELS.sandbox.rooms.A = [
  "########################",  // 0
  "#......................#",  // 1
  "#......................#",  // 2
  "#......#.......x.......#",  // 3
  "#......#.......x.......#",  // 4
  "#......#.......x.......#",  // 5
  "#......#...............#",  // 6
  "#......#...........#####",  // 7
  "#......#...........#####",  // 8
  "#......................#",  // 9
  "#.........####xxx......#",  // 10
  "########################",  // 11
];
