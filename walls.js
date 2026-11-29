// Walls: axis-aligned blocks that stop shots and block the player.
// Two kinds:
//   "solid"     — indestructible
//   "breakable" — has HP, cracks as it takes shots, shatters when HP hits 0
// Uses globals from game.js / shots.js (ctx, player, CONFIG, width, height, SHOT, spawnImpact) at call time.

const WALL = {
  solid: { fill: "#2d333b", stroke: "#768390", inner: "#22272e" },
  breakable: { fill: "#7d4e12", stroke: "#d29922", brace: "#9e6a1c", hp: 40 },
  hitFlashTime: 0.08,
  hitShake: 2,        // px the breakable wall jitters on a hit
  debrisCount: 14,
};

// ---------- Levels and rooms ----------
// Level files register themselves here: levels/<level>/level.js adds the level and
// its map, then each levels/<level>/room-<id>.js adds one room to level.rooms.
// Each room is a matrix: CONFIG.arenaRows strings of CONFIG.arenaCols characters.
const LEVELS = {};

// What each room cell character means. A level can add more floor characters with
// its own tiles (level.floor, see floor.js). Anything else is treated as floor (with a warning).
const ROOM_CELLS = {
  ".": "floor",
  "#": "solid",
  "x": "breakable",
};

// The room currently being played: the start room of CONFIG.startLevel.
function currentRoom() {
  const level = LEVELS[CONFIG.startLevel];
  checkLevel(level);
  return level.rooms[level.start];
}

// Warns about rooms named in the level map (or as the start) that have no room file
// loaded, and floor characters that clash with the built-in cells.
function checkLevel(level) {
  for (const [ch, tile] of Object.entries(level.floor || {})) {
    if (ch in ROOM_CELLS && ROOM_CELLS[ch] !== "floor") {
      console.warn(`Level "${level.name}": floor tile "${ch}" clashes with the ${ROOM_CELLS[ch]} cell`);
    }
    if (tile.hole !== undefined && tile.hole !== "open" && tile.hole !== "bordered") {
      console.warn(`Level "${level.name}": floor tile "${ch}" has hole "${tile.hole}"; use "open" or "bordered"`);
    }
  }
  const ids = new Set(level.map.join("").replace(/\./g, ""));
  ids.add(level.start);
  for (const id of ids) {
    if (!level.rooms[id]) console.warn(`Level "${level.name}": room "${id}" isn't loaded (missing room-${id}.js?)`);
  }
}

// Checks a room's size and characters; logs what's wrong rather than failing.
function checkRoom(room) {
  const floorTiles = LEVELS[CONFIG.startLevel].floor || {};
  if (room.length !== CONFIG.arenaRows) {
    console.warn(`Room has ${room.length} rows, expected ${CONFIG.arenaRows}`);
  }
  room.forEach((row, r) => {
    if (row.length !== CONFIG.arenaCols) {
      console.warn(`Room row ${r} has ${row.length} cells, expected ${CONFIG.arenaCols}`);
    }
    for (const ch of row) {
      if (!(ch in ROOM_CELLS) && !(ch in floorTiles)) console.warn(`Room row ${r}: unknown cell "${ch}", using floor`);
    }
  });
}

const walls = [];
const debris = [];

function makeWall(col, row, wc, hc, type) {
  const G = CONFIG.gridSize;
  return {
    x: col * G,
    y: row * G,
    w: wc * G,
    h: hc * G,
    type,
    hp: type === "breakable" ? WALL.breakable.hp : Infinity,
    maxHp: type === "breakable" ? WALL.breakable.hp : Infinity,
    hitTimer: 0,
    cracks: type === "breakable" ? makeCracks(wc * G, hc * G) : null,
  };
}

// What a room cell character is: a built-in cell (ROOM_CELLS), a hole from the
// level's floor tiles ("openHole" / "borderedHole", see holes.js), or floor.
function cellKind(ch) {
  if (ch in ROOM_CELLS) return ROOM_CELLS[ch];
  const tile = (LEVELS[CONFIG.startLevel].floor || {})[ch];
  if (tile && tile.hole === "open") return "openHole";
  if (tile && tile.hole === "bordered") return "borderedHole";
  return "floor";
}

// Merges the room cells where test(col, row) is true into rectangles: horizontal
// runs first, then identical runs on the rows below (a run that's part of a longer
// one below doesn't merge). Returns [{ col, row, cols, rows }] in cells.
function mergeCells(room, test) {
  const rows = Math.min(room.length, CONFIG.arenaRows);
  const cols = CONFIG.arenaCols;
  const used = room.map(() => new Array(cols).fill(false));
  const free = (c, r) => c >= 0 && c < cols && !used[r][c] && test(c, r);
  const out = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!free(c, r)) continue;
      let c2 = c;     // run end (inclusive) on this row
      while (free(c2 + 1, r)) c2++;
      let r2 = r;     // grow down while the next row has the same run, not longer
      const sameRun = (rr) => {
        for (let cc = c; cc <= c2; cc++) if (!free(cc, rr)) return false;
        return !free(c - 1, rr) && !free(c2 + 1, rr);
      };
      while (r2 + 1 < rows && sameRun(r2 + 1)) r2++;
      for (let rr = r; rr <= r2; rr++) for (let cc = c; cc <= c2; cc++) used[rr][cc] = true;
      out.push({ col: c, row: r, cols: c2 - c + 1, rows: r2 - r + 1 });
    }
  }
  return out;
}

// Builds the walls (and holes) of the current room. Breakable cells stay 1x1 so
// each block breaks on its own. Solid cells merge into rectangles so a wall draws
// as one block, not a row of tiles.
function buildWalls() {
  walls.length = 0;
  debris.length = 0;
  invalidateFloor();   // floor.js: the floor is redrawn for the (re)built room
  const room = currentRoom();
  if (!room) {         // checkLevel() already warned
    buildHoles([]);
    return;
  }
  checkRoom(room);
  const kind = (c, r) => cellKind(room[r][c]);

  for (const m of mergeCells(room, (c, r) => kind(c, r) === "solid")) {
    walls.push(makeWall(m.col, m.row, m.cols, m.rows, "solid"));
  }
  for (let r = 0; r < Math.min(room.length, CONFIG.arenaRows); r++) {
    for (let c = 0; c < CONFIG.arenaCols; c++) {
      if (kind(c, r) === "breakable") walls.push(makeWall(c, r, 1, 1, "breakable"));
    }
  }
  buildHoles(room);    // holes.js
}

// A few random crack lines per breakable block, revealed as it loses HP.
function makeCracks(w, h) {
  const cracks = [];
  for (let i = 0; i < 3; i++) {
    const pts = [];
    let x = w * (0.2 + Math.random() * 0.6);
    let y = Math.random() < 0.5 ? 0 : h;
    const dir = y === 0 ? 1 : -1;
    pts.push([x, y]);
    for (let s = 0; s < 4; s++) {
      x = Math.min(Math.max(x + (Math.random() - 0.5) * w * 0.4, 2), w - 2);
      y += dir * h * (0.12 + Math.random() * 0.14);
      pts.push([x, y]);
    }
    cracks.push(pts);
  }
  return cracks;
}

// ---------- Shot collision ----------

// Does a segment (a bullet's path this frame) enter the box?
// Returns { t, x, y, nx, ny } for the entry point and face normal, or null.
function segmentHitsBox(x0, y0, x1, y1, b) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let tmin = -Infinity;
  let tmax = Infinity;
  let nx = 0;
  let ny = 0;

  if (dx === 0) {
    if (x0 < b.x || x0 > b.x + b.w) return null;
  } else {
    let t1 = (b.x - x0) / dx;
    let t2 = (b.x + b.w - x0) / dx;
    let n = -1; // entering through the left face
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      n = 1;    // entering through the right face
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = n;
      ny = 0;
    }
    tmax = Math.min(tmax, t2);
  }

  if (dy === 0) {
    if (y0 < b.y || y0 > b.y + b.h) return null;
  } else {
    let t1 = (b.y - y0) / dy;
    let t2 = (b.y + b.h - y0) / dy;
    let n = -1; // top face
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      n = 1;    // bottom face
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = n;
    }
    tmax = Math.min(tmax, t2);
  }

  if (tmin > tmax || tmax < 0 || tmin > 1) return null;
  const t = Math.max(tmin, 0); // started inside (point-blank) → hit immediately
  return { t, x: x0 + dx * t, y: y0 + dy * t, nx, ny };
}

function onWallHit(wall, hit, shot) {
  spawnImpact(hit.x, hit.y, hit.nx, hit.ny, shot.dx, shot.dy);
  if (wall.type !== "breakable") return;

  wall.hp -= SHOT.damage;
  wall.hitTimer = WALL.hitFlashTime;
  if (wall.hp <= 0) destroyWall(wall);
}

function destroyWall(wall) {
  walls.splice(walls.indexOf(wall), 1);
  spawnDebris(wall.x, wall.y, wall.w, wall.h, WALL.breakable.fill, WALL.breakable.stroke);
}

// Burst of tumbling chunks from a rectangular area. Used by breakable walls and enemies.
function spawnDebris(x, y, w, h, fill, stroke, count = WALL.debrisCount) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 80 + Math.random() * 260;
    const life = 0.4 + Math.random() * 0.5;
    debris.push({
      x: x + Math.random() * w,
      y: y + Math.random() * h,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      size: 3 + Math.random() * 6,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 14,
      life,
      maxLife: life,
      fill,
      stroke,
    });
  }
}

// ---------- Circle collision (enemies) ----------

// Push { x, y } that moves a circle out of a wall box, or null if not overlapping.
function circleWallPush(x, y, r, wall) {
  const cx = Math.min(Math.max(x, wall.x), wall.x + wall.w);
  const cy = Math.min(Math.max(y, wall.y), wall.y + wall.h);
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= r) return null;
  if (d > 0) return { x: (dx / d) * (r - d), y: (dy / d) * (r - d) };

  // Center is inside the box: leave through the nearest face.
  const left = x - wall.x;
  const right = wall.x + wall.w - x;
  const top = y - wall.y;
  const bottom = wall.y + wall.h - y;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: -(left + r), y: 0 };
  if (m === right) return { x: right + r, y: 0 };
  if (m === top) return { x: 0, y: -(top + r) };
  return { x: 0, y: bottom + r };
}

// Walls and bordered holes (holes.js) both block ground movement; shots only hit walls.
function movementBlockers() {
  return borderedHoles.length ? walls.concat(borderedHoles) : walls;
}

function resolveCircleWalls(obj, r) {
  for (const w of movementBlockers()) {
    const p = circleWallPush(obj.x, obj.y, r, w);
    if (p) {
      obj.x += p.x;
      obj.y += p.y;
    }
  }
}

// ---------- Player collision ----------

// Separating-axis test between the player's rotated square and a wall box.
// Returns the push { x, y } that moves the player out, or null if not touching.
function playerWallPush(wall) {
  const half = CONFIG.baseSize / 2;
  const ux = Math.cos(player.baseAngle);
  const uy = Math.sin(player.baseAngle);
  const hw = wall.w / 2;
  const hh = wall.h / 2;
  const cx = player.x - (wall.x + hw); // wall center → player center
  const cy = player.y - (wall.y + hh);

  const axes = [[1, 0], [0, 1], [ux, uy], [-uy, ux]];
  let best = Infinity;
  let bx = 0;
  let by = 0;
  for (const [ax, ay] of axes) {
    const rPlayer = half * (Math.abs(ax * ux + ay * uy) + Math.abs(-ax * uy + ay * ux));
    const rWall = hw * Math.abs(ax) + hh * Math.abs(ay);
    const d = cx * ax + cy * ay;
    const overlap = rPlayer + rWall - Math.abs(d);
    if (overlap <= 0) return null; // found a gap: no collision
    if (overlap < best) {
      best = overlap;
      const s = d < 0 ? -1 : 1;    // push away from the wall
      bx = ax * s;
      by = ay * s;
    }
  }
  return { x: bx * best, y: by * best };
}

function resolvePlayerWalls() {
  // Nearest walls first, so sliding along a row of blocks doesn't snag on the seams.
  const byDistance = movementBlockers()
    .map((w) => ({ w, d: Math.hypot(player.x - (w.x + w.w / 2), player.y - (w.y + w.h / 2)) }))
    .sort((a, b) => a.d - b.d);
  for (const { w } of byDistance) {
    const push = playerWallPush(w);
    if (push) {
      player.x += push.x;
      player.y += push.y;
    }
  }
}

// ---------- Update / Render ----------

function updateWalls(dt) {
  for (const w of walls) w.hitTimer = Math.max(0, w.hitTimer - dt);

  for (let i = debris.length - 1; i >= 0; i--) {
    const p = debris[i];
    p.life -= dt;
    if (p.life <= 0) {
      debris.splice(i, 1);
      continue;
    }
    const drag = Math.exp(-4 * dt);
    p.vx *= drag;
    p.vy *= drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
  }
}

function drawSolidWall(w) {
  const c = WALL.solid;
  ctx.fillStyle = c.fill;
  ctx.fillRect(w.x, w.y, w.w, w.h);
  ctx.strokeStyle = c.inner;
  ctx.lineWidth = 2;
  ctx.strokeRect(w.x + 5, w.y + 5, w.w - 10, w.h - 10);
  ctx.strokeStyle = c.stroke;
  ctx.strokeRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
}

function drawBreakableWall(w) {
  const c = WALL.breakable;
  const t = w.hitTimer / WALL.hitFlashTime;
  const shake = t * WALL.hitShake;
  const x = w.x + (Math.random() - 0.5) * 2 * shake;
  const y = w.y + (Math.random() - 0.5) * 2 * shake;

  ctx.save();
  ctx.translate(x, y);

  // Crate body with cross bracing.
  ctx.fillStyle = c.fill;
  ctx.fillRect(0, 0, w.w, w.h);
  ctx.strokeStyle = c.brace;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.lineTo(w.w - 6, w.h - 6);
  ctx.moveTo(w.w - 6, 6);
  ctx.lineTo(6, w.h - 6);
  ctx.stroke();
  ctx.strokeStyle = c.stroke;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w.w - 2, w.h - 2);

  // Cracks appear as HP drops.
  const damage = 1 - w.hp / w.maxHp;
  const shown = Math.ceil(damage * w.cracks.length);
  ctx.strokeStyle = "rgba(15, 8, 0, 0.85)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < shown; i++) {
    const pts = w.cracks[i];
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
    ctx.stroke();
  }

  // White flash on hit.
  if (t > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.6 * t})`;
    ctx.fillRect(0, 0, w.w, w.h);
  }

  ctx.restore();
}

function drawWalls() {
  for (const w of walls) {
    if (w.type === "breakable") drawBreakableWall(w);
    else drawSolidWall(w);
  }

  for (const p of debris) {
    const a = p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.fill;
    ctx.strokeStyle = p.stroke;
    ctx.lineWidth = 1;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    ctx.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size);
    ctx.restore();
  }
}
