// Sprite registry: which image draws which object.
// Keep Resources/SPRITES.md in sync when adding or changing an entry.
//
// Each entry:
//   file     - file name inside SPRITE_DIR
//   size     - drawn width and height in px (the whole image, transparent margin included)
//   rotation - extra radians so the art lines up with the object's angle
//              (game angle 0 points right; art drawn facing up needs +PI/2)

const SPRITE_DIR = "Resources/Sprites/";

const SPRITES = {
  // Keeps the same size ratio to playerBase (0.79). The nose tip sits 560px
  // above the image center (in a 1254px image), so at 46.1 it lands 20.6px
  // out: CONFIG.cockpitLength, where shots come out.
  playerTurret: {
    file: "Symmetrical Red Sci-Fi Turret Core.png",
    size: 46.1,
    rotation: Math.PI / 2,
  },
  // The visible art (legs included) is 1048 x 1184px in a 1254px image.
  // A size of 58.25 fits its 1184px side to the 55px collision square
  // (CONFIG.baseSize): 55 * 1254 / 1184.
  playerBase: {
    file: "Crimson Vanguard Quadruped Chassis.png",
    size: 58.25,
    rotation: Math.PI / 2,
  },
};

for (const s of Object.values(SPRITES)) {
  s.img = new Image();
  s.img.src = SPRITE_DIR + encodeURIComponent(s.file);
}

function spriteReady(s) {
  return s.img.complete && s.img.naturalWidth > 0;
}

// A copy of the sprite filled with one color (same shape), made once per
// color and cached. Used to flash a sprite, e.g. red when hit.
function spriteTint(s, color) {
  s.tints = s.tints || {};
  if (!s.tints[color]) {
    const c = document.createElement("canvas");
    c.width = s.img.naturalWidth;
    c.height = s.img.naturalHeight;
    const g = c.getContext("2d");
    g.drawImage(s.img, 0, 0);
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    s.tints[color] = c;
  }
  return s.tints[color];
}

// Draws the sprite centered on the current origin. The caller has already
// translated and rotated the context to the object's position and angle.
// Optional tint: { color, alpha } is drawn over the sprite.
function drawSprite(s, tint) {
  const h = s.size / 2;
  ctx.save();
  ctx.rotate(s.rotation);
  ctx.drawImage(s.img, -h, -h, s.size, s.size);
  if (tint) {
    ctx.globalAlpha = tint.alpha;
    ctx.drawImage(spriteTint(s, tint.color), -h, -h, s.size, s.size);
  }
  ctx.restore();
}
