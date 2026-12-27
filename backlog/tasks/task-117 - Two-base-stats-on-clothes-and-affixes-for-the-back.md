---
id: TASK-117
title: 'Two base stats on clothes, and affixes for the back'
status: Done
assignee: []
created_date: '2026-12-25T21:13:00Z'
updated_date: '2026-12-27T02:43:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 58117
workflow_history:
  - at: '2026-12-25T21:13:00Z'
    status: Acceptance
  - at: '2026-12-27T02:43:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Asked for by the user on 2026-12-25. In `dev` since 2026-12-26.

- Clothes have one or two base stats, side by side in the tooltip, the first larger. The first is armor or
  barrier, or move speed on feet and hooves.
- Plain stats are prefixes, in the families Might, Critical, Pace, Vigor, Guard and Resource, see
  `docs/affixes.md`. Affixes of a resource only roll for their class.
- Might can be the strength of a status instead, on a weapon that deals its type, such as Burn Intensity.
- Boots and hooves give 5% move speed. Quick adds 10%, or 5% with haste or tempo while moving. Dodge Recovery and
  Stealth are prefixes of their own.
- Tempo is in points, as haste is.
- Three suffixes on a beast's back hold while the bag is at least half-full. "Keep excess Status Buildup" is a
  suffix, and Lifeline needs a supporting item.
- The main windows blur what is behind them, and names on the ground show there.
- Loot flies out of a monster once it is seen to die, as far as out of a chest, and has its name once it lands. What
  there is no room for hops up and falls back to where it lay, and the game says so. Tossed items fly towards the
  pointer.
- Vampirism is a stat, and a prefix instead of a suffix. Opening Strike is a keyword.
- Only uniques, weapons from level 6, curios and a few odd pieces have a line of flavour.
- Picking up an item has a sound, borrowed until the user has chosen recordings.
- The character sheet shows Move Speed as it is at that moment.
- The item workshop marks the affixes that rolled on the item it shows.
- The Snow Globe keeps a prefix a prefix, and a suffix a suffix.

All numbers are first guesses. The user goes over the conditional suffixes next.
<!-- SECTION:DESCRIPTION:END -->
