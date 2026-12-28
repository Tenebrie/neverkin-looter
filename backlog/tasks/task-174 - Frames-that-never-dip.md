---
id: TASK-174
title: 'Frames that never dip'
status: In Progress
assignee: []
created_date: '2026-12-27T22:29:00Z'
updated_date: '2026-12-28T23:12:00Z'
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

**The user's three Firefox recordings of 2026-12-28,** standing still in town. The one without allocations is the one to trust for times, as the others
slow the game down a lot themselves:

- A frame takes 2.6 ms of the 4.2 there are. In 31 seconds, 88 of 7,335 frames came more than 6 ms after the one before, and 7 more than 20 ms.
- The browser's own process, which isn't the game's page, clearing its memory: 9 late frames, among them most of the longest, 20 to 32 ms.
- The game's page clearing its memory: 19 late frames, 2 to 6 ms each time, but also part of the longest of all, 34 ms. It happens every 6.7
  seconds, as 390 MB of memory outside JavaScript's own pile up. **They aren't real:** Firefox counts 16 KB for each command encoder, three.js makes one for
  each render pass, and we have 15 per frame, 12 of them for the glow. The numbers fit to 1%. So only fewer passes make this rarer.
- 8 long frames without any clearing, and 52 where the page was done in time and the next frame still came late, mostly within two stretches of
  a second or two. The cause isn't known.
- What the game allocates: 44% while three.js draws, 20% in the simulation of cloth, 14% in the interface, half of that in the skill bar, which
  works out in every frame which skills fit. 71% of all are the small objects that Firefox makes for each step of a `for ... of`.

Since then, in `dev`: cloth, the Dancer's dress, chains, wings, sight and the skill bar make next to nothing per frame, about a third less in all for the
user by estimate, and 70% less in town for a Dancer. The glow takes one encoder instead of 12, which leaves 4 per frame and so a clearing about every 25 seconds, by calculation: only a new recording of the
user can confirm it (`tune bloom.inOnePass 0` brings back the old way). What three.js itself makes
would need a change to three.js, in about six functions.

Next: the user plays with this in Firefox, and tries Chrome on the PC, and `logs/stats.jsonl` is compared before and after. If Chrome is smoother there, build
an Electron client, for which characters have to be handed over, see TASK-177.

Left to cut: everything that is drawn is described anew in every frame, about 13 MB per second with 25 bodies. One kept description for each of them
instead, in about 8 files (`view/actorViews.ts`, `session.frame`, `view/lastingEffects.ts`). `scripts/measureGarbage.ts` measures effects and bodies.
<!-- SECTION:DESCRIPTION:END -->
