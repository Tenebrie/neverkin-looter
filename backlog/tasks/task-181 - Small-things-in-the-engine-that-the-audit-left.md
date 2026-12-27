---
id: TASK-181
title: 'Small things in the engine that the audit left'
status: To Do
assignee: []
created_date: '2026-12-28T01:36:00Z'
updated_date: '2026-12-28T01:36:00Z'
labels: []
milestone: m-2
dependencies: []
priority: low
type: enhancement
ordinal: 59181
workflow_history:
  - at: '2026-12-28T01:36:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by the audit of 2026-12-27. The user agreed on 2026-12-28 that the lead developer works on it.

- What a rare monster has thrown or placed loses the rare's bonus to damage once the monster is dead.
- How dizzy someone is isn't sent, so clients can't predict it.
- No tests cover how the server starts and keeps time (`src/server/main.ts`, `gameClock.ts`).
- `perf`, `photograph` and `playtest` each start a server in their own way.
- Failed game tests on the user's PC aren't recorded for `check:times`.
- Numbers that need a fresh run when nobody plays: `npm run numbers`, also with `--gear`, and `npm run perf`.
<!-- SECTION:DESCRIPTION:END -->
