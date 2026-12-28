---
id: TASK-175
title: 'The engine has a place for talents'
status: In Progress
assignee: []
created_date: '2026-12-27T22:50:00Z'
updated_date: '2026-12-28T02:20:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: enhancement
ordinal: 59175
workflow_history:
  - at: '2026-12-27T22:50:00Z'
    status: To Do
  - at: '2026-12-28T02:20:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the audit of 2026-12-27. The user agreed on 2026-12-28 that the lead developer works on it.

Before the first talent is built (TASK-166), as each of these would otherwise be paid for with every talent:

- **What someone has is gear alone.** An affix needs an item, reactions go through worn items, and caches are kept by what is worn. One cached
  loadout, of gear and talents, gives affixes to everything that asks. About 10 files.
- **A skill doesn't know who uses it.** `getSkillDef` has about 66 calls, and only the numbers in `values` go through the user. A talent that changes
  a cooldown, an area or charges would have to be remembered in many places, and a forgotten one makes the client and the server disagree. One
  `getSkillFor(actor, skill)`. About 25 files, mechanical.
- **Resources belong to the class.** Stampede needs sap and Curtain Call a dress, so a human who borrows them has a dead button. Either a resource is
  something that a skill brings along, about 10 files, or only skills without one can be borrowed.
<!-- SECTION:DESCRIPTION:END -->
