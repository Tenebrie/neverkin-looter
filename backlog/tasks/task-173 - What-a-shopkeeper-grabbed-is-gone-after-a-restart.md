---
id: TASK-173
title: 'What a shopkeeper grabbed is gone after a restart'
status: Done
assignee: []
created_date: '2026-12-27T21:26:00Z'
updated_date: '2026-12-27T21:27:00Z'
labels: []
milestone: m-2
dependencies: []
priority: low
type: bug
ordinal: 58173
workflow_history:
  - at: '2026-12-27T21:26:00Z'
    status: To Do
  - at: '2026-12-27T21:27:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A shopkeeper who grabs an item from the ground pays nothing and puts it on a shelf, where its owner can buy it back. Shelves
aren't saved, so after a restart of the server the item is gone, also a unique. `docs/itemDesign.md` calls the grab a joke rather than
a loss, and accepts that the item goes with the next boss. 
Meant to be so (the user, 2026-12-27): a restart loses everything that could be bought back, and a grab is a sale without the pay.
<!-- SECTION:DESCRIPTION:END -->
