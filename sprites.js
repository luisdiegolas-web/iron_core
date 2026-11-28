// Sprite registry: which image draws which object.
// Keep Resources/SPRITES.md in sync when adding or changing an entry.
//
// Each entry:
//   file     - file name inside SPRITE_DIR
//   size     - drawn width and height in px of one frame (transparent margin included)
//   rotation - extra radians so the art lines up with the object's angle
//              (game angle 0 points right; art drawn facing up needs +PI/2)
// Sprite sheets (animations) also have:
//   cols, rows - grid of equal-size frames in the image
//   frames     - play order as [col, row] pairs; frames[0] is the rest pose
//   fps        - playback rate

const SPRITE_DIR = "Resources/Sprites/";

const SPRITES = {
  // The nose tip sits 560px above the image center (in a 1254px image), so
  // at 46.1 it lands 20.6px out: CONFIG.cockpitLength, where shots come out.
  playerTurret: {
    file: "Symmetrical Red Sci-Fi Turret Core.png",
    size: 46.1,
    rotation: Math.PI / 2,
  },
  // Walk cycle: 4 x 2 sheet of 512px frames, top row then bottom row, left
  // to right. 0,0 is idle. The idle frame's visible art is 403px tall, so a
  // size of 69.9 fits it to the 55px collision square (CONFIG.baseSize):
  // 55 * 512 / 403. Mid-stride legs reach a few px past it.
  playerBase: {
    file: "base_move_sheet_v02.png",
    size: 69.9,
    rotation: Math.PI / 2,
    cols: 4,
    rows: 2,
    frames: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1]],
    fps: 12,
  },
};

for (const s of Object.values(SPRITES)) {
  s.img = new Image();
  s.img.src = SPRITE_DIR + encodeURIComponent(s.file);
}

function spriteReady(s) {
  return s.img.complete && s.img.naturalWidth > 0;
}

// Which frame of a sheet to show after `time` seconds of playing, looping.
// time 0 gives frames[0], the rest pose.
function spriteFrameAt(s, time) {
  return Math.floor(time * s.fps) % s.frames.length;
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
// Optional frame: index into s.frames, for sprite sheets (default 0).
function drawSprite(s, tint, frame = 0) {
  // Source rectangle: the whole image, or one cell of a sheet.
  let sx = 0, sy = 0, sw = s.img.naturalWidth, sh = s.img.naturalHeight;
  if (s.frames) {
    sw /= s.cols;
    sh /= s.rows;
    const [col, row] = s.frames[frame];
    sx = col * sw;
    sy = row * sh;
  }

  const h = s.size / 2;
  ctx.save();
  ctx.rotate(s.rotation);
  ctx.drawImage(s.img, sx, sy, sw, sh, -h, -h, s.size, s.size);
  if (tint) {
    ctx.globalAlpha = tint.alpha;
    ctx.drawImage(spriteTint(s, tint.color), sx, sy, sw, sh, -h, -h, s.size, s.size);
  }
  ctx.restore();
}
