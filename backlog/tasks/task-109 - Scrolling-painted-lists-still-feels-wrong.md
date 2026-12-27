---
id: TASK-109
title: 'Scrolling painted lists still feels wrong'
status: Done
assignee: []
created_date: '2026-12-24T21:50:00Z'
updated_date: '2026-12-27T20:21:00Z'
labels: []
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 58109
workflow_history:
  - at: '2026-12-24T21:50:00Z'
    status: To Do
  - at: '2026-12-27T06:14:00Z'
    status: Acceptance
  - at: '2026-12-27T20:21:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the user's playtest of the skill window (2026-12-24), to be looked at again with a fresh eye. Three attempts didn't fix it.

- The separators still flicker while the list scrolls.
- The distance between a header, such as Utility, and its separator changes while it scrolls.
- Scrolling feels stiff, though the game runs at 120 fps.

Texts are HTML, and the paint behind them, the separators too, is a WebGL canvas that is drawn again for every position of the list. Browsers may show the two a frame apart, and round them to different pixels. Ideas: paint the whole list once onto a canvas that scrolls along inside it, or make the separators HTML.

Found on 2026-12-27, on the branch `shaken-cans`: browsers show text at whole pixels of the screen, and the paint was placed between them. That changed
how bright a separator's edges were and how far it was from its header. Both now move by the same whole pixels, tested in Chrome and Firefox at 171%.
Lists also speed up and slow down softly instead of starting at full speed. Whether that feels less stiff is for the user to say.
<!-- SECTION:DESCRIPTION:END -->
