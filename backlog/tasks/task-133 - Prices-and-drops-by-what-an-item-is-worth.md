---
id: TASK-133
title: 'Prices and drops by what an item is worth'
status: Done
assignee: []
created_date: '2026-12-26T17:15:00Z'
updated_date: '2026-12-27T05:48:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 58133
workflow_history:
  - at: '2026-12-26T17:15:00Z'
    status: To Do
  - at: '2026-12-27T02:31:00Z'
    status: In Progress
  - at: '2026-12-27T02:47:00Z'
    status: Acceptance
  - at: '2026-12-27T05:48:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the user's playtest of 2026-12-26, rifts 1 to 3 as a Sentinel with spell power. Reports are in `logs/reports/`, by their time.


- Everything of one rarity costs the same (16-24-04). The user's design: affix tiers count, and then the roll within the tier.
- The user's design for drops (17-08-42): rares, chests and bosses have an amount of value to drop, by item level and difficulty, and items and mementos are chosen to fill it.
- A rare enemy dropped a single white item (16-53-53). An orange thread dropped in rift 1 (16-13-23).
- Good shop items are too expensive (16-27-48). The user earned about 800 scrap in rifts 2 and 3 and spent all of it. A rare weapon costs 160 at rift 1.
- No shop reliably sells hats: only the Pointed Hat, Spore Crown, Copper Antenna and level 6 hats exist (17-01-11).
- Both prices and drops need one function that says what an item is worth.
- Damage as a base stat on clothes may make all other clothes pointless (16-42-52).
- "You are on full health while above 95%" does nothing alone (16-31-31). It was read on 5 items.

Prices and the value that rares drop are one feature, for the user and the lead developer to design together (the user, 2026-12-26). Shops that have something for every slot or kind of weapon come before it, on their own.

Designed on 2026-12-27, being built on the branch `prices-and-drops`. The user: "make the item prices more varied without being random". Every affix multiplies what an item is worth, by its tier first and its roll second. Rares, side chests and bosses have an amount of worth to drop, which items and mementos fill.

Built on `prices-and-drops`, for the user to try. A rare of level 1 costs 67 to 210 in a shop, mostly about 113, where all cost 160. The boss still gives one item, and drops about a third less worth in rifts 1, 4 and 5. Left before it goes into `dev`: `npm run numbers` and `npm run collection:pace`. Open: lower markups in shops, 3 instead of 4 and 6 instead of 8.
The user (2026-12-27): "prices are good." It is in `dev`.
<!-- SECTION:DESCRIPTION:END -->
