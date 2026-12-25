---
id: TASK-118
title: 'Clients show every hit of their own that the server deals'
status: To Do
assignee: []
created_date: '2026-12-25T22:33:00Z'
updated_date: '2026-12-25T22:33:00Z'
labels: []
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 58118
workflow_history:
  - at: '2026-12-25T22:33:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A client plays out its own skills itself, so it leaves out what the server says about them, assuming that it has shown it (`isShown` in `src/client/session.ts`). Whenever the two disagree, that hit has no number, sound or flash, and nothing says so. This has happened at least three times: what a buff casts (`c7b5bec`), and hits of held skills twice (`5cd5759`, `1c4007c`). The cure so far is to mark such hits as `unforeseen` by hand, which every new skill can forget.

Instead, the client would remember the hits that it has shown, and cross them off as the server confirms them. What the server deals and the client hasn't shown appears then, a moment late rather than never. `unforeseen` could go. Tests and the statistics of `dev` could then count what was missed.

To decide: how the two find the same hit, such as by the use of the skill, the target and which of its hits it is.
<!-- SECTION:DESCRIPTION:END -->
