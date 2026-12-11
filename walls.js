// Rooms and collision. A room is one CSV grid of tile characters (levels/tiles.js);
// each tile's collider says how it collides. From the grid this file builds:
//   walls    - colliders that stop shots ("solid", or "breakable": has HP, cracks as it
//              takes shots, turns into its `becomes` tile when destroyed)
//   barriers - impassable colliders that don't stop shots (guardrails)
//   triggers - trigger colliders; the open holes among them are in openHoles (holes.js)
// Uses globals from config.js / game.js / shots.js / floor.js / holes.js (CONFIG, ctx,
// player, SHOT, spawnImpact, invalidateFloor, openHoles, triggers) and TILES
// (levels/tiles.js) at call time.

const WALL = {
  solid: { fill: "#2d333b", stroke: "#768390", inner: "#22272e" },
  breakable: { fill: "#7d4e12", stroke: "#d29922", brace: "#9e6a1c", hp: 40 },
  hitFlashTime: 0.08,
  hitShake: 2,        // px the breakable wall jitters on a hit
  debrisCount: 14,
};

// ---------- Levels, tiles and rooms ----------
// Level files register themselves here: levels/<level>/level.js adds the level (name,
// start room, map, deep layer); each room-<id>.js adds one room, a CSV grid.
const LEVELS = {};

const TILE_ATTRIBUTES = ["impassable", "block_shots", "breakable", "trigger"];
// Trigger actions. Harmful ones are kept clear of by enemies and pathfinding.
const TRIGGER_ACTIONS = {
  fall: { harmful: true },     // open hole (holes.js)
  damage: { harmful: true },   // reserved: no effect yet
};
const ROTATIONS = [0, 90, 180, 270];

function currentLevel() {
  return LEVELS[CONFIG.startLevel];
}

// The tile for a character (levels/tiles.js), or null.
function tileSpec(ch) {
  return (typeof TILES !== "undefined" && TILES[ch]) || null;
}

function tileSize(ch) {
  const t = tileSpec(ch);
  return Math.max(1, Math.round((t && t.size) || 1));
}

function tileHas(ch, attribute) {
  const t = tileSpec(ch);
  return !!(t && t.collider && (t.collider.attributes || []).includes(attribute));
}

function tileAction(ch) {
  const t = tileSpec(ch);
  return tileHas(ch, "trigger") ? t.collider.action : undefined;
}

// What a breakable tile turns into when destroyed (default ".").
function becomesChar(ch) {
  const t = tileSpec(ch);
  return (t && t.becomes) || ".";
}

function breakableHp(ch) {
  const t = tileSpec(ch);
  return (t && t.hp) || WALL.breakable.hp;
}

// Where a breakable tile ends up once every stage is destroyed: { ch, path, loop }.
// For anything that isn't breakable, that's the character itself.
function becomesEnd(ch) {
  const path = [ch];
  while (tileHas(ch, "breakable")) {
    ch = becomesChar(ch);
    if (path.includes(ch)) return { ch, path: [...path, ch], loop: true };
    path.push(ch);
  }
  return { ch, path, loop: false };
}

// The tile drawn on the floor for a cell: its own art; for a breakable tile without
// art, what it turns into (so the floor is right when it breaks); "." for an unknown
// character; null for a tile without art that doesn't break (a wall covers its cell,
// so nothing is drawn there and it takes no part in anchoring floor tiles).
function floorCharFor(ch) {
  const t = tileSpec(ch);
  if (!t) return ".";
  if (t.file) return ch;
  if (tileHas(ch, "breakable")) {
    const end = becomesEnd(ch);
    if (!end.loop && tileSpec(end.ch) && tileSpec(end.ch).file) return end.ch;
  }
  return null;
}

// Where each cell's tile starts: a grid of [col, row] anchors. Reading left to right,
// top to bottom, a size x size tile starts at the first cell of its character that
// no earlier tile covers, and covers the cells holding that character in the
// size x size block from there. 1x1 tiles (and unknown or null cells) anchor to
// themselves. So a 2x2 floor written from (1,1) is drawn as tiles starting at (1,1).
function tileAnchors(chars) {
  const out = chars.map((row) => row.map(() => null));
  for (let r = 0; r < chars.length; r++) {
    for (let c = 0; c < chars[r].length; c++) {
      if (out[r][c]) continue;
      const ch = chars[r][c];
      const d = ch !== null && tileSpec(ch) ? tileSize(ch) : 1;
      for (let rr = r; rr < Math.min(r + d, chars.length); rr++) {
        for (let cc = c; cc < Math.min(c + d, chars[rr].length); cc++) {
          if (!out[rr][cc] && chars[rr][cc] === ch) out[rr][cc] = [c, r];
        }
      }
    }
  }
  return out;
}

// What each cell shows on the floor (floorCharFor), as a grid. Anchors are taken from
// it, so they don't change as crates break: a 2x2 cover of crates over a shaft is
// anchored as the shaft it hides, whichever crate breaks first.
function drawnGrid(chars) {
  return chars.map((row) => row.map(floorCharFor));
}

// Mistakes in the master tile list. Returns messages.
function tileProblems() {
  const out = [];
  if (typeof TILES === "undefined") return ["levels/tiles.js isn't loaded: no tiles"];
  if (!TILES["."]) out.push('Tiles: there\'s no "." (the default tile)');
  for (const [ch, t] of Object.entries(TILES)) {
    const say = (msg) => out.push(`Tile "${ch}": ${msg}`);
    if (ch.length !== 1) say("tile characters are one character");
    if (ch === "," || /\s/.test(ch)) say("can't be a comma or a space (the room grid uses them)");
    if (t.dimension !== undefined) say('"dimension" was renamed to "size"');
    if (t.hole !== undefined) say('"hole" is gone: use a collider (trigger + action "fall", or impassable)');
    const d = t.size === undefined ? 1 : t.size;
    if (!(Number.isInteger(d) && d >= 1)) say(`size ${d}; use a whole number of cells, 1 or more`);
    if (/[A-Z]/.test(ch) && d !== 2) say(`is ${d}x${d}, but capital letters are 2x2 tiles`);
    if (/[a-z]/.test(ch) && d !== 1) say(`is ${d}x${d}, but lowercase letters are 1x1 tiles`);
    const col = t.collider;
    if (!t.file && !col) say("has no file and no collider: it draws nothing and does nothing");
    if (col) {
      const attrs = col.attributes || [];
      for (const a of attrs) if (!TILE_ATTRIBUTES.includes(a)) say(`unknown attribute "${a}"; use ${TILE_ATTRIBUTES.join(", ")}`);
      if (!attrs.length) say("collider has no attributes");
      if (col.rect !== undefined) {
        const r = col.rect;
        const ok = Array.isArray(r) && r.length === 4 && r.every((v) => v >= 0 && v <= 1) && r[0] < r[2] && r[1] < r[3];
        if (!ok) say("rect must be [x0, y0, x1, y1] in fractions 0–1, with x0 < x1 and y0 < y1");
      }
      if (attrs.includes("trigger")) {
        if (!col.action) say("is a trigger without an action");
        else if (!(col.action in TRIGGER_ACTIONS)) say(`unknown action "${col.action}"; use ${Object.keys(TRIGGER_ACTIONS).join(", ")}`);
      } else if (col.action !== undefined) {
        say("has an action but isn't a trigger");
      }
      if (attrs.includes("breakable") && !attrs.includes("block_shots")) say("is breakable but doesn't block shots, so shots can't break it");
    }
    if (tileHas(ch, "breakable")) {
      const end = becomesEnd(ch);
      if (!tileSpec(end.ch)) say(`becomes unknown tile "${end.ch}"`);
      else if (end.loop) say(`becomes itself in a loop (${end.path.join(" → ")})`);
    } else if (t.hp !== undefined || t.becomes !== undefined) {
      say("sets hp/becomes but isn't breakable");
    }
  }
  return out;
}

// Mistakes in a level file, and rooms named in the map (or as the start) that aren't
// loaded. Returns messages; the game logs them, the editor lists them.
function levelProblems(level) {
  const out = [];
  const say = (msg) => out.push(`Level "${level.name}": ${msg}`);
  if (level.cells !== undefined) say('"cells" is no longer used: walls, crates and holes are tiles in levels/tiles.js');
  if (level.tiles !== undefined) say('"tiles" moved to levels/tiles.js (shared by every level)');
  if (level.roomTiles !== undefined) say('"roomTiles" is no longer used: each room is one CSV grid in room-<id>.js');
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
    if (level.rooms[id] === undefined) say(`room "${id}" isn't loaded (missing room-${id}.js?)`);
    else if (typeof level.rooms[id] !== "string") say(`room "${id}" isn't a CSV grid (the old format?)`);
  }
  return out;
}

// A room grid's size problems. Returns messages.
function gridSizeProblems(grid, label) {
  const out = [];
  if (grid.length !== CONFIG.arenaRows) out.push(`${label} has ${grid.length} rows, expected ${CONFIG.arenaRows}`);
  grid.forEach((row, r) => {
    if (row.length !== CONFIG.arenaCols) out.push(`${label} row ${r} has ${row.length} cells, expected ${CONFIG.arenaCols}`);
  });
  return out;
}

// Reads a room's CSV text: one line per row, cells separated by commas, each cell a
// tile character with an optional rotation in degrees ("K", "K90"). Blank lines are
// skipped. Returns { chars, rot, problems }: grids of characters and of degrees.
function parseRoom(text) {
  const problems = [];
  const chars = [];
  const rot = [];
  if (typeof text !== "string") {
    return { chars, rot, problems: ["Room isn't a CSV grid"] };
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l);
  lines.forEach((line, r) => {
    const rowChars = [];
    const rowRot = [];
    for (const raw of line.split(",")) {
      const token = raw.trim();
      if (!token) {
        problems.push(`Room row ${r}: an empty cell, using "."`);
        rowChars.push(".");
        rowRot.push(0);
        continue;
      }
      let deg = 0;
      if (token.length > 1) {
        deg = Number(token.slice(1));
        if (!ROTATIONS.includes(deg)) {
          problems.push(`Room row ${r}: "${token}" has rotation ${token.slice(1)}; use 0, 90, 180 or 270`);
          deg = 0;
        }
      }
      rowChars.push(token[0]);
      rowRot.push(deg);
    }
    chars.push(rowChars);
    rot.push(rowRot);
  });
  problems.push(...roomGridProblems(chars, rot));
  return { chars, rot, problems };
}

// Problems with a room grid: size, unknown tiles, and a multi-cell tile whose cells
// disagree on rotation (the rotation of the cell where it starts is used). Returns
// messages.
function roomGridProblems(chars, rot) {
  const out = gridSizeProblems(chars, "Room");
  const anchors = tileAnchors(chars);
  chars.forEach((row, r) => row.forEach((ch, c) => {
    if (!tileSpec(ch)) {
      out.push(`Room row ${r}, col ${c}: unknown tile "${ch}", using "."`);
      return;
    }
    const d = tileSize(ch);
    if (d === 1) return;
    const [c0, r0] = anchors[r][c];
    const anchor = rot[r0] ? rot[r0][c0] : 0;
    if (rot[r][c] !== anchor) {
      out.push(`Room row ${r}, col ${c}: "${ch}${rot[r][c]}" is part of a ${d}x${d} tile that starts at ` +
        `row ${r0}, col ${c0}, whose rotation (${anchor}) is used`);
    }
  }));
  return out;
}

// The room being played, parsed from its file: the start room of CONFIG.startLevel.
// Logs the level's, the tiles' and the room's problems.
function currentRoom() {
  const level = currentLevel();
  for (const m of tileProblems()) console.warn(m);
  for (const m of levelProblems(level)) console.warn(m);
  const room = parseRoom(level.rooms[level.start]);
  for (const m of room.problems) console.warn(m);
  return room;
}

// The room being played: copies of the parsed grids (characters, rotations in
// degrees). Destroying a breakable tile changes its cells (see destroyWall).
let liveRoom = [];
let liveRotation = [];

const walls = [];
const barriers = [];
let blockers = [];        // walls that are impassable, plus barriers (movementBlockers)
const debris = [];

function makeWall(x, y, w, h, type, opts = {}) {
  return {
    x,
    y,
    w,
    h,
    type,
    cells: opts.cells || [],          // the room cells it covers, [[col, row], ...]
    impassable: opts.impassable !== false,
    placeholder: !!opts.placeholder,  // drawn with the built-in wall/crate look (no art)
    hp: type === "breakable" ? opts.hp : Infinity,
    maxHp: type === "breakable" ? opts.hp : Infinity,
    hitTimer: 0,
    cracks: type === "breakable" ? makeCracks(w, h) : null,
  };
}

function intersect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

// Turns a rect [x0, y0, x1, y1] (fractions of a tile) clockwise by deg around the
// tile's center, the way the tile's art is turned.
function rotateRect(rect, deg) {
  const turn = ([x, y]) => {
    if (deg === 90) return [1 - y, x];
    if (deg === 180) return [1 - x, 1 - y];
    if (deg === 270) return [y, 1 - x];
    return [x, y];
  };
  const [a, b] = [turn([rect[0], rect[1]]), turn([rect[2], rect[3]])];
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}

// The colliders in a room grid: one per tile (a size x size block starting at its
// anchor, tileAnchors, turned by the anchor cell's rotation), clipped to the cells
// that hold that tile. Each: { x, y, w, h, ch, attributes, action, cells }.
function roomColliders(chars, rot) {
  const G = CONFIG.gridSize;
  const rows = Math.min(chars.length, CONFIG.arenaRows);
  const cols = CONFIG.arenaCols;
  const drawn = drawnGrid(chars);
  const drawnAnchors = tileAnchors(drawn);   // what's drawn: stable as crates break
  const ownAnchors = tileAnchors(chars);     // for multi-cell tiles without art
  const anchorOf = (c, r) =>
    (drawn[r][c] === chars[r][c] ? drawnAnchors : ownAnchors)[r][c];
  const out = [];
  const done = new Set();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (done.has(r * cols + c)) continue;
      const ch = chars[r][c];
      const t = tileSpec(ch);
      if (!t || !t.collider) continue;
      const d = tileSize(ch);
      const [c0, r0] = d === 1 ? [c, r] : anchorOf(c, r);
      const deg = rot[r0] && rot[r0][c0] !== undefined ? rot[r0][c0] : 0;
      const [x0, y0, x1, y1] = rotateRect(t.collider.rect || [0, 0, 1, 1], deg);
      const size = d * G;
      const full = { x: c0 * G + x0 * size, y: r0 * G + y0 * size, w: (x1 - x0) * size, h: (y1 - y0) * size };
      const cells = [];
      for (let rr = r0; rr < Math.min(r0 + d, rows); rr++) {
        for (let cc = c0; cc < Math.min(c0 + d, cols); cc++) {
          if (chars[rr][cc] !== ch) continue;
          const [ac, ar] = d === 1 ? [cc, rr] : anchorOf(cc, rr);
          if (ac === c0 && ar === r0) cells.push([cc, rr]);
        }
      }
      for (const [cc, rr] of cells) done.add(rr * cols + cc);
      const info = { ch, attributes: t.collider.attributes || [], action: t.collider.action };
      if (cells.length === d * d) {
        out.push({ ...full, ...info, cells });
      } else {
        for (const [cc, rr] of cells) {
          const part = intersect(full, { x: cc * G, y: rr * G, w: G, h: G });
          if (part) out.push({ ...part, ...info, cells: [[cc, rr]] });
        }
      }
    }
  }
  return out;
}

// A plain wall: no art, whole-cell 1x1, stops shots, not breakable. Neighbouring
// ones merge into one block (drawn as one, and no seams to snag on).
function isPlainWall(ch) {
  const t = tileSpec(ch);
  return !!(t && !t.file && t.collider && !t.collider.rect && tileSize(ch) === 1 &&
    tileHas(ch, "block_shots") && !tileHas(ch, "breakable"));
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

// Builds walls, barriers and triggers (and open holes) from the live room. Breakable
// tiles keep their damage across rebuilds.
function buildColliders() {
  const G = CONFIG.gridSize;
  const damaged = new Map();   // "col,row" of a breakable's first cell -> its state
  for (const w of walls) {
    if (w.type === "breakable" && w.cells.length) damaged.set(w.cells[0].join(","), w);
  }
  walls.length = 0;
  barriers.length = 0;
  triggers.length = 0;     // holes.js
  openHoles.length = 0;    // holes.js

  // Plain walls merge per character.
  const plain = new Set(liveRoom.flat().filter(isPlainWall));
  for (const ch of plain) {
    for (const m of mergeCells(liveRoom, (c, r) => liveRoom[r][c] === ch)) {
      const cells = [];
      for (let rr = m.row; rr < m.row + m.rows; rr++) for (let cc = m.col; cc < m.col + m.cols; cc++) cells.push([cc, rr]);
      walls.push(makeWall(m.col * G, m.row * G, m.cols * G, m.rows * G, "solid",
        { cells, impassable: tileHas(ch, "impassable"), placeholder: true }));
    }
  }

  for (const col of roomColliders(liveRoom, liveRotation)) {
    if (plain.has(col.ch)) continue;
    const has = (a) => col.attributes.includes(a);
    const rect = { x: col.x, y: col.y, w: col.w, h: col.h };
    if (has("block_shots")) {
      const breakable = has("breakable");
      const wall = makeWall(rect.x, rect.y, rect.w, rect.h, breakable ? "breakable" : "solid", {
        cells: col.cells,
        impassable: has("impassable"),
        placeholder: !tileSpec(col.ch).file,
        hp: breakableHp(col.ch),
      });
      const before = breakable && damaged.get(col.cells[0].join(","));
      if (before && before.maxHp === wall.maxHp) {
        wall.hp = before.hp;
        wall.cracks = before.cracks;
        wall.hitTimer = before.hitTimer;
      }
      walls.push(wall);
    } else if (has("impassable")) {
      barriers.push(rect);
    }
    if (has("trigger")) {
      const trigger = { ...rect, action: col.action, cells: col.cells };
      triggers.push(trigger);
      if (col.action === "fall") openHoles.push(rect);
    }
  }
  blockers = walls.filter((w) => w.impassable).concat(barriers);
}

// Builds the current room from its file, restoring anything destroyed.
function buildWalls() {
  debris.length = 0;
  const room = currentRoom();
  liveRoom = room.chars.map((row) => [...row]);
  liveRotation = room.rot.map((row) => [...row]);
  walls.length = 0;        // a fresh room: no damage carried over
  buildColliders();
  invalidateFloor();       // floor.js: the floor is redrawn for the (re)built room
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

// A breakable tile's cells turn into its `becomes` tile (same rotation): floor, a
// shaft (a revealed hole is deadly right away), or another breakable (multi-stage).
function destroyWall(wall) {
  walls.splice(walls.indexOf(wall), 1);
  spawnDebris(wall.x, wall.y, wall.w, wall.h, WALL.breakable.fill, WALL.breakable.stroke);
  for (const [c, r] of wall.cells) liveRoom[r][c] = becomesChar(liveRoom[r][c]);
  buildColliders();
  invalidateFloor();   // floor.js: the cells' art changed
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

// What blocks ground movement: impassable walls and barriers (guardrails). Shots only
// hit walls (shots.js).
function movementBlockers() {
  return blockers;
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
    if (!w.placeholder) continue;   // tiles with art are drawn with the floor (floor.js)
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
