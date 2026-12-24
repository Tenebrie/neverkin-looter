---
id: TASK-102
title: 'Moves for the new skills'
status: Acceptance
assignee: []
created_date: '2026-12-24T06:01:00Z'
updated_date: '2026-12-24T06:48:00Z'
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

Built on `skill-moves`, which also has Life (TASK-98). `npm run moves:show` there plays every move live, on three bodies side by side.

- Melee: rising cut, whirl, flurry (three hits) and plunge.
- Ranged: burst (three shots), sky shot, low shot and turning shot.
- Without the weapon: cast, cast on oneself, raise, ground slam, pull, lob, command, guard and channel. The last two are held as long as the skill's recovery lasts.

Known to be imperfect:

- In the kneel of the plunge, the Dancer's hand and weapon go through her front petals.
- A long spear or staff still crosses a skirt in the kick and the glide.
- The deer's fist stops at knee height in the ground slam and the plunge.
<!-- SECTION:DESCRIPTION:END -->
