---
id: TASK-49
title: Player skills speak in shared mechanics
status: Done
assignee: []
created_date: '2026-12-22T15:00:52Z'
updated_date: '2026-12-23T12:09:00Z'
field_updated_at:
  status: '2026-12-23T12:09:00.868Z'
  content: '2026-12-23T12:06:55.154Z'
labels:
  - enhancement
milestone: m-1
dependencies: []
priority: medium
ordinal: 19040
workflow_history:
  - at: '2026-12-22T15:00:52Z'
    status: To Do
  - at: '2026-12-22T18:44:51Z'
    from: To Do
    status: Acceptance
  - at: '2026-12-23T12:09:00Z'
    from: Acceptance
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From reading every player skill on 2026-12-22. The rule: what a text shows as a keyword is a general mechanic that anything can apply and react to, whoever applied it (docs/buildDesign.md). Pinned, Immobilized and Airborne become general with the interface notes. What is left:

- Judged is only a mark. The explosion is code inside Judgement, so nothing else could give Judged and have it work. The buff should do it.
- Moonstruck is a plain slow under a private name. A general Slowed would do, and The Moon applies it.
- Withered can be shared, but its damage and healing are fixed numbers that no gear changes. So is the healing of Sapflow.
- The Devil pulls enemies together, without a keyword. Pulled would be the counterpart of Knocked Back.
- Only Hind Kick (held enemies) and Pinning Spear (airborne ones) react to a condition. No skill of the Hexdealer reacts to anything on an enemy, so she sets up combinations but can't finish one.
- The texts of all skills in the style of Pinning Spear, once the user has seen that one in play.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First pass on branch skills (2026-12-22, from people): Condition, Slowed and Pulled are keywords, Judged explodes by itself and harder with each condition, The Devil shares conditions, Withered grows with Spell Power and Sapflow with maximum health, Stampede ends Airborne, jabs on held enemies give sap. All texts follow Pinning Spear. The user's own pass comes next. Merge people first.

In main since 2026-12-22, and still waits for the user's own pass. Stampede now crashes into walls: extra damage and Stunned for those she pushes (user's idea).
<!-- SECTION:NOTES:END -->
