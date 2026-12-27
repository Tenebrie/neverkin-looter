---
id: TASK-90
title: Measure performance before MVP-3 is released
status: Done
assignee: []
created_date: '2026-12-23T21:40:00Z'
updated_date: '2026-12-27T20:38:00Z'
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
  - at: '2026-12-27T20:38:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user (2026-12-23): `npm run perf` runs at least once per milestone, close to its release, when all its features are in. Work that isn't critical for performance is merged without it, so this is where a slow sum of small things shows.

Measured on 2026-12-27 on the Mac, with everything planned for MVP-3 (the branch `shaken-cans`). The target is 10.4 ms for 95% of frames.

- **A rift:** 8.2 to 8.7 ms, so it is met.
- **150 monsters around the player who do nothing:** 10.9 to 11.1 ms, next to 10.4 to 10.7 in `main`. Skills add 1 to 2 ms, The Spread 5.
- Nearly all of it is three.js drawing each body, a quarter of that for shadows. Nothing stands out any more.

Measured again the same evening with everything that came from the branch `dancer`, while the user's game was open as well:

- **A rift:** 8.6 to 8.9 ms, so it is still met.
- **150 monsters who do nothing:** 10.7 to 11.4 ms. Most skills add 1 to 3 ms, Pirouette 5 and The Spread 6.
- One frame of 625 ms in the first rift of the Hexdealer. It didn't happen again in three more runs (11 to 25 ms at worst).
- Chassé and Fan Dance aren't measured by themselves, as `perf` only takes skills that are on the bar at first.

The user found that good enough for MVP-3 on 2026-12-27.
<!-- SECTION:DESCRIPTION:END -->
