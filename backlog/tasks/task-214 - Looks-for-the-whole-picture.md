---
id: TASK-214
title: 'Looks for the whole picture'
status: Ideas
assignee: []
created_date: '2026-12-29T06:16:00Z'
updated_date: '2026-12-29T15:46:00Z'
labels: []
dependencies: []
priority: medium
type: feature
ordinal: 60500
workflow_history:
  - at: '2026-12-29T06:16:00Z'
    status: Ideas
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Shaders that draw the finished picture anew, on the branch `serious`. `look <name>` in the game's terminal tries one, and `look off` ends it. The interface stays as it is.

The user, 2026-12-29: they stay on the branch until we have discussed them. Some could be the face of the game, and others are for single rifts, places, bosses or moments.

- **For every day:** `film`, `velvet`, `moonlit` and `gouache`. Elements, warnings and neon keep their colours
- **For moments:** `rampage` for a rampage, `noir`, `fried`, `deep` for something under water, `heat`, `print`, `ink`, `woodcut`, `blueprint`, `glass`, `stitched` and `paint`
- **For memes, a minigame or a modifier:** `pixel`, whose size is `tune look.pixelRows`, and `handheld`

**Decided by the user on 2026-12-29:**

- **Every place gets colours of its own,** graded to fit its mood: cooler and bluer for cold places, redder for deserts, and so on. Simple is fine. From now on that belongs to every new place, the town included
- **These colours may be loud:** "I personally like something more vibrant and popping and stylized", about the first ones, where the mall looked faded
- **`deep` will be used,** "100%", for something under water: "sorry, that's insane"
- **`woodcut` looks like something unfinished,** so it could be a fog of war: the map is drawn, or opens up, in front of you. "This one we remember!"
- **`glass`** makes them think of walking on glass, and of a whole level themed after a church

Every place has such colours on `serious`: `mood` in its tileset or room, and `tune mood.…` to try others in the game. Wetfield is violet and peach now.

Open, with the user:

- Louder colours for the harbour (teal suggested) and the town (blue night and golden lamps suggested)
- Which moments get one, and how it comes and goes without a flash

Known:

- Warnings are hard to see in `woodcut` and `blueprint`, and people in `glass` and `handheld`. So these don't suit fights yet
- On the Mac none of the 18 makes a fight with 150 enemies slower, as the processor is what limits it. With an empty town at more than 4K, `paint` takes 1.6 ms more, and `glass` and `moonlit` next to nothing. The other
  15 weren't measured alone there, and none on the user's PC or in Firefox
<!-- SECTION:DESCRIPTION:END -->
