---
id: TASK-83
title: A design system from the bottom bar
status: In Progress
assignee: []
created_date: '2026-12-23T13:10:45Z'
labels: []
dependencies: []
priority: medium
type: feature
ordinal: 51040
workflow_history:
  - at: '2026-12-23T13:10:45Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-23): bring the design language of the bottom bar to the rest of the interface, and make it official. Mockups first, to align on. The character creator would be the first new screen in it.

The mockups are in `docs/designSystem.html`. The user chose brushed paint for panels, with glitter that blinks slowly and strokes that fade over a long way. They rejected separate dabs under items and strokes under affixes, which looked like clip art or a collage.

Where it stands:

- One surface: rarity, slots and the grid are painted into the panel.
- Grenze for names and headings, Source Sans 3 for everything that is read, both under the Open Font License. Chosen by the lead developer and seen by the user in the game.
- Strokes under items, slots and choices all lie at about 20 degrees, which the user leans towards.
- Choices and buttons are strokes painted into the panel, not metal. The character screens and the pause menu are built this way, in `src/client/paint`, and the user approved them. Next: inventory, tooltips and the character sheet.
- In the mockups, not yet accepted: one mark for each affix, blue for a prefix and green for a suffix. Numbers in that colour, other words in ivory.

Open: the user has concerns about usability in the game.
<!-- SECTION:DESCRIPTION:END -->
