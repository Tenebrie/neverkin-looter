---
id: TASK-212
title: Small fixes from the design audit
status: Acceptance
assignee: []
created_date: '2026-12-29T01:47:00Z'
updated_date: '2026-12-29T05:34:00Z'
labels: []
milestone: m-2
dependencies: []
priority: medium
type: chore
ordinal: 60212
workflow_history:
  - at: '2026-12-29T01:47:00Z'
    status: To Do
  - at: '2026-12-29T05:34:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A designer looked at the whole game on 2026-12-29. The user said yes to the small fixes, for the night shift (TASK-186).

Ready on the branch `designAudit`, to be checked, merged and photographed:

- [x] Hits on players flash and burst by how much of their health they take, in full from 10%. Hits on enemies stay as the user tuned them
- [x] Each class opens in its own body on the character screen, so that a new Warden isn't in the Hexdealer's clothes

To build, each with a picture before and after:

- [x] Health bars of enemies share one family of reds, as a rat's green one looks like the Warden's. Class colours are for players
- [x] Rats stand out from the floor, in the harbour and in Wetfield: lighter along the back, or a pale edge to what grows on them
- [x] What the tailor says isn't covered by her panel, and nor is anyone else's
- [x] Lines of items that don't apply right now are easier to read, at about 65% instead of 45%
- [x] Chimney smoke on the character screen doesn't look like torn paper from the side
- [x] The stats panel doesn't begin a line with a small letter: "critical hits deal 50% more"

**The size of the interface stays as it is** (the user, 2026-12-29): it is right on their PC, on the Mac and for their partner. The designer wanted it to grow with the window.

Not here: the painted inventory and tooltips (TASK-83), and walls in front of the player (TASK-80).
<!-- SECTION:DESCRIPTION:END -->
