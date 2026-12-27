---
id: TASK-169
title: 'Looks of skills in one place'
status: To Do
assignee: []
created_date: '2026-12-27T19:33:00Z'
updated_date: '2026-12-27T19:33:00Z'
labels: []
milestone: m-2
dependencies: []
priority: medium
type: chore
ordinal: 58169
workflow_history:
  - at: '2026-12-27T19:33:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user asked (2026-12-27) whether skill code gets into the engine. Its rules don't: `src/sim` names no skill of a player, and a skill is one file and
its line in the class and the lists. Its looks do spread: Pirouette is named in 13 source files, and Aerial Slam in 9.

A new effect or move is added to `renderer.ts` (how long it lasts), `effects.ts`, `soundTriggers.ts`, `toppling.ts` and `moveTimes.ts`. Each effect could say all
of that where it is defined, so that a new one is one file and one line in a list.
<!-- SECTION:DESCRIPTION:END -->
