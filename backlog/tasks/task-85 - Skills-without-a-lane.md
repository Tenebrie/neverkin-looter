---
id: TASK-85
title: Skills without a lane
status: In Progress
assignee: []
created_date: '2026-12-23T18:06:50Z'
updated_date: '2026-12-23T18:06:50Z'
labels:
  - tech
milestone: m-1
dependencies:
  - TASK-68
priority: medium
type: chore
ordinal: 46040
workflow_history:
  - at: '2026-12-23T18:06:50Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the user in a review of `SkillDef`: skills scale value by value, so `lane` says nothing new. In all 22 skills that have one, it repeats what every one of their `scales` says.

A skill that scales with both would go wrong: its tooltip increases each value by what that value scales with, and its hits by the lane of the skill. Nothing in the game gives `attackIncreased` or `spellIncreased` yet, so nobody has seen it.

Remove `lane`, and those two stats with it. Weapon speed and reach then follow from `scales`. Balance stays the same.

Also give icons a type whose name says that they are path data drawn on a 24 by 24 grid, instead of a string and the same comment in several places.
Done on the branch `code-health`, which builds on `sounds` and merges after it. Movement is one field there too, and so are a cooldown and its charges, and a test checks every name that content uses. `npm run fights -- sounds` finds no difference in play.
<!-- SECTION:DESCRIPTION:END -->
