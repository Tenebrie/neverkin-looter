---
id: TASK-182
title: 'Reports of the evening of 2026-12-27'
status: Acceptance
assignee: []
created_date: '2026-12-28T01:36:00Z'
updated_date: '2026-12-28T03:16:00Z'
labels: []
milestone: m-3
dependencies: []
priority: high
type: bug
ordinal: 59182
workflow_history:
  - at: '2026-12-28T01:36:00Z'
    status: In Progress
  - at: '2026-12-28T03:16:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
33 reports by both players, in `logs/reports/`. Those that need a decision about the design are listed at the end.

**In `dev`, to be tried by the players**

- Wetfield's boss always has something to do.
- Stampede follows the cursor while it runs.
- Things in rifts block where they stand. No corridor is longer than 28 m. Pillars in the void were mirror images, and are gone.
- Hexdealers hold what takes both hands upright in one.
- Alt can't stick, and shows what affixes could have rolled.
- Only whoever bets hears the dice, and only those close by hear what they win.
- The Elevator Button raised another affix than expected, by 1. What it changed can now be read, and it keeps how well an affix rolled.
- Opening a report no longer holds up the game. Many shocks at once shake the camera less, single ones as before.
- One walks up to people only as far as needed.
- Wardens swing blades and thrust points. Several thorns of Guardian's Fury hit the same enemy, each after the first for 20%: with half, guns dealt almost twice what two swords do.
- Items need a level: that of their base, less 2. One's own bars stay in rifts and fights. "Beast Back" is "Barding".
- Twice as many threads drop.
- Whoever leaps into a portal stays where it leads.
- Each of the first six outfits has a hat. Whoever had finished one needs its hat to complete it again, but keeps the rewards.
- The Courier's Runners have a new picture.
- Nobody is safe from monsters behind a pillar or a boat any more.

**Known, not fixed**

- `curioStall`, `innsmouth`, `mallSign`, `cornerCrates`, `cornerAnchor` and `riftstone` block up to 0.8 m more than they look, mostly at corners.
- Two game tests of tooltips fail in Firefox, as they did before.

**To decide with the user**, who wants to do so later. Suggestions of the lead developer follow each

- Sapflow is aimed at an ally or oneself instead of the ground, as it is hard to hit someone who zooms around. Suggested: it goes to the ally nearest to the cursor and follows them, or to oneself if nobody is near.
- A memento that rolls an item anew, for when its first affixes are bad. Suggested: it rolls all of them anew and keeps the rarity.
- Clothes give secondary stats instead of primary ones, see TASK-180.
- Perks such as "while at least N% of your damage is fire", see TASK-161 and TASK-166.
- Fabulous Draw feels weak for how close one has to be. Suggested: more reach, and clearly more damage than Pick a Card.
- With The World, one keeps throwing the same card. Suggested: every card that is played comes back as a random one.
<!-- SECTION:DESCRIPTION:END -->
