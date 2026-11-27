# Sprite mapping

Which image in `Resources/` draws which game object. The code side of this table is `SPRITES` in `sprites.js`; keep the two in sync.

## Sprites (`Resources/Sprites/`)

| Object | Key in `SPRITES` | File | Drawn size | Art faces | Drawn by |
|---|---|---|---|---|---|
| Player turret (cockpit) | `playerTurret` | `Symmetrical Red Sci-Fi Turret Core.png` | 76×76 px | Up | `drawCockpit()` in `game.js` |

## Backgrounds (`Resources/Backgrounds/`)

None yet.

## Objects still drawn with shapes

| Object | Shape | Drawn by |
|---|---|---|
| Player base | Blue square, 44 px | `drawBase()` in `game.js` |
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
3. In the object's draw function, call `drawSprite(SPRITES.<key>)` after translating and rotating to the object, and keep the shape as a fallback with `spriteReady()`.
4. Add a row to the table above.

## Notes

- **Player turret:** the nose tip is 560 px above the center of the 1254 px image. At 76 px the tip lands 34 px from the center, which is `CONFIG.cockpitLength`, where shots come out. If you change the size, the muzzle and the art's tip will no longer line up.
- Sprites are visual only. Collision still uses the shapes (the base square, the enemy circle, the wall boxes).
