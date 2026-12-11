// Pathfinding for ground enemies.
// The arena is split into the same grid cells the walls are built on. Each frame we
// flood outward from the player's cell (a "flow field"): every reachable cell learns
// how many steps it is from the player. An enemy just steps to whichever neighboring
// cell is closer. Destroyed walls open new routes immediately because the grid is
// rebuilt from the current colliders every time. Harmful triggers (open holes)
// block cells too: enemies route around them rather than fall in.
// Uses globals from game.js / walls.js / holes.js (CONFIG, width, height,
// movementBlockers, triggers, TRIGGER_ACTIONS, segmentHitsBox).

// Everything ground enemies route around: what blocks walking (impassable walls and
// guardrails) and harmful triggers (open holes).
function navObstacles() {
  const harmful = triggers.filter((t) => (TRIGGER_ACTIONS[t.action] || {}).harmful);
  return movementBlockers().concat(harmful);
}

const nav = {
  cols: 0,
  rows: 0,
  blocked: new Uint8Array(0), // 1 = a wall or hole covers this cell
  dist: new Int32Array(0),    // steps to the player's cell, -1 = unreachable
  queue: new Int32Array(0),
};

// 8 directions: orthogonal first, then diagonals.
const NAV_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function navCell(x, y) {
  const G = CONFIG.gridSize;
  return {
    c: Math.min(Math.max(Math.floor(x / G), 0), nav.cols - 1),
    r: Math.min(Math.max(Math.floor(y / G), 0), nav.rows - 1),
  };
}

function navFree(c, r) {
  return c >= 0 && r >= 0 && c < nav.cols && r < nav.rows && !nav.blocked[r * nav.cols + c];
}

// Diagonal steps are only allowed when both side cells are open (no cutting wall corners).
function navCanStep(c, r, dc, dr) {
  if (!navFree(c + dc, r + dr)) return false;
  if (dc !== 0 && dr !== 0) return navFree(c + dc, r) && navFree(c, r + dr);
  return true;
}

function buildNavGrid() {
  const G = CONFIG.gridSize;
  nav.cols = Math.ceil(width / G);
  nav.rows = Math.ceil(height / G);
  const n = nav.cols * nav.rows;
  if (nav.blocked.length !== n) {
    nav.blocked = new Uint8Array(n);
    nav.dist = new Int32Array(n);
    nav.queue = new Int32Array(n);
  }
  nav.blocked.fill(0);
  for (const w of navObstacles()) {
    const c0 = Math.floor(w.x / G);
    const c1 = Math.ceil((w.x + w.w) / G) - 1;
    const r0 = Math.floor(w.y / G);
    const r1 = Math.ceil((w.y + w.h) / G) - 1;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (c >= 0 && r >= 0 && c < nav.cols && r < nav.rows) nav.blocked[r * nav.cols + c] = 1;
      }
    }
  }
}

// Recomputes step counts from the target (the player) to every reachable cell.
function updateFlowField(tx, ty) {
  buildNavGrid();
  nav.dist.fill(-1);
  const start = navCell(tx, ty);
  const startIdx = start.r * nav.cols + start.c;
  nav.dist[startIdx] = 0;
  let head = 0;
  let tail = 0;
  nav.queue[tail++] = startIdx;

  while (head < tail) {
    const idx = nav.queue[head++];
    const c = idx % nav.cols;
    const r = (idx - c) / nav.cols;
    for (const [dc, dr] of NAV_DIRS) {
      if (!navCanStep(c, r, dc, dr)) continue;
      const nIdx = (r + dr) * nav.cols + (c + dc);
      if (nav.dist[nIdx] !== -1) continue;
      nav.dist[nIdx] = nav.dist[idx] + 1;
      nav.queue[tail++] = nIdx;
    }
  }
}

// Where a ground enemy at (x, y) should head next: the center of the neighboring
// cell that is closest to the player. Ties go to the one nearer the player in a
// straight line. Returns null if the player can't be reached from here.
function flowTarget(x, y, tx, ty) {
  const G = CONFIG.gridSize;
  const { c, r } = navCell(x, y);
  const here = nav.dist[r * nav.cols + c];
  if (here <= 0) return here === 0 ? { x: tx, y: ty } : null;

  let best = null;
  let bestDist = Infinity;
  let bestEuclid = Infinity;
  for (const [dc, dr] of NAV_DIRS) {
    if (!navCanStep(c, r, dc, dr)) continue;
    const d = nav.dist[(r + dr) * nav.cols + (c + dc)];
    if (d < 0 || d >= here) continue; // only cells that actually get closer
    const cx = (c + dc + 0.5) * G;
    const cy = (r + dr + 0.5) * G;
    const e = Math.hypot(cx - tx, cy - ty);
    if (d < bestDist || (d === bestDist && e < bestEuclid)) {
      best = { x: cx, y: cy };
      bestDist = d;
      bestEuclid = e;
    }
  }
  return best;
}

// Can a circle of radius r travel in a straight line from (x0,y0) to (x1,y1)
// without touching any wall or hole? (They're grown by r, then we test the center line.)
function hasClearPath(x0, y0, x1, y1, r) {
  for (const w of navObstacles()) {
    const grown = { x: w.x - r, y: w.y - r, w: w.w + 2 * r, h: w.h + 2 * r };
    if (segmentHitsBox(x0, y0, x1, y1, grown)) return false;
  }
  return true;
}
