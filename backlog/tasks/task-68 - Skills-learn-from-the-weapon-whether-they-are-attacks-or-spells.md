---
id: TASK-68
title: Skills learn from the weapon whether they are attacks or spells
status: In Progress
assignee: []
created_date: '2026-12-23T04:32:06Z'
updated_date: '2026-12-23T12:09:01Z'
field_updated_at:
  content: '2026-12-23T12:09:01.884Z'
labels:
  - tech
milestone: m-1
dependencies:
  - TASK-67
priority: high
type: chore
ordinal: 38040
workflow_history:
  - at: '2026-12-23T04:32:07Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
SkillDef.lane is fixed, and decides base damage, which increases count and whether weapon speed applies. Resolve it per user in one place. ItemDef needs an explicit weapon part instead of guessing from damage.

Two weapons don't take turns either: the turn goes by luck, which every skill advances, so alternating Spear Thrust and Sapflow always uses the same one. The user's idea: a weapon says how it behaves beside another, such as 'alternate', 'average' or 'sum'. Count weapon attacks for 'alternate'. Open: which one decides when the two weapons differ, and whether a skill may override it.

Part of the first slice in `docs/weaponsAndClasses.md`, on the branch `weapons`.
<!-- SECTION:DESCRIPTION:END -->
