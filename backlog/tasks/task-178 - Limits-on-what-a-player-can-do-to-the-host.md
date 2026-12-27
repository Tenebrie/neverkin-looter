---
id: TASK-178
title: 'Limits on what a player can do to the host'
status: To Do
assignee: []
created_date: '2026-12-27T22:50:00Z'
updated_date: '2026-12-28T01:36:00Z'
labels: []
milestone: m-2
dependencies: []
priority: low
type: enhancement
ordinal: 59178
workflow_history:
  - at: '2026-12-27T22:50:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the audit of 2026-12-27. The user agreed on 2026-12-28 that the lead developer works on it.

Only our own pages can connect since 2026-12-27. With `--host`, everyone in the same network can still open one:

- Everyone has the whole terminal, with `reset`, `load`, `save` and `branch`. Suggested: those four only on the host's computer.
- Reports, characters and votes have no limit in number, and each writes files.
- `logs/stats.jsonl` and the copies from before a reset grow forever.
<!-- SECTION:DESCRIPTION:END -->
