// Room editor (editor.html): paints a room's CSV grid of tiles and downloads it as
// room-<id>.js. Tiles come from the master list, levels/tiles.js (edited by hand).
// Pick a tile in the palette, then click or drag on the room or the matrix. R turns
// the tiles you paint by 90°. A 2x2 tile paints its whole block from the clicked cell
// (its upper-left corner). Right click
// picks the tile and rotation under the cursor. Edits stay in memory until downloaded;
// copy the download into levels/<level>/.
// Uses config.js, walls.js (LEVELS, TILES helpers, parseRoom, roomGridProblems,
// roomColliders, tileProblems, levelProblems) and floor.js (renderRoomBase,
// floorListeners, TILE_DIR).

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
  rotate: document.getElementById("rotate"),
  showColliders: document.getElementById("show-colliders"),
  showGrid: document.getElementById("show-grid"),
  undo: document.getElementById("undo"),
  download: document.getElementById("download"),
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
  pick: ".",                     // the tile being painted
  rotation: 0,                   // its rotation in degrees
  work: {},                      // "level/room" -> { chars, rot, dirty, undo: [] }
  hover: null,                   // { c, r } under the cursor
  painting: false,
  lastPainted: null,             // block key, so a drag doesn't repaint the same spot
  floor: null,                   // the rendered deep layer + floor (canvas)
  floorDirty: true,
  dpr: 1,
};

// Collider overlay colors, by what the collider does.
const COLLIDER_STYLE = {
  wall: { fill: "45, 51, 59", stroke: "#768390" },        // block_shots
  crate: { fill: "125, 78, 18", stroke: "#d29922" },      // breakable
  rail: { fill: "210, 153, 34", stroke: "#f2cc60" },      // impassable only
  hole: { fill: "248, 81, 73", stroke: "#f85149" },       // trigger, action fall
  trigger: { fill: "163, 113, 247", stroke: "#bc8cff" },  // other triggers
};

// ---------- Data ----------

const level = () => LEVELS[state.levelKey];
const workKey = () => `${state.levelKey}/${state.roomId}`;
const work = () => state.work[workKey()];

// What a tile does, for colors and grouping: "crate", "wall", "hole", "trigger",
// "rail" or "floor".
function tileRole(ch) {
  const t = tileSpec(ch);
  if (!t || !t.collider) return "floor";
  if (tileHas(ch, "breakable")) return "crate";
  if (tileHas(ch, "block_shots")) return "wall";
  if (tileHas(ch, "trigger")) return t.collider.action === "fall" ? "hole" : "trigger";
  if (tileHas(ch, "impassable")) return "rail";
  return "floor";
}

// A ROWS x COLS grid filled with `fill`.
function blankGrid(fill) {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(fill));
}

// An empty room: walls on every border (D3), the default floor inside.
function emptyRoom() {
  const chars = blankGrid(".").map((row, r) =>
    row.map((ch, c) => (r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1 ? "#" : ".")));
  return { chars, rot: blankGrid(0) };
}

// A parsed room padded (or cut) to ROWS x COLS.
function fitRoom(parsed) {
  const chars = blankGrid(".");
  const rot = blankGrid(0);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (parsed.chars[r] && parsed.chars[r][c] !== undefined) {
        chars[r][c] = parsed.chars[r][c];
        rot[r][c] = parsed.rot[r][c] || 0;
      }
    }
  }
  return { chars, rot };
}

function ensureWork(levelKey, roomId) {
  const key = `${levelKey}/${roomId}`;
  if (!state.work[key]) {
    const text = LEVELS[levelKey].rooms[roomId];
    const room = typeof text === "string" ? fitRoom(parseRoom(text)) : emptyRoom();
    state.work[key] = { ...room, dirty: typeof text !== "string", undo: [] };   // no file yet: unsaved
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

// The palette group of a tile: by size (biggest first), then what it does.
const ROLE_ORDER = ["floor", "wall", "crate", "rail", "hole", "trigger"];
const ROLE_NAMES = { floor: "floors", wall: "walls", crate: "crates", rail: "guardrail shafts", hole: "open shafts", trigger: "triggers" };
function tileGroup(ch) {
  const d = tileSize(ch);
  const role = tileRole(ch);
  return { order: (100 - d) * 10 + ROLE_ORDER.indexOf(role), label: `${d}×${d} ${ROLE_NAMES[role]}` };
}

// Tile characters to offer, grouped, "." first, then by character.
function tileChars() {
  return Object.keys(TILES).sort((a, b) =>
    tileGroup(a).order - tileGroup(b).order || (a === "." ? -1 : b === "." ? 1 : 0) ||
    a.toLowerCase().localeCompare(b.toLowerCase()) || a.localeCompare(b));
}

function describeTile(ch) {
  const t = tileSpec(ch);
  if (!t) return "unknown tile";
  const parts = [t.file ? t.file.replace(/\.png$/, "") : "no art"];
  const d = tileSize(ch);
  if (d > 1) parts.push(`${d}×${d} cells`);
  if (t.collider) {
    parts.push((t.collider.attributes || []).join(" + ") + (t.collider.action ? ` (${t.collider.action})` : ""));
  }
  if (tileHas(ch, "breakable")) parts.push(`${breakableHp(ch)} HP, becomes "${becomesChar(ch)}"`);
  return parts.join(", ");
}

const token = (ch, deg) => ch + (deg ? deg : "");

// ---------- Painting ----------

function snapshot() {
  const w = work();
  w.undo.push({ chars: w.chars.map((r) => [...r]), rot: w.rot.map((r) => [...r]), dirty: w.dirty });
  if (w.undo.length > UNDO_LIMIT) w.undo.shift();
}

function undo() {
  const w = work();
  const s = w.undo.pop();
  if (!s) return;
  w.chars = s.chars;
  w.rot = s.rot;
  w.dirty = s.dirty;
  state.floorDirty = true;
  refresh();
}

// The cells a click at (c, r) paints: the picked tile's whole block, starting at the
// clicked cell (its upper-left corner; tileAnchors).
function paintArea(c, r) {
  return { c0: c, r0: r, d: tileSize(state.pick) };
}

function paint(c, r) {
  const { c0, r0, d } = paintArea(c, r);
  const key = `${c0},${r0},${d}`;
  if (key === state.lastPainted) return;
  state.lastPainted = key;

  const w = work();
  let changed = false;
  for (let rr = r0; rr < Math.min(r0 + d, ROWS); rr++) {
    for (let cc = c0; cc < Math.min(c0 + d, COLS); cc++) {
      if (w.chars[rr][cc] !== state.pick || w.rot[rr][cc] !== state.rotation) {
        w.chars[rr][cc] = state.pick;
        w.rot[rr][cc] = state.rotation;
        changed = true;
      }
    }
  }
  if (!changed) return;
  w.dirty = true;
  state.floorDirty = true;
  refresh();
}

function pickAt(c, r) {
  const w = work();
  state.pick = w.chars[r][c];
  state.rotation = w.rot[r][c] || 0;
  renderPalette();
  renderButtons();
  renderStatus();
  requestRender();
}

function startStroke(c, r) {
  snapshot();
  state.painting = true;
  state.lastPainted = null;
  paint(c, r);
}

function rotatePick() {
  state.rotation = (state.rotation + 90) % 360;
  renderPalette();
  renderButtons();
  renderStatus();
  requestRender();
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

// Tiles without art get the game's built-in looks: crates and walls.
function drawPlaceholder(ch, x, y) {
  const role = tileRole(ch);
  if (role !== "crate" && role !== "wall") return;
  if (role === "wall") {
    rctx.fillStyle = "#2d333b";
    rctx.fillRect(x, y, G, G);
    rctx.strokeStyle = "#768390";
    rctx.lineWidth = 1;
    rctx.strokeRect(x + 0.5, y + 0.5, G - 1, G - 1);
    return;
  }
  rctx.fillStyle = "#7d4e12";
  rctx.fillRect(x, y, G, G);
  rctx.strokeStyle = "#9e6a1c";
  rctx.lineWidth = 3;
  rctx.beginPath();
  rctx.moveTo(x + 6, y + 6);
  rctx.lineTo(x + G - 6, y + G - 6);
  rctx.moveTo(x + G - 6, y + 6);
  rctx.lineTo(x + 6, y + G - 6);
  rctx.stroke();
  rctx.strokeStyle = "#d29922";
  rctx.lineWidth = 2;
  rctx.strokeRect(x + 1, y + 1, G - 2, G - 2);
}

function renderRoom() {
  const w = work();
  if (!w) return;
  if (state.dpr !== (window.devicePixelRatio || 1)) sizeCanvas();
  if (state.floorDirty) {
    state.floor = renderRoomBase(level(), { chars: w.chars, rot: w.rot }, state.dpr);   // deep layer + floor
    state.floorDirty = false;
  }
  rctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  rctx.fillStyle = "#0d1117";
  rctx.fillRect(0, 0, ROOM_W, ROOM_H);
  rctx.drawImage(state.floor, 0, 0, ROOM_W, ROOM_H);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = tileSpec(w.chars[r][c]);
      if (t && !t.file) drawPlaceholder(w.chars[r][c], c * G, r * G);
    }
  }

  // Colliders: what blocks, breaks or triggers, as the game builds them.
  if (ui.showColliders.checked) {
    for (const col of roomColliders(w.chars, w.rot)) {
      const style = COLLIDER_STYLE[tileRole(col.ch)];
      if (!style) continue;
      rctx.fillStyle = `rgba(${style.fill}, 0.25)`;
      rctx.fillRect(col.x, col.y, col.w, col.h);
      rctx.strokeStyle = style.stroke;
      rctx.lineWidth = 1.5;
      rctx.strokeRect(col.x + 0.75, col.y + 0.75, col.w - 1.5, col.h - 1.5);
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

  // What a click would paint, with an arrow for its rotation (pointing "up" unrotated).
  if (state.hover) {
    const { c0, r0, d } = paintArea(state.hover.c, state.hover.r);
    const x = c0 * G;
    const y = r0 * G;
    const s = d * G;
    rctx.strokeStyle = "#58a6ff";
    rctx.lineWidth = 2;
    rctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
    rctx.save();
    rctx.translate(x + s / 2, y + s / 2);
    rctx.rotate((state.rotation * Math.PI) / 180);
    rctx.fillStyle = "#58a6ff";
    rctx.beginPath();
    rctx.moveTo(0, -s / 2 + 4);
    rctx.lineTo(-6, -s / 2 + 14);
    rctx.lineTo(6, -s / 2 + 14);
    rctx.closePath();
    rctx.fill();
    rctx.restore();
  }
}

function renderPalette() {
  ui.paletteTitle.textContent = "Tiles (levels/tiles.js)";
  ui.palette.innerHTML = "";
  let lastGroup = null;
  for (const ch of tileChars()) {
    const group = tileGroup(ch).label;
    if (group !== lastGroup) {
      lastGroup = group;
      const heading = document.createElement("div");
      heading.className = "palette-group";
      heading.textContent = group;
      ui.palette.appendChild(heading);
    }
    const t = tileSpec(ch);
    const item = document.createElement("button");
    item.type = "button";
    item.className = "palette-item" + (state.pick === ch ? " selected" : "");
    let thumb;
    if (t.file) {
      thumb = document.createElement("img");
      thumb.src = TILE_DIR + encodeURIComponent(t.file);
      thumb.alt = "";
    } else {
      thumb = document.createElement("span");
      thumb.className = "swatch";
      const style = COLLIDER_STYLE[tileRole(ch)];
      thumb.style.background = style ? `rgba(${style.fill}, 0.9)` : "#161b22";
      thumb.style.borderColor = style ? style.stroke : "#30363d";
      thumb.textContent = ch;
    }
    if (state.pick === ch && state.rotation) thumb.style.transform = `rotate(${state.rotation}deg)`;
    item.innerHTML = `<span class="char"></span><span class="info"><div class="name"></div><div class="meta"></div></span>`;
    item.querySelector(".char").textContent = ch;
    const name = t.file ? t.file.replace(/\.png$/, "") : ROLE_NAMES[tileRole(ch)].replace(/s$/, "");
    item.querySelector(".name").textContent = name;
    item.querySelector(".name").title = describeTile(ch);
    const d = tileSize(ch);
    const meta = [`${d}×${d}`];
    if (t.collider) meta.push((t.collider.attributes || []).join(", ") + (t.collider.action ? ` · ${t.collider.action}` : ""));
    if (tileHas(ch, "breakable")) meta.push(`${breakableHp(ch)} HP → ${becomesChar(ch)}`);
    item.querySelector(".meta").textContent = meta.join(" · ");
    item.insertBefore(thumb, item.firstChild);
    item.addEventListener("click", () => {
      state.pick = ch;
      renderPalette();
      renderStatus();
      requestRender();
    });
    ui.palette.appendChild(item);
  }
}

function renderMatrix() {
  const w = work();
  ui.matrixTitle.textContent = "Room matrix";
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
      const ch = w.chars[r][c];
      const deg = w.rot[r][c];
      cell.className = `cell k-${tileRole(ch)}`;
      const glyph = document.createElement("span");
      glyph.textContent = ch;
      if (deg) {
        glyph.className = "turned";
        glyph.style.transform = `rotate(${deg}deg)`;
      }
      cell.appendChild(glyph);
      cell.title = `${token(ch, deg)}: ${describeTile(ch)}${deg ? `, turned ${deg}°` : ""}`;
      cell.dataset.c = c;
      cell.dataset.r = r;
      ui.matrix.appendChild(cell);
    }
  }
}

function renderProblems() {
  const w = work();
  const lv = level();
  const list = [...tileProblems(), ...levelProblems(lv), ...roomGridProblems(w.chars, w.rot)];
  if (!lv.map.join("").includes(state.roomId)) {
    list.unshift(`Room "${state.roomId}" isn't in the level map: add it to map in level.js, ` +
      `and add its <script> tag to index.html and editor.html`);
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
  let text = `Painting "${token(state.pick, state.rotation)}": ${describeTile(state.pick)}` +
    (state.rotation ? `, turned ${state.rotation}°` : "");
  if (state.hover) {
    const { c, r } = state.hover;
    const ch = w.chars[r][c];
    const deg = w.rot[r][c];
    text = `col ${c}, row ${r}   "${token(ch, deg)}" ${describeTile(ch)}${deg ? `, turned ${deg}°` : ""}\n` + text;
  } else {
    text = "\n" + text;
  }
  ui.status.textContent = text;
}

function renderButtons() {
  const w = work();
  ui.download.textContent = `Download room-${state.roomId}.js`;
  ui.download.classList.toggle("dirty", w.dirty);
  ui.download.title = w.dirty ? "Changes not downloaded yet" : "";
  ui.undo.disabled = !w.undo.length;
  ui.rotate.innerHTML = `Rotate <kbd>R</kbd> ${state.rotation}°`;
}

// Everything that depends on the room's contents.
function refresh() {
  renderMatrix();
  renderProblems();
  renderStatus();
  renderButtons();
  requestRender();
}

// ---------- Download ----------

// `obj.key`, or `obj["key"]` when key isn't a plain identifier (room ids can be digits).
function prop(key) {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
}

function fileText() {
  const lv = level();
  const id = state.roomId;
  const w = work();
  const used = [...new Set(w.chars.flat())].sort();
  const lines = [
    `// ${lv.name} level, room ${id}: one CSV grid of tiles (levels/tiles.js), ${COLS} cells x ${ROWS} rows.`,
    "// A cell is a tile character with an optional rotation in degrees: \"K\", \"K90\".",
    "// Made with the room editor (editor.html).",
    "//",
    "// Tiles used:",
    ...used.map((ch) => `//   ${ch}  ${describeTile(ch)}`),
    "",
    `LEVELS${prop(state.levelKey)}.rooms${prop(id)} = \``,
    ...w.chars.map((row, r) => row.map((ch, c) => token(ch, w.rot[r][c])).join(",")),
    "`;",
  ];
  return lines.join("\n") + "\n";
}

function download() {
  const blob = new Blob([fileText()], { type: "text/javascript" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `room-${state.roomId}.js`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  work().dirty = false;
  renderButtons();
}

// ---------- Selection ----------

function selectLevel(key) {
  state.levelKey = key;
  CONFIG.startLevel = key;   // walls.js / floor.js read the current level from here
  ui.level.value = key;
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

function newRoom() {
  const id = (prompt("New room id (one letter A–Z or digit 0–9):") || "").trim().toUpperCase();
  if (!id) return;
  if (!/^[A-Z0-9]$/.test(id)) {
    alert("A room id is one character: A–Z or 0–9.");
    return;
  }
  if (level().rooms[id] !== undefined || state.work[`${state.levelKey}/${id}`]) {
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
  if (e.key === "r" || e.key === "R") rotatePick();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undo();
  }
});

// Leaving with changes that weren't downloaded asks first.
window.addEventListener("beforeunload", (e) => {
  if (Object.values(state.work).some((w) => w.dirty)) {
    e.preventDefault();
    e.returnValue = "";
  }
});

ui.level.addEventListener("change", () => selectLevel(ui.level.value));
ui.room.addEventListener("change", () => selectRoom(ui.room.value));
ui.newRoom.addEventListener("click", newRoom);
ui.rotate.addEventListener("click", rotatePick);
ui.showColliders.addEventListener("change", requestRender);
ui.showGrid.addEventListener("change", requestRender);
ui.undo.addEventListener("click", undo);
ui.download.addEventListener("click", download);

// A tile image finished loading: redraw the floor.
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
