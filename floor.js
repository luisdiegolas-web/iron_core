// Floor: the room's tiled floor layer (docs/design-decisions.md, D11).
//
// Each level maps floor characters to tile images in level.floor:
//   ".": { file: "04_armored_floor_512.png", dimension: 2 }
//   file      - image in TILE_DIR
//   dimension - how many cells per side one tile image covers (2 = a 2x2-cell tile)
// Tiles are anchored to the room grid: cell (col, row) shows part
// (col % dimension, row % dimension) of its tile, so a dimension x dimension block
// starting on a multiple of dimension shows one whole tile.
// "." is the default floor: it's also drawn under walls and unknown cells.
//
// The floor doesn't change during play, so it's drawn once into floorCache and
// redrawn only when the room is rebuilt, a tile image finishes loading, or the
// screen's pixel density changes (invalidateFloor()).
// Uses globals from game.js / walls.js (ctx, CONFIG, width, height, canvasDpr,
// LEVELS, currentRoom) at call time.

const TILE_DIR = "Resources/Tiles/";

const tileImages = {};   // file name -> Image, loaded once
let floorCache = null;   // prerendered floor (canvas), or null when it needs redrawing

function invalidateFloor() {
  floorCache = null;
}

function tileImage(file) {
  let img = tileImages[file];
  if (!img) {
    img = new Image();
    img.onload = invalidateFloor;
    img.onerror = () => console.warn(`Floor tile not found: ${TILE_DIR}${file}`);
    img.src = TILE_DIR + encodeURIComponent(file);
    tileImages[file] = img;
  }
  return img;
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

// Draws the current room's floor into a new canvas at the screen's pixel density.
function buildFloorCache() {
  const level = LEVELS[CONFIG.startLevel];
  const room = currentRoom();
  if (!room) return null;

  const dpr = canvasDpr || 1;
  const cellPx = CONFIG.gridSize * dpr;

  // Each floor character's tile, scaled to its drawn size (skipped until loaded).
  const tiles = {};
  for (const [ch, t] of Object.entries(level.floor || {})) {
    const img = tileImage(t.file);
    if (!img.complete || !img.naturalWidth) continue;
    const d = Math.max(1, Math.round(t.dimension || 1));
    const size = Math.round(d * cellPx);
    tiles[ch] = { canvas: scaleTile(img, size), d, size };
  }

  const c = document.createElement("canvas");
  c.width = Math.round(width * dpr);
  c.height = Math.round(height * dpr);
  const g = c.getContext("2d");
  const edge = (i) => Math.round(i * cellPx);   // cell edges on whole device pixels

  for (let r = 0; r < room.length; r++) {
    for (let col = 0; col < room[r].length; col++) {
      const tile = tiles[room[r][col]] || tiles["."];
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

function drawFloor() {
  if (!floorCache) floorCache = buildFloorCache();
  if (floorCache) ctx.drawImage(floorCache, 0, 0, width, height);
}
