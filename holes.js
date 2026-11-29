// Holes in the floor (docs/design-decisions.md, D12).
//
// A hole is a floor tile marked with `hole` in the level's floor tiles (level.js):
//   "o": { file: "01_rounded_shaft_512.png", dimension: 2, hole: "open" }
//   "O": { file: "guardrail_open_shaft_01_512.png", dimension: 2, hole: "bordered" }
// - open:     ground units can walk in. Touching it makes them fall: the player dies,
//             an enemy is killed.
// - bordered: the guardrail blocks ground movement like a wall.
// Shots fly over both. Ground enemies' pathfinding avoids both. What shows through
// the hole is the dark background for now (the painted deep layer comes later).
// Uses globals from game.js / walls.js (CONFIG, mergeCells, cellKind,
// playerWallPush, circleWallPush) at call time.

const HOLE = {
  rimInset: 8,    // px of an open hole's edge that's still floor (the shaft art's rim)
  fallTime: 0.6,  // seconds the fall animation takes
};

const openHoles = [];      // where touching means falling: hole cells inset by the rim
const borderedHoles = [];  // full hole cells; block ground movement (walls.js, movementBlockers)

// Rebuilt with the room's walls (buildWalls). Neighbouring hole cells merge into
// rectangles, like solid walls.
function buildHoles(room) {
  openHoles.length = 0;
  borderedHoles.length = 0;
  const G = CONFIG.gridSize;
  const k = HOLE.rimInset;
  const kind = (c, r) => cellKind(room[r][c]);

  for (const m of mergeCells(room, (c, r) => kind(c, r) === "openHole")) {
    openHoles.push({ x: m.col * G + k, y: m.row * G + k, w: m.cols * G - 2 * k, h: m.rows * G - 2 * k });
  }
  for (const m of mergeCells(room, (c, r) => kind(c, r) === "borderedHole")) {
    borderedHoles.push({ x: m.col * G, y: m.row * G, w: m.cols * G, h: m.rows * G });
  }
}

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
