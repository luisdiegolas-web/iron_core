---
name: room-creation
description: How iron_core's levels and rooms are built and stored (levels/<level>/level.js with the level map, one room-<id>.js per 24x12 room matrix, cell characters, script tags in index.html, CONFIG.startLevel). Use when creating, editing, renaming or removing a level or room, adding cell characters, or when a room doesn't load or build the walls expected.
---

# Room creation

The guide is `docs/room-creation.md` (repo root). It covers the file layout, the level and
room templates, room ids, the cell characters, the rules a room must follow, and how to
check a room.

## Steps

1. Read `docs/room-creation.md`.
2. Also use the `design-decisions` skill: rooms follow D3 (border walls, 2-cell doors),
   D12 (holes) and D13 (rooms and levels as matrices). If the user asks for something
   that's only planned there (holes, doors), say it isn't implemented yet and ask before
   building it.
3. Follow the guide's checklist for the change: the room's size (12×24), its border
   walls, clear spawn points, the `<script>` tags in `index.html` (level file before its
   room files), and `CONFIG.startLevel` if the new level should be played.
4. Check the result in the Browser pane: refresh the script cache including the level and
   room files, reload, look for the guide's console warnings, and take a screenshot of the
   room.

## Keep the guide current

If the change alters how levels or rooms work (a new cell character, a new file or
naming rule, spawn points moving into the room, room transitions), update
`docs/room-creation.md` in the same change, and `CLAUDE.md` if load order or file
locations change.
