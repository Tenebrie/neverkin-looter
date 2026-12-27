---
id: TASK-94
title: Shopkeepers dress up
status: Done
assignee: []
created_date: '2026-12-24T01:10:00Z'
labels: []
dependencies:
  - TASK-93
priority: high
milestone: m-1
type: feature
ordinal: 52300
workflow_history:
  - at: '2026-12-24T01:10:00Z'
    status: To Do
  - at: '2026-12-24T01:10:00Z'
    status: In Progress
  - at: '2026-12-24T01:50:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
It began as a surprise for the user: shopkeepers wear what they were sold. The user made it a mechanic (2026-12-24): each wears the highest item level for each place, what they love counts as 5 levels higher, and a well-dressed one runs a better shop. The bartender's clothes, less 5 levels, are a floor for every shop.

The rules are in `docs/itemDesign.md`, and the numbers in `src/content/tradeTable.ts`.

Accepted by the user and merged into `main` on 2026-12-24.

Since the user's playtest on 2026-12-27, only what they love makes a shop better, and always comes first. Everything else they wear is for show, and no longer marked.
<!-- SECTION:DESCRIPTION:END -->
