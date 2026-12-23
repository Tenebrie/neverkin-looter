---
id: TASK-74
title: Less work per frame in the interface
status: To Do
assignee: []
created_date: '2026-12-23T04:32:09Z'
labels:
  - tech
dependencies: []
priority: low
type: chore
ordinal: 44040
workflow_history:
  - at: '2026-12-23T04:32:09Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Not measured yet: the bag redraws its hover each frame, names on the ground read layout per label, the skill bar and the character sheet turn stats into text each frame to see if they changed, and prediction copies all visible actors 60 times a second. Profile at 240 Hz first. index.html (2,385 lines) could be split into styles per panel, and main.ts lose the report flow and class choice.
<!-- SECTION:DESCRIPTION:END -->
