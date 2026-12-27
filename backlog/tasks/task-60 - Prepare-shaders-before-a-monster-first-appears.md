---
id: TASK-60
title: Prepare shaders before a monster first appears
status: Done
assignee: []
created_date: '2026-12-22T21:02:00Z'
updated_date: '2026-12-23T12:06:52Z'
field_updated_at:
  status: '2026-12-22T22:02:19.843Z'
  content: '2026-12-23T12:06:52.265Z'
labels: []
milestone: m-0
dependencies: []
priority: high
ordinal: 30040
workflow_history:
  - at: '2026-12-22T21:02:00Z'
    status: To Do
  - at: '2026-12-22T22:02:19Z'
    from: To Do
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the playtest on 2026-12-22: frames drop the first time that enemies are shown. Nothing in src/client/render compiles shaders ahead of time. Idea: prepare the cast of a rift, its skills' effects and its drops while the portal opens. Measure the first appearance before and after, on WebGPU.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Every actor is drawn once while loading, and monsters of a kind share a shader. Merged in d551a05.
<!-- SECTION:NOTES:END -->
