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
  // Nose tip sits 560px above the image center (in a 1254px image), so a
  // size of 76 puts it at 34px: CONFIG.cockpitLength, where shots come out.
  playerTurret: {
    file: "Symmetrical Red Sci-Fi Turret Core.png",
    size: 76,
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

// Draws the sprite centered on the current origin. The caller has already
// translated and rotated the context to the object's position and angle.
function drawSprite(s) {
  ctx.save();
  ctx.rotate(s.rotation);
  ctx.drawImage(s.img, -s.size / 2, -s.size / 2, s.size, s.size);
  ctx.restore();
}
