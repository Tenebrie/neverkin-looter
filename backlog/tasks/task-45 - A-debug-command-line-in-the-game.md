---
id: TASK-45
title: A debug command line in the game
status: Done
assignee: []
created_date: '2026-12-22T12:22:21Z'
updated_date: '2026-12-23T12:06:48Z'
field_updated_at:
  status: '2026-12-22T13:26:51.386Z'
  content: '2026-12-23T12:06:48.479Z'
labels:
  - tech
  - tooling
milestone: m-0
dependencies: []
ordinal: 15040
workflow_history:
  - at: '2026-12-22T12:22:21Z'
    status: To Do
  - at: '2026-12-22T12:40:38Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T13:04:41Z'
    from: In Progress
    status: Acceptance
  - at: '2026-12-22T13:26:51Z'
    from: Acceptance
    status: Done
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

The user's additions (2026-12-22):
- Opens on the key left of 1 (tilde, backtick), bound by position.
- A window with output, like a terminal. Up and down go through the history, which survives a reload.
- Autocomplete as a dropdown of matching commands and arguments, like skill names in Claude Code.
- POSIX in concept: words, quotes, --flags, no more.
- Names and ids come from the real content, never from a list of their own.
- Also: spawn units, reset the world, teleport to coordinates, change the light.
- Tuning by the user: a command changes a value live, such as the light, and prints what differs from the code, ready to paste to the lead dev. F8 reports include those values.
- Wild idea: switch the branch that npm run play serves, from inside the game.
<!-- SECTION:DESCRIPTION:END -->
