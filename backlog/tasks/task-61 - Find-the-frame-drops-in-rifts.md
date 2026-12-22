---
id: TASK-61
title: Find the frame drops in rifts
status: In Progress
assignee: []
created_date: '2026-12-22T21:02:01Z'
updated_date: '2026-12-22T22:02:21Z'
field_updated_at:
  status: '2026-12-22T22:02:21.321Z'
  content: '2026-12-22T22:02:21.321Z'
labels: []
dependencies: []
priority: high
ordinal: 31040
workflow_history:
  - at: '2026-12-22T21:02:01Z'
    status: To Do
  - at: '2026-12-22T22:02:21Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the playtest on 2026-12-22, cause unknown. The server kept up: no tick was late, the slowest took 14.5 ms. The browser's frame times were not logged, as npm run play left them out until now. Next: play a rift, then compare frameMs and drawMs by place in logs/stats.jsonl.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Pauses when monsters appear are fixed. 40 hurt monsters and 20 items took 4.9 ms of CPU per frame, now 4.3. What is left is that each monster is drawn on its own: next would be drawing all monsters of a kind at once. First compare with logs/stats.jsonl of the next session.
<!-- SECTION:NOTES:END -->
