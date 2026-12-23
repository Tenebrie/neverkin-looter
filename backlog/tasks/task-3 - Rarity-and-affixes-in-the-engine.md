---
id: TASK-3
title: Rarity and affixes in the engine
status: Done
assignee: []
created_date: '2026-12-21T21:51:05Z'
updated_date: '2026-12-23T12:06:44Z'
field_updated_at:
  status: '2026-12-22T02:18:40.191Z'
  content: '2026-12-23T12:06:44.257Z'
labels:
  - mvp-2
  - loot
milestone: m-0
dependencies: []
priority: high
type: feature
ordinal: 3
workflow_history:
  - at: '2026-12-21T21:51:05Z'
    status: To Do
  - at: '2026-12-21T22:47:56Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T00:08:13Z'
    from: In Progress
    status: Done
  - at: '2026-12-22T00:09:23Z'
    from: Done
    status: Acceptance
  - at: '2026-12-22T02:18:40Z'
    from: Acceptance
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
itemDesign.md and the affix proposal in affixes.md. Needs a 'more' multiplier, conditional stats, counters saved on items (patina), magic/rare/legendary tiers. Start with the first set listed at the end of affixes.md.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Settled with the user: rarity computed from affix count; stats stay stateless (recomputed from current inputs; conditional affixes are pure functions of actor state, part of the cache key, no hidden buffs). Patina waits for discussion. Built on branch affixes, from shock.

Pinned (2026-12-22): the user gave freedom over affixes and will judge them in play, without comment before. Open: prefixes are plain stats, while buildDesign.md says affixes should be situational or mechanical. Decide before or with drops (task 4).
<!-- SECTION:NOTES:END -->
