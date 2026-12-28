---
id: TASK-192
title: Rushing to level 10 and skipping rifts
status: Acceptance
assignee: []
created_date: '2026-12-28T16:11:00Z'
updated_date: '2026-12-28T17:34:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: feature
ordinal: 60192
workflow_history:
  - at: '2026-12-28T16:11:00Z'
    status: To Do
  - at: '2026-12-28T16:15:00Z'
    status: In Progress
  - at: '2026-12-28T17:34:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28:

- The first level comes very quickly, after 10 monsters or so, and level 10 takes 30 to 40 minutes for whoever rushes.
- From level 10 on, a level takes about 2 rifts instead of 3.
- One may open rifts up to 3 levels above the highest that one has closed, to skip some. The one offered is one's own level.
- As level 6 then comes within 10 to 15 minutes, the levels of the higher bases may have to come a little later than 6, 11, 16 and 21.

**Facts:** a rift had 60 to 130 monsters and took 4 to 7 minutes without the bag and the shop, in the recording of 2026-12-27. Every rift gives about 1,000 experience, whatever its level.

**Agreed:**

- 0.12 rifts for the first level, bending up to 2 at level 10 with the exponent 1.5 of `levelPace.ts`. Level 6 comes after 1.8 rifts, and level 10 after 6.9.
- Bases come at 8, 12, 16 and 21 instead of 6, 11, 16 and 21. The highest level of players stays 20 in the end, on purpose.
- Skills open at levels 2, 3, 4, 6 and 8.
- A rift gives more experience the further it is above one's own level, and less below it, by the same shares: 5, 10, 20, 40, 60, 80 and 100% for 1 to 7 levels (the user). It is capped there, so double at most and nothing at least.

It is built on the branch `leveling`, which goes into `weapon-skills`.
<!-- SECTION:DESCRIPTION:END -->
