---
name: room-creation
description: How iron_core's levels, rooms and tiles are built and stored (levels/tiles.js, the master tile list with images, sizes and colliders; levels/<level>/level.js with the map and deep layer; each room as one CSV grid, room-<id>.js, with optional per-cell rotation; the room editor editor.html; script tags in index.html and editor.html; CONFIG.startLevel). Use when creating, editing, renaming or removing a level, room or tile, using or changing the room editor, or when a room doesn't load, look or collide as expected.
---

# Room creation

The guide is `docs/room-creation.md` (repo root). It covers the file layout, the level and
room templates, room ids, the cell characters, the rules a room must follow, and how to
check a room.

## Steps

1. Read `docs/room-creation.md`.
2. Also use the `design-decisions` skill: rooms follow D3 (border walls, 2-cell doors),
   D12 (holes), D13 (rooms as CSV grids with rotation) and D17 (the master tile file
   and colliders). If the user asks for something that's only planned there (doors,
   trigger actions other than `fall`), say it isn't implemented yet and ask before
   building it.
3. Follow the guide's checklist for the change: the grid's size (12 rows × 24 cells),
   border walls, clear spawn points, 2×2 tiles written as whole blocks (they start at their
   upper-left cell), tiles defined in
   `levels/tiles.js` (capitals 2×2, lowercase 1×1; colliders for walls, crates, shafts
   and guardrails), the `<script>` tags in **both** `index.html` and `editor.html`
   (`levels/tiles.js`, then the level file, then its rooms), and `CONFIG.startLevel` in
   `config.js` if the new level should be played.
   For painting a room, point the user to the room editor (`editor.html`). Tiles are
   edited by hand in `levels/tiles.js`.
4. Check the result in the Browser pane: refresh the script cache including the level and
   room files, reload, look for the guide's console warnings (or the editor's Problems
   list), and take a screenshot of the room.

## Keep the guide current

If the change alters how levels, rooms or tiles work (a new tile setting, attribute or
trigger action, a new file or naming rule, spawn points moving into the room, room
transitions), update
`docs/room-creation.md` in the same change, and `CLAUDE.md` if load order or file
locations change.
