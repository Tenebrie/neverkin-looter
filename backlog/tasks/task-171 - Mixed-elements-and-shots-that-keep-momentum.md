---
id: TASK-171
title: 'Mixed elements, and shots that keep momentum'
status: Acceptance
assignee: []
created_date: '2026-12-27T21:00:00Z'
updated_date: '2026-12-27T21:00:00Z'
labels: []
dependencies: []
priority: low
type: feature
ordinal: 58171
workflow_history:
  - at: '2026-12-27T21:00:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Two explorations by the user (2026-12-27), both on the branch `better-trails`. MVP-3 does not wait for them.

- When two elements each make up at least 20% of what someone deals, their effects have the shape of one and the colours of the
  other. Each pair has one look, listed in `src/content/pairShapes.ts`. Fans still share their shots out between the elements.
- What a player fires sets off with their sideways speed and bends back onto its line, see `getDrift`. Only the picture bends.
  It is back on the line at the end of its range, so at a closer target it is up to 0.36 m beside it at a run.

`element fire cold` in the game's terminal shows a pair whatever one wears. Three elements at once may come later.
<!-- SECTION:DESCRIPTION:END -->
