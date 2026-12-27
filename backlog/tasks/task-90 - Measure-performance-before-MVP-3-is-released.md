---
id: TASK-90
title: Measure performance before MVP-3 is released
status: Acceptance
assignee: []
created_date: '2026-12-23T21:40:00Z'
updated_date: '2026-12-27T20:02:00Z'
labels: []
dependencies: []
priority: medium
milestone: m-1
type: chore
ordinal: 52900
workflow_history:
  - at: '2026-12-23T21:40:00Z'
    status: To Do
  - at: '2026-12-27T06:07:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user (2026-12-23): `npm run perf` runs at least once per milestone, close to its release, when all its features are in. Work that isn't critical for performance is merged without it, so this is where a slow sum of small things shows.

Measured on 2026-12-27 on the Mac, with everything planned for MVP-3 (the branch `shaken-cans`). The target is 10.4 ms for 95% of frames.

- **A rift:** 8.2 to 8.7 ms, so it is met.
- **150 monsters around the player who do nothing:** 10.9 to 11.1 ms, next to 10.4 to 10.7 in `main`. Skills add 1 to 2 ms, The Spread 5.
- Nearly all of it is three.js drawing each body, a quarter of that for shadows. Nothing stands out any more.

To measure once more, while nobody plays: what came since from the branch `dancer`, such as her overskirt, the masks on bodies,
the deaths, Chassé, Fan Dance, Costume Change and the Hexdealer's floating cards.

The user decides whether that is enough, as such a crowd is an extreme moment.
<!-- SECTION:DESCRIPTION:END -->
