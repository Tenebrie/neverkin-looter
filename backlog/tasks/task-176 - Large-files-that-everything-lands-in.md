---
id: TASK-176
title: 'Large files that everything lands in'
status: In Progress
assignee: []
created_date: '2026-12-27T22:50:00Z'
updated_date: '2026-12-28T14:52:00Z'
labels: []
milestone: m-2
dependencies: []
priority: medium
type: enhancement
ordinal: 59176
workflow_history:
  - at: '2026-12-27T22:50:00Z'
    status: To Do
  - at: '2026-12-28T14:30:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the audit of 2026-12-27. The user agreed on 2026-12-28 that the lead developer works on it.

- **`main.ts` is done** (2026-12-28): 497 lines instead of 1,430. `openPanels.ts` says what each panel blocks, and `playedWorld.ts` has everything that belongs to one connection. Left there:
  a new panel that the world waits for still has to call `noticeToggle`. The panels also answer differently where nobody seems to have meant it: edit mode, votes and reports don't block
  zooming or locking on, and with a friend one can walk while the skills are open.
- **`abilities.ts`** was touched by one in five commits. Cut out hits, being carried, and the scheduler, before talents.
- **`game.ts`:** choosing characters, saving, commands and sending, each apart from the tick.
- **`inventoryPanel.ts`** knows shop, locker and tailor by name. Each should be a neighbour of the same shape.
- **`index.html`** has all styles of the interface, 4,150 lines. One file beside each panel.
- **Folders** for `src/sim`, `src/client` and `render/three`, which have 140 to 170 files each. Last, as it only helps finding things.
<!-- SECTION:DESCRIPTION:END -->
