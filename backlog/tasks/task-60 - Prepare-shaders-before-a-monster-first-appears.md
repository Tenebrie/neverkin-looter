---
id: TASK-60
title: Prepare shaders before a monster first appears
status: To Do
assignee: []
created_date: '2026-12-22T21:02:00Z'
labels: []
dependencies: []
priority: high
ordinal: 30040
workflow_history:
  - at: '2026-12-22T21:02:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the playtest on 2026-12-22: frames drop the first time that enemies are shown. Nothing in src/client/render compiles shaders ahead of time. Idea: prepare the cast of a rift, its skills' effects and its drops while the portal opens. Measure the first appearance before and after, on WebGPU.
<!-- SECTION:DESCRIPTION:END -->
