---
id: TASK-66
title: Decide per field what an actor keeps through death, class change and leaving
status: In Progress
assignee: []
created_date: '2026-12-23T04:32:05Z'
updated_date: '2026-12-23T12:06:57Z'
field_updated_at:
  content: '2026-12-23T12:06:57.681Z'
labels:
  - tech
milestone: m-1
dependencies: []
priority: high
type: chore
ordinal: 36040
workflow_history:
  - at: '2026-12-23T04:32:06Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
About seven places copy or clear an actor's fields by hand: die, changeKind, absence.ts, interventions.restore, snapshot.ts, SavedCharacter, spawnActor. Four bugs came from that. One table typed by keyof Actor would not compile until a new field is decided. Also: someone who reconnects gets a new id, so drops reserved for them stay locked and buffs they gave lose their giver. Before the weapon and class rework.
<!-- SECTION:DESCRIPTION:END -->
