---
id: TASK-190
title: Telegraphed attacks hurt like a truck
status: Acceptance
assignee: []
created_date: '2026-12-28T16:04:00Z'
updated_date: '2026-12-28T17:34:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: enhancement
ordinal: 60190
workflow_history:
  - at: '2026-12-28T16:04:00Z'
    status: In Progress
  - at: '2026-12-28T17:34:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user (2026-12-28), after the analytics of the evening before: "we can bump monster damage. Especially telegraphed ones. These should hurt like a truck!"

**What the evening showed,** two players for 2.5 hours in rifts 1 to 8, before the difficulties: nobody died. The Hexdealer was at full health for 85% of the time in rifts, and the Warden for 96%. Of 566 hits, the
median took 4.4% of the health, one in ten more than 10.8%, and the worst 29.9% (Floor Model).

**The aim:** what one sees coming takes a third to a half of a typical player's health, the largest attacks of bosses up to three quarters, and nothing on Normal kills from full health at once. What comes without a warning
stays harmless. Rift 1 stays gentle. A usual rift on Normal has one or two close calls. Monsters mustn't attack less often for it, which their budget would do by itself, see `src/sim/auction.ts`.
<!-- SECTION:DESCRIPTION:END -->
