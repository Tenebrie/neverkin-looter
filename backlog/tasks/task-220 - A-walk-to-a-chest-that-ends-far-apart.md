---
id: TASK-220
title: 'A walk to a chest that ends far apart'
status: Done
assignee: []
created_date: '2026-12-29T20:47:00Z'
updated_date: '2026-12-29T23:21:00Z'
labels: []
dependencies: []
priority: medium
type: bug
ordinal: 60220
workflow_history:
  - at: '2026-12-29T20:47:00Z'
    status: To Do
  - at: '2026-12-29T23:21:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The game test "a click on a chest walks there and opens it" (`tests/game/drops.spec.ts`) failed 7 of 84 times on 2026-12-29, without the change that was being tested, each time as the client and the server
had the player 91 metres apart. That is as far as from the town to a rift, so one of the two may not have noticed that the player changed places. Find out whether players can meet it, or only the test.

**Solved:** The test itself moved the player while a hit was still pending, so its page answered from the old place. Portals, recalls and `tp` drop pending hits first, so players can't meet it. The tests now use `tp`.
<!-- SECTION:DESCRIPTION:END -->
