---
id: TASK-102
title: 'Moves for the new skills'
status: Done
assignee: []
created_date: '2026-12-24T06:01:00Z'
updated_date: '2026-12-24T17:11:00Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 57500
workflow_history:
  - at: '2026-12-24T06:01:00Z'
    status: In Progress
  - at: '2026-12-24T06:48:00Z'
    status: Acceptance
  - at: '2026-12-24T17:11:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Animations that the classes' new skills (TASK-64) can pick from, agreed with the user on 2026-12-24 and built on the branch `skill-moves`, which starts from `affix-ideas`.

- Every move plays on every body that has two arms, also those that belonged to one class, such as the pirouette, the card throw and the spear toss. The deer keeps ways of her own, such as the hind kick.
- At least three more moves each for melee weapons, for ranged weapons and for no weapon at all.
- Tarot decks and needles have a model in the hand and a way of being held.
- Skills without a move of their own, such as Sapflow, play a general cast.
- The basic attacks of the Dancer and the Hexdealer have a look for melee and one for ranged weapons, with the same damage and rules.
- Moves flow: smoothly through their key positions, and from one into another.

The skills themselves are the user's to design.

In `main`. `npm run moves:show` plays every move live, on three bodies side by side.

- Melee: rising cut, whirl, flurry (three hits) and plunge.
- Ranged: burst (three shots), sky shot, low shot and turning shot.
- Without the weapon: cast, cast on oneself, raise, ground slam, pull, lob, command, guard and channel. The last two are held as long as the skill's recovery lasts.

The user accepted the animations on 2026-12-24, after a round of reports. Since then, feet stay planted and step to where a move wants them, elbows never flip, long weapons go around the body, weapons get stuck in the ground in the plunge, and petals lie over raised legs.

Known to be imperfect:

- In the kick, the Dancer's petals crumple a little around her shin.
- A long spear or staff still crosses a skirt in the kick, the glide and the leap.
- The deer's fist stops at knee height in the ground slam.
- The cooldown skills other than Hind Kick and Third Beat still have their old, quick times.
<!-- SECTION:DESCRIPTION:END -->
