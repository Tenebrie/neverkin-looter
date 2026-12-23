---
id: TASK-67
title: Tell class, body and loadout apart in the engine, without changing the game
status: In Progress
assignee: []
created_date: '2026-12-23T04:32:06Z'
updated_date: '2026-12-23T13:10:44Z'
field_updated_at:
  content: '2026-12-23T12:09:01.400Z'
  status: '2026-12-23T13:10:44.410Z'
labels:
  - tech
milestone: m-1
dependencies:
  - TASK-66
priority: high
type: chore
ordinal: 37040
workflow_history:
  - at: '2026-12-23T04:32:06Z'
    status: To Do
  - at: '2026-12-23T13:10:44Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Actor.kind means class, body, model, base stats and skills, and is read in about 21 files of the sim. First narrow readers (getBody, getLoadout, getClass), then what is behind them. getSkillIn must take the actor rather than its definition, and dodge should be a role on the skill. First step of the weapon and class rework.
<!-- SECTION:DESCRIPTION:END -->
