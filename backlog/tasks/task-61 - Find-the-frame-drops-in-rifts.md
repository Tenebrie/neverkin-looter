---
id: TASK-61
title: Find the frame drops in rifts
status: Done
assignee: []
created_date: '2026-12-22T21:02:01Z'
updated_date: '2026-12-23T12:07:01Z'
field_updated_at:
  status: '2026-12-23T12:07:01.079Z'
  content: '2026-12-23T12:06:52.753Z'
labels: []
milestone: m-0
dependencies: []
priority: high
ordinal: 31040
workflow_history:
  - at: '2026-12-22T21:02:01Z'
    status: To Do
  - at: '2026-12-22T22:02:21Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T12:07:01Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the playtest on 2026-12-22, cause unknown. The server kept up: no tick was late, the slowest took 14.5 ms. The browser's frame times were not logged, as npm run play left them out until now. Next: play a rift, then compare frameMs and drawMs by place in logs/stats.jsonl.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Pauses when monsters appear are fixed. 40 hurt monsters and 20 items took 4.9 ms of CPU per frame, now 4.3. What is left is that each monster is drawn on its own: next would be drawing all monsters of a kind at once. First compare with logs/stats.jsonl of the next session.

Measured in play, 2026-12-23, two players over about 80 minutes on WebGPU: 239 and 161 fps on average in rifts, which is about what the screens show, and no 5 s report where 5% of frames took over 12 ms, apart from when hundreds of grunts were spawned on purpose. With 981 actors: about 20 to 40 fps, and server ticks up to 47 ms of the 16.7 there are. Drawing all monsters of a kind at once isn't needed for normal play. Single pauses left: opening F8 (about 0.3 s, making the picture), and two of 0.47 s while drawing at 23:39 UTC on 2026-12-22, cause unknown.
<!-- SECTION:NOTES:END -->
