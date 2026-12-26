---
id: TASK-124
title: The number workshop
status: Acceptance
assignee: []
created_date: '2026-12-26T03:58:00Z'
updated_date: '2026-12-26T03:58:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 60600
workflow_history:
  - at: '2026-12-26T03:58:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Where the numbers get crunched: graphs of what players deal, wear and survive at each level, next to the curve that the user agreed on. `numberworkshop` in the terminal, or `/numbers`. Built on the branch `number-workshop`, which includes `hexdealer-kit`.

`npm run numbers` plays rifts and fights through and writes the file that the page shows. Three kinds of player for each class that is ready: one who wants attack damage, one who wants spell power, and one who wants both.

`npm run numbers -- --gear` measures what each affix, base and type of damage is worth at level 10. The Dancer is left out until her skills are ready.

It only measures. No number of the game has changed for the curve yet.

The goals, how it is measured, what came out, and the open questions are in `docs/balance.md`. The pace of levels is in `docs/progression.md`.

Next, once the user has decided on the open questions: level 1 of all three classes on the curve, then loot, then the rest of the skills and the monsters.
<!-- SECTION:DESCRIPTION:END -->
