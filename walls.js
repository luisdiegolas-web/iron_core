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
// Level files register themselves here. levels/<level>/level.js adds the level, its
// map, and its `cells` (logic) and `tiles` (art). Each room is two files (D13):
//   room-<id>.js        the logic layer: what each cell does (floor, walls, holes)
//   room-<id>-tiles.js  the art layer: which tile each cell draws (floor.js)
// Both are CONFIG.arenaRows strings of CONFIG.arenaCols characters.
const LEVELS = {};

// Built-in logic characters. A level's `cells` adds more and can override these; a
// level entry is merged over the built-in one, so `"x": { hp: 60 }` keeps x breakable.
// Each cell:
//   kind      - "floor" (default), "solid", "breakable" or "hole"
//   hole      - holes: "open" (touching it means falling) or "bordered" (blocks movement)
//   hp        - breakable: hit points (default WALL.breakable.hp)
//   destroyed - breakable: the logic character its cell becomes when destroyed
//               (default "."). The art doesn't change: the art layer already shows
//               what's under the wall.
const DEFAULT_CELLS = {
  ".": { kind: "floor" },
  "#": { kind: "solid" },
  "x": { kind: "breakable" },
  "o": { kind: "hole", hole: "open" },
  "O": { kind: "hole", hole: "bordered" },
};
const CELL_KINDS = ["floor", "solid", "breakable", "hole"];

function currentLevel() {
  return LEVELS[CONFIG.startLevel];
}

// The logic cell for a character: the level's entry merged over the built-in one, or
// null for a character neither defines.
function cellSpec(ch) {
  const own = (currentLevel().cells || {})[ch];
  const base = DEFAULT_CELLS[ch];
  if (!own && !base) return null;
  return { kind: "floor", ...base, ...own };
}

// The room being played, as written in its logic file: the start room of
// CONFIG.startLevel. During play the game uses liveRoom, a copy that changes.
function currentRoom() {
  const level = currentLevel();
  for (const m of levelProblems(level)) console.warn(m);
  return level.rooms[level.start];
}

// The start room's art layer (room-<id>-tiles.js), or null if it has none.
function currentRoomTiles() {
  const level = currentLevel();
  return (level.roomTiles || {})[level.start] || null;
}

// Mistakes in a level's cells and tiles, and rooms named in the map (or as the start)
// without both files loaded. Returns messages; the game logs them, the editor lists them.
function levelProblems(level) {
  const out = [];
  const say = (msg) => out.push(`Level "${level.name}": ${msg}`);
  for (const [ch, own] of Object.entries(level.cells || {})) {
    const c = cellSpec(ch);
    if (!CELL_KINDS.includes(c.kind)) say(`cell "${ch}" has kind "${c.kind}"; use ${CELL_KINDS.join(", ")}`);
    if (c.kind === "hole" && c.hole !== "open" && c.hole !== "bordered") {
      say(`cell "${ch}" is a hole with hole "${c.hole}"; use "open" or "bordered"`);
    }
    if (c.kind !== "breakable" && (own.destroyed !== undefined || own.hp !== undefined)) {
      say(`cell "${ch}" sets destroyed/hp but isn't breakable`);
    }
    if (c.kind === "breakable") {
      const end = destroyedEnd(ch);
      if (!cellSpec(end.ch)) say(`cell "${ch}" is destroyed into unknown cell "${end.ch}"`);
      else if (end.loop) say(`cell "${ch}" is destroyed in a loop (${end.path.join(" → ")})`);
    }
  }
  for (const [ch, t] of Object.entries(level.tiles || {})) {
    if (t.kind !== undefined || t.hp !== undefined || t.destroyed !== undefined) {
      say(`tile "${ch}" has logic settings (kind/hp/destroyed); those go in "cells"`);
    }
    if (!t.file) say(`tile "${ch}" has no file`);
    if (t.hole !== undefined && t.hole !== "open" && t.hole !== "bordered") {
      say(`tile "${ch}" has hole "${t.hole}"; use "open" or "bordered"`);
    }
    // Letters say the tile's size: capitals are 2x2, lowercase 1x1.
    const d = t.dimension || 1;
    if (/[A-Z]/.test(ch) && d !== 2) say(`tile "${ch}" is ${d}x${d}, but capital letters are 2x2 tiles`);
    if (/[a-z]/.test(ch) && d !== 1) say(`tile "${ch}" is ${d}x${d}, but lowercase letters are 1x1 tiles`);
  }
  if (level.deep !== undefined) {
    if (!level.deep.file) say('"deep" has no file');
    const dk = level.deep.darken;
    if (dk !== undefined && !(dk >= 0 && dk <= 1)) say(`deep darken is ${dk}; use 0 to 1`);
    const bl = level.deep.blur;
    if (bl !== undefined && !(bl >= 0)) say(`deep blur is ${bl}; use 0 or more px`);
  }
  const ids = new Set(level.map.join("").replace(/\./g, ""));
  ids.add(level.start);
  for (const id of ids) {
    if (!level.rooms[id]) say(`room "${id}" isn't loaded (missing room-${id}.js?)`);
    else if (!(level.roomTiles || {})[id]) say(`room "${id}" has no art layer (missing room-${id}-tiles.js?)`);
  }
  return out;
}

// A room grid's size problems (logic or art). Returns messages.
function gridSizeProblems(grid, label) {
  const out = [];
  if (grid.length !== CONFIG.arenaRows) out.push(`${label} has ${grid.length} rows, expected ${CONFIG.arenaRows}`);
  grid.forEach((row, r) => {
    if (row.length !== CONFIG.arenaCols) out.push(`${label} row ${r} has ${row.length} cells, expected ${CONFIG.arenaCols}`);
  });
  return out;
}

// A logic room's problems: size and unknown characters. Returns messages.
function roomProblems(room) {
  const out = gridSizeProblems(room, "Room");
  room.forEach((row, r) => {
    for (const ch of row) if (!cellSpec(ch)) out.push(`Room row ${r}: unknown cell "${ch}", using floor`);
  });
  return out;
}

// The room being played: a copy of the logic file's matrix as arrays of characters.
// Destroying a breakable wall changes its cell (see destroyWall).
let liveRoom = [];

const walls = [];
const debris = [];

function makeWall(col, row, wc, hc, type, hp = WALL.breakable.hp) {
  const G = CONFIG.gridSize;
  return {
    col,
    row,
    x: col * G,
    y: row * G,
    w: wc * G,
    h: hc * G,
    type,
    hp: type === "breakable" ? hp : Infinity,
    maxHp: type === "breakable" ? hp : Infinity,
    hitTimer: 0,
    cracks: type === "breakable" ? makeCracks(wc * G, hc * G) : null,
  };
}

// What a logic character is: "solid", "breakable", "openHole", "borderedHole"
// (holes.js) or "floor" (also for unknown characters).
function cellKind(ch) {
  const c = cellSpec(ch);
  if (!c) return "floor";
  if (c.kind === "solid" || c.kind === "breakable") return c.kind;
  if (c.kind === "hole" && c.hole === "open") return "openHole";
  if (c.kind === "hole" && c.hole === "bordered") return "borderedHole";
  return "floor";
}

// What a breakable cell becomes when destroyed (default ".").
function destroyedChar(ch) {
  const c = cellSpec(ch);
  return (c && c.destroyed) || ".";
}

// Where a breakable cell ends up once every stage is destroyed: { ch, path, loop }.
// For anything that isn't breakable, that's the character itself.
function destroyedEnd(ch) {
  const path = [ch];
  while (cellKind(ch) === "breakable") {
    ch = destroyedChar(ch);
    if (path.includes(ch)) return { ch, path: [...path, ch], loop: true };
    path.push(ch);
  }
  return { ch, path, loop: false };
}

function breakableHp(ch) {
  const c = cellSpec(ch);
  return (c && c.hp) || WALL.breakable.hp;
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

// Builds the walls (and holes) of the current room from its file, restoring anything
// destroyed. Breakable cells stay 1x1 so each block breaks on its own. Solid cells
// merge into rectangles so a wall draws as one block, not a row of tiles.
function buildWalls() {
  walls.length = 0;
  debris.length = 0;
  invalidateFloor();   // floor.js: the floor is redrawn for the (re)built room
  const room = currentRoom();
  liveRoom = room ? room.map((row) => [...row]) : [];
  if (!room) {         // levelProblems() already warned
    buildHoles(liveRoom);
    return;
  }
  for (const m of roomProblems(room)) console.warn(m);
  for (const m of roomTilesProblems(currentRoomTiles(), room)) console.warn(m);   // floor.js
  const kind = (c, r) => cellKind(liveRoom[r][c]);

  for (const m of mergeCells(liveRoom, (c, r) => kind(c, r) === "solid")) {
    walls.push(makeWall(m.col, m.row, m.cols, m.rows, "solid"));
  }
  for (let r = 0; r < Math.min(liveRoom.length, CONFIG.arenaRows); r++) {
    for (let c = 0; c < CONFIG.arenaCols; c++) {
      if (kind(c, r) === "breakable") walls.push(makeWall(c, r, 1, 1, "breakable", breakableHp(liveRoom[r][c])));
    }
  }
  buildHoles(liveRoom);    // holes.js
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

// A breakable wall's cell becomes its `destroyed` logic character: floor, a hole
// (holes are rebuilt, so a revealed shaft is deadly), or another wall (multi-stage).
// The art layer doesn't change: it already shows what was under the wall.
function destroyWall(wall) {
  walls.splice(walls.indexOf(wall), 1);
  spawnDebris(wall.x, wall.y, wall.w, wall.h, WALL.breakable.fill, WALL.breakable.stroke);

  const next = destroyedChar(liveRoom[wall.row][wall.col]);
  liveRoom[wall.row][wall.col] = next;
  const kind = cellKind(next);
  if (kind === "breakable") walls.push(makeWall(wall.col, wall.row, 1, 1, "breakable", breakableHp(next)));
  else if (kind === "solid") walls.push(makeWall(wall.col, wall.row, 1, 1, "solid"));
  buildHoles(liveRoom);   // holes.js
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
