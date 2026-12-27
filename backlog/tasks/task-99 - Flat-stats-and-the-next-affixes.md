---
id: TASK-99
title: 'Flat stats and the next affixes'
status: Done
assignee: []
created_date: '2026-12-24T04:57:00Z'
updated_date: '2026-12-27T02:43:00Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 54500
workflow_history:
  - at: '2026-12-24T04:57:00Z'
    status: Ideas
  - at: '2026-12-24T05:49:00Z'
    status: Acceptance
  - at: '2026-12-27T02:43:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's draft of affixes from the item workshop (2026-12-24), in `logs/workshop/2026-12-24_04-47-06-initial-commit`. It is built in `main`, to be tried in the game and changed by how it feels. None of its numbers are balanced.

It has precision, haste, ferocity and Healing Power in points, Swashbuckling with Daring and its family, the Altered family, tags such as `supporting`, and the unique rapier Overlock, which took over the effect of Rapid Slashes. `npm run verify` has to pass before it is merged, and saves from it can't go back to an older version.

What the user said about it:

- **Flat values instead of percentages** for stats such as precision, haste and ferocity, so that they can scale into the endgame without becoming silly. Agreed for precision: a point is 1% at level 1, and what it takes grows along `getPowerFactor`, so 36 points at level 11 do what 18 do at level 1. Haste and ferocity do the same on the branch, as a try. The user finds 18 precision, the most that Poised rolls, a lot.
- **Not everything on everything.** Affixes have few slots on purpose, so that itemization is intricate and nobody stacks one modifier on every item. An affix with few places is not a mistake to fix by adding more.
- **Of Last Orders** is for gloves only.
- **Supporting** can also roll on helmets and chest pieces.

- **Rapid Slashes** is no affix but the effect of a unique, weaker than it was. The camera shake that comes with high speed stays as it is.

Open: whether wards should keep back, waist and legs, where nothing can give them the tag `supporting`, and whether the alignment affixes, such as Searing, ask for the tag of their type. On weapons, Smouldering and the rest of its family do so already.
<!-- SECTION:DESCRIPTION:END -->
