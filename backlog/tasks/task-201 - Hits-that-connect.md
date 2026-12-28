---
id: TASK-201
title: Hits that connect
status: In Progress
assignee: []
created_date: '2026-12-28T20:18:00Z'
updated_date: '2026-12-28T20:18:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: feature
ordinal: 60201
workflow_history:
  - at: '2026-12-28T20:18:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28, trying weapons in the gym: "it doesn't feel like the attacks connect at all. I have one suspect - the hit effects are not connected to the model of the enemy. The sparks come out from the air."

What is known: hits show at the height of a human's chest, 0.9, whoever was hit, so above a rat and in the belly of a Brute. A hit makes a body flash for 0.12 s and lean a little. Weapon attacks push nobody, a heavy one shows like a light one, and players walk at half their speed while they attack.

First, effects go where the weapon meets the body. Then sliders for everything else, for the user to try in the gym and to find out what was missing: how far a body gives way, flinching, camera shake, and walking while attacking, for light and heavy attacks. The game can't stop for a hit, as others play in the same world.

Then stagger, the user's idea: a hit sets back the attack that a monster is winding up, by a time that goes by the share of its health that it took, with its
pose and its warning going back as well. All hits together set an attack back by no more than its own wind-up, heavy monsters resist, and bosses don't care.
<!-- SECTION:DESCRIPTION:END -->
