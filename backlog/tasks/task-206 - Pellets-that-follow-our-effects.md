---
id: TASK-206
title: 'Pellets that follow our effects'
status: Acceptance
assignee: []
created_date: '2026-12-28T22:40:00Z'
updated_date: '2026-12-28T23:43:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: bug
ordinal: 60206
workflow_history:
  - at: '2026-12-28T22:40:00Z'
    status: In Progress
  - at: '2026-12-28T23:43:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28, on the shotgun: "we literally have a whole design language for effects, and this is completely wrong clipart effect that follows nothing, trails nothing, it shoots 6
projectiles that are each a single png of 5 pellets or something."

- **Each pellet is a small shot of its element,** with the body and the trail that the element's shots have, only smaller. Trails stay where they flew and age there. What is drawn is what flies in
  the rules: six pellets are six.
- **The blast at the muzzle** is of the element as well: a short, wide push of air ahead, as in the swings, and smoke that hangs there and goes slowly. Both barrels make it a lot larger.
- **Where they hit,** several small impacts are spread over the body rather than one in its middle.
- Pellets go out at the end of their range, as shots do.

The rattle in its sound is gone since the same evening ("awful, completely mismatched").

Built on 2026-12-28. To try: every element with one and with both barrels, and whether the double blast shakes the camera too much in Guardian's Fury (`shake` in `BLASTS.heavy`, `muzzleEffect.ts`).
<!-- SECTION:DESCRIPTION:END -->
