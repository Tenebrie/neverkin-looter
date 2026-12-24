---
id: TASK-79
title: A skill pressed during another gets lost
status: Done
assignee: []
created_date: '2026-12-23T12:42:59Z'
updated_date: '2026-12-24T17:47:42Z'
field_updated_at:
  status: '2026-12-24T17:47:42Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 48040
workflow_history:
  - at: '2026-12-23T12:42:59Z'
    status: To Do
  - at: '2026-12-23T12:46:39Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T12:59:00Z'
    from: In Progress
    status: Acceptance
  - at: '2026-12-24T17:47:42Z'
    from: Acceptance
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the playtester on 2026-12-23, and reported by the user on 2026-12-22 (RMB, then LMB). A press is remembered for 0.3 s (MEMORY_TICKS in input.ts), and longer uses, such as Fabulous Draw with 0.58 s, outlast it, so it vanishes without a sign. A roll also cancels a skill that hasn't gone off yet, which isn't used again afterwards.
<!-- SECTION:DESCRIPTION:END -->
