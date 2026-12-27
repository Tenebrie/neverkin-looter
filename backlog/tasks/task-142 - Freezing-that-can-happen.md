---
id: TASK-142
title: 'Freezing that can happen'
status: Done
assignee: []
created_date: '2026-12-26T20:05:00Z'
updated_date: '2026-12-27T02:43:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 58142
workflow_history:
  - at: '2026-12-26T20:05:00Z'
    status: To Do
  - at: '2026-12-26T19:50:00Z'
    status: Acceptance
  - at: '2026-12-27T02:43:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user never saw anything freeze, and finds this important (2026-12-26). To be designed with them.

The cause: a chill fills by 2.5 times the share of maximum health that cold damage takes, so a freeze takes 40% of an enemy's health in cold. Someone whose damage is less than 40% cold can't freeze anything alone before it dies, however tough it is, unless they have more buildup.

Dazing goes by the same rule at 1 times, so it takes 100% of an enemy's health in kinetic damage. That was on purpose: it takes a build, or help. Heat, Cuts, Toxin and Static go by how hard a hit is for whoever deals it, not by the enemy's health.

Proposed by the lead developer: cold fills by how hard a hit is as well, or by the share of health where that is more, so that weak enemies freeze as they do now. Composure already keeps bosses from being frozen again and again.

Built on `dev`, as the user said (2026-12-26): cold fills by the share of health that a hit takes, 4 times rather than 2.5, or by how hard the hit is, whichever is more. Measured with one Sentinel at level 1: with half of the damage cold, a grunt freezes at half of its health rather than at 10%, and the boss once or twice a minute rather than never. A Brute, as it is heavy, still needs nearly all damage to be cold. Dazed is unchanged.
<!-- SECTION:DESCRIPTION:END -->
