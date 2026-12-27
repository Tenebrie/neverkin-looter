---
id: TASK-135
title: 'Attacks of the Sentinel that feel right'
status: Done
assignee: []
created_date: '2026-12-26T17:15:00Z'
updated_date: '2026-12-27T20:21:00Z'
labels: []
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 58135
workflow_history:
  - at: '2026-12-26T17:15:00Z'
    status: To Do
  - at: '2026-12-26T17:48:00Z'
    status: In Progress
  - at: '2026-12-27T05:55:00Z'
    status: Acceptance
  - at: '2026-12-27T20:21:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the user's playtest of 2026-12-26, rifts 1 to 3 as a Sentinel with spell power. Reports are in `logs/reports/`, by their time.


- No good ranged spender for attack damage (16-21-32). The user's idea: with guns, Guardian's Fury fires a fan of bullets.
- Guardian's Fury hits without a sound or effect of impact (16-26-59). Its effect should fill the whole area as it grows, and show the outer edge with the bonus (16-39-02). The growing area itself is liked (16-30-41).
- The left mouse button feels as if it deals no damage, mostly the first two hits (16-53-22). It hit for about 13 on average, and Guardian's Fury for 15.6 on each of 2 enemies. The user's idea: a small explosion where ranged ones hit (16-54-41).
- It is hard to see whether Stampede hits. All 9 uses did, for 117 damage each on average and up to 300 on a pack, so it lacks feedback rather than damage. On the boss it was 16 to 24.
- Guns push enemies too far at level 1 (16-12-42).
- Hind Kick crit for 400 at level 2 (16-17-32). It deals 475%, and again to whoever is pinned or held.

Decided by the user (2026-12-26): ranged basic attacks hit a small area. Guardian's Fury with any ranged weapon fires a fan that gets wider with each one in a row, with more projectiles so that it gets only slightly denser.

The 400 of Hind Kick (16-17-32) isn't recorded, but adds up: 15 attack damage × (475% + 475% as they were pinned + 285% for each of 3 spears) × 150% for the critical hit is 406. Spears have no limit. Its first 475% alone is about 1.5 times the draft price of a skill with 4 s of cooldown.

Built on `dev`, for the user's next test:

- Aerial Volley bursts where it hits.
- Guardian's Fury with a ranged weapon fires a fan. From about 5 m on its thorns are charged, and deal the damage of the edge as well.
- Guardian's Fury and Stampede show and sound their hits, and guns push less.
- Hind Kick's plain kick deals 300% instead of 475%, as the user agreed. What pinned enemies and spears add is as before.

All that needed no design is in `dev` (2026-12-27) and waits for the user's verdict.
<!-- SECTION:DESCRIPTION:END -->
