---
id: TASK-173
title: 'What a shopkeeper grabbed is gone after a restart'
status: To Do
assignee: []
created_date: '2026-12-27T21:26:00Z'
updated_date: '2026-12-27T21:26:00Z'
labels: []
milestone: m-2
dependencies: []
priority: low
type: bug
ordinal: 58173
workflow_history:
  - at: '2026-12-27T21:26:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A shopkeeper who grabs an item from the ground pays nothing and puts it on a shelf, where its owner can buy it back. Shelves
aren't saved, so after a restart of the server the item is gone, also a unique. `docs/itemDesign.md` calls the grab a joke rather than
a loss, and accepts that the item goes with the next boss. The user decides whether a restart should put it in the locker instead.
<!-- SECTION:DESCRIPTION:END -->
