---
id: TASK-110
title: 'Winding keys'
status: Acceptance
assignee: []
created_date: '2026-12-25T05:00:00Z'
updated_date: '2026-12-25T05:53:00Z'
labels:
  - loot
milestone: m-1
dependencies:
  - TASK-103
priority: high
type: feature
ordinal: 58110
workflow_history:
  - at: '2026-12-25T05:00:00Z'
    status: In Progress
  - at: '2026-12-25T05:53:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-25), and the first items to craft with. A right click uses one, a left click picks an item, and then one picks an affix, which turns into another of its family at the same tier, rolled again.

- The Winding Key goes to the next in the order of the item workshop, the Unwinding Key to the previous one.
- The Overwound Key goes to any other. The two next to it have disadvantage.
- What the item couldn't roll is skipped. An affix alone in its family can't be turned.

On the branch `winding-keys`, which is built on `briar-skills`. They drop from monsters and chests, and lie in stacks of 20.

The user loves it (2026-12-25), above all that a turned alignment allows combinations that never drop. The `breaker` found four faults, which are fixed. It waits for `briar-skills` to be merged, and then for `npm run verify`.

Left to do: the bartender sells them without end only for testing, so take `supplies` out of `tradeTable.ts` later. Stacks can't be split yet. Salvaging as another source belongs to TASK-10.
<!-- SECTION:DESCRIPTION:END -->
