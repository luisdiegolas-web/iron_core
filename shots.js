// Shots: fired from the cockpit tip (the cannon). This file is about how they look:
// a glowing bolt with a fading trail, a muzzle flash, cockpit recoil, and sparks on impact.
// Uses globals from game.js (ctx, player, CONFIG, width, height, mouse) at call time.

const SHOT = {
  fireInterval: 0.12,    // seconds between shots while holding the button
  speed: 900,            // px per second
  damage: 10,            // only breakable walls take damage for now
  coreLength: 14,        // bright white-hot part of the bolt
  trailLength: 48,       // fading glow behind the bolt
  coreWidth: 3,
  glowWidth: 9,
  coreColor: "255, 250, 230",   // rgb
  glowColor: "255, 150, 50",    // rgb, matches the orange cockpit
  muzzleFlashTime: 0.07,
  muzzleFlashSize: 9.75, // scaled with the turret sprite
  impactFlashTime: 0.12,
  impactFlashSize: 14,
  recoil: 2.4,           // px the cockpit kicks back per shot, scaled with the turret sprite
  recoilRecovery: 20,    // how fast it settles back
  sparksPerImpact: 7,
};

const shots = [];
const sparks = [];
const flashes = [];

let firing = false;
let fireCooldown = 0;
let recoil = 0;

// ---------- Input ----------

canvas.addEventListener("mousedown", (e) => {
  if (e.button === 0) firing = true;
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) firing = false;
});
window.addEventListener("blur", () => (firing = false));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Firing ----------

// World position of the cannon (the triangle's tip).
function muzzlePosition() {
  const a = player.cockpitAngle;
  const d = CONFIG.cockpitLength - recoil;
  return { x: player.x + Math.cos(a) * d, y: player.y + Math.sin(a) * d };
}

function fireShot() {
  const a = player.cockpitAngle;
  const m = muzzlePosition();
  shots.push({
    x: m.x,
    y: m.y,
    dx: Math.cos(a),
    dy: Math.sin(a),
    traveled: 0,
  });
  flashes.push({
    kind: "muzzle",
    angle: a,
    life: SHOT.muzzleFlashTime,
    maxLife: SHOT.muzzleFlashTime,
    spread: 0.25 + Math.random() * 0.2, // slight variation per shot
  });
  recoil = SHOT.recoil;
}

// ---------- Update ----------

function spawnImpact(x, y, nx, ny, dx, dy) {
  flashes.push({
    kind: "impact",
    x,
    y,
    life: SHOT.impactFlashTime,
    maxLife: SHOT.impactFlashTime,
  });

  // Sparks bounce off the wall: reflect the shot direction about the wall normal.
  const dot = dx * nx + dy * ny;
  const rx = dx - 2 * dot * nx;
  const ry = dy - 2 * dot * ny;
  const base = Math.atan2(ry, rx);
  for (let i = 0; i < SHOT.sparksPerImpact; i++) {
    const a = base + (Math.random() - 0.5) * 1.8;
    const v = 150 + Math.random() * 350;
    const life = 0.15 + Math.random() * 0.25;
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, maxLife: life });
  }
}

function updateShots(dt) {
  // Fire while the button is held, at a steady rate.
  fireCooldown = Math.max(fireCooldown - dt, 0);
  if (firing && !playerDead && fireCooldown === 0) {
    fireShot();
    fireCooldown = SHOT.fireInterval;
  }

  recoil *= Math.exp(-SHOT.recoilRecovery * dt);

  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    const step = SHOT.speed * dt;
    const px = s.x;
    const py = s.y;
    s.x += s.dx * step;
    s.y += s.dy * step;
    s.traveled += step;

    // Hit the enemy or a wall? Checks the whole path travelled this frame
    // and keeps whichever was reached first.
    let first = null;
    const enemyHit = bulletHitsEnemy(px, py, s.x, s.y);
    if (enemyHit) first = { hit: enemyHit, wall: null };
    for (const w of walls) {
      const h = segmentHitsBox(px, py, s.x, s.y, w);
      if (h && (!first || h.t < first.hit.t)) first = { hit: h, wall: w };
    }
    if (first) {
      if (first.wall) onWallHit(first.wall, first.hit, s);
      else onEnemyHit(first.hit, s);
      shots.splice(i, 1);
      continue;
    }

    // Hit an arena wall?
    let nx = 0;
    let ny = 0;
    if (s.x <= 0) nx = 1;
    else if (s.x >= width) nx = -1;
    if (s.y <= 0) ny = 1;
    else if (s.y >= height) ny = -1;

    if (nx !== 0 || ny !== 0) {
      const ix = Math.min(Math.max(s.x, 0), width);
      const iy = Math.min(Math.max(s.y, 0), height);
      const nlen = Math.hypot(nx, ny);
      spawnImpact(ix, iy, nx / nlen, ny / nlen, s.dx, s.dy);
      shots.splice(i, 1);
    }
  }

  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.life -= dt;
    if (p.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    const drag = Math.exp(-6 * dt);
    p.vx *= drag;
    p.vy *= drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  for (let i = flashes.length - 1; i >= 0; i--) {
    flashes[i].life -= dt;
    if (flashes[i].life <= 0) flashes.splice(i, 1);
  }
}

// ---------- Render ----------

function drawBolt(s) {
  // Don't let the trail stretch back past the cannon right after firing.
  const trail = Math.min(SHOT.trailLength, s.traveled);
  const core = Math.min(SHOT.coreLength, s.traveled);
  const tailX = s.x - s.dx * trail;
  const tailY = s.y - s.dy * trail;
  const coreX = s.x - s.dx * core;
  const coreY = s.y - s.dy * core;

  // Outer glow: fades from transparent at the tail to orange at the head.
  const glow = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
  glow.addColorStop(0, `rgba(${SHOT.glowColor}, 0)`);
  glow.addColorStop(1, `rgba(${SHOT.glowColor}, 0.75)`);
  ctx.strokeStyle = glow;
  ctx.lineWidth = SHOT.glowWidth;
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.lineTo(s.x, s.y);
  ctx.stroke();

  // Hot core.
  const hot = ctx.createLinearGradient(coreX, coreY, s.x, s.y);
  hot.addColorStop(0, `rgba(${SHOT.coreColor}, 0.2)`);
  hot.addColorStop(1, `rgba(${SHOT.coreColor}, 1)`);
  ctx.strokeStyle = hot;
  ctx.lineWidth = SHOT.coreWidth;
  ctx.beginPath();
  ctx.moveTo(coreX, coreY);
  ctx.lineTo(s.x, s.y);
  ctx.stroke();

  // Soft halo around the head.
  const halo = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, SHOT.glowWidth);
  halo.addColorStop(0, `rgba(${SHOT.coreColor}, 0.9)`);
  halo.addColorStop(1, `rgba(${SHOT.glowColor}, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(s.x, s.y, SHOT.glowWidth, 0, Math.PI * 2);
  ctx.fill();
}

function drawMuzzleFlash(f) {
  const t = f.life / f.maxLife; // 1 → 0
  const m = muzzlePosition();   // follows the cannon as it moves
  const size = SHOT.muzzleFlashSize * (0.6 + 0.4 * t);

  const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, size);
  g.addColorStop(0, `rgba(${SHOT.coreColor}, ${t})`);
  g.addColorStop(0.4, `rgba(${SHOT.glowColor}, ${0.7 * t})`);
  g.addColorStop(1, `rgba(${SHOT.glowColor}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(m.x, m.y, size, 0, Math.PI * 2);
  ctx.fill();

  // Three short forward streaks.
  ctx.strokeStyle = `rgba(${SHOT.coreColor}, ${t})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const off of [-f.spread, 0, f.spread]) {
    const a = f.angle + off;
    const len = (off === 0 ? 1.4 : 0.9) * size;
    ctx.moveTo(m.x, m.y);
    ctx.lineTo(m.x + Math.cos(a) * len, m.y + Math.sin(a) * len);
  }
  ctx.stroke();
}

function drawImpactFlash(f) {
  const t = f.life / f.maxLife;
  const r = SHOT.impactFlashSize * (1.4 - 0.6 * t); // expands as it fades
  const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
  g.addColorStop(0, `rgba(${SHOT.coreColor}, ${0.9 * t})`);
  g.addColorStop(1, `rgba(${SHOT.glowColor}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawSparks() {
  ctx.lineWidth = 1.5;
  for (const p of sparks) {
    const t = p.life / p.maxLife;
    ctx.strokeStyle = `rgba(${SHOT.glowColor}, ${t})`;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); // streak along velocity
    ctx.stroke();
  }
}

function drawShots() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter"; // additive blending = glowy overlaps
  ctx.lineCap = "round";
  for (const s of shots) drawBolt(s);
  drawSparks();
  for (const f of flashes) {
    if (f.kind === "muzzle") drawMuzzleFlash(f);
    else drawImpactFlash(f);
  }
  ctx.restore();
}
