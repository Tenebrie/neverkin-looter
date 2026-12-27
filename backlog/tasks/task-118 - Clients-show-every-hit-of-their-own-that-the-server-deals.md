---
id: TASK-118
title: 'Clients show every hit of their own that the server deals'
status: Done
assignee: []
created_date: '2026-12-25T22:33:00Z'
updated_date: '2026-12-27T02:43:00Z'
labels: []
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 58118
workflow_history:
  - at: '2026-12-25T22:33:00Z'
    status: To Do
  - at: '2026-12-25T22:55:00Z'
    status: Acceptance
  - at: '2026-12-27T02:43:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A client plays out its own skills itself, so it leaves out what the server says about them, assuming that it has shown it (`isShown` in `src/client/session.ts`). Whenever the two disagree, that hit has no number, sound or flash, and nothing says so. This has happened at least three times: what a buff casts (`ab867ff`), and hits of held skills twice (`e0c19a4`, `3c84c02`). The cure so far is to mark such hits as `unforeseen` by hand, which every new skill can forget.

Now the client remembers what it has shown of its own skills (`src/client/foresight.ts`), and crosses it off as the server confirms it, by its type and target or skill, and by when it happened. What the server deals and the client hasn't shown appears a moment late rather than never. `unforeseen` stays for what the client shouldn't guess, such as hits that go by a partner's place, but nothing is lost any more where it is forgotten. Warnings of our own skills are still taken as shown.
<!-- SECTION:DESCRIPTION:END -->
