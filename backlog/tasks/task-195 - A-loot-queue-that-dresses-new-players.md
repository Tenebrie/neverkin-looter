---
id: TASK-195
title: A loot queue that dresses new players
status: Acceptance
assignee: []
created_date: '2026-12-28T16:59:00Z'
updated_date: '2026-12-28T17:34:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: feature
ordinal: 60195
workflow_history:
  - at: '2026-12-28T16:59:00Z'
    status: In Progress
  - at: '2026-12-28T17:34:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's design, 2026-12-28. With faster levels, loot can't keep up in the first rifts: simulated players in rifts 2 to 4 kill only 2 to 7% faster than a new one in rift 1. More loot isn't the answer, as most of it is never even looked at.

- **Each character has a queue of items that they get very soon.** When loot is rolled for them and something is in it, there is a high chance that it comes from there, in no fixed order.
- **It follows the usual rules:** what comes from it uses up the budget of a drop as anything else does. It adds nothing.
- **Each class starts with a set:** common and magic items for the basic slots, with simple affixes that suit the class. So the early game feels nice, and everyone gets their basic items.

It never looks at what someone wears. Otherwise, players would undress in front of a boss to get better drops (the user).

Decided by the lead developer, not confirmed by the user yet:

- The queue holds what kind of item it is and its affixes, but no rolls. These are rolled when it drops, at the level of that rift.
- It never takes the place of a boss's first item, or of a unique.
- Characters that exist already get none.

**Later uses** (the user):

- The first weapon of a new base for sure, when someone reaches its level: 8, 12 and 16.
- A reward for reaching level 20, where the endgame begins.
- A quick sample of whatever was just unlocked.
- Help for whoever struggles: an item with a high health affix for someone who dies a lot early on, or a good weapon for someone who needs damage. It has to be something that nobody would die on purpose for (lead developer).

It is for such occasions, so it is empty most of the time. Measured on 2026-12-28: someone alone finds about 25 pieces of gear in rift 1, so the starting set is out within that rift, which is how the user wants it: it should feel good to be dressed early.
<!-- SECTION:DESCRIPTION:END -->
