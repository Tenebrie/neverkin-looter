---
id: TASK-168
title: 'Equal kits for every class'
status: Acceptance
assignee: []
created_date: '2026-12-27T18:58:00Z'
updated_date: '2026-12-27T19:33:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 58168
workflow_history:
  - at: '2026-12-27T18:58:00Z'
    status: To Do
  - at: '2026-12-27T19:33:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user (2026-12-27): every class has the same number of skills in each category, opening at the same levels. Guardian's Fury and Pinning Spear stay,
Stampede can be a movement skill, and Natural Nuisance stays in the code but is hidden from the game.

The user agreed to all of it (2026-12-27), with Natural Nuisance as "a big offensive cooldown" instead of hidden. Built on the branch `dancer`, and
described in `docs/progression.md` there. A test holds the kits equal.

- **Kit:** 2 basic, 2 secondary, 2 offense, 2 support, 1 movement and 1 utility.
- **Warden,** once Sentinel: Stampede is movement and works on Space, Natural Nuisance opens at 3, Guardian's Fury at 4.
- **Hexdealer:** The World is support. You Fool! is in the code and hidden, until every class gets a second utility.
- **Colours** go by class, two for each, and every skill has a slight shade of its own.
- **Saves** become format 8, which `dev` can't read until the branch is merged. The game keeps a copy from before.

To watch in the playtest:

- Natural Nuisance deals about 100 at level 1 to everyone in 5.5 m, every 20 s, and Hind Kick hits harder on whoever it holds. The number workshop
  doesn't measure skills with a cooldown, so nothing but play says whether that is right.
- With Guardian's Fury at 4, Pinning Spear is the only spender before that. They could swap.
<!-- SECTION:DESCRIPTION:END -->
