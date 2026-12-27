---
id: TASK-177
title: 'Characters belong to a player and not to a browser'
status: To Do
assignee: []
created_date: '2026-12-27T22:50:00Z'
updated_date: '2026-12-28T01:36:00Z'
labels: []
milestone: m-3
dependencies: []
priority: high
type: enhancement
ordinal: 59177
workflow_history:
  - at: '2026-12-27T22:50:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the audit of 2026-12-27. The user agreed on 2026-12-28 that the lead developer works on it.

A browser makes itself a random key, and whoever has it has the characters. Clearing the data of the page, another browser or an Electron client looks like
having lost everything, although all of it is still in the save. Needed before Electron (TASK-174).

Suggested: the host can hand characters over to another key, in the terminal or with a link, as `play` does when it moves someone to https.
<!-- SECTION:DESCRIPTION:END -->
