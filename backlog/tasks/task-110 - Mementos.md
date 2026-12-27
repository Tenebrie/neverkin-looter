---
id: TASK-110
title: 'Mementos'
status: Done
assignee: []
created_date: '2026-12-25T05:00:00Z'
updated_date: '2026-12-27T02:43:00Z'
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
  - at: '2026-12-27T02:43:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-25): small things that the Bloom remembers and gives strange properties, which are used up on items. A right click uses one, and a left click picks the item.

- White, Blue, Yellow and Orange Thread add a random affix to an item of their colour.
- The Winding Key turns an affix into the next of its family, the Mirrored Winding Key into the previous one, and the Chaotic Winding Key into any other, where the two next to it have disadvantage.
- The Snow Globe replaces an affix with any other that fits. Meant to be rare.
- The Spirit Level, by the lead developer, makes all other affixes as good a roll as the chosen one.

On the branch `winding-keys`, which is built on `briar-skills`. They drop from monsters and chests, and lie in stacks of 20. The design is in `docs/itemDesign.md`, Crafting.

The user loves the keys, above all that a turned alignment allows combinations that never drop. The `breaker` went over all of them. The branch waits for `briar-skills` to be merged, and then for `npm run verify`.

Left to do: once affixes have tiers that the player sees, the Spirit Level could match those instead of rolls, as the user pictures it. the bartender sells them without end only for testing, so take `supplies` out of `tradeTable.ts` later. Stacks can't be split yet. Salvaging as the main source belongs to TASK-10.
<!-- SECTION:DESCRIPTION:END -->
