// Sandbox level, room A: one CSV grid of tiles (levels/tiles.js), 24 cells x 12 rows.
// A cell is a tile character with an optional rotation in degrees: "K", "K90".
//
// Tiles used:
//   #  wall (stops walking and shots)
//   x  crate (40 HP), turns into h when destroyed
//   y  tough crate (80 HP), turns into K: four of them cover a shaft
//   .  armored floor (default)     E  metal grating      h  small grating (1x1)
//   K  open shaft: touching it means falling
//   Q  guardrail shaft: the rail blocks walking, shots fly over

LEVELS.sandbox.rooms.A = `
#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#
#,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,g,#
#,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,g,#
#,.,.,.,.,.,.,#,h,.,.,K,K,.,.,x,c,.,.,.,y,y,g,#
#,.,.,.,.,.,.,#,h,.,.,K,K,.,.,x,c,.,.,.,y,y,g,#
#,.,.,Q,Q,.,.,#,h,.,.,.,.,.,.,x,c,.,.,.,.,.,g,#
#,.,.,Q,Q,.,.,#,h,.,.,.,.,.,.,c,c,.,.,.,.,.,g,#
#,.,.,.,.,.,.,#,h,.,.,.,.,.,.,.,.,.,.,#,#,#,#,#
#,.,.,.,.,.,.,#,h,.,.,.,.,.,.,.,.,.,.,#,#,#,#,#
#,j,E,E,E,E,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,.,g,#
#,j,E,E,E,E,.,.,.,.,#,#,#,#,x,x,x,.,.,.,.,.,g,#
#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#,#
`;
