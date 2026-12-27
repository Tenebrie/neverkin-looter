---
id: TASK-174
title: 'Frames that never dip'
status: In Progress
assignee: []
created_date: '2026-12-27T22:29:00Z'
updated_date: '2026-12-27T22:31:00Z'
labels: []
milestone: m-3
dependencies: []
priority: high
type: bug
ordinal: 59174
workflow_history:
  - at: '2026-12-27T22:29:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-27: the frame rate on their PC is close to 240, but dips now and then, and they feel it. They asked whether Electron would help, and
guessed that garbage collection is the cause.

Measured the same day, from `logs/stats.jsonl` and from recordings on the Mac:

- In Firefox, 65 to 85% of all stretches of 5 seconds have a frame that takes 8 ms or more to draw, on the PC and on the Mac. The usual is 2 ms.
- In Chrome on the Mac there was none in 15 seconds of a fight with 24 monsters. The slowest took 5 ms.
- The game made about 70 MB of garbage per second in that fight, and 57 after cloth, trails, the deer's back and looking up weapons were changed.
  What is left is spread out, with nothing above 5%.

Next: the user plays with this in Firefox, and tries Chrome on the PC. If Chrome is smoother there, build an Electron client. Otherwise look for more
garbage, or for what the PC does at those moments.
<!-- SECTION:DESCRIPTION:END -->
