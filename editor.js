// Room editor (editor.html): paints a room's two layers and downloads them as files.
//   Art layer   -> room-<id>-tiles.js (which tile each cell draws; floor.js)
//   Logic layer -> room-<id>.js       (what each cell does; walls.js)
// Pick a tile or cell type in the palette, then click or drag on the room or the matrix.
// A tile with dimension 2 paints its whole aligned 2x2 block. Right click picks.
// Edits stay in memory until downloaded; copy the downloads into levels/<level>/.
// Uses config.js, walls.js (LEVELS, DEFAULT_CELLS, cellSpec, cellKind, levelProblems,
// roomProblems) and floor.js (renderRoomBase, floorListeners, roomTilesProblems, TILE_DIR).

const COLS = CONFIG.arenaCols;
const ROWS = CONFIG.arenaRows;
const G = CONFIG.gridSize;
const ROOM_W = COLS * G;
const ROOM_H = ROWS * G;
const UNDO_LIMIT = 100;

const ui = {
  level: document.getElementById("level-select"),
  room: document.getElementById("room-select"),
  newRoom: document.getElementById("new-room"),
  layerArt: document.getElementById("layer-art"),
  layerLogic: document.getElementById("layer-logic"),
  showLogic: document.getElementById("show-logic"),
  showGrid: document.getElementById("show-grid"),
  undo: document.getElementById("undo"),
  downloadTiles: document.getElementById("download-tiles"),
  downloadLogic: document.getElementById("download-logic"),
  paletteTitle: document.getElementById("palette-title"),
  palette: document.getElementById("palette-list"),
  canvas: document.getElementById("room"),
  status: document.getElementById("status"),
  matrixTitle: document.getElementById("matrix-title"),
  matrix: document.getElementById("matrix"),
  problems: document.getElementById("problems"),
};
const rctx = ui.canvas.getContext("2d");

const state = {
  levelKey: null,
  roomId: null,
  layer: "art",                  // "art" or "logic"
  pick: { art: ".", logic: "." },
  work: {},                      // "level/room" -> { art, logic, dirty: {art, logic}, undo: [] }
  hover: null,                   // { c, r } under the cursor
  painting: false,
  lastPainted: null,             // block/cell key, so a drag doesn't repaint the same spot
  floor: null,                   // the rendered art layer (canvas)
  floorDirty: true,
  dpr: 1,
};

// Logic overlay colors, by cell kind (cellKind).
const KIND_STYLE = {
  solid: { fill: "45, 51, 59", stroke: "#768390" },
  breakable: { fill: "125, 78, 18", stroke: "#d29922" },
  openHole: { fill: "248, 81, 73", stroke: "#f85149" },
  borderedHole: { fill: "210, 153, 34", stroke: "#f2cc60" },
};

// ---------- Data ----------

const level = () => LEVELS[state.levelKey];
const workKey = () => `${state.levelKey}/${state.roomId}`;
const work = () => state.work[workKey()];
const grid = () => work()[state.layer];

// A ROWS x COLS array of characters from a room file's rows, padded with `fill`.
function toGrid(rows, fill) {
  const out = [];
  for (let r = 0; r < ROWS; r++) {
    const src = rows && rows[r] ? [...rows[r]] : [];
    const row = [];
    for (let c = 0; c < COLS; c++) row.push(src[c] !== undefined ? src[c] : fill);
    out.push(row);
  }
  return out;
}

// An empty room: walls on every border (D3), floor inside.
function emptyLogic() {
  return toGrid(null, ".").map((row, r) =>
    row.map((ch, c) => (r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1 ? "#" : ".")));
}

function ensureWork(levelKey, roomId) {
  const key = `${levelKey}/${roomId}`;
  if (!state.work[key]) {
    const lv = LEVELS[levelKey];
    const logic = lv.rooms[roomId];
    const art = (lv.roomTiles || {})[roomId];
    state.work[key] = {
      logic: logic ? toGrid(logic, ".") : emptyLogic(),
      art: toGrid(art, "."),
      dirty: { art: !art, logic: !logic },   // a room without a file starts unsaved
      undo: [],
      isNew: !logic,
    };
  }
  return state.work[key];
}

// Room ids to offer: rooms in the level map, rooms with files, and new rooms made here.
function roomIds(levelKey) {
  const lv = LEVELS[levelKey];
  const ids = new Set(lv.map.join("").replace(/\./g, ""));
  for (const id of Object.keys(lv.rooms)) ids.add(id);
  for (const key of Object.keys(state.work)) {
    const [lk, id] = key.split("/");
    if (lk === levelKey) ids.add(id);
  }
  return [...ids].sort();
}

// Logic characters to offer: the built-in ones, then the level's own.
function logicChars() {
  const chars = Object.keys(DEFAULT_CELLS);
  for (const ch of Object.keys(level().cells || {})) if (!chars.includes(ch)) chars.push(ch);
  return chars;
}

// The palette group a tile belongs to: by size (biggest first), then floors, open
// shafts, guardrail shafts. Returns { order, label }.
function tileGroup(ch) {
  const t = level().tiles[ch];
  const d = Math.max(1, Math.round(t.dimension || 1));
  const kind = { open: 1, bordered: 2 }[t.hole] || 0;
  const names = ["floors", "open shafts", "guardrail shafts"];
  return { order: (100 - d) * 10 + kind, label: `${d}×${d} ${names[kind]}` };
}

// Tile characters to offer, grouped (tileGroup), "." first and then by character.
// (A level's own order can't be kept: JavaScript lists digit keys before all others.)
function tileChars() {
  const tiles = level().tiles || {};
  return Object.keys(tiles).sort((a, b) =>
    tileGroup(a).order - tileGroup(b).order || (a === "." ? -1 : b === "." ? 1 : 0) ||
    a.toLowerCase().localeCompare(b.toLowerCase()));
}

function describeCell(ch) {
  const c = cellSpec(ch);
  if (!c) return "unknown (floor)";
  if (c.kind === "solid") return "solid wall";
  if (c.kind === "breakable") {
    return `breakable wall, ${breakableHp(ch)} HP, becomes "${destroyedChar(ch)}"`;
  }
  if (c.kind === "hole") return `${c.hole} hole`;
  return "floor";
}

function describeTile(ch) {
  const t = (level().tiles || {})[ch];
  if (!t) return "unknown tile";
  const d = t.dimension || 1;
  return `${t.file}${d > 1 ? `, ${d}×${d} cells` : ""}${t.hole ? `, ${t.hole} shaft` : ""}`;
}

// ---------- Painting ----------

function snapshot() {
  const w = work();
  w.undo.push({ art: w.art.map((r) => [...r]), logic: w.logic.map((r) => [...r]), dirty: { ...w.dirty } });
  if (w.undo.length > UNDO_LIMIT) w.undo.shift();
}

function undo() {
  const w = work();
  const s = w.undo.pop();
  if (!s) return;
  w.art = s.art;
  w.logic = s.logic;
  w.dirty = s.dirty;
  state.floorDirty = true;
  refresh();
}

// The cells a click at (c, r) paints on the current layer: a tile's whole aligned
// block on the art layer, one cell on the logic layer.
function paintArea(c, r) {
  if (state.layer === "logic") return { c0: c, r0: r, d: 1 };
  const t = (level().tiles || {})[state.pick.art];
  const d = Math.max(1, Math.round((t && t.dimension) || 1));
  return { c0: Math.floor(c / d) * d, r0: Math.floor(r / d) * d, d };
}

function paint(c, r) {
  const { c0, r0, d } = paintArea(c, r);
  const key = `${state.layer}:${c0},${r0},${d}`;
  if (key === state.lastPainted) return;
  state.lastPainted = key;

  const g = grid();
  const ch = state.pick[state.layer];
  let changed = false;
  for (let rr = r0; rr < Math.min(r0 + d, ROWS); rr++) {
    for (let cc = c0; cc < Math.min(c0 + d, COLS); cc++) {
      if (g[rr][cc] !== ch) {
        g[rr][cc] = ch;
        changed = true;
      }
    }
  }
  if (!changed) return;
  work().dirty[state.layer] = true;
  if (state.layer === "art") state.floorDirty = true;
  refresh();
}

function pickAt(c, r) {
  state.pick[state.layer] = grid()[r][c];
  renderPalette();
  renderStatus();
}

function startStroke(c, r) {
  snapshot();
  state.painting = true;
  state.lastPainted = null;
  paint(c, r);
}

// ---------- Rendering ----------

let renderQueued = false;
function requestRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    renderRoom();
  });
}

function sizeCanvas() {
  state.dpr = window.devicePixelRatio || 1;
  ui.canvas.style.width = `${ROOM_W}px`;
  ui.canvas.style.height = `${ROOM_H}px`;
  ui.canvas.width = Math.round(ROOM_W * state.dpr);
  ui.canvas.height = Math.round(ROOM_H * state.dpr);
  state.floorDirty = true;
}

function renderRoom() {
  const w = work();
  if (!w) return;
  if (state.dpr !== (window.devicePixelRatio || 1)) sizeCanvas();
  if (state.floorDirty) {
    state.floor = renderRoomBase(level(), w.art, state.dpr);   // deep layer + floor
    state.floorDirty = false;
  }
  rctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  rctx.fillStyle = "#0d1117";
  rctx.fillRect(0, 0, ROOM_W, ROOM_H);
  rctx.drawImage(state.floor, 0, 0, ROOM_W, ROOM_H);

  // Logic overlay: strong on the logic layer, faint (optional) on the art layer.
  const onLogic = state.layer === "logic";
  if (onLogic || ui.showLogic.checked) {
    const alpha = onLogic ? 0.7 : 0.35;
    rctx.font = "600 16px ui-monospace, monospace";
    rctx.textAlign = "center";
    rctx.textBaseline = "middle";
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = w.logic[r][c];
        const style = KIND_STYLE[cellKind(ch)];
        const x = c * G;
        const y = r * G;
        if (style) {
          rctx.fillStyle = `rgba(${style.fill}, ${alpha})`;
          rctx.fillRect(x, y, G, G);
          rctx.strokeStyle = style.stroke;
          rctx.globalAlpha = onLogic ? 1 : 0.6;
          rctx.lineWidth = 1;
          rctx.strokeRect(x + 0.5, y + 0.5, G - 1, G - 1);
          rctx.globalAlpha = 1;
        }
        if (onLogic && ch !== ".") {
          rctx.fillStyle = "rgba(0, 0, 0, 0.6)";
          rctx.fillText(ch, x + G / 2 + 1, y + G / 2 + 1);
          rctx.fillStyle = "#fff";
          rctx.fillText(ch, x + G / 2, y + G / 2);
        }
      }
    }
  }

  if (ui.showGrid.checked) {
    rctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    rctx.lineWidth = 1;
    rctx.beginPath();
    for (let c = 0; c <= COLS; c++) {
      rctx.moveTo(c * G + 0.5, 0);
      rctx.lineTo(c * G + 0.5, ROOM_H);
    }
    for (let r = 0; r <= ROWS; r++) {
      rctx.moveTo(0, r * G + 0.5);
      rctx.lineTo(ROOM_W, r * G + 0.5);
    }
    rctx.stroke();
  }

  // What a click would paint.
  if (state.hover) {
    const { c0, r0, d } = paintArea(state.hover.c, state.hover.r);
    rctx.strokeStyle = "#58a6ff";
    rctx.lineWidth = 2;
    rctx.strokeRect(c0 * G + 1, r0 * G + 1, d * G - 2, d * G - 2);
  }
}

function renderPalette() {
  const onArt = state.layer === "art";
  ui.paletteTitle.textContent = onArt ? "Tiles (art layer)" : "Cells (logic layer)";
  ui.palette.innerHTML = "";
  const chars = onArt ? tileChars() : logicChars();
  let lastGroup = null;
  for (const ch of chars) {
    if (onArt && tileGroup(ch).label !== lastGroup) {
      lastGroup = tileGroup(ch).label;
      const heading = document.createElement("div");
      heading.className = "palette-group";
      heading.textContent = lastGroup;
      ui.palette.appendChild(heading);
    }
    const item = document.createElement("button");
    item.type = "button";
    item.className = "palette-item" + (state.pick[state.layer] === ch ? " selected" : "");
    let thumb;
    let name;
    let meta;
    if (onArt) {
      const t = level().tiles[ch];
      thumb = document.createElement("img");
      thumb.src = TILE_DIR + encodeURIComponent(t.file);
      thumb.alt = "";
      name = t.file.replace(/\.png$/, "");
      const d = t.dimension || 1;
      meta = `${d}×${d} cell${d > 1 ? "s" : ""}${t.hole ? ` · ${t.hole} shaft` : ""}`;
    } else {
      thumb = document.createElement("span");
      thumb.className = "swatch";
      const style = KIND_STYLE[cellKind(ch)];
      thumb.style.background = style ? `rgba(${style.fill}, 0.7)` : "#161b22";
      thumb.style.borderColor = style ? style.stroke : "#30363d";
      thumb.textContent = ch;
      name = describeCell(ch);
      meta = ch in DEFAULT_CELLS && !((level().cells || {})[ch]) ? "built in" : "level cell";
    }
    item.innerHTML = `<span class="char"></span><span class="info"><div class="name"></div><div class="meta"></div></span>`;
    item.querySelector(".char").textContent = ch;
    item.querySelector(".name").textContent = name;
    item.querySelector(".name").title = name;
    item.querySelector(".meta").textContent = meta;
    item.insertBefore(thumb, item.firstChild);
    item.addEventListener("click", () => {
      state.pick[state.layer] = ch;
      renderPalette();
      requestRender();
    });
    ui.palette.appendChild(item);
  }
}

function renderMatrix() {
  const w = work();
  ui.matrixTitle.textContent = `Room matrix (${state.layer} layer)`;
  ui.matrix.innerHTML = "";
  const head = (text) => {
    const h = document.createElement("div");
    h.className = "head";
    h.textContent = text;
    ui.matrix.appendChild(h);
  };
  head("");
  for (let c = 0; c < COLS; c++) head(String(c));
  for (let r = 0; r < ROWS; r++) {
    head(String(r));
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("div");
      const kind = cellKind(w.logic[r][c]);
      cell.className = `cell k-${kind}`;
      cell.textContent = w[state.layer][r][c];
      cell.dataset.c = c;
      cell.dataset.r = r;
      ui.matrix.appendChild(cell);
    }
  }
}

function renderProblems() {
  const w = work();
  const lv = level();
  const list = [
    ...levelProblems(lv),
    ...roomProblems(w.logic),
    ...roomTilesProblems(w.art, w.logic),
  ];
  if (!lv.map.join("").includes(state.roomId)) {
    list.unshift(`Room "${state.roomId}" isn't in the level map: add it to map in level.js, ` +
      `and add both files' <script> tags to index.html and editor.html`);
  }
  ui.problems.innerHTML = "";
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "ok";
    li.textContent = "No problems.";
    ui.problems.appendChild(li);
  }
  for (const msg of list) {
    const li = document.createElement("li");
    li.className = "problem";
    li.textContent = msg;
    ui.problems.appendChild(li);
  }
}

function renderStatus() {
  const w = work();
  const pickDesc = state.layer === "art" ? describeTile(state.pick.art) : describeCell(state.pick.logic);
  let text = `Painting ${state.layer} "${state.pick[state.layer]}": ${pickDesc}`;
  if (state.hover) {
    const { c, r } = state.hover;
    const a = w.art[r][c];
    const l = w.logic[r][c];
    text = `col ${c}, row ${r}   art "${a}" ${describeTile(a)}   logic "${l}" ${describeCell(l)}\n` + text;
  } else {
    text = "\n" + text;
  }
  ui.status.textContent = text;
}

function renderButtons() {
  const w = work();
  const id = state.roomId;
  ui.downloadTiles.textContent = `Download room-${id}-tiles.js`;
  ui.downloadLogic.textContent = `Download room-${id}.js`;
  ui.downloadTiles.classList.toggle("dirty", w.dirty.art);
  ui.downloadLogic.classList.toggle("dirty", w.dirty.logic);
  ui.downloadTiles.title = w.dirty.art ? "Art layer has changes not downloaded yet" : "";
  ui.downloadLogic.title = w.dirty.logic ? "Logic layer has changes not downloaded yet" : "";
  ui.undo.disabled = !w.undo.length;
  ui.layerArt.classList.toggle("on", state.layer === "art");
  ui.layerLogic.classList.toggle("on", state.layer === "logic");
}

// Everything that depends on the room's contents.
function refresh() {
  renderMatrix();
  renderProblems();
  renderStatus();
  renderButtons();
  requestRender();
}

// ---------- Downloads ----------

// `obj.key`, or `obj["key"]` when key isn't a plain identifier (room ids can be digits).
function prop(key) {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
}

function fileText(layer) {
  const lv = level();
  const id = state.roomId;
  const g = work()[layer];
  const used = [...new Set(g.flat())].sort();
  const lines = [];
  if (layer === "art") {
    lines.push(`// ${lv.name} level, room ${id}: the art layer (which tile each cell draws).`);
    lines.push(`// Its logic is in room-${id}.js. Made with the room editor (editor.html).`);
    lines.push("//");
    lines.push("// Tiles used (from the level's tiles in level.js):");
    for (const ch of used) lines.push(`//   ${ch}  ${describeTile(ch)}`);
    lines.push("");
    lines.push(`LEVELS${prop(state.levelKey)}.roomTiles${prop(id)} = [`);
  } else {
    lines.push(`// ${lv.name} level, room ${id}: the logic layer (what each cell does).`);
    lines.push(`// Its art is in room-${id}-tiles.js. Made with the room editor (editor.html).`);
    lines.push("//");
    lines.push("// Cells used (built in, plus the level's cells in level.js):");
    for (const ch of used) lines.push(`//   ${ch}  ${describeCell(ch)}`);
    lines.push("");
    lines.push(`LEVELS${prop(state.levelKey)}.rooms${prop(id)} = [`);
  }
  g.forEach((row, r) => lines.push(`  ${JSON.stringify(row.join(""))},  // ${r}`));
  lines.push("];");
  return lines.join("\n") + "\n";
}

function download(layer) {
  const name = layer === "art" ? `room-${state.roomId}-tiles.js` : `room-${state.roomId}.js`;
  const blob = new Blob([fileText(layer)], { type: "text/javascript" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  work().dirty[layer] = false;
  renderButtons();
}

// ---------- Selection ----------

function selectLevel(key) {
  state.levelKey = key;
  CONFIG.startLevel = key;   // walls.js / floor.js read the current level from here
  ui.level.value = key;
  state.pick = { art: ".", logic: "." };
  fillRooms(LEVELS[key].start);
}

function fillRooms(selected) {
  ui.room.innerHTML = "";
  for (const id of roomIds(state.levelKey)) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = id;
    ui.room.appendChild(opt);
  }
  selectRoom(selected);
}

function selectRoom(id) {
  state.roomId = id;
  ui.room.value = id;
  ensureWork(state.levelKey, id);
  state.floorDirty = true;
  renderPalette();
  refresh();
}

function setLayer(layer) {
  state.layer = layer;
  state.lastPainted = null;
  renderPalette();
  refresh();
}

function newRoom() {
  const id = (prompt("New room id (one letter A–Z or digit 0–9):") || "").trim().toUpperCase();
  if (!id) return;
  if (!/^[A-Z0-9]$/.test(id)) {
    alert("A room id is one character: A–Z or 0–9.");
    return;
  }
  if (roomIds(state.levelKey).includes(id) && (level().rooms[id] || state.work[`${state.levelKey}/${id}`])) {
    alert(`Room ${id} already exists.`);
    return;
  }
  ensureWork(state.levelKey, id);
  fillRooms(id);
}

// ---------- Input ----------

function cellFromCanvas(e) {
  const rect = ui.canvas.getBoundingClientRect();
  const c = Math.floor((e.clientX - rect.left) / G);
  const r = Math.floor((e.clientY - rect.top) / G);
  return c >= 0 && r >= 0 && c < COLS && r < ROWS ? { c, r } : null;
}

ui.canvas.addEventListener("mousedown", (e) => {
  const cell = cellFromCanvas(e);
  if (!cell) return;
  if (e.button === 0) startStroke(cell.c, cell.r);
  if (e.button === 2) pickAt(cell.c, cell.r);
});
ui.canvas.addEventListener("mousemove", (e) => {
  const cell = cellFromCanvas(e);
  state.hover = cell;
  if (cell && state.painting && e.buttons & 1) paint(cell.c, cell.r);
  renderStatus();
  requestRender();
});
ui.canvas.addEventListener("mouseleave", () => {
  state.hover = null;
  renderStatus();
  requestRender();
});
ui.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

ui.matrix.addEventListener("mousedown", (e) => {
  const t = e.target.closest(".cell");
  if (!t) return;
  e.preventDefault();
  const c = +t.dataset.c;
  const r = +t.dataset.r;
  if (e.button === 0) startStroke(c, r);
  if (e.button === 2) pickAt(c, r);
});
ui.matrix.addEventListener("mouseover", (e) => {
  const t = e.target.closest(".cell");
  if (!t) return;
  const c = +t.dataset.c;
  const r = +t.dataset.r;
  state.hover = { c, r };
  if (state.painting && e.buttons & 1) paint(c, r);
  renderStatus();
  requestRender();
});
ui.matrix.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("mouseup", () => {
  state.painting = false;
  state.lastPainted = null;
});

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  if (e.key === "1") setLayer("art");
  if (e.key === "2") setLayer("logic");
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undo();
  }
});

// Leaving with changes that weren't downloaded asks first.
window.addEventListener("beforeunload", (e) => {
  if (Object.values(state.work).some((w) => w.dirty.art || w.dirty.logic)) {
    e.preventDefault();
    e.returnValue = "";
  }
});

ui.level.addEventListener("change", () => selectLevel(ui.level.value));
ui.room.addEventListener("change", () => selectRoom(ui.room.value));
ui.newRoom.addEventListener("click", newRoom);
ui.layerArt.addEventListener("click", () => setLayer("art"));
ui.layerLogic.addEventListener("click", () => setLayer("logic"));
ui.showLogic.addEventListener("change", requestRender);
ui.showGrid.addEventListener("change", requestRender);
ui.undo.addEventListener("click", undo);
ui.downloadTiles.addEventListener("click", () => download("art"));
ui.downloadLogic.addEventListener("click", () => download("logic"));

// A tile image finished loading: redraw the art layer.
floorListeners.push(() => {
  state.floorDirty = true;
  requestRender();
});

// ---------- Start ----------

for (const key of Object.keys(LEVELS)) {
  const opt = document.createElement("option");
  opt.value = key;
  opt.textContent = LEVELS[key].name;
  ui.level.appendChild(opt);
}
sizeCanvas();
selectLevel(LEVELS[CONFIG.startLevel] ? CONFIG.startLevel : Object.keys(LEVELS)[0]);
