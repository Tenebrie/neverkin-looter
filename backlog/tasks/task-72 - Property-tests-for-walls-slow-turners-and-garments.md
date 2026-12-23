---
id: TASK-72
title: Property tests for walls, slow turners and garments
status: To Do
assignee: []
created_date: '2026-12-23T04:32:08Z'
labels:
  - tech
dependencies: []
priority: medium
type: chore
ordinal: 42040
workflow_history:
  - at: '2026-12-23T04:32:08Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Bugs that came back in new forms: someone inside a wall, monster skills that fail when it turns slowly, garments with faces inside out. Random games could assert that nobody is ever inside a solid, every monster skill could run with a slow turner, and every garment on every body could be checked for face direction.
Walls are covered on the branch `code-health`: random fights in town and in rifts, where nobody may be inside a wall. Slow turners and garments are left.
<!-- SECTION:DESCRIPTION:END -->
