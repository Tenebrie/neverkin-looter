---
id: TASK-44
title: Move power from the classes into item bases
status: Done
assignee: []
created_date: '2026-12-22T12:18:46Z'
updated_date: '2026-12-27T20:21:00Z'
field_updated_at:
  content: '2026-12-23T12:06:54.669Z'
labels:
  - loot
  - progression
milestone: m-1
dependencies: []
ordinal: 14040
workflow_history:
  - at: '2026-12-22T12:18:46Z'
    status: To Do
  - at: '2026-12-27T05:55:00Z'
    status: Acceptance
  - at: '2026-12-27T20:21:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Needed before levels go much past 3, see 'The curve' in docs/progression.md. Players don't scale and gear does, but today the class holds most of the power: Briar has 8 attack damage and 140 health of her own, and a whole outfit adds about 3 attack damage. Weapons should carry most of the damage, and chests, legs and the like much of the health, with a starting weapon for each class.

Built with the numbers of `docs/balance.md` and in `dev`: half of a player's first power is the class's and half the weapon's, and items carry all growth from there.
<!-- SECTION:DESCRIPTION:END -->
