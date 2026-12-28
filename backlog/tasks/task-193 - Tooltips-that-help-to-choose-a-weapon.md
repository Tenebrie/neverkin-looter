---
id: TASK-193
title: Tooltips that help to choose a weapon
status: Acceptance
assignee: []
created_date: '2026-12-28T16:11:00Z'
updated_date: '2026-12-28T17:34:00Z'
labels: []
milestone: m-2
dependencies: []
priority: medium
type: feature
ordinal: 60193
workflow_history:
  - at: '2026-12-28T16:11:00Z'
    status: Ideas
  - at: '2026-12-28T16:27:00Z'
    status: In Progress
  - at: '2026-12-28T17:34:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28: a design to consider, whether to show upgrades and downgrades on weapons. As single stats and affixes, as the damage per second of the weapon, or as one score of all affixes from our simulations. On the
evening before, one weapon was read for over 6 minutes, see TASK-191.

**Agreed on 2026-12-28.** No combined score. While comparing (Shift), each affix of the new item has a sign:

- Arrow up, green: the same affix with a better roll. Arrow down, red: with a worse one.
- Arrow up right or down right: another affix of the same family, of a higher or a lower tier. Arrow right: of the same tier.
- Plus, green: something extra, and nothing is lost for it.
- Swap, yellow: takes the place of something else.
- Minus, red, on the item that is worn: an affix that goes away with nothing in its place.
- When some are lost and others gained, nobody can say which one is extra. All of them are swaps then, on both sides.

Signs rather than dots in three colours, so that they can be told apart without seeing colours.

**Base stats** have a green arrow up or a red one down, also without Shift, and nothing if they can't be compared, such as armor in the place of barrier. One that the other item lacks, with nothing lost for it, is a gain: a staff's spell power against a pistol. No weapon is an exception, so a staff shows its low damage too. **Weapons show their damage per second:** damage times attack speed, before affixes.

Against two weapons, a one-handed one is compared with the one that a right click would replace. Showing both and comparing with each is a possible later step. A two-handed one is compared with both: stats and affixes added up, and the damage per second as the average, as they take turns.
<!-- SECTION:DESCRIPTION:END -->
