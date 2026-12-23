---
id: TASK-11
title: Stats are written without players
status: Done
assignee: []
created_date: '2026-12-21T21:51:08Z'
updated_date: '2026-12-23T12:07:00Z'
field_updated_at:
  status: '2026-12-23T12:07:00.109Z'
labels:
  - bug
dependencies: []
priority: low
type: bug
ordinal: 22
workflow_history:
  - at: '2026-12-21T21:51:08Z'
    status: To Do
  - at: '2026-12-23T12:07:00Z'
    from: To Do
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The server writes logs/stats.jsonl every 5 s even with nobody connected, so it grows and looks like someone is playing.

Fixed on 2026-12-23: ticks are only measured while someone is connected.
<!-- SECTION:DESCRIPTION:END -->
