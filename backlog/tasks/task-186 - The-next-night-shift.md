---
id: TASK-186
title: 'The next night shift'
status: To Do
assignee: []
created_date: '2026-12-28T13:50:00Z'
updated_date: '2026-12-29T05:27:00Z'
labels: []
milestone: m-2
dependencies: []
priority: medium
type: chore
ordinal: 59486
workflow_history:
  - at: '2026-12-28T13:50:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28: collect what the lead developer does in one night while nobody plays. Each part is committed by itself.

How a night goes, when it ends and when to stop early is in the skill that starts it, `/grave-shift`.

Before the night, with the user:

- [x] Names, looks and stats of the 14 new outfits (TASK-183): two at 6, six at 11 and six at 16
- [ ] The new weapons at 11 and 16
- [ ] All pictures, as the PC is off at night: drawn during the day in small runs, so that the user can have it back

The night that begins on 2026-12-29, agreed with the user: check the time after each part. Before 12:00, the next one may begin, if the lead developer wants to. After that, none does.

In the night, in this order:

- [x] `main.ts` is split (TASK-176), done by day on 2026-12-28
- [ ] Added 2026-12-29, before anything new, as almost every attack changed in a day: the `breaker` on steps, recoil, dashes, reeling, Guardian's Fury and pellets, also with lag and two players. Clear bugs
  are fixed, each with a test. What is a question of design waits for the user. A rapier that dashes with another weapon in the other hand is intended
- [ ] All game tests, on the Mac if the PC is off, with nothing else heavy beside them
- [ ] `npm run perf`, with the Mac plugged in: fire and static, pellets and larger heavy shots are new
- [ ] `npm run numbers`, also with `--gear`, as the shotgun and the rapier changed
- [ ] The `proofreader` on all texts that are new since 2026-12-28
- [ ] Small fixes from the design audit (TASK-212). The first two change the client, so they go in before the game tests
- [ ] Low health at the edge of the screen (TASK-211), with a slider, for the user to try. Only that one
- [ ] A first look at the ocean liner (TASK-139), on a branch of its own, for the user to judge in the morning. `docs/longWaltz.md` is brought up to date first, as places and drawn rooms exist by now. Then the first pieces of
  the kit, one or two of its rooms made of them, and the bodies of its four creatures, standing and walking. Its boss stays out of it, and so do its details in the report. Names and taste wait for the user
- [ ] The two outfits at 6 for Ferocity and Tempo, from definition to picture and model, as a pattern for the others
- [ ] Models of the outfits at 11 and 16: a coat, a hat and a back piece of their own for each, and the rest shared in other colours
- [ ] Every outfit on all bodies in one contact sheet, for the user to look at in the morning
- [ ] Balance numbers up to level 20
- [ ] More looks for the whole picture, on the branch `serious` only, as the user wants to discuss them before any goes into `dev`. The user, 2026-12-29: "MOAR styles. Whatever wild ideas you have". It has `pixel`,
  `fried`, `ink`, `paint`, `print` and `film` so far. A contact sheet of all in the morning. Nothing flashes or sways, as the user gets motion sick. Ideas:
    - `glass`: a stained glass window, with lead between pieces of one colour each, lit from behind
    - `blueprint`: white lines on blue paper, as if the harbour was still being planned
    - `woodcut`: black and cream, with shade carved in lines that follow the light
    - `deep`: everything under water, with light that ripples over the floor and colours that fade with distance
    - `handheld`: four greens and large pixels, as on an old handheld console
    - `stitched`: embroidery, with a thread for every few pixels. It is called entailorment, after all
    - `heat`: a thermal camera, where only what is alive or burning glows
    - `noir`: black and white, where only the elements keep their colour
    - What they are for, the user on 2026-12-29: some that could stay on for most of the game, and some for single rifts, places, bosses or moments. `print` looks perfect for a rampage. `pixel` in several resolutions, perhaps
      for a minigame or a modifier. So the sheet sorts them into those for every day and those for moments. Nothing is built into the game before the discussion
<!-- SECTION:DESCRIPTION:END -->
