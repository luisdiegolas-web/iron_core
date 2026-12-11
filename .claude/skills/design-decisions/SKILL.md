---
name: design-decisions
description: iron_core's design decision log in docs/design-decisions.md (platform target, game frame and HUD layout, room borders and doors, dev bars, room layers and background art, floor holes, room and level matrices, the master tile file with colliders, the room editor, art files, spawn points, hosting, domain, license, deferred mobile/touch plans). Use before changing gameplay, layout, the frame or HUD, controls, rooms or levels, art layers, platform support or hosting; when the user asks what was decided or why; and whenever the user makes or changes a design decision, to record it.
---

# Design decisions

The decision log is `docs/design-decisions.md` (repo root). It records what was chosen,
why, and what else was considered. Each entry has a status:

- **Decided**: in effect. Follow it.
- **Deferred**: parked on purpose, with notes for later.
- **Open**: not decided yet.

## Before working

1. Read `docs/design-decisions.md`.
2. If the request goes against a **Decided** entry, say which one (for example "D2: the
   frame isn't scaled") and ask before going ahead. Don't silently override it.
3. If the request touches an **Open** or **Deferred** entry, lay out the choices from the
   log and ask the user to pick; don't pick for them.

## When the user decides something

1. Update the log in the same change as the work:
   - A new decision gets the next number (`D12`, ...), a status line with today's date,
     the choice, **Why**, and **Alternatives considered** when there were any.
   - A changed decision is edited in place; move the old choice to a **Previously:** line
     with its date. Don't add a second entry that contradicts the first.
   - An Open entry that gets settled becomes **Decided**, with the date.
2. Record the choice and the reason, not implementation details the code already shows.
3. If the decision changes a code rule, keep `CLAUDE.md`'s "Design rules" consistent
   with the log.

## When the user asks about decisions

Answer from the log and cite the entry number. If something isn't in the log, say so
rather than guessing.
