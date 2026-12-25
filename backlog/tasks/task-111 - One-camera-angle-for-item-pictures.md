---
id: TASK-111
title: 'One camera angle for item pictures'
status: To Do
assignee: []
created_date: '2026-12-25T06:42:00Z'
updated_date: '2026-12-25T06:42:00Z'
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

Things for the back are the least clear. The gardener's baskets hang in front and behind, as if along the deer, and should hang on its left and right. Proposed: seen from the front, like the saddlebags, as an arch with one side hanging on the left and one on the right.
<!-- SECTION:DESCRIPTION:END -->
