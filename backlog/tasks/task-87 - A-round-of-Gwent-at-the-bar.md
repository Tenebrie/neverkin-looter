---
id: TASK-87
title: A round of Gwent at the bar
status: In Progress
assignee: []
created_date: '2026-12-23T19:00:00Z'
labels: []
dependencies: []
priority: low
type: feature
ordinal: 52070
workflow_history:
  - at: '2026-12-23T19:00:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's horrible idea (2026-12-23): the bartender asks "Fancy a round of Gwent?", and a whole other game opens. It is the user's own card game, `imbalance-game`, revived on its local branch `revival`, and it runs beside ours. See `docs/decisions.md`.

Players pick one of four decks, or build their own, and play against the bartender or against each other.

Left to do in the card game:

- The bot understands the 16 cards of the bartender's deck. With any other card, it takes the first target it finds. Another opponent needs judgement for the cards of their deck.
- Nine cards have no picture: Ambush, Cow, two Dudas, Gaunter O'Dimm, Shupe's Day Off and three Sihils.
- The type check finds 41 errors in its server and about 220 in its client, most of them in the admin pages. The client's four spec files don't run yet.
- A deck of our own, with Bloom rats, Briar and the Unhugged, could come later.
<!-- SECTION:DESCRIPTION:END -->
