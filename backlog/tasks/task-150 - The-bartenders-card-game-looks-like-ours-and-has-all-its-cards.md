---
id: TASK-150
title: "The bartender's card game looks like ours and has all its cards"
status: In Progress
assignee: []
created_date: '2026-12-26T22:01:00Z'
updated_date: '2026-12-27T06:21:00Z'
labels: []
dependencies: []
priority: low
type: feature
ordinal: 58150
workflow_history:
  - at: '2026-12-26T22:01:00Z'
    status: In Progress
---

## Description

A side quest of the user's, half a joke, which agents do on their own (2026-12-26). It happens in `imbalance-game`, not
here, on two branches that go into its `revival`:

- **`new-table`:** the table, cards, menus, effects and weather in the style of our game. The art of the table is the user's own
  and may be changed. The pictures on the cards aren't.
  Built, and waits for the user's playtest. The old art that nothing shows any more is still there, until the user says otherwise.
- **`new-cards`:** the engine has the mechanics that were missing, about twenty bugs are gone, and old accounts get new
  starting decks. The three missing factions of Gwent won't be made by agents, who decline to copy them.
- **`glasswater`:** a faction of our own, on top of that. The user's challenge (2026-12-26): a full set with coherent mechanics
  that copies no existing card or faction, and reaches the bar of old Gwent in design, complexity and feel. Hardly any
  randomness, and predictable value: about 11 for bronze, 13 for silver and 15 for gold. The design is in its
  `docs/glasswater.md`.
  Built and painted, on the new table since 2026-12-27, and waits for the user to play it: `CARD_GAME=../imbalance-cards npm run play -- <branch>`.
  That folder keeps decks of its own. Four starting decks come with it.

Before the first start with `new-cards`, copy `data/`, as it adds a column to the players' table.
