// Game settings shared by the game (index.html) and the room editor (editor.html).
// Loaded first, so every other script can use CONFIG.

const CONFIG = {
  baseSize: 55,          // collision square side length; the chassis sprite fits it
  baseTurnSpeed: 10,     // how fast the base turns to face its movement direction
  cockpitLength: 20.6,   // turret nose (muzzle) distance from center; matches the sprite's tip
  cockpitWidth: 16.3,    // fallback triangle base width
  gridSize: 48,

  // Game frame: play area + HUD panel on its right, in grid cells. Fixed size, never scaled.
  arenaCols: 24,
  arenaRows: 12,
  hudCols: 4,

  startLevel: "sandbox",   // key in LEVELS (levels/*.js)
};
