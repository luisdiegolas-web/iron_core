# Sprite mapping

Which image in `Resources/` draws which game object. The code side of this table is `SPRITES` in `sprites.js`; keep the two in sync.

## Sprites (`Resources/Sprites/`)

| Object | Key in `SPRITES` | File | Drawn size | Art faces | Drawn by |
|---|---|---|---|---|---|
| Player turret (cockpit) | `playerTurret` | `Symmetrical Red Sci-Fi Turret Core.png` | 46.1×46.1 px | Up | `drawCockpit()` in `game.js` |
| Player base (chassis) | `playerBase` | `Crimson Vanguard Quadruped Chassis.png` | 58.25×58.25 px | Up | `drawBase()` in `game.js` |

## Backgrounds (`Resources/Backgrounds/`)

None yet.

## Objects still drawn with shapes

| Object | Shape | Drawn by |
|---|---|---|
| Enemy (Grunt) | Red circle, radius 22 | `drawEnemy()` in `enemy.js` |
| Solid wall | Gray box | `drawWalls()` in `walls.js` |
| Breakable wall | Brown crate with cracks | `drawWalls()` in `walls.js` |
| Shots and effects | Glow, trail, sparks, flashes | `drawShots()` in `shots.js` |

## Adding a sprite

1. Put the PNG (transparent background) in `Resources/Sprites/`.
2. Add an entry to `SPRITES` in `sprites.js`:
   - `file`: the file name.
   - `size`: drawn width and height in px, for the whole image including its transparent margin.
   - `rotation`: extra radians so the art lines up with the object. Game angle 0 points right, so art drawn facing up needs `Math.PI / 2`.
3. In the object's draw function, call `drawSprite(SPRITES.<key>)` (optionally with a `{ color, alpha }` tint, e.g. for a hit flash) after translating and rotating to the object, and keep the shape as a fallback with `spriteReady()`.
4. Add a row to the table above.

## Notes

- **Player base:** the visible art, legs included, is 1048×1184 px inside the 1254 px image. At 58.25 px (55 × 1254 / 1184) its taller side matches the 55 px collision square (`CONFIG.baseSize`), so the whole chassis fits inside the collider. If you change `baseSize`, set the sprite size to `baseSize × 1254 / 1184`. While the player is hit (`player.hitTimer`), the sprite gets a red tint (`drawSprite(s, { color, alpha })`).
- **Player turret:** kept at the same ratio to the base (about 0.79 of its size). The nose tip is 560 px above the center of the 1254 px image, so at 46.1 px it lands 20.6 px from the center. That's `CONFIG.cockpitLength`, where shots come out. If you change the turret size, change `cockpitLength` to match (560 / 1254 × size). The muzzle flash (`SHOT.muzzleFlashSize`, 9.75) and recoil (`SHOT.recoil`, 2.4) are scaled with the turret too.
- Sprites are visual only. Collision still uses the shapes (the base square, the enemy circle, the wall boxes).
