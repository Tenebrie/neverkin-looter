---
id: TASK-55
title: Measure frame times of what main got on 2026-12-22
status: Done
assignee: []
created_date: '2026-12-22T19:10:09Z'
updated_date: '2026-12-23T12:06:51Z'
field_updated_at:
  status: '2026-12-22T22:02:20.823Z'
  content: '2026-12-23T12:06:51.325Z'
labels: []
milestone: m-0
dependencies: []
priority: high
type: task
ordinal: 25040
workflow_history:
  - at: '2026-12-22T19:10:09Z'
    status: To Do
  - at: '2026-12-22T22:02:20Z'
    from: To Do
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The witch, outfits, townspeople and the drowned harbour were merged at the user's word before npm run perf could run, because the user was playing and artists were working. Run it for both classes, once nobody plays and no agent works, then fix what misses the target.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-22, 4K, WebGPU, M4 Pro, after the lights were fixed: town 2.8 ms median (was 5.8); 150 monsters 7-9 ms median, 8.3-11.7 ms at 95% (was 9-11 and 10.6-16), so a few skills are still a little over the 10.4 ms target. Rift 2.2-2.7 ms.

perf passes in every scene with WebGPU and WebGL 2 after ac0ebe5.
<!-- SECTION:NOTES:END -->
