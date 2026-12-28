---
id: TASK-202
title: Attacks that fill the ground they hit
status: Acceptance
assignee: []
created_date: '2026-12-28T20:29:00Z'
updated_date: '2026-12-28T23:05:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: feature
ordinal: 60202
workflow_history:
  - at: '2026-12-28T20:29:00Z'
    status: In Progress
  - at: '2026-12-28T23:05:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28, with pictures of a cutlass whose slash glows two metres beyond its blade: "Look where the effect is, and where the sword is. And that's without any area of effect bonuses!"

- **The effect fills all of the area** that a swing hits, from the blade to the edge, also with more Area of Effect. The user adores the slash itself, so it stays the leading part. Guardian's Fury has a cone on the ground, "which is something".
- **Reach comes a little closer** to that of the weapons' models.
- **Thrusts are wider,** with effects at the sides of the weapon that show it. They "feel extra bad" now.
- **More area makes both longer and wider,** a thrust quite a bit less in width.

**Area of Effect is ground:** 100% more is twice the ground, for swings, thrusts and circles alike. A swing gets longer and wider in equal parts, a thrust mostly longer.

**A heavy attack for each kind of weapon,** once the new effects are in:

- **Sword:** a wide slash, almost a half circle. Two swords slash in opposite directions at the same time and cross in front (the user).
- **Rapier:** a dash through everyone in a line. As in Path of Exile (the user), it always goes the same distance, but only if the cursor is far enough away. Otherwise
  its user stays put. So whoever fights in a combo decides each time.
- **Spear:** a wide sweep with the shaft that pushes enemies back by about 2 m. The user wanted a wider strike with an extra push.
- **Maul:** the slam stays, and is only for these. Two of them make a double slam.
- What is shot stays as it is.

Weapons come first, and skills follow as needed (the user). No heavy attack is bent to suit a skill. What a skill loses by it is listed for later.

**After playing with it** (the user, 2026-12-28): the effect is great, with these changes:

- **Thrusts are a lane, not a cone,** as a cone looks odd for a rapier and a spear. They cover as much ground as before: about 1.2 m wide for a rapier, 1.6 for a spear.
- **The floor breaks by how strong the attack is,** compared with what the same attack deals with a plain weapon of its user's level. At that it is
  quite faint, and the further above, the stronger, or it is the same from level 1 on and gets stale. Monsters have no gear, so theirs goes by the share of a player's health.
- **What goes off in the air doesn't break the floor below.** Fire looks good as it is, kinetic is far too much.

The first half is in `dev` since 2026-12-28: effects, reach, width and Area of Effect. So are lanes for thrusts and floors that break by strength, fully from 2.5 times the usual.
The heavy attacks are in too, for the user to try. What skills lose by them is listed in `docs/weaponSkills.md`: Aerial Slam above all (TASK-203), and Natural Nuisance.
A rapier dashes on every third attack while the button is held and the cursor is 2.5 m away or more: does that annoy?
<!-- SECTION:DESCRIPTION:END -->
