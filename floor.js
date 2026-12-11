// Floor: the room's tile art (docs/design-decisions.md, D11, D13 and D17), and the deep
// layer under it.
//
// The deep layer is one painted image per level (level.deep), seen through the holes:
//   deep: { file: "deep_coolant_pipes.jpg", darken: 0.45, blur: 1 }
//   file   - image in DEEP_DIR, drawn to cover the arena
//   darken - 0..1, how much black is laid over it so it reads as far below (default 0.45)
//   blur   - px of blur, for the same reason (default 0)
//
// The floor is what the room grid's tiles look like (levels/tiles.js): each cell
// draws its tile's image, turned by the rotation of the cell where its tile starts.
//   file - image in TILE_DIR
//   size - how many cells per side one tile image covers (2 = a 2x2-cell tile)
// A 2x2 tile starts where it's written: reading the grid left to right, top to bottom,
// at the first cell of its character not covered yet (walls.js, tileAnchors), and its
// cells show their part of it. A tile without art draws its `becomes` tile if it's
// breakable (so the floor is right when it breaks); walls draw nothing under them.
// "." is the default tile: also drawn for unknown characters.
//
// The game draws its floor once into floorCache and redraws it only when the room is
// rebuilt, a breakable tile is destroyed, a tile image finishes loading, or the pixel
// density changes. renderRoomBase() (deep layer + floor) works for any level and room
// grid, so the room editor uses it too.
// Uses globals from config.js / game.js / walls.js (CONFIG, ctx, width, height,
// canvasDpr, currentLevel, liveRoom, liveRotation, tileSpec, tileSize, drawnGrid,
// tileAnchors)
// and TILES (levels/tiles.js) at call time.

const TILE_DIR = "Resources/Tiles/";
const DEEP_DIR = "Resources/Backgrounds/";
const DEEP_DEFAULTS = { darken: 0.45, blur: 0 };

const tileImages = {};     // file name -> Image, loaded once
const scaledTiles = {};    // "file@size@deg" -> the image scaled to size x size px, turned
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
// Holes in the floor art let the deep layer through. grid = { chars, rot }.
function renderRoomBase(level, grid, dpr) {
  const floor = renderFloor(grid, dpr);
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

// An image scaled to size x size px and turned clockwise by deg, made once and kept.
function scaledTile(file, size, deg) {
  const key = `${file}@${size}@${deg}`;
  if (scaledTiles[key]) return scaledTiles[key];
  const img = tileImage(file);
  if (!img.complete || !img.naturalWidth) return null;
  const flat = scaledTiles[`${file}@${size}@0`] || (scaledTiles[`${file}@${size}@0`] = scaleTile(img, size));
  if (!deg) return flat;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  g.translate(size / 2, size / 2);
  g.rotate((deg * Math.PI) / 180);
  g.drawImage(flat, -size / 2, -size / 2);
  scaledTiles[key] = c;
  return c;
}

// Draws a room grid ({ chars, rot }: tile characters and rotations in degrees) into
// a new canvas at pixel density dpr. With no grid, every cell draws ".". Tiles still
// loading are skipped (a redraw follows when they load).
function renderFloor(grid, dpr) {
  const cellPx = CONFIG.gridSize * dpr;
  const cols = CONFIG.arenaCols;
  const rows = CONFIG.arenaRows;

  const c = document.createElement("canvas");
  c.width = Math.round(cols * cellPx);
  c.height = Math.round(rows * cellPx);
  const g = c.getContext("2d");
  const edge = (i) => Math.round(i * cellPx);   // cell edges on whole device pixels

  // What each cell shows, and where each tile starts (walls.js, tileAnchors).
  const chars = grid ? grid.chars : Array.from({ length: rows }, () => new Array(cols).fill("."));
  const rot = grid ? grid.rot : [];
  const drawn = drawnGrid(chars);
  const anchors = tileAnchors(drawn);

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const ch = drawn[r] ? drawn[r][col] : null;
      if (!ch) continue;                       // a wall covers this cell
      const t = tileSpec(ch);
      if (!t || !t.file) continue;
      const d = tileSize(ch);
      const [c0, r0] = anchors[r][col];
      const deg = rot[r0] && rot[r0][c0] ? rot[r0][c0] : 0;
      const size = Math.round(d * cellPx);
      const canvas = scaledTile(t.file, size, deg);
      if (!canvas) continue;
      const px = col - c0;
      const py = r - r0;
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

// The game's floor: the level's deep layer and the live room.
function buildFloorCache() {
  return renderRoomBase(currentLevel(), { chars: liveRoom, rot: liveRotation }, canvasDpr || 1);
}

function drawFloor() {
  if (!floorCache) floorCache = buildFloorCache();
  if (floorCache) ctx.drawImage(floorCache, 0, 0, width, height);
}
