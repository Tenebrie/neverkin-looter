---
id: TASK-146
title: 'Elements with looks of their own'
status: In Progress
assignee: []
created_date: '2026-12-26T21:18:00Z'
updated_date: '2026-12-26T23:36:00Z'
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
---

## Description

A damage type changes how a skill looks, not only its colours: fire burns, static crackles, cold splinters.

- Each type has a look for four parts: the projectile, what coats it, its trail and its hit. A skill uses all
  of them unless it brings its own part. Guardian's Fury keeps its thorns, which burn or crackle.
- The shape of a swing belongs to the weapon. Its edge, sparks and hit come from the type.
- The shots of a fan are shared out by the user's mix of types.
- Physical is deep wine red, a little vampiric, as it makes enemies bleed.

First fire, static, cold and physical, on Guardian's Fury, a plain projectile and a melee swing, for the user
to try on the branch `element-looks`. The other types follow once the feel is right.

The first four are accepted (2026-12-26) and in `dev`. Nature, force, spirit, kinetic and life are being made. The Dancer's silk stays
red, as her needle deals physical, until her skills get their turn. Frame times with many shots are not measured yet.
