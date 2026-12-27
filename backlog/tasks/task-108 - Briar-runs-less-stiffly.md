---
id: TASK-108
title: 'Briar runs less stiffly'
status: Done
assignee: []
created_date: '2026-12-24T21:50:00Z'
updated_date: '2026-12-27T02:43:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 58108
workflow_history:
  - at: '2026-12-24T21:50:00Z'
    status: To Do
  - at: '2026-12-24T22:29:00Z'
    status: Acceptance
  - at: '2026-12-27T02:43:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the user's playtest (2026-12-24): since her hooves step by inverse kinematics, her run looks stiff next to it.

On the branch `briar-skills`, hooves now land, stay where they are and push off, and her back bends and stretches with each leap (`deerGait.ts`). `game speed 0.2` helps to look at it.

Not done: the sound of her hooves goes by distance and not by when they land.
<!-- SECTION:DESCRIPTION:END -->
