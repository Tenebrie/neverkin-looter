---
id: TASK-111
title: 'One camera angle for item pictures'
status: Acceptance
assignee: []
created_date: '2026-12-25T06:42:00Z'
updated_date: '2026-12-25T08:49:00Z'
labels:
  - design
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 58111
workflow_history:
  - at: '2026-12-25T06:42:00Z'
    status: To Do
  - at: '2026-12-25T07:24:00Z'
    status: In Progress
  - at: '2026-12-25T08:49:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the user (2026-12-25): pictures of items should all be drawn from the same camera angle. Those of armor differ even within a slot. Agree on the angle with the user before the next pictures are drawn.

The cause is that each `image.alt` describes the angle in its own words, or not at all. Gloves differ most: some are a pair and some are one, upright, lying or tilted. The angle should come from one place for each slot, and `image.alt` should only say what the thing is.
Agreed with the user (2026-12-25):

- Chest, legs, head and waist: straight from the front, upright, as if worn by someone invisible.
- Gloves: always a pair, side by side, fingers down. Shoes: always a pair, turned slightly, toes to the right. Hooves: turned slightly.
- Weapons stay as they are. Mementos: straight from the front, upright.
- The gala skirt keeps its picture, which the user loves. Any design that a new angle would spoil keeps its old picture too.
- Old pictures stay until the user has chosen between old and new, side by side.

Things for the back stand on their own in a three-quarter view from the side, the front end pointing right, as an arch that is empty underneath. The user approved this with the gardener's baskets.

Drawn on the branch `item-pictures`, on top of `winding-keys`. The angle of each slot is in `scripts/itemImageViews.ts`. No old picture is replaced yet: the user chooses on the page that `npm run images:choose` makes, in `logs/images/choice/`. The old picture of the courier's runners shows something like a real brand's logo, so it should go before the repository is published.
<!-- SECTION:DESCRIPTION:END -->
