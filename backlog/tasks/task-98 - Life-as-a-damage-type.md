---
id: TASK-98
title: 'Life as a damage type'
status: Done
assignee: []
created_date: '2026-12-24T04:49:00Z'
updated_date: '2026-12-27T02:43:00Z'
labels: []
dependencies:
  - TASK-99
priority: medium
type: feature
ordinal: 53500
workflow_history:
  - at: '2026-12-24T04:49:00Z'
    status: Ideas
  - at: '2026-12-24T05:06:00Z'
    status: To Do
  - at: '2026-12-24T05:53:00Z'
    status: In Progress
  - at: '2026-12-24T06:15:00Z'
    status: Acceptance
  - at: '2026-12-27T02:43:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-24): Life as an alignment. The share of the damage that is Life heals allies, and against enemies only the other alignments deal damage. The affix Healing, of the family Altered, makes a weapon's weak alignment 100% Life, so that one can become a full healer.

What the user decided:

- **Allies can be targeted** while one has at least 1% Life alignment, and not otherwise. With 100%, one shoots healing balls at them.
- **What a projectile is aimed at decides what it hits.** Aimed at an ally, it ignores monsters until it reaches them. Aimed at anything else, it flies through allies, so that friends don't block shots at enemies. Only with Life alignment.
- **Healing is a small, fixed share of the damage**, one predictable number, such as 1% or 10%.
- **It heals its user** when their own area skill, such as an explosion, reaches them. They can't target themselves or send a projectile at themselves.
- **Life has a status of its own,** which regenerates health. The user leans towards calling it Regeneration, and renaming the stat of that name to Natural Health Recovery, a pattern that works for any resource.

Suggested by the lead developer, to try in play: the share is 10%. The status also builds up on allies at full health. It gives the stat, rather than healing by a rule of its own.

A first version is in `main`, together with the affixes, and waits for the user's playtest. The terminal's `friend` puts an ally to practise on where the pointer is.

Open, by how it feels: whether 10% is enough, as it is mostly 1 health a hit at low levels, whether a shot at an ally should follow them, and what healing sounds like.
<!-- SECTION:DESCRIPTION:END -->
