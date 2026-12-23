---
id: TASK-47
title: Hind Kick is slightly over the frame time target
status: Done
assignee: []
created_date: '2026-12-22T13:44:28Z'
updated_date: '2026-12-23T12:06:49Z'
field_updated_at:
  status: '2026-12-22T22:02:20.324Z'
  content: '2026-12-23T12:06:49.408Z'
labels: []
milestone: m-0
dependencies: []
ordinal: 17040
workflow_history:
  - at: '2026-12-22T13:44:28Z'
    status: To Do
  - at: '2026-12-22T22:02:20Z'
    from: To Do
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
npm run perf -- --only hindKick: 95% of frames within 10.7-11.4 ms, target 10.4, WebGL 2 with 150 monsters (2026-12-22). Found when perf switched from the test character to Briar.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
8.8 ms (WebGPU) and 10.2 ms (WebGL 2) for 95% of frames, against 10.4, after ac0ebe5.
<!-- SECTION:NOTES:END -->
