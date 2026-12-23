---
id: TASK-54
title: Placeholder monsters become drowned harbour folk
status: Done
assignee: []
created_date: '2026-12-22T18:44:51Z'
updated_date: '2026-12-23T12:06:50Z'
field_updated_at:
  status: '2026-12-22T19:50:16.511Z'
  content: '2026-12-23T12:06:50.861Z'
labels:
  - content
  - enemies
milestone: m-0
dependencies: []
type: enhancement
ordinal: 24040
workflow_history:
  - at: '2026-12-22T18:44:51Z'
    status: Ideas
  - at: '2026-12-22T18:59:20Z'
    from: Ideas
    status: In Progress
  - at: '2026-12-22T19:15:44Z'
    from: In Progress
    status: Acceptance
  - at: '2026-12-22T19:50:16Z'
    from: Acceptance
    status: Done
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

All seven are modelled, on branch harbour together with the skill pass (TASK-49), all checks pass. Groups are now 1 to 3 instead of always 2, and rare ones stand alone, also in main. Left: three similar helpers for bones (boneFigure, boneSkin, dockRig) to merge, Ballast's plates don't burst off when he dies, and the arms option of capsules is unused.

The user accepts the monsters (2026-12-22): "We'll keep it, but a revision is coming" for the Unhugged. On branch harbour, commit e749798: the boss turns and walks after players, resists shoving, and rolls one of six alignments and two modifiers for every rift, which waits for a playtest.

Merged into main (2026-12-22), with the boss's rolls.
<!-- SECTION:NOTES:END -->
