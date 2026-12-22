---
id: TASK-45
title: A debug command line in the game
status: To Do
assignee: []
created_date: '2026-12-22T12:22:21Z'
labels:
  - tech
  - tooling
dependencies: []
ordinal: 15040
workflow_history:
  - at: '2026-12-22T12:22:21Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-22). A line that opens on a key in game, for playtests, photos and tests.

Lead dev's sketch:
- Commands are plain text sent to the server, which runs them, so they work in co-op and for scripts. Only in development and in npm run play.
- Each command is defined in one place with its name, arguments and help, so adding one is one small file. Tab completes names of commands, monsters and items.
- First set: level, rift (open at a level), spawn (a unit, optionally magic or rare), give (an item with rarity and level), kill, heal, god, tp, help.
- An F8 report lists the commands used, so that a cheated world isn't mistaken for a bug.
- Photo scenes and game tests use the same commands instead of reaching into the world.
- Build after the units and levels branches are merged.
<!-- SECTION:DESCRIPTION:END -->
