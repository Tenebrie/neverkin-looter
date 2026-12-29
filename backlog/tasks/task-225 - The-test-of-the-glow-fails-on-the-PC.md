---
id: TASK-225
title: 'The test of the glow fails on the PC'
status: To Do
assignee: []
created_date: '2026-12-29T21:39:00Z'
updated_date: '2026-12-29T21:39:00Z'
labels: []
dependencies: []
priority: medium
type: bug
ordinal: 60225
workflow_history:
  - at: '2026-12-29T21:39:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
`tests/game/glow.spec.ts:43` compares the glow in one pass with that in twelve. On the user's PC they differ by 3 of 255 where 1 is allowed, on 2026-12-29 and on a clean copy of `dev`. Find out since when, and whether the
picture moves between both or the glow really differs. It has to pass before `dev` goes into `main`.
<!-- SECTION:DESCRIPTION:END -->
