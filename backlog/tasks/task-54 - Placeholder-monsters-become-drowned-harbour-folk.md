---
id: TASK-54
title: Placeholder monsters become drowned harbour folk
status: In Progress
assignee: []
created_date: '2026-12-22T18:44:51Z'
updated_date: '2026-12-22T18:59:20Z'
field_updated_at:
  status: '2026-12-22T18:59:20.425Z'
  content: '2026-12-22T18:59:20.425Z'
labels:
  - content
  - enemies
dependencies: []
type: enhancement
ordinal: 24040
workflow_history:
  - at: '2026-12-22T18:44:51Z'
    status: Ideas
  - at: '2026-12-22T18:59:20Z'
    from: Ideas
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Lead dev's proposal, not yet discussed with the user, who likes the rats and wants the other placeholders uplifted (2026-12-22). Each keeps its role in a fight, and its look says what it does:

- Grunt: a hunched dockworker with one arm overgrown into a cargo hook. The hook goes up before it swings.
- Brute: Ballast, a huge worker grown into boiler plates. Plates fall off as it loses health.
- Spitter: a pufferfish on legs that swells before it spits.
- Ember Spitter: one that swallowed a ship's stove, with a belly that glows brighter before the shot.
- Mender: a bell buoy on crab legs. Its bell rings when it helps the others.
- Rimeling: cold deep water standing up, with a fish frozen inside.
- The Unhugged keeps its story and gets a better look. The Hollow Diver (task 37) later takes over as the harbour's boss.

First sample: one of them, for the user to judge, before the rest.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The user loves the designs and wants them all made (2026-12-22), with one new kind and one elemental variant for each rift level, and a small cast rolled for each rift, because rifts had become messy. On branch harbour: riftCasts.ts rolls at most three kinds. Level 1 Bloom Runt and Quill Rat, level 2 Grunt and Rimeling (the runts become swarms), level 3 Spitter and Ember Spitter. Brute and Mender wait for levels 4 and 5. Models follow docs/harbourMonsters.md.
<!-- SECTION:NOTES:END -->
