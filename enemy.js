// Enemies. One at a time for now, respawning at a fixed spawn point.
//
// Each enemy type is data:
//   attack   — "melee" chases the player and hits on contact. (Later: "ranged" will stay put.)
//   movement — "ground" paths around walls (pathfinding.js). (Later: "flying" ignores walls.)
//
// Uses globals from the other scripts (ctx, player, CONFIG, width, height, walls, SHOT,
// takeDamage, spawnImpact, spawnDebris, flashes, resolveCircleWalls, flow field helpers).

const ENEMY_TYPES = {
  grunt: {
    name: "Grunt",
    attack: "melee",
    movement: "ground",
    // Attributes. Each enemy gets its own copy when it spawns (enemy.stats),
    // so one enemy's values can change without touching the type or other enemies.
    stats: {
      maxHp: 50,           // 5 shots at 10 damage
      damage: 15,          // before the player's armor (10% armor → 13.5 taken)
      speed: 140,          // px per second (player is 260)
    },
    radius: 22,            // 44px across, so it fits through 1-cell gaps
    attackCooldown: 1.0,   // seconds between hits
    knockback: 260,        // bounce-back speed after landing a hit
    fill: "#da3633",
    stroke: "#ffa198",
  },
};

const ENEMY_FX = {
  hitFlashTime: 0.1,   // seconds it flashes white after a bullet hit
  hitPulse: 0.15,      // how much it swells on a hit (0.15 = 15%)
  spawnTime: 0.5,      // grow-in time; no moving or attacking meanwhile
  respawnDelay: 2,     // seconds after death before the next one appears
  touchMargin: 1,      // counts as touching a hair before real overlap (no flicker)
  knockbackDrag: 8,    // how fast the bounce-back slows down
  playerHitFlash: 0.15,
};

let enemy = null;                                  // null while dead
const enemySpawn = { x: 0, y: 0, type: "grunt" };  // fixed spawn point
let enemiesActive = false;  // master switch (Start / Stop button)
let respawnEnabled = true;  // Respawn checkbox / P key
let respawnTimer = 0;
let enemyKills = 0;

// Melee enemies chase. Anything else stays put (ranged enemies, later).
function enemyBehavior(type) {
  return type.attack === "melee" ? "chase" : "static";
}

// ---------- Spawning ----------

// Called once the arena has a real size: records the spawn point and spawns the first enemy.
function placeEnemy() {
  const r = ENEMY_TYPES[enemySpawn.type].radius;
  enemySpawn.x = Math.min(width / 2 + 260, width - r - 20);
  enemySpawn.y = Math.max(height / 2 - 120, r + 20);
  spawnEnemy(enemySpawn.type);
}

function spawnEnemy(typeName) {
  const type = ENEMY_TYPES[typeName];
  enemy = {
    type,
    x: enemySpawn.x,
    y: enemySpawn.y,
    radius: type.radius,
    stats: { ...type.stats, hp: type.stats.maxHp },
    vx: 0,             // knockback velocity
    vy: 0,
    hitTimer: 0,       // > 0 while showing the bullet-hit flash
    hits: 0,
    touching: false,   // in contact with the player
    touchTime: 0,      // drives the contact ring pulse
    attackTimer: 0,    // > 0 while the melee attack is cooling down
    spawnTimer: ENEMY_FX.spawnTime,
    fall: null,        // { time, to } while falling into an open hole (holes.js)
  };
}

// Don't spawn on top of the player.
function spawnPointClear() {
  const r = ENEMY_TYPES[enemySpawn.type].radius + 20;
  return !playerCircleContact(enemySpawn.x, enemySpawn.y, r).touching;
}

function killEnemy() {
  const r = enemy.radius;
  spawnDebris(enemy.x - r, enemy.y - r, r * 2, r * 2, enemy.type.fill, enemy.type.stroke, 18);
  flashes.push({
    kind: "impact",
    x: enemy.x,
    y: enemy.y,
    life: SHOT.impactFlashTime * 2,
    maxLife: SHOT.impactFlashTime * 2,
  });
  removeEnemy();
}

// The enemy is gone (destroyed, or finished falling): counts as a kill, respawn starts.
function removeEnemy() {
  enemy = null;
  enemyKills++;
  respawnTimer = ENEMY_FX.respawnDelay;
}

// ---------- Bullet collision ----------

// Does a bullet moving from (x0,y0) to (x1,y1) this frame cross the enemy?
// Tests the whole path, not just the end point, so fast bullets can't skip over it.
// Returns the entry point { t, x, y } (t = 0..1 along the path), or null.
function bulletHitsEnemy(x0, y0, x1, y1) {
  if (!enemy || enemy.fall) return null;   // shots fly over a falling enemy
  const dx = x1 - x0;
  const dy = y1 - y0;
  const fx = x0 - enemy.x;
  const fy = y0 - enemy.y;
  const r = enemy.radius;

  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return { t: 0, x: x0, y: y0 }; // started inside

  const a = dx * dx + dy * dy;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c;
  if (a === 0 || disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0 || t > 1) return null;
  return { t, x: x0 + dx * t, y: y0 + dy * t };
}

function onEnemyHit(hit, shot) {
  enemy.hitTimer = ENEMY_FX.hitFlashTime;
  enemy.hits++;
  // Sparks fly off the enemy's surface.
  const nx = (hit.x - enemy.x) / enemy.radius;
  const ny = (hit.y - enemy.y) / enemy.radius;
  spawnImpact(hit.x, hit.y, nx, ny, shot.dx, shot.dy);

  enemy.stats.hp -= SHOT.damage;
  if (enemy.stats.hp <= 0) killEnemy();
}

// ---------- Player collision ----------

// The player's base is a rotated square; an enemy is a circle at (cx, cy) with radius r.
// Returns { touching, push } where push = { x, y } moves the circle out of the square
// (or null if they don't overlap). Move the player by -push or the circle by +push.
function playerCircleContact(cx, cy, r) {
  const half = CONFIG.baseSize / 2;
  const cos = Math.cos(player.baseAngle);
  const sin = Math.sin(player.baseAngle);

  // Circle center in the base's local (unrotated) frame.
  const ex = cx - player.x;
  const ey = cy - player.y;
  const lx = ex * cos + ey * sin;
  const ly = -ex * sin + ey * cos;

  // Closest point on the square to the circle center.
  const qx = Math.min(Math.max(lx, -half), half);
  const qy = Math.min(Math.max(ly, -half), half);
  let nx = lx - qx;
  let ny = ly - qy;
  const dist = Math.hypot(nx, ny);

  const touching = dist < r + ENEMY_FX.touchMargin;
  if (dist >= r) return { touching, push: null };

  let depth;
  if (dist > 0) {
    depth = r - dist;
    nx /= dist;
    ny /= dist;
  } else {
    // Circle center is inside the square: leave along the shallowest axis.
    const px = half - Math.abs(lx);
    const py = half - Math.abs(ly);
    if (px < py) {
      nx = Math.sign(lx) || 1;
      ny = 0;
      depth = px + r;
    } else {
      nx = 0;
      ny = Math.sign(ly) || 1;
      depth = py + r;
    }
  }

  // Normal points from the square toward the circle, back in world space.
  return {
    touching,
    push: { x: (nx * cos - ny * sin) * depth, y: (nx * sin + ny * cos) * depth },
  };
}

// Player walked into the enemy: push the player out.
function resolvePlayerEnemy() {
  if (!enemy) return;
  if (enemy.fall) {
    enemy.touching = false;
    return;
  }
  const c = playerCircleContact(enemy.x, enemy.y, enemy.radius);
  enemy.touching = c.touching;
  if (c.push) {
    player.x -= c.push.x;
    player.y -= c.push.y;
  }
}

// ---------- AI ----------

function clampEnemyToArena(e) {
  e.x = Math.min(Math.max(e.x, e.radius), width - e.radius);
  e.y = Math.min(Math.max(e.y, e.radius), height - e.radius);
}

// Direction the enemy wants to move this frame, or null to stand still.
function chaseDirection(e) {
  let tx = player.x;
  let ty = player.y;

  // Ground enemies follow the flow field unless they can walk straight at the player.
  if (e.type.movement === "ground" && !hasClearPath(e.x, e.y, tx, ty, e.radius)) {
    updateFlowField(player.x, player.y);
    const next = flowTarget(e.x, e.y, player.x, player.y);
    if (!next) return null; // player unreachable
    tx = next.x;
    ty = next.y;
  }

  const dx = tx - e.x;
  const dy = ty - e.y;
  const len = Math.hypot(dx, dy);
  return len > 0.001 ? { x: dx / len, y: dy / len } : null;
}

function updateEnemy(dt) {
  // Dead: count down to the next spawn (only while running and respawn is on).
  if (!enemy) {
    if (enemiesActive && respawnEnabled) {
      respawnTimer = Math.max(0, respawnTimer - dt);
      if (respawnTimer === 0 && spawnPointClear()) spawnEnemy(enemySpawn.type);
    }
    return;
  }

  const e = enemy;
  e.hitTimer = Math.max(0, e.hitTimer - dt);
  e.spawnTimer = Math.max(0, e.spawnTimer - dt);
  e.touchTime = e.touching ? e.touchTime + dt : 0;

  // Falling into an open hole: drift to its middle, then it's gone. Finishes even
  // if enemies are stopped mid-fall.
  if (e.fall) {
    e.fall.time += dt;
    const t = 1 - Math.exp(-12 * dt);
    e.x += (e.fall.to.x - e.x) * t;
    e.y += (e.fall.to.y - e.y) * t;
    if (fallProgress(e.fall.time) >= 1) removeEnemy();
    return;
  }

  if (!enemiesActive || e.spawnTimer > 0) return;

  e.attackTimer = Math.max(0, e.attackTimer - dt);

  // Knockback from the last hit, fading out.
  const drag = Math.exp(-ENEMY_FX.knockbackDrag * dt);
  e.vx *= drag;
  e.vy *= drag;
  if (enemyBehavior(e.type) === "chase") {
    const dir = chaseDirection(e);
    if (dir) {
      e.x += dir.x * e.stats.speed * dt;
      e.y += dir.y * e.stats.speed * dt;
    }
  }

  // The enemy can't push the player around: it gets pushed back instead.
  const c = playerCircleContact(e.x, e.y, e.radius);
  if (c.push) {
    e.x += c.push.x;
    e.y += c.push.y;
  }

  // Its own steps (and being pushed back off the player) never take it into an open
  // hole (holes.js). Knockback comes after, so a hit can still drop it in.
  if (e.type.movement === "ground") keepOutOfOpenHoles(e, e.radius);
  e.x += e.vx * dt;
  e.y += e.vy * dt;
  if (e.type.movement === "ground") resolveCircleWalls(e, e.radius);
  clampEnemyToArena(e);

  // Ground enemies fall on touching an open hole (holes.js), e.g. knocked back into one.
  if (e.type.movement === "ground") {
    const hole = circleOpenHole(e.x, e.y, e.radius);
    if (hole) {
      e.fall = { time: 0, to: fallTarget(hole, e.x, e.y) };
      e.touching = false;
      return;
    }
  }

  e.touching = playerCircleContact(e.x, e.y, e.radius).touching;

  // Melee: hit on contact, then cool down and bounce back.
  if (e.type.attack === "melee" && e.touching && e.attackTimer === 0) {
    takeDamage(e.stats.damage);
    player.hitTimer = ENEMY_FX.playerHitFlash;
    e.attackTimer = e.type.attackCooldown;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const len = Math.hypot(dx, dy) || 1;
    e.vx = (dx / len) * e.type.knockback;
    e.vy = (dy / len) * e.type.knockback;
  }
}

// ---------- Render ----------

function drawEnemy() {
  if (!enemy) return;
  const e = enemy;
  const t = e.hitTimer / ENEMY_FX.hitFlashTime;          // 1 right after a hit → 0
  const grow = 1 - e.spawnTimer / ENEMY_FX.spawnTime;     // 0 → 1 while spawning in
  const look = e.fall ? fallLook(fallProgress(e.fall.time)) : { scale: 1, alpha: 1 };
  const r = e.radius * (1 + ENEMY_FX.hitPulse * t) * (0.3 + 0.7 * grow) * look.scale;

  ctx.save();
  ctx.globalAlpha = (0.3 + 0.7 * grow) * look.alpha;

  // Contact ring: pulses while the player is touching it.
  if (e.touching) {
    const pulse = 0.5 + 0.5 * Math.sin(e.touchTime * 18);
    ctx.strokeStyle = `rgba(255, 161, 152, ${0.35 + 0.45 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 6 + 3 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = e.type.fill;
  ctx.strokeStyle = e.type.stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // White hit flash on top.
  if (t > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * t})`;
    ctx.fill();
  }

  ctx.restore();
}

// HP bar above the enemy. Drawn after the player so it's never hidden under them.
function drawEnemyHpBar() {
  if (!enemy || enemy.fall) return;
  const e = enemy;
  const grow = 1 - e.spawnTimer / ENEMY_FX.spawnTime;
  const ratio = Math.max(0, e.stats.hp / e.stats.maxHp);
  const bw = 36;
  const bx = e.x - bw / 2;
  const by = e.y - e.radius - 12;
  ctx.save();
  ctx.globalAlpha = grow;
  ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
  ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
  ctx.fillStyle = ratio > 0.5 ? "#3fb950" : ratio > 0.25 ? "#d29922" : "#f85149";
  ctx.fillRect(bx, by, bw * ratio, 4);
  ctx.restore();
}

// Short status for the debug readout.
function enemyStatus() {
  const run = enemiesActive ? "running" : "stopped";
  if (enemy) {
    const state = enemy.fall ? "falling" : enemy.spawnTimer > 0 ? "spawning" : !enemiesActive ? "idle" : "chasing";
    return `enemy ${state} hp ${Math.ceil(enemy.stats.hp)}/${enemy.stats.maxHp}  ` +
      `contact ${enemy.touching ? "YES" : "no"}  enemies ${run}  kills ${enemyKills}`;
  }
  let wait;
  if (!respawnEnabled) wait = "respawn off";
  else if (!enemiesActive) wait = `respawn paused (${respawnTimer.toFixed(1)}s)`;
  else if (respawnTimer > 0) wait = `respawn in ${respawnTimer.toFixed(1)}s`;
  else wait = "waiting for spawn point to clear";
  return `enemy dead, ${wait}  enemies ${run}  kills ${enemyKills}`;
}

// ---------- Controls: Start/Stop button and Respawn toggle ----------

const startBtn = document.getElementById("start-btn");
const respawnBox = document.getElementById("respawn-toggle");

function setEnemiesActive(on) {
  enemiesActive = on;
  startBtn.textContent = on ? "Stop" : "Start";
  startBtn.classList.toggle("running", on);
}

function setRespawnEnabled(on) {
  respawnEnabled = on;
  respawnBox.checked = on;
}

startBtn.addEventListener("click", () => {
  setEnemiesActive(!enemiesActive);
  startBtn.blur(); // so Space/Enter later don't press it again
});

respawnBox.addEventListener("change", () => {
  setRespawnEnabled(respawnBox.checked);
  respawnBox.blur();
});
