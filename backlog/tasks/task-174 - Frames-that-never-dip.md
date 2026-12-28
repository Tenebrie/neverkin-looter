---
id: TASK-174
title: 'Frames that never dip'
status: In Progress
assignee: []
created_date: '2026-12-27T22:29:00Z'
updated_date: '2026-12-28T20:06:00Z'
labels: []
milestone: m-3
dependencies: []
priority: high
type: bug
ordinal: 59174
workflow_history:
  - at: '2026-12-27T22:29:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-27: the frame rate on their PC is close to 240, but dips now and then, and they feel it. They asked whether Electron would help, and
guessed that garbage collection is the cause.

Measured the same day, from `logs/stats.jsonl` and from recordings on the Mac:

- In Firefox, 65 to 85% of all stretches of 5 seconds have a frame that takes 8 ms or more to draw, on the PC and on the Mac. The usual is 2 ms.
- In Chrome on the Mac there was none in 15 seconds of a fight with 24 monsters. The slowest took 5 ms.
- The game made about 70 MB of garbage per second in that fight. It is 51 since the same evening. Levelling up alone made 335, and makes 38.
- **Leaks:** what was drawn once stayed in the memory of three.js, such as the outline of every monster that was pointed at, swapped weapons and rifts
  that were left. Nothing does any more, and lint guards it. The longer a session, the more there was to clear away.

**The session of the evening of 2026-12-27,** from `logs/stats.jsonl`: over two and a half hours without a reload, the slowest frame of each 5 seconds grew from 17
to 55 ms for the user, and from 19 to 42 for Nessa, while the usual frame stayed the same. That fits something that piles up and takes ever longer to clear
away. They played f66ecffa, from before the leaks and the garbage were fixed, so a long session on `dev` has to show whether it is gone.

Next: the user plays with this in Firefox, and tries Chrome on the PC, and `logs/stats.jsonl` is compared before and after. If Chrome is smoother there, build
an Electron client, for which characters have to be handed over, see TASK-177.

Left to cut: everything that is drawn is described anew in every frame, about 13 MB per second with 25 bodies. One kept description for each of them
instead, in about 8 files (`view/actorViews.ts`, `session.frame`, `view/lastingEffects.ts`). `scripts/measureGarbage.ts` measures effects and bodies.
<!-- SECTION:DESCRIPTION:END -->
