---
id: TASK-146
title: 'Elements with looks of their own'
status: Done
assignee: []
created_date: '2026-12-26T21:18:00Z'
updated_date: '2026-12-27T02:08:00Z'
labels: []
milestone: m-1
dependencies: []
priority: medium
type: enhancement
ordinal: 58146
workflow_history:
  - at: '2026-12-26T21:18:00Z'
    status: In Progress
  - at: '2026-12-26T21:45:00Z'
    status: Acceptance
  - at: '2026-12-26T22:34:00Z'
    status: In Progress
  - at: '2026-12-27T02:08:00Z'
    status: Done
---

## Description

A damage type changes how a skill looks, not only its colours: fire burns, static crackles, cold splinters.

- Each type has a look for four parts: the projectile, what coats it, its trail and its hit. A skill uses all
  of them unless it brings its own part. Guardian's Fury keeps its thorns, which burn or crackle.
- The shape of a swing belongs to the weapon. Its edge, sparks and hit come from the type.
- The shots of a fan are shared out by the user's mix of types.
- Physical is steel that has just been sharpened: cold white, brushed metal, a cut as thin as a hair, and sparks off a whetstone.
- `darkLook.ts` is kept for a future type that is dark, drains life or is of vampires.

First fire, static, cold and physical, on Guardian's Fury, a plain projectile and a melee swing, for the user
to try on the branch `element-looks`. The other types follow once the feel is right.

The other types are in `dev` too since 2026-12-27. The user and Nessa like the deep wine red that physical had, but find that it says
"chaos" or "dark vampire": "our primary point of physical damage is melee, steel, swords" and "like sharpening a sword". The steel is
accepted ("Perfect!"), and so is spirit ("super spiritey"). Nothing in the game deals force or spirit yet, and spirit damage waits for later, as "we have enough for now", so only the terminal's `element` shows them.
The Dancer's silk takes the colour of physical, so it is white now, until her skills get their turn. Frame times with many shots are not measured yet.
