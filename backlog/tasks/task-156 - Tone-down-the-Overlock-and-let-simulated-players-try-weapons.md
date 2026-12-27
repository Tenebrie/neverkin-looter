---
id: TASK-156
title: Tone down the Overlock and let simulated players try weapons
status: To Do
assignee: []
created_date: '2026-12-27T03:43:00Z'
updated_date: '2026-12-27T03:43:00Z'
labels: []
dependencies: []
priority: medium
type: task
ordinal: 156000
workflow_history:
  - at: '2026-12-27T03:43:00Z'
    status: To Do
---

## Description

Found with the number workshop's weapon section on 2026-12-27, at level 10 against one enemy. In this order:

- **The Overlock** alone deals 59% more than the middle way to hold weapons for a Sentinel with attack damage, and 38% for a Hexdealer. The next
  best is at 14%. Suggested: about 15% above the middle.
- **Simulated players choose weapons by stats alone.** 73% of those Sentinels hold two Bolt Throwers, which are average in a fight, and none the
  Overlock. Let them try their weapons in a short fight before they choose, then run `npm run numbers`, also with `--gear`.

Also seen: the Tidewarden's set is the only one with attack damage at that level, so nearly all of the best wear all of it.

Tried on 2026-12-27, for the user to decide: hits of 5 to 7 instead of 8 to 10 only take it from 66% above the middle to 47% for that
Sentinel, as half of a hit comes from the class. What counts is its attack speed, which rises by up to 150%. Nothing was changed.
