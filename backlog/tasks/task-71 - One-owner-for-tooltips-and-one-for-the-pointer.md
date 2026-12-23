---
id: TASK-71
title: One owner for tooltips, and one for the pointer
status: To Do
assignee: []
created_date: '2026-12-23T04:32:08Z'
labels:
  - tech
dependencies: []
priority: medium
type: chore
ordinal: 41040
workflow_history:
  - at: '2026-12-23T04:32:08Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Five reports were about tooltips that outlived or lost what they belong to, and five rounds of fixes about interface that took clicks or keys meant for the game. Three ways to pin (makePinnable, createRestPin, keywordStack) and five places that track the pointer. One of each, with a table-driven test: every overlay against click, hold, wheel and skill key.
<!-- SECTION:DESCRIPTION:END -->
