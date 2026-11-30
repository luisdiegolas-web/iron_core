---
name: room-creation
description: How iron_core's levels and rooms are built and stored (levels/<level>/level.js with the level map, cells (logic characters) and tiles (art characters); each room as two 24x12 grids, room-<id>.js for logic and room-<id>-tiles.js for art; the room editor editor.html; script tags in index.html and editor.html; CONFIG.startLevel). Use when creating, editing, renaming or removing a level or room, adding cell types or tiles, using or changing the room editor, or when a room doesn't load or look as expected.
---

# Room creation

The guide is `docs/room-creation.md` (repo root). It covers the file layout, the level and
room templates, room ids, the cell characters, the rules a room must follow, and how to
check a room.

## Steps

1. Read `docs/room-creation.md`.
2. Also use the `design-decisions` skill: rooms follow D3 (border walls, 2-cell doors),
   D12 (holes) and D13 (rooms and levels as matrices). If the user asks for something
   that's only planned there (doors), say it isn't implemented yet and ask before
   building it.
3. Follow the guide's checklist for the change: both layers' size (12×24), border walls,
   clear spawn points, holes matching shaft art, the `<script>` tags in **both**
   `index.html` and `editor.html` (level file before its room files), and
   `CONFIG.startLevel` in `config.js` if the new level should be played.
   For painting a room, point the user to the room editor (`editor.html`).
4. Check the result in the Browser pane: refresh the script cache including the level and
   room files, reload, look for the guide's console warnings (or the editor's Problems
   list), and take a screenshot of the room.

## Keep the guide current

If the change alters how levels or rooms work (a new cell character, a new file or
naming rule, spawn points moving into the room, room transitions), update
`docs/room-creation.md` in the same change, and `CLAUDE.md` if load order or file
locations change.
