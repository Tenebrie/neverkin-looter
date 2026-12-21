---
id: TASK-3
title: Rarity and affixes in the engine
status: In Progress
assignee: []
created_date: '2026-12-21T21:51:05Z'
updated_date: '2026-12-21T22:47:56Z'
field_updated_at:
  status: '2026-12-21T22:47:56.175Z'
  content: '2026-12-21T22:47:56.175Z'
labels:
  - mvp-2
  - loot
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
itemDesign.md and the affix proposal in affixes.md. Needs a 'more' multiplier, conditional stats, counters saved on items (patina), magic/rare/legendary tiers. Start with the first set listed at the end of affixes.md.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Settled with the user: rarity computed from affix count; stats stay stateless (recomputed from current inputs; conditional affixes are pure functions of actor state, part of the cache key, no hidden buffs). Patina waits for discussion. Built on branch affixes, from shock.
<!-- SECTION:NOTES:END -->
