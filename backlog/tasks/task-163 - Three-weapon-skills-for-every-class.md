---
id: TASK-163
title: 'Three weapon skills for every class'
status: Acceptance
assignee: []
created_date: '2026-12-27T16:00:00Z'
updated_date: '2026-12-28T18:02:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: feature
ordinal: 58163
workflow_history:
  - at: '2026-12-27T16:00:00Z'
    status: To Do
  - at: '2026-12-28T15:05:00Z'
    status: In Progress
  - at: '2026-12-28T18:02:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's guideline (2026-12-27), see `docs/weaponsAndClasses.md`: every class has a builder, a spender and one more skill, probably offense, that
use the weapon itself, with a melee and a ranged variation. "The hexdealer gun can still shoot cards though."

What there is, counted on 2026-12-27:

- **Warden** (once Sentinel): Aerial Slam (builder) and Guardian's Fury (spender). An offense skill is missing.
- **Hexdealer:** none. Fabulous Draw only moves with the weapon. All three are missing.
- **Dancer:** none. Ribbon Lash only moves with the weapon, and so do Chassé and Fan Dance on the branch `dancer`. All three are missing.

First ideas of the lead developer, not agreed: each hit of the Hexdealer's weapon draws a card, and her spender loads a card into it for the
next shot or swing. The Dancer's ribbon is tied to the weapon: a bullet carries it to whoever it hits, and a swing wraps it around
those who are close.

**The design is in `docs/weaponSkills.md`** since 2026-12-28: a weapon says what its light and heavy attack are, and a skill is a combo of those (the user). The ideas for each class there wait for
the user.

Fabulous Draw is built that way on the branch `weapon-skills`. Two weapons (TASK-86) come next, once the user has tried it.

It may also help with TASK-161, as a weapon that changes how one plays needn't win by damage.
<!-- SECTION:DESCRIPTION:END -->
