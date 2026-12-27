---
id: TASK-168
title: 'Equal kits for every class'
status: To Do
assignee: []
created_date: '2026-12-27T18:58:00Z'
updated_date: '2026-12-27T18:58:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 58168
workflow_history:
  - at: '2026-12-27T18:58:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user (2026-12-27): every class has the same number of skills in each category, opening at the same levels. Guardian's Fury and Pinning Spear stay,
Stampede can be a movement skill, and Natural Nuisance stays in the code but is hidden from the game.

Besides the body's dodge, there are now:

| | Sentinel | Hexdealer | Dancer |
|---|---|---|---|
| Basic | 2 | 2 | 2 |
| Secondary | 4 | 2 | 2 |
| Offense | 1 | 3 | 2 |
| Support | 2 | 1 | 2 |
| Movement | 0 | 1 | 1 |
| Utility | 1 | 2 | 1 |

The lead developer's proposal, not agreed: 2, 2, 2, 2, 1 and 1, which is the Dancer's kit.

- **Sentinel:** Stampede to movement, Natural Nuisance hidden, and one new offense skill, which could be the missing weapon skill of TASK-163.
- **Hexdealer:** The World to support, and one of the two utility skills hidden.
- **Levels:** 1 both basics, a secondary, a utility and one of offense or support; 2 the other of those and the movement skill; 3 the second offense or
  support skill, for R; 4 the second secondary; 5 the last one. Only the Sentinel's change.

Saved characters may have a moved or hidden skill in a slot. Run `npm run numbers` afterwards.

Also open: the Sentinel's new name (Warden?), and the skills' colours by class rather than by category.
<!-- SECTION:DESCRIPTION:END -->
