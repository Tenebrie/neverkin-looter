---
id: TASK-136
title: 'Small fixes from the playtest'
status: Done
assignee: []
created_date: '2026-12-26T17:15:00Z'
updated_date: '2026-12-27T20:21:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: bug
ordinal: 58136
workflow_history:
  - at: '2026-12-26T17:15:00Z'
    status: To Do
  - at: '2026-12-26T17:48:00Z'
    status: In Progress
  - at: '2026-12-27T05:55:00Z'
    status: Acceptance
  - at: '2026-12-27T20:21:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the user's playtest of 2026-12-26, rifts 1 to 3 as a Sentinel with spell power. Reports are in `logs/reports/`, by their time.


- Buff icons are drawn over tooltips (16-19-19).
- Items on the ground can be pointed at through the shop (14-37-38).
- The skills menu doesn't pause the game (16-21-45).
- The shop and the locker stay open while walking (17-00-52).
- Mark new items until they are pointed at (16-47-19).
- Show sap in the bar above one's own character (17-04-20).
- The curio dealer and their table swap places (16-33-02).
- The mechanic doesn't trade, although they look as if they would (16-22-29). The playtester expected it too.
- Whether Affix Power reaches the +5% Move Speed on boots (16-25-01).
- A strong alignment that meets a weak one of its own type should fight the other types instead (16-35-47).
- "while stationary" could turn into "while moving" with a winding key (16-43-48), and it is hard to see how many keys lead to an affix (17-01-59).
- Why Sapflow shines isn't clear: there is enough sap for it twice (16-18-02).
- From the playtester: tooltips of the skills menu overlap, and one of the skill bar stays open.
- `reset` in the terminal ends `analytics` without a word, which cost the data of rift 1.

In work since 2026-12-26, apart from what needs a design: the mechanic's trade, what a winding key may turn conditions into, and how many keys lead to an affix.

Everything else is built on `dev`, for the user's next test.

Decided by the user (2026-12-26): weak alignment gives way only to other types. A Lightning Staff with gloves of 50% strong cold stays at 50% cold, and gets 67% instead of 50% if its weak half is cold.

All that needed no design is in `dev` (2026-12-27) and waits for the user's verdict.
<!-- SECTION:DESCRIPTION:END -->
