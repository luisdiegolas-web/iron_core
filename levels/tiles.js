// The master tile list, shared by every level (docs/design-decisions.md, D17).
// Edited by hand. Rooms are CSV grids of these characters (levels/<level>/room-<id>.js),
// where a cell can add a rotation in degrees: "K", "K90", "K180", "K270".
//
// Each tile:
//   file     - image in Resources/Tiles/. Without one, the tile gets a built-in look
//              from its collider: breakable → crate, block_shots → wall.
//   size     - cells per side (2 = a 2x2 tile: it starts where it's written in the room,
//              its upper-left cell is its anchor).
//              Capital letters are 2x2 tiles, lowercase letters 1x1.
//   collider - optional, how the tile collides:
//     rect       - [x0, y0, x1, y1] in fractions 0–1 of the tile, as drawn unrotated
//                  (default [0, 0, 1, 1], the whole tile). Rotates with the tile.
//     attributes - any of:
//                    impassable  - blocks walking (player, ground enemies, pathfinding)
//                    block_shots - stops shots
//                    breakable   - shots destroy it (needs block_shots, hp, becomes)
//                    trigger     - does `action` on touch
//     action     - for triggers: "fall" (an open hole: touching it means falling;
//                  enemies keep out, shots fly over). "damage" is reserved, no effect yet.
//   hp       - breakable tiles: hit points (default 40)
//   becomes  - breakable tiles: the tile the cell turns into when destroyed (default
//              "."). It's drawn under the tile while it stands, so it shows on breaking.
//
// "." is the default tile: drawn for unknown characters.

const TILES = {
  // ---------- Defaults ----------
  ".": { file: "04_armored_floor_512.png", size: 2 },                       // default floor
  "#": { size: 1, collider: { attributes: ["impassable", "block_shots"] } }, // default wall

  // ---------- Crates (no art yet: drawn as crates) ----------
  "x": { size: 1, hp: 40, becomes: "h",
         collider: { attributes: ["impassable", "block_shots", "breakable"] } },
  "y": { size: 1, hp: 80, becomes: "K",                                      // tough crate over a shaft
         collider: { attributes: ["impassable", "block_shots", "breakable"] } },

  // ---------- Floors: capitals 2x2, lowercase 1x1, letters in file-number order ----------
  "A": { file: "01_coolant_walkway_512.png", size: 2 },
  "a": { file: "01_coolant_walkway_512.png", size: 1 },
  "B": { file: "02_maintenance_hatch_512.png", size: 2 },
  "b": { file: "02_maintenance_hatch_512.png", size: 1 },
  "C": { file: "03_glass_floor_512.png", size: 2 },
  "c": { file: "03_glass_floor_512.png", size: 1 },
  "D": { file: "04_armored_floor_512.png", size: 2 },
  "d": { file: "04_armored_floor_512.png", size: 1 },
  "E": { file: "05_metal_grating_512.png", size: 2 },
  "e": { file: "05_metal_grating_512.png", size: 1 },
  "F": { file: "06_simple_armored_floor_512.png", size: 2 },
  "f": { file: "06_simple_armored_floor_512.png", size: 1 },
  "G": { file: "07_simple_maintenance_hatch_512.png", size: 2 },
  "g": { file: "07_simple_maintenance_hatch_512.png", size: 1 },
  "H": { file: "08_simple_grating_512.png", size: 2 },
  "h": { file: "08_simple_grating_512.png", size: 1 },
  "I": { file: "09_simple_glass_floor_512.png", size: 2 },
  "i": { file: "09_simple_glass_floor_512.png", size: 1 },
  "J": { file: "10_simple_coolant_floor_512.png", size: 2 },
  "j": { file: "10_simple_coolant_floor_512.png", size: 1 },

  // ---------- Open shafts: fall on touch of the collider rect (the middle of the pit) ----------
  "K": { file: "01_rounded_shaft_512.png", size: 2,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "k": { file: "01_rounded_shaft_512.png", size: 1,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "L": { file: "02_reinforced_shaft_512.png", size: 2,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "l": { file: "02_reinforced_shaft_512.png", size: 1,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "M": { file: "03_thin_shaft_512.png", size: 2,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "m": { file: "03_thin_shaft_512.png", size: 1,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "N": { file: "04_vented_shaft_512.png", size: 2,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "n": { file: "04_vented_shaft_512.png", size: 1,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "P": { file: "05_angular_shaft_512.png", size: 2,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },
  "p": { file: "05_angular_shaft_512.png", size: 1,
         collider: { rect: [0.4, 0.4, 0.6, 0.6], attributes: ["trigger"], action: "fall" } },

  // ---------- Guardrail shafts: the rail blocks walking; shots fly over ----------
  "Q": { file: "guardrail_open_shaft_01_512.png", size: 2, collider: { attributes: ["impassable"] } },
  "q": { file: "guardrail_open_shaft_01_512.png", size: 1, collider: { attributes: ["impassable"] } },
  "R": { file: "guardrail_open_shaft_02_512.png", size: 2, collider: { attributes: ["impassable"] } },
  "r": { file: "guardrail_open_shaft_02_512.png", size: 1, collider: { attributes: ["impassable"] } },
  "S": { file: "guardrail_open_shaft_03_512.png", size: 2, collider: { attributes: ["impassable"] } },
  "s": { file: "guardrail_open_shaft_03_512.png", size: 1, collider: { attributes: ["impassable"] } },
  "T": { file: "guardrail_open_shaft_04_512.png", size: 2, collider: { attributes: ["impassable"] } },
  "t": { file: "guardrail_open_shaft_04_512.png", size: 1, collider: { attributes: ["impassable"] } },
  "U": { file: "guardrail_open_shaft_05_512.png", size: 2, collider: { attributes: ["impassable"] } },
  "u": { file: "guardrail_open_shaft_05_512.png", size: 1, collider: { attributes: ["impassable"] } },
};
