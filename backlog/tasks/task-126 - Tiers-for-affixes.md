---
id: TASK-126
title: Tiers for affixes
status: To Do
assignee: []
created_date: '2026-12-26T04:35:00Z'
updated_date: '2026-12-26T04:35:00Z'
labels: []
milestone: m-1
dependencies:
  - TASK-124
priority: high
type: feature
ordinal: 60800
workflow_history:
  - at: '2026-12-26T04:35:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The idea of the user and Nessa, 2026-12-26. It is less "this item is bad, roll again" and more "this is a good base, now upgrade it".

- Every affix has a ladder of tiers, each a small range of values, and each opens at an item level.
- An item sees the tiers that its level has opened. The best of them is its T1, and it never rolls below T5.
- So 4–5 Might is T1 on an item of level 1, and T3 on one of level 10, with two better ones above it.
- Better tiers are rarer.
- Tiers can be upgraded. How is open.

Attack damage and spell power are never affixes: only bases of weapons give them, see `docs/balance.md`.

Suggested by the lead developer, not decided:

- **A ladder is worked out from one line,** the affix's first range, along the power curve. A new tier opens every 5 levels, and each is about 1.4 times the one below. T1 is then 4 times T5.
- **Percentages have a ladder that ends,** such as 5, 10, 15, 20 and 25% for of the Sidestep. At item level 1 only the lowest three are open, which also tames early damage.
- **Rank decides the odds:** bosses and elites drop better tiers.
- **The curve counts on T3,** so that a full set of T1 is about twice as good in what affixes give.
<!-- SECTION:DESCRIPTION:END -->
