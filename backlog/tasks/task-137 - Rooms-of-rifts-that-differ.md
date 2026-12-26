---
id: TASK-137
title: 'Rooms of rifts that differ'
status: Done
assignee: []
created_date: '2026-12-26T17:49:00Z'
updated_date: '2026-12-26T21:32:00Z'
labels: []
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 58137
workflow_history:
  - at: '2026-12-26T17:49:00Z'
    status: Ideas
  - at: '2026-12-26T19:26:00Z'
    status: In Progress
  - at: '2026-12-26T21:32:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user finds the rooms of rifts pretty same-ey (2026-12-26). A proposal by a level designer agent, to be discussed with the user. Its numbers come from 400 seeds.

Why they feel the same:

- Half of all rooms on the way are round ones of 20 × 20 m or halls of 24 × 16 m, always of that size. The rest are boxes, most of them without pillars.
- Everything is symmetrical, every passage is 4 m wide and leads to the middle of a room, and nothing forms a loop.
- The path always holds the same fights in another order, at random spots, so a room never shapes its fight.

Proposed first, in this order:

1. Drawn room plans: an L, a cross, a ring around a block, a long quay, a room with bays. They are turned and mirrored, and mark where doors are and where groups of monsters stand. Passages have to end at the doors, rather than be dug to the middle, which is the real work.
2. One landmark in every rift, such as a ship's bow through the wall.
3. Loops between rooms a few steps apart, and one or two quiet rooms without a fight.

Later: something to use in a fight, passages of different widths, and a set piece with waves.

A place gives its plans, landmarks, quiet rooms and mix of passages as data, and the rest of the code never names it. `riftContent.ts` names the harbour today.

To know:

- By the camera's settings, players see about 13 m up the screen and 8 m down. Quills fly 9 m and spit 10 m, so those who shoot from below can't be seen.
- Monsters don't begin a shot through a wall, but the agent found nothing that stops an attack at one. To be checked.
- The user decides whether loops may let players skip fights, and whether walls stop attacks.
Decided by the user (2026-12-26):

- Walls stop projectiles, and melee needs a line of sight. Being built on the branch `walls-in-rifts`. The lead developer checked in a real rift that nails fly through a wall 4 m thick today.
- Loops may let players skip fights. The boss in the last room has to be fought.
- Rooms are flat. A staircase could later fake a change of height, only for the eyes.

- Rifts take a place by chance. The first ones show every place once, three for now, and no place comes twice in a row.

Walls and the drawn rooms of the harbour are in `dev`.

The user on doors (2026-12-26), after drawing a hub with two doors on one side: should doors be on a bigger grid, so that rooms with matching pairs of doors can meet, instead of two single rooms? Should a door say whether it is for any path, the main path only, or side paths only? Decided and built the same day: doors on a side are a multiple of 4 cells apart, each door can have a neighbour of its own, two matching pairs become two passages, and a door can be for any path, the main path or side paths. Their hub "may even respawn mobs sometimes", which is TASK-148.

Passages beside rooms that take several places got too long, see TASK-147.
<!-- SECTION:DESCRIPTION:END -->
