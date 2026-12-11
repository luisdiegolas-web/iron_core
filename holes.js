// Holes and triggers (docs/design-decisions.md, D12 and D17).
//
// A trigger is a tile whose collider has the "trigger" attribute and an action
// (levels/tiles.js). walls.js builds them from the room (buildColliders):
//   triggers  - every trigger collider: { x, y, w, h, action, cells }
//   openHoles - the triggers with action "fall": open holes. Touching one makes ground
//               units fall: the player dies, an enemy is killed. Their rect is the
//               collider rect set in tiles.js (for the shafts, the middle of the pit).
// Enemies and pathfinding keep clear of harmful triggers (TRIGGER_ACTIONS); shots fly
// over them. Guardrails are impassable tiles (barriers in walls.js), not triggers.
// What shows through a hole is the level's deep layer (floor.js).
// Uses globals from config.js / walls.js (CONFIG, playerWallPush, circleWallPush)
// at call time.

const HOLE = {
  fallTime: 0.6,   // seconds the fall animation takes
};

const triggers = [];   // every trigger collider in the room
const openHoles = [];  // triggers with action "fall"

// The open hole the player's base touches, or null.
function playerOpenHole() {
  return openHoles.find((h) => playerWallPush(h)) || null;
}

// The open hole a circle touches, or null.
function circleOpenHole(x, y, r) {
  return openHoles.find((h) => circleWallPush(x, y, r, h)) || null;
}

// Stops a ground enemy's own walking at an open hole's edge: pathfinding steers
// toward cell centers in straight lines and can clip a hole's corner, and an enemy
// pressing into the player gets pushed back. Knockback (from shots and its own melee
// hits) is applied after this, so it can still drop the enemy in.
function keepOutOfOpenHoles(obj, r) {
  for (const h of openHoles) {
    // A hair past r: pushed to exactly r, rounding can still read as touching.
    const p = circleWallPush(obj.x, obj.y, r + 0.05, h);
    if (p) {
      obj.x += p.x;
      obj.y += p.y;
    }
  }
}

// Where something falling at (x, y) into hole h drifts to: the middle of the hole,
// or for a long hole, the nearest point on its middle line.
function fallTarget(h, x, y) {
  const q = Math.min(h.w, h.h) / 2;
  return {
    x: Math.min(Math.max(x, h.x + q), h.x + h.w - q),
    y: Math.min(Math.max(y, h.y + q), h.y + h.h - q),
  };
}

// 0 → 1 over HOLE.fallTime, given how long the fall has been going.
function fallProgress(elapsed) {
  return Math.min(1, elapsed / HOLE.fallTime);
}

// Scale and opacity for drawing something mid-fall: shrinks and fades as it drops.
function fallLook(progress) {
  const p = progress * progress;   // starts slow, speeds up
  return { scale: 1 - 0.85 * p, alpha: 1 - p };
}
