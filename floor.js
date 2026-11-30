// Floor: the room's art layer (docs/design-decisions.md, D11 and D13), and the deep
// layer under it.
//
// The deep layer is one painted image per level (level.deep), seen through the holes:
//   deep: { file: "deep_coolant_pipes.jpg", darken: 0.45, blur: 1 }
//   file   - image in DEEP_DIR, drawn to cover the arena
//   darken - 0..1, how much black is laid over it so it reads as far below (default 0.45)
//   blur   - px of blur, for the same reason (default 0)
//
// Each room has an art layer, room-<id>-tiles.js: a grid of tile characters, separate
// from the logic layer (room-<id>.js). The level's `tiles` (level.js) says what each
// tile character draws:
//   ".": { file: "04_armored_floor_512.png", dimension: 2 }
//   file      - image in TILE_DIR
//   dimension - how many cells per side one tile image covers (2 = a 2x2-cell tile)
//   hole      - "open" / "bordered" marks shaft art, which must sit on a hole of that
//               kind in the logic layer (roomTilesProblems)
// Tiles are anchored to the room grid: cell (col, row) shows part
// (col % dimension, row % dimension) of its tile, so a dimension x dimension block
// starting on a multiple of dimension shows one whole tile.
// "." is the default tile: drawn for unknown characters, and everywhere in a room
// with no art layer.
//
// The art layer doesn't change during play (a destroyed wall only changes the logic),
// so the floor is drawn once into floorCache and redrawn only when the room is
// rebuilt, a tile image finishes loading, or the pixel density changes.
// renderRoomBase() (deep layer + floor) works for any level and art grid, so the room
// editor uses it too.
// Uses globals from config.js / game.js / walls.js (CONFIG, ctx, width, height,
// canvasDpr, currentLevel, currentRoomTiles, cellKind, destroyedEnd) at call time.

const TILE_DIR = "Resources/Tiles/";
const DEEP_DIR = "Resources/Backgrounds/";
const DEEP_DEFAULTS = { darken: 0.45, blur: 0 };

const tileImages = {};     // file name -> Image, loaded once
const scaledTiles = {};    // "file@size" -> the image scaled to size x size px
const floorListeners = []; // called whenever the floor needs redrawing (the editor adds one)
let floorCache = null;     // the game's prerendered floor (canvas), or null when it needs redrawing

function invalidateFloor() {
  floorCache = null;
  for (const f of floorListeners) f();
}

function loadImage(dir, file, what) {
  const key = dir + file;
  let img = tileImages[key];
  if (!img) {
    img = new Image();
    img.onload = invalidateFloor;
    img.onerror = () => console.warn(`${what} not found: ${dir}${file}`);
    img.src = dir + encodeURIComponent(file);
    tileImages[key] = img;
  }
  return img;
}

function tileImage(file) {
  return loadImage(TILE_DIR, file, "Floor tile");
}

// The level's deep layer at pixel density dpr: the image covering the arena, blurred
// and darkened. Null when the level has none or it's still loading.
function renderDeep(level, dpr) {
  const deep = level.deep;
  if (!deep || !deep.file) return null;
  const img = loadImage(DEEP_DIR, deep.file, "Deep layer");
  if (!img.complete || !img.naturalWidth) return null;
  const { darken, blur } = { ...DEEP_DEFAULTS, ...deep };

  const w = Math.round(CONFIG.arenaCols * CONFIG.gridSize * dpr);
  const h = Math.round(CONFIG.arenaRows * CONFIG.gridSize * dpr);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";

  // Cover: scale to fill both ways, centered. Blurring pulls in the transparent
  // outside at the edges, so draw a little larger to keep them from darkening.
  const pad = blur * dpr * 2;
  const scale = Math.max((w + 2 * pad) / img.naturalWidth, (h + 2 * pad) / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  if (blur > 0) g.filter = `blur(${blur * dpr}px)`;
  g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  g.filter = "none";
  if (darken > 0) {
    g.fillStyle = `rgba(0, 0, 0, ${Math.min(1, darken)})`;
    g.fillRect(0, 0, w, h);
  }
  return c;
}

// The deep layer with the floor on top: what the game shows under walls and actors.
// Holes in the floor art let the deep layer through.
function renderRoomBase(level, art, dpr) {
  const floor = renderFloor(level, art, dpr);
  const deep = renderDeep(level, dpr);
  if (!deep) return floor;
  deep.getContext("2d").drawImage(floor, 0, 0);
  return deep;
}

// Downscales an image to size x size px, halving step by step first so the
// detail averages out instead of aliasing (tiles shrink about 5x or more).
function scaleTile(img, size) {
  let src = img;
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  const step = (cw, ch) => {
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(src, 0, 0, cw, ch);
    return c;
  };
  while (w / 2 >= size && h / 2 >= size) {
    w = Math.round(w / 2);
    h = Math.round(h / 2);
    src = step(w, h);
  }
  return step(size, size);
}

// Draws an art grid (CONFIG.arenaRows rows of tile characters, strings or arrays)
// with a level's tiles into a new canvas at pixel density dpr. With no art grid,
// every cell draws ".". Tiles still loading are skipped (a redraw follows).
function renderFloor(level, art, dpr) {
  const cellPx = CONFIG.gridSize * dpr;
  const cols = CONFIG.arenaCols;
  const rows = CONFIG.arenaRows;

  const tiles = {};
  for (const [ch, t] of Object.entries(level.tiles || {})) {
    if (!t.file) continue;
    const img = tileImage(t.file);
    if (!img.complete || !img.naturalWidth) continue;
    const d = Math.max(1, Math.round(t.dimension || 1));
    const size = Math.round(d * cellPx);
    const key = `${t.file}@${size}`;
    if (!scaledTiles[key]) scaledTiles[key] = scaleTile(img, size);
    tiles[ch] = { canvas: scaledTiles[key], d, size };
  }

  const c = document.createElement("canvas");
  c.width = Math.round(cols * cellPx);
  c.height = Math.round(rows * cellPx);
  const g = c.getContext("2d");
  const edge = (i) => Math.round(i * cellPx);   // cell edges on whole device pixels

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const ch = art && art[r] ? art[r][col] : ".";
      const tile = tiles[ch] || tiles["."];
      if (!tile) continue;
      const { canvas, d, size } = tile;
      const px = col % d;
      const py = r % d;
      const sx = Math.round((px * size) / d);
      const sy = Math.round((py * size) / d);
      const sw = Math.round(((px + 1) * size) / d) - sx;
      const sh = Math.round(((py + 1) * size) / d) - sy;
      const dx = edge(col);
      const dy = edge(r);
      g.drawImage(canvas, sx, sy, sw, sh, dx, dy, edge(col + 1) - dx, edge(r + 1) - dy);
    }
  }
  return c;
}

// Problems with a room's art layer, checked against its logic layer. Returns messages.
// - size and unknown tile characters
// - shaft art (a tile with `hole`) must sit on a hole of the same kind, and every hole
//   needs matching shaft art. Under a breakable wall, what counts is what the wall
//   ends up as once destroyed (a crate hiding a shaft has shaft art under it).
//   Solid walls are skipped: what's under them never shows.
function roomTilesProblems(art, room) {
  if (!art) return ["Room has no art layer (room-<id>-tiles.js); every cell draws \".\""];
  const tiles = currentLevel().tiles || {};
  const out = gridSizeProblems(art, "Art layer");
  const kinds = { openHole: "open", borderedHole: "bordered" };
  for (let r = 0; r < Math.min(art.length, room.length); r++) {
    for (let c = 0; c < Math.min(art[r].length, room[r].length); c++) {
      const ch = art[r][c];
      const tile = tiles[ch];
      if (!tile) {
        out.push(`Art layer row ${r}, col ${c}: unknown tile "${ch}", drawing "."`);
        continue;
      }
      const logic = room[r][c];
      if (cellKind(logic) === "solid") continue;
      const end = cellKind(destroyedEnd(logic).ch);
      const want = kinds[end];            // the hole kind the logic needs, if any
      const have = tile.hole;             // the hole kind the art shows, if any
      if (want && have !== want) {
        out.push(`Row ${r}, col ${c}: ${want} hole "${logic}" without ${want} shaft art (tile "${ch}")`);
      } else if (!want && have) {
        out.push(`Row ${r}, col ${c}: ${have} shaft art (tile "${ch}") on "${logic}", which isn't a hole`);
      }
    }
  }
  return out;
}

// The game's floor: the level's deep layer and the start room's art layer.
function buildFloorCache() {
  return renderRoomBase(currentLevel(), currentRoomTiles(), canvasDpr || 1);
}

function drawFloor() {
  if (!floorCache) floorCache = buildFloorCache();
  if (floorCache) ctx.drawImage(floorCache, 0, 0, width, height);
}
