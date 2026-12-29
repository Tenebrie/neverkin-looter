---
id: TASK-201
title: Hits that connect
status: Acceptance
assignee: []
created_date: '2026-12-28T20:18:00Z'
updated_date: '2026-12-29T19:54:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: feature
ordinal: 60201
workflow_history:
  - at: '2026-12-28T20:18:00Z'
    status: In Progress
  - at: '2026-12-29T00:12:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28, trying weapons in the gym: "it doesn't feel like the attacks connect at all. I have one suspect - the hit effects are not connected to the model of the enemy. The sparks come out from the air."

What is known: hits show at the height of a human's chest, 0.9, whoever was hit, so above a rat and in the belly of a Brute. A hit makes a body flash for 0.12 s and lean a little. Weapon attacks push nobody, a heavy one shows like a light one, and players walk at half their speed while they attack.

First, effects go where the weapon meets the body. Then sliders for everything else, for the user to try in the gym and to find out what was missing: how far a body gives way, flinching, camera shake, and walking while attacking, for light and heavy attacks. The game can't stop for a hit, as others play in the same world.

Then stagger, the user's idea: a hit sets back the attack that a monster is winding up, by a time that goes by the share of its health that it took, with its
pose and its warning going back as well. All hits together set an attack back by no more than its own wind-up, heavy monsters resist, and bosses don't care.

**Hits follow the blade** (the user, 2026-12-28): "the slash effect goes side to side, while the enemies are all hit at the same instance". Only the picture does it: the rules
still hit everyone at once, and each enemy shows its hit when the blade gets there, by the timing of `sweeps.ts`. Sparks, number, sound, health bar,
giving way and death wait together, about 0.15 s at most. After the stagger, as both are in the same files.

**Hard hits make enemies reel** (the user, 2026-12-28): "If I swing for the enemy's half health and it immediately STARTS attacking, then pushback isn't very useful, is it?" Today a hit
stops someone who walks, but they may still begin an attack. So whoever reels neither walks nor begins an attack, for longer the more of their health the hit took, and a hit that takes a
third at once also breaks off what they wind up. Heavy enemies and rares need more for it, bosses are immune, and there is a pause before the next one, so that nobody is held forever.

**Hits really push** (the user, 2026-12-28): attacks feel more satisfying when bodies give way by about 0.5 m, "but it looks weird that it doesn't actually push them. I think even a small
push would help." So attacks of weapons push for everyone in the world. First guess: 0.3 m for a light attack and 0.7 for a heavy one, a third of that for heavy enemies and rares, nothing
for bosses, not through walls, and many hits at once no further than about one and a half. It is over in a moment, and nobody loses control by it. What the picture alone does
becomes smaller, so that both together look like one push. `npm run danger` says what it does to difficulty. With sliders, right after the stagger.

In `dev` since 2026-12-28: the stagger, three times as strong as first settled, as nobody would have noticed 0.04 s, hits on the body, the sliders, bodies that are thrown by the hit that kills them, and a cursor that shows opponents and hits.

All five parts are in `dev` since 2026-12-29: hits really push, hard ones have enemies reel and break off attacks and charges, and hits come as the blade gets there. The sliders are in `hits`. The `breaker` should try it before it goes into `main`.
**Heavier hits** in `dev` since 2026-12-29: both sides are held for a moment, bodies fold, and the blade eases out of its drag. The user: "The combat feel is definitely better. Can't even say
why, but it is." Next, if they want it: hips, chest and hand that follow each other in a strike, which peak in the same frame in 83 of 101 moves, the dead who land instead of flying off in one pose,
and heavy attacks that recover heavily. F2 goes once the weapons are done.
<!-- SECTION:DESCRIPTION:END -->
