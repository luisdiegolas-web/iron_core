// Dual-stick controls: WASD drives the base, the mouse aims the cockpit.

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const debugEl = document.getElementById("debug");

const CONFIG = {
  baseSize: 55,          // collision square side length; the chassis sprite fits it
  baseTurnSpeed: 10,     // how fast the base turns to face its movement direction
  cockpitLength: 20.6,   // turret nose (muzzle) distance from center; matches the sprite's tip
  cockpitWidth: 16.3,    // fallback triangle base width
  gridSize: 48,

  // Game frame: play area + HUD panel on its right, in grid cells. Fixed size, never scaled.
  arenaCols: 24,
  arenaRows: 12,
  hudCols: 4,

  startLevel: "sandbox",   // key in LEVELS (levels/*.js)
};

const player = {
  x: 0,
  y: 0,
  baseAngle: 0,     // radians, direction the base faces
  cockpitAngle: 0,  // radians, direction the cockpit faces
  hitTimer: 0,      // > 0 while flashing red after taking a melee hit
  walkTime: 0,      // seconds of continuous movement, drives the walk animation; 0 = idle

  // Attributes
  stats: {
    maxHp: 100,
    hp: 100,      // Health Points
    speed: 260,   // movement speed, px per second
    armor: 10,    // % of incoming damage blocked (10 = 10% less damage)
  },
};

const MAX_ARMOR = 90; // never fully immune

// Applies damage after armor reduction. Returns the damage actually taken.
function takeDamage(amount) {
  const s = player.stats;
  const armor = Math.min(Math.max(s.armor, 0), MAX_ARMOR);
  const taken = amount * (1 - armor / 100);
  s.hp = Math.max(0, s.hp - taken);
  return taken;
}

const keys = new Set();
const mouse = { x: 0, y: 0 };

// ---------- Input ----------

const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD"]);

window.addEventListener("keydown", (e) => {
  if (MOVE_KEYS.has(e.code)) {
    keys.add(e.code);
    e.preventDefault();
  }
});

window.addEventListener("keyup", (e) => keys.delete(e.code));

// P = toggle enemy respawn.
// Debug: K = take 20 damage, R = restore full HP, B = rebuild walls, G = toggle grid lines.
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "KeyP") setRespawnEnabled(!respawnEnabled);
  if (e.code === "KeyK") takeDamage(20);
  if (e.code === "KeyR") player.stats.hp = player.stats.maxHp;
  if (e.code === "KeyB") rebuildWalls();
  if (e.code === "KeyG") showGrid = !showGrid;
});

// Rebuilds the room's walls (restores broken ones), keeping the player where they are.
function rebuildWalls() {
  buildWalls();
}

// Avoid a "stuck key" when the window loses focus mid-press.
window.addEventListener("blur", () => keys.clear());

// Tracked on the whole window so aiming keeps working with the cursor over the
// HUD or outside the frame. Canvas pixels = arena units (the frame isn't scaled).
window.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

// ---------- Sizing ----------

// The arena is a fixed size (CONFIG), independent of the window.
const width = CONFIG.arenaCols * CONFIG.gridSize;
const height = CONFIG.arenaRows * CONFIG.gridSize;

// Hands the frame size to the CSS (style.css reads these).
const frameEl = document.getElementById("frame");
frameEl.style.setProperty("--arena-w", `${width}px`);
frameEl.style.setProperty("--arena-h", `${height}px`);
frameEl.style.setProperty("--hud-w", `${CONFIG.hudCols * CONFIG.gridSize}px`);

// Matches the canvas's backing store to the screen's pixel density, so it stays
// sharp on high-DPI screens and after browser zoom or a move to another monitor.
// Checked every frame; only does work when the density changed.
let canvasDpr = 0;

function syncPixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  if (dpr === canvasDpr) return;
  canvasDpr = dpr;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  invalidateFloor();   // floor.js: redraw the floor at the new density
}


// ---------- Update ----------

function clampToArena() {
  const half = CONFIG.baseSize / 2;
  player.x = Math.min(Math.max(player.x, half), width - half);
  player.y = Math.min(Math.max(player.y, half), height - half);
}

// Shortest signed difference between two angles, in [-PI, PI].
function angleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// ---------- Player death ----------

const DEATH_TIME = 1.0;   // seconds the game freezes on the burst before resetting
let playerDead = false;
let deathTimer = 0;
let deathCause = "destroyed";   // "destroyed" (HP ran out) or "fell" (into an open hole)
let fallTo = null;              // where a falling player drifts to (holes.js, fallTarget)

// Pass the open hole when the player fell in: no explosion, a fall animation instead.
function killPlayer(hole = null) {
  playerDead = true;
  deathTimer = DEATH_TIME;
  firing = false;
  if (hole) {
    deathCause = "fell";
    fallTo = fallTarget(hole, player.x, player.y);
    player.stats.hp = 0;
    return;
  }
  deathCause = "destroyed";
  fallTo = null;
  const s = CONFIG.baseSize;
  spawnDebris(player.x - s / 2, player.y - s / 2, s, s, "#2f81f7", "#a5d6ff", 24);
  spawnDebris(player.x - s / 4, player.y - s / 4, s / 2, s / 2, "#f0883e", "#ffd8b5", 8);
  flashes.push({ kind: "impact", x: player.x, y: player.y, life: 0.35, maxLife: 0.35 });
}

// Back to the exact state the page loads in, with enemies stopped.
// The Respawn checkbox is a setting, so it's left as it is.
function resetGame() {
  playerDead = false;
  deathTimer = 0;
  deathCause = "destroyed";
  fallTo = null;

  const s = player.stats;
  s.hp = s.maxHp;
  player.x = width / 2;
  player.y = height / 2;
  player.baseAngle = 0;
  player.cockpitAngle = 0;
  player.hitTimer = 0;
  player.walkTime = 0;

  shots.length = 0;
  sparks.length = 0;
  flashes.length = 0;
  firing = false;
  fireCooldown = 0;
  recoil = 0;

  buildWalls();              // also clears debris
  placeEnemy();              // recomputes the spawn point for the current arena size
  respawnTimer = 0;
  enemyKills = 0;
  setEnemiesActive(false);
}

function update(dt) {
  // Catches damage dealt outside the loop too (e.g. the K debug key).
  if (!playerDead && player.stats.hp <= 0) killPlayer();

  // Dead: everything freezes except effects and shots already in flight.
  if (playerDead) {
    deathTimer = Math.max(0, deathTimer - dt);
    if (fallTo) {   // falling: drift toward the middle of the hole
      const t = 1 - Math.exp(-12 * dt);
      player.x += (fallTo.x - player.x) * t;
      player.y += (fallTo.y - player.y) * t;
    }
    updateWalls(dt);
    updateShots(dt);
    if (deathTimer === 0) resetGame();
    return;
  }

  // Movement stick (WASD)
  let dx = 0;
  let dy = 0;
  if (keys.has("KeyW")) dy -= 1;
  if (keys.has("KeyS")) dy += 1;
  if (keys.has("KeyA")) dx -= 1;
  if (keys.has("KeyD")) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy); // normalize so diagonals aren't faster
    dx /= len;
    dy /= len;
    player.x += dx * player.stats.speed * dt;
    player.y += dy * player.stats.speed * dt;
    clampToArena();

    // Base smoothly turns toward its travel direction.
    const target = Math.atan2(dy, dx);
    const t = 1 - Math.exp(-CONFIG.baseTurnSpeed * dt);
    player.baseAngle += angleDelta(player.baseAngle, target) * t;
  }

  // Walk cycle plays while a move key is held and snaps to idle on release.
  player.walkTime = dx !== 0 || dy !== 0 ? player.walkTime + dt : 0;

  // The enemy and walls are solid: push the player back out if they overlap.
  // Walls go last so the enemy can never shove the player into one.
  resolvePlayerEnemy();   // enemy.js
  resolvePlayerWalls();   // walls.js
  clampToArena();
  const hole = playerOpenHole();   // holes.js: touching an open hole means falling
  if (hole) {
    killPlayer(hole);
    return;
  }
  updateWalls(dt);
  updateEnemy(dt);        // AI, melee attack, respawn
  player.hitTimer = Math.max(0, player.hitTimer - dt);
  if (player.stats.hp <= 0) {
    killPlayer();
    return;
  }

  // Aim stick (mouse) — independent of movement.
  player.cockpitAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

  updateShots(dt);
}

// ---------- Render ----------

let showGrid = false;   // debug grid lines over the floor (G)

function drawGrid() {
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= width; x += CONFIG.gridSize) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = 0; y <= height; y += CONFIG.gridSize) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();
}

function drawBase() {
  const s = CONFIG.baseSize;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.baseAngle);

  // Animated sprite when loaded (sprites.js), tinted red while hit; the
  // square stays as the fallback.
  const sprite = SPRITES.playerBase;
  if (spriteReady(sprite)) {
    drawSprite(sprite,
      player.hitTimer > 0 ? { color: "#f85149", alpha: 0.6 } : null,
      spriteFrameAt(sprite, player.walkTime));
    ctx.restore();
    return;
  }

  ctx.fillStyle = player.hitTimer > 0 ? "#f85149" : "#2f81f7"; // flashes red when hit
  ctx.strokeStyle = enemy && enemy.touching ? "#ffa198" : "#a5d6ff"; // outline turns red on contact
  ctx.lineWidth = 2;
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.strokeRect(-s / 2, -s / 2, s, s);

  // Small notch on the front edge so base orientation is visible.
  ctx.fillStyle = "#a5d6ff";
  ctx.fillRect(s / 2 - 6, -4, 6, 8);

  ctx.restore();
}

function drawCockpit() {
  const len = CONFIG.cockpitLength;
  const w = CONFIG.cockpitWidth;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.cockpitAngle);
  ctx.translate(-recoil, 0); // kicks back when firing (see shots.js)

  // Sprite when loaded (sprites.js); the triangle stays as the fallback.
  if (spriteReady(SPRITES.playerTurret)) {
    drawSprite(SPRITES.playerTurret);
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(len, 0);            // tip points at the mouse
  ctx.lineTo(-len * 0.45, -w / 2);
  ctx.lineTo(-len * 0.45, w / 2);
  ctx.closePath();

  ctx.fillStyle = "#f0883e";
  ctx.strokeStyle = "#ffd8b5";
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawAimLine() {
  ctx.save();
  ctx.strokeStyle = "rgba(240, 136, 62, 0.25)";
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(mouse.x, mouse.y);
  ctx.stroke();
  ctx.restore();
}

// HUD (player, inside the frame) and the dev bar (enemy, outside it).
const statsEl = {
  hpFill: document.getElementById("hp-fill"),
  hpText: document.getElementById("hp-text"),
  speed: document.getElementById("speed-text"),
  armor: document.getElementById("armor-text"),
  enemyHpFill: document.getElementById("enemy-hp-fill"),
  enemyHpText: document.getElementById("enemy-hp-text"),
  enemyDamage: document.getElementById("enemy-damage-text"),
  enemySpeed: document.getElementById("enemy-speed-text"),
};

// HP bar: width plus green / yellow / red by how much is left.
function setHpBar(fillEl, textEl, hp, maxHp) {
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  fillEl.style.width = `${ratio * 100}%`;
  fillEl.style.backgroundColor =
    ratio > 0.5 ? "#3fb950" : ratio > 0.25 ? "#d29922" : "#f85149";
  textEl.textContent = `${Math.ceil(hp)} / ${maxHp}`;
}

function renderStats() {
  const s = player.stats;
  setHpBar(statsEl.hpFill, statsEl.hpText, s.hp, s.maxHp);
  statsEl.speed.textContent = `${s.speed}`;
  statsEl.armor.textContent = `${s.armor}%`;

  if (enemy) {
    const es = enemy.stats;
    setHpBar(statsEl.enemyHpFill, statsEl.enemyHpText, es.hp, es.maxHp);
    statsEl.enemyDamage.textContent = `${es.damage}`;
    statsEl.enemySpeed.textContent = `${es.speed}`;
  } else {
    statsEl.enemyHpFill.style.width = "0%";
    statsEl.enemyHpText.textContent = "—";
    statsEl.enemyDamage.textContent = "—";
    statsEl.enemySpeed.textContent = "—";
  }
}

// The player shrinking and fading into a hole (holes.js, fallLook).
function drawFallingPlayer() {
  const p = fallProgress(DEATH_TIME - deathTimer);
  if (p >= 1) return;
  const { scale, alpha } = fallLook(p);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(player.x, player.y);
  ctx.scale(scale, scale);
  ctx.translate(-player.x, -player.y);
  drawBase();
  drawCockpit();
  ctx.restore();
}

function drawDeathLabel() {
  const a = Math.min(1, (deathTimer / DEATH_TIME) * 1.5); // holds, then fades out
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f85149";
  ctx.font = "bold 40px system-ui, sans-serif";
  ctx.fillText(deathCause === "fell" ? "FELL" : "DESTROYED", width / 2, height / 2 - 70);
  ctx.fillStyle = "#c9d1d9";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText("restarting…", width / 2, height / 2 - 38);
  ctx.restore();
}

function render() {
  ctx.fillStyle = "#0d1117";
  ctx.fillRect(0, 0, width, height);
  drawFloor();            // floor.js
  if (showGrid) drawGrid();
  if (!playerDead) drawAimLine();
  drawWalls();
  drawEnemy();
  if (!playerDead) {
    drawBase();
    drawCockpit();
  } else if (deathCause === "fell") {
    drawFallingPlayer();
  }
  drawEnemyHpBar();
  drawShots();
  if (playerDead) drawDeathLabel();

  renderStats();

  const deg = (a) => ((a * 180) / Math.PI).toFixed(0).padStart(4);
  debugEl.textContent =
    `pos ${player.x.toFixed(0)},${player.y.toFixed(0)}  ` +
    `base ${deg(player.baseAngle)}°  cockpit ${deg(player.cockpitAngle)}°  ` +
    `shots ${shots.length}  walls ${walls.length}\n` +
    enemyStatus();
}

// ---------- Loop ----------

let last = performance.now();

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); // cap to avoid jumps after tab switches
  last = now;
  syncPixelRatio();
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// Start once every script (shots.js included) has loaded.
window.addEventListener("load", () => {
  syncPixelRatio();
  resetGame();
  mouse.x = width / 2 + 100;   // start aiming to the right
  mouse.y = height / 2;
  last = performance.now();
  requestAnimationFrame(frame);
});
