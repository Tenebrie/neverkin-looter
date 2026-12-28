---
id: TASK-171
title: 'Mixed elements, and shots that keep momentum'
status: Done
assignee: []
created_date: '2026-12-27T21:00:00Z'
updated_date: '2026-12-28T23:02:00Z'
labels: []
dependencies: []
priority: low
type: feature
ordinal: 58171
workflow_history:
  - at: '2026-12-27T21:00:00Z'
    status: Acceptance
  - at: '2026-12-27T21:12:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Two explorations by the user (2026-12-27), both accepted that evening.

- When two elements each make up at least 20% of what someone deals, their effects have the shape of one and the colours of the
  other. Each pair has one look, some with colours of their own, listed in `src/content/pairShapes.ts`. Fans still share their shots out between the elements.
- What a player fires sets off with their sideways speed and bends back onto its line where it meets the first enemy, see `getDrift`.
  Only the picture bends. It is exaggerated four times, as the user didn't notice the real speed: shooting halves how fast one walks.

`element fire cold` in the game's terminal shows a pair whatever one wears. Three elements at once may come later.

**Momentum is gone again** (the user, 2026-12-28): "It was a cool idea in my head. In practice it annoys me more than anything." Shots fly straight, however whoever fires them moves.
<!-- SECTION:DESCRIPTION:END -->
