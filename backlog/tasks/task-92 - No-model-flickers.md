---
id: TASK-92
title: No model flickers
status: To Do
assignee: []
created_date: '2026-12-24T00:20:00Z'
labels: []
dependencies: []
priority: low
type: bug
ordinal: 53100
workflow_history:
  - at: '2026-12-24T00:20:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Where two surfaces of a model lie in the same plane, they flicker as the camera moves. The user reported two (2026-12-23), the porthole in the workshop's door and the batteries at the riftstone, which are fixed. `npm run models:flicker` lists the rest: about 760 places, most of them a few square centimetres or in the houses behind the canal. The largest are in `squareDeck`, `marketDeck`, `yardDeck` and `ferryDeck`, which one walks on.

An idea: the kit's `export` moves the part that was added later a little to the front wherever two fight, so that no artist has to think of it. Then a test can hold every model to none.
<!-- SECTION:DESCRIPTION:END -->
