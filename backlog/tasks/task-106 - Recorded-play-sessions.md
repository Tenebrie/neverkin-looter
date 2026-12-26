---
id: TASK-106
title: 'Recorded play sessions, for those who opt in'
status: In Progress
assignee: []
created_date: '2026-12-24T19:40:00Z'
updated_date: '2026-12-26T15:33:00Z'
labels: []
dependencies: []
priority: low
type: feature
ordinal: 58000
workflow_history:
  - at: '2026-12-24T19:40:00Z'
    status: Ideas
  - at: '2026-12-26T15:33:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-24): sessions that collect extensive data about how someone plays, such as inputs and mouse movements, so that the lead developer gets a better feel for it. Only for players who turn it on.

A first thought on how, not agreed yet:

- Keep the world at the start and what every player sent in each tick. The simulation is deterministic, so running it again should give the whole fight, and questions can be asked later that nobody thought of while recording. This needs trying: a recording only fits the commit it was made on, and commands, joining and leaving have to be in it as well.
- Keep what the server never sees next to it: where the pointer was on the screen, and when keys went down and up.
- A key that marks a moment as good or bad while playing, as the data says what happened and not how it felt.
- A script that sums a session up, such as presses that did nothing, clicks that missed, time between wanting a skill and getting it, skills never used, and what happened just before a death.

**Built:** `record` in the terminal follows the player who types it (`sessionLog.ts`): presses, skills, hits, heals, deaths, gear with its stats, the bag, crafting, and once a second health, buffs, level, rift and scrap.

**Left:** a script that sums a session up, a key that marks a moment, and where the pointer was.
<!-- SECTION:DESCRIPTION:END -->
