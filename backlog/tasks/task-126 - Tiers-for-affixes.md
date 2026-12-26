---
id: TASK-126
title: Tiers for affixes
status: Acceptance
assignee: []
created_date: '2026-12-26T04:35:00Z'
updated_date: '2026-12-26T05:02:00Z'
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
  - at: '2026-12-26T05:02:00Z'
    status: Acceptance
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

Built, see `docs/itemDesign.md`: amounts have a new tier at every 5 item levels, each about 1.4 times the one below and half as likely. Holding Alt shows them in tooltips.

Left to decide:

- **How tiers are upgraded.**
- **Tiers for percentages,** such as 5, 10, 15, 20 and 25% for of the Sidestep, which has one tier today. The user goes over conditional affixes in their own pass.
- **Whether bosses and elites drop better tiers.**
- **Whether better tiers should be rarer or more common** than half as likely.
<!-- SECTION:DESCRIPTION:END -->
