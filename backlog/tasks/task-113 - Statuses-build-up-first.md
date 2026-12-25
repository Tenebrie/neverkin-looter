---
id: TASK-113
title: 'Statuses build up first'
status: Acceptance
assignee: []
created_date: '2026-12-25T18:30:00Z'
updated_date: '2026-12-25T18:52:00Z'
labels:
  - combat
milestone: m-1
dependencies: []
priority: high
type: task
ordinal: 58113
workflow_history:
  - at: '2026-12-25T18:30:00Z'
    status: In Progress
  - at: '2026-12-25T18:52:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the user (2026-12-25): no status on the first hit. All go through a buildup that all players share.

- Heat leads to Burning, Cuts to Bleeding and Toxin to Poisoned. A plain hit of one type fills 15%, and twice that on players.
- All buildups fill by the damage dealt of their type. Twice the damage fills twice as much, in one hit or in many.
- A buildup remembers the power of whoever filled it, each by their part. Once full, that becomes one burn or bleed.
- Burns and bleeds always stack, each with its own time and its own owner. Poison adds up as before.
- Cold and what takes away control work as before: their buildup is locked while the effect lasts.
- Static fills more slowly, and its lightning uses the spell power of everyone who filled it.
- A status and its buildup share one icon. The background fills as it builds up, and the icon is faint until the status is active. Every number shows, also above 9.
- Icons never move while they are there. An empty place waits 5 s for whoever had it.
- The target dummy has 200 health, as Dazed, Chilled and Poisoned go by the share of health that a hit takes.
- Dazed fills a third as fast on monsters: plain attacks no longer daze a mob before it dies. On players as before.
- Regeneration still starts at the first hit, as it helps.

On the branch `status-buildup`, to be tried before it goes into `dev`. All numbers are first guesses.
<!-- SECTION:DESCRIPTION:END -->
